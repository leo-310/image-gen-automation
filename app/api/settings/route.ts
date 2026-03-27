import { NextResponse } from "next/server";
import { config } from "@/lib/config";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { supabaseAdmin } from "@/lib/supabase-admin";

export async function GET() {
  const { data, error } = await supabaseAdmin.from("app_settings").select("*").eq("id", 1).single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({
    data: {
      hasOpenAiKey: Boolean(decryptSecret(data.openai_api_key_enc)),
      hasGeminiKey: Boolean(decryptSecret(data.gemini_api_key_enc)),
      dailyCapUsd: Number(data.daily_cap_usd ?? config.defaultDailyCapUsd),
      batchCapUsd: Number(data.batch_cap_usd ?? config.defaultBatchCapUsd),
      softThresholdPercent: Number(
        data.soft_threshold_percent ?? config.defaultSoftThresholdPercent
      )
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

  const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof body.openAiApiKey === "string") update.openai_api_key_enc = encryptSecret(body.openAiApiKey);
  if (typeof body.geminiApiKey === "string") update.gemini_api_key_enc = encryptSecret(body.geminiApiKey);
  if (typeof body.dailyCapUsd === "number") update.daily_cap_usd = body.dailyCapUsd;
  if (typeof body.batchCapUsd === "number") update.batch_cap_usd = body.batchCapUsd;
  if (typeof body.softThresholdPercent === "number") {
    update.soft_threshold_percent = body.softThresholdPercent;
  }

  const { data, error } = await supabaseAdmin
    .from("app_settings")
    .update(update)
    .eq("id", 1)
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ ok: true, data });
}
