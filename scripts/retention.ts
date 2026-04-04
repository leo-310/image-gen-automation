import "@/lib/load-env";
import { runRetentionCleanup } from "@/lib/retention";

async function run() {
  const result = await runRetentionCleanup(1000, 5);
  console.log(`Deleted ${result.deletedJobs} jobs older than 30 days across ${result.batches} batch(es).`);
}

run().catch((error) => {
  console.error("Retention cleanup failed:", error);
  process.exit(1);
});
