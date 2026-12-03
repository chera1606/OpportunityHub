import hashlib
import json
import math
import sqlite3
from pathlib import Path
from typing import Callable, Optional

from src.schemas.opportunity import OpportunitySchema

DEFAULT_DB_PATH = (
    Path(__file__).resolve().parent.parent.parent / "data" / "opportunities.db"
)


def cosine_similarity(v1: list[float], v2: list[float]) -> float:
    """
    Calculates the cosine similarity between two dense float vectors.
    Formula: (v1 . v2) / (||v1|| * ||v2||)
    Returns a score between -1.0 and 1.0 (higher = semantically closer).
    """
    if not v1 or not v2 or len(v1) != len(v2):
        return 0.0

    dot_product = sum(a * b for a, b in zip(v1, v2))
    norm_v1 = math.sqrt(sum(a * a for a in v1))
    norm_v2 = math.sqrt(sum(b * b for b in v2))

    if norm_v1 == 0.0 or norm_v2 == 0.0:
        return 0.0

    return dot_product / (norm_v1 * norm_v2)


def format_opportunity_for_embedding(opp: OpportunitySchema) -> str:
    """Converts an OpportunitySchema into a semantic string for indexing."""
    skills_text = ", ".join(opp.mandatory_skills)
    remote_text = "Remote" if opp.is_remote else f"On-site ({opp.location})"
    return (
        f"Title: {opp.title}. "
        f"Organization: {opp.organization}. "
        f"Type: {opp.opportunity_type.value}. "
        f"Required Skills: {skills_text}. "
        f"Workplace: {remote_text}."
    )


class OpportunityVectorStore:
    """
    SQLite-backed persistent vector store supporting idempotent upserts
    and SQL pre-filtered cosine similarity search.
    """

    def __init__(self, db_path: Optional[Path] = None):
        self.db_path = Path(db_path) if db_path is not None else DEFAULT_DB_PATH
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        return sqlite3.connect(str(self.db_path))

    def _init_schema(self) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS opportunities (
                    id TEXT PRIMARY KEY,
                    content_hash TEXT NOT NULL,
                    title TEXT NOT NULL,
                    organization TEXT NOT NULL,
                    opportunity_type TEXT NOT NULL,
                    deadline TEXT,
                    is_remote INTEGER NOT NULL,
                    location TEXT NOT NULL,
                    opportunity_json TEXT NOT NULL,
                    embedding_json TEXT NOT NULL
                )
                """
            )
            conn.commit()

    @staticmethod
    def _compute_id(opp: OpportunitySchema) -> str:
        raw_key = f"{opp.organization.strip().lower()}::{opp.title.strip().lower()}"
        return hashlib.sha256(raw_key.encode("utf-8")).hexdigest()[:16]

    @staticmethod
    def _compute_hash(text: str) -> str:
        return hashlib.sha256(text.encode("utf-8")).hexdigest()

    def upsert(
        self,
        opp: OpportunitySchema,
        embed_fn: Callable[[str], list[float]],
    ) -> bool:
        """
        Indexes an opportunity if it is new or its content changed.
        Returns True if an embedding was generated and stored, False if skipped.
        """
        opp_id = self._compute_id(opp)
        text = format_opportunity_for_embedding(opp)
        content_hash = self._compute_hash(text)

        with self._connect() as conn:
            row = conn.execute(
                "SELECT content_hash FROM opportunities WHERE id = ?",
                (opp_id,),
            ).fetchone()

            if row is not None and row[0] == content_hash:
                return False

            vector = embed_fn(text)
            conn.execute(
                """
                INSERT INTO opportunities (
                    id, content_hash, title, organization, opportunity_type,
                    deadline, is_remote, location, opportunity_json, embedding_json
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    content_hash = excluded.content_hash,
                    title = excluded.title,
                    organization = excluded.organization,
                    opportunity_type = excluded.opportunity_type,
                    deadline = excluded.deadline,
                    is_remote = excluded.is_remote,
                    location = excluded.location,
                    opportunity_json = excluded.opportunity_json,
                    embedding_json = excluded.embedding_json
                """,
                (
                    opp_id,
                    content_hash,
                    opp.title,
                    opp.organization,
                    opp.opportunity_type.value,
                    opp.deadline,
                    1 if opp.is_remote else 0,
                    opp.location,
                    opp.model_dump_json(),
                    json.dumps(vector),
                ),
            )
            conn.commit()
            return True

    def upsert_many(
        self,
        opportunities: list[OpportunitySchema],
        embed_fn: Callable[[str], list[float]],
    ) -> dict[str, int]:
        """Batch-indexes opportunities and reports how many were indexed vs skipped."""
        indexed = 0
        skipped = 0
        for opp in opportunities:
            if self.upsert(opp, embed_fn):
                indexed += 1
            else:
                skipped += 1
        return {"indexed": indexed, "skipped": skipped}

    def search(
        self,
        query_vector: list[float],
        top_k: int = 3,
        remote_only: bool = False,
        opportunity_type: Optional[str] = None,
        min_score: float = 0.0,
    ) -> list[tuple[float, OpportunitySchema]]:
        """
        Performs SQL metadata pre-filtering followed by cosine similarity ranking.
        """
        clauses: list[str] = []
        params: list[object] = []

        if remote_only:
            clauses.append("is_remote = 1")
        if opportunity_type:
            clauses.append("opportunity_type = ?")
            params.append(opportunity_type.strip().lower())

        where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
        sql = f"SELECT opportunity_json, embedding_json FROM opportunities {where_sql}"

        with self._connect() as conn:
            rows = conn.execute(sql, params).fetchall()

        scored: list[tuple[float, OpportunitySchema]] = []
        for opp_json, emb_json in rows:
            vector = json.loads(emb_json)
            score = cosine_similarity(query_vector, vector)
            if score >= min_score:
                opp = OpportunitySchema.model_validate_json(opp_json)
                scored.append((score, opp))

        scored.sort(key=lambda item: item[0], reverse=True)
        return scored[:top_k]

    def list_all(self) -> list[OpportunitySchema]:
        """Returns all opportunities stored in the index."""
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT opportunity_json FROM opportunities ORDER BY organization, title"
            ).fetchall()
        return [OpportunitySchema.model_validate_json(r[0]) for r in rows]

    def count(self) -> int:
        """Returns total number of indexed opportunities."""
        with self._connect() as conn:
            row = conn.execute("SELECT COUNT(*) FROM opportunities").fetchone()
        return int(row[0]) if row else 0