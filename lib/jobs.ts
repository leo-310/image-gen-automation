import { config } from "@/lib/config";
import { decryptSecret } from "@/lib/crypto";
import { generateWithGemini } from "@/lib/providers/gemini";
import { buildDetailedPrompt } from "@/lib/providers/openai";
import { supabaseAdmin } from "@/lib/supabase-admin";
import type { JobStatus } from "@/lib/types";

type DbJob = {
  id: string;
  vague_prompt: string;
  framework_id: string | null;
  mode: "auto" | "approval";
  status: JobStatus;
  detailed_prompt: string | null;
  negative_prompt: string | null;
  generation_params: Record<string, unknown> | null;
};

async function logEvent(jobId: string, eventType: string, payload: Record<string, unknown> = {}) {
  await supabaseAdmin.from("job_events").insert({ job_id: jobId, event_type: eventType, payload });
}

async function updateJobStatus(jobId: string, status: JobStatus, extra: Record<string, unknown> = {}) {
  const updatePayload: Record<string, unknown> = {
    status,
    updated_at: new Date().toISOString(),
    ...extra
  };
  if (status !== "failed") {
    updatePayload.error_message = null;
  }

  await supabaseAdmin
    .from("generation_jobs")
    .update(updatePayload)
    .eq("id", jobId);
  await logEvent(jobId, `status:${status}`, extra);
}

async function getTodaySpendUsd(): Promise<number> {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  const { data } = await supabaseAdmin
    .from("spend_ledger")
    .select("amount_usd")
    .gte("created_at", start.toISOString());

  return (data ?? []).reduce((sum, row) => sum + Number(row.amount_usd ?? 0), 0);
}

async function resolveReferenceUrl(sourceType: "upload" | "url", sourcePath: string): Promise<string> {
  if (sourceType === "url") return sourcePath;
  const { data, error } = await supabaseAdmin.storage
    .from(config.referencesBucket)
    .createSignedUrl(sourcePath, 3600);
  if (error || !data?.signedUrl) {
    throw new Error(`Failed to create signed URL for reference: ${sourcePath}`);
  }
  return data.signedUrl;
}

export async function processJob(jobId: string): Promise<void> {
  try {
    const { data: job, error: jobError } = await supabaseAdmin
      .from("generation_jobs")
      .select("*")
      .eq("id", jobId)
      .single<DbJob>();
    if (jobError || !job) throw new Error(`Job not found: ${jobId}`);
    if (job.status === "canceled") return;

    const shouldReuseApprovedPrompt =
      job.mode === "approval" &&
      job.status === "queued" &&
      Boolean(job.detailed_prompt?.trim());

    if (!shouldReuseApprovedPrompt) {
      await updateJobStatus(jobId, "processing_prompt");
    }

    const [{ data: framework }, { data: refs }, { data: settings }] = await Promise.all([
      job.framework_id
        ? supabaseAdmin
            .from("framework_templates")
            .select("template_json")
            .eq("id", job.framework_id)
            .single()
        : Promise.resolve({ data: null }),
      supabaseAdmin
        .from("job_reference_images")
        .select("source_type, source_path, role, sort_order")
        .eq("job_id", jobId)
        .order("sort_order", { ascending: true }),
      supabaseAdmin.from("app_settings").select("*").eq("id", 1).single()
    ]);

    const openAiKey = decryptSecret(settings?.openai_api_key_enc);
    const geminiKey = decryptSecret(settings?.gemini_api_key_enc);

    const estimatedCost = config.defaultEstimatedJobCostUsd;
    const todaySpend = await getTodaySpendUsd();
    const dailyCap = Number(settings?.daily_cap_usd ?? config.defaultDailyCapUsd);
    const batchCap = Number(settings?.batch_cap_usd ?? config.defaultBatchCapUsd);
    if (estimatedCost > batchCap || todaySpend + estimatedCost > dailyCap) {
      await updateJobStatus(jobId, "failed", {
        error_message: "Cost guardrail triggered (daily or batch cap exceeded)."
      });
      return;
    }

    const references = [];
    for (const ref of refs ?? []) {
      const url = await resolveReferenceUrl(ref.source_type, ref.source_path);
      references.push({ role: ref.role, url });
    }

    const promptPackage = shouldReuseApprovedPrompt
      ? {
          detailedPrompt: job.detailed_prompt ?? job.vague_prompt,
          negativePrompt: job.negative_prompt ?? undefined,
          generationParams: job.generation_params ?? {}
        }
      : await buildDetailedPrompt({
          vaguePrompt: job.vague_prompt,
          framework: (framework?.template_json as Record<string, unknown>) ?? null,
          references,
          openAiApiKey: openAiKey
        });

    if (!shouldReuseApprovedPrompt) {
      await supabaseAdmin
        .from("generation_jobs")
        .update({
          detailed_prompt: promptPackage.detailedPrompt,
          negative_prompt: promptPackage.negativePrompt ?? null,
          generation_params: promptPackage.generationParams ?? {},
          estimated_cost_usd: estimatedCost,
          updated_at: new Date().toISOString()
        })
        .eq("id", jobId);
    } else {
      await supabaseAdmin
        .from("generation_jobs")
        .update({
          estimated_cost_usd: estimatedCost,
          updated_at: new Date().toISOString()
        })
        .eq("id", jobId);
    }

    if (job.mode === "approval" && !shouldReuseApprovedPrompt) {
      await updateJobStatus(jobId, "awaiting_approval");
      return;
    }

    await updateJobStatus(jobId, "generating_image");
    const images = await generateWithGemini({
      prompt: promptPackage.detailedPrompt,
      negativePrompt: promptPackage.negativePrompt,
      references,
      geminiApiKey: geminiKey
    });

    for (let i = 0; i < images.length; i += 1) {
      const storagePath = `${jobId}/output-${i + 1}.png`;
      const upload = await supabaseAdmin.storage
        .from(config.outputsBucket)
        .upload(storagePath, images[i], { contentType: "image/png", upsert: true });
      if (upload.error) throw new Error(upload.error.message);

      const { data: signed } = await supabaseAdmin.storage
        .from(config.outputsBucket)
        .createSignedUrl(storagePath, 60 * 60 * 24);

      await supabaseAdmin.from("generated_assets").insert({
        job_id: jobId,
        storage_path: storagePath,
        public_url: signed?.signedUrl ?? null,
        metadata: { index: i + 1, bytes: images[i].length }
      });
    }

    await supabaseAdmin
      .from("spend_ledger")
      .insert({ job_id: jobId, provider: "combined", amount_usd: estimatedCost });
    await updateJobStatus(jobId, "completed");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown job failure";
    await updateJobStatus(jobId, "failed", { error_message: message });
    throw error;
  }
}
