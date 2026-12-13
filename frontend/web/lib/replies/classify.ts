import type {
  ProposedAction,
  ProposedOutcomeStage,
  ReplyCategory,
  SavedApplicationOption,
  ScamRiskLevel,
} from "@/lib/replies/types";
import {
  CATEGORY_TO_OUTCOME,
  CATEGORY_LABEL,
} from "@/lib/replies/types";

const HIGH_RISK =
  /\b(application|processing|registration|training|visa|equipment|laptop)\s+fee\b|\bpay\s+(?:a\s+)?fee\b|\bwire\s+transfer\b|\bwestern\s+union\b|\bgift\s+card\b|\bbitcoin\b|\bcrypto(?:currency)?\b|\busdt\b/i;

const MEDIUM_RISK =
  /\b(telegram|whatsapp)\s+(only|interview|hr)\b|\bcontact\s+us\s+on\s+(telegram|whatsapp)\b|\b(urgent|within\s+24\s+hours|immediately\s+or\s+lose)\b/i;

export interface ClassifyInput {
  senderName: string;
  senderEmail: string;
  subject: string;
  body: string;
  applications: SavedApplicationOption[];
}

export interface ClassifyResult {
  category: ReplyCategory;
  summary: string;
  scamRisk: ScamRiskLevel;
  scamWarnings: string[];
  matchedApplicationId: string | null;
  matchConfidence: number;
  matchNeedsConfirm: boolean;
  proposedOutcomeStage: ProposedOutcomeStage | null;
  proposedActions: ProposedAction[];
  gentleMessage: string | null;
}

function detectScam(
  sender: string,
  subject: string,
  body: string
): { risk: ScamRiskLevel; warnings: string[] } {
  const combined = `${sender}\n${subject}\n${body}`;
  const warnings: string[] = [];
  if (HIGH_RISK.test(combined)) {
    warnings.push(
      "This message asks for a fee, payment, gift card, or crypto. Legitimate employers do not charge candidates to apply or interview."
    );
  }
  if (MEDIUM_RISK.test(combined)) {
    warnings.push(
      "This uses high-pressure language or moves hiring off a company email onto Telegram/WhatsApp."
    );
  }
  if (warnings.some((w) => w.includes("fee"))) return { risk: "high", warnings };
  if (warnings.length > 0) return { risk: "medium", warnings };
  return { risk: "low", warnings };
}

function detectCategory(subject: string, body: string): ReplyCategory {
  const text = `${subject}\n${body}`.toLowerCase();
  if (
    /\b(unfortunately|not moving forward|other candidates|we regret|will not be proceeding)\b/.test(
      text
    )
  ) {
    return "rejection";
  }
  if (/\b(offer of employment|pleased to offer|job offer|compensation package)\b/.test(text)) {
    return "offer";
  }
  if (
    /\b(interview|meet with|schedule a call|zoom|teams meeting|office visit)\b/.test(text)
  ) {
    return "interview_invite";
  }
  if (
    /\b(hackerrank|codility|online test|assessment|take-home|aptitude test)\b/.test(text)
  ) {
    return "assessment";
  }
  if (
    /\b(please attach|send (?:us )?(?:your )?(?:cv|resume|transcript|passport|id)|documents? (?:we )?need)\b/.test(
      text
    )
  ) {
    return "document_request";
  }
  if (
    /\b(received your application|thank you for applying|we have received|application is under review)\b/.test(
      text
    )
  ) {
    return "confirmation";
  }
  return "other";
}

