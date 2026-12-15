import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/http";
import { prisma } from "@/lib/prisma";

interface OnboardingPayload {
  action?: "complete" | "dismiss" | "reset" | "mark_tip_seen";
  tipId?: string;
}

function parseTips(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

const ONBOARDING_COOKIE = "oh_onboarding_done";

function withOnboardingCookie(res: NextResponse, completed: boolean): NextResponse {
  if (completed) {
    res.cookies.set(ONBOARDING_COOKIE, "1", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  } else {
    res.cookies.delete(ONBOARDING_COOKIE);
  }
  return res;
}

export async function POST(request: NextRequest) {
  try {
    const session = await requireAuth(request);
    const body = (await request.json().catch(() => ({}))) as OnboardingPayload;
    const action = body.action ?? "complete";

    try {
      if (action === "reset") {
        await prisma.user.update({
          where: { id: session.user.id },
          data: { onboardingCompletedAt: null },
        });
        return withOnboardingCookie(
          NextResponse.json({ ok: true, onboardingCompletedAt: null }),
          false
        );
      }

      if (action === "mark_tip_seen" && body.tipId?.trim()) {
        const tipId = body.tipId.trim().slice(0, 64);
        const userRow = await prisma.user.findUnique({
          where: { id: session.user.id },
          select: { seenFeatureTips: true },
        });
        const tips = parseTips(userRow?.seenFeatureTips);
        if (!tips.includes(tipId)) {
          tips.push(tipId);
          await prisma.user.update({
            where: { id: session.user.id },
            data: { seenFeatureTips: JSON.stringify(tips) },
          });
        }
        return NextResponse.json({ ok: true, seenFeatureTips: tips });
      }

      const now = new Date();
      await prisma.user.update({
        where: { id: session.user.id },
        data: { onboardingCompletedAt: now },
      });
      return withOnboardingCookie(
        NextResponse.json({ ok: true, onboardingCompletedAt: now.toISOString() }),
        true
      );
    } catch {
      // Migration or SQLite lock fallback: persist completion in response cookie too.
      return withOnboardingCookie(
        NextResponse.json({ ok: true, persistedLocallyOnly: true }),
        action !== "reset"
      );
    }
  } catch (err) {
    const status =
      err instanceof Error && "status" in err
        ? Number((err as { status?: number }).status) || 500
        : 500;
    return NextResponse.json(
      { error: "Could not update onboarding state." },
      { status }
    );
  }
}
