import { NextResponse } from "next/server";
import { createFrameworkTemplateJson } from "@/lib/frameworks";
import { deleteFramework, updateFramework } from "@/lib/notion-store";

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as {
      name?: string;
      templateText?: string;
      templateJson?: Record<string, unknown>;
    };
    const templateJson =
      typeof body.templateText === "string"
        ? createFrameworkTemplateJson(body.templateText)
        : body.templateJson;

    const data = await updateFramework(id, {
      name: body.name,
      templateJson
    });
    return NextResponse.json({ data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to update framework.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await deleteFramework(id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to delete framework.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
