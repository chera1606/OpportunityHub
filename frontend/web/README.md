This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Discover & Opportunity Intelligence Architecture

The `/dashboard` (**Discover Opportunities**) workspace operates strictly via Next.js BFF route handlers backed by `backend/ai-agent`:

- **Modes**: `For Me` (`POST /api/opportunities/discover` + persisted `EligibilityAssessmentRecord` snapshots), `Explore All` (`GET /api/opportunities` catalog merged with user assessment snapshots), and `My Sources` (catalog filtered against user-enabled `JobSource` entries).
- **Refresh Coordination**: `POST /api/opportunities/collect` (and `GET /api/opportunities/collect`) coordinates in-flight collection locks in `lib/services/opportunity-service.ts` so concurrent requests with identical source sets share one collection run and report `catalog_meta` freshness + per-source warnings cleanly.
- **On-Demand Eligibility Assessment**: `POST /api/opportunities/assess` evaluates individual catalog items through FastAPI `/api/v1/assess` (`eligibility_engine`) and stores an auditable `EligibilityAssessmentRecord` snapshot without fabricating fit scores or eligibility states.
- **URL / Post Analysis & Pipeline Handoff**: `POST /api/opportunities/analyze` inspects pasted links or postings (`AnalyzePanel` drawer), and `Prepare Application` saves via `POST /api/opportunities/saved` before opening `/pipeline?open=<id>`.

