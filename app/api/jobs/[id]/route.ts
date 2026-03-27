import { NextResponse } from "next/server";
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
