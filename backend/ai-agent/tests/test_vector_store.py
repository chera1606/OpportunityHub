from unittest.mock import MagicMock
from fastapi.testclient import TestClient

import src.main as main_module
from src.schemas.opportunity import OpportunitySchema, OpportunityType
from src.tools.opportunity_search import (
    ensure_catalog_indexed,
    search_opportunities_internal,
)
from src.vectorstore.opportunity_store import OpportunityVectorStore


def _make_opp(
    title: str,
    org: str = "TestOrg",
    opp_type: OpportunityType = OpportunityType.INTERNSHIP,
    is_remote: bool = True,
    skills: list[str] | None = None,
) -> OpportunitySchema:
    return OpportunitySchema(
        title=title,
        organization=org,
        opportunity_type=opp_type,
        deadline="2026-12-31",
        is_remote=is_remote,
        location="Remote" if is_remote else "London, UK",
        mandatory_skills=skills or ["Python"],
        target_graduation_years=[2027],
    )


def test_vector_store_idempotent_upsert_skips_unchanged_and_reindexes_on_change(tmp_path):
    store = OpportunityVectorStore(db_path=tmp_path / "test.db")
    opp = _make_opp("AI Intern", skills=["Python", "PyTorch"])

    embed_calls = 0

    def fake_embed(_: str) -> list[float]:
        nonlocal embed_calls
        embed_calls += 1
        return [1.0, 0.0]

    assert store.upsert(opp, fake_embed) is True
    assert store.upsert(opp, fake_embed) is False
    assert embed_calls == 1
    assert store.count() == 1

    # Update skills on the same (organization, title) -> must re-embed and update in place
    updated_opp = _make_opp("AI Intern", skills=["Python", "PyTorch", "CUDA"])
    assert store.upsert(updated_opp, fake_embed) is True
    assert embed_calls == 2
    assert store.count() == 1


def test_vector_store_isolates_private_user_rows_from_other_users(tmp_path):
    store = OpportunityVectorStore(db_path=tmp_path / "tenant.db")
    user_a_collected = _make_opp("Collected Backend Role", org="RemotiveBoard")
    user_a_pasted = _make_opp("Pasted Private Role", org="PrivateLink")

    assert store.upsert(user_a_collected, lambda _: [1.0, 0.0], owner_user_id="user-a") is True
    assert store.upsert(user_a_pasted, lambda _: [1.0, 0.0], owner_user_id="user-a") is True

    # User A sees both of their own jobs
    assert {o.title for o in store.list_all(user_id="user-a")} == {
        "Collected Backend Role",
        "Pasted Private Role",
    }
    # Brand-new User B sees 0 jobs until User B collects or analyzes their own
    assert store.list_all(user_id="user-b") == []
    assert store.search([1.0, 0.0], top_k=5, user_id="user-b") == []
    assert store.count(user_id="user-b") == 0

    # When User B collects the same role independently, User B gets their own copy
    assert store.upsert(user_a_collected, lambda _: [1.0, 0.0], owner_user_id="user-b") is True
    assert [o.title for o in store.list_all(user_id="user-b")] == ["Collected Backend Role"]


def test_vector_store_prefiltering_remote_and_type(tmp_path):
    store = OpportunityVectorStore(db_path=tmp_path / "filter.db")

    remote_intern = _make_opp("Remote Backend", opp_type=OpportunityType.INTERNSHIP, is_remote=True)
    onsite_fellow = _make_opp("Onsite Research", opp_type=OpportunityType.FELLOWSHIP, is_remote=False)
    remote_fellow = _make_opp("Remote Research", opp_type=OpportunityType.FELLOWSHIP, is_remote=True)

    vectors = {
        "Remote Backend": [1.0, 0.0],
        "Onsite Research": [1.0, 0.0],
        "Remote Research": [0.7, 0.7],
    }

    for opp in [remote_intern, onsite_fellow, remote_fellow]:
        store.upsert(opp, lambda text, t=opp.title: vectors[t])

    # remote_only=True must exclude Onsite Research despite its 1.0 cosine score
    remote_hits = store.search([1.0, 0.0], top_k=5, remote_only=True)
    remote_titles = [opp.title for _, opp in remote_hits]
    assert "Onsite Research" not in remote_titles
    assert set(remote_titles) == {"Remote Backend", "Remote Research"}

    # Combining remote_only=True and opportunity_type='fellowship'
    fellow_hits = store.search(
        [1.0, 0.0],
        top_k=5,
        remote_only=True,
        opportunity_type="fellowship",
    )
    assert len(fellow_hits) == 1
    assert fellow_hits[0][1].title == "Remote Research"


