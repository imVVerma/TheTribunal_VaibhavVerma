import { FormEvent, useEffect, useState } from "react";
import { api, ApiError } from "../api/client";
import type {
  AdvocateOutputData,
  AdvocateProfile,
  AgentRunOut,
  HumanVerdict,
  JudgeOutputData,
  JudgeProfile,
  RoleRunStatus,
  SessionAuditOut,
  SessionDetailOut,
} from "../types/tribunal";

interface SessionDetailViewProps {
  session: SessionDetailOut;
  onSessionUpdated: (updated: SessionDetailOut) => void;
  onBackToSessions: () => void;
}

type SessionStep = "advocates" | "judges" | "compare" | "judgment";
type SheetTab = "overview" | "facts" | "claims" | "boundary";

const STATUS_LABEL: Record<RoleRunStatus, string> = {
  PENDING: "Pending",
  RUNNING: "Running",
  COMPLETED: "Completed",
  FAILED: "Failed",
  INVALID_OUTPUT: "Invalid output",
};

const STATUS_ICON: Record<RoleRunStatus, string> = {
  PENDING: "○",
  RUNNING: "◐",
  COMPLETED: "✓",
  FAILED: "✕",
  INVALID_OUTPUT: "!",
};

const STAGE_ORDER: SessionStep[] = ["advocates", "judges", "compare", "judgment"];

function formatModeLabel(mode: string): string {
  return mode === "MULTI_MODEL_ROOM" ? "Multi-Model Room" : "Single-Model Courtroom";
}

function formatModelLabel(modelId: string): string {
  const parts = modelId.split("/");
  if (parts.length >= 2 && (parts[0] === "aicredits" || parts[0] === "mock")) {
    return parts.slice(1).join("/");
  }
  return modelId;
}

function formatSessionStatus(status: string): string {
  switch (status) {
    case "COMPLETED":
      return "Completed";
    case "PARTIAL":
      return "Some responses missing";
    case "BLOCKED_ADVOCATES":
      return "Could not start";
    case "FAILED":
      return "Run failed";
    case "RUNNING_ADVOCATES":
      return "Running advocates";
    case "RUNNING_JUDGES":
      return "Running judges";
    default:
      return status;
  }
}

function isAdvocateOutput(output: AgentRunOut["output"]): output is AdvocateOutputData {
  return Boolean(output && "closing" in output);
}

function isJudgeOutput(output: AgentRunOut["output"]): output is JudgeOutputData {
  return Boolean(output && "verdict" in output);
}

