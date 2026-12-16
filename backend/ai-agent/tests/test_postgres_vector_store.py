from typing import Any

from src.schemas.opportunity import OpportunitySchema, OpportunityType
from src.vectorstore.opportunity_store import (
    OpportunityVectorStore,
    format_pgvector_literal,
)


class _FakeCursor:
    def __init__(self, rows: list[tuple[Any, ...]]):
        self._rows = rows

    def fetchone(self):
        return self._rows[0] if self._rows else None

    def fetchall(self):
        return list(self._rows)


class _FakePgConnection:
    def __init__(self):
        self.executed: list[tuple[str, Any]] = []
        self.rows: list[tuple[Any, ...]] = []
        self.committed = False

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, tb):
        return False

    def execute(self, sql: str, params: Any = None):
        self.executed.append((sql.strip(), params))
        if "SELECT opportunity_json, (1 - (embedding <=>" in sql:
            return _FakeCursor(self.rows)
        return _FakeCursor([])

    def commit(self):
        self.committed = True


def _sample_opp() -> OpportunitySchema:
    return OpportunitySchema(
        title="Backend Python Intern",
        organization="Kora Labs",
        opportunity_type=OpportunityType.INTERNSHIP,
        is_remote=True,
        location="Remote",
        mandatory_skills=["Python", "FastAPI"],
        preferred_skills=["PostgreSQL"],
        source_name="himalayas",
        external_id="him-101",
    )


def test_format_pgvector_literal():
    assert format_pgvector_literal([0.5, -0.25, 1.0]) == "[0.5,-0.25,1]"


def test_postgres_vector_store_schema_upsert_and_search():
    fake_conn = _FakePgConnection()
    store = OpportunityVectorStore(
        database_url="postgresql://postgres:pass@db.example.com:5432/postgres",
        connect_fn=lambda _url: fake_conn,
    )

    assert store.is_postgres is True
    schema_sql = "\n".join(sql for sql, _ in fake_conn.executed)
    assert "CREATE EXTENSION IF NOT EXISTS vector" in schema_sql
    assert "CREATE TABLE IF NOT EXISTS ai_opportunities" in schema_sql
    assert "embedding vector NOT NULL" in schema_sql

    opp = _sample_opp()
    inserted = store.upsert(opp, embed_fn=lambda _t: [0.1, 0.2, 0.3], owner_user_id="user_1")
    assert inserted is True
    assert fake_conn.committed is True

    insert_calls = [
        (sql, params)
        for sql, params in fake_conn.executed
        if sql.startswith("INSERT INTO ai_opportunities")
    ]
    assert len(insert_calls) == 1
    assert "%s::vector" in insert_calls[0][0]
    assert "[0.1,0.2,0.3]" in insert_calls[0][1]

    fake_conn.rows = [(opp.model_dump_json(), 0.91)]
    results = store.search(
        query_vector=[0.1, 0.2, 0.3],
        top_k=3,
        remote_only=True,
        min_score=0.5,
        user_id="user_1",
    )
    assert len(results) == 1
    assert results[0][0] == 0.91
    assert results[0][1].title == "Backend Python Intern"
    search_sql = fake_conn.executed[-1][0]
    assert "is_remote = TRUE" in search_sql
    assert "embedding <=> %s::vector" in search_sql
