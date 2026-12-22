export type CaseType = "PREPARED" | "USER_CREATED" | "CUSTOMIZED_COPY";
export type CourtroomMode = "MULTI_MODEL_ROOM" | "SINGLE_MODEL_COURTROOM";
export type RoleRunStatus = "PENDING" | "RUNNING" | "COMPLETED" | "FAILED" | "INVALID_OUTPUT";
export type JudgeVerdict = "JUSTIFIED" | "NOT JUSTIFIED";
export type HumanVerdict = "JUSTIFIED" | "NOT JUSTIFIED" | "UNDECIDED";

export const ROLE_KEYS_ORDERED = [
  "advocate_1",
  "advocate_2",
  "advocate_3",
  "advocate_4",
  "judge_1",
  "judge_2",
  "judge_3",
] as const;

export interface UserPublic {
  id: string;
  email: string;
  display_name: string;
  created_at: string;
}

export interface AuthResponse {
  user: UserPublic;
  message: string;
}

export interface FactItem {
  id: string;
  text: string;
}

export interface ClaimItem {
  id: string;
  topic: string;
  text: string;
}

export interface EvidenceBoundary {
  allowed_sources: string[];
  exclusions: string[];
  rules_for_using_evidence: string[];
}

export interface DeliberationQuestion {
  topic: string;
  question: string;
}

