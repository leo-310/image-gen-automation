import { NextResponse } from "next/server";
import { enqueueJob } from "@/lib/queue";
import { supabaseAdmin } from "@/lib/supabase-admin";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { error } = await supabaseAdmin
    .from("generation_jobs")
    .update({
      status: "queued",
      error_message: null,
      updated_at: new Date().toISOString()
    })
    .eq("id", id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  await enqueueJob(id);
  return NextResponse.json({ ok: true });
}
