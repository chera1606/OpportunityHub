import { afterEach, describe, expect, it, vi } from "vitest";
import { AiServiceError, checkAiHealth, discoverOpportunities } from "@/lib/ai-client";
import type { CandidateProfilePayload } from "@/lib/types/ai";

const sampleCandidate: CandidateProfilePayload = {
  name: "Chera Test",
  graduation_year: 2027,
  skills: ["Python", "TypeScript"],
  education_level: "Undergraduate",
  target_role: "Full Stack Developer",
};

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("ai-client gateway", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns parsed health status on 200 OK", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      makeJsonResponse({ status: "healthy", service: "ai-agent" })
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await checkAiHealth();

    expect(result).toEqual({ status: "healthy", service: "ai-agent" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("preserves FastAPI 400 guardrail rule and message", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      makeJsonResponse(
        {
          detail: {
            rule: "prompt_injection",
            message: "Unsafe instruction pattern detected.",
          },
        },
        400
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(discoverOpportunities(sampleCandidate, 3)).rejects.toMatchObject({
      name: "AiServiceError",
      status: 400,
      rule: "prompt_injection",
      message: "Unsafe instruction pattern detected.",
    });
  });

  it("maps network failure to 502 AiServiceError", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error("connect ECONNREFUSED"));
    vi.stubGlobal("fetch", fetchMock);

    await expect(checkAiHealth()).rejects.toBeInstanceOf(AiServiceError);
    await expect(checkAiHealth()).rejects.toMatchObject({ status: 502 });
  });

  it("maps TimeoutError to 504 AiServiceError", async () => {
    const timeoutErr = new Error("The operation timed out.");
    timeoutErr.name = "TimeoutError";
    const fetchMock = vi.fn().mockRejectedValue(timeoutErr);
    vi.stubGlobal("fetch", fetchMock);

    await expect(discoverOpportunities(sampleCandidate, 2)).rejects.toMatchObject({
      status: 504,
      message: "AI service request timed out.",
    });
  });
});