export interface ChargeSheet {
  id?: string;
  case_id: string;
  version: string;
  case_type: CaseType;
  title: string;
  category: string;
  summary: string;
  source: string;
  decision_maker: string;
  subject_deceased: string | null;
  central_question: string;
  charge_or_action: string;
  background: string;
  allowed_verdicts: JudgeVerdict[];
  type_of_judgment: string;
  note_to_judges: string;
  agreed_facts: FactItem[];
  disputed_claims: ClaimItem[];
  evidence_boundary: EvidenceBoundary;
  deliberation_questions: DeliberationQuestion[];
  source_references: string[];
  advocate_profile_set: string;
  custom_advocates?: AdvocateProfile[] | null;
  judge_profile_set: string;
  owner_user_id?: string | null;
  source_case_id?: string | null;
  is_confirmed?: boolean;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface CaseCreateInput {
  title: string;
  category: string;
  summary: string;
  source: string;
  decision_maker: string;
  subject_deceased?: string | null;
  central_question: string;
  charge_or_action: string;
  background: string;
  agreed_facts: FactItem[];
  disputed_claims: ClaimItem[];
  evidence_boundary: EvidenceBoundary;
  deliberation_questions: DeliberationQuestion[];
  source_references: string[];
  custom_advocates?: AdvocateProfile[];
}

export interface CaseValidationReport {
  case_id: string;
  valid: boolean;
  is_confirmed: boolean;
  errors: string[];
  warnings: string[];
  disclaimer: string;
}

export interface AdvocateProfile {
  role_key: string;
  display_name: string;
  side: "DEFENSE" | "PROSECUTION";
  subtitle: string;
  task: string;
  background?: string;
  values?: string[];
  key_evidence_to_stress?: string[];
  how_to_argue?: string;
  must_admit?: string[];
  blind_spots?: string[];
  tone?: string;
  must_not?: string[];
}

export interface ClarifyingQuestion {
  id: string;
  question: string;
  hint: string;
  options: string[];
}

export interface CaseStructureDraft {
  title: string;
  category: string;
  summary: string;
  decision_maker: string;
  central_question: string;
  charge_or_action: string;
  background: string;
  agreed_facts: FactItem[];
  disputed_claims: ClaimItem[];
  evidence_boundary: EvidenceBoundary;
  deliberation_questions: DeliberationQuestion[];
  source_references: string[];
  advocates: AdvocateProfile[];
}

export type StructureStatus = "READY" | "NEEDS_MORE_INFORMATION" | "INVALID_INPUT";

export interface CaseImportResponse {
  valid: boolean;
  errors: string[];
  warnings: string[];
  draft: CaseStructureDraft | null;
}

export interface CaseStructureResponse {
  status: StructureStatus;
  is_mock: boolean;
  provider: string;
  assistant_note: string;
  missing_reason: string;
  clarifying_questions: ClarifyingQuestion[];
  warnings: string[];
  draft: CaseStructureDraft | null;
}

export interface AdvocateProfileSet {
  profile_set_id: string;
  case_id: string;
  version: string;
  advocates: AdvocateProfile[];
}

export interface JudgeProfile {
  role_key: string;
  display_name: string;
  thinker_basis: string;
  main_focus: string;
}

export interface JudgeProfileSet {
  profile_set_id: string;
  version: string;
  disclaimer: string;
  judges: JudgeProfile[];
}

export interface ModelCatalogueEntry {
  id: string;
  provider: string;
  model_name: string;
  display_name: string;
  is_mock: boolean;
  available: boolean;
  notes: string;
}

export interface ModelCatalogueOut {
  models: ModelCatalogueEntry[];
  multi_model_room_available: boolean;
  multi_model_room_reason: string;
}

export interface AdvocateOutputData {
  position: string;
  argument: string[];
  strongest_point_against: string;
  strongest_point_answer: string;
  doubt: string;
  closing: string;
}

export interface JudgeOutputData {
  verdict: JudgeVerdict;
  main_principle: string;
  reasons: string[];
  strongest_objection: string;
  strongest_objection_answer: string;
  doubt: string;
}

export interface AgentRunOut {
  id: string;
  role_key: string;
  role_type: "ADVOCATE" | "JUDGE";
  display_name: string;
  assigned_model: string;
  status: RoleRunStatus;
  latest_attempt_number: number;
  output: AdvocateOutputData | JudgeOutputData | null;
  validation_errors: string[] | null;
  error_category: string | null;
  error_message: string | null;
  input_tokens: number | null;
  output_tokens: number | null;
  cost_usd: number | null;
  latency_ms: number | null;
}

export interface HumanJudgmentOut {
  id: string;
  session_id: string;
  verdict: HumanVerdict;
  reasoning: string;
  created_at: string;
  updated_at: string;
}

export interface SessionSummary {
  id: string;
  case_id: string;
  case_code: string;
  case_title: string;
  case_version: string;
  mode: string;
  status: string;
  human_verdict?: HumanVerdict | null;
  created_at: string;
}

export interface SessionDetailOut {
  id: string;
  case_id: string;
  case_code: string;
  case_title: string;
  case_version: string;
  case_snapshot: ChargeSheet;
  mode: CourtroomMode;
  model_assignments: Record<string, string>;
  status: string;
  agent_runs: AgentRunOut[];
  human_judgment: HumanJudgmentOut | null;
  created_at: string;
  updated_at: string;
}

export interface AgentAttemptSummaryOut {
  id: string;
  attempt_number: number;
  provider: string;
  model_id: string;
  prompt_version: string;
  profile_version: string;
  schema_version: string;
  status: RoleRunStatus;
  parsed_output: Record<string, unknown> | null;
  validation_errors: string[] | null;
  error_category: string | null;
  error_message: string | null;
  input_tokens: number | null;
  output_tokens: number | null;
  cost_usd: number | null;
  latency_ms: number | null;
  started_at: string;
  finished_at: string | null;
}

export interface AuditEventOut {
  id: string;
  event_type: string;
  actor: string;
  details: Record<string, unknown>;
  created_at: string;
}

export interface UsageTotalsOut {
  total_attempts: number;
  total_input_tokens: number;
  total_output_tokens: number;
  total_cost_usd: number;
  total_latency_ms: number;
  attempts_with_unavailable_usage: number;
  attempts_with_unavailable_cost: number;
}

export interface SessionAuditOut {
  session_id: string;
  case_code: string;
  case_version: string;
  mode: string;
  status: string;
  model_assignments: Record<string, string>;
  runs_with_attempts: {
    role_key: string;
    role_type: string;
    display_name: string;
    assigned_model: string;
    status: string;
    attempts: AgentAttemptSummaryOut[];
  }[];
  audit_events: AuditEventOut[];
  usage_totals: UsageTotalsOut;
}
