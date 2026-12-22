"""
Lightweight OpenAI-compatible multi-provider adapter (Groq, OpenRouter, Cerebras, Mistral, custom).

Allows OpportunityHub's retry/fallback engine in `gemini_client.py` to seamlessly
fail over across free-tier LLM providers using `httpx` with zero extra SDKs.
"""

from __future__ import annotations

import inspect
import json
import os
import re
from types import SimpleNamespace
from typing import Any, Callable, Iterable, Iterator, Optional, Union, get_args, get_origin

import httpx
from google.genai import types
from pydantic import BaseModel


_PROVIDER_ENDPOINTS: dict[str, tuple[str, str]] = {
    "groq": ("https://api.groq.com/openai/v1/chat/completions", "GROQ_API_KEY"),
    "openrouter": ("https://openrouter.ai/api/v1/chat/completions", "OPENROUTER_API_KEY"),
    "cerebras": ("https://api.cerebras.ai/v1/chat/completions", "CEREBRAS_API_KEY"),
    "mistral": ("https://api.mistral.ai/v1/chat/completions", "MISTRAL_API_KEY"),
    "openai": ("", "OPENAI_COMPAT_API_KEY"),
}

_AUTO_FALLBACK_SPECS: tuple[tuple[str, str], ...] = (
    ("GROQ_API_KEY", "groq:llama-3.3-70b-versatile"),
    ("GROQ_API_KEY", "groq:llama-3.1-8b-instant"),
    ("CEREBRAS_API_KEY", "cerebras:llama-3.3-70b"),
    ("OPENROUTER_API_KEY", "openrouter:meta-llama/llama-3.3-70b-instruct:free"),
    ("OPENROUTER_API_KEY", "openrouter:google/gemma-3-27b-it:free"),
    ("MISTRAL_API_KEY", "mistral:mistral-small-latest"),
)

_CODE_FENCE_RE = re.compile(r"^```(?:json)?\s*|\s*```$", re.IGNORECASE)


class ProviderHttpError(RuntimeError):
    """HTTP error from an OpenAI-compatible provider carrying `status_code` for retry logic."""

    def __init__(self, status_code: int, message: str):
        self.status_code = status_code
        super().__init__(message)


def parse_provider_model(model_spec: str) -> tuple[str, str]:
    """Splits `'groq:llama-3.3-70b-versatile'` into `('groq', 'llama-3.3-70b-versatile')`."""
    cleaned = (model_spec or "").strip()
    if ":" in cleaned:
        prefix, rest = cleaned.split(":", 1)
        low = prefix.strip().lower()
        if low in _PROVIDER_ENDPOINTS or low == "gemini":
            return low, rest.strip()
    return "gemini", cleaned


def is_provider_configured(provider: str) -> bool:
    """True if the requested provider has an API key (and base URL for custom `openai`) set."""
    if provider == "gemini":
        return bool(os.getenv("GEMINI_API_KEY", "").strip())
    if provider == "openai":
        return bool(
            os.getenv("OPENAI_COMPAT_API_KEY", "").strip()
            and os.getenv("OPENAI_COMPAT_BASE_URL", "").strip()
        )
    entry = _PROVIDER_ENDPOINTS.get(provider)
    return bool(entry and os.getenv(entry[1], "").strip())


def discover_configured_fallback_models() -> list[str]:
    """Returns default free-tier fallback models for every configured non-Gemini provider."""
    if os.getenv("LLM_AUTO_PROVIDER_FALLBACK", "true").strip().lower() == "false":
        return []
    discovered: list[str] = []
    for env_key, model_spec in _AUTO_FALLBACK_SPECS:
        if os.getenv(env_key, "").strip() and model_spec not in discovered:
            discovered.append(model_spec)
    if is_provider_configured("openai"):
        custom_model = os.getenv("OPENAI_COMPAT_MODEL", "gpt-4o-mini").strip() or "gpt-4o-mini"
        spec = f"openai:{custom_model}"
        if spec not in discovered:
            discovered.append(spec)
    return discovered


