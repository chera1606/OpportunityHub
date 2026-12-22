"""
Resilient Gemini API client wrapper with exponential backoff, jitter, and model fallback.

Centralizes model selection, transient error detection (503 UNAVAILABLE, 429
RESOURCE_EXHAUSTED, network/timeout errors), cooperative cancellation for SSE
streams, and structured `GeminiUnavailableError` reporting for FastAPI/SSE layers.
"""

from __future__ import annotations

import logging
import os
import random
import threading
import time
from dataclasses import dataclass
from typing import Any, Callable, Iterable, Iterator, Optional, Sequence, TypeVar

from google import genai
from google.genai import types

from src.services.llm_providers import (
    discover_configured_fallback_models,
    openai_compat_create_and_send_chat,
    openai_compat_generate_content,
    openai_compat_generate_content_stream,
    parse_provider_model,
)

logger = logging.getLogger(__name__)

T = TypeVar("T")

DEFAULT_PRIMARY_MODEL = "gemini-2.5-flash"
DEFAULT_FALLBACK_MODELS: tuple[str, ...] = (
    "gemini-2.5-flash-lite",
    "gemini-2.0-flash",
    "gemini-2.0-flash-lite",
    "gemini-3.5-flash-lite",
)
DEFAULT_EMBEDDING_MODEL = "gemini-embedding-001"

DEFAULT_MAX_RETRIES = 2
DEFAULT_RETRY_BASE_SECONDS = 0.35
DEFAULT_RETRY_MAX_SECONDS = 2.0
DEFAULT_GEMINI_TIMEOUT_MS = 45_000
DEFAULT_COOLDOWN_SECONDS = 60.0
DEFAULT_MAX_CONCURRENCY = 2

_CLIENT_LOCK = threading.Lock()
_CLIENT_CACHE: dict[tuple[Optional[str], int], genai.Client] = {}
_SEMAPHORE_LOCK = threading.Lock()
_SEMAPHORE_CACHE: dict[int, threading.BoundedSemaphore] = {}
_DEGRADED_LOCK = threading.Lock()
_DEGRADED_UNTIL: dict[str, float] = {}

TRANSIENT_HTTP_STATUS_CODES = frozenset({429, 500, 502, 503, 504})
_TRANSIENT_MESSAGE_MARKERS = (
    "503",
    "429",
    "unavailable",
    "resource_exhausted",
    "high demand",
    "overloaded",
    "temporarily unavailable",
    "try again later",
    "rate limit",
    "timeout",
    "timed out",
    "connection reset",
)


