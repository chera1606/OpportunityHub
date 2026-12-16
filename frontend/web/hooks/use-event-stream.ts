"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { consumeSseStream } from "@/lib/stream-parser";
import type {
  Citation,
  OpportunityMatch,
  StreamEvent,
  StreamStepStatus,
} from "@/lib/types/stream";

export interface StreamStepItem {
  id: string;
  label: string;
  status: StreamStepStatus;
  detail?: string;
  durationMs?: number;
}

export interface StreamToolItem {
  id: string;
  name: string;
  summary: string;
  status: StreamStepStatus;
}

export interface StreamSourceItem {
  name: string;
  fetched: number;
  error?: string;
}

export interface StreamErrorState {
  code: string;
  message: string;
  retryable: boolean;
  rule?: string;
  status?: number;
}

export type StreamRunStatus =
  | "idle"
  | "connecting"
  | "streaming"
  | "stopped"
  | "done"
  | "error";

export interface StartStreamOptions {
  url: string;
  body?: unknown;
  headers?: Record<string, string>;
  onEvent?: (event: StreamEvent) => void;
  onDone?: (event: Extract<StreamEvent, { type: "done" }>, fullText: string) => void;
}

class PreStreamHttpError extends Error {
  readonly status: number;
  readonly code: string;
  readonly rule?: string;

  constructor(status: number, message: string, code = "HTTP_ERROR", rule?: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.rule = rule;
  }
}

const RETRY_DELAYS_MS = [400, 1000] as const;

