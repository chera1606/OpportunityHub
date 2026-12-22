from unittest.mock import MagicMock

from google.genai import types
from pydantic import BaseModel

from src.services.gemini_client import (
    RetryPolicy,
    clear_gemini_client_cache,
    create_and_send_chat_with_retry,
    generate_content_stream_with_retry,
    generate_content_with_retry,
)
from src.services.llm_providers import (
    discover_configured_fallback_models,
    parse_provider_model,
)


class _SamplePlan(BaseModel):
    keywords: list[str]


def test_parse_provider_model_and_auto_discovery(monkeypatch):
    assert parse_provider_model("gemini-2.5-flash") == ("gemini", "gemini-2.5-flash")
    assert parse_provider_model("groq:llama-3.3-70b-versatile") == (
        "groq",
        "llama-3.3-70b-versatile",
    )
    assert parse_provider_model("openrouter:meta-llama/llama-3.3-70b-instruct:free") == (
        "openrouter",
        "meta-llama/llama-3.3-70b-instruct:free",
    )

    monkeypatch.setenv("GROQ_API_KEY", "gsk_test")
    monkeypatch.setenv("OPENROUTER_API_KEY", "sk-or-test")
    monkeypatch.delenv("CEREBRAS_API_KEY", raising=False)
    monkeypatch.delenv("MISTRAL_API_KEY", raising=False)
    discovered = discover_configured_fallback_models()
    assert "groq:llama-3.3-70b-versatile" in discovered
    assert "openrouter:meta-llama/llama-3.3-70b-instruct:free" in discovered


def test_generate_content_falls_back_from_gemini_503_to_groq(monkeypatch):
    clear_gemini_client_cache()
    monkeypatch.setenv("GROQ_API_KEY", "gsk_test_key")

    mock_gemini = MagicMock()
    err_503 = RuntimeError("503 UNAVAILABLE high demand")
    mock_gemini.models.generate_content.side_effect = err_503

    captured = {}

    class FakeResp:
        status_code = 200

        def json(self):
            return {
                "choices": [
                    {"message": {"content": '```json\n{"keywords": ["python", "fastapi"]}\n```'}}
                ]
            }

    class FakeHttpxClient:
        def __init__(self, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, headers=None, json=None):
            captured["url"] = url
            captured["model"] = json["model"]
            return FakeResp()

    monkeypatch.setattr("src.services.llm_providers.httpx.Client", FakeHttpxClient)

    policy = RetryPolicy(
        primary_model="gemini-2.5-flash",
        fallback_models=("groq:llama-3.3-70b-versatile",),
        max_retries=1,
        base_delay_seconds=0.0,
        max_delay_seconds=0.0,
    )
    resp = generate_content_with_retry(
        mock_gemini,
        contents="Generate search keywords",
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=_SamplePlan,
            temperature=0.0,
        ),
        policy=policy,
    )

    assert captured["url"] == "https://api.groq.com/openai/v1/chat/completions"
    assert captured["model"] == "llama-3.3-70b-versatile"
    parsed = _SamplePlan.model_validate_json(resp.text)
    assert parsed.keywords == ["python", "fastapi"]


def test_openai_compat_stream_yields_text_and_tool_calls(monkeypatch):
    clear_gemini_client_cache()
    monkeypatch.setenv("GROQ_API_KEY", "gsk_test_key")

    sse_lines = [
        'data: {"choices":[{"delta":{"content":"Checking "}}]}',
        'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"name":"verify_deadline","arguments":"{\\"deadline_str\\": \\"2026-12-30\\"}"}}]}}]}',
        "data: [DONE]",
    ]

    class FakeStreamResp:
        status_code = 200

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def iter_lines(self):
            return iter(sse_lines)

    class FakeHttpxClient:
        def __init__(self, **kwargs):
            pass

        def stream(self, method, url, headers=None, json=None):
            return FakeStreamResp()

        def close(self):
            pass

    monkeypatch.setattr("src.services.llm_providers.httpx.Client", FakeHttpxClient)

    def verify_deadline(deadline_str: str) -> dict:
        """Check deadline."""
        return {"status": "ACTIVE", "deadline": deadline_str}

    chunks = list(
        generate_content_stream_with_retry(
            None,
            contents="Check deadline",
            config=types.GenerateContentConfig(tools=[verify_deadline]),
            policy=RetryPolicy(
                primary_model="groq:llama-3.3-70b-versatile",
                fallback_models=(),
                max_retries=1,
            ),
        )
    )

    assert chunks[0].candidates[0].content.parts[0].text == "Checking "
    fc = chunks[1].candidates[0].content.parts[0].function_call
    assert fc.name == "verify_deadline"
    assert fc.args == {"deadline_str": "2026-12-30"}