def _resolve_provider_auth(provider: str) -> tuple[str, dict[str, str]]:
    if provider == "openai":
        base_url = os.getenv("OPENAI_COMPAT_BASE_URL", "").strip().rstrip("/")
        api_key = os.getenv("OPENAI_COMPAT_API_KEY", "").strip()
        if not base_url or not api_key:
            raise ProviderHttpError(401, "OPENAI_COMPAT_BASE_URL and OPENAI_COMPAT_API_KEY are required.")
        url = base_url if base_url.endswith("/chat/completions") else f"{base_url}/chat/completions"
    else:
        entry = _PROVIDER_ENDPOINTS.get(provider)
        if not entry:
            raise ProviderHttpError(404, f"Unknown LLM provider '{provider}'.")
        url, env_key = entry
        api_key = os.getenv(env_key, "").strip()
        if not api_key:
            raise ProviderHttpError(401, f"{env_key} is not configured.")

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    if provider == "openrouter":
        headers["HTTP-Referer"] = os.getenv("OPENROUTER_SITE_URL", "https://opportunitycollector.vercel.app")
        headers["X-Title"] = "OpportunityHub"
    return url, headers


def _python_type_to_json_schema(annotation: Any) -> dict[str, Any]:
    origin = get_origin(annotation)
    if origin is Union:
        args = [a for a in get_args(annotation) if a is not type(None)]
        return _python_type_to_json_schema(args[0]) if args else {"type": "string"}
    if origin in (list, tuple, set):
        args = get_args(annotation)
        item_schema = _python_type_to_json_schema(args[0]) if args else {"type": "string"}
        return {"type": "array", "items": item_schema}
    if origin is dict:
        return {"type": "object"}
    if annotation is int:
        return {"type": "integer"}
    if annotation is float:
        return {"type": "number"}
    if annotation is bool:
        return {"type": "boolean"}
    return {"type": "string"}


def _callable_to_openai_tool(fn: Callable[..., Any]) -> dict[str, Any]:
    sig = inspect.signature(fn)
    properties: dict[str, Any] = {}
    required: list[str] = []
    for name, param in sig.parameters.items():
        schema = _python_type_to_json_schema(param.annotation)
        properties[name] = schema
        if param.default is inspect.Parameter.empty:
            required.append(name)
    doc = inspect.getdoc(fn) or f"Execute {fn.__name__}"
    return {
        "type": "function",
        "function": {
            "name": fn.__name__,
            "description": doc[:500],
            "parameters": {
                "type": "object",
                "properties": properties,
                "required": required,
            },
        },
    }


def _extract_part_text(part: Any) -> str:
    txt = getattr(part, "text", None)
    return str(txt) if txt else ""


def _convert_contents_to_messages(
    contents: Any,
    system_instruction: Optional[str] = None,
) -> list[dict[str, Any]]:
    messages: list[dict[str, Any]] = []
    if system_instruction:
        messages.append({"role": "system", "content": system_instruction})

    if isinstance(contents, str):
        messages.append({"role": "user", "content": contents})
        return messages

    items = contents if isinstance(contents, list) else [contents]
    for item in items:
        if isinstance(item, str):
            messages.append({"role": "user", "content": item})
            continue
        role_raw = getattr(item, "role", "user") or "user"
        role = "assistant" if str(role_raw).lower() in {"model", "assistant"} else "user"
        parts = getattr(item, "parts", None) or []

        text_chunks: list[str] = []
        tool_calls: list[dict[str, Any]] = []
        tool_responses: list[dict[str, Any]] = []

        for idx, part in enumerate(parts):
            fc = getattr(part, "function_call", None)
            fr = getattr(part, "function_response", None)
            if fc is not None:
                call_id = getattr(fc, "id", None) or f"call_{fc.name}_{idx}"
                tool_calls.append(
                    {
                        "id": call_id,
                        "type": "function",
                        "function": {
                            "name": fc.name,
                            "arguments": json.dumps(dict(fc.args or {})),
                        },
                    }
                )
            elif fr is not None:
                tool_responses.append(
                    {
                        "role": "tool",
                        "tool_call_id": getattr(fr, "id", None) or f"call_{fr.name}_{idx}",
                        "name": fr.name,
                        "content": json.dumps(fr.response or {}),
                    }
                )
            else:
                t = _extract_part_text(part)
                if t:
                    text_chunks.append(t)

        if tool_calls:
            messages.append(
                {
                    "role": "assistant",
                    "content": "\n".join(text_chunks) if text_chunks else None,
                    "tool_calls": tool_calls,
                }
            )
        elif text_chunks:
            messages.append({"role": role, "content": "\n".join(text_chunks)})

        messages.extend(tool_responses)

    return messages


