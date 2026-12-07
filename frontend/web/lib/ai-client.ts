import type {
    ApplicationPrepPack,
    AssessmentResult,
    BuiltinSourceInfo,
    CandidateProfilePayload,
    ChatRequestPayload,
    ChatResponsePayload,
    CollectionReport,
    DiscoveryResult,
    DocumentKind,
    EligibilityReport,
    ExtractedDocumentProfile,
    IndexedOpportunitiesResponse,
    OpportunitySchema,
    UrlAnalysisResponse,
} from "@/lib/types/ai";

export class AiServiceError extends Error {
    public readonly status: number;
    public readonly rule?: string;

    constructor(status: number, message: string, rule?: string) {
        super(message);
        this.name = "AiServiceError";
        this.status = status;
        this.rule = rule;
    }
}

function getAiBaseUrl(): string {
    const baseUrl = process.env.AI_AGENT_URL ?? "http://127.0.0.1:8000";
    return baseUrl.replace(/\/+$/, "");
}

async function parseErrorDetail(response: Response): Promise<{ message: string; rule?: string }> {
    try {
        const body = (await response.json()) as {
            detail?: string | { rule?: string; message?: string };
        };
        if (typeof body.detail === "string") {
            return { message: body.detail };
        }
        if (body.detail && typeof body.detail === "object") {
            return {
                message: body.detail.message ?? "AI service rejected the request.",
                rule: body.detail.rule,
            };
        }
    } catch {
        // Non-JSON upstream error body falls through to generic status message.
    }
    return { message: `AI service responded with status ${response.status}` };
}

async function requestAi<T>(
    path: string,
    options: RequestInit = {},
    timeoutMs = 30000
): Promise<T> {
    const url = `${getAiBaseUrl()}${path}`;
    let response: Response;

    try {
        response = await fetch(url, {
            ...options,
            headers: {
                "Content-Type": "application/json",
                ...options.headers,
            },
            cache: "no-store",
            signal: AbortSignal.timeout(timeoutMs),
        });
    } catch (error) {
        if (error instanceof Error && error.name === "TimeoutError") {
            throw new AiServiceError(504, "AI service request timed out.");
        }
        throw new AiServiceError(
            502,
            "AI service is unreachable. Verify backend/ai-agent is running on port 8000."
        );
    }

    if (!response.ok) {
        const parsed = await parseErrorDetail(response);
        const status = response.status >= 400 && response.status < 500 ? response.status : 502;
        throw new AiServiceError(status, parsed.message, parsed.rule);
    }

    return (await response.json()) as T;
}

export async function checkAiHealth(): Promise<{ status: string; service: string }> {
    return requestAi("/health", { method: "GET" }, 5000);
}

export async function listIndexedOpportunities(
    userId?: string
): Promise<IndexedOpportunitiesResponse> {
    const query = userId ? `?user_id=${encodeURIComponent(userId)}` : "";
    return requestAi(`/api/v1/opportunities${query}`, { method: "GET" }, 10000);
}

export async function listBuiltinSources(): Promise<{ sources: BuiltinSourceInfo[] }> {
    return requestAi("/api/v1/sources", { method: "GET" }, 5000);
}

export async function assessOpportunity(payload: {
    candidate: CandidateProfilePayload;
    opportunity: OpportunitySchema;
}): Promise<AssessmentResult> {
    return requestAi(
        "/api/v1/assess",
        {
            method: "POST",
            body: JSON.stringify(payload),
        },
        45000
    );
}

export async function analyzeOpportunity(payload: {
    url?: string | null;
    raw_text?: string | null;
    candidate?: CandidateProfilePayload | null;
    save_to_index?: boolean;
    user_id?: string | null;
}): Promise<UrlAnalysisResponse> {
    return requestAi(
        "/api/v1/analyze",
        {
            method: "POST",
            body: JSON.stringify(payload),
        },
        60000
    );
}

export async function collectOpportunities(
    candidate: CandidateProfilePayload,
    limitPerSource = 3,
    rssFeeds: string[] = [],
    enabledSources?: string[],
    telegramChannels: string[] = [],
    userId?: string
): Promise<CollectionReport> {
    return requestAi(
        "/api/v1/collect",
        {
            method: "POST",
            body: JSON.stringify({
                candidate,
                limit_per_source: limitPerSource,
                rss_feeds: rssFeeds,
                ...(enabledSources !== undefined ? { enabled_sources: enabledSources } : {}),
                ...(telegramChannels.length > 0 ? { telegram_channels: telegramChannels } : {}),
                ...(userId ? { user_id: userId } : {}),
            }),
        },
        90000
    );
}

export async function discoverOpportunities(
    candidate: CandidateProfilePayload,
    topK = 5,
    userId?: string
): Promise<DiscoveryResult> {
    return requestAi(
        "/api/v1/discover",
        {
            method: "POST",
            body: JSON.stringify({
                candidate,
                top_k: topK,
                ...(userId ? { user_id: userId } : {}),
            }),
        },
        90000
    );
}

export async function sendChatTurn(payload: ChatRequestPayload): Promise<ChatResponsePayload> {
    return requestAi(
        "/api/v1/chat",
        {
            method: "POST",
            body: JSON.stringify(payload),
        },
        45000
    );
}

export async function clearChatSession(sessionId: string): Promise<{ session_id: string; cleared: boolean }> {
    return requestAi(
        `/api/v1/chat/${encodeURIComponent(sessionId)}`,
        { method: "DELETE" },
        10000
    );
}

export async function prepareApplicationPack(payload: {
    title: string;
    organization: string;
    opportunity_type: string;
    deadline: string | null;
    application_url: string | null;
    source_url: string | null;
    description_summary: string | null;
    form_text: string | null;
    candidate: CandidateProfilePayload;
    eligibility_report?: EligibilityReport | null;
}): Promise<ApplicationPrepPack> {
    return requestAi(
        "/api/v1/prepare",
        {
            method: "POST",
            body: JSON.stringify(payload),
        },
        60000
    );
}

export async function extractDocumentProfile(params: {
    buffer: Uint8Array;
    filename: string;
    mimeType: string;
    documentKind: DocumentKind;
}): Promise<ExtractedDocumentProfile> {
    const form = new FormData();
    const copy = new Uint8Array(params.buffer.byteLength);
    copy.set(params.buffer);
    const blob = new Blob([copy], {
        type: params.mimeType || "application/octet-stream",
    });
    form.append("file", blob, params.filename);
    form.append("document_kind", params.documentKind);

    const url = `${getAiBaseUrl()}/api/v1/documents/extract`;
    let response: Response;
    try {
        response = await fetch(url, {
            method: "POST",
            body: form,
            cache: "no-store",
            signal: AbortSignal.timeout(90000),
        });
    } catch (error) {
        if (error instanceof Error && error.name === "TimeoutError") {
            throw new AiServiceError(504, "Document extraction request timed out.");
        }
        throw new AiServiceError(
            502,
            "AI service is unreachable. Verify backend/ai-agent is running on port 8000."
        );
    }

    if (!response.ok) {
        const parsed = await parseErrorDetail(response);
        const status =
            response.status >= 400 && response.status < 500
                ? response.status
                : 502;
        throw new AiServiceError(status, parsed.message, parsed.rule);
    }

    return (await response.json()) as ExtractedDocumentProfile;
}