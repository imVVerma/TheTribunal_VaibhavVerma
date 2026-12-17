export type CaseType = "PREPARED" | "USER_CREATED" | "CUSTOMIZED_COPY";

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
  allowed_verdicts: ("JUSTIFIED" | "NOT JUSTIFIED")[];
  type_of_judgment: string;
  note_to_judges: string;
  agreed_facts: FactItem[];
  disputed_claims: ClaimItem[];
  evidence_boundary: EvidenceBoundary;
  deliberation_questions: DeliberationQuestion[];
  source_references: string[];
  advocate_profile_set: string;
  judge_profile_set: string;
}
