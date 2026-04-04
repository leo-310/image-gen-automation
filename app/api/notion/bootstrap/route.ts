import { NextResponse } from "next/server";
import { bootstrapNotionDatabases } from "@/lib/notion-store";

export const maxDuration = 300;

export async function POST() {
  try {
    const data = await bootstrapNotionDatabases();
    return NextResponse.json({ ok: true, data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to bootstrap Notion databases.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
