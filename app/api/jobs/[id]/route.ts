import { NextResponse } from "next/server";
import { deleteMediaKeys } from "@/lib/media-store";
import { deleteJob, getJob } from "@/lib/notion-store";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const job = await getJob(id);
    return NextResponse.json({
      data: {
        ...job,
        references: job.reference_previews ?? [],
        assets: job.generated_assets ?? [],
        events: job.events ?? []
      }
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Job not found.";
    return NextResponse.json({ error: message }, { status: 404 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const job = await getJob(id);
    await deleteMediaKeys([
      ...(job.generated_assets ?? []).map((asset) => String(asset.storage_path ?? "")).filter(Boolean)
    ]);
    await deleteJob(id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to delete job.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
