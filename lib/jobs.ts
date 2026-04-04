import { config } from "@/lib/config";
import { parseProductContext } from "@/lib/product-source";
import { normalizeGeminiImageModel } from "@/lib/gemini-models";
import { generateWithGemini } from "@/lib/providers/gemini";
import { buildDetailedPrompt } from "@/lib/providers/openai";
import {
  appendJobEvent,
  attachGeneratedImagesToJobProperty,
  type GeneratedAsset,
  getJob,
  getPageAttachmentReferences,
  markJobDispatched,
  mirrorAssetsToJobPage,
  selectReferenceImagesFromNotion,
  updateJob
} from "@/lib/notion-store";
import { saveMediaBuffer } from "@/lib/media-store";
import { appendSpendRecord, listSpendSince } from "@/lib/spend-ledger";
import { getRuntimeSettings, resolveGeminiKey, resolveOpenAiKey } from "@/lib/runtime-settings";
import type { JobStatus } from "@/lib/types";
import type { StoredJob } from "@/lib/notion-store";

type DbJob = StoredJob;

const TODAY_SPEND_CACHE_TTL_MS = 30_000;
let todaySpendCache:
  | {
      dayStartIso: string;
      value: number;
      expiresAt: number;
    }
  | null = null;

async function logEvent(jobId: string, eventType: string, payload: Record<string, unknown> = {}) {
  await appendJobEvent(jobId, eventType, payload);
}

async function updateJobStatus(jobId: string, status: JobStatus, extra: Record<string, unknown> = {}) {
  const updatePayload: Record<string, unknown> = {
    status,
    ...extra
  };
  if (status !== "failed") {
    updatePayload.error_message = null;
  }

  await updateJob(jobId, updatePayload as Partial<DbJob>);
  await logEvent(jobId, `status:${status}`, extra);
}

function getUtcDayStartIso(now = new Date()): string {
  const utcDayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  return utcDayStart.toISOString();
}

function updateTodaySpendCache(amount: number): void {
  if (!todaySpendCache) return;
  if (todaySpendCache.dayStartIso !== getUtcDayStartIso()) return;
  todaySpendCache.value += amount;
  todaySpendCache.expiresAt = Date.now() + TODAY_SPEND_CACHE_TTL_MS;
}

async function getTodaySpendUsd(): Promise<number> {
  const now = Date.now();
  const dayStartIso = getUtcDayStartIso();
  if (todaySpendCache && todaySpendCache.dayStartIso === dayStartIso && todaySpendCache.expiresAt > now) {
    return todaySpendCache.value;
  }

  const records = await listSpendSince(dayStartIso);
  const value = records.reduce((sum, row) => sum + Number(row.amount_usd ?? 0), 0);
  todaySpendCache = {
    dayStartIso,
    value,
    expiresAt: now + TODAY_SPEND_CACHE_TTL_MS
  };
  return value;
}

function dedupeReferences(
  refs: Array<{ id: string; role: string; sort_order: number; preview_url: string | null }>
): Array<{ role: string; url: string }> {
  const seen = new Set<string>();
  return refs
    .sort((left, right) => left.sort_order - right.sort_order)
    .map((ref) => ({ role: ref.role, url: ref.preview_url ?? "" }))
    .filter((ref) => ref.url)
    .filter((ref) => {
      if (seen.has(ref.url)) return false;
      seen.add(ref.url);
      return true;
    });
}

export async function prepareQueuedJobsForDispatch(): Promise<string[]> {
  const { listQueuedJobsForDispatch } = await import("@/lib/notion-store");
  const { enqueueJob, getQueue } = await import("@/lib/queue");
  const queued = await listQueuedJobsForDispatch();
  const jobIds: string[] = [];
  const queue = getQueue();

  for (const job of queued) {
    await markJobDispatched(job.id);
    if (queue) {
      await enqueueJob(job.id);
    } else {
      void processJob(job.id).catch((error) => {
        console.error(`[jobs] inline notion sync failed for ${job.id}:`, error);
      });
    }
    jobIds.push(job.id);
  }

  return jobIds;
}

