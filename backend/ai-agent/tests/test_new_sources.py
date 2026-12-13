from src.collectors.sources import (
    BUILTIN_SOURCE_CATALOG,
    HackerNewsJobsSource,
    HimalayasSource,
    JobicySource,
    WebpageSource,
    WorkingNomadsSource,
)


def test_builtin_catalog_includes_new_professional_sources():
    keys = {entry["key"] for entry in BUILTIN_SOURCE_CATALOG}
    assert {
        "remotive",
        "arbeitnow",
        "themuse",
        "remoteok",
        "himalayas",
        "jobicy",
        "workingnomads",
        "weworkremotely",
        "hnjobs",
    }.issubset(keys)


def test_himalayas_source_parses_and_filters_jobs():
    src = HimalayasSource()
    posts = src.parse_payload(
        {
            "jobs": [
                {
                    "title": "Senior Python Backend Engineer",
                    "companyName": "Acme Cloud",
                    "categories": ["Software Engineering"],
                    "locationRestrictions": ["Worldwide"],
                    "description": "<p>Build FastAPI microservices with Python.</p>",
                    "applicationLink": "https://himalayas.app/jobs/acme-python",
                    "guid": "him-1",
                    "pubDate": 1734000000,
                },
                {
                    "title": "Executive Chef",
                    "companyName": "Bistro",
                    "categories": ["Hospitality"],
                    "description": "<p>Kitchen management.</p>",
                    "applicationLink": "https://himalayas.app/jobs/chef",
                    "guid": "him-2",
                },
            ]
        },
        limit=5,
        search_terms=["python", "fastapi"],
    )
    assert len(posts) == 1
    assert posts[0].source_name == "himalayas"
    assert "Senior Python Backend Engineer" in posts[0].raw_text
    assert posts[0].external_id == "him-1"


def test_jobicy_and_working_nomads_and_hn_sources_parse_jobs():
    jobicy = JobicySource().parse_payload(
        {
            "jobs": [
                {
                    "id": 99,
                    "jobTitle": "Full-Stack TypeScript Engineer",
                    "companyName": "Orbital",
                    "jobIndustry": ["Tech"],
                    "jobType": "full-time",
                    "jobGeo": "Remote",
                    "jobDescription": "<p>Next.js and Postgres stack.</p>",
                    "url": "https://jobicy.com/jobs/99",
                    "pubDate": "2026-12-10",
                }
            ]
        },
        limit=5,
        search_terms=["typescript"],
    )
    assert len(jobicy) == 1
    assert jobicy[0].source_name == "jobicy"

    wn = WorkingNomadsSource().parse_payload(
        [
            {
                "title": "React & Next.js Developer",
                "company_name": "NomadCo",
                "category_name": "Development",
                "tags": "react,nextjs",
                "description": "<p>Remote React engineer role.</p>",
                "url": "https://www.workingnomads.com/jobs/1",
                "pub_date": "2026-12-10",
            }
        ],
        limit=5,
        search_terms=["react"],
    )
    assert len(wn) == 1
    assert wn[0].source_name == "workingnomads"

    hn = HackerNewsJobsSource().parse_items(
        [
            {
                "id": 12345,
                "title": "Startup (YC W25) Is Hiring Python Engineers",
                "url": "https://example.com/careers",
                "text": "Remote friendly Python + AI role.",
                "time": 1734000000,
            }
        ],
        limit=5,
        search_terms=["python"],
    )
    assert len(hn) == 1
    assert hn[0].source_name == "hnjobs"
    assert hn[0].external_id == "12345"


def test_webpage_source_auto_detects_rss_json_and_html():
    src = WebpageSource("https://careers.example.com/jobs")

    rss_posts = src.parse_body(
        """<?xml version="1.0"?>
        <rss version="2.0"><channel><item>
          <title>Junior Python Developer</title>
          <link>https://careers.example.com/jobs/python-1</link>
          <description>FastAPI &amp; PostgreSQL</description>
        </item></channel></rss>""",
        limit=5,
        search_terms=["python"],
    )
    assert len(rss_posts) == 1
    assert rss_posts[0].source_url == "https://careers.example.com/jobs/python-1"

    json_posts = src.parse_body(
        '{"jobs": [{"title": "Next.js Engineer", "company": "Beta", "url": "https://careers.example.com/nextjs", "description": "Build web apps"}]}',
        limit=5,
        search_terms=["next.js"],
    )
    assert len(json_posts) == 1
    assert "Next.js Engineer" in json_posts[0].raw_text

    html_posts = src.parse_body(
        '<html><body><ul><li><a href="/roles/ml-intern">Machine Learning Engineering Intern (Remote)</a></li></ul></body></html>',
        limit=5,
        search_terms=["machine learning"],
    )
    assert len(html_posts) == 1
    assert html_posts[0].source_url == "https://careers.example.com/roles/ml-intern"