def _strip_json_fences(raw: str) -> str:
    cleaned = (raw or "").strip()
    if cleaned.startswith("```"):
        cleaned = _CODE_FENCE_RE.sub("", cleaned).strip()
    return cleaned


def _build_json_schema_prompt_suffix(schema: Any) -> str:
    if isinstance(schema, type) and issubclass(schema, BaseModel):
        schema_json = json.dumps(schema.model_json_schema(), separators=(",", ":"))
        return (
            "\n\nRespond ONLY with a single valid JSON object matching this JSON Schema "
            f"(no markdown, no code fences):\n{schema_json}"
        )
    return "\n\nRespond ONLY with a single valid JSON object (no markdown, no code fences)."


def _extract_error_message(resp: httpx.Response) -> str:
    try:
        resp.read()
    except Exception:
        pass
    try:
        data = resp.json()
        if isinstance(data, dict):
            err = data.get("error")
            if isinstance(err, dict) and err.get("message"):
                return str(err["message"])
            if err:
                return str(err)
            if data.get("message"):
                return str(data["message"])
    except Exception:
        pass
    return resp.text[:300] or f"HTTP {resp.status_code}"


def _prepare_openai_payload(
    *,
    model_id: str,
    contents: Any,
    config: Any,
    stream: bool = False,
) -> tuple[dict[str, Any], Optional[Any]]:
    sys_instr = getattr(config, "system_instruction", None) if config is not None else None
    temp = getattr(config, "temperature", None) if config is not None else None
    response_mime = getattr(config, "response_mime_type", None) if config is not None else None
    response_schema = getattr(config, "response_schema", None) if config is not None else None
    tools = getattr(config, "tools", None) if config is not None else None

    messages = _convert_contents_to_messages(contents, system_instruction=sys_instr)
    if response_mime == "application/json":
        schema_note = _build_json_schema_prompt_suffix(response_schema)
        if messages and messages[0]["role"] == "system":
            messages[0]["content"] = f"{messages[0]['content']}{schema_note}"
        else:
            messages.insert(0, {"role": "system", "content": schema_note.strip()})

    payload: dict[str, Any] = {
        "model": model_id,
        "messages": messages,
        "stream": stream,
    }
    if temp is not None:
        payload["temperature"] = temp
    if response_mime == "application/json":
        payload["response_format"] = {"type": "json_object"}
    if tools:
        payload["tools"] = [_callable_to_openai_tool(fn) for fn in tools if callable(fn)]
        payload["tool_choice"] = "auto"

    return payload, response_schema


def openai_compat_generate_content(
    *,
    provider: str,
    model_id: str,
    contents: Any,
    config: Any = None,
    timeout_seconds: float = 45.0,
) -> SimpleNamespace:
    url, headers = _resolve_provider_auth(provider)
    payload, response_schema = _prepare_openai_payload(
        model_id=model_id,
        contents=contents,
        config=config,
        stream=False,
    )

    try:
        with httpx.Client(timeout=timeout_seconds) as client:
            resp = client.post(url, headers=headers, json=payload)
    except httpx.TimeoutException as exc:
        raise TimeoutError(f"{provider} request timed out: {exc}") from exc
    except httpx.RequestError as exc:
        raise ConnectionError(f"{provider} network error: {exc}") from exc

    if resp.status_code >= 400:
        raise ProviderHttpError(resp.status_code, _extract_error_message(resp))

    data = resp.json()
    choices = data.get("choices") or []
    content_text = ""
    if choices:
        content_text = (choices[0].get("message") or {}).get("content") or ""

    if getattr(config, "response_mime_type", None) == "application/json":
        content_text = _strip_json_fences(content_text)
        if isinstance(response_schema, type) and issubclass(response_schema, BaseModel):
            try:
                response_schema.model_validate_json(content_text)
            except Exception as exc:
                raise ProviderHttpError(
                    503,
                    f"{provider}:{model_id} returned invalid JSON for {response_schema.__name__}: {exc}",
                ) from exc

    return SimpleNamespace(text=content_text)


