import { NextResponse } from "next/server";
import { dispatchJob } from "@/lib/job-dispatch";
import { copyMedia } from "@/lib/media-store";
import { createJob, getJob, updateJob } from "@/lib/notion-store";
import type { JobReferencePreview } from "@/lib/notion-store";

export const maxDuration = 300;

type UploadedReference = {
  path?: string;
  role?: string;
};

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as { changes?: string; assetUrl?: string; uploadedRefs?: UploadedReference[] };
    const changes = String(body.changes ?? "").trim();
    const assetUrl = String(body.assetUrl ?? "").trim();
    const uploadedRefs = Array.isArray(body.uploadedRefs) ? body.uploadedRefs : [];

    if (!changes) {
      return NextResponse.json({ error: "changes are required" }, { status: 400 });
    }

    const job = await getJob(id);
    const baselinePrompt = job.detailed_prompt?.trim() || job.vague_prompt;
    const newVaguePrompt = [
      "Use the existing generated image and original prompt as the baseline.",
      `Original expanded prompt: ${baselinePrompt}`,
      `Requested changes: ${changes}`,
      "Preserve image quality, realism, texture fidelity, lighting consistency, and sharp detail unless the user explicitly asks to change them."
    ].join("\n\n");

    const created = await createJob({
      prompt: newVaguePrompt,
      frameworkId: job.framework_id,
      mode: "auto",
      variantIndex: 1,
      generationParams: {
        displayPrompt: `Improvise: ${changes}`,
        hideExpandedPrompt: true,
        jobOrigin: "improvise"
      },
      controlSource: "ui",
      refsJson: []
    });

    const refs: JobReferencePreview[] = [];
    let sortOrder = 0;

    if (assetUrl) {
      refs.push({
        id: `${created.id}-asset-base`,
        role: "base_product",
        sort_order: sortOrder,
        preview_url: assetUrl
      });
      sortOrder += 1;
    }

    for (let i = 0; i < uploadedRefs.length; i += 1) {
      const path = String(uploadedRefs[i].path ?? "").trim();
      if (!path) continue;
      const copied = await copyMedia({ sourceKey: path, kind: "references", jobId: created.id });
      refs.push({
        id: `${created.id}-upload-${i + 1}`,
        role: uploadedRefs[i].role ?? "other",
        sort_order: sortOrder,
        preview_url: copied.publicUrl
      });
      sortOrder += 1;
    }

    for (const ref of job.reference_previews ?? []) {
      refs.push({
        id: `${created.id}-ref-${sortOrder + 1}`,
        role: ref.role,
        sort_order: sortOrder,
        preview_url: ref.preview_url
      });
      sortOrder += 1;
    }

    await updateJob(created.id, { reference_previews: refs, queueState: "pending" });
    await dispatchJob(created.id);
    return NextResponse.json({ ok: true, jobId: created.id }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to create improvised job.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
