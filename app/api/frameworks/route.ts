import { NextResponse } from "next/server";
import { createFrameworkTemplateJson } from "@/lib/frameworks";
import { supabaseAdmin } from "@/lib/supabase-admin";

export async function GET() {
  const { data, error } = await supabaseAdmin
    .from("framework_templates")
    .select("*")
    .order("updated_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data });
}

export async function POST(request: Request) {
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

  const { data, error } = await supabaseAdmin
    .from("framework_templates")
    .insert({
      name: body.name.trim(),
      template_json: templateJson,
      updated_at: new Date().toISOString()
    })
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data }, { status: 201 });
}
