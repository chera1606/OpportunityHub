export type OpportunityType = "internship" | "scholarship" | "fellowship" | "job";

export type VerificationStatus =
    | "verified"
    | "user_confirmed"
    | "document_extracted"
    | "user_provided"
    | "unverified"
    | "rejected";

export type WorkAuthType =
    | "citizen_or_pr"
    | "work_permit"
    | "student_visa_work"
    | "remote_contractor"
    | "needs_sponsorship"
    | "unknown";

export interface WorkAuthorizationRecord {
    region: string;
    authorization_type: WorkAuthType;
    requires_sponsorship: boolean;
    verification_status: VerificationStatus;
    updated_at?: string | null;
}

export interface ProfileFieldMetadata {
    verification_status: VerificationStatus;
    updated_at?: string | null;
    confirmed_at?: string | null;
    verified_at?: string | null;
    verification_method?: string | null;
    verifier?: string | null;
    source_document_id?: string | null;
    freshness_days?: number;
}

export type DocumentKind = "cv" | "transcript" | "certificate" | "other";

export type ExperienceType =
    | "full_time"
    | "part_time"
    | "internship"
    | "freelance"
    | "volunteer"
    | "research";

export interface EducationRecord {
    institution: string;
    degree?: string | null;
    field_of_study?: string | null;
    graduation_year?: number | null;
    start_date?: string | null;
    end_date?: string | null;
    gpa?: string | null;
    evidence_snippet: string;
    page_number?: number | null;
    confidence: "high" | "medium" | "low";
}

export interface ExperienceRecord {
    role: string;
    organization: string;
    experience_type: ExperienceType;
    start_date?: string | null;
    end_date?: string | null;
    is_current: boolean;
    duration_months?: number | null;
    summary?: string | null;
    evidence_snippet: string;
    page_number?: number | null;
    confidence: "high" | "medium" | "low";
}

export interface ProjectRecord {
    name: string;
    url?: string | null;
    summary?: string | null;
    technologies: string[];
    start_date?: string | null;
    end_date?: string | null;
    evidence_snippet: string;
    page_number?: number | null;
    confidence: "high" | "medium" | "low";
}

export interface LanguageRecord {
    language: string;
    proficiency?: string | null;
    evidence_snippet: string;
    page_number?: number | null;
    confidence: "high" | "medium" | "low";
}

export interface ExtractedEvidenceItem {
    value: string;
    evidence_snippet: string;
    page_number?: number | null;
    confidence: "high" | "medium" | "low";
}

export interface ExtractedDocumentProfile {
    schema_version: string;
    extraction_model: string;
    document_kind: DocumentKind;
    page_count: number;
    extracted_text_chars: number;
    ocr_used: boolean;
    warnings: string[];
    graduation_year?: ExtractedEvidenceItem | null;
    education_level?: ExtractedEvidenceItem | null;
    target_role?: ExtractedEvidenceItem | null;
    location?: ExtractedEvidenceItem | null;
    education_records: EducationRecord[];
    experience_records: ExperienceRecord[];
    project_records: ProjectRecord[];
    skills: ExtractedEvidenceItem[];
    languages: LanguageRecord[];
    certifications: ExtractedEvidenceItem[];
    achievements: ExtractedEvidenceItem[];
    computed_total_experience_months: number;
    computed_experience_years: number;
}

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
    experience_years?: number | null;
    work_authorizations?: WorkAuthorizationRecord[];
    languages?: string[];
    certifications?: string[];
    education_records?: EducationRecord[];
    experience_records?: ExperienceRecord[];
    project_records?: ProjectRecord[];
    achievements?: string[];
    field_metadata?: Record<string, ProfileFieldMetadata>;
    profile_updated_at?: string | null;
}

export interface ExtractedRequirement {
    id: string;
    text: string;
    category: string;
    tier: "tier1_hard" | "tier2_required" | "tier3_preferred";
    importance: "mandatory" | "preferred" | "uncertain";
    extracted_value?: string | null;
    supporting_quote: string;
    confidence: "high" | "medium" | "low";
    source_location?: string | null;
}