def test_vector_store_min_score_threshold(tmp_path):
    store = OpportunityVectorStore(db_path=tmp_path / "score.db")
    high_opp = _make_opp("ML Match")
    low_opp = _make_opp("Unrelated Role")

    store.upsert(high_opp, lambda _: [1.0, 0.0])
    store.upsert(low_opp, lambda _: [0.0, 1.0])

    hits = store.search([1.0, 0.0], top_k=5, min_score=0.9)
    assert len(hits) == 1
    assert hits[0][1].title == "ML Match"


def test_search_opportunities_internal_uses_persistent_store_with_one_query_call(tmp_path):
    store = OpportunityVectorStore(db_path=tmp_path / "search.db")
    catalog = [_make_opp("Cloud Intern", org="AWS"), _make_opp("AI Fellow", org="DeepMind")]

    mock_client = MagicMock()

    def mock_embed(model, contents):
        resp = MagicMock()
        emb = MagicMock()
        emb.values = [1.0, 0.0] if "cloud" in contents.lower() else [0.0, 1.0]
        resp.embeddings = [emb]
        return resp

    mock_client.models.embed_content.side_effect = mock_embed

    # Pre-index once (2 embedding calls)
    stats = ensure_catalog_indexed(store=store, catalog=catalog, client=mock_client)
    assert stats == {"indexed": 2, "skipped": 0}
    assert mock_client.models.embed_content.call_count == 2

    # Reset counter and search: must make ONLY 1 embedding call (the query)
    mock_client.models.embed_content.reset_mock()
    res = search_opportunities_internal(
        query="cloud infrastructure",
        top_k=2,
        client=mock_client,
        catalog=catalog,
        store=store,
    )

    assert mock_client.models.embed_content.call_count == 1
    assert res["results"][0]["title"] == "Cloud Intern"


def test_ingest_endpoint_rejects_empty_payload():
    client = TestClient(main_module.app)
    res = client.post("/api/v1/opportunities/ingest", json={})
    assert res.status_code == 400


def test_ingest_and_list_endpoints_with_isolated_store(tmp_path, monkeypatch):
    isolated_store = OpportunityVectorStore(db_path=tmp_path / "api.db")
    monkeypatch.setattr(main_module, "default_vector_store", isolated_store)
    monkeypatch.setattr(main_module, "get_embedding", lambda _: [1.0, 0.0])

    client = TestClient(main_module.app)
    opp = _make_opp("Backend API Intern", org="MonolithTech")

    res1 = client.post(
        "/api/v1/opportunities/ingest",
        json={"opportunity": opp.model_dump()},
    )
    assert res1.status_code == 200
    assert res1.json()["indexed"] is True
    assert res1.json()["total_indexed"] == 1

    # Re-posting the exact same opportunity skips re-embedding
    res2 = client.post(
        "/api/v1/opportunities/ingest",
        json={"opportunity": opp.model_dump()},
    )
    assert res2.status_code == 200
    assert res2.json()["indexed"] is False

    list_res = client.get("/api/v1/opportunities")
    assert list_res.status_code == 200
    assert list_res.json()["total"] == 1
    assert list_res.json()["opportunities"][0]["title"] == "Backend API Intern"


def test_vector_store_delete_owned_enforces_owner_isolation(tmp_path):
    store = OpportunityVectorStore(db_path=tmp_path / "delete.db")
    public_opp = _make_opp("Public Role", org="OpenOrg")
    private_opp = _make_opp("Private Role", org="MyOrg")

    store.upsert(public_opp, lambda _: [1.0, 0.0], owner_user_id=None)
    store.upsert(private_opp, lambda _: [0.0, 1.0], owner_user_id="user_a")

    stored_public_id = store.list_all(user_id=None)[0].opportunity_id
    stored_private_id = store.list_all(user_id="user_a")[0].opportunity_id

    # Cannot delete shared public catalog item or another user's item
    assert store.delete_owned(stored_public_id, "user_a") is False
    assert store.delete_owned(stored_private_id, "user_b") is False
    assert len(store.list_all(user_id=None)) == 1
    assert len(store.list_all(user_id="user_a")) == 1

    # Owner can delete their own private item
    assert store.delete_owned(stored_private_id, "user_a") is True
    assert store.list_all(user_id="user_a") == []
    assert [o.title for o in store.list_all(user_id=None)] == ["Public Role"]