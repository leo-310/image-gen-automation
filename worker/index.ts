import "@/lib/load-env";
import { createWorker } from "@/lib/queue";

const worker = createWorker();

if (!worker) {
  console.error("REDIS_URL is not set. Worker not started.");
  process.exit(1);
}

worker.on("completed", (job) => {
  console.log(`[worker] completed job ${job.id}`);
});

worker.on("failed", (job, error) => {
  console.error(`[worker] failed job ${job?.id}:`, error.message);
});

console.log("[worker] started");
