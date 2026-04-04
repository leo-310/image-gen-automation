import { NextResponse } from "next/server";
import { dispatchJob } from "@/lib/job-dispatch";
import { updateJob } from "@/lib/notion-store";

export const maxDuration = 300;

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json().catch(() => ({}))) as { detailedPrompt?: string };

    await updateJob(id, {
      status: "queued",
      detailed_prompt: body.detailedPrompt?.trim() || undefined,
      queueState: "pending"
    });

    await dispatchJob(id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to approve job.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
