import { NextResponse } from "next/server";
import { analyzeProfileLinks } from "@/lib/ai-client";
import { errorResponse, requireAuth } from "@/lib/http";
import { enforceAiRateLimit } from "@/lib/security/rate-limiter";
import {
  getProfileForUser,
  toFastApiCandidatePayload,
} from "@/lib/services/profile-service";

interface AnalyzeLinksBody {
  githubUrl?: string | null;
  linkedinUrl?: string | null;
  linkedinText?: string | null;
}

export async function POST(request: Request) {
  try {
    const session = await requireAuth(request);
    enforceAiRateLimit(session.user.id, "standard", "profile_analyze_links");

    let body: AnalyzeLinksBody = {};
    try {
      const raw = await request.text();
      if (raw.trim()) {
        body = JSON.parse(raw) as AnalyzeLinksBody;
      }
    } catch {
      body = {};
    }

    const profile = await getProfileForUser(session.user.id);
    const githubUrl =
      body.githubUrl !== undefined ? body.githubUrl : profile.githubUrl;
    const linkedinUrl =
      body.linkedinUrl !== undefined ? body.linkedinUrl : profile.linkedinUrl;
    const linkedinText = body.linkedinText ?? null;

    const analysis = await analyzeProfileLinks({
      github_url: githubUrl,
      linkedin_url: linkedinUrl,
      linkedin_text: linkedinText,
      candidate: toFastApiCandidatePayload(profile),
    });

    return NextResponse.json({ analysis });
  } catch (error) {
    return errorResponse(error);
  }
}
