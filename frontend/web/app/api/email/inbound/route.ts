import { NextResponse } from "next/server";
import { errorResponse, readJsonBody } from "@/lib/http";
import {
  ingestForwardedEmailForAddress,
  verifyInboundWebhookSecret,
} from "@/lib/services/email-reply-service";

interface InboundEmailBody {
  toAddress: string;
  sender?: string;
  subject?: string;
  rawBody: string;
  receivedAt?: string | null;
}

export async function POST(request: Request) {
  try {
    verifyInboundWebhookSecret(request.headers.get("x-inbound-webhook-secret"));
    const body = await readJsonBody<InboundEmailBody>(request);
    const reply = await ingestForwardedEmailForAddress(body);
    return NextResponse.json({ reply }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
