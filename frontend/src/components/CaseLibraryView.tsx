import { useEffect, useState } from "react";
import { api, ApiError } from "../api/client";
import {
  ROLE_KEYS_ORDERED,
  type AdvocateProfileSet,
  type CaseValidationReport,
  type ChargeSheet,
  type CourtroomMode,
  type JudgeProfileSet,
  type ModelCatalogueOut,
  type SessionDetailOut,
  type UserPublic,
} from "../types/tribunal";

interface CaseLibraryViewProps {
  cases: ChargeSheet[];
  loading: boolean;
  loadError: string | null;
  user: UserPublic | null;
  catalogue: ModelCatalogueOut | null;
  selectedCaseId: string | null;
  onSelectCaseId: (caseId: string | null) => void;
  onEditCase: (caseItem: ChargeSheet) => void;
  onCasesChanged: () => Promise<void>;
  onRequireAuth: () => void;
  onSessionStarted: (session: SessionDetailOut) => void;
}

type ChargeSheetTab = "overview" | "facts" | "claims" | "boundary";
type CaseFilterType = "ALL" | "PREPARED" | "CUSTOM";

const ROLE_LABELS: Record<string, string> = {
  advocate_1: "Advocate 1",
  advocate_2: "Advocate 2",
  advocate_3: "Advocate 3",
  advocate_4: "Advocate 4",
  judge_1: "Judge A (Duty & Right)",
  judge_2: "Judge B (Harm & Liberty)",
  judge_3: "Judge C (Power & Responsibility)",
};