export function SessionDetailView({
  session,
  onSessionUpdated,
  onBackToSessions,
}: SessionDetailViewProps) {
  const [step, setStep] = useState<SessionStep>("advocates");
  const [maxReachedIndex, setMaxReachedIndex] = useState(0);
  const [showAudit, setShowAudit] = useState(false);
  const [showSheet, setShowSheet] = useState(false);
  const [sheetTab, setSheetTab] = useState<SheetTab>("facts");
  const [expandedAdvocates, setExpandedAdvocates] = useState<Record<string, boolean>>({});

  const [advocateMeta, setAdvocateMeta] = useState<Record<string, AdvocateProfile>>({});
  const [judgeMeta, setJudgeMeta] = useState<Record<string, JudgeProfile>>({});
  const [audit, setAudit] = useState<SessionAuditOut | null>(null);
  const [auditError, setAuditError] = useState<string | null>(null);

  const [humanVerdict, setHumanVerdict] = useState<HumanVerdict>(
    session.human_judgment?.verdict ?? "UNDECIDED"
  );
  const [humanReasoning, setHumanReasoning] = useState<string>(
    session.human_judgment?.reasoning ?? ""
  );
  const [busyRole, setBusyRole] = useState<string | null>(null);
  const [savingJudgment, setSavingJudgment] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [judgmentSavedMsg, setJudgmentSavedMsg] = useState<string | null>(null);

  function goToStep(next: SessionStep) {
    setStep(next);
    const idx = STAGE_ORDER.indexOf(next);
    setMaxReachedIndex((prev) => Math.max(prev, idx));
  }

  useEffect(() => {
    setHumanVerdict(session.human_judgment?.verdict ?? "UNDECIDED");
    setHumanReasoning(session.human_judgment?.reasoning ?? "");
  }, [session.id, session.human_judgment?.verdict, session.human_judgment?.reasoning]);

  // Fetch read-only role subtitles & philosophical lenses for clearer presentation
  useEffect(() => {
    const code = session.case_code || session.case_snapshot?.case_id;
    if (code) {
      api
        .getCaseAdvocates(code)
        .then((res) => {
          const map: Record<string, AdvocateProfile> = {};
          res.advocates.forEach((a) => {
            map[a.role_key] = a;
          });
          setAdvocateMeta(map);
        })
        .catch(() => setAdvocateMeta({}));
    }
    api
      .getDefaultJudges()
      .then((res) => {
        const map: Record<string, JudgeProfile> = {};
        res.judges.forEach((j) => {
          map[j.role_key] = j;
        });
        setJudgeMeta(map);
      })
      .catch(() => setJudgeMeta({}));
  }, [session.case_code, session.case_snapshot?.case_id]);

  useEffect(() => {
    if (!showAudit) return;
    setAuditError(null);
    api
      .getSessionAudit(session.id)
      .then(setAudit)
      .catch((err) =>
        setAuditError(err instanceof ApiError ? err.message : "Failed to load audit trail.")
      );
  }, [showAudit, session.id, session.status, session.updated_at]);

  useEffect(() => {
    if (!showSheet) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setShowSheet(false);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [showSheet]);

  const advocates = session.agent_runs.filter((r) => r.role_type === "ADVOCATE");
  const judges = session.agent_runs.filter((r) => r.role_type === "JUDGE");

  // Group Defense vs Prosecution using metadata when available, else default slots (1-2 / 3-4)
  const defenseAdvocates = advocates.filter((run, idx) => {
    const side = advocateMeta[run.role_key]?.side;
    return side ? side === "DEFENSE" : idx < 2;
  });
  const prosecutionAdvocates = advocates.filter((run) => !defenseAdvocates.includes(run));

  const advocatesCompleted = advocates.filter((a) => a.status === "COMPLETED").length;
  const judgesCompleted = judges.filter((j) => j.status === "COMPLETED").length;
  const advocatesPassed = advocates.length === 4 && advocatesCompleted === 4;
  const judgesSettled =
    session.status === "COMPLETED" ||
    session.status === "PARTIAL" ||
    session.status === "FAILED";

  const totalLatencyMs = session.agent_runs.reduce((sum, r) => sum + (r.latency_ms ?? 0), 0);
  const runsWithLatency = session.agent_runs.filter((r) => r.latency_ms !== null).length;
  const formattedTime =
    runsWithLatency > 0 ? `${(totalLatencyMs / 1000).toFixed(1)}s` : null;

  const runsWithCost = session.agent_runs.filter((r) => r.cost_usd !== null);
  const totalCostUsd = runsWithCost.reduce((sum, r) => sum + (r.cost_usd ?? 0), 0);
  const formattedCost =
    runsWithCost.length > 0
      ? `Est. $${totalCostUsd < 0.01 ? totalCostUsd.toFixed(4) : totalCostUsd.toFixed(3)}`
      : null;

  const summaryLine = [
    `${advocatesCompleted}/4 advocates`,
    `${judgesCompleted}/3 rulings`,
    formattedTime ? `Time: ${formattedTime}` : null,
    formattedCost ? `Cost: ${formattedCost}` : null,
    session.human_judgment ? `Your verdict: ${session.human_judgment.verdict}` : "Judgment pending",
  ]
    .filter(Boolean)
    .join(" · ");

  function toggleAdvocate(roleKey: string) {
    setExpandedAdvocates((prev) => ({ ...prev, [roleKey]: !prev[roleKey] }));
  }

  async function handleRetry(roleKey: string) {
    setBusyRole(roleKey);
    setActionError(null);
    try {
      const updated = await api.retryAgent(session.id, roleKey);
      onSessionUpdated(updated);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Retry failed.");
    } finally {
      setBusyRole(null);
    }
  }

  async function handleSaveJudgment(event: FormEvent) {
    event.preventDefault();
    setSavingJudgment(true);
    setActionError(null);
    setJudgmentSavedMsg(null);
    try {
      const saved = await api.saveJudgment(session.id, {
        verdict: humanVerdict,
        reasoning: humanReasoning,
      });
      onSessionUpdated({ ...session, human_judgment: saved });
      setJudgmentSavedMsg("Your judgment has been saved separately from AI rulings.");
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Failed to save judgment.");
    } finally {
      setSavingJudgment(false);
    }
  }

  function renderAdvocateCard(run: AgentRunOut) {
    const meta = advocateMeta[run.role_key];
    const output = run.status === "COMPLETED" && isAdvocateOutput(run.output) ? run.output : null;
    const canRetry = run.status === "FAILED" || run.status === "INVALID_OUTPUT";
    const isExpanded = Boolean(expandedAdvocates[run.role_key]);

    return (
      <article key={run.id} className="card stack">
        <div className="row-between">
          <div>
            <h3>{run.display_name}</h3>
            {meta?.subtitle && <p className="role-subtitle">{meta.subtitle}</p>}
          </div>
          <span className={`status-pill status-${run.status.toLowerCase()}`}>
            <span aria-hidden="true">{STATUS_ICON[run.status]}</span> {STATUS_LABEL[run.status]}
          </span>
        </div>

        <p className="micro-meta">
          Model: {formatModelLabel(run.assigned_model)}
        </p>

        {output ? (
          <div className="stack-sm">
            <div className="delib-block delib-position">
              <span className="delib-label">Position</span>
              <p>{output.position}</p>
            </div>

            {!isExpanded && (
              <div className="delib-block delib-doubt">
                <span className="delib-label">Key uncertainty</span>
                <p>{output.doubt}</p>
              </div>
            )}

            {isExpanded && (
              <div className="stack-sm">
                <div className="delib-block delib-evidence">
                  <span className="delib-label">Supporting arguments (record-based)</span>
                  <ul className="plain-list">
                    {output.argument.map((pt, idx) => (
                      <li key={idx}>{pt}</li>
                    ))}
                  </ul>
                </div>

                <div className="delib-block delib-neutral">
                  <span className="delib-label">Strongest counterargument</span>
                  <p>{output.strongest_point_against}</p>
                  <span className="delib-label" style={{ marginTop: "0.5rem" }}>
                    Response
                  </span>
                  <p>{output.strongest_point_answer}</p>
                </div>

                <div className="delib-block delib-doubt">
                  <span className="delib-label">Doubt / what-if</span>
                  <p>{output.doubt}</p>
                </div>

                <div className="delib-block delib-closing">
                  <span className="delib-label">Closing</span>
                  <p>{output.closing}</p>
                </div>
              </div>
            )}

            <div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => toggleAdvocate(run.role_key)}
              >
                {isExpanded ? "Hide full brief" : "Read full brief"}
              </button>
            </div>
          </div>
        ) : (
          <div className="subpanel stack-sm">
            <p className="muted">
              {run.status === "PENDING"
                ? "Waiting to execute."
                : run.error_message || "No validated submission available."}
            </p>
            {run.validation_errors && run.validation_errors.length > 0 && (
              <ul className="plain-list error-text">
                {run.validation_errors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            )}
            {canRetry && (
              <div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={busyRole === run.role_key}
                  onClick={() => handleRetry(run.role_key)}
                >
                  {busyRole === run.role_key ? "Retrying..." : "Retry advocate"}
                </button>
              </div>
            )}
          </div>
        )}
      </article>
    );
  }

  const cs = session.case_snapshot;
  const stepItems: { key: SessionStep; num: number; label: string }[] = [
    { key: "advocates", num: 1, label: "Advocate Briefs" },
    { key: "judges", num: 2, label: "Judge Rulings" },
    { key: "compare", num: 3, label: "Compare & Weigh" },
    { key: "judgment", num: 4, label: "Your Judgment" },
  ];

  return (
    <div className="workspace-shell">
      <div className="workspace-topbar">
        <nav aria-label="Breadcrumb" className="breadcrumb">
          <button type="button" className="breadcrumb-link" onClick={onBackToSessions}>
            Sessions
          </button>
          <span className="breadcrumb-sep" aria-hidden="true">
            /
          </span>
          <span className="breadcrumb-current">{session.case_title || cs?.title}</span>
        </nav>

        <div className="workspace-header-row">
          <div>
            <div className="workspace-title-line">
              <h2 id="session-title-heading">{session.case_title || cs?.title}</h2>
              <span
                className={`badge ${
                  session.status === "COMPLETED"
                    ? "badge-ok"
                    : session.status === "PARTIAL"
                      ? "badge-warn"
                      : ""
                }`}
              >
                {formatSessionStatus(session.status)}
              </span>
            </div>
            <p className="workspace-meta">
              {formatModeLabel(session.mode)} · {session.case_code || cs?.case_id} v{session.case_version} · {summaryLine}
            </p>
          </div>

          <div className="btn-row">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowSheet(true)}
            >
              View Charge Sheet
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setShowAudit((open) => !open)}
            >
              {showAudit ? "Hide audit log" : "Technical / Audit log"}
            </button>
          </div>
        </div>
      </div>

      {/* Persistent Charge Sheet Slide-Over Drawer */}
      {showSheet && cs && (
        <div
          className="drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Case Charge Sheet"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowSheet(false);
          }}
        >
          <aside className="drawer-panel stack">
            <div className="row-between">
              <div>
                <span className="section-kicker">Reference Record</span>
                <h3>{cs.title}</h3>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowSheet(false)}
              >
                Close
              </button>
            </div>

            <div className="central-question-callout">
              <span className="section-kicker">Central Question</span>
              <p className="case-question">{cs.central_question}</p>
            </div>

            <div className="tab-row" role="tablist" aria-label="Charge sheet reference tabs">
              <button
                type="button"
                role="tab"
                aria-selected={sheetTab === "facts"}
                className={`btn btn-tab btn-sm ${sheetTab === "facts" ? "is-active" : ""}`}
                onClick={() => setSheetTab("facts")}
              >
                Agreed Facts ({cs.agreed_facts.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={sheetTab === "claims"}
                className={`btn btn-tab btn-sm ${sheetTab === "claims" ? "is-active" : ""}`}
                onClick={() => setSheetTab("claims")}
              >
                Disputed Claims ({cs.disputed_claims.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={sheetTab === "boundary"}
                className={`btn btn-tab btn-sm ${sheetTab === "boundary" ? "is-active" : ""}`}
                onClick={() => setSheetTab("boundary")}
              >
                Evidence Rules
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={sheetTab === "overview"}
                className={`btn btn-tab btn-sm ${sheetTab === "overview" ? "is-active" : ""}`}
                onClick={() => setSheetTab("overview")}
              >
                Overview
              </button>
            </div>

            <div className="subpanel stack-sm">
              {sheetTab === "overview" && (
                <>
                  <p>
                    <strong>Decision-maker:</strong> {cs.decision_maker}
                  </p>
                  <p>
                    <strong>Action under review:</strong> {cs.charge_or_action}
                  </p>
                  <p>
                    <strong>Background:</strong> {cs.background}
                  </p>
                </>
              )}
              {sheetTab === "facts" && (
                <div className="subpanel-facts-inner">
                  <ul className="plain-list">
                    {cs.agreed_facts.map((f) => (
                      <li key={f.id}>{f.text}</li>
                    ))}
                  </ul>
                </div>
              )}
              {sheetTab === "claims" && (
                <div className="subpanel-claims-inner">
                  <ul className="plain-list">
                    {cs.disputed_claims.map((c) => (
                      <li key={c.id}>
                        <strong>{c.topic}:</strong> {c.text}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {sheetTab === "boundary" && (
                <div className="stack-sm">
                  <p>
                    <strong>Allowed sources:</strong>
                  </p>
                  <ul className="plain-list">
                    {cs.evidence_boundary.allowed_sources.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ul>
                  <p>
                    <strong>Explicitly excluded:</strong>
                  </p>
                  <ul className="plain-list">
                    {cs.evidence_boundary.exclusions.map((e) => (
                      <li key={e}>{e}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Header card: Central Question + 4-stage progress indicator */}
      <section className="card workspace-card stack" aria-labelledby="session-title-heading">
        <div className="central-question-callout">
          <span className="section-kicker">Central Question</span>
          <p className="case-question">{cs?.central_question}</p>
        </div>

        <ol className="builder-steps" aria-label="Deliberation stages">
          {stepItems.map((item, idx) => {
            const isActive = step === item.key;
            const isVisited = idx < maxReachedIndex && !isActive;
            return (
              <li key={item.key}>
                <button
                  type="button"
                  className={`builder-step-btn ${isActive ? "is-active" : ""} ${
                    isVisited ? "is-complete" : ""
                  }`}
                  onClick={() => goToStep(item.key)}
                >
                  <span className="builder-step-num" aria-hidden="true">
                    {isVisited ? "✓" : item.num}
                  </span>
                  <span>{item.label}</span>
                </button>
              </li>
            );
          })}
        </ol>

        {actionError && (
          <div className="alert alert-error" role="alert">
            {actionError}
          </div>
        )}

        {session.status === "BLOCKED_ADVOCATES" && (
          <div className="alert alert-error" role="alert">
            <strong>Judge stage blocked:</strong> All four advocate briefs must pass validation before judges begin. Retry any failed or invalid advocate below.
          </div>
        )}

        {session.status === "PARTIAL" && (
          <div className="notice" role="status">
            <strong>Partial session:</strong> One or more judges failed or returned invalid output. Valid judge rulings are displayed alongside the failed judge card—no missing verdict is synthesized.
          </div>
        )}
      </section>

      {/* Optional Technical / Audit Log */}
      {showAudit && (
        <section className="card stack" aria-labelledby="audit-heading">
          <div className="row-between">
            <div>
              <h3 id="audit-heading">Technical execution &amp; audit log</h3>
              <p className="muted small">
                Confirms call isolation, tracks retries, and measures tokens, latency, and cost.
              </p>
            </div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowAudit(false)}>
              Close
            </button>
          </div>
          {auditError && (
            <div className="alert alert-error" role="alert">
              {auditError}
            </div>
          )}
          {!audit && !auditError && <p>Loading audit record...</p>}
          {audit && (
            <div className="stack-lg">
              <div className="charge-grid">
                <div className="subpanel">
                  <h3>Session metadata</h3>
                  <p>
                    <strong>Case:</strong> {audit.case_code} (v{audit.case_version})
                  </p>
                  <p>
                    <strong>Mode:</strong> {formatModeLabel(audit.mode)}
                  </p>
                  <p>
                    <strong>Status:</strong> {formatSessionStatus(audit.status)}
                  </p>
                </div>
                <div className="subpanel">
                  <h3>Measured usage totals</h3>
                  <p>
                    <strong>Total attempts:</strong> {audit.usage_totals.total_attempts}
                  </p>
                  <p>
                    <strong>Tokens:</strong> {audit.usage_totals.total_input_tokens} in /{" "}
                    {audit.usage_totals.total_output_tokens} out
                  </p>
                  <p>
                    <strong>Estimated cost (live catalog rates):</strong>{" "}
                    {audit.usage_totals.attempts_with_unavailable_cost >= audit.usage_totals.total_attempts
                      ? "Cost unavailable (not reported by provider)"
                      : `$${audit.usage_totals.total_cost_usd.toFixed(6)}${
                          audit.usage_totals.attempts_with_unavailable_cost > 0
                            ? ` (${audit.usage_totals.attempts_with_unavailable_cost} unavailable)`
                            : ""
                        }`}
                  </p>
                  <p>
                    <strong>Sum of role-call latency:</strong> {audit.usage_totals.total_latency_ms} ms
                  </p>
                </div>
              </div>

              <div className="stack">
                <h3>Role attempt history</h3>
                {audit.runs_with_attempts.map((role) => (
                  <div key={role.role_key} className="subpanel stack-sm">
                    <strong>
                      {role.display_name} ({role.role_key}) — <code>{role.assigned_model}</code>
                    </strong>
                    <ul className="plain-list">
                      {role.attempts.map((att) => (
                        <li key={att.id}>
                          Attempt #{att.attempt_number}: <strong>{att.status}</strong> · provider{" "}
                          <code>{att.provider}</code> · prompt <code>{att.prompt_version}</code> / schema{" "}
                          <code>{att.schema_version}</code>
                          {att.error_message ? ` — Error: ${att.error_message}` : ""}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>

              <div className="stack">
                <h3>Event timeline</h3>
                <ul className="plain-list">
                  {audit.audit_events.map((ev) => (
                    <li key={ev.id}>
                      <code>{new Date(ev.created_at).toLocaleTimeString()}</code> —{" "}
                      <strong>{ev.event_type}</strong>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </section>
      )}

      {/* STAGE 1: Isolated Advocate Briefs */}
      {step === "advocates" && (
        <section className="stack-lg" aria-labelledby="advocates-heading">
          <div>
            <h3 id="advocates-heading">Stage 1: Hear both sides</h3>
            <p className="muted small">
              Four original advocate outputs—each argued independently without seeing another advocate&apos;s draft.
            </p>
          </div>

          <div className="charge-grid">
            <div className="stack">
              <span className="section-kicker">Defense ({defenseAdvocates.length})</span>
              {defenseAdvocates.map(renderAdvocateCard)}
            </div>
            <div className="stack">
              <span className="section-kicker">Prosecution ({prosecutionAdvocates.length})</span>
              {prosecutionAdvocates.map(renderAdvocateCard)}
            </div>
          </div>

          <div className="row-between">
            <span className="small muted">Next: read the three independent judge rulings.</span>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => goToStep("judges")}
            >
              Continue to Judge Rulings →
            </button>
          </div>
        </section>
      )}

      {/* STAGE 2: Independent Judge Rulings */}
      {step === "judges" && (
        <section className="stack-lg" aria-labelledby="judges-heading">
          <div>
            <h3 id="judges-heading">Stage 2: Independent judge rulings</h3>
            <p className="muted small">
              Three original rulings produced in isolation—never merged, tallied, or ranked.
            </p>
          </div>

          <div className="judges-grid">
            {judges.map((run) => {
              const meta = judgeMeta[run.role_key];
              const output = run.status === "COMPLETED" && isJudgeOutput(run.output) ? run.output : null;
              const canRetry =
                advocatesPassed && (run.status === "FAILED" || run.status === "INVALID_OUTPUT");
              return (
                <article key={run.id} className="card stack">
                  <div className="row-between">
                    <div>
                      <h3>{run.display_name}</h3>
                      {meta?.thinker_basis && (
                        <p className="role-subtitle">Lens: {meta.thinker_basis} (working rules)</p>
                      )}
                    </div>
                    <span className={`status-pill status-${run.status.toLowerCase()}`}>
                      <span aria-hidden="true">{STATUS_ICON[run.status]}</span> {STATUS_LABEL[run.status]}
                    </span>
                  </div>

                  <p className="micro-meta">
                    Model: {formatModelLabel(run.assigned_model)}
                  </p>

                  {output ? (
                    <div className="stack-sm">
                      <div className="verdict-box" aria-label={`Verdict: ${output.verdict}`}>
                        <span className="delib-label">Independent verdict</span>
                        <strong>{output.verdict}</strong>
                      </div>

                      <div className="delib-block delib-position">
                        <span className="delib-label">Main principle</span>
                        <p>{output.main_principle}</p>
                      </div>

                      <div className="delib-block delib-evidence">
                        <span className="delib-label">Reasons grounded in facts</span>
                        <ul className="plain-list">
                          {output.reasons.map((reason, idx) => (
                            <li key={idx}>{reason}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="delib-block delib-neutral">
                        <span className="delib-label">Strongest objection</span>
                        <p>{output.strongest_objection}</p>
                        <span className="delib-label" style={{ marginTop: "0.5rem" }}>
                          Response
                        </span>
                        <p>{output.strongest_objection_answer}</p>
                      </div>

                      <div className="delib-block delib-doubt">
                        <span className="delib-label">Doubt that could flip verdict</span>
                        <p>{output.doubt}</p>
                      </div>
                    </div>
                  ) : (
                    <div className="subpanel stack-sm">
                      <p className="muted">
                        {run.status === "PENDING"
                          ? advocatesPassed
                            ? "Pending execution."
                            : "Waiting for all four advocates to pass validation."
                          : run.error_message || "Run did not produce a valid ruling."}
                      </p>
                      {run.validation_errors && run.validation_errors.length > 0 && (
                        <ul className="plain-list error-text">
                          {run.validation_errors.map((err, i) => (
                            <li key={i}>{err}</li>
                          ))}
                        </ul>
                      )}
                      {canRetry && (
                        <div>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={busyRole === run.role_key}
                            onClick={() => handleRetry(run.role_key)}
                          >
                            {busyRole === run.role_key ? "Retrying..." : "Retry judge"}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          <div className="row-between">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => goToStep("advocates")}
            >
              ← Back to Advocates
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => goToStep("compare")}
            >
              Compare &amp; Weigh →
            </button>
          </div>
        </section>
      )}

      {/* STAGE 3: Presentation-only Compare & Weigh */}
      {step === "compare" && (
        <section className="stack-lg" aria-labelledby="compare-heading">
          <div className="presentation-banner">
            <div>
              <span className="section-kicker">Stage 3 · Side-by-Side Summary</span>
              <h3 id="compare-heading">Compare &amp; Weigh</h3>
              <p className="muted small">
                View the judges&apos; rulings and key uncertainties side by side before deciding. Nothing here is combined into a single AI verdict.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowSheet(true)}
            >
              View Case Facts &amp; Rules
            </button>
          </div>

          {/* Reading Legend */}
          <div className="legend-row" aria-label="Category distinctions">
            <span className="legend-chip legend-fact">Agreed facts (record)</span>
            <span className="legend-chip legend-arg">Advocate arguments</span>
            <span className="legend-chip legend-lens">Judge interpretations</span>
            <span className="legend-chip legend-doubt">Unresolved uncertainties</span>
          </div>

          {/* Judge Comparison Matrix */}
          <div className="card stack">
            <div>
              <h4>Judge comparison matrix</h4>
              <p className="small muted">
                Compare each judge&apos;s independent verdict, lens, principle, strongest objection, and flipping doubt side by side.
              </p>
            </div>

            <div className="table-scroll">
              <table className="compare-table">
                <thead>
                  <tr>
                    <th scope="col">Dimension</th>
                    {judges.map((j) => (
                      <th key={j.id} scope="col">
                        {j.display_name.split("—")[0].trim()}
                        <span className="compare-th-sub">
                          {j.display_name.split("—")[1]?.trim() ?? ""}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">Independent verdict</th>
                    {judges.map((j) => {
                      const out = j.status === "COMPLETED" && isJudgeOutput(j.output) ? j.output : null;
                      return (
                        <td key={j.id}>
                          {out ? (
                            <span className="compare-verdict">{out.verdict}</span>
                          ) : (
                            <span className="status-pill status-failed">
                              {STATUS_ICON[j.status]} {STATUS_LABEL[j.status]}
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <th scope="row">Philosophical lens</th>
                    {judges.map((j) => (
                      <td key={j.id}>
                        {judgeMeta[j.role_key]?.thinker_basis ?? "Working ethical lens"}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row">Central principle</th>
                    {judges.map((j) => {
                      const out = j.status === "COMPLETED" && isJudgeOutput(j.output) ? j.output : null;
                      return <td key={j.id}>{out ? out.main_principle : "Unavailable (run did not complete validation)"}</td>;
                    })}
                  </tr>
                  <tr>
                    <th scope="row">Strongest objection</th>
                    {judges.map((j) => {
                      const out = j.status === "COMPLETED" && isJudgeOutput(j.output) ? j.output : null;
                      return <td key={j.id}>{out ? out.strongest_objection : "—"}</td>;
                    })}
                  </tr>
                  <tr>
                    <th scope="row">What would flip verdict</th>
                    {judges.map((j) => {
                      const out = j.status === "COMPLETED" && isJudgeOutput(j.output) ? j.output : null;
                      return (
                        <td key={j.id} className={out ? "compare-doubt-cell" : ""}>
                          {out ? out.doubt : "—"}
                        </td>
                      );
                    })}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Uncertainties across both stages */}
          <div className="charge-grid">
            <div className="card stack-sm">
              <span className="section-kicker">From Advocate Briefs</span>
              <h4>Uncertainties raised by advocates</h4>
              <ul className="doubt-list">
                {advocates.map((run) => {
                  const out = run.status === "COMPLETED" && isAdvocateOutput(run.output) ? run.output : null;
                  return (
                    <li key={run.id} className="doubt-list-item">
                      <strong>{run.display_name}:</strong>{" "}
                      <span>{out ? out.doubt : STATUS_LABEL[run.status]}</span>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="card stack-sm">
              <span className="section-kicker">From Judge Rulings</span>
              <h4>Assumptions that could flip rulings</h4>
              <ul className="doubt-list">
                {judges.map((run) => {
                  const out = run.status === "COMPLETED" && isJudgeOutput(run.output) ? run.output : null;
                  return (
                    <li key={run.id} className="doubt-list-item">
                      <strong>{run.display_name.split("—")[0].trim()}:</strong>{" "}
                      <span>{out ? out.doubt : STATUS_LABEL[run.status]}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>

          <div className="row-between">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => goToStep("judges")}
            >
              ← Back to Judge Rulings
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => goToStep("judgment")}
            >
              Proceed to Your Judgment →
            </button>
          </div>
        </section>
      )}

      {/* STAGE 4: Separate Human Judgment */}
      {step === "judgment" && (
        <section className="stack-lg" aria-labelledby="human-judgment-heading">
          <div className="workspace-grid">
            {/* Left: Deliberation Context & Optional Reflection Prompts */}
            <aside className="card stack">
              <div>
                <span className="section-kicker">Weighing Context</span>
                <h4>Before you decide</h4>
                <p className="small muted">
                  Optional reflection prompts—answer only what helps you clarify your view.
                </p>
              </div>

              <div className="subpanel stack-sm">
                <span className="delib-label">Judge verdicts (never combined)</span>
                <div className="stack-sm">
                  {judges.map((j) => {
                    const out = j.status === "COMPLETED" && isJudgeOutput(j.output) ? j.output : null;
                    return (
                      <div key={j.id} className="row-between small">
                        <span>{j.display_name.split("—")[0].trim()}</span>
                        <strong>{out ? out.verdict : STATUS_LABEL[j.status]}</strong>
                      </div>
                    );
                  })}
                </div>
                <button
                  type="button"
                  className="btn-inline-link small"
                  onClick={() => goToStep("compare")}
                >
                  Open comparison matrix
                </button>
              </div>

              <div className="subpanel stack-sm">
                <span className="delib-label">Reflection prompts (optional)</span>
                <ul className="plain-list small">
                  <li>Which single argument—Defense or Prosecution—stood up best to its counterargument?</li>
                  <li>Which agreed facts mattered most, and which claims still feel unproven?</li>
                  <li>Would resolving one key doubt change your verdict?</li>
                </ul>
              </div>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowSheet(true)}
              >
                View Charge Sheet
              </button>
            </aside>

            {/* Right: Independent Human Judgment Form */}
            <section className="card human-judgment-card stack">
              <div>
                <span className="section-kicker">Stage 4 · Final Decision</span>
                <h3 id="human-judgment-heading">Your judgment</h3>
                <p className="muted small">
                  Your decision is stored separately from all AI rulings and never alters any agent output.
                </p>
              </div>

              {!judgesSettled ? (
                <p className="muted">
                  Record your judgment once the judge deliberation stage finishes (completed or partial).
                </p>
              ) : (
                <form onSubmit={handleSaveJudgment} className="stack">
                  <fieldset className="verdict-fieldset">
                    <legend>Select your personal judgment</legend>
                    {(["JUSTIFIED", "NOT JUSTIFIED", "UNDECIDED"] as HumanVerdict[]).map((choice) => (
                      <label key={choice} className="radio-pill">
                        <input
                          type="radio"
                          name="human-verdict"
                          value={choice}
                          checked={humanVerdict === choice}
                          onChange={() => setHumanVerdict(choice)}
                        />
                        <span>{choice}</span>
                      </label>
                    ))}
                  </fieldset>
                  <p className="micro-meta">
                    <strong>JUSTIFIED:</strong> The decision was reasonable given what was known ·{" "}
                    <strong>NOT JUSTIFIED:</strong> It went too far or lacked sufficient basis ·{" "}
                    <strong>UNDECIDED:</strong> More evidence or reflection is needed.
                  </p>

                  <div className="field">
                    <label htmlFor="human-reasoning">Your reasoning (optional)</label>
                    <textarea
                      id="human-reasoning"
                      rows={5}
                      value={humanReasoning}
                      onChange={(e) => setHumanReasoning(e.target.value)}
                      placeholder="Explain which facts, principles, or doubts weighed most heavily in your judgment..."
                    />
                  </div>

                  {judgmentSavedMsg && (
                    <div className="alert alert-info" role="status">
                      {judgmentSavedMsg}
                    </div>
                  )}

                  <div className="row-between">
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => goToStep("compare")}
                    >
                      ← Back to Compare &amp; Weigh
                    </button>
                    <button type="submit" className="btn btn-primary" disabled={savingJudgment}>
                      {savingJudgment ? "Saving judgment..." : "Save your judgment"}
                    </button>
                  </div>
                </form>
              )}
            </section>
          </div>
        </section>
      )}
    </div>
  );
}
