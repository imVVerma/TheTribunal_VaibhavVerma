import type {
  AdvocateProfileSet,
  AuthResponse,
  CaseCreateInput,
  CaseImportResponse,
  CaseStructureResponse,
  CaseValidationReport,
  ChargeSheet,
  CourtroomMode,
  HumanJudgmentOut,
  HumanVerdict,
  JudgeProfileSet,
  ModelCatalogueOut,
  SessionAuditOut,
  SessionDetailOut,
  SessionSummary,
  UserPublic,
} from "../types/tribunal";

export type CaseItem = ChargeSheet;

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(path, {
    ...init,
    credentials: "include",
    headers,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = (await res.json()) as { detail?: unknown };
      if (typeof data.detail === "string") {
        message = data.detail;
      } else if (Array.isArray(data.detail)) {
        message = data.detail
          .map((item) =>
            typeof item === "object" && item && "msg" in item
              ? String((item as { msg: unknown }).msg)
              : JSON.stringify(item)
          )
          .join("; ");
      }
    } catch {
      // keep status fallback
    }
    throw new ApiError(res.status, message);
  }

  return (await res.json()) as T;
}

export const api = {
  getMe: () => apiFetch<UserPublic>("/api/auth/me"),
  register: (payload: {
    email: string;
    display_name: string;
    password: string;
    invite_code?: string;
  }) => apiFetch<AuthResponse>("/api/auth/register", { method: "POST", body: JSON.stringify(payload) }),
  login: (payload: { email: string; password: string }) =>
    apiFetch<AuthResponse>("/api/auth/login", { method: "POST", body: JSON.stringify(payload) }),
  logout: () => apiFetch<{ message: string }>("/api/auth/logout", { method: "POST" }),

  listCases: () => apiFetch<ChargeSheet[]>("/api/cases"),
  getCase: (caseId: string) => apiFetch<ChargeSheet>(`/api/cases/${encodeURIComponent(caseId)}`),
  createCase: (payload: CaseCreateInput) =>
    apiFetch<ChargeSheet>("/api/cases", { method: "POST", body: JSON.stringify(payload) }),
  importCaseJson: (raw_json: string) =>
    apiFetch<CaseImportResponse>("/api/cases/import", {
      method: "POST",
      body: JSON.stringify({ raw_json }),
    }),
  structureCase: (payload: {
    description: string;
    decision?: string;
    additional_context?: string;
    answers?: Record<string, string>;
  }) =>
    apiFetch<CaseStructureResponse>("/api/cases/structure", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateCase: (caseId: string, payload: Partial<CaseCreateInput>) =>
    apiFetch<ChargeSheet>(`/api/cases/${encodeURIComponent(caseId)}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  duplicateCase: (caseId: string) =>
    apiFetch<ChargeSheet>(`/api/cases/${encodeURIComponent(caseId)}/duplicate`, { method: "POST" }),
  deleteCase: (caseId: string) =>
    apiFetch<{ message: string; case_id: string }>(`/api/cases/${encodeURIComponent(caseId)}`, {
      method: "DELETE",
    }),
  validateCase: (caseId: string, confirm = true) =>
    apiFetch<CaseValidationReport>(`/api/cases/${encodeURIComponent(caseId)}/validate`, {
      method: "POST",
      body: JSON.stringify({ confirm }),
    }),
  getCaseAdvocates: (caseId: string) =>
    apiFetch<AdvocateProfileSet>(`/api/cases/${encodeURIComponent(caseId)}/advocates`),
  getDefaultJudges: () => apiFetch<JudgeProfileSet>("/api/profiles/judges"),

  getModels: () => apiFetch<ModelCatalogueOut>("/api/models"),

  listSessions: () => apiFetch<SessionSummary[]>("/api/sessions"),
  createSession: (payload: {
    case_id: string;
    mode: CourtroomMode;
    model_assignments?: Record<string, string>;
    single_model_id?: string;
  }) => apiFetch<SessionDetailOut>("/api/sessions", { method: "POST", body: JSON.stringify(payload) }),
  getSession: (sessionId: string) =>
    apiFetch<SessionDetailOut>(`/api/sessions/${encodeURIComponent(sessionId)}`),
  startSession: (sessionId: string) =>
    apiFetch<SessionDetailOut>(`/api/sessions/${encodeURIComponent(sessionId)}/start`, {
      method: "POST",
    }),
  retryAgent: (sessionId: string, roleKey: string) =>
    apiFetch<SessionDetailOut>(
      `/api/sessions/${encodeURIComponent(sessionId)}/agents/${encodeURIComponent(roleKey)}/retry`,
      { method: "POST" }
    ),
  saveJudgment: (sessionId: string, payload: { verdict: HumanVerdict; reasoning: string }) =>
    apiFetch<HumanJudgmentOut>(`/api/sessions/${encodeURIComponent(sessionId)}/judgment`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getSessionAudit: (sessionId: string) =>
    apiFetch<SessionAuditOut>(`/api/sessions/${encodeURIComponent(sessionId)}/audit`),
  deleteSession: (sessionId: string) =>
    apiFetch<{ message: string; session_id: string }>(
      `/api/sessions/${encodeURIComponent(sessionId)}`,
      { method: "DELETE" }
    ),
};