export function useEventStream() {
  const [status, setStatus] = useState<StreamRunStatus>("idle");
  const [runId, setRunId] = useState<string | null>(null);
  const [steps, setSteps] = useState<StreamStepItem[]>([]);
  const [tools, setTools] = useState<StreamToolItem[]>([]);
  const [sources, setSources] = useState<StreamSourceItem[]>([]);
  const [progress, setProgress] = useState<{
    done: number;
    total: number;
    stage: string;
  } | null>(null);
  const [text, setText] = useState("");
  const [results, setResults] = useState<OpportunityMatch[]>([]);
  const [citations, setCitations] = useState<Citation[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [doneEvent, setDoneEvent] = useState<Extract<
    StreamEvent,
    { type: "done" }
  > | null>(null);
  const [error, setError] = useState<StreamErrorState | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const rafRef = useRef<number | null>(null);
  const textBufferRef = useRef("");
  const lastEventIdRef = useRef<string | undefined>(undefined);
  const hasReceivedBytesRef = useRef(false);

  const cancelScheduledFrame = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const flushTextBuffer = useCallback(() => {
    cancelScheduledFrame();
    const pending = textBufferRef.current;
    if (!pending) return;
    textBufferRef.current = "";
    setText((prev) => prev + pending);
  }, [cancelScheduledFrame]);

  const scheduleTextFlush = useCallback(() => {
    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      const pending = textBufferRef.current;
      if (!pending) return;
      textBufferRef.current = "";
      setText((prev) => prev + pending);
    });
  }, []);

  const stop = useCallback(() => {
    abortRef.current?.abort("user_stopped");
    abortRef.current = null;
    flushTextBuffer();
    setStatus((prev) =>
      prev === "connecting" || prev === "streaming" ? "stopped" : prev
    );
  }, [flushTextBuffer]);

  const reset = useCallback(() => {
    abortRef.current?.abort("reset");
    abortRef.current = null;
    cancelScheduledFrame();
    textBufferRef.current = "";
    lastEventIdRef.current = undefined;
    hasReceivedBytesRef.current = false;
    setStatus("idle");
    setRunId(null);
    setSteps([]);
    setTools([]);
    setSources([]);
    setProgress(null);
    setText("");
    setResults([]);
    setCitations([]);
    setSuggestions([]);
    setDoneEvent(null);
    setError(null);
  }, [cancelScheduledFrame]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort("unmount");
      cancelScheduledFrame();
    };
  }, [cancelScheduledFrame]);

  const start = useCallback(
    async (options: StartStreamOptions) => {
      abortRef.current?.abort("superseded");
      cancelScheduledFrame();
      textBufferRef.current = "";
      lastEventIdRef.current = undefined;
      hasReceivedBytesRef.current = false;

      const controller = new AbortController();
      abortRef.current = controller;

      setStatus("connecting");
      setRunId(null);
      setSteps([]);
      setTools([]);
      setSources([]);
      setProgress(null);
      setText("");
      setResults([]);
      setCitations([]);
      setSuggestions([]);
      setDoneEvent(null);
      setError(null);

      let accumulatedText = "";

      const applyEvent = (ev: StreamEvent) => {
        hasReceivedBytesRef.current = true;
        options.onEvent?.(ev);

        switch (ev.type) {
          case "start":
            setRunId(ev.runId);
            setStatus("streaming");
            break;
          case "step":
            setStatus("streaming");
            setSteps((prev) => {
              const idx = prev.findIndex((s) => s.id === ev.id);
              const nextItem: StreamStepItem = {
                id: ev.id,
                label: ev.label,
                status: ev.status,
                detail: ev.detail,
                durationMs: ev.durationMs,
              };
              if (idx === -1) return [...prev, nextItem];
              const copy = [...prev];
              copy[idx] = nextItem;
              return copy;
            });
            break;
          case "tool":
            setTools((prev) => {
              const idx = prev.findIndex((t) => t.id === ev.id);
              const nextTool: StreamToolItem = {
                id: ev.id,
                name: ev.name,
                summary: ev.summary,
                status: ev.status,
              };
              if (idx === -1) return [...prev, nextTool];
              const copy = [...prev];
              copy[idx] = nextTool;
              return copy;
            });
            break;
          case "token":
            setStatus("streaming");
            accumulatedText += ev.text;
            textBufferRef.current += ev.text;
            scheduleTextFlush();
            break;
          case "result":
            setResults((prev) => [...prev, ev.data]);
            break;
          case "source":
            setSources((prev) => {
              const idx = prev.findIndex((s) => s.name === ev.name);
              const item: StreamSourceItem = {
                name: ev.name,
                fetched: ev.fetched,
                error: ev.error,
              };
              if (idx === -1) return [...prev, item];
              const copy = [...prev];
              copy[idx] = item;
              return copy;
            });
            break;
          case "progress":
            setProgress({ done: ev.done, total: ev.total, stage: ev.stage });
            break;
          case "citations":
            setCitations(ev.items);
            break;
          case "suggestions":
            setSuggestions(ev.items);
            break;
          case "done":
            flushTextBuffer();
            setDoneEvent(ev);
            setStatus("done");
            options.onDone?.(ev, accumulatedText);
            break;
          case "error":
            flushTextBuffer();
            setError({
              code: ev.code,
              message: ev.message,
              retryable: ev.retryable,
            });
            setStatus("error");
            break;
        }
      };

      const maxAttempts = RETRY_DELAYS_MS.length + 1;
      for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
        if (controller.signal.aborted) return;

        try {
          const isFormData =
            typeof FormData !== "undefined" && options.body instanceof FormData;
          const reqHeaders: Record<string, string> = {
            Accept: "text/event-stream",
            ...options.headers,
          };
          if (!isFormData) {
            reqHeaders["Content-Type"] = "application/json";
          }
          if (lastEventIdRef.current) {
            reqHeaders["Last-Event-ID"] = lastEventIdRef.current;
          }

          const response: Response = await fetch(options.url, {
            method: "POST",
            headers: reqHeaders,
            body:
              options.body === undefined
                ? undefined
                : isFormData
                  ? (options.body as FormData)
                  : JSON.stringify(options.body),
            signal: controller.signal,
          });

          if (!response.ok) {
            let parsedMsg = `Request failed with status ${response.status}`;
            let code = "HTTP_ERROR";
            let rule: string | undefined;
            try {
              const payload = (await response.json()) as {
                error?: string;
                message?: string;
                code?: string;
                rule?: string;
              };
              parsedMsg = payload.error ?? payload.message ?? parsedMsg;
              code = payload.code ?? code;
              rule = payload.rule;
            } catch {
              // Ignore non-JSON error body
            }
            throw new PreStreamHttpError(response.status, parsedMsg, code, rule);
          }

          if (!response.body) {
            throw new Error("Server returned an empty event stream.");
          }

          let sawTerminal = false;
          await consumeSseStream(response.body, (msg) => {
            hasReceivedBytesRef.current = true;
            if (msg.id) lastEventIdRef.current = msg.id;
            if (msg.event) {
              if (msg.event.type === "done" || msg.event.type === "error") {
                sawTerminal = true;
              }
              applyEvent(msg.event);
            }
          });

          if (!sawTerminal && !controller.signal.aborted) {
            flushTextBuffer();
            setError({
              code: "CONNECTION_DROPPED",
              message: "Connection closed before the response finished.",
              retryable: true,
            });
            setStatus("error");
          }
          return;
        } catch (err) {
          if (controller.signal.aborted) {
            flushTextBuffer();
            setStatus("stopped");
            return;
          }

          if (err instanceof PreStreamHttpError) {
            setError({
              code: err.code,
              message: err.message,
              retryable: err.status >= 500,
              rule: err.rule,
              status: err.status,
            });
            setStatus("error");
            return;
          }

          // Retry ONLY transient network errors BEFORE first byte arrives
          const canRetry =
            !hasReceivedBytesRef.current && attempt < RETRY_DELAYS_MS.length;
          if (canRetry) {
            await new Promise((resolve) =>
              setTimeout(resolve, RETRY_DELAYS_MS[attempt])
            );
            continue;
          }

          flushTextBuffer();
          setError({
            code: "NETWORK_ERROR",
            message:
              err instanceof Error && err.message
                ? err.message
                : "Connection dropped while reading stream.",
            retryable: true,
          });
          setStatus("error");
          return;
        }
      }
    },
    [cancelScheduledFrame, flushTextBuffer, scheduleTextFlush]
  );

  return {
    status,
    runId,
    steps,
    tools,
    sources,
    progress,
    text,
    results,
    citations,
    suggestions,
    doneEvent,
    error,
    isStreaming: status === "connecting" || status === "streaming",
    start,
    stop,
    reset,
  };
}
