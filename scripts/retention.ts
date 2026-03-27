import "@/lib/load-env";
import { runRetentionCleanup } from "@/lib/retention";

async function run() {
  const result = await runRetentionCleanup(1000);
  console.log(`Deleted ${result.deletedJobs} jobs older than 30 days.`);
}

run().catch((error) => {
  console.error("Retention cleanup failed:", error);
  process.exit(1);
});
