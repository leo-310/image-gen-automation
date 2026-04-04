import { NextResponse } from "next/server";
import { runRetentionCleanup } from "@/lib/retention";

export const maxDuration = 300;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const token = searchParams.get("token");
  if (!process.env.CRON_SECRET || token !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rawMaxRows = Number.parseInt(searchParams.get("maxRows") ?? "1000", 10);
  const rawMaxBatches = Number.parseInt(searchParams.get("maxBatches") ?? "5", 10);
  const maxRows = Number.isFinite(rawMaxRows) ? Math.max(100, Math.min(5000, rawMaxRows)) : 1000;
  const maxBatches = Number.isFinite(rawMaxBatches) ? Math.max(1, Math.min(20, rawMaxBatches)) : 5;

  const result = await runRetentionCleanup(maxRows, maxBatches);
  return NextResponse.json({ ok: true, ...result });
}
