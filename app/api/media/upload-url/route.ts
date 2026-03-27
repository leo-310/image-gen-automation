import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { config } from "@/lib/config";
import { supabaseAdmin } from "@/lib/supabase-admin";

export async function POST(request: Request) {
  const body = (await request.json()) as { filename?: string; folder?: string };
  const originalName = body.filename?.trim() || "image.png";
  const ext = originalName.includes(".") ? originalName.split(".").pop() : "png";
  const folder = body.folder?.trim() || "adhoc";
  const path = `${folder}/${Date.now()}-${randomUUID()}.${ext}`;

  const { data, error } = await supabaseAdmin.storage
    .from(config.referencesBucket)
    .createSignedUploadUrl(path);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data: { ...data, path, bucket: config.referencesBucket } });
}
