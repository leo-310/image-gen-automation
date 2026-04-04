import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { config } from "@/lib/config";
import { decryptSecret, encryptSecret } from "@/lib/crypto";

type RuntimeSettingsRecord = {
  openai_api_key_enc?: string;
  gemini_api_key_enc?: string;
  daily_cap_usd?: number;
  batch_cap_usd?: number;
  soft_threshold_percent?: number;
  updated_at?: string;
};

const settingsDir = path.join(process.cwd(), config.dataDirectory);
const settingsPath = path.join(settingsDir, "settings.json");

async function ensureSettingsDir(): Promise<void> {
  await mkdir(settingsDir, { recursive: true });
}

async function readSettingsFile(): Promise<RuntimeSettingsRecord> {
  await ensureSettingsDir();
  try {
    const raw = await readFile(settingsPath, "utf8");
    const parsed = JSON.parse(raw) as RuntimeSettingsRecord;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

async function writeSettingsFile(data: RuntimeSettingsRecord): Promise<void> {
  await ensureSettingsDir();
  await writeFile(settingsPath, JSON.stringify(data, null, 2), "utf8");
}

export async function getRuntimeSettings(): Promise<RuntimeSettingsRecord> {
  return readSettingsFile();
}

export async function updateRuntimeSettings(input: {
  openAiApiKey?: string;
  geminiApiKey?: string;
  dailyCapUsd?: number;
  batchCapUsd?: number;
  softThresholdPercent?: number;
}): Promise<RuntimeSettingsRecord> {
  const current = await readSettingsFile();
  const next: RuntimeSettingsRecord = {
    ...current,
    updated_at: new Date().toISOString()
  };

  if (typeof input.openAiApiKey === "string") next.openai_api_key_enc = encryptSecret(input.openAiApiKey);
  if (typeof input.geminiApiKey === "string") next.gemini_api_key_enc = encryptSecret(input.geminiApiKey);
  if (typeof input.dailyCapUsd === "number") next.daily_cap_usd = input.dailyCapUsd;
  if (typeof input.batchCapUsd === "number") next.batch_cap_usd = input.batchCapUsd;
  if (typeof input.softThresholdPercent === "number") next.soft_threshold_percent = input.softThresholdPercent;

  await writeSettingsFile(next);
  return next;
}

export function resolveOpenAiKey(settings: RuntimeSettingsRecord): string {
  return decryptSecret(settings.openai_api_key_enc) || config.openAiApiKey;
}

export function resolveGeminiKey(settings: RuntimeSettingsRecord): string {
  return decryptSecret(settings.gemini_api_key_enc) || config.geminiApiKey;
}
