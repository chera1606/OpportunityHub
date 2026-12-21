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
    EmailAnalysisResult,
    ExtractedDocumentProfile,
    IndexedOpportunitiesResponse,
    OpportunitySchema,
    ProfileLinksAnalysisResult,
    SavedApplicationContextPayload,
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

function cleanEnvValue(raw: string | undefined): string {
    return (raw ?? "").trim().replace(/^["']|["']$/g, "");
}

function getAiBaseUrl(): string {
    const baseUrl =
        cleanEnvValue(process.env.AI_AGENT_URL) ||
        cleanEnvValue(process.env.AI_SERVICE_URL) ||
        "http://127.0.0.1:8000";
    return baseUrl.replace(/\/+$/, "");
}

function getInternalServiceHeaders(): Record<string, string> {
    const token = cleanEnvValue(process.env.AI_INTERNAL_SERVICE_TOKEN);
    const requestId =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    return {
        "X-Request-ID": requestId,
        ...(token ? { "X-Internal-Service-Token": token } : {}),
    };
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

    const timeoutController = new AbortController();
    const timer = setTimeout(() => timeoutController.abort(new DOMException("Timed out", "TimeoutError")), timeoutMs);
    const signal = options.signal
        ? AbortSignal.any([options.signal, timeoutController.signal])
        : timeoutController.signal;

    try {
        response = await fetch(url, {
            ...options,
            headers: {
                "Content-Type": "application/json",
                ...getInternalServiceHeaders(),
                ...options.headers,
            },
            cache: "no-store",
            signal,
        });
    } catch (error) {
        clearTimeout(timer);
        if (error instanceof Error && error.name === "TimeoutError") {
            throw new AiServiceError(504, "AI service request timed out.");
        }
        if (error instanceof Error && error.name === "AbortError") {
            throw new AiServiceError(499, "Request aborted.");
        }
        throw new AiServiceError(
            502,
            "AI service is unreachable. Verify backend/ai-agent is running on port 8000."
        );
    } finally {
        clearTimeout(timer);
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

export async function deleteOwnedOpportunity(
    opportunityId: string,
    userId: string
): Promise<{ deleted: boolean; opportunity_id: string }> {
    const query = `?user_id=${encodeURIComponent(userId)}`;
    return requestAi(
        `/api/v1/opportunities/${encodeURIComponent(opportunityId)}${query}`,
        { method: "DELETE" },
        5000
    );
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
    userId?: string,
    webpageUrls: string[] = []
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
                ...(webpageUrls.length > 0 ? { webpage_urls: webpageUrls } : {}),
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

async function openAiStream(
    path: string,
    payload: unknown,
    clientSignal?: AbortSignal,
    timeoutMs = 120000
): Promise<ReadableStream<Uint8Array>> {
    const url = `${getAiBaseUrl()}${path}`;
    const timeoutController = new AbortController();
    const timer = setTimeout(
        () => timeoutController.abort(new DOMException("Stream timed out", "TimeoutError")),
        timeoutMs
    );
    const combinedSignal = clientSignal
        ? AbortSignal.any([clientSignal, timeoutController.signal])
        : timeoutController.signal;

    const isFormData = typeof FormData !== "undefined" && payload instanceof FormData;
    const headers: Record<string, string> = {
        Accept: "text/event-stream",
        ...getInternalServiceHeaders(),
    };
    if (!isFormData) {
        headers["Content-Type"] = "application/json";
    }

    let response: Response;
    try {
        response = await fetch(url, {
            method: "POST",
            headers,
            body: isFormData ? (payload as FormData) : JSON.stringify(payload),
            cache: "no-store",
            signal: combinedSignal,
        });
    } catch (error) {
        clearTimeout(timer);
        if (
            (error instanceof Error && error.name === "TimeoutError") ||
            timeoutController.signal.aborted
        ) {
            throw new AiServiceError(504, "AI stream request timed out.");
        }
        if (error instanceof Error && error.name === "AbortError") {
            throw new AiServiceError(499, "Stream request aborted.");
        }
        throw new AiServiceError(
            502,
            "AI service is unreachable. Verify backend/ai-agent is running on port 8000."
        );
    }

    if (!response.ok) {
        clearTimeout(timer);
        const parsed = await parseErrorDetail(response);
        const status = response.status >= 400 && response.status < 500 ? response.status : 502;
        throw new AiServiceError(status, parsed.message, parsed.rule);
    }

    if (!response.body) {
        clearTimeout(timer);
        throw new AiServiceError(502, "AI service returned an empty stream.");
    }

    // Wrap upstream stream so timeout timer clears on completion/cancel
    const upstream = response.body;
    const reader = upstream.getReader();
    return new ReadableStream<Uint8Array>({
        async pull(controller) {
            try {
                const { value, done } = await reader.read();
                if (done) {
                    clearTimeout(timer);
                    controller.close();
                    return;
                }
                if (value) {
                    controller.enqueue(value);
                }
            } catch (err) {
                clearTimeout(timer);
                controller.error(err);
            }
        },
        async cancel(reason) {
            clearTimeout(timer);
            try {
                await reader.cancel(reason);
            } catch {
                // Ignore downstream cancel cleanup errors
            }
        },
    });
}

export async function streamChatTurn(
    payload: ChatRequestPayload,
    signal?: AbortSignal
): Promise<ReadableStream<Uint8Array>> {
    return openAiStream("/api/v1/chat/stream", payload, signal, 120000);
}

export async function streamCollectOpportunities(
    payload: {
        candidate: CandidateProfilePayload;
        limit_per_source: number;
        rss_feeds: string[];
        enabled_sources?: string[];
        telegram_channels?: string[];
        webpage_urls?: string[];
        user_id?: string;
    },
    signal?: AbortSignal
): Promise<ReadableStream<Uint8Array>> {
    return openAiStream("/api/v1/collect/stream", payload, signal, 120000);
}

export async function streamDiscoverOpportunities(
    candidate: CandidateProfilePayload,
    topK = 5,
    userId?: string,
    signal?: AbortSignal
): Promise<ReadableStream<Uint8Array>> {
    return openAiStream(
        "/api/v1/discover/stream",
        {
            candidate,
            top_k: topK,
            ...(userId ? { user_id: userId } : {}),
        },
        signal,
        120000
    );
}

export async function streamAnalyzeOpportunity(
    payload: {
        url?: string | null;
        raw_text?: string | null;
        candidate?: CandidateProfilePayload | null;
        save_to_index?: boolean;
        user_id?: string | null;
    },
    signal?: AbortSignal
): Promise<ReadableStream<Uint8Array>> {
    return openAiStream("/api/v1/analyze/stream", payload, signal, 120000);
}

export async function streamPrepareApplicationPack(
    payload: {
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
    },
    signal?: AbortSignal
): Promise<ReadableStream<Uint8Array>> {
    return openAiStream("/api/v1/prepare/stream", payload, signal, 120000);
}

export async function streamExtractDocumentProfile(
    params: {
        buffer: Uint8Array;
        filename: string;
        mimeType: string;
        documentKind: DocumentKind;
    },
    signal?: AbortSignal
): Promise<ReadableStream<Uint8Array>> {
    const form = new FormData();
    const copy = new Uint8Array(params.buffer.byteLength);
    copy.set(params.buffer);
    const blob = new Blob([copy], {
        type: params.mimeType || "application/octet-stream",
    });
    form.append("file", blob, params.filename);
    form.append("document_kind", params.documentKind);
    return openAiStream("/api/v1/documents/extract/stream", form, signal, 120000);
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

export async function analyzeEmailReply(payload: {
    sender: string;
    subject: string;
    raw_body: string;
    received_at?: string | null;
    candidate?: CandidateProfilePayload | null;
    saved_applications: SavedApplicationContextPayload[];
}): Promise<EmailAnalysisResult> {
    return requestAi(
        "/api/v1/emails/analyze",
        {
            method: "POST",
            body: JSON.stringify(payload),
        },
        45000
    );
}

export async function analyzeProfileLinks(payload: {
    github_url?: string | null;
    linkedin_url?: string | null;
    linkedin_text?: string | null;
    candidate?: CandidateProfilePayload | null;
}): Promise<ProfileLinksAnalysisResult> {
    return requestAi(
        "/api/v1/profiles/analyze-links",
        {
            method: "POST",
            body: JSON.stringify(payload),
        },
        45000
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
            headers: getInternalServiceHeaders(),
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