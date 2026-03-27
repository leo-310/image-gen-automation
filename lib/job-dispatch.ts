import { after } from "next/server";
import { processJob } from "@/lib/jobs";
import { enqueueJob, getQueue } from "@/lib/queue";

export async function dispatchJob(jobId: string): Promise<void> {
  if (getQueue()) {
    await enqueueJob(jobId);
    return;
  }

  after(async () => {
    try {
      await processJob(jobId);
    } catch (error) {
      console.error(`[jobs] deferred processing failed for ${jobId}:`, error);
    }
  });
}