export interface OpportunitySchema {
    opportunity_id?: string | null;
    external_id?: string | null;
    fingerprint_key?: string | null;
    title: string;
    organization: string;
    opportunity_type: OpportunityType;
    deadline: string | null;
    is_remote: boolean;
    location: string;
    mandatory_skills: string[];
    preferred_skills?: string[];
    target_graduation_years: number[];
    source_url: string | null;
    source_name: string | null;
    description_summary: string | null;
    published_at?: string | null;
    extracted_at?: string | null;
    schema_version?: number;
    requirements?: ExtractedRequirement[];
    eligible_countries?: string[];
    excluded_countries?: string[];
    work_authorization_required?: string | null;
    sponsorship_offered?: boolean | null;
    residency_required?: string | null;
    min_graduation_year?: number | null;
    max_graduation_year?: number | null;
    required_education_levels?: string[];
    employment_type?: string | null;
    min_years_experience?: number | null;
    required_languages?: string[];
    required_certifications?: string[];
    extraction_warnings?: string[];
    extraction_failed?: boolean;
}

export type EligibilityOutcome =
    | "ELIGIBLE"
    | "POTENTIALLY_ELIGIBLE"
    | "NOT_ELIGIBLE"
    | "NEEDS_REVIEW";

export type CriterionStatus =
    | "MATCHED"
    | "MISSING"
    | "UNVERIFIED"
    | "NEEDS_CONFIRMATION"
    | "CONFLICT"
    | "NOT_APPLICABLE";

export type AssessmentCompleteness =
    | "complete_structured"
    | "partial_extraction"
    | "legacy_minimal";

export type ProfileFieldState =
    | "verified"
    | "user_confirmed"
    | "document_extracted"
    | "user_provided"
    | "missing"
    | "outdated";

export interface CriterionCheck {
    requirement_id: string;
    tier: "tier1_hard" | "tier2_required" | "tier3_preferred";
    category: string;
    requirement_text: string;
    importance: "mandatory" | "preferred" | "uncertain";
    status: CriterionStatus;
    supporting_quote: string;
    profile_field?: string | null;
    profile_state: ProfileFieldState;
    reason: string;
    confidence: "high" | "medium" | "low";
    source_location?: string | null;
}

export interface FitWeights {
    mandatory_skills: number;
    preferred_skills: number;
    semantic_similarity: number;
    role_alignment: number;
}

export interface FitComponentBreakdown {
    mandatory_skill_coverage: number;
    preferred_skill_coverage: number;
    semantic_similarity: number;
    role_alignment: number;
}

export interface FitAssessment {
    score: number;
    label: "High Alignment" | "Moderate Alignment" | "Low Alignment";
    components: FitComponentBreakdown;
    weights: FitWeights;
    explanation: string;
}

export interface EligibilityReport {
    outcome: EligibilityOutcome;
    assessment_completeness: AssessmentCompleteness;
    schema_version: number;
    engine_version: string;
    summary: string;
    tier1_checks: CriterionCheck[];
    tier2_checks: CriterionCheck[];
    tier3_checks: CriterionCheck[];
    blocking_reasons: string[];
    confirmation_prompts: string[];
    conflict_warnings: string[];
    completeness_warnings: string[];
    audit_trail: string[];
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
    opportunity_id?: string | null;
    external_id?: string | null;
    title: string;
    organization: string;
    opportunity_type: string;
    is_remote: boolean;
    location: string;
    mandatory_skills: string[];
    preferred_skills?: string[];
    target_graduation_years: number[];
    source_url: string | null;
    source_name: string | null;
    description_summary: string | null;
    relevance_score: number;
    deadline: string | null;
    deadline_status: "ACTIVE" | "EXPIRED" | "NO_DEADLINE" | "INVALID" | "UNKNOWN" | string;
    days_remaining: number | null;
    is_eligible: boolean;
    matched_skills: string[];
    missing_skills: string[];
    reasoning: string;
    eligibility?: EligibilityReport | null;
    fit?: FitAssessment | null;
}

