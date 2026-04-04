import path from "node:path";
import { NextResponse } from "next/server";
import { readMediaBuffer } from "@/lib/media-store";

function contentTypeFromKey(key: string): string {
  const ext = path.extname(key).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".webp") return "image/webp";
  if (ext === ".gif") return "image/gif";
  return "application/octet-stream";
}

export async function GET(request: Request) {
  try {
    const key = new URL(request.url).searchParams.get("key") ?? "";
    if (!key) return NextResponse.json({ error: "key is required" }, { status: 400 });

    const bytes = await readMediaBuffer(key);
    const body = new Uint8Array(bytes);
    return new Response(body, {
      headers: {
        "Content-Type": contentTypeFromKey(key),
        "Cache-Control": "public, max-age=31536000, immutable"
      }
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Media not found.";
    return NextResponse.json({ error: message }, { status: 404 });
  }
}