function normalize(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function scoreMatch(
  app: SavedApplicationOption,
  senderName: string,
  senderEmail: string,
  subject: string,
  body: string
): number {
  const hay = normalize(`${senderName} ${senderEmail} ${subject} ${body}`);
  const org = normalize(app.organization);
  const title = normalize(app.title);
  let score = 0;
  if (org && hay.includes(org)) score += 0.55;
  else {
    const orgTokens = org.split(" ").filter((t) => t.length > 3);
    const hits = orgTokens.filter((t) => hay.includes(t)).length;
    if (orgTokens.length > 0) score += (hits / orgTokens.length) * 0.4;
  }
  if (title && hay.includes(title)) score += 0.35;
  else {
    const titleTokens = title.split(" ").filter((t) => t.length > 3);
    const hits = titleTokens.filter((t) => hay.includes(t)).length;
    if (titleTokens.length > 0) score += (hits / titleTokens.length) * 0.25;
  }
  return Math.min(1, score);
}

function extractEventAt(text: string): string | null {
  const iso = text.match(/\b(20\d{2}-\d{2}-\d{2})(?:[ T](\d{1,2}:\d{2}))?/);
  if (iso?.[1]) {
    return iso[2] ? `${iso[1]}T${iso[2]}:00` : `${iso[1]}T09:00:00`;
  }
  return null;
}

function buildActions(
  category: ReplyCategory,
  subject: string,
  body: string,
  scamRisk: ScamRiskLevel,
  scamWarnings: string[]
): { actions: ProposedAction[]; gentleMessage: string | null } {
  const actions: ProposedAction[] = [];
  let gentleMessage: string | null = null;
  const eventAt = extractEventAt(`${subject}\n${body}`);

  if (scamRisk !== "low") {
    actions.push({
      kind: "scam_warning",
      title: "Keep this flagged — do not pay or share secrets",
      detail: scamWarnings[0] ?? "This reply looks risky. Review before doing anything.",
    });
  }

  if (category === "interview_invite") {
    actions.push({
      kind: "draft_reply",
      title: "Draft a polite confirmation",
      detail: "A short yes, with a question if the time does not work.",
      draftSubject: subject.toLowerCase().startsWith("re:") ? subject : `Re: ${subject}`,
      draftBody:
        "Thank you for the invitation — I am glad to confirm. Please let me know if you need any materials ahead of the conversation.\n\nBest regards",
    });
    actions.push({
      kind: "set_reminder",
      title: "Add an interview reminder",
      detail: eventAt
        ? "A calendar-style reminder from the date in this email. Nothing is added until you approve."
        : "No exact time was found. You can still set a reminder to follow up.",
      eventTitle: "Interview",
      eventAt,
    });
    actions.push({
      kind: "update_status",
      title: "Move this application to Interviewing",
      detail: "Only updates the hub after you approve.",
      outcomeStage: "Interviewing",
    });
  }

  if (category === "assessment") {
    actions.push({
      kind: "draft_reply",
      title: "Draft a confirmation you will take the test",
      detail: "Acknowledges the assessment and asks about the deadline if it is missing.",
      draftSubject: subject.toLowerCase().startsWith("re:") ? subject : `Re: ${subject}`,
      draftBody:
        "Thank you for sending the assessment. I will complete it by the stated deadline. Please let me know if there is a preferred browser or extra time I should request.\n\nBest regards",
    });
    actions.push({
      kind: "set_reminder",
      title: "Remind me before the test deadline",
      detail: "A local reminder in the hub. You still take the test yourself.",
      eventTitle: "Complete assessment",
      eventAt,
    });
    actions.push({
      kind: "update_status",
      title: "Move this application to Screening",
      detail: "Marks that you are in an assessment round.",
      outcomeStage: "Screening",
    });
  }

  if (category === "document_request") {
    actions.push({
      kind: "draft_reply",
      title: "Draft a reply with the documents they asked for",
      detail: "You attach files yourself. The hub only drafts the words.",
      draftSubject: subject.toLowerCase().startsWith("re:") ? subject : `Re: ${subject}`,
      draftBody:
        "Thank you for reviewing my application. Please find the requested documents attached. I am happy to send anything else you need.\n\nBest regards",
    });
    actions.push({
      kind: "update_status",
      title: "Keep this in Screening",
      detail: "Shows that the employer asked for more materials.",
      outcomeStage: "Screening",
    });
  }

  if (category === "confirmation") {
    actions.push({
      kind: "update_status",
      title: "Mark as Applied (acknowledged)",
      detail: "Records that they received your application. No reply is required.",
      outcomeStage: "Applied",
    });
  }

  if (category === "offer") {
    actions.push({
      kind: "draft_reply",
      title: "Draft a grateful, non-committal reply",
      detail: "Thanks them and asks for written details. You decide later.",
      draftSubject: subject.toLowerCase().startsWith("re:") ? subject : `Re: ${subject}`,
      draftBody:
        "Thank you — I am grateful for the offer. Could you please share the written terms and the deadline to respond? I will review carefully and get back to you.\n\nBest regards",
    });
    actions.push({
      kind: "update_status",
      title: "Move this application to Offer",
      detail: "Keeps the offer on your pipeline until you accept or decline.",
      outcomeStage: "Offer",
    });
  }

  if (category === "rejection") {
    gentleMessage =
      "This one did not work out. That is a data point, not a verdict on you. When you are ready, a short thank-you can keep the door open.";
    actions.push({
      kind: "gentle_message",
      title: "A note for you — not a reply they will see",
      detail: gentleMessage,
    });
    actions.push({
      kind: "update_status",
      title: "Move this application to Rejected",
      detail: "Closes this thread in your hub. You can still keep the email.",
      outcomeStage: "Rejected",
    });
    actions.push({
      kind: "draft_reply",
      title: "Optional thank-you draft",
      detail: "You do not have to send this.",
      draftSubject: subject.toLowerCase().startsWith("re:") ? subject : `Re: ${subject}`,
      draftBody:
        "Thank you for the update and for considering my application. I wish the team well, and I would be glad to be considered for future roles.\n\nBest regards",
    });
  }

  if (category === "other" && scamRisk === "low") {
    actions.push({
      kind: "draft_reply",
      title: "Draft a short clarifying reply",
      detail: "Use this if you are unsure what they need.",
      draftSubject: subject.toLowerCase().startsWith("re:") ? subject : `Re: ${subject}`,
      draftBody:
        "Thank you for your message. Could you please confirm the next step and any deadline I should keep?\n\nBest regards",
    });
  }

  return { actions, gentleMessage };
}

export function classifyEmployerEmail(input: ClassifyInput): ClassifyResult {
  const sender = `${input.senderName} ${input.senderEmail}`.trim();
  const scam = detectScam(sender, input.subject, input.body);
  const category =
    scam.risk === "high" ? detectCategory(input.subject, input.body) : detectCategory(input.subject, input.body);

  const scored = input.applications
    .map((app) => ({
      app,
      score: scoreMatch(app, input.senderName, input.senderEmail, input.subject, input.body),
    }))
    .sort((a, b) => b.score - a.score);
  const best = scored[0];
  const matchedApplicationId =
    best && best.score >= 0.35 ? best.app.id : null;
  const matchConfidence = best?.score ?? 0;
  const matchNeedsConfirm = Boolean(matchedApplicationId && matchConfidence < 0.7);

  const { actions, gentleMessage } = buildActions(
    category,
    input.subject,
    input.body,
    scam.risk,
    scam.warnings
  );

  const orgHint = best && best.score >= 0.2 ? best.app.organization : "the employer";
  const summary = `${CATEGORY_LABEL[category]} from ${orgHint}. ${
    scam.risk === "high"
      ? "Treat this as a warning, not a next step."
      : "Review the proposed actions — nothing happens until you approve."
  }`;

  return {
    category,
    summary,
    scamRisk: scam.risk,
    scamWarnings: scam.warnings,
    matchedApplicationId,
    matchConfidence,
    matchNeedsConfirm: !matchedApplicationId || matchNeedsConfirm,
    proposedOutcomeStage: CATEGORY_TO_OUTCOME[category],
    proposedActions: actions,
    gentleMessage,
  };
}

export function buildFollowUpDraft(app: SavedApplicationOption): ProposedAction {
  return {
    kind: "follow_up_draft",
    title: "Draft a polite follow-up",
    detail: `No reply has shown up for ${app.title} in a while. You send this yourself.`,
    draftSubject: `Following up on my application — ${app.title}`,
    draftBody: `Hello,\n\nI applied for the ${app.title} role at ${app.organization} and wanted to check whether there is any update, or if you need anything else from me.\n\nThank you for your time.\n\nBest regards`,
  };
}