export async function processJob(jobId: string): Promise<void> {
  try {
    const job = await getJob(jobId);
    if (job.status === "canceled") return;

    const shouldReuseApprovedPrompt =
      job.mode === "approval" &&
      job.status === "queued" &&
      Boolean(job.detailed_prompt?.trim());

    if (!shouldReuseApprovedPrompt) {
      await updateJobStatus(jobId, "processing_prompt");
    }

    const settings = await getRuntimeSettings();
    const openAiKey = resolveOpenAiKey(settings);
    const geminiKey = resolveGeminiKey(settings);
    const rawGeminiModel = job.generation_params?.geminiModel;
    const geminiModel = typeof rawGeminiModel === "string" ? normalizeGeminiImageModel(rawGeminiModel) ?? undefined : undefined;

    const estimatedCost = config.defaultEstimatedJobCostUsd;
    const todaySpend = await getTodaySpendUsd();
    const dailyCap = Number(settings.daily_cap_usd ?? config.defaultDailyCapUsd);
    const batchCap = Number(settings.batch_cap_usd ?? config.defaultBatchCapUsd);
    if (estimatedCost > batchCap || todaySpend + estimatedCost > dailyCap) {
      await updateJobStatus(jobId, "failed", {
        error_message: "Cost guardrail triggered (daily or batch cap exceeded)."
      });
      return;
    }

    const attachmentRefs = await getPageAttachmentReferences(jobId, job.reference_previews?.length ?? 0);
    const libraryRefs = await selectReferenceImagesFromNotion(job.vague_prompt, 4);
    const refsForJob = [...(job.reference_previews ?? []), ...attachmentRefs, ...libraryRefs];
    const references = dedupeReferences(refsForJob);

    if (refsForJob.length !== (job.reference_previews?.length ?? 0)) {
      await updateJob(jobId, { reference_previews: refsForJob });
    }

    let framework: Record<string, unknown> | null = null;
    if (job.framework_id) {
      const { listFrameworks } = await import("@/lib/notion-store");
      framework = (await listFrameworks()).find((item) => item.id === job.framework_id)?.template_json ?? null;
    }

    const promptPackage = shouldReuseApprovedPrompt
      ? {
          detailedPrompt: job.detailed_prompt ?? job.vague_prompt,
          negativePrompt: job.negative_prompt ?? undefined,
          generationParams: job.generation_params ?? {}
        }
      : await buildDetailedPrompt({
          vaguePrompt: job.vague_prompt,
          framework,
          references,
          productContext: parseProductContext(job.generation_params?.productContext),
          openAiApiKey: openAiKey
        });

    if (!shouldReuseApprovedPrompt) {
      await updateJob(jobId, {
        detailed_prompt: promptPackage.detailedPrompt,
        negative_prompt: promptPackage.negativePrompt ?? null,
        generation_params: {
          ...(job.generation_params ?? {}),
          ...(promptPackage.generationParams ?? {})
        },
        estimated_cost_usd: estimatedCost,
        reference_previews: refsForJob
      });
    } else {
      await updateJob(jobId, {
        estimated_cost_usd: estimatedCost,
        reference_previews: refsForJob
      });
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
      geminiApiKey: geminiKey,
      geminiModel
    });

    const generatedAssets: GeneratedAsset[] = [];
    for (let i = 0; i < images.length; i += 1) {
      const media = await saveMediaBuffer({
        kind: "outputs",
        jobId,
        filename: `output-${i + 1}.png`,
        bytes: images[i]
      });

      generatedAssets.push({
        id: `${jobId}-asset-${i + 1}`,
        storage_path: media.key,
        public_url: media.publicUrl,
        metadata: { index: i + 1, bytes: images[i].length }
      });
    }

    await updateJob(jobId, { generated_assets: generatedAssets });
    await attachGeneratedImagesToJobProperty(jobId, generatedAssets);
    await mirrorAssetsToJobPage(jobId, generatedAssets);

    await appendSpendRecord({ job_id: jobId, provider: "combined", amount_usd: estimatedCost });
    updateTodaySpendCache(estimatedCost);
    await updateJobStatus(jobId, "completed");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown job failure";
    await updateJobStatus(jobId, "failed", { error_message: message });
    throw error;
  }
}
