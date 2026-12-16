import type { EmployerReply, SavedApplicationOption } from "@/lib/replies/types";

export function defaultForwardAddress(userHint?: string): string {
  const slug = (userHint || "you")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/^\.+|\.+$/g, "")
    .slice(0, 24);
  return `replies.${slug || "you"}@inbound.opportunityhub.app`;
}

export const DEMO_APPLICATIONS: SavedApplicationOption[] = [
  {
    id: "demo-app-safaricom",
    title: "Backend intern",
    organization: "Safaricom",
    outcomeStage: "Applied",
    appliedAt: "2026-11-18T09:00:00.000Z",
    demo: true,
  },
  {
    id: "demo-app-chapa",
    title: "Product design intern",
    organization: "Chapa",
    outcomeStage: "Screening",
    appliedAt: "2026-11-22T09:00:00.000Z",
    demo: true,
  },
  {
    id: "demo-app-eca",
    title: "Data fellowship",
    organization: "UNECA",
    outcomeStage: "Interviewing",
    appliedAt: "2026-11-08T09:00:00.000Z",
    demo: true,
  },
  {
    id: "demo-app-andela",
    title: "Graduate engineer",
    organization: "Andela",
    outcomeStage: "Applied",
    appliedAt: "2026-11-02T09:00:00.000Z",
    demo: true,
  },
  {
    id: "demo-app-awash",
    title: "Graduate trainee",
    organization: "Awash Bank",
    outcomeStage: "Applied",
    appliedAt: "2026-10-20T09:00:00.000Z",
    demo: true,
  },
  {
    id: "demo-app-unknown",
    title: "Remote coordinator",
    organization: "Global Talent Desk",
    outcomeStage: "Applied",
    appliedAt: "2026-12-04T09:00:00.000Z",
    demo: true,
  },
];

