import { NextResponse } from "next/server";
import { dispatchJob } from "@/lib/job-dispatch";
import { updateJob } from "@/lib/notion-store";

export const maxDuration = 300;

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await updateJob(id, {
      status: "queued",
      error_message: null,
      queueState: "pending"
    });

    await dispatchJob(id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to retry job.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
