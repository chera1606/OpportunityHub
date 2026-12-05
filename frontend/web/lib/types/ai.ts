export type OpportunityType = "internship" | "scholarship" | "fellowship" | "job";

export interface CandidateProfilePayload {
    name: string;
    email?: string | null;
    location?: string | null;
    graduation_year: number;
    skills: string[];
    education_level: string;
    target_role: string | null;
    github_url?: string | null;
    linkedin_url?: string | null;
    cv_filename?: string | null;
    cv_summary?: string | null;
}

export interface OpportunitySchema {
    title: string;
    organization: string;
    opportunity_type: OpportunityType;
    deadline: string | null;
    is_remote: boolean;
    location: string;
    mandatory_skills: string[];
    target_graduation_years: number[];
    source_url: string | null;
    source_name: string | null;
    description_summary: string | null;
}

export interface ReActStep {
    step_number: number;
    action: string;
    tool_input: Record<string, unknown>;
    observation: Record<string, unknown>;
}

export interface AgentExecutionTrace {
    user_query: string;
    steps: ReActStep[];
    final_answer: string;
}

export interface OpportunityRecommendation {
    title: string;
    organization: string;
    opportunity_type: string;
    is_remote: boolean;
    location: string;
    mandatory_skills: string[];
    target_graduation_years: number[];
    source_url: string | null;
    source_name: string | null;
    description_summary: string | null;
    relevance_score: number;
    deadline: string | null;
    deadline_status: "ACTIVE" | "EXPIRED" | "UNKNOWN" | string;
    days_remaining: number;
    is_eligible: boolean;
    matched_skills: string[];
    missing_skills: string[];
    reasoning: string;
}

export interface AssessmentResult {
    candidate_name: string;
    opportunity_title: string;
    is_eligible: boolean;
    deadline_status: "ACTIVE" | "EXPIRED" | "UNKNOWN" | string;
    days_remaining: number;
    matched_skills: string[];
    missing_skills: string[];
    verdict_summary: string;
    trace: AgentExecutionTrace;
}

export interface UrlAnalysisResponse {
    is_opportunity: boolean;
    reason: string;
    source_name: string;
    source_url: string | null;
    opportunity: OpportunitySchema | null;
    assessment: AssessmentResult | null;
    indexed: boolean;
}

export interface BuiltinSourceInfo {
    key: string;
    name: string;
    kind: string;
    url: string;
    description: string;
}

export interface DiscoveryResult {
    candidate_name: string;
    recommendations: OpportunityRecommendation[];
    summary: string;
    trace: AgentExecutionTrace;
}

export interface CollectionReport {
    candidate_name: string;
    search_keywords_used: string[];
    fetched_count: number;
    extracted_count: number;
    indexed_count: number;
    skipped_existing: number;
    blocked_count: number;
    failed_count: number;
    source_errors: string[];
    collected_opportunities: OpportunitySchema[];
}

export interface ChatRequestPayload {
    session_id: string;
    message: string;
    candidate?: CandidateProfilePayload | null;
}

export interface ChatResponsePayload {
    session_id: string;
    reply: string;
    turn_number: number;
    history_length: number;
    trace: AgentExecutionTrace;
}

export interface IndexedOpportunitiesResponse {
    total: number;
    opportunities: OpportunitySchema[];
}

export interface FormFieldDraft {
    question: string;
    field_status?: "ready" | "needs_input" | "human_action";
    human_instruction?: string;
    suggested_answer: string;
    needs_student_input: boolean;
    evidence_used: string;
}

export interface MissingInputPrompt {
    key: "github_url" | "linkedin_url" | "cv_summary" | "other";
    label: string;
    why_needed: string;
}

export interface ApplicationPrepPack {
    detected_channel: "web_form" | "email" | "portal" | "telegram" | "unknown";
    applying_format?: string;
    submission_target: string | null;
    discovered_apply_url?: string | null;
    inspection_note: string;
    action_steps: string[];
    draft_kind: "email" | "cover_letter" | "form_answers" | "essay_outline";
    email_subject: string | null;
    draft_text: string;
    form_qa: FormFieldDraft[];
    used_profile_assets?: string[];
    missing_student_inputs?: MissingInputPrompt[];
    missing_info_warnings: string[];
    requires_human_approval?: boolean;
}