import { NextResponse } from "next/server";
import { createFrameworkTemplateJson } from "@/lib/frameworks";
import { createFramework, listFrameworks } from "@/lib/notion-store";

export async function GET() {
  try {
    const data = await listFrameworks();
    return NextResponse.json({ data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load frameworks.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      name: string;
      templateText?: string;
      templateJson?: Record<string, unknown>;
    };
    if (!body?.name?.trim()) return NextResponse.json({ error: "name is required" }, { status: 400 });

    const templateJson =
      typeof body.templateText === "string"
        ? createFrameworkTemplateJson(body.templateText)
        : (body.templateJson ?? createFrameworkTemplateJson(""));

    const data = await createFramework({ name: body.name.trim(), templateJson });
    return NextResponse.json({ data }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to create framework.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
