import { NextRequest } from "next/server";
import { normalizeRoomCodeInput } from "@/lib/auth";
import { getRealtimeHub } from "@/lib/realtime-hub";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code: rawCode } = await params;
  const code = normalizeRoomCodeInput(rawCode);
  const peerId = req.nextUrl.searchParams.get("peerId") || "observer";
  const sinceSeq = Number(req.nextUrl.searchParams.get("since") || "0");

  const hub = getRealtimeHub();
  const encoder = new TextEncoder();

  let unsubscribe: (() => void) | null = null;
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const sendRaw = (text: string) => {
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          // Stream closed
        }
      };

      // Replay any missed events since cursor
      const backlog = hub.getEventsSince(code, peerId, sinceSeq);
      sendRaw(
        `event: connected\ndata: ${JSON.stringify({
          latestSeq: backlog.latestSeq,
          peers: backlog.peers,
          waitingPeers: backlog.waitingPeers,
        })}\n\n`
      );

      for (const ev of backlog.events) {
        sendRaw(`id: ${ev.seq}\nevent: room\ndata: ${JSON.stringify(ev)}\n\n`);
      }

      unsubscribe = hub.subscribe(code, peerId, (ev) => {
        sendRaw(`id: ${ev.seq}\nevent: room\ndata: ${JSON.stringify(ev)}\n\n`);
      });

      heartbeatTimer = setInterval(() => {
        hub.heartbeatPeer(code, peerId);
        sendRaw(`: keepalive ${Date.now()}\n\n`);
      }, 10_000);

      req.signal.addEventListener("abort", () => {
        if (heartbeatTimer) clearInterval(heartbeatTimer);
        if (unsubscribe) unsubscribe();
        try {
          controller.close();
        } catch {
          // Ignore already closed
        }
      });
    },
    cancel() {
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      if (unsubscribe) unsubscribe();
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
