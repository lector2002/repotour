import { startAnalysis } from "@/server/analyze";
import { parseSource } from "@/server/analyze/source";
import type { JobMessage } from "@/server/analyze";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEARTBEAT_MS = 15_000;
const HEARTBEAT_FRAME = ": ping\n\n";

function frame(message: JobMessage): string {
  switch (message.type) {
    case "nexus":
      return `event: nexus\ndata: ${JSON.stringify(message.event)}\n\n`;
    case "progress":
      return `event: progress\ndata: ${JSON.stringify({ message: message.message, done: message.done, total: message.total })}\n\n`;
    case "done":
      return `event: done\ndata: ${JSON.stringify({ sha: message.sha })}\n\n`;
    case "error":
      return `event: error\ndata: ${JSON.stringify({ message: message.message, kind: message.kind })}\n\n`;
  }
}

export function GET(request: Request): Response {
  const url = new URL(request.url);
  const source = parseSource(url.searchParams.get("owner"), url.searchParams.get("repo"));
  if (!source) {
    return Response.json({ message: "Use ?owner=<owner>&repo=<repo>." }, { status: 400 });
  }

  const encoder = new TextEncoder();
  const job = startAnalysis(source);
  let unsubscribe: (() => void) | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;
  let closed = false;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const close = () => {
        if (closed) return;
        closed = true;
        unsubscribe?.();
        if (heartbeat) clearInterval(heartbeat);
        heartbeat = null;
        try {
          controller.close();
        } catch {
          return;
        }
      };
      const send = (text: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          close();
        }
      };
      unsubscribe = job.subscribe((message) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(frame(message)));
        } catch {
          close();
          return;
        }
        if (message.type === "done" || message.type === "error") close();
      });
      const timer = setInterval(() => send(HEARTBEAT_FRAME), HEARTBEAT_MS);
      timer.unref?.();
      heartbeat = timer;
      request.signal.addEventListener("abort", close);
    },
    cancel() {
      closed = true;
      unsubscribe?.();
      if (heartbeat) clearInterval(heartbeat);
      heartbeat = null;
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
