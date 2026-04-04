import "@/lib/load-env";
import { createWorker } from "@/lib/queue";
import { prepareQueuedJobsForDispatch } from "@/lib/jobs";

const worker = createWorker();

if (!worker) {
  console.log("[worker] running sync-only mode (distributed queue disabled)");
}

worker?.on("completed", (job) => {
  console.log(`[worker] completed job ${job.id}`);
});

worker?.on("failed", (job, error) => {
  console.error(`[worker] failed job ${job?.id}:`, error.message);
});

console.log("[worker] started");

const syncLoop = setInterval(() => {
  void prepareQueuedJobsForDispatch().catch((error) => {
    console.error("[worker] notion sync failed:", error);
  });
}, 5000);

void prepareQueuedJobsForDispatch().catch((error) => {
  console.error("[worker] initial notion sync failed:", error);
});

process.on("SIGINT", () => clearInterval(syncLoop));
process.on("SIGTERM", () => clearInterval(syncLoop));
