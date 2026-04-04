import { NextResponse } from "next/server";
import { dispatchJob } from "@/lib/job-dispatch";
import { prepareQueuedJobsForDispatch } from "@/lib/jobs";
import { normalizeGeminiImageModel } from "@/lib/gemini-models";
import { parseProductContext } from "@/lib/product-source";
import { createJob, listJobs } from "@/lib/notion-store";
import type { JobMode, ProductContext, ReferenceRole } from "@/lib/types";
import { saveMediaBuffer } from "@/lib/media-store";
import type { JobReferencePreview } from "@/lib/notion-store";
import { config } from "@/lib/config";

type UrlReference = { url: string; role: ReferenceRole };
type UploadedReference = { path: string; role: ReferenceRole };
type ProductReference = { url: string; role: ReferenceRole; position?: number };

export const maxDuration = 300;

async function normalizeUploadedReference(jobId: string, ref: UploadedReference, index: number) {
  return {
    id: `${jobId}-upload-${index + 1}`,
    role: ref.role ?? "other",
    sort_order: index,
    preview_url: `${config.appBaseUrl}/api/media/file?key=${encodeURIComponent(ref.path)}`
  };
}

export async function GET(request: Request) {
  try {
    await prepareQueuedJobsForDispatch();
    const { searchParams } = new URL(request.url);
    const includeRefs = searchParams.get("includeRefs") !== "0";
    const includePromptsParam = searchParams.get("includePrompts");
    const includePrompts = includePromptsParam == null ? includeRefs : includePromptsParam !== "0";
    const rawLimit = Number.parseInt(searchParams.get("limit") ?? "50", 10);
    const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(100, rawLimit)) : 50;
    const data = await listJobs({ includeRefs, includePrompts, limit });
    return NextResponse.json({ data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load jobs.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const vaguePrompt = String(form.get("vaguePrompt") ?? "").trim();
    const frameworkIdRaw = String(form.get("frameworkId") ?? "").trim();
    const frameworkId = frameworkIdRaw || null;
    const mode = (String(form.get("mode") ?? "auto") as JobMode) === "approval" ? "approval" : "auto";
    const rawBatchSize = Number(form.get("batchSize") ?? "1");
    const requestedBatchSize = Number.isFinite(rawBatchSize) ? Math.max(1, Math.min(20, rawBatchSize)) : 1;
    const rawGeminiModel = String(form.get("geminiModel") ?? "").trim();
    const selectedGeminiModel = normalizeGeminiImageModel(rawGeminiModel);
    const productRefs = JSON.parse(String(form.get("productRefs") ?? "[]")) as ProductReference[];
    const urlRefs = JSON.parse(String(form.get("urlRefs") ?? "[]")) as UrlReference[];
    const uploadedRefs = JSON.parse(String(form.get("uploadedRefs") ?? "[]")) as UploadedReference[];
    const productContext = parseProductContext(
      (() => {
        const raw = String(form.get("productContext") ?? "").trim();
        if (!raw) return null;
        try {
          return JSON.parse(raw) as ProductContext;
        } catch {
          return null;
        }
      })()
    );
    const files = form.getAll("files").filter((entry): entry is File => entry instanceof File);

    if (!vaguePrompt) return NextResponse.json({ error: "vaguePrompt is required" }, { status: 400 });
    const batchSize = requestedBatchSize;

    const generationParams: Record<string, unknown> = {};
    if (productContext) generationParams.productContext = productContext;
    if (selectedGeminiModel) generationParams.geminiModel = selectedGeminiModel;
    const persistedGenerationParams = Object.keys(generationParams).length ? generationParams : null;

    const createdJobIds: string[] = [];
    const createTasks = Array.from({ length: batchSize }, async (_, variantIndexZeroBased) => {
      const variant = variantIndexZeroBased + 1;
      const prompt = batchSize === 1 ? vaguePrompt : `${vaguePrompt} (variant ${variant})`;
      const created = await createJob({
        prompt,
        frameworkId,
        mode,
        variantIndex: variant,
        generationParams: persistedGenerationParams,
        controlSource: "ui",
        refsJson: []
      });

      const refs: JobReferencePreview[] = [];
      let sortOrder = 0;

      for (const ref of productRefs) {
        if (!ref.url?.trim()) continue;
        refs.push({
          id: `${created.id}-product-${sortOrder + 1}`,
          role: ref.role ?? "base_product",
          sort_order: sortOrder,
          preview_url: ref.url.trim()
        });
        sortOrder += 1;
      }

      for (const ref of urlRefs) {
        if (!ref.url?.trim()) continue;
        refs.push({
          id: `${created.id}-url-${sortOrder + 1}`,
          role: ref.role ?? "other",
          sort_order: sortOrder,
          preview_url: ref.url.trim()
        });
        sortOrder += 1;
      }

      for (let i = 0; i < uploadedRefs.length; i += 1) {
        const normalized = await normalizeUploadedReference(created.id, uploadedRefs[i], sortOrder + i);
        refs.push(normalized);
      }
      sortOrder += uploadedRefs.length;

      for (let i = 0; i < files.length; i += 1) {
        const stored = await saveMediaBuffer({
          kind: "references",
          jobId: created.id,
          filename: files[i].name || `reference-${i + 1}.png`,
          bytes: Buffer.from(await files[i].arrayBuffer())
        });
        refs.push({
          id: `${created.id}-file-${sortOrder + i + 1}`,
          role: "other",
          sort_order: sortOrder + i,
          preview_url: stored.publicUrl
        });
      }

      const { updateJob } = await import("@/lib/notion-store");
      await updateJob(created.id, { reference_previews: refs, queueState: "pending" });
      createdJobIds.push(created.id);
      void dispatchJob(created.id);
    });

    await Promise.all(createTasks);

    return NextResponse.json({ ok: true, jobIds: createdJobIds }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to create jobs.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
