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

export async function POST(request: NextRequest) {
  try {
    const session = await requireAuth(request);
    const body = (await request.json().catch(() => ({}))) as OnboardingPayload;
    const action = body.action ?? "complete";

    try {
      if (action === "reset") {
        await prisma.$executeRaw`UPDATE "User" SET "onboardingCompletedAt" = NULL WHERE "id" = ${session.user.id}`;
        return NextResponse.json({ ok: true, onboardingCompletedAt: null });
      }

      if (action === "mark_tip_seen" && body.tipId?.trim()) {
        const tipId = body.tipId.trim().slice(0, 64);
        const rows = await prisma.$queryRaw<
          Array<{ seenFeatureTips: string | null }>
        >`SELECT "seenFeatureTips" FROM "User" WHERE "id" = ${session.user.id} LIMIT 1`;
        const tips = parseTips(rows[0]?.seenFeatureTips);
        if (!tips.includes(tipId)) {
          tips.push(tipId);
          const serialized = JSON.stringify(tips);
          await prisma.$executeRaw`UPDATE "User" SET "seenFeatureTips" = ${serialized} WHERE "id" = ${session.user.id}`;
        }
        return NextResponse.json({ ok: true, seenFeatureTips: tips });
      }

      const nowIso = new Date().toISOString();
      await prisma.$executeRaw`UPDATE "User" SET "onboardingCompletedAt" = ${nowIso} WHERE "id" = ${session.user.id}`;
      return NextResponse.json({ ok: true, onboardingCompletedAt: nowIso });
    } catch {
      // Migration may not yet be applied if dev server held SQLite lock;
      // client still persists state in localStorage.
      return NextResponse.json({ ok: true, persistedLocallyOnly: true });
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