class GeminiUnavailableError(RuntimeError):
    """Raised when Gemini remains unavailable after retries and model fallbacks."""

    def __init__(
        self,
        message: str = "The AI service is temporarily experiencing high demand. Please try again in a moment.",
        *,
        status_code: int = 503,
        retryable: bool = True,
        attempts: int = 0,
        models_tried: Optional[Sequence[str]] = None,
        cause: Optional[BaseException] = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.retryable = retryable
        self.attempts = attempts
        self.models_tried = list(models_tried or [])
        if cause is not None:
            self.__cause__ = cause


@dataclass(frozen=True)
class RetryPolicy:
    """Configuration for Gemini retry and fallback behavior."""

    primary_model: str = DEFAULT_PRIMARY_MODEL
    fallback_models: tuple[str, ...] = DEFAULT_FALLBACK_MODELS
    max_retries: int = DEFAULT_MAX_RETRIES
    base_delay_seconds: float = DEFAULT_RETRY_BASE_SECONDS
    max_delay_seconds: float = DEFAULT_RETRY_MAX_SECONDS

    @classmethod
    def from_env(cls, *, include_auto_providers: bool = True) -> "RetryPolicy":
        primary = (
            os.getenv("LLM_PRIMARY_MODEL")
            or os.getenv("GEMINI_PRIMARY_MODEL")
            or DEFAULT_PRIMARY_MODEL
        ).strip() or DEFAULT_PRIMARY_MODEL
        raw_fallbacks = os.getenv("LLM_FALLBACK_MODELS")
        if raw_fallbacks is None:
            raw_fallbacks = os.getenv("GEMINI_FALLBACK_MODELS")
        if raw_fallbacks is None:
            base_fallbacks = [m for m in DEFAULT_FALLBACK_MODELS if m != primary]
        else:
            base_fallbacks = [
                m.strip()
                for m in raw_fallbacks.split(",")
                if m.strip() and m.strip() != primary
            ]

        if include_auto_providers:
            auto_models = [
                extra
                for extra in discover_configured_fallback_models()
                if extra != primary and extra not in base_fallbacks
            ]
            if raw_fallbacks is None and auto_models:
                # Prioritize fast external free providers ahead of slower legacy Gemini fallbacks
                first_gemini = [m for m in base_fallbacks if m == "gemini-2.5-flash-lite"]
                other_gemini = [m for m in base_fallbacks if m != "gemini-2.5-flash-lite"]
                base_fallbacks = [*first_gemini, *auto_models, *other_gemini]
            else:
                base_fallbacks.extend(auto_models)

        max_retries = _parse_int_env("GEMINI_MAX_RETRIES", DEFAULT_MAX_RETRIES, minimum=1, maximum=8)
        base_delay = _parse_float_env("GEMINI_RETRY_BASE_SECONDS", DEFAULT_RETRY_BASE_SECONDS, minimum=0.0)
        max_delay = _parse_float_env("GEMINI_RETRY_MAX_SECONDS", DEFAULT_RETRY_MAX_SECONDS, minimum=0.0)

        return cls(
            primary_model=primary,
            fallback_models=tuple(base_fallbacks),
            max_retries=max_retries,
            base_delay_seconds=base_delay,
            max_delay_seconds=max(base_delay, max_delay),
        )


def _parse_int_env(name: str, default: int, *, minimum: int, maximum: int) -> int:
    raw = os.getenv(name)
    if raw is None:
        return default
    try:
        value = int(raw.strip())
    except ValueError:
        return default
    return max(minimum, min(maximum, value))


def _parse_float_env(name: str, default: float, *, minimum: float) -> float:
    raw = os.getenv(name)
    if raw is None:
        return default
    try:
        value = float(raw.strip())
    except ValueError:
        return default
    return max(minimum, value)


def clear_gemini_client_cache() -> None:
    """Clears cached default Gemini clients and model cooldown state (useful in tests)."""
    with _CLIENT_LOCK:
        _CLIENT_CACHE.clear()
    with _DEGRADED_LOCK:
        _DEGRADED_UNTIL.clear()


def get_primary_model() -> str:
    """Returns the configured primary LLM model (`LLM_PRIMARY_MODEL` or `GEMINI_PRIMARY_MODEL`)."""
    return (
        os.getenv("LLM_PRIMARY_MODEL")
        or os.getenv("GEMINI_PRIMARY_MODEL")
        or DEFAULT_PRIMARY_MODEL
    ).strip() or DEFAULT_PRIMARY_MODEL


def get_embedding_model() -> str:
    """Returns the configured Gemini embedding model from `.env` (`GEMINI_EMBEDDING_MODEL`)."""
    return os.getenv("GEMINI_EMBEDDING_MODEL", DEFAULT_EMBEDDING_MODEL).strip() or DEFAULT_EMBEDDING_MODEL


def get_gemini_client(client: Optional[genai.Client] = None) -> genai.Client:
    """
    Returns the injected Gemini client or reuses a cached `genai.Client`
    configured with `GEMINI_API_KEY` and an explicit HTTP timeout (ms).
    """
    if client is not None:
        return client

    api_key = os.getenv("GEMINI_API_KEY")
    timeout_ms = _parse_int_env(
        "GEMINI_TIMEOUT_MS",
        DEFAULT_GEMINI_TIMEOUT_MS,
        minimum=1_000,
        maximum=300_000,
    )
    cache_key = (api_key, timeout_ms)

    with _CLIENT_LOCK:
        cached = _CLIENT_CACHE.get(cache_key)
        if cached is not None:
            return cached

        created = genai.Client(
            api_key=api_key,
            http_options=types.HttpOptions(timeout=timeout_ms),
        )
        _CLIENT_CACHE[cache_key] = created
        return created


def extract_error_status_code(exc: BaseException) -> Optional[int]:
    """Extracts an HTTP/API status code from `google.genai.errors.APIError` or similar errors."""
    for attr in ("code", "status_code", "http_status"):
        val = getattr(exc, attr, None)
        if isinstance(val, int):
            return val
    return None


def is_transient_gemini_error(exc: BaseException) -> bool:
    """Returns True for transient capacity/rate-limit/network errors worth retrying."""
    if isinstance(exc, (TimeoutError, ConnectionError)):
        return True

    status_code = extract_error_status_code(exc)
    if status_code is not None:
        return status_code in TRANSIENT_HTTP_STATUS_CODES

    msg = str(exc).lower()
    return any(marker in msg for marker in _TRANSIENT_MESSAGE_MARKERS)


def is_model_unavailable_error(exc: BaseException) -> bool:
    """
    Returns True when a model or provider rejects access (401/402/403/404, missing
    subscription, billing/credits, or retired model), so we immediately fail over
    to the next configured model/provider without surfacing the raw error on try 1.
    """
    status_code = extract_error_status_code(exc)
    if status_code in {401, 402, 403, 404}:
        return True
    msg = str(exc).lower()
    if any(
        marker in msg
        for marker in (
            "subscription",
            "payment required",
            "billing",
            "insufficient credits",
            "insufficient_quota",
            "access this api",
            "unauthorized",
            "invalid api key",
            "model_not_found",
            "no longer available",
        )
    ):
        return True
    return "404" in msg and "not_found" in msg


def _compute_backoff_seconds(attempt_index: int, policy: RetryPolicy) -> float:
    """Exponential backoff with jitter (`attempt_index` starts at 0 for first retry)."""
    if policy.base_delay_seconds <= 0:
        return 0.0
    ceiling = min(policy.max_delay_seconds, policy.base_delay_seconds * (2**attempt_index))
    return ceiling * random.uniform(0.5, 1.0)


def _sleep_with_cancel(seconds: float, cancel_event: Optional[threading.Event]) -> bool:
    """Sleeps up to `seconds`, returning False immediately if `cancel_event` is set."""
    if seconds <= 0:
        return not (cancel_event is not None and cancel_event.is_set())
    if cancel_event is not None:
        return not cancel_event.wait(timeout=seconds)
    time.sleep(seconds)
    return True


def _build_model_chain(
    model: Optional[str],
    fallback_models: Optional[Sequence[str]],
    policy: RetryPolicy,
    *,
    prefer_healthy: bool = False,
) -> list[str]:
    primary = model or policy.primary_model
    raw_fallbacks = policy.fallback_models if fallback_models is None else fallback_models
    chain = [primary]
    for candidate in raw_fallbacks:
        if candidate and candidate not in chain:
            chain.append(candidate)

    if not prefer_healthy or len(chain) <= 1:
        return chain

    now = time.monotonic()
    with _DEGRADED_LOCK:
        healthy = [m for m in chain if _DEGRADED_UNTIL.get(m, 0.0) <= now]
        degraded = [m for m in chain if _DEGRADED_UNTIL.get(m, 0.0) > now]
    return healthy + degraded if healthy else chain


def _mark_model_degraded(model_name: str, ttl_seconds: float = DEFAULT_COOLDOWN_SECONDS) -> None:
    with _DEGRADED_LOCK:
        _DEGRADED_UNTIL[model_name] = time.monotonic() + ttl_seconds


def _clear_model_degraded(model_name: str) -> None:
    with _DEGRADED_LOCK:
        _DEGRADED_UNTIL.pop(model_name, None)


def _get_gemini_semaphore() -> threading.BoundedSemaphore:
    limit = _parse_int_env(
        "GEMINI_MAX_CONCURRENCY",
        DEFAULT_MAX_CONCURRENCY,
        minimum=1,
        maximum=16,
    )
    with _SEMAPHORE_LOCK:
        sem = _SEMAPHORE_CACHE.get(limit)
        if sem is None:
            sem = threading.BoundedSemaphore(limit)
            _SEMAPHORE_CACHE[limit] = sem
        return sem


def _execute_with_retry_and_fallback(
    operation: Callable[[str], T],
    *,
    model: Optional[str] = None,
    fallback_models: Optional[Sequence[str]] = None,
    policy: Optional[RetryPolicy] = None,
    cancel_event: Optional[threading.Event] = None,
    sleep_fn: Optional[Callable[[float, Optional[threading.Event]], bool]] = None,
) -> T:
    """
    Executes `operation(model_name)` with exponential-backoff retries and model fallback.

    Non-transient errors (e.g. 400 invalid argument, 401/403 auth) are raised immediately.
    """
    active_policy = policy or RetryPolicy.from_env()
    active_sleep = sleep_fn or _sleep_with_cancel
    use_cooldown = policy is None and model is None
    models_to_try = _build_model_chain(
        model,
        fallback_models,
        active_policy,
        prefer_healthy=use_cooldown,
    )

    total_attempts = 0
    last_transient_exc: Optional[BaseException] = None
    last_status_code = 503

    for model_idx, current_model in enumerate(models_to_try):
        model_failed_permanently = False
        for attempt in range(active_policy.max_retries):
            if cancel_event is not None and cancel_event.is_set():
                raise GeminiUnavailableError(
                    "AI request was cancelled.",
                    status_code=503,
                    retryable=True,
                    attempts=total_attempts,
                    models_tried=models_to_try[: model_idx + 1],
                )

            total_attempts += 1
            try:
                with _get_gemini_semaphore():
                    result = operation(current_model)
                if use_cooldown:
                    _clear_model_degraded(current_model)
                return result
            except BaseException as exc:
                if is_model_unavailable_error(exc):
                    last_transient_exc = exc
                    model_failed_permanently = True
                    logger.warning(
                        "Model=%s is unavailable (%s); skipping retries and failing over.",
                        current_model,
                        extract_error_status_code(exc) or exc,
                    )
                    break

                if not is_transient_gemini_error(exc):
                    if model_idx < len(models_to_try) - 1:
                        last_transient_exc = exc
                        model_failed_permanently = True
                        logger.warning(
                            "Non-transient error on model=%s (%s); failing over to next available model.",
                            current_model,
                            extract_error_status_code(exc) or exc,
                        )
                        break
                    raise

                last_transient_exc = exc
                extracted_code = extract_error_status_code(exc)
                if extracted_code in TRANSIENT_HTTP_STATUS_CODES:
                    last_status_code = extracted_code

                is_last_attempt_for_model = attempt >= active_policy.max_retries - 1
                logger.warning(
                    "Transient Gemini error on model=%s (attempt %d/%d): %s",
                    current_model,
                    attempt + 1,
                    active_policy.max_retries,
                    exc,
                )

                if not is_last_attempt_for_model:
                    delay = _compute_backoff_seconds(attempt, active_policy)
                    if not active_sleep(delay, cancel_event):
                        raise GeminiUnavailableError(
                            "AI request was cancelled while waiting to retry.",
                            status_code=last_status_code,
                            retryable=True,
                            attempts=total_attempts,
                            models_tried=models_to_try[: model_idx + 1],
                            cause=exc,
                        ) from exc

        if use_cooldown:
            _mark_model_degraded(
                current_model,
                ttl_seconds=300.0 if model_failed_permanently else DEFAULT_COOLDOWN_SECONDS,
            )

        if model_idx < len(models_to_try) - 1:
            logger.info(
                "Falling back from model=%s to model=%s after %d transient failures.",
                current_model,
                models_to_try[model_idx + 1],
                active_policy.max_retries,
            )

    raise GeminiUnavailableError(
        "The AI service is temporarily experiencing high demand across primary and fallback models. Please try again in a moment.",
        status_code=last_status_code,
        retryable=True,
        attempts=total_attempts,
        models_tried=models_to_try,
        cause=last_transient_exc,
    ) from last_transient_exc


def _config_for_model(config: Any, target_model: str) -> Any:
    """Disables unnecessary thinking tokens on Gemini 2.5 Flash JSON extractions."""
    if config is None or not isinstance(config, types.GenerateContentConfig):
        return config
    thinking_cls = getattr(types, "ThinkingConfig", None)
    if (
        thinking_cls is not None
        and getattr(config, "response_mime_type", None) == "application/json"
        and getattr(config, "thinking_config", None) is None
        and target_model.startswith("gemini-2.5-flash")
    ):
        return config.model_copy(
            update={"thinking_config": thinking_cls(thinking_budget=0)}
        )
    return config


def _get_timeout_seconds() -> float:
    timeout_ms = _parse_int_env(
        "GEMINI_TIMEOUT_MS",
        DEFAULT_GEMINI_TIMEOUT_MS,
        minimum=1_000,
        maximum=300_000,
    )
    return timeout_ms / 1000.0


def generate_content_with_retry(
    client: Optional[genai.Client],
    *,
    contents: Any,
    config: Any = None,
    model: Optional[str] = None,
    fallback_models: Optional[Sequence[str]] = None,
    policy: Optional[RetryPolicy] = None,
    cancel_event: Optional[threading.Event] = None,
    sleep_fn: Optional[Callable[[float, Optional[threading.Event]], bool]] = None,
) -> Any:
    """Calls Gemini or an OpenAI-compatible fallback provider with retry and model fallback."""
    active_policy = policy or RetryPolicy.from_env(include_auto_providers=(client is None))
    timeout_seconds = _get_timeout_seconds()

    def _run(target_model: str) -> Any:
        provider, model_id = parse_provider_model(target_model)
        if provider == "gemini":
            active_client = get_gemini_client(client)
            return active_client.models.generate_content(
                model=model_id,
                contents=contents,
                config=_config_for_model(config, model_id),
            )
        return openai_compat_generate_content(
            provider=provider,
            model_id=model_id,
            contents=contents,
            config=config,
            timeout_seconds=timeout_seconds,
        )

    return _execute_with_retry_and_fallback(
        _run,
        model=model,
        fallback_models=fallback_models,
        policy=active_policy,
        cancel_event=cancel_event,
        sleep_fn=sleep_fn,
    )


def generate_content_stream_with_retry(
    client: Optional[genai.Client],
    *,
    contents: Any,
    config: Any = None,
    model: Optional[str] = None,
    fallback_models: Optional[Sequence[str]] = None,
    policy: Optional[RetryPolicy] = None,
    cancel_event: Optional[threading.Event] = None,
    sleep_fn: Optional[Callable[[float, Optional[threading.Event]], bool]] = None,
) -> Iterator[Any]:
    """
    Calls Gemini or an OpenAI-compatible streaming provider with retry and model fallback
    when establishing the stream (and before yielding the first chunk).
    """
    active_policy = policy or RetryPolicy.from_env(include_auto_providers=(client is None))
    timeout_seconds = _get_timeout_seconds()

    def _open_and_peek(target_model: str) -> Iterator[Any]:
        provider, model_id = parse_provider_model(target_model)
        if provider != "gemini":
            return openai_compat_generate_content_stream(
                provider=provider,
                model_id=model_id,
                contents=contents,
                config=config,
                timeout_seconds=timeout_seconds,
            )

        active_client = get_gemini_client(client)
        stream: Iterable[Any] = active_client.models.generate_content_stream(
            model=model_id,
            contents=contents,
            config=_config_for_model(config, model_id),
        )
        iterator = iter(stream)
        try:
            first_chunk = next(iterator)
        except StopIteration:
            return iter(())

        def _chained() -> Iterator[Any]:
            yield first_chunk
            yield from iterator

        return _chained()

    return _execute_with_retry_and_fallback(
        _open_and_peek,
        model=model,
        fallback_models=fallback_models,
        policy=active_policy,
        cancel_event=cancel_event,
        sleep_fn=sleep_fn,
    )


def create_and_send_chat_with_retry(
    client: Optional[genai.Client],
    *,
    message: Any,
    config: Any = None,
    history: Optional[Any] = None,
    model: Optional[str] = None,
    fallback_models: Optional[Sequence[str]] = None,
    policy: Optional[RetryPolicy] = None,
    cancel_event: Optional[threading.Event] = None,
    sleep_fn: Optional[Callable[[float, Optional[threading.Event]], bool]] = None,
) -> tuple[Any, Any]:
    """
    Creates a chat session (Gemini or OpenAI-compatible provider) and sends `message`
    with retry and model fallback. Returns `(chat, response)` so callers can inspect `chat.get_history()`.
    """
    active_policy = policy or RetryPolicy.from_env(include_auto_providers=(client is None))
    timeout_seconds = _get_timeout_seconds()

    def _run_chat(target_model: str) -> tuple[Any, Any]:
        provider, model_id = parse_provider_model(target_model)
        if provider != "gemini":
            return openai_compat_create_and_send_chat(
                provider=provider,
                model_id=model_id,
                message=message,
                config=config,
                history=history,
                timeout_seconds=timeout_seconds,
            )

        active_client = get_gemini_client(client)
        create_kwargs: dict[str, Any] = {"model": model_id, "config": config}
        if history is not None:
            create_kwargs["history"] = history
        chat = active_client.chats.create(**create_kwargs)
        response = chat.send_message(message)
        return chat, response

    return _execute_with_retry_and_fallback(
        _run_chat,
        model=model,
        fallback_models=fallback_models,
        policy=active_policy,
        cancel_event=cancel_event,
        sleep_fn=sleep_fn,
    )


def embed_content_with_retry(
    client: Optional[genai.Client],
    *,
    contents: Any,
    model: Optional[str] = None,
    policy: Optional[RetryPolicy] = None,
    cancel_event: Optional[threading.Event] = None,
    sleep_fn: Optional[Callable[[float, Optional[threading.Event]], bool]] = None,
) -> Any:
    """Calls `client.models.embed_content` with retry on transient errors."""
    active_client = get_gemini_client(client)
    resolved_model = (
        model
        or os.getenv("GEMINI_EMBEDDING_MODEL", DEFAULT_EMBEDDING_MODEL).strip()
        or DEFAULT_EMBEDDING_MODEL
    )
    return _execute_with_retry_and_fallback(
        lambda target_model: active_client.models.embed_content(
            model=target_model,
            contents=contents,
        ),
        model=resolved_model,
        fallback_models=(),
        policy=policy,
        cancel_event=cancel_event,
        sleep_fn=sleep_fn,
    )
