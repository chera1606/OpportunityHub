import { SseChunkDecoder } from "@/lib/stream-parser";
import type { StreamEvent } from "@/lib/types/stream";

export const SSE_RESPONSE_HEADERS = {
  "Content-Type": "text/event-stream",
  "Cache-Control": "no-cache, no-transform",
  Connection: "keep-alive",
  "X-Accel-Buffering": "no",
} as const;

type DoneEventPayload = Extract<StreamEvent, { type: "done" }>;

/**
 * Proxies an upstream SSE stream to the browser without buffering non-terminal tokens,
 * awaits `onDone` before forwarding the final `done` frame so persistence completes
 * before the client observes completion, and cancels the upstream reader on abort.
 */
export function createSseProxyResponse(params: {
  upstream: ReadableStream<Uint8Array>;
  onEvent?: (event: StreamEvent) => Promise<void> | void;
  onDone?: (doneEvent: DoneEventPayload) => Promise<void> | void;
  onError?: (reason?: "abort" | "error") => Promise<void> | void;
}): Response {
  const reader = params.upstream.getReader();
  const decoder = new SseChunkDecoder();
  let finalized = false;

  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { value, done } = await reader.read();
        if (done) {
          for (const msg of decoder.flush()) {
            if (msg.event) {
              await params.onEvent?.(msg.event);
              if (msg.event.type === "done" && !finalized) {
                finalized = true;
                await params.onDone?.(msg.event);
              } else if (msg.event.type === "error" && !finalized) {
                finalized = true;
                await params.onError?.("error");
              }
            }
          }
          controller.close();
          return;
        }

        if (value) {
          const decoded = decoder.push(value);
          for (const msg of decoded) {
            if (msg.event) {
              await params.onEvent?.(msg.event);
              if (msg.event.type === "done" && !finalized) {
                finalized = true;
                await params.onDone?.(msg.event);
              } else if (msg.event.type === "error" && !finalized) {
                finalized = true;
                await params.onError?.("error");
              }
            }
          }
          controller.enqueue(value);
        }
      } catch (err) {
        if (!finalized) {
          finalized = true;
          await params.onError?.("error");
        }
        const message =
          err instanceof Error && err.message
            ? err.message
            : "Connection interrupted while streaming response.";
        const fallbackFrame = `event: error\ndata: ${JSON.stringify({
          type: "error",
          code: "STREAM_INTERRUPTED",
          message,
          retryable: true,
        })}\n\n`;
        try {
          controller.enqueue(new TextEncoder().encode(fallbackFrame));
          controller.close();
        } catch {
          // Ignore if controller is already closed/errored
        }
      }
    },
    async cancel(reason) {
      if (!finalized) {
        finalized = true;
        await params.onError?.("abort");
      }
      try {
        await reader.cancel(reason);
      } catch {
        // Ignore upstream cleanup errors when client aborts
      }
    },
  });

  return new Response(body, {
    status: 200,
    headers: SSE_RESPONSE_HEADERS,
  });
}

