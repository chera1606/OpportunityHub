import type { StreamEvent } from "@/lib/types/stream";

export interface ParsedSseMessage {
  id?: string;
  event?: StreamEvent;
  isHeartbeat?: boolean;
}

/**
 * Incremental Server-Sent Events (SSE) parser supporting arbitrary UTF-8 chunk
 * boundaries, partial lines, `id:` tracking, and `: ping` comment heartbeats.
 */
export class SseChunkDecoder {
  private readonly textDecoder = new TextDecoder();
  private buffer = "";

  push(chunk: Uint8Array): ParsedSseMessage[] {
    this.buffer += this.textDecoder.decode(chunk, { stream: true });
    return this.drainFrames(false);
  }

  flush(): ParsedSseMessage[] {
    this.buffer += this.textDecoder.decode();
    return this.drainFrames(true);
  }

  private drainFrames(isEof: boolean): ParsedSseMessage[] {
    const normalized = this.buffer.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    const messages: ParsedSseMessage[] = [];

    let searchStart = 0;
    while (true) {
      const boundary = normalized.indexOf("\n\n", searchStart);
      if (boundary === -1) {
        break;
      }
      const rawBlock = normalized.slice(searchStart, boundary);
      searchStart = boundary + 2;
      const parsed = this.parseBlock(rawBlock);
      if (parsed) {
        messages.push(parsed);
      }
    }

    this.buffer = normalized.slice(searchStart);

    if (isEof && this.buffer.trim()) {
      const parsed = this.parseBlock(this.buffer);
      if (parsed) {
        messages.push(parsed);
      }
      this.buffer = "";
    }

    return messages;
  }

  private parseBlock(rawBlock: string): ParsedSseMessage | null {
    const lines = rawBlock.split("\n");
    let id: string | undefined;
    const dataLines: string[] = [];
    let sawHeartbeat = false;

    for (const line of lines) {
      if (!line) continue;
      if (line.startsWith(":")) {
        sawHeartbeat = true;
        continue;
      }
      if (line.startsWith("id:")) {
        id = line.slice(3).trim();
        continue;
      }
      if (line.startsWith("data:")) {
        const value = line.startsWith("data: ") ? line.slice(6) : line.slice(5);
        dataLines.push(value);
      }
    }

    if (dataLines.length === 0) {
      return sawHeartbeat ? { isHeartbeat: true } : null;
    }

    const jsonText = dataLines.join("\n").trim();
    if (!jsonText) {
      return sawHeartbeat ? { isHeartbeat: true } : null;
    }

    try {
      const parsed = JSON.parse(jsonText) as StreamEvent;
      if (!parsed || typeof parsed.type !== "string") {
        return null;
      }
      return { id, event: parsed };
    } catch {
      return null;
    }
  }
}

export async function consumeSseStream(
  stream: ReadableStream<Uint8Array>,
  onMessage: (msg: ParsedSseMessage) => void | Promise<void>
): Promise<void> {
  const reader = stream.getReader();
  const decoder = new SseChunkDecoder();

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        for (const msg of decoder.flush()) {
          await onMessage(msg);
        }
        break;
      }
      if (value) {
        for (const msg of decoder.push(value)) {
          await onMessage(msg);
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}

