import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase-admin";

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const body = (await request.json()) as { name?: string; templateJson?: Record<string, unknown> };
  const { data, error } = await supabaseAdmin
    .from("framework_templates")
    .update({
      ...(body.name ? { name: body.name } : {}),
      ...(body.templateJson ? { template_json: body.templateJson } : {}),
      updated_at: new Date().toISOString()
    })
    .eq("id", id)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data });
}
