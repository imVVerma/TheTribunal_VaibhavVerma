import { FormEvent, useEffect, useState } from "react";
import { api, ApiError } from "../api/client";
import type {
  AdvocateOutputData,
  AgentRunOut,
  HumanVerdict,
  JudgeOutputData,
  RoleRunStatus,
  SessionAuditOut,
  SessionDetailOut,
} from "../types/tribunal";

interface SessionDetailViewProps {
  session: SessionDetailOut;
  onSessionUpdated: (updated: SessionDetailOut) => void;
  onBackToSessions: () => void;
}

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

function formatModeLabel(mode: string): string {
  return mode === "MULTI_MODEL_ROOM" ? "Multi-Model Room" : "Single-Model Courtroom";
}

function formatSessionStatus(status: string): string {
  switch (status) {
    case "COMPLETED":
      return "Completed";
    case "PARTIAL":
      return "Partial";
    case "BLOCKED_ADVOCATES":
      return "Blocked";
    case "FAILED":
      return "Failed";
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
  const [tab, setTab] = useState<"rulings" | "advocates" | "audit">("rulings");
  const [expandedAdvocates, setExpandedAdvocates] = useState<Record<string, boolean>>({});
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

  useEffect(() => {
    setHumanVerdict(session.human_judgment?.verdict ?? "UNDECIDED");
    setHumanReasoning(session.human_judgment?.reasoning ?? "");
  }, [session.id, session.human_judgment?.verdict, session.human_judgment?.reasoning]);

  useEffect(() => {
    if (tab !== "audit") return;
    setAuditError(null);
    api
      .getSessionAudit(session.id)
      .then(setAudit)
      .catch((err) =>
        setAuditError(err instanceof ApiError ? err.message : "Failed to load audit trail.")
      );
  }, [tab, session.id, session.status, session.updated_at]);

  const advocates = session.agent_runs.filter((r) => r.role_type === "ADVOCATE");
  const judges = session.agent_runs.filter((r) => r.role_type === "JUDGE");
  const advocatesCompleted = advocates.filter((a) => a.status === "COMPLETED").length;
  const judgesCompleted = judges.filter((j) => j.status === "COMPLETED").length;
  const advocatesPassed = advocates.length === 4 && advocatesCompleted === 4;
  const judgesSettled =
    session.status === "COMPLETED" ||
    session.status === "PARTIAL" ||
    session.status === "FAILED";

  const summaryLine = [
    `${advocatesCompleted}/4 advocates validated`,
    `${judgesCompleted}/3 independent rulings ready`,
    session.human_judgment ? `Your judgment: ${session.human_judgment.verdict}` : "Judgment pending",
  ].join(" · ");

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
          <span className="breadcrumb-current">
            {session.case_title || session.case_snapshot?.title}
          </span>
        </nav>

        <div className="workspace-header-row">
          <div>
            <div className="workspace-title-line">
              <h2 id="session-title-heading">
                {session.case_title || session.case_snapshot?.title}
              </h2>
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
              {formatModeLabel(session.mode)} · {session.case_code || session.case_snapshot?.case_id} v{session.case_version} · {summaryLine}
            </p>
          </div>
        </div>
      </div>

      <section className="card workspace-card stack" aria-labelledby="session-title-heading">
        <div className="central-question-callout">
          <span className="section-kicker">Central Question</span>
          <p className="case-question">{session.case_snapshot?.central_question}</p>
        </div>

        <div className="tab-row" role="tablist" aria-label="Session view tabs">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "rulings"}
            className={`btn btn-tab ${tab === "rulings" ? "is-active" : ""}`}
            onClick={() => setTab("rulings")}
          >
            Rulings &amp; Judgment
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "advocates"}
            className={`btn btn-tab ${tab === "advocates" ? "is-active" : ""}`}
            onClick={() => setTab("advocates")}
          >
            Advocate Briefs ({advocates.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "audit"}
            className={`btn btn-tab ${tab === "audit" ? "is-active" : ""}`}
            onClick={() => setTab("audit")}
          >
            Audit Trail
          </button>
        </div>

        {actionError && (
          <div className="alert alert-error" role="alert">
            {actionError}
          </div>
        )}

        {session.status === "BLOCKED_ADVOCATES" && (
          <div className="alert alert-error" role="alert">
            <strong>Judge stage blocked:</strong> All four advocate briefs must pass validation before judges begin. Open <strong>Advocate Briefs</strong> to retry any failed or invalid role.
          </div>
        )}

        {session.status === "PARTIAL" && (
          <div className="notice" role="status">
            <strong>Partial session:</strong> One or more judges failed or returned invalid output. Valid judge rulings are displayed alongside the failed judge card—no missing verdict is synthesized.
          </div>
        )}
      </section>

      {tab === "rulings" && (
        <div className="stack-lg">
          <section className="stack" aria-labelledby="judges-heading">
            <div>
              <h3 id="judges-heading">Independent judge rulings</h3>
              <p className="muted small">
                Each judge ruled independently without seeing any other judge&apos;s verdict. Rulings are never averaged or combined.
              </p>
            </div>

            <div className="judges-grid">
              {judges.map((run) => {
                const output = run.status === "COMPLETED" && isJudgeOutput(run.output) ? run.output : null;
                const canRetry =
                  advocatesPassed && (run.status === "FAILED" || run.status === "INVALID_OUTPUT");
                return (
                  <article key={run.id} className="card stack">
                    <div className="row-between">
                      <div>
                        <span className="section-kicker">{run.role_key.replace("_", " ")}</span>
                        <h3>{run.display_name}</h3>
                      </div>
                      <span className={`status-pill status-${run.status.toLowerCase()}`}>
                        <span aria-hidden="true">{STATUS_ICON[run.status]}</span> {STATUS_LABEL[run.status]}
                      </span>
                    </div>

                    <p className="small muted">
                      Model: <code>{run.assigned_model}</code>
                    </p>

                    {output ? (
                      <div className="stack-sm">
                        <div className="verdict-box" aria-label={`Verdict: ${output.verdict}`}>
                          <span className="small muted">Independent verdict</span>
                          <strong>{output.verdict}</strong>
                        </div>
                        <p>
                          <strong>Main principle:</strong> {output.main_principle}
                        </p>
                        <div>
                          <strong>Reasons grounded in facts:</strong>
                          <ul className="plain-list">
                            {output.reasons.map((reason, idx) => (
                              <li key={idx}>{reason}</li>
                            ))}
                          </ul>
                        </div>
                        <p>
                          <strong>Strongest objection:</strong> {output.strongest_objection}
                        </p>
                        <p>
                          <strong>Answer to objection:</strong> {output.strongest_objection_answer}
                        </p>
                        <p>
                          <strong>Doubt that could flip verdict:</strong> {output.doubt}
                        </p>
                      </div>
                    ) : (
                      <div className="subpanel">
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
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={busyRole === run.role_key}
                            onClick={() => handleRetry(run.role_key)}
                          >
                            {busyRole === run.role_key ? "Retrying..." : "Retry judge"}
                          </button>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>

          <section className="card human-judgment-card stack" aria-labelledby="human-judgment-heading">
            <div>
              <span className="section-kicker">Final Decision</span>
              <h3 id="human-judgment-heading">Your judgment</h3>
              <p className="muted small">
                The final decision remains yours alone and is stored separately from all AI rulings.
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

                <div className="field">
                  <label htmlFor="human-reasoning">Your reasoning (optional)</label>
                  <textarea
                    id="human-reasoning"
                    rows={3}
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

                <div className="btn-row">
                  <button type="submit" className="btn btn-primary" disabled={savingJudgment}>
                    {savingJudgment ? "Saving judgment..." : "Save your judgment"}
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}

      {tab === "advocates" && (
        <section className="stack" aria-labelledby="advocates-heading">
          <div>
            <h3 id="advocates-heading">Isolated advocate briefs</h3>
            <p className="muted small">
              Each advocate received only the charge sheet and its own profile, never another advocate&apos;s draft.
            </p>
          </div>

          <div className="grid-cards">
            {advocates.map((run) => {
              const output = run.status === "COMPLETED" && isAdvocateOutput(run.output) ? run.output : null;
              const canRetry = run.status === "FAILED" || run.status === "INVALID_OUTPUT";
              const isExpanded = Boolean(expandedAdvocates[run.role_key]);

              return (
                <article key={run.id} className="card stack">
                  <div className="row-between">
                    <div>
                      <span className="section-kicker">{run.role_key.replace("_", " ")}</span>
                      <h3>{run.display_name}</h3>
                    </div>
                    <span className={`status-pill status-${run.status.toLowerCase()}`}>
                      <span aria-hidden="true">{STATUS_ICON[run.status]}</span> {STATUS_LABEL[run.status]}
                    </span>
                  </div>

                  <p className="small muted">
                    Model: <code>{run.assigned_model}</code>
                  </p>

                  {output ? (
                    <div className="stack-sm">
                      <p>
                        <strong>Position:</strong> {output.position}
                      </p>

                      {isExpanded && (
                        <div className="stack-sm brief-expanded">
                          <div>
                            <strong>Argument points:</strong>
                            <ul className="plain-list">
                              {output.argument.map((pt, idx) => (
                                <li key={idx}>{pt}</li>
                              ))}
                            </ul>
                          </div>
                          <p>
                            <strong>Strongest point against:</strong> {output.strongest_point_against}
                          </p>
                          <p>
                            <strong>Answer:</strong> {output.strongest_point_answer}
                          </p>
                          <p>
                            <strong>Doubt:</strong> {output.doubt}
                          </p>
                          <p>
                            <strong>Closing:</strong> {output.closing}
                          </p>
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
                    <div className="subpanel">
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
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={busyRole === run.role_key}
                          onClick={() => handleRetry(run.role_key)}
                        >
                          {busyRole === run.role_key ? "Retrying..." : "Retry advocate"}
                        </button>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}

      {tab === "audit" && (
        <section className="card stack" aria-labelledby="audit-heading">
          <div>
            <h3 id="audit-heading">Session audit trail</h3>
            <p className="muted small">
              Technical execution record for verification, retry history, and usage tracking.
            </p>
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
                    <strong>Reported cost:</strong> ${audit.usage_totals.total_cost_usd.toFixed(6)} (
                    {audit.usage_totals.attempts_with_unavailable_cost} attempts with unavailable cost)
                  </p>
                  <p>
                    <strong>Cumulative latency:</strong> {audit.usage_totals.total_latency_ms} ms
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
    </div>
  );
}
