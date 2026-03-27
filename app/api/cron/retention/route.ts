import { NextResponse } from "next/server";
import { runRetentionCleanup } from "@/lib/retention";

export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token");
  if (!process.env.CRON_SECRET || token !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const result = await runRetentionCleanup(1000);
  return NextResponse.json({ ok: true, ...result });
}