def openai_compat_generate_content_stream(
    *,
    provider: str,
    model_id: str,
    contents: Any,
    config: Any = None,
    timeout_seconds: float = 45.0,
) -> Iterator[SimpleNamespace]:
    url, headers = _resolve_provider_auth(provider)
    payload, _ = _prepare_openai_payload(
        model_id=model_id,
        contents=contents,
        config=config,
        stream=True,
    )

    client = httpx.Client(timeout=timeout_seconds)
    try:
        stream_ctx = client.stream("POST", url, headers=headers, json=payload)
        resp = stream_ctx.__enter__()
    except httpx.TimeoutException as exc:
        client.close()
        raise TimeoutError(f"{provider} stream timed out: {exc}") from exc
    except httpx.RequestError as exc:
        client.close()
        raise ConnectionError(f"{provider} stream network error: {exc}") from exc

    if resp.status_code >= 400:
        resp.read()
        err_msg = _extract_error_message(resp)
        code = resp.status_code
        stream_ctx.__exit__(None, None, None)
        client.close()
        raise ProviderHttpError(code, err_msg)

    lines_iter = resp.iter_lines()
    buffered_events: list[SimpleNamespace] = []
    pending_tool_calls: dict[int, dict[str, str]] = {}

    def _make_text_chunk(delta_text: str) -> SimpleNamespace:
        part = SimpleNamespace(text=delta_text, function_call=None, thought=False)
        return SimpleNamespace(
            text=delta_text,
            candidates=[SimpleNamespace(content=SimpleNamespace(parts=[part]))],
        )

    def _make_tool_chunk(tc: dict[str, str]) -> SimpleNamespace:
        try:
            args = json.loads(tc["arguments"] or "{}")
            if not isinstance(args, dict):
                args = {}
        except Exception:
            args = {}
        fc = SimpleNamespace(name=tc["name"], args=args)
        part = SimpleNamespace(text=None, function_call=fc, thought=False)
        return SimpleNamespace(
            text=None,
            candidates=[SimpleNamespace(content=SimpleNamespace(parts=[part]))],
        )

    # Peek until we get the first meaningful chunk or EOF so retry/fallback triggers before streaming starts
    def _pump_next() -> Optional[SimpleNamespace]:
        if buffered_events:
            return buffered_events.pop(0)
        for raw_line in lines_iter:
            line = raw_line.strip()
            if not line or not line.startswith("data:"):
                continue
            payload_str = line[5:].strip()
            if payload_str == "[DONE]":
                for idx in sorted(pending_tool_calls):
                    buffered_events.append(_make_tool_chunk(pending_tool_calls[idx]))
                pending_tool_calls.clear()
                if buffered_events:
                    return buffered_events.pop(0)
                return None

            try:
                chunk_obj = json.loads(payload_str)
            except Exception:
                continue
            choices = chunk_obj.get("choices") or []
            if not choices:
                continue
            delta = choices[0].get("delta") or {}
            delta_text = delta.get("content")
            if delta_text:
                return _make_text_chunk(delta_text)
            for tc_delta in delta.get("tool_calls") or []:
                idx = int(tc_delta.get("index", 0))
                entry = pending_tool_calls.setdefault(idx, {"name": "", "arguments": ""})
                fn = tc_delta.get("function") or {}
                if fn.get("name"):
                    entry["name"] += fn["name"]
                if fn.get("arguments"):
                    entry["arguments"] += fn["arguments"]

        for idx in sorted(pending_tool_calls):
            buffered_events.append(_make_tool_chunk(pending_tool_calls[idx]))
        pending_tool_calls.clear()
        return buffered_events.pop(0) if buffered_events else None

    first_item = _pump_next()

    def _iterator() -> Iterator[SimpleNamespace]:
        try:
            if first_item is not None:
                yield first_item
            while True:
                nxt = _pump_next()
                if nxt is None:
                    break
                yield nxt
        finally:
            try:
                stream_ctx.__exit__(None, None, None)
            finally:
                client.close()

    return _iterator()