export interface AssessmentResult {
    candidate_name: string;
    opportunity_title: string;
    opportunity_id?: string | null;
    external_id?: string | null;
    is_eligible: boolean;
    deadline_status: "ACTIVE" | "EXPIRED" | "NO_DEADLINE" | "INVALID" | "UNKNOWN" | string;
    days_remaining: number | null;
    matched_skills: string[];
    missing_skills: string[];
    verdict_summary: string;
    eligibility?: EligibilityReport | null;
    fit?: FitAssessment | null;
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

export interface PipelineChatContextItem {
    title: string;
    organization: string;
    status: string;
    deadline?: string | null;
    last_outcome?: string | null;
    fit_score?: number | null;
    blocking_reasons?: string[];
    confirmation_prompts?: string[];
    conflict_warnings?: string[];
}

export interface ChatRequestPayload {
    session_id: string;
    message: string;
    candidate?: CandidateProfilePayload | null;
    pipeline_context?: PipelineChatContextItem[];
    user_id?: string;
}

export interface ChatResponsePayload {
    session_id: string;
    reply: string;
    turn_number: number;
    history_length: number;
    trace: AgentExecutionTrace;
}

export interface CatalogRefreshMeta {
    last_refreshed_at: string | null;
    refreshing: boolean;
    last_source_errors: string[];
}

export interface IndexedOpportunitiesResponse {
    total: number;
    opportunities: OpportunitySchema[];
    catalog_meta?: CatalogRefreshMeta;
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

export interface EligibilityPreflight {
    outcome: string;
    blocking_reasons: string[];
    confirmation_prompts: string[];
    conflict_warnings: string[];
    advice: string;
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
    evidence_citations?: string[];
    eligibility_preflight?: EligibilityPreflight | null;
    missing_student_inputs?: MissingInputPrompt[];
    missing_info_warnings: string[];
    requires_human_approval?: boolean;
}

export type EmailReplyCategory =
    | "confirmation"
    | "assessment"
    | "interview_invite"
    | "document_request"
    | "offer"
    | "rejection"
    | "other";

export type ScamRiskLevel = "low" | "medium" | "high";

export interface SavedApplicationContextPayload {
    id: string;
    title: string;
    organization: string;
    status: string;
    outcome_stage: string;
}

export interface EmailAnalysisResult {
    category: EmailReplyCategory;
    organization: string | null;
    role_title: string | null;
    matched_application_id: string | null;
    match_confidence: number;
    scam_risk: ScamRiskLevel;
    scam_warnings: string[];
    proposed_outcome_stage: "Applied" | "Screening" | "Interviewing" | "Offer" | "Rejected" | null;
    proposed_action_summary: string;
    proposed_draft_subject: string | null;
    proposed_draft_body: string | null;
    proposed_event_title: string | null;
    proposed_event_date: string | null;
    gentle_message: string | null;
    summary: string;
}

export interface ExtractedRepoProject {
    name: string;
    description?: string | null;
    language?: string | null;
    stars: number;
    url?: string | null;
    topics: string[];
}

export interface SourceProfileBreakdown {
    headline?: string | null;
    summary: string;
    skills: string[];
    highlights: string[];
}

export interface ProfileLinksAnalysisResult {
    github_username?: string | null;
    github_analyzed: boolean;
    linkedin_analyzed: boolean;
    headline?: string | null;
    summary: string;
    extracted_skills: string[];
    top_projects: ExtractedRepoProject[];
    strengths: string[];
    gaps_and_suggestions: string[];
    warnings: string[];
    github_breakdown?: SourceProfileBreakdown | null;
    linkedin_breakdown?: SourceProfileBreakdown | null;
}