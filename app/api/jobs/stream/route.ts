import { listJobs } from "@/lib/notion-store";
import { prepareQueuedJobsForDispatch } from "@/lib/jobs";

const STREAM_ACTIVE_STATUSES = new Set(["queued", "processing_prompt", "awaiting_approval", "generating_image"]);

export async function GET() {
  const stream = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder();
      let closed = false;

      const send = async () => {
        if (closed) return;
        try {
          const queued = await prepareQueuedJobsForDispatch();
          const jobs = await listJobs({ includeRefs: false, includePrompts: false, limit: 25 });
          const active = jobs.filter((job) => STREAM_ACTIVE_STATUSES.has(job.status));
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ jobs: active, queued })}\n\n`));
        } catch (error) {
          const message = error instanceof Error ? error.message : "stream failure";
          controller.enqueue(encoder.encode(`event: error\ndata: ${JSON.stringify({ error: message })}\n\n`));
        }
      };

      void send();
      const timer = setInterval(() => {
        void send();
      }, 5000);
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
