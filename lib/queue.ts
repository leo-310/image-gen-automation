import { Queue, Worker } from "bullmq";
import { config } from "@/lib/config";
import { processJob } from "@/lib/jobs";

export const queueName = config.queueName;
export const redisConnection = config.distributedQueueEnabled && config.redisUrl
  ? { connection: { url: config.redisUrl } }
  : null;

let queueInstance: Queue | null = null;

export function getQueue(): Queue | null {
  if (!redisConnection) return null;
  if (!queueInstance) {
    queueInstance = new Queue(queueName, redisConnection);
  }
  return queueInstance;
}

export async function enqueueJob(jobId: string): Promise<void> {
  const queue = getQueue();
  if (!queue) {
    void processJob(jobId).catch((error) => {
      console.error(`[jobs] inline processing failed for ${jobId}:`, error);
    });
    return;
  }
  await queue.add("generate", { jobId }, { attempts: 3, backoff: { type: "exponential", delay: 1500 } });
}

export function createWorker(): Worker | null {
  if (!redisConnection) return null;
  return new Worker(
    queueName,
    async (job) => {
      await processJob(String(job.data.jobId));
    },
    { ...redisConnection, concurrency: config.queueConcurrency }
  );
}
