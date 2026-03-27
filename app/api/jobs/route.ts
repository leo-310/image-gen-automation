import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { dispatchJob } from "@/lib/job-dispatch";
import { supabaseAdmin } from "@/lib/supabase-admin";
import type { JobMode, ReferenceRole } from "@/lib/types";
import { config } from "@/lib/config";

type UrlReference = { url: string; role: ReferenceRole };
type UploadedReference = { path: string; role: ReferenceRole };
type JobReferencePreview = {
  id: string;
  role: string;
  sort_order: number;
  preview_url: string | null;
};

export const maxDuration = 300;

async function uploadReferenceFile(jobId: string, file: File, index: number): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const ext = file.name.includes(".") ? file.name.split(".").pop() : "png";
  const path = `${jobId}/${index + 1}-${randomUUID()}.${ext}`;

  const { error } = await supabaseAdmin.storage
    .from(config.referencesBucket)
    .upload(path, Buffer.from(arrayBuffer), {
      contentType: file.type || "application/octet-stream",
      upsert: false
    });
  if (error) throw new Error(error.message);
  return path;
}

async function copyUploadedReference(jobId: string, tempPath: string, index: number): Promise<string> {
  const ext = tempPath.includes(".") ? tempPath.split(".").pop() : "png";
  const destinationPath = `${jobId}/${index + 1}-${randomUUID()}.${ext}`;
  const { error } = await supabaseAdmin.storage
    .from(config.referencesBucket)
    .copy(tempPath, destinationPath);
  if (error) throw new Error(error.message);
  return destinationPath;
}

export async function GET() {
  const { data: jobs, error } = await supabaseAdmin
    .from("generation_jobs")
    .select("*, generated_assets(*)")
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const jobIds = (jobs ?? []).map((job) => job.id);
  let previewsByJobId = new Map<string, JobReferencePreview[]>();

  if (jobIds.length) {
    const { data: refs, error: refsError } = await supabaseAdmin
      .from("job_reference_images")
      .select("id, job_id, source_type, source_path, source_url, role, sort_order")
      .in("job_id", jobIds)
      .order("sort_order", { ascending: true });

    if (refsError) return NextResponse.json({ error: refsError.message }, { status: 500 });

    const uploadRefs = (refs ?? []).filter((ref) => ref.source_type === "upload");
    const signedUploads = await Promise.all(
      uploadRefs.map(async (ref) => {
        const { data: signed } = await supabaseAdmin.storage
          .from(config.referencesBucket)
          .createSignedUrl(ref.source_path, 3600);
        return [ref.id, signed?.signedUrl ?? null] as const;
      })
    );
    const signedMap = new Map(signedUploads);

    previewsByJobId = (refs ?? []).reduce((map, ref) => {
      const existing = map.get(ref.job_id) ?? [];
      existing.push({
        id: ref.id,
        role: ref.role,
        sort_order: ref.sort_order,
        preview_url: ref.source_type === "url" ? (ref.source_url ?? ref.source_path) : (signedMap.get(ref.id) ?? null)
      });
      map.set(ref.job_id, existing);
      return map;
    }, new Map<string, JobReferencePreview[]>());
  }

  return NextResponse.json({
    data: (jobs ?? []).map((job) => ({
      ...job,
      reference_previews: previewsByJobId.get(job.id) ?? []
    }))
  });
}

export async function POST(request: Request) {
  const form = await request.formData();
  const vaguePrompt = String(form.get("vaguePrompt") ?? "").trim();
  const frameworkIdRaw = String(form.get("frameworkId") ?? "").trim();
  const frameworkId = frameworkIdRaw || null;
  const mode = (String(form.get("mode") ?? "auto") as JobMode) === "approval" ? "approval" : "auto";
  const batchSize = Math.max(1, Math.min(20, Number(form.get("batchSize") ?? "1")));
  const fileRoles = JSON.parse(String(form.get("fileRoles") ?? "[]")) as ReferenceRole[];
  const urlRefs = JSON.parse(String(form.get("urlRefs") ?? "[]")) as UrlReference[];
  const uploadedRefs = JSON.parse(String(form.get("uploadedRefs") ?? "[]")) as UploadedReference[];
  const files = form.getAll("files").filter((entry): entry is File => entry instanceof File);
  const tempUploadPaths = [...new Set(uploadedRefs.map((ref) => ref.path?.trim()).filter(Boolean))];

  if (!vaguePrompt) return NextResponse.json({ error: "vaguePrompt is required" }, { status: 400 });

  const createdJobIds: string[] = [];
  try {
    for (let variant = 1; variant <= batchSize; variant += 1) {
      const { data: created, error: createError } = await supabaseAdmin
        .from("generation_jobs")
        .insert({
          vague_prompt: batchSize === 1 ? vaguePrompt : `${vaguePrompt} (variant ${variant})`,
          framework_id: frameworkId,
          mode,
          variant_index: variant,
          status: "queued",
          updated_at: new Date().toISOString()
        })
        .select("id")
        .single();
      if (createError || !created?.id) {
        return NextResponse.json({ error: createError?.message ?? "Failed to create job" }, { status: 500 });
      }

      const jobId = String(created.id);
      createdJobIds.push(jobId);

      let sortOrder = 0;

      for (let i = 0; i < uploadedRefs.length; i += 1) {
        const ref = uploadedRefs[i];
        if (!ref.path?.trim()) continue;
        const filePath = await copyUploadedReference(jobId, ref.path.trim(), i);
        await supabaseAdmin.from("job_reference_images").insert({
          job_id: jobId,
          source_type: "upload",
          source_path: filePath,
          source_url: null,
          role: ref.role ?? "other",
          sort_order: sortOrder
        });
        sortOrder += 1;
      }

      for (let i = 0; i < files.length; i += 1) {
        const filePath = await uploadReferenceFile(jobId, files[i], i + uploadedRefs.length);
        const role = fileRoles[i] ?? "other";
        await supabaseAdmin.from("job_reference_images").insert({
          job_id: jobId,
          source_type: "upload",
          source_path: filePath,
          source_url: null,
          role,
          sort_order: sortOrder
        });
        sortOrder += 1;
      }

      for (const ref of urlRefs) {
        if (!ref.url?.trim()) continue;
        await supabaseAdmin.from("job_reference_images").insert({
          job_id: jobId,
          source_type: "url",
          source_path: ref.url.trim(),
          source_url: ref.url.trim(),
          role: ref.role ?? "other",
          sort_order: sortOrder
        });
        sortOrder += 1;
      }

      await dispatchJob(jobId);
    }
  } finally {
    if (tempUploadPaths.length) {
      try {
        const { error } = await supabaseAdmin.storage.from(config.referencesBucket).remove(tempUploadPaths);
        if (error) {
          console.error("[jobs] temp upload cleanup failed:", error.message);
        }
      } catch (error) {
        console.error("[jobs] temp upload cleanup request failed:", error);
      }
    }
  }

  return NextResponse.json({ ok: true, jobIds: createdJobIds }, { status: 201 });
}
