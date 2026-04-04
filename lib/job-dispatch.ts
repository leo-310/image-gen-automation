import { config } from "@/lib/config";
import { processJob } from "@/lib/jobs";
import { enqueueJob, getQueue } from "@/lib/queue";

const localConcurrency = Math.max(1, config.queueConcurrency);
const pendingLocalJobs: string[] = [];
let activeLocalJobs = 0;

function pumpLocalJobs(): void {
  while (activeLocalJobs < localConcurrency && pendingLocalJobs.length > 0) {
    const nextJobId = pendingLocalJobs.shift();
    if (!nextJobId) continue;

    activeLocalJobs += 1;
    void processJob(nextJobId)
      .catch((error) => {
        console.error(`[jobs] local processing failed for ${nextJobId}:`, error);
      })
      .finally(() => {
        activeLocalJobs -= 1;
        pumpLocalJobs();
      });
  }
}

function enqueueLocal(jobId: string): void {
  pendingLocalJobs.push(jobId);
  pumpLocalJobs();
}

export async function dispatchJob(jobId: string): Promise<void> {
  if (getQueue()) {
    void enqueueJob(jobId).catch((error) => {
      console.error(`[jobs] enqueue failed for ${jobId}, falling back to inline processing:`, error);
      enqueueLocal(jobId);
    });
    return;
  }

  enqueueLocal(jobId);
}