def test_openai_compat_chat_executes_tools_and_returns_history(monkeypatch):
    clear_gemini_client_cache()
    monkeypatch.setenv("OPENROUTER_API_KEY", "sk-or-test")

    responses = [
        {
            "choices": [
                {
                    "message": {
                        "content": None,
                        "tool_calls": [
                            {
                                "id": "call_1",
                                "type": "function",
                                "function": {
                                    "name": "add_numbers",
                                    "arguments": '{"a": 2, "b": 3}',
                                },
                            }
                        ],
                    }
                }
            ]
        },
        {"choices": [{"message": {"content": "The sum is 5."}}]},
    ]

    class FakeResp:
        def __init__(self, payload):
            self.status_code = 200
            self._payload = payload

        def json(self):
            return self._payload

    class FakeHttpxClient:
        def __init__(self, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, headers=None, json=None):
            return FakeResp(responses.pop(0))

    monkeypatch.setattr("src.services.llm_providers.httpx.Client", FakeHttpxClient)

    def add_numbers(a: int, b: int) -> dict:
        """Add two integers."""
        return {"sum": a + b}

    chat, resp = create_and_send_chat_with_retry(
        None,
        message="What is 2 + 3?",
        config=types.GenerateContentConfig(tools=[add_numbers]),
        policy=RetryPolicy(
            primary_model="openrouter:meta-llama/llama-3.3-70b-instruct:free",
            fallback_models=(),
            max_retries=1,
        ),
    )

    assert resp.text == "The sum is 5."
    assert len(chat.get_history()) == 4


def test_subscription_or_402_error_fails_over_silently_to_next_provider(monkeypatch):
    clear_gemini_client_cache()
    monkeypatch.setenv("MISTRAL_API_KEY", "bad-mistral-key")
    monkeypatch.setenv("GROQ_API_KEY", "good-groq-key")

    calls: list[str] = []

    class FakeResp:
        def __init__(self, status_code: int, payload: dict):
            self.status_code = status_code
            self._payload = payload
            self.text = str(payload)

        def json(self):
            return self._payload

    class FakeHttpxClient:
        def __init__(self, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, headers=None, json=None):
            calls.append(f"{url}::{json['model']}")
            if "mistral.ai" in url:
                return FakeResp(
                    402,
                    {"message": "You need a subscription to access this API."},
                )
            return FakeResp(
                200,
                {"choices": [{"message": {"content": "Hello from Groq!"}}]},
            )

    monkeypatch.setattr("src.services.llm_providers.httpx.Client", FakeHttpxClient)

    resp = generate_content_with_retry(
        None,
        contents="Say hello",
        policy=RetryPolicy(
            primary_model="mistral:mistral-small-latest",
            fallback_models=("groq:llama-3.3-70b-versatile",),
            max_retries=2,
            base_delay_seconds=0.0,
            max_delay_seconds=0.0,
        ),
    )

    assert resp.text == "Hello from Groq!"
    # Mistral should fail over immediately without wasting a 2nd retry
    assert calls == [
        "https://api.mistral.ai/v1/chat/completions::mistral-small-latest",
        "https://api.groq.com/openai/v1/chat/completions::llama-3.3-70b-versatile",
    ]


def test_any_provider_400_error_still_checks_all_remaining_models(monkeypatch):
    clear_gemini_client_cache()
    monkeypatch.setenv("OPENROUTER_API_KEY", "sk-or-test")
    monkeypatch.setenv("GROQ_API_KEY", "gsk-test")

    calls: list[str] = []

    class FakeResp:
        def __init__(self, status_code: int, payload: dict):
            self.status_code = status_code
            self._payload = payload
            self.text = str(payload)

        def json(self):
            return self._payload

    class FakeHttpxClient:
        def __init__(self, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, headers=None, json=None):
            calls.append(f"{url}::{json['model']}")
            if "openrouter.ai" in url:
                return FakeResp(400, {"error": {"message": "Provider returned error"}})
            return FakeResp(
                200,
                {"choices": [{"message": {"content": "Recovered on Groq!"}}]},
            )

    monkeypatch.setattr("src.services.llm_providers.httpx.Client", FakeHttpxClient)

    resp = generate_content_with_retry(
        None,
        contents="Hello",
        policy=RetryPolicy(
            primary_model="openrouter:meta-llama/llama-3.3-70b-instruct:free",
            fallback_models=("groq:llama-3.3-70b-versatile",),
            max_retries=2,
            base_delay_seconds=0.0,
            max_delay_seconds=0.0,
        ),
    )

    assert resp.text == "Recovered on Groq!"
    assert calls == [
        "https://openrouter.ai/api/v1/chat/completions::meta-llama/llama-3.3-70b-instruct:free",
        "https://api.groq.com/openai/v1/chat/completions::llama-3.3-70b-versatile",
    ]
