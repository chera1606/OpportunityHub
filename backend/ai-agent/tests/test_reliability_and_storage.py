import json
import logging
from datetime import date
import sqlite3

from src.memory.session_store import SessionStore
from src.observability.logging_config import JsonLogFormatter, request_id_var, scrub_secrets
from src.tools.deadline_checker import verify_deadline
from src.tools.opportunity_search import clear_embedding_cache, get_embedding
from src.vectorstore.opportunity_store import OpportunityVectorStore


def test_verify_deadline_supports_rolling_and_utc_offset_conversion():
    rolling = verify_deadline("Rolling", reference_date=date(2026, 12, 10))
    assert rolling["status"] == "ROLLING"
    assert rolling["is_expired"] is False

    # 2026-12-09T23:30:00-05:00 is 2026-12-10T04:30:00Z -> ACTIVE on 2026-12-10
    tz_res = verify_deadline(
        "2026-12-09T23:30:00-05:00",
        reference_date=date(2026, 12, 10),
    )
    assert tz_res["deadline_date"] == "2026-12-10"
    assert tz_res["status"] == "ACTIVE"
    assert tz_res["days_remaining"] == 0


def test_vector_store_enables_wal_and_embedding_model_column(tmp_path):
    db_path = tmp_path / "vec.db"
    store = OpportunityVectorStore(db_path=db_path)
    with sqlite3.connect(str(db_path)) as conn:
        mode = conn.execute("PRAGMA journal_mode;").fetchone()[0]
        cols = {row[1] for row in conn.execute("PRAGMA table_info(opportunities)").fetchall()}
    assert str(mode).lower() == "wal"
    assert "embedding_model" in cols
    assert store.count() == 0


def test_session_store_evicts_lru_when_max_sessions_exceeded():
    store = SessionStore(max_turns=3, ttl_seconds=60.0, max_sessions=2)
    store.get_or_create("s1")
    store.get_or_create("s2")
    store.get_or_create("s3")
    assert store.active_session_count() == 2


def test_json_log_formatter_includes_request_id_and_scrubs_secrets():
    assert "Bearer [REDACTED]" in scrub_secrets("Authorization: Bearer abc.def.ghi")
    assert "[REDACTED_GEMINI_KEY]" in scrub_secrets("key=AIzaSyDummyKey123456789012345")

    token = request_id_var.set("req-abc-123")
    try:
        formatter = JsonLogFormatter()
        record = logging.LogRecord(
            name="test",
            level=logging.INFO,
            pathname=__file__,
            lineno=1,
            msg="Called with Bearer secret123",
            args=(),
            exc_info=None,
        )
        parsed = json.loads(formatter.format(record))
        assert parsed["request_id"] == "req-abc-123"
        assert "secret123" not in parsed["msg"]
    finally:
        request_id_var.reset(token)


def test_get_embedding_caches_default_client_queries(monkeypatch):
    clear_embedding_cache()
    calls = 0

    class FakeEmb:
        values = [0.1, 0.2, 0.3]

    class FakeResp:
        embeddings = [FakeEmb()]

    def fake_embed(client, *, contents, **kwargs):
        nonlocal calls
        calls += 1
        return FakeResp()

    monkeypatch.setattr("src.services.gemini_client.get_gemini_client", lambda c=None: object())
    monkeypatch.setattr("src.services.gemini_client.embed_content_with_retry", fake_embed)

    v1 = get_embedding("python backend intern")
    v2 = get_embedding("python backend intern")
    assert v1 == [0.1, 0.2, 0.3]
    assert v2 == [0.1, 0.2, 0.3]
    assert calls == 1
