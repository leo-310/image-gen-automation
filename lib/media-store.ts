import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { config } from "@/lib/config";

type MediaKind = "references" | "outputs";

function mediaRoot(): string {
  return path.join(process.cwd(), config.dataDirectory, "media");
}

function keyToAbsolutePath(key: string): string {
  return path.join(mediaRoot(), key);
}

function sanitizeExt(filename: string, fallback: string): string {
  const ext = path.extname(filename || "").replace(/^\./, "").toLowerCase();
  return ext || fallback;
}

async function ensureDirForKey(key: string): Promise<void> {
  await mkdir(path.dirname(keyToAbsolutePath(key)), { recursive: true });
}

export function mediaUrl(key: string): string {
  return `${config.appBaseUrl}/api/media/file?key=${encodeURIComponent(key)}`;
}

export async function saveMediaBuffer(input: {
  kind: MediaKind;
  jobId: string;
  filename: string;
  bytes: Buffer;
}): Promise<{ key: string; publicUrl: string }> {
  const ext = sanitizeExt(input.filename, input.kind === "outputs" ? "png" : "bin");
  const key = `${input.kind}/${input.jobId}/${randomUUID()}.${ext}`;
  await ensureDirForKey(key);
  await writeFile(keyToAbsolutePath(key), input.bytes);
  return { key, publicUrl: mediaUrl(key) };
}

export async function copyMedia(input: {
  sourceKey: string;
  kind: MediaKind;
  jobId: string;
}): Promise<{ key: string; publicUrl: string }> {
  const sourcePath = keyToAbsolutePath(input.sourceKey);
  const ext = sanitizeExt(input.sourceKey, "bin");
  const key = `${input.kind}/${input.jobId}/${randomUUID()}.${ext}`;
  await ensureDirForKey(key);
  const bytes = await readFile(sourcePath);
  await writeFile(keyToAbsolutePath(key), bytes);
  return { key, publicUrl: mediaUrl(key) };
}

export async function readMediaBuffer(key: string): Promise<Buffer> {
  return readFile(keyToAbsolutePath(key));
}

export async function deleteMediaKeys(keys: string[]): Promise<void> {
  await Promise.all(
    keys.filter(Boolean).map(async (key) => {
      try {
        await rm(keyToAbsolutePath(key), { force: true });
      } catch {
        // Ignore best-effort cleanup failures.
      }
    })
  );
}