class _OpenAICompatChatSession:
    """Minimal chat wrapper mimicking `google.genai` `Chat.get_history()`."""

    def __init__(self, history: list[types.Content]):
        self._history = history

    def get_history(self) -> list[types.Content]:
        return list(self._history)


def openai_compat_create_and_send_chat(
    *,
    provider: str,
    model_id: str,
    message: Any,
    config: Any = None,
    history: Optional[list[types.Content]] = None,
    timeout_seconds: float = 45.0,
) -> tuple[_OpenAICompatChatSession, SimpleNamespace]:
    url, headers = _resolve_provider_auth(provider)
    sys_instr = getattr(config, "system_instruction", None) if config is not None else None
    temp = getattr(config, "temperature", None) if config is not None else None
    tools_list = list(getattr(config, "tools", None) or [])
    tool_map = {fn.__name__: fn for fn in tools_list if callable(fn)}
    afc_cfg = getattr(config, "automatic_function_calling", None) if config is not None else None
    max_rounds = int(getattr(afc_cfg, "maximum_remote_calls", 8) or 8)

    gemini_history: list[types.Content] = list(history or [])
    user_msg = (
        message
        if isinstance(message, types.Content)
        else types.Content(role="user", parts=[types.Part.from_text(text=str(message))])
    )
    gemini_history.append(user_msg)

    final_text = ""
    for _round in range(max_rounds + 1):
        messages = _convert_contents_to_messages(gemini_history, system_instruction=sys_instr)
        payload: dict[str, Any] = {
            "model": model_id,
            "messages": messages,
            "stream": False,
        }
        if temp is not None:
            payload["temperature"] = temp
        if tool_map and _round < max_rounds:
            payload["tools"] = [_callable_to_openai_tool(fn) for fn in tool_map.values()]
            payload["tool_choice"] = "auto"

        try:
            with httpx.Client(timeout=timeout_seconds) as client:
                resp = client.post(url, headers=headers, json=payload)
        except httpx.TimeoutException as exc:
            raise TimeoutError(f"{provider} chat timed out: {exc}") from exc
        except httpx.RequestError as exc:
            raise ConnectionError(f"{provider} chat network error: {exc}") from exc

        if resp.status_code >= 400:
            raise ProviderHttpError(resp.status_code, _extract_error_message(resp))

        data = resp.json()
        choice = (data.get("choices") or [{}])[0]
        msg_obj = choice.get("message") or {}
        tool_calls = msg_obj.get("tool_calls") or []

        if not tool_calls:
            final_text = msg_obj.get("content") or ""
            gemini_history.append(
                types.Content(role="model", parts=[types.Part.from_text(text=final_text)])
            )
            break

        model_parts: list[types.Part] = []
        resp_parts: list[types.Part] = []
        for tc in tool_calls:
            fn_obj = tc.get("function") or {}
            fn_name = fn_obj.get("name", "")
            try:
                fn_args = json.loads(fn_obj.get("arguments") or "{}")
                if not isinstance(fn_args, dict):
                    fn_args = {}
            except Exception:
                fn_args = {}

            model_parts.append(
                types.Part(function_call=types.FunctionCall(name=fn_name, args=fn_args))
            )
            tool_fn = tool_map.get(fn_name)
            if tool_fn is None:
                obs = {"error": f"Unknown tool '{fn_name}'."}
            else:
                try:
                    obs = tool_fn(**fn_args)
                except Exception as exc:
                    obs = {"error": str(exc)}
            resp_parts.append(
                types.Part.from_function_response(name=fn_name, response={"result": obs})
            )

        gemini_history.append(types.Content(role="model", parts=model_parts))
        gemini_history.append(types.Content(role="user", parts=resp_parts))

    return _OpenAICompatChatSession(gemini_history), SimpleNamespace(text=final_text)
