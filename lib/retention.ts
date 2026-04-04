import { deleteMediaKeys } from "@/lib/media-store";
import { deleteJob, listJobs } from "@/lib/notion-store";

export async function runRetentionCleanup(
  maxRows = 500,
  maxBatches = 5
): Promise<{ deletedJobs: number; batches: number }> {
  const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
  let deletedJobs = 0;
  let batches = 0;

  for (let batch = 0; batch < maxBatches; batch += 1) {
    const jobs = await listJobs({ includeRefs: true, includePrompts: false, limit: maxRows });
    const oldJobs = jobs
      .filter((job) => new Date(job.created_at).getTime() < cutoff)
      .slice(0, maxRows);

    if (!oldJobs.length) break;

    for (const job of oldJobs) {
      await deleteMediaKeys((job.generated_assets ?? []).map((asset) => String(asset.storage_path ?? "")).filter(Boolean));
      await deleteJob(job.id);
    }

    deletedJobs += oldJobs.length;
    batches += 1;

    if (oldJobs.length < maxRows) break;
  }

  return { deletedJobs, batches };
}
