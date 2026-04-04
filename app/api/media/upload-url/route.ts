import { NextResponse } from "next/server";
import { saveMediaBuffer } from "@/lib/media-store";

export const maxDuration = 300;

export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const folder = String(form.get("folder") ?? "incoming").trim();
    const jobId = folder.replace(/[^a-zA-Z0-9_-]+/g, "-") || "incoming";
    const file = form.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "file is required" }, { status: 400 });
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    const stored = await saveMediaBuffer({
      kind: "references",
      jobId,
      filename: file.name || "image.png",
      bytes
    });

    return NextResponse.json({
      data: {
        path: stored.key,
        publicUrl: stored.publicUrl
      }
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to upload media.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
