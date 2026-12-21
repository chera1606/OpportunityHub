import asyncio
import os
import threading
from typing import Callable, Iterator, Optional
from fastapi import Request
from fastapi.responses import StreamingResponse

from src.schemas.stream import ErrorEvent, SSE_HEARTBEAT, StreamEvent, format_sse_event

DEFAULT_HEARTBEAT_SECONDS = 8.0
DEFAULT_STREAM_TIMEOUT_SECONDS = float(os.getenv("STREAM_TIMEOUT_SECONDS", "90.0"))

SSE_HEADERS = {
    "Cache-Control": "no-cache, no-transform",
    "Connection": "keep-alive",
    "X-Accel-Buffering": "no",
}


async def iter_sse_frames(
    producer_factory: Callable[[threading.Event], Iterator[StreamEvent]],
    *,
    is_disconnected: Optional[Callable[[], asyncio.Future]] = None,
    heartbeat_seconds: float = DEFAULT_HEARTBEAT_SECONDS,
    timeout_seconds: float = DEFAULT_STREAM_TIMEOUT_SECONDS,
):
    """
    Bridges a blocking/synchronous StreamEvent generator running in a worker thread
    to an async SSE byte-frame generator with:
      - incrementing SSE `id:` counters
      - `: ping` comment heartbeats every `heartbeat_seconds` when idle
      - overall `timeout_seconds` guard
      - guaranteed exactly one terminal `done` or `error` event
      - immediate worker cancellation on client disconnect or timeout
    """
    loop = asyncio.get_running_loop()
    queue: asyncio.Queue[tuple[str, object]] = asyncio.Queue()
    cancel_event = threading.Event()
    deadline = loop.time() + timeout_seconds

    def _run_worker() -> None:
        try:
            for ev in producer_factory(cancel_event):
                if cancel_event.is_set():
                    break
                loop.call_soon_threadsafe(queue.put_nowait, ("event", ev))
        except Exception as exc:
            if not cancel_event.is_set():
                loop.call_soon_threadsafe(queue.put_nowait, ("exc", exc))
        finally:
            loop.call_soon_threadsafe(queue.put_nowait, ("eof", None))

    worker_future = loop.run_in_executor(None, _run_worker)
    event_id = 1
    terminated = False

    try:
        while True:
            if is_disconnected is not None and await is_disconnected():
                cancel_event.set()
                break

            remaining = deadline - loop.time()
            if remaining <= 0:
                cancel_event.set()
                if not terminated:
                    terminated = True
                    yield format_sse_event(
                        event_id,
                        ErrorEvent(
                            code="STREAM_TIMEOUT",
                            message="Request timed out while streaming response.",
                            retryable=True,
                        ),
                    )
                break

            wait_slice = min(heartbeat_seconds, remaining)
            try:
                kind, payload = await asyncio.wait_for(queue.get(), timeout=wait_slice)
            except asyncio.TimeoutError:
                if is_disconnected is not None and await is_disconnected():
                    cancel_event.set()
                    break
                yield SSE_HEARTBEAT
                continue

            if kind == "event":
                ev = payload
                ev_type = getattr(ev, "type", None)
                if terminated:
                    continue
                if ev_type in {"done", "error"}:
                    terminated = True
                yield format_sse_event(event_id, ev)  # type: ignore[arg-type]
                event_id += 1
                if terminated:
                    break
            elif kind == "exc":
                if not terminated:
                    terminated = True
                    yield format_sse_event(
                        event_id,
                        ErrorEvent(
                            code="STREAM_ERROR",
                            message=str(payload) or "Streaming execution failed.",
                            retryable=True,
                        ),
                    )
                    event_id += 1
                break
            elif kind == "eof":
                if not terminated and not cancel_event.is_set():
                    terminated = True
                    yield format_sse_event(
                        event_id,
                        ErrorEvent(
                            code="INCOMPLETE_STREAM",
                            message="Stream ended before producing a final result.",
                            retryable=True,
                        ),
                    )
                break
    except asyncio.CancelledError:
        cancel_event.set()
        raise
    finally:
        cancel_event.set()
        if not worker_future.done():
            # Allow cooperative cancellation without blocking forever
            try:
                await asyncio.wait_for(asyncio.shield(worker_future), timeout=1.0)
            except (asyncio.TimeoutError, Exception):
                pass


def create_sse_response(
    request: Request,
    producer_factory: Callable[[threading.Event], Iterator[StreamEvent]],
    *,
    heartbeat_seconds: float = DEFAULT_HEARTBEAT_SECONDS,
    timeout_seconds: float = DEFAULT_STREAM_TIMEOUT_SECONDS,
) -> StreamingResponse:
    """Wraps an SSE frame iterator in an unbuffered FastAPI StreamingResponse."""
    return StreamingResponse(
        iter_sse_frames(
            producer_factory,
            is_disconnected=request.is_disconnected,
            heartbeat_seconds=heartbeat_seconds,
            timeout_seconds=timeout_seconds,
        ),
        media_type="text/event-stream",
        headers=SSE_HEADERS,
    )