export function CaseLibraryView({
  cases,
  loading,
  loadError,
  user,
  catalogue,
  selectedCaseId,
  onSelectCaseId,
  onEditCase,
  onCasesChanged,
  onRequireAuth,
  onSessionStarted,
}: CaseLibraryViewProps) {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<CaseFilterType>("ALL");
  const [activeTab, setActiveTab] = useState<ChargeSheetTab>("overview");

  const [advocates, setAdvocates] = useState<AdvocateProfileSet | null>(null);
  const [judges, setJudges] = useState<JudgeProfileSet | null>(null);
  const [chargeConfirmed, setChargeConfirmed] = useState(false);

  const [mode, setMode] = useState<CourtroomMode>("SINGLE_MODEL_COURTROOM");
  const [singleModelId, setSingleModelId] = useState<string>("");
  const [multiAssignments, setMultiAssignments] = useState<Record<string, string>>({});

  const [validationReport, setValidationReport] = useState<CaseValidationReport | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!busy) {
      setElapsedSeconds(0);
      return;
    }
    const timer = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [busy]);

  const selectedCase = selectedCaseId
    ? cases.find((c) => c.case_id === selectedCaseId) ?? null
    : null;

  const filteredCases = cases.filter((item) => {
    if (typeFilter === "PREPARED" && item.case_type !== "PREPARED") return false;
    if (typeFilter === "CUSTOM" && item.case_type === "PREPARED") return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.case_id.toLowerCase().includes(q) ||
      item.central_question.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q)
    );
  });

  useEffect(() => {
    if (!selectedCase) return;
    setActiveTab("overview");
    setChargeConfirmed(false);
    setValidationReport(null);
    setActionError(null);
    api
      .getCaseAdvocates(selectedCase.case_id)
      .then(setAdvocates)
      .catch(() => setAdvocates(null));
    api
      .getDefaultJudges()
      .then(setJudges)
      .catch(() => setJudges(null));
  }, [selectedCase?.case_id]);

  useEffect(() => {
    if (!catalogue) return;
    const available = catalogue.models.filter((m) => m.available);
    if (!singleModelId && available.length > 0) {
      setSingleModelId(available[0].id);
    }
    if (Object.keys(multiAssignments).length === 0 && available.length >= 7) {
      const defaults: Record<string, string> = {};
      ROLE_KEYS_ORDERED.forEach((roleKey, idx) => {
        defaults[roleKey] = available[idx].id;
      });
      setMultiAssignments(defaults);
    }
  }, [catalogue]);

  const multiDistinctCount = new Set(Object.values(multiAssignments).filter(Boolean)).size;
  const multiHasDuplicates =
    mode === "MULTI_MODEL_ROOM" &&
    (ROLE_KEYS_ORDERED.some((k) => !multiAssignments[k]) || multiDistinctCount !== 7);

  async function handleDuplicateAndEdit(caseId: string) {
    if (!user) {
      onRequireAuth();
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      const copy = await api.duplicateCase(caseId);
      await onCasesChanged();
      onEditCase(copy);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Failed to duplicate case.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteCase(caseId: string) {
    if (!user) {
      onRequireAuth();
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      await api.deleteCase(caseId);
      setConfirmDeleteId(null);
      if (selectedCaseId === caseId) {
        onSelectCaseId(null);
      }
      await onCasesChanged();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Failed to delete case.");
      setConfirmDeleteId(null);
    } finally {
      setBusy(false);
    }
  }

  async function handleValidateAndConfirmCase() {
    if (!selectedCase) return;
    if (!user) {
      onRequireAuth();
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      const report = await api.validateCase(selectedCase.case_id, true);
      setValidationReport(report);
      await onCasesChanged();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Validation failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleStartSession() {
    if (!selectedCase) return;
    if (!user) {
      onRequireAuth();
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      const created = await api.createSession({
        case_id: selectedCase.case_id,
        mode,
        single_model_id: mode === "SINGLE_MODEL_COURTROOM" ? singleModelId : undefined,
        model_assignments: mode === "MULTI_MODEL_ROOM" ? multiAssignments : undefined,
      });
      const started = await api.startSession(created.id);
      onSessionStarted(started);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Failed to start Tribunal session.");
    } finally {
      setBusy(false);
    }
  }

  const availableModels = catalogue?.models.filter((m) => m.available) ?? [];
  const multiRoomBlocked = !catalogue?.multi_model_room_available;

  // Step 1: Case Library view
  if (!selectedCase) {
    return (
      <section className="card stack" aria-labelledby="library-heading">
        <div>
          <h2 id="library-heading">Case Library</h2>
          <p className="muted">
            Choose a curated case or your custom draft to open in the deliberation workspace.
          </p>
        </div>

        <div className="filter-toolbar" role="search" aria-label="Filter cases">
          <div className="filter-search-row">
            <label htmlFor="case-search" className="sr-only">
              Search cases
            </label>
            <input
              id="case-search"
              type="search"
              placeholder="Search cases by title, ID, category, or central question..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setSearch("")}
              >
                Clear
              </button>
            )}
          </div>

          <div className="row-between filter-meta-row">
            <div className="tab-row" role="group" aria-label="Case type filter">
              {(
                [
                  { key: "ALL", label: "All cases" },
                  { key: "PREPARED", label: "Prepared" },
                  { key: "CUSTOM", label: "My Custom / Copies" },
                ] as { key: CaseFilterType; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  aria-pressed={typeFilter === opt.key}
                  className={`btn btn-tab ${typeFilter === opt.key ? "is-active" : ""}`}
                  onClick={() => setTypeFilter(opt.key)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <span className="small muted">
              Showing {filteredCases.length} of {cases.length} cases
            </span>
          </div>
        </div>

        {loading && <p>Loading cases...</p>}
        {loadError && (
          <div className="alert alert-error" role="alert">
            {loadError}
          </div>
        )}
        {actionError && (
          <div className="alert alert-error" role="alert">
            {actionError}
          </div>
        )}

        {!loading && filteredCases.length === 0 && (
          <p className="muted">No cases match your current search or filter.</p>
        )}

        <div className="grid-cards">
          {filteredCases.map((item) => {
            const isBase = item.case_type === "PREPARED";
            const isConfirmingDelete = confirmDeleteId === item.case_id;
            return (
              <article
                key={item.case_id}
                className={`case-summary-card ${isBase ? "is-base-case" : ""}`}
              >
                <div className="badge-row">
                  <span className="badge">{item.case_id}</span>
                  <span className={`badge ${isBase ? "badge-base" : ""}`}>
                    {isBase ? "Base case" : item.case_type === "CUSTOMIZED_COPY" ? "Custom copy" : "Custom case"}
                  </span>
                  {item.is_confirmed === false ? (
                    <span className="badge badge-warn">Draft</span>
                  ) : !isBase ? (
                    <span className="badge badge-ok">Ready</span>
                  ) : null}
                </div>
                <h3>{item.title}</h3>
                <p className="case-question">{item.central_question}</p>
                <p className="muted small case-summary-text">{item.summary}</p>
                <div className="btn-row card-actions">
                  {isConfirmingDelete ? (
                    <>
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        disabled={busy}
                        onClick={() => void handleDeleteCase(item.case_id)}
                      >
                        Confirm delete
                      </button>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={busy}
                        onClick={() => setConfirmDeleteId(null)}
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => onSelectCaseId(item.case_id)}
                      >
                        Open workspace →
                      </button>
                      {isBase ? (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={busy}
                          title="Make an editable personal copy (original stays unchanged)"
                          onClick={() => void handleDuplicateAndEdit(item.case_id)}
                        >
                          Make copy
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={busy}
                            onClick={() => onEditCase(item)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger-outline btn-sm"
                            disabled={busy}
                            onClick={() => setConfirmDeleteId(item.case_id)}
                          >
                            Delete
                          </button>
                        </>
                      )}
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>
    );
  }

  // Step 2: Focused Single-Case Workspace (2-column: Charge Sheet left, Launch Panel right)
  const isBaseCase = selectedCase.case_type === "PREPARED";
  const advocateKeys = ROLE_KEYS_ORDERED.filter((k) => k.startsWith("advocate_"));
  const judgeKeys = ROLE_KEYS_ORDERED.filter((k) => k.startsWith("judge_"));

  return (
    <div className="workspace-shell">
      <div className="workspace-topbar">
        <nav aria-label="Breadcrumb" className="breadcrumb">
          <button
            type="button"
            className="breadcrumb-link"
            onClick={() => onSelectCaseId(null)}
          >
            Cases
          </button>
          <span className="breadcrumb-sep" aria-hidden="true">
            /
          </span>
          <span className="breadcrumb-current">{selectedCase.title}</span>
        </nav>

        <div className="workspace-header-row">
          <div>
            <div className="workspace-title-line">
              <h2 id="charge-sheet-heading">{selectedCase.title}</h2>
              {isBaseCase ? (
                <span className="badge badge-base">Base case</span>
              ) : selectedCase.is_confirmed === false ? (
                <span className="badge badge-warn">Draft</span>
              ) : (
                <span className="badge badge-ok">Ready</span>
              )}
            </div>
            <p className="workspace-meta">
              {selectedCase.case_id} · v{selectedCase.version} · {selectedCase.category}
            </p>
          </div>
        </div>
      </div>

      {validationReport && (
        <div
          className={`alert ${validationReport.valid ? "alert-info" : "alert-error"}`}
          role="status"
        >
          <strong>
            {validationReport.valid
              ? "Structural validation passed."
              : "Structural validation found issues:"}
          </strong>
          {validationReport.errors.length > 0 && (
            <ul>
              {validationReport.errors.map((err) => (
                <li key={err}>{err}</li>
              ))}
            </ul>
          )}
          {validationReport.warnings.length > 0 && (
            <ul>
              {validationReport.warnings.map((w) => (
                <li key={w}>Warning: {w}</li>
              ))}
            </ul>
          )}
          <p className="small">{validationReport.disclaimer}</p>
        </div>
      )}

      <div className="workspace-grid">
        {/* Left: Charge Sheet Reader */}
        <section className="card workspace-card stack" aria-labelledby="charge-sheet-heading">
          <div className="central-question-callout">
            <span className="section-kicker">Central Question</span>
            <p className="case-question">{selectedCase.central_question}</p>
          </div>

          <div className="tab-row" role="tablist" aria-label="Charge sheet sections">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "overview"}
              className={`btn btn-tab ${activeTab === "overview" ? "is-active" : ""}`}
              onClick={() => setActiveTab("overview")}
            >
              Overview
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "facts"}
              className={`btn btn-tab ${activeTab === "facts" ? "is-active" : ""}`}
              onClick={() => setActiveTab("facts")}
            >
              Agreed Facts ({selectedCase.agreed_facts.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "claims"}
              className={`btn btn-tab ${activeTab === "claims" ? "is-active" : ""}`}
              onClick={() => setActiveTab("claims")}
            >
              Disputed Claims ({selectedCase.disputed_claims.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "boundary"}
              className={`btn btn-tab ${activeTab === "boundary" ? "is-active" : ""}`}
              onClick={() => setActiveTab("boundary")}
            >
              Evidence &amp; Questions ({selectedCase.deliberation_questions.length})
            </button>
          </div>

          <div className="subpanel" role="tabpanel">
            {activeTab === "overview" && (
              <div className="stack-sm">
                <p>
                  <strong>Decision-maker:</strong> {selectedCase.decision_maker}
                </p>
                <p>
                  <strong>Charge / action under review:</strong> {selectedCase.charge_or_action}
                </p>
                <p>
                  <strong>Background:</strong> {selectedCase.background}
                </p>
                <p className="small muted">
                  <strong>Source:</strong> {selectedCase.source}
                </p>
              </div>
            )}

            {activeTab === "facts" && (
              <div className="subpanel-facts-inner">
                <h3>Agreed facts (established for this case)</h3>
                <ul className="plain-list">
                  {selectedCase.agreed_facts.map((fact) => (
                    <li key={fact.id}>{fact.text}</li>
                  ))}
                </ul>
              </div>
            )}

            {activeTab === "claims" && (
              <div className="subpanel-claims-inner">
                <h3>Disputed claims (open to challenge)</h3>
                {selectedCase.disputed_claims.length === 0 ? (
                  <p className="muted">No disputed claims recorded.</p>
                ) : (
                  <ul className="plain-list">
                    {selectedCase.disputed_claims.map((claim) => (
                      <li key={claim.id}>
                        <strong>{claim.topic}:</strong> {claim.text}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {activeTab === "boundary" && (
              <div className="stack">
                <div>
                  <h3>Allowed evidence sources</h3>
                  <ul className="plain-list">
                    {selectedCase.evidence_boundary.allowed_sources.map((src) => (
                      <li key={src}>{src}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3>Explicitly excluded</h3>
                  <ul className="plain-list">
                    {selectedCase.evidence_boundary.exclusions.map((exc) => (
                      <li key={exc}>{exc}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3>Deliberation questions</h3>
                  <ul className="plain-list">
                    {selectedCase.deliberation_questions.map((q) => (
                      <li key={q.topic}>
                        <strong>{q.topic}:</strong> {q.question}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Right: Sticky Launch Panel */}
        <aside className="card launch-panel stack" aria-labelledby="mode-heading">
          <div>
            <span className="section-kicker">Courtroom</span>
            <h3 id="mode-heading">Run deliberation</h3>
          </div>

          <div className="mode-stack">
            <label
              className={`mode-card compact ${mode === "SINGLE_MODEL_COURTROOM" ? "is-selected" : ""}`}
            >
              <input
                type="radio"
                name="courtroom-mode"
                value="SINGLE_MODEL_COURTROOM"
                checked={mode === "SINGLE_MODEL_COURTROOM"}
                onChange={() => setMode("SINGLE_MODEL_COURTROOM")}
              />
              <div>
                <strong>Single-Model Courtroom</strong>
                <p className="small muted">One model runs 7 separate role calls.</p>
              </div>
            </label>

            <label
              className={`mode-card compact ${mode === "MULTI_MODEL_ROOM" ? "is-selected" : ""} ${
                multiRoomBlocked ? "is-disabled" : ""
              }`}
            >
              <input
                type="radio"
                name="courtroom-mode"
                value="MULTI_MODEL_ROOM"
                checked={mode === "MULTI_MODEL_ROOM"}
                disabled={multiRoomBlocked}
                onChange={() => setMode("MULTI_MODEL_ROOM")}
              />
              <div className="mode-card-body">
                <div className="mode-card-title-row">
                  <strong>Multi-Model Room</strong>
                  {multiRoomBlocked && <span className="badge">Needs 7 models</span>}
                </div>
                <p className="small muted">7 distinct models—one per role.</p>
              </div>
            </label>
          </div>

          {mode === "SINGLE_MODEL_COURTROOM" ? (
            <div className="field">
              <label htmlFor="single-model-select">Model</label>
              <select
                id="single-model-select"
                value={singleModelId}
                onChange={(e) => setSingleModelId(e.target.value)}
              >
                {availableModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.display_name} ({m.id})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="stack">
              <div className="role-group">
                <span className="role-group-label">Advocates (4)</span>
                {advocateKeys.map((roleKey) => {
                  const adv = advocates?.advocates.find((a) => a.role_key === roleKey);
                  const label = adv ? `${adv.display_name} (${adv.side})` : ROLE_LABELS[roleKey];
                  return (
                    <div key={roleKey} className="field">
                      <label htmlFor={`model-${roleKey}`} className="small">
                        {label}
                      </label>
                      <select
                        id={`model-${roleKey}`}
                        value={multiAssignments[roleKey] ?? ""}
                        onChange={(e) =>
                          setMultiAssignments((prev) => ({
                            ...prev,
                            [roleKey]: e.target.value,
                          }))
                        }
                      >
                        {availableModels.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.display_name}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </div>

              <div className="role-group">
                <span className="role-group-label">Judges (3)</span>
                {judgeKeys.map((roleKey) => {
                  const jdg = judges?.judges.find((j) => j.role_key === roleKey);
                  const label = jdg ? jdg.display_name : ROLE_LABELS[roleKey];
                  return (
                    <div key={roleKey} className="field">
                      <label htmlFor={`model-${roleKey}`} className="small">
                        {label}
                      </label>
                      <select
                        id={`model-${roleKey}`}
                        value={multiAssignments[roleKey] ?? ""}
                        onChange={(e) =>
                          setMultiAssignments((prev) => ({
                            ...prev,
                            [roleKey]: e.target.value,
                          }))
                        }
                      >
                        {availableModels.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.display_name}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </div>

              {multiHasDuplicates && (
                <div className="alert alert-error small" role="alert">
                  Assign a unique model to each of the 7 roles.
                </div>
              )}
            </div>
          )}

          {actionError && (
            <div className="alert alert-error small" role="alert">
              {actionError}
            </div>
          )}

          <div className="launch-footer">
            <p className="launch-note">
              The Tribunal reasons strictly from the submitted charge sheet—validation checks
              structure, not factual truth.
            </p>

            <label className="checkbox-row launch-checkbox">
              <input
                type="checkbox"
                checked={chargeConfirmed}
                onChange={(e) => setChargeConfirmed(e.target.checked)}
              />
              <span>I have reviewed the charge sheet and evidence boundary.</span>
            </label>

            {!isBaseCase && selectedCase.is_confirmed === false ? (
              <button
                type="button"
                className="btn btn-primary btn-block"
                onClick={handleValidateAndConfirmCase}
                disabled={busy}
              >
                {busy ? "Validating..." : "Validate & confirm draft"}
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-primary btn-block"
                disabled={
                  busy ||
                  !chargeConfirmed ||
                  (mode === "MULTI_MODEL_ROOM" && (multiRoomBlocked || multiHasDuplicates))
                }
                onClick={handleStartSession}
              >
                {busy
                  ? `Running deliberation (${elapsedSeconds}s)...`
                  : !user
                    ? "Log in to start"
                    : "Start Tribunal →"}
              </button>
            )}

            {busy ? (
              <p className="launch-hint">
                Running 4 advocates → quality check → 3 independent judges. Live models may take 15–60s.
              </p>
            ) : selectedCase.is_confirmed === false ? (
              <p className="launch-hint">Confirm this draft passes structural checks to run.</p>
            ) : !chargeConfirmed ? (
              <p className="launch-hint">Confirm you&apos;ve reviewed the charge sheet to start.</p>
            ) : null}
          </div>
        </aside>
      </div>
    </div>
  );
}