export function buildDemoReplies(): EmployerReply[] {
  return [
    {
      id: "demo-reply-interview",
      source: "forward",
      senderName: "Liya Mekonnen",
      senderEmail: "careers@uneca.org",
      subject: "Interview invitation — Data fellowship",
      body: "Dear candidate,\n\nThank you for applying to the UNECA Data fellowship. We would like to invite you to a 45-minute interview on 2026-12-16 at 10:00 EAT via Zoom.\n\nPlease confirm whether this time works, or propose two alternatives.\n\nKind regards,\nTalent team",
      receivedAt: "2026-12-10T14:22:00.000Z",
      matchedApplicationId: "demo-app-eca",
      matchConfidence: 0.92,
      matchNeedsConfirm: false,
      category: "interview_invite",
      summary:
        "UNECA invited you to interview on 16 Dec. Confirm the time — nothing is sent until you approve.",
      scamRisk: "low",
      scamWarnings: [],
      proposedOutcomeStage: "Interviewing",
      gentleMessage: null,
      reviewStatus: "unread",
      approvedActionKinds: [],
      notificationSeen: false,
      proposedActions: [
        {
          kind: "draft_reply",
          title: "Draft a polite confirmation",
          detail: "A short yes, with space to propose another time.",
          draftSubject: "Re: Interview invitation — Data fellowship",
          draftBody:
            "Dear Liya,\n\nThank you for the invitation. I can confirm 16 December at 10:00 EAT and look forward to speaking with the team.\n\nPlease share the Zoom link when convenient.\n\nBest regards",
        },
        {
          kind: "set_reminder",
          title: "Add an interview reminder",
          detail: "A hub reminder for 16 Dec, 10:00. Not added to any calendar until you approve.",
          eventTitle: "UNECA Data fellowship interview",
          eventAt: "2026-12-16T10:00:00",
        },
        {
          kind: "update_status",
          title: "Move this application to Interviewing",
          detail: "Only updates the hub after you approve.",
          outcomeStage: "Interviewing",
        },
      ],
    },
    {
      id: "demo-reply-test",
      source: "paste",
      senderName: "Chapa Talent",
      senderEmail: "people@chapa.co",
      subject: "Please complete the design take-home",
      body: "Hi,\n\nThanks for applying to the Product design intern role. Please complete the take-home brief by 2026-12-14. Upload a PDF or Figma link.\n\nGood luck,\nChapa Talent",
      receivedAt: "2026-12-09T08:10:00.000Z",
      matchedApplicationId: "demo-app-chapa",
      matchConfidence: 0.88,
      matchNeedsConfirm: false,
      category: "assessment",
      summary: "Chapa sent a take-home due 14 Dec. Approve a reminder and draft if you want them.",
      scamRisk: "low",
      scamWarnings: [],
      proposedOutcomeStage: "Screening",
      gentleMessage: null,
      reviewStatus: "needs_review",
      approvedActionKinds: [],
      notificationSeen: false,
      proposedActions: [
        {
          kind: "draft_reply",
          title: "Draft a confirmation you will take the brief",
          detail: "Acknowledges the deadline. You still submit the work yourself.",
          draftSubject: "Re: Please complete the design take-home",
          draftBody:
            "Hello,\n\nThank you for the brief. I will submit by 14 December. Please let me know if a Figma link is preferred over PDF.\n\nBest regards",
        },
        {
          kind: "set_reminder",
          title: "Remind me before the deadline",
          detail: "A local reminder in the hub for 13 Dec.",
          eventTitle: "Chapa take-home due",
          eventAt: "2026-12-13T18:00:00",
        },
        {
          kind: "update_status",
          title: "Move this application to Screening",
          detail: "Marks that you are in an assessment round.",
          outcomeStage: "Screening",
        },
      ],
    },
    {
      id: "demo-reply-confirm",
      source: "forward",
      senderName: "Safaricom Careers",
      senderEmail: "no-reply@safaricom.co.ke",
      subject: "We received your application",
      body: "Thank you for applying for the Backend intern role at Safaricom. We have received your application and it is under review. You do not need to reply to this message.",
      receivedAt: "2026-11-19T11:04:00.000Z",
      matchedApplicationId: "demo-app-safaricom",
      matchConfidence: 0.9,
      matchNeedsConfirm: false,
      category: "confirmation",
      summary: "Safaricom acknowledged your application. No reply is needed.",
      scamRisk: "low",
      scamWarnings: [],
      proposedOutcomeStage: "Applied",
      gentleMessage: null,
      reviewStatus: "approved",
      approvedActionKinds: ["update_status"],
      notificationSeen: true,
      proposedActions: [
        {
          kind: "update_status",
          title: "Mark as Applied (acknowledged)",
          detail: "Records that they received your application.",
          outcomeStage: "Applied",
        },
      ],
    },
    {
      id: "demo-reply-reject",
      source: "forward",
      senderName: "University recruiting",
      senderEmail: "campus@andela.com",
      subject: "Update on your Graduate engineer application",
      body: "Thank you for your interest in Andela. After careful review we will not be proceeding with your application for the Graduate engineer programme. We wish you every success.",
      receivedAt: "2026-12-08T16:40:00.000Z",
      matchedApplicationId: "demo-app-andela",
      matchConfidence: 0.86,
      matchNeedsConfirm: false,
      category: "rejection",
      summary: "Andela closed this loop. A gentle note is for you — not a message they will see.",
      scamRisk: "low",
      scamWarnings: [],
      proposedOutcomeStage: "Rejected",
      gentleMessage:
        "This one did not work out. That is a data point, not a verdict on you. When you are ready, a short thank-you can keep the door open.",
      reviewStatus: "unread",
      approvedActionKinds: [],
      notificationSeen: false,
      proposedActions: [
        {
          kind: "gentle_message",
          title: "A note for you — not a reply they will see",
          detail:
            "This one did not work out. That is a data point, not a verdict on you. When you are ready, a short thank-you can keep the door open.",
        },
        {
          kind: "update_status",
          title: "Move this application to Rejected",
          detail: "Closes this thread in your hub.",
          outcomeStage: "Rejected",
        },
        {
          kind: "draft_reply",
          title: "Optional thank-you draft",
          detail: "You do not have to send this.",
          draftSubject: "Re: Update on your Graduate engineer application",
          draftBody:
            "Thank you for the update and for considering my application. I wish the team well, and I would be glad to be considered for future roles.\n\nBest regards",
        },
      ],
    },
    {
      id: "demo-reply-scam",
      source: "paste",
      senderName: "HR Desk",
      senderEmail: "offer@globaltalent-desk.biz",
      subject: "URGENT: pay the processing fee to unlock your offer",
      body: "Congratulations. To receive your remote coordinator contract you must pay a $180 processing fee by Western Union within 24 hours or lose the seat. Send the receipt on WhatsApp only.",
      receivedAt: "2026-12-11T07:15:00.000Z",
      matchedApplicationId: "demo-app-unknown",
      matchConfidence: 0.48,
      matchNeedsConfirm: true,
      category: "offer",
      summary:
        "This looks like a fee scam, not an offer. Do not pay. Confirm the match only if you actually applied here.",
      scamRisk: "high",
      scamWarnings: [
        "This message asks for a fee, payment, gift card, or crypto. Legitimate employers do not charge candidates to apply or interview.",
        "This uses high-pressure language or moves hiring off a company email onto Telegram/WhatsApp.",
      ],
      proposedOutcomeStage: "Offer",
      gentleMessage: null,
      reviewStatus: "unread",
      approvedActionKinds: [],
      notificationSeen: false,
      proposedActions: [
        {
          kind: "scam_warning",
          title: "Keep this flagged — do not pay or share secrets",
          detail:
            "This message asks for a fee, payment, gift card, or crypto. Legitimate employers do not charge candidates to apply or interview.",
        },
      ],
    },
    {
      id: "demo-reply-docs",
      source: "forward",
      senderName: "Safaricom Careers",
      senderEmail: "campus@safaricom.co.ke",
      subject: "Please send your transcript",
      body: "Hello,\n\nCould you please attach your latest academic transcript and a one-page CV for the Backend intern role? We need these by next week.\n\nThank you.",
      receivedAt: "2026-12-07T09:30:00.000Z",
      matchedApplicationId: "demo-app-safaricom",
      matchConfidence: 0.84,
      matchNeedsConfirm: false,
      category: "document_request",
      summary: "Safaricom asked for a transcript and CV. Draft a reply — you attach the files.",
      scamRisk: "low",
      scamWarnings: [],
      proposedOutcomeStage: "Screening",
      gentleMessage: null,
      reviewStatus: "needs_review",
      approvedActionKinds: [],
      notificationSeen: false,
      proposedActions: [
        {
          kind: "draft_reply",
          title: "Draft a reply with the documents they asked for",
          detail: "You attach files yourself. The hub only drafts the words.",
          draftSubject: "Re: Please send your transcript",
          draftBody:
            "Hello,\n\nThank you for reviewing my application. Please find my transcript and one-page CV attached. I am happy to send anything else you need.\n\nBest regards",
        },
        {
          kind: "update_status",
          title: "Keep this in Screening",
          detail: "Shows that the employer asked for more materials.",
          outcomeStage: "Screening",
        },
      ],
    },
  ];
}
