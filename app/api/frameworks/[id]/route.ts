import { NextResponse } from "next/server";
import { createFrameworkTemplateJson } from "@/lib/frameworks";
import { supabaseAdmin } from "@/lib/supabase-admin";

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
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

  const { data, error } = await supabaseAdmin
    .from("framework_templates")
    .update({
      ...(body.name ? { name: body.name } : {}),
      ...(templateJson ? { template_json: templateJson } : {}),
      updated_at: new Date().toISOString()
    })
    .eq("id", id)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const { error } = await supabaseAdmin.from("framework_templates").delete().eq("id", id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
