import { config } from "@/lib/config";
import { supabaseAdmin } from "@/lib/supabase-admin";

export async function runRetentionCleanup(maxRows = 500): Promise<{ deletedJobs: number }> {
  const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const { data: oldJobs, error: fetchError } = await supabaseAdmin
    .from("generation_jobs")
    .select("id")
    .lt("created_at", cutoff)
    .limit(maxRows);
  if (fetchError) throw fetchError;

  const ids = (oldJobs ?? []).map((job) => String(job.id));
  if (!ids.length) return { deletedJobs: 0 };

  const { data: refs } = await supabaseAdmin
    .from("job_reference_images")
    .select("source_path,source_type")
    .in("job_id", ids);

  const refPaths = (refs ?? [])
    .filter((ref) => ref.source_type === "upload")
    .map((ref) => String(ref.source_path));
  if (refPaths.length) {
    await supabaseAdmin.storage.from(config.referencesBucket).remove(refPaths);
  }

  const { data: assets } = await supabaseAdmin
    .from("generated_assets")
    .select("storage_path")
    .in("job_id", ids);
  const outputPaths = (assets ?? []).map((asset) => String(asset.storage_path));
  if (outputPaths.length) {
    await supabaseAdmin.storage.from(config.outputsBucket).remove(outputPaths);
  }

  await supabaseAdmin.from("generation_jobs").delete().in("id", ids);
  return { deletedJobs: ids.length };
}
