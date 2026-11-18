import pytest
from unittest.mock import MagicMock
from src.tools.opportunity_search import (
    cosine_similarity,
    search_opportunities,
    search_opportunities_internal,
    OPPORTUNITY_CATALOG
)
from src.schemas.opportunity import OpportunitySchema, OpportunityType


# Cosine similarity mathematical tests

def test_cosine_similarity_identical_vectors():
    """Identical vectors must have a cosine similarity of exactly 1.0."""
    v1 = [1.0, 2.0, 3.0]
    v2 = [1.0, 2.0, 3.0]
    assert pytest.approx(cosine_similarity(v1, v2), 0.0001) == 1.0


def test_cosine_similarity_orthogonal_vectors():
    """Perpendicular (orthogonal) vectors have an angle of 90 deg -> similarity 0.0."""
    v1 = [1.0, 0.0]
    v2 = [0.0, 1.0]
    assert pytest.approx(cosine_similarity(v1, v2), 0.0001) == 0.0


def test_cosine_similarity_opposite_vectors():
    """Diametrically opposed vectors have an angle of 180 deg -> similarity -1.0."""
    v1 = [2.0, 4.0]
    v2 = [-2.0, -4.0]
    assert pytest.approx(cosine_similarity(v1, v2), 0.0001) == -1.0


def test_cosine_similarity_zero_vectors_and_mismatch():
    """Zero vectors or mismatched dimensions should return 0.0 without throwing errors."""
    assert cosine_similarity([0.0, 0.0], [1.0, 2.0]) == 0.0
    assert cosine_similarity([1.0, 2.0], [1.0, 2.0, 3.0]) == 0.0
    assert cosine_similarity([], []) == 0.0


# Behavioral & ranking tests for search_opportunities

def test_search_opportunities_empty_query():
    """An empty query should return 0 results gracefully without crashing."""
    result = search_opportunities("")
    assert result["total_matches"] == 0
    assert len(result["results"]) == 0
    assert "empty" in result["message"].lower()


def test_search_opportunities_ranking_with_mocked_embeddings():
    """
    Unit test to verify that the search tool correctly sorts opportunities
    by cosine similarity score and returns the top_k.
    """
    ai_opp = OpportunitySchema(
        title="AI Research Intern",
        organization="AI Lab",
        opportunity_type=OpportunityType.INTERNSHIP,
        deadline="2026-12-01",
        is_remote=True,
        location="Remote",
        mandatory_skills=["Python", "PyTorch"],
        target_graduation_years=[2027]
    )
    
    web_opp = OpportunitySchema(
        title="Frontend Web Developer",
        organization="WebCorp",
        opportunity_type=OpportunityType.INTERNSHIP,
        deadline="2026-12-01",
        is_remote=True,
        location="Remote",
        mandatory_skills=["JavaScript", "React"],
        target_graduation_years=[2027]
    )

    test_catalog = [ai_opp, web_opp]

    mock_client = MagicMock()
    
    def mock_embed_content(model, contents):
        mock_response = MagicMock()
        mock_embed = MagicMock()
        
        if "neural" in contents.lower() or "ai research" in contents.lower():
            mock_embed.values = [1.0, 0.0]
        else:
            mock_embed.values = [0.0, 1.0]
            
        mock_response.embeddings = [mock_embed]
        return mock_response

    mock_client.models.embed_content.side_effect = mock_embed_content

    result = search_opportunities_internal(
        query="Looking for neural networks and PyTorch",
        top_k=2,
        client=mock_client,
        catalog=test_catalog
    )

    assert result["total_matches"] == 2
    top_result = result["results"][0]
    second_result = result["results"][1]

    assert top_result["title"] == "AI Research Intern"
    assert top_result["relevance_score"] == 1.0
    assert second_result["title"] == "Frontend Web Developer"
    assert second_result["relevance_score"] == 0.0
