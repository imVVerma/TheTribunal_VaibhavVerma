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
  onCasesChanged: () => Promise<void>;
  onRequireAuth: () => void;
  onSessionStarted: (session: SessionDetailOut) => void;
}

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
  onCasesChanged,
  onRequireAuth,
  onSessionStarted,
}: CaseLibraryViewProps) {
  const [search, setSearch] = useState("");
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);
  const [advocates, setAdvocates] = useState<AdvocateProfileSet | null>(null);
  const [judges, setJudges] = useState<JudgeProfileSet | null>(null);
  const [chargeConfirmed, setChargeConfirmed] = useState(false);

  const [mode, setMode] = useState<CourtroomMode>("SINGLE_MODEL_COURTROOM");
  const [singleModelId, setSingleModelId] = useState<string>("");
  const [multiAssignments, setMultiAssignments] = useState<Record<string, string>>({});

  const [validationReport, setValidationReport] = useState<CaseValidationReport | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const filteredCases = cases.filter((item) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.case_id.toLowerCase().includes(q) ||
      item.central_question.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q)
    );
  });

  const selectedCase =
    cases.find((c) => c.case_id === selectedCaseId) ?? filteredCases[0] ?? null;

  useEffect(() => {
    if (!selectedCase) return;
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

  async function handleDuplicate() {
    if (!selectedCase) return;
    if (!user) {
      onRequireAuth();
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      const copy = await api.duplicateCase(selectedCase.case_id);
      await onCasesChanged();
      setSelectedCaseId(copy.case_id);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "Failed to duplicate case.");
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

  return (
    <div className="stack-lg">
      <section className="card" aria-labelledby="library-heading">
        <div className="row-between">
          <div>
            <h2 id="library-heading">Case Library</h2>
            <p className="muted">
              Explore curated cases or your own custom charge sheets before launching a Tribunal session.
            </p>
          </div>
          <div className="field-inline">
            <label htmlFor="case-search">Filter cases</label>
            <input
              id="case-search"
              type="search"
              placeholder="Search title, ID, question..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {loading && <p>Loading cases...</p>}
        {loadError && (
          <div className="alert alert-error" role="alert">
            {loadError}
          </div>
        )}

        <div className="grid-cards">
          {filteredCases.map((item) => {
            const isSelected = selectedCase?.case_id === item.case_id;
            return (
              <article
                key={item.case_id}
                className={`case-summary-card ${isSelected ? "is-selected" : ""}`}
              >
                <div className="badge-row">
                  <span className="badge">{item.case_id}</span>
                  <span className="badge">{item.case_type}</span>
                  {item.is_confirmed === false && (
                    <span className="badge badge-warn">Draft / Unconfirmed</span>
                  )}
                </div>
                <h3>{item.title}</h3>
                <p className="case-question">{item.central_question}</p>
                <p className="muted">{item.summary}</p>
                <p className="small">
                  <strong>Evidence boundary:</strong>{" "}
                  {item.evidence_boundary.allowed_sources.join(", ")}
                </p>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setSelectedCaseId(item.case_id)}
                >
                  {isSelected ? "Inspecting charge sheet" : "Inspect charge sheet"}
                </button>
              </article>
            );
          })}
        </div>
      </section>

      {selectedCase && (
        <section className="card stack" aria-labelledby="charge-sheet-heading">
          <div className="row-between">
            <div>
              <div className="badge-row">
                <span className="badge">
                  {selectedCase.case_id} · v{selectedCase.version}
                </span>
                <span className="badge">{selectedCase.category}</span>
              </div>
              <h2 id="charge-sheet-heading">{selectedCase.title}</h2>
            </div>
            <div className="btn-row">
              <button type="button" className="btn btn-secondary" onClick={handleDuplicate} disabled={busy}>
                Customize a copy
              </button>
              {selectedCase.case_type !== "PREPARED" && !selectedCase.is_confirmed && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleValidateAndConfirmCase}
                  disabled={busy}
                >
                  Validate &amp; confirm draft
                </button>
              )}
            </div>
          </div>

          <p className="muted small">
            Customizing a copy creates a separate private draft under your account without changing the canonical case.
          </p>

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

          <div className="charge-grid">
            <div className="subpanel">
              <h3>Central question &amp; action</h3>
              <p>
                <strong>Question:</strong> {selectedCase.central_question}
              </p>
              <p>
                <strong>Decision-maker:</strong> {selectedCase.decision_maker}
              </p>
              <p>
                <strong>Charge / action under review:</strong> {selectedCase.charge_or_action}
              </p>
              <p>
                <strong>Background:</strong> {selectedCase.background}
              </p>
            </div>

            <div className="subpanel">
              <h3>Evidence boundary</h3>
              <p>
                <strong>Allowed sources:</strong>
              </p>
              <ul className="plain-list">
                {selectedCase.evidence_boundary.allowed_sources.map((src) => (
                  <li key={src}>{src}</li>
                ))}
              </ul>
              <p>
                <strong>Explicitly excluded:</strong>
              </p>
              <ul className="plain-list">
                {selectedCase.evidence_boundary.exclusions.map((exc) => (
                  <li key={exc}>{exc}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="charge-grid">
            <div className="subpanel subpanel-facts">
              <h3>Agreed facts (established for this case)</h3>
              <ul className="plain-list">
                {selectedCase.agreed_facts.map((fact) => (
                  <li key={fact.id}>{fact.text}</li>
                ))}
              </ul>
            </div>

            <div className="subpanel subpanel-claims">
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
          </div>

          <div className="notice" role="note">
            Structural validation does not independently verify the truth of user-submitted facts.
            The Tribunal reasons strictly from the submitted case framing above.
          </div>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={chargeConfirmed}
              onChange={(e) => setChargeConfirmed(e.target.checked)}
            />
            <span>I have reviewed the charge sheet, fact categories, and evidence boundary.</span>
          </label>

          <hr className="divider" />

          <section aria-labelledby="mode-heading" className="stack">
            <h3 id="mode-heading">Courtroom mode &amp; seven-role assignment</h3>
            <p className="muted">
              Both modes run the exact same charge sheet, role profiles, and validation rules. Neither mode is presented as automatically more accurate or neutral.
            </p>

            <div className="charge-grid">
              <label
                className={`mode-card ${mode === "SINGLE_MODEL_COURTROOM" ? "is-selected" : ""}`}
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
                  <p className="small muted">
                    One model identity runs seven separate role-specific calls (four advocates and three independent judges).
                  </p>
                </div>
              </label>

              <label
                className={`mode-card ${mode === "MULTI_MODEL_ROOM" ? "is-selected" : ""} ${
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
                <div>
                  <strong>Multi-Model Room</strong>
                  <p className="small muted">
                    Seven distinct model identities—one assigned per role. Models may come from fewer than seven providers.
                  </p>
                  {multiRoomBlocked && (
                    <p className="small error-text">{catalogue?.multi_model_room_reason}</p>
                  )}
                </div>
              </label>
            </div>

            {mode === "SINGLE_MODEL_COURTROOM" ? (
              <div className="field">
                <label htmlFor="single-model-select">Selected model for all 7 separate role calls</label>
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
                <div className="assignments-grid">
                  {ROLE_KEYS_ORDERED.map((roleKey) => {
                    const adv = advocates?.advocates.find((a) => a.role_key === roleKey);
                    const jdg = judges?.judges.find((j) => j.role_key === roleKey);
                    const label = adv
                      ? `${adv.display_name} (${adv.side})`
                      : jdg
                        ? jdg.display_name
                        : ROLE_LABELS[roleKey];
                    return (
                      <div key={roleKey} className="field">
                        <label htmlFor={`model-${roleKey}`}>{label}</label>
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
                              {m.display_name} ({m.id})
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                </div>
                {multiHasDuplicates && (
                  <div className="alert alert-error" role="alert">
                    Multi-Model Room requires seven distinct model identities. Assign a unique model to every role.
                  </div>
                )}
              </div>
            )}

            {actionError && (
              <div className="alert alert-error" role="alert">
                {actionError}
              </div>
            )}

            <div className="btn-row">
              <button
                type="button"
                className="btn btn-primary"
                disabled={
                  busy ||
                  !chargeConfirmed ||
                  selectedCase.is_confirmed === false ||
                  (mode === "MULTI_MODEL_ROOM" && (multiRoomBlocked || multiHasDuplicates))
                }
                onClick={handleStartSession}
              >
                {busy
                  ? "Running Tribunal deliberation..."
                  : !user
                    ? "Sign in to start Tribunal"
                    : selectedCase.is_confirmed === false
                      ? "Validate & confirm draft first"
                      : "Start Tribunal deliberation"}
              </button>
            </div>
          </section>
        </section>
      )}
    </div>
  );
}
