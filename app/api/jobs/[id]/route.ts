import { NextResponse } from "next/server";
import { config } from "@/lib/config";
import { supabaseAdmin } from "@/lib/supabase-admin";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { data: job, error: jobError } = await supabaseAdmin
    .from("generation_jobs")
    .select("*")
    .eq("id", id)
    .single();
  if (jobError) return NextResponse.json({ error: jobError.message }, { status: 404 });

  const [refs, assets, events] = await Promise.all([
    supabaseAdmin.from("job_reference_images").select("*").eq("job_id", id).order("sort_order"),
    supabaseAdmin.from("generated_assets").select("*").eq("job_id", id).order("created_at"),
    supabaseAdmin.from("job_events").select("*").eq("job_id", id).order("created_at")
  ]);

  return NextResponse.json({
    data: {
      ...job,
      references: refs.data ?? [],
      assets: assets.data ?? [],
      events: events.data ?? []
    }
  });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;

  const [refsResult, assetsResult] = await Promise.all([
    supabaseAdmin.from("job_reference_images").select("source_type, source_path").eq("job_id", id),
    supabaseAdmin.from("generated_assets").select("storage_path").eq("job_id", id)
  ]);

  if (refsResult.error) {
    return NextResponse.json({ error: refsResult.error.message }, { status: 500 });
  }

  if (assetsResult.error) {
    return NextResponse.json({ error: assetsResult.error.message }, { status: 500 });
  }

  const referencePaths = (refsResult.data ?? [])
    .filter((ref) => ref.source_type === "upload" && ref.source_path)
    .map((ref) => ref.source_path);
  const outputPaths = (assetsResult.data ?? [])
    .map((asset) => asset.storage_path)
    .filter(Boolean);

  if (referencePaths.length) {
    await supabaseAdmin.storage.from(config.referencesBucket).remove(referencePaths);
  }

  if (outputPaths.length) {
    await supabaseAdmin.storage.from(config.outputsBucket).remove(outputPaths);
  }

  const { error } = await supabaseAdmin.from("generation_jobs").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ ok: true });
}
