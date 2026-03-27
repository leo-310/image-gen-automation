import { supabaseAdmin } from "@/lib/supabase-admin";

export async function GET() {
  const stream = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder();
      let closed = false;

      const send = async () => {
        if (closed) return;
        const { data } = await supabaseAdmin
          .from("generation_jobs")
          .select("id,status,updated_at,error_message")
          .order("updated_at", { ascending: false })
          .limit(50);
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(data ?? [])}\n\n`));
      };

      send();
      const timer = setInterval(send, 2000);
      controller.enqueue(encoder.encode("event: ready\ndata: ok\n\n"));

      return () => {
        closed = true;
        clearInterval(timer);
      };
    }
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive"
    }
  });
}
