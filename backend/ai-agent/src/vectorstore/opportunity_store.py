import hashlib
import json
import logging
import math
import sqlite3
from pathlib import Path
from typing import Callable, Optional

logger = logging.getLogger(__name__)

from src.schemas.opportunity import (
    OpportunitySchema,
    compute_canonical_opportunity_id,
    compute_fingerprint_key,
    compute_legacy_id,
)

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
    pref_text = ", ".join(opp.preferred_skills)
    remote_text = "Remote" if opp.is_remote else f"On-site ({opp.location})"
    base = (
        f"Title: {opp.title}. "
        f"Organization: {opp.organization}. "
        f"Type: {opp.opportunity_type.value}. "
        f"Required Skills: {skills_text}. "
        f"Workplace: {remote_text}."
    )
    if pref_text:
        base += f" Preferred Skills: {pref_text}."
    return base


class OpportunityVectorStore:
    """
    SQLite-backed persistent vector store supporting stable canonical IDs,
    legacy row promotion, idempotent upserts, per-user visibility isolation,
    cross-source fingerprint queries, and SQL pre-filtered cosine similarity search.
    """

    def __init__(self, db_path: Optional[Path] = None):
        self.db_path = Path(db_path) if db_path is not None else DEFAULT_DB_PATH
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(str(self.db_path), timeout=5.0)
        conn.execute("PRAGMA journal_mode = WAL;")
        conn.execute("PRAGMA busy_timeout = 5000;")
        return conn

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
                    embedding_json TEXT NOT NULL,
                    opportunity_id TEXT,
                    external_id TEXT,
                    source_name TEXT,
                    fingerprint_key TEXT,
                    schema_version INTEGER NOT NULL DEFAULT 1,
                    owner_user_id TEXT
                )
                """
            )
            existing_cols = {
                row[1]
                for row in conn.execute("PRAGMA table_info(opportunities)").fetchall()
            }
            migrations = [
                ("opportunity_id", "TEXT"),
                ("external_id", "TEXT"),
                ("source_name", "TEXT"),
                ("fingerprint_key", "TEXT"),
                ("schema_version", "INTEGER NOT NULL DEFAULT 1"),
                ("owner_user_id", "TEXT"),
                ("embedding_model", "TEXT"),
            ]
            for col_name, col_def in migrations:
                if col_name not in existing_cols:
                    conn.execute(
                        f"ALTER TABLE opportunities ADD COLUMN {col_name} {col_def}"
                    )

            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_opp_opportunity_id ON opportunities(opportunity_id)"
            )
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_opp_source_ext ON opportunities(source_name, external_id)"
            )
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_opp_fingerprint ON opportunities(fingerprint_key)"
            )
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_opp_owner ON opportunities(owner_user_id)"
            )

            # Backfill legacy rows smoothly in place
            legacy_rows = conn.execute(
                "SELECT id, title, organization, opportunity_json FROM opportunities WHERE opportunity_id IS NULL OR fingerprint_key IS NULL"
            ).fetchall()
            for row_id, title, org, opp_json in legacy_rows:
                try:
                    parsed = json.loads(opp_json)
                except Exception as exc:
                    logger.warning("Failed to parse legacy opportunity_json for id=%s: %s", row_id, exc)
                    parsed = {}
                fp = parsed.get("fingerprint_key") or compute_fingerprint_key(org, title)
                src_name = parsed.get("source_name")
                ext_id = parsed.get("external_id")
                src_url = parsed.get("source_url")
                schema_ver = int(parsed.get("schema_version") or 1)
                opp_id = parsed.get("opportunity_id") or compute_canonical_opportunity_id(
                    organization=org,
                    title=title,
                    source_name=src_name,
                    external_id=ext_id,
                    source_url=src_url,
                )
                if not opp_id:
                    opp_id = row_id
                conn.execute(
                    """
                    UPDATE opportunities
                    SET opportunity_id = ?, external_id = ?, source_name = ?, fingerprint_key = ?, schema_version = ?
                    WHERE id = ?
                    """,
                    (opp_id, ext_id, src_name, fp, schema_ver, row_id),
                )
            conn.commit()

    @staticmethod
    def _owner_filter_clause(user_id: Optional[str]) -> tuple[str, list[object]]:
        cleaned = user_id.strip() if isinstance(user_id, str) and user_id.strip() else None
        if cleaned:
            return "owner_user_id = ?", [cleaned]
        return "owner_user_id IS NULL", []

    @staticmethod
    def _compute_id(opp: OpportunitySchema, owner_user_id: Optional[str] = None) -> str:
        base_id = opp.opportunity_id or compute_canonical_opportunity_id(
            organization=opp.organization,
            title=opp.title,
            source_name=opp.source_name,
            external_id=opp.external_id,
            source_url=opp.source_url,
        )
        cleaned_owner = (
            owner_user_id.strip()
            if isinstance(owner_user_id, str) and owner_user_id.strip()
            else None
        )
        if not cleaned_owner:
            return base_id
        # Scope private user-submitted/custom rows so distinct users never collide on PK
        scoped_hash = hashlib.sha256(f"{cleaned_owner}::{base_id}".encode("utf-8")).hexdigest()[:16]
        return f"opp_u_{scoped_hash}"

    @staticmethod
    def _compute_hash(opp: OpportunitySchema, embedding_text: str) -> str:
        canonical_payload = opp.model_dump_json(exclude={"extracted_at", "opportunity_id", "fingerprint_key"})
        return hashlib.sha256(f"{embedding_text}||{canonical_payload}".encode("utf-8")).hexdigest()

    def _find_existing_row(
        self,
        conn: sqlite3.Connection,
        opp: OpportunitySchema,
        canonical_id: str,
        owner_user_id: Optional[str] = None,
    ) -> Optional[tuple[str, str]]:
        # 1. Exact canonical row ID match (scoped to same owner)
        row = conn.execute(
            "SELECT id, content_hash FROM opportunities WHERE (id = ? OR opportunity_id = ?) AND owner_user_id IS ?",
            (canonical_id, canonical_id, owner_user_id),
        ).fetchone()
        if row is not None:
            return row[0], row[1]

        # 2. Provider-specific (source_name, external_id) match within same owner scope
        if opp.source_name and opp.external_id:
            row = conn.execute(
                "SELECT id, content_hash FROM opportunities WHERE source_name = ? AND external_id = ? AND owner_user_id IS ?",
                (opp.source_name, opp.external_id, owner_user_id),
            ).fetchone()
            if row is not None:
                return row[0], row[1]

        # 3. Promote legacy sha256(org::title) row when public/same owner
        if owner_user_id is None:
            legacy_id = compute_legacy_id(opp.organization, opp.title)
            row = conn.execute(
                "SELECT id, content_hash, source_name, external_id FROM opportunities WHERE id = ? AND owner_user_id IS NULL",
                (legacy_id,),
            ).fetchone()
            if row is not None:
                existing_src, existing_ext = row[2], row[3]
                same_or_unassigned_source = (
                    existing_src is None or opp.source_name is None or existing_src == opp.source_name
                )
                if existing_ext is None and same_or_unassigned_source:
                    return row[0], row[1]

        return None

    def upsert(
        self,
        opp: OpportunitySchema,
        embed_fn: Callable[[str], list[float]],
        owner_user_id: Optional[str] = None,
    ) -> bool:
        """
        Indexes an opportunity if it is new or its structured content changed.
        Public feed rows leave `owner_user_id=None`; private pasted/custom-feed
        rows set `owner_user_id` so other users cannot view them.
        """
        cleaned_owner = (
            owner_user_id.strip()
            if isinstance(owner_user_id, str) and owner_user_id.strip()
            else None
        )
        canonical_id = self._compute_id(opp, owner_user_id=cleaned_owner)
        fingerprint_key = opp.fingerprint_key or compute_fingerprint_key(opp.organization, opp.title)
        normalized_opp = opp.model_copy(
            update={"opportunity_id": canonical_id, "fingerprint_key": fingerprint_key}
        )

        text = format_opportunity_for_embedding(normalized_opp)
        content_hash = self._compute_hash(normalized_opp, text)

        with self._connect() as conn:
            existing = self._find_existing_row(
                conn,
                normalized_opp,
                canonical_id,
                owner_user_id=cleaned_owner,
            )
            if existing is not None and existing[1] == content_hash:
                return False

            vector = embed_fn(text)
            if existing is not None:
                existing_pk = existing[0]
                conn.execute(
                    """
                    UPDATE opportunities
                    SET id = ?,
                        content_hash = ?,
                        title = ?,
                        organization = ?,
                        opportunity_type = ?,
                        deadline = ?,
                        is_remote = ?,
                        location = ?,
                        opportunity_json = ?,
                        embedding_json = ?,
                        opportunity_id = ?,
                        external_id = ?,
                        source_name = ?,
                        fingerprint_key = ?,
                        schema_version = ?,
                        owner_user_id = ?
                    WHERE id = ?
                    """,
                    (
                        canonical_id,
                        content_hash,
                        normalized_opp.title,
                        normalized_opp.organization,
                        normalized_opp.opportunity_type.value,
                        normalized_opp.deadline,
                        1 if normalized_opp.is_remote else 0,
                        normalized_opp.location,
                        normalized_opp.model_dump_json(),
                        json.dumps(vector),
                        canonical_id,
                        normalized_opp.external_id,
                        normalized_opp.source_name,
                        fingerprint_key,
                        normalized_opp.schema_version,
                        cleaned_owner,
                        existing_pk,
                    ),
                )
            else:
                conn.execute(
                    """
                    INSERT INTO opportunities (
                        id, content_hash, title, organization, opportunity_type,
                        deadline, is_remote, location, opportunity_json, embedding_json,
                        opportunity_id, external_id, source_name, fingerprint_key, schema_version,
                        owner_user_id
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        canonical_id,
                        content_hash,
                        normalized_opp.title,
                        normalized_opp.organization,
                        normalized_opp.opportunity_type.value,
                        normalized_opp.deadline,
                        1 if normalized_opp.is_remote else 0,
                        normalized_opp.location,
                        normalized_opp.model_dump_json(),
                        json.dumps(vector),
                        canonical_id,
                        normalized_opp.external_id,
                        normalized_opp.source_name,
                        fingerprint_key,
                        normalized_opp.schema_version,
                        cleaned_owner,
                    ),
                )
            conn.commit()
            return True

    def upsert_many(
        self,
        opportunities: list[OpportunitySchema],
        embed_fn: Callable[[str], list[float]],
        owner_user_id: Optional[str] = None,
    ) -> dict[str, int]:
        """Batch-indexes opportunities and reports how many were indexed vs skipped."""
        indexed = 0
        skipped = 0
        for opp in opportunities:
            if self.upsert(opp, embed_fn, owner_user_id=owner_user_id):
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
        user_id: Optional[str] = None,
    ) -> list[tuple[float, OpportunitySchema]]:
        """
        Performs SQL metadata pre-filtering followed by cosine similarity ranking.
        Visible rows include public feed items (`owner_user_id IS NULL`) plus items
        owned by `user_id` when provided.
        """
        owner_clause, params = self._owner_filter_clause(user_id)
        clauses: list[str] = [owner_clause]

        if remote_only:
            clauses.append("is_remote = 1")
        if opportunity_type:
            clauses.append("opportunity_type = ?")
            params.append(opportunity_type.strip().lower())

        where_sql = f"WHERE {' AND '.join(clauses)}"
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

    def list_all(self, user_id: Optional[str] = None) -> list[OpportunitySchema]:
        """Returns public opportunities plus private opportunities owned by `user_id`."""
        owner_clause, params = self._owner_filter_clause(user_id)
        with self._connect() as conn:
            rows = conn.execute(
                f"SELECT opportunity_json FROM opportunities WHERE {owner_clause} ORDER BY organization, title",
                params,
            ).fetchall()
        return [OpportunitySchema.model_validate_json(r[0]) for r in rows]

    def find_by_fingerprint(
        self,
        fingerprint_key: str,
        user_id: Optional[str] = None,
    ) -> list[OpportunitySchema]:
        """Returns visible indexed opportunities sharing the given organization::title fingerprint."""
        owner_clause, owner_params = self._owner_filter_clause(user_id)
        with self._connect() as conn:
            rows = conn.execute(
                f"SELECT opportunity_json FROM opportunities WHERE fingerprint_key = ? AND {owner_clause}",
                [fingerprint_key, *owner_params],
            ).fetchall()
        return [OpportunitySchema.model_validate_json(r[0]) for r in rows]

    def get_by_opportunity_id(self, opportunity_id: str) -> Optional[OpportunitySchema]:
        """Fetches a single opportunity by canonical opportunity_id or primary id."""
        with self._connect() as conn:
            row = conn.execute(
                "SELECT opportunity_json FROM opportunities WHERE opportunity_id = ? OR id = ?",
                (opportunity_id, opportunity_id),
            ).fetchone()
        return OpportunitySchema.model_validate_json(row[0]) if row else None

    def count(self, user_id: Optional[str] = None) -> int:
        """Returns number of visible opportunities (public + owned by `user_id`)."""
        owner_clause, params = self._owner_filter_clause(user_id)
        with self._connect() as conn:
            row = conn.execute(
                f"SELECT COUNT(*) FROM opportunities WHERE {owner_clause}",
                params,
            ).fetchone()
        return int(row[0]) if row else 0

    def has_source_external_id(
        self,
        source_name: Optional[str],
        external_id: Optional[str],
        user_id: Optional[str] = None,
    ) -> bool:
        """Fast pre-check before calling Gemini extraction on an already-indexed post."""
        if not source_name or not external_id:
            return False
        cleaned_owner = (
            user_id.strip()
            if isinstance(user_id, str) and user_id.strip()
            else None
        )
        with self._connect() as conn:
            row = conn.execute(
                "SELECT 1 FROM opportunities WHERE source_name = ? AND external_id = ? AND owner_user_id IS ? LIMIT 1",
                (source_name, external_id, cleaned_owner),
            ).fetchone()
        return row is not None
