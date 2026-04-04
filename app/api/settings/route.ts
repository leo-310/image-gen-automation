import { NextResponse } from "next/server";
import { config } from "@/lib/config";
import { getRuntimeSettings, resolveGeminiKey, resolveOpenAiKey, updateRuntimeSettings } from "@/lib/runtime-settings";

export async function GET() {
  const data = await getRuntimeSettings();

  return NextResponse.json({
    data: {
      hasOpenAiKey: Boolean(resolveOpenAiKey(data)),
      hasGeminiKey: Boolean(resolveGeminiKey(data)),
      dailyCapUsd: Number(data.daily_cap_usd ?? config.defaultDailyCapUsd),
      batchCapUsd: Number(data.batch_cap_usd ?? config.defaultBatchCapUsd),
      softThresholdPercent: Number(data.soft_threshold_percent ?? config.defaultSoftThresholdPercent)
    }
  });
}

export async function PUT(request: Request) {
  const body = (await request.json()) as {
    openAiApiKey?: string;
    geminiApiKey?: string;
    dailyCapUsd?: number;
    batchCapUsd?: number;
    softThresholdPercent?: number;
  };

  const data = await updateRuntimeSettings(body);
  return NextResponse.json({ ok: true, data });
}
