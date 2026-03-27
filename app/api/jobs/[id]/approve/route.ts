import { NextResponse } from "next/server";
import { dispatchJob } from "@/lib/job-dispatch";
import { supabaseAdmin } from "@/lib/supabase-admin";

export const maxDuration = 300;

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as { detailedPrompt?: string };

  const update: Record<string, unknown> = {
    status: "queued",
    updated_at: new Date().toISOString()
  };
  if (body.detailedPrompt?.trim()) update.detailed_prompt = body.detailedPrompt.trim();

  const { error } = await supabaseAdmin.from("generation_jobs").update(update).eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await dispatchJob(id);
  return NextResponse.json({ ok: true });
}
