import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "image-automation-workbench",
    timestamp: new Date().toISOString()
  });
}
