import { FormEvent, useEffect, useState } from "react";
import { api, ApiError } from "../api/client";
import type { ChargeSheet, UserPublic } from "../types/tribunal";

interface CaseBuilderViewProps {
  user: UserPublic | null;
  editingCase?: ChargeSheet | null;
  onCancelEdit?: () => void;
  onRequireAuth: () => void;
  onCaseSavedAndConfirmed: (saved: ChargeSheet) => Promise<void>;
}

function formatFacts(caseItem: ChargeSheet | null | undefined): string {
  if (!caseItem) return "";
  return caseItem.agreed_facts.map((f) => f.text).join("\n");
}

function formatClaims(caseItem: ChargeSheet | null | undefined): string {
  if (!caseItem) return "";
  return caseItem.disputed_claims
    .map((c) => (c.topic ? `${c.topic}: ${c.text}` : c.text))
    .join("\n");
}

function formatQuestions(caseItem: ChargeSheet | null | undefined): string {
  if (!caseItem) return "";
  return caseItem.deliberation_questions
    .map((q) => (q.topic ? `${q.topic}: ${q.question}` : q.question))
    .join("\n");
}

export function CaseBuilderView({
  user,
  editingCase = null,
  onCancelEdit,
  onRequireAuth,
  onCaseSavedAndConfirmed,
}: CaseBuilderViewProps) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Historical / Leadership Decision");
  const [decisionMaker, setDecisionMaker] = useState("");
  const [centralQuestion, setCentralQuestion] = useState("");
  const [summary, setSummary] = useState("");
  const [background, setBackground] = useState("");
  const [chargeOrAction, setChargeOrAction] = useState("");

  const [agreedFactsText, setAgreedFactsText] = useState("");
  const [disputedClaimsText, setDisputedClaimsText] = useState("");
  const [allowedSourcesText, setAllowedSourcesText] = useState("");
  const [exclusionsText, setExclusionsText] = useState("");
  const [questionsText, setQuestionsText] = useState("");
  const [referencesText, setReferencesText] = useState("");

  const [showPreview, setShowPreview] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    if (editingCase) {
      setTitle(editingCase.title);
      setCategory(editingCase.category);
      setDecisionMaker(editingCase.decision_maker);
      setCentralQuestion(editingCase.central_question);
      setSummary(editingCase.summary);
      setBackground(editingCase.background);
      setChargeOrAction(editingCase.charge_or_action);
      setAgreedFactsText(formatFacts(editingCase));
      setDisputedClaimsText(formatClaims(editingCase));
      setAllowedSourcesText(editingCase.evidence_boundary.allowed_sources.join("\n"));
      setExclusionsText(editingCase.evidence_boundary.exclusions.join("\n"));
      setQuestionsText(formatQuestions(editingCase));
      setReferencesText(editingCase.source_references.join("\n"));
    } else {
      setTitle("");
      setCategory("Historical / Leadership Decision");
      setDecisionMaker("");
      setCentralQuestion("");
      setSummary("");
      setBackground("");
      setChargeOrAction("");
      setAgreedFactsText("");
      setDisputedClaimsText("");
      setAllowedSourcesText("");
      setExclusionsText("");
      setQuestionsText("");
      setReferencesText("");
    }
  }, [editingCase]);

  if (!user) {
    return (
      <section className="card">
        <h2>{editingCase ? "Edit case draft" : "Create a case"}</h2>
        <p>Please sign in to create or edit a custom charge sheet.</p>
        <button type="button" className="btn btn-primary" onClick={onRequireAuth}>
          Go to Account / Sign in
        </button>
      </section>
    );
  }

  function parseLines(raw: string): string[] {
    return raw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  }

  const agreedFacts = parseLines(agreedFactsText).map((text, idx) => ({
    id: `fact-${idx + 1}`,
    text,
  }));

  const disputedClaims = parseLines(disputedClaimsText).map((line, idx) => {
    const colon = line.indexOf(":");
    if (colon > 1 && colon < 60) {
      return {
        id: `claim-${idx + 1}`,
        topic: line.slice(0, colon).trim(),
        text: line.slice(colon + 1).trim(),
      };
    }
    return { id: `claim-${idx + 1}`, topic: `Claim ${idx + 1}`, text: line };
  });

  const allowedSources = parseLines(allowedSourcesText);
  const exclusions = parseLines(exclusionsText);
  const deliberationQuestions = parseLines(questionsText).map((line, idx) => {
    const colon = line.indexOf(":");
    if (colon > 1 && colon < 40) {
      return { topic: line.slice(0, colon).trim(), question: line.slice(colon + 1).trim() };
    }
    return { topic: `Question ${idx + 1}`, question: line };
  });

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    const payload = {
      title,
      category,
      summary,
      source: editingCase?.source ?? "User-submitted framing",
      decision_maker: decisionMaker,
      central_question: centralQuestion,
      charge_or_action: chargeOrAction,
      background,
      agreed_facts: agreedFacts,
      disputed_claims: disputedClaims,
      evidence_boundary: {
        allowed_sources: allowedSources,
        exclusions,
        rules_for_using_evidence:
          editingCase?.evidence_boundary.rules_for_using_evidence.length
            ? editingCase.evidence_boundary.rules_for_using_evidence
            : ["Separate agreed facts from guesses or contested claims."],
      },
      deliberation_questions: deliberationQuestions,
      source_references: parseLines(referencesText),
    };

    try {
      const saved = editingCase
        ? await api.updateCase(editingCase.case_id, payload)
        : await api.createCase(payload);

      const validation = await api.validateCase(saved.case_id, true);
      if (!validation.valid) {
        setError(
          `Saved draft (${saved.case_id}), but validation failed: ${validation.errors.join("; ")}`
        );
        setSubmitting(false);
        return;
      }

      await onCaseSavedAndConfirmed({ ...saved, is_confirmed: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save case.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="card stack" aria-labelledby="builder-heading">
      <div className="row-between">
        <div>
          {editingCase && (
            <div className="badge-row">
              <span className="badge">Editing {editingCase.case_id}</span>
              <span className="badge">{editingCase.case_type}</span>
            </div>
          )}
          <h2 id="builder-heading">
            {editingCase ? `Edit draft: ${editingCase.title}` : "Create a custom case"}
          </h2>
          <p className="muted">
            {editingCase
              ? "Modify any section of your custom copy or draft below. Saving re-validates the charge sheet without changing any original prepared case."
              : "Build a structured charge sheet section by section. Agreed facts and disputed claims are stored separately."}
          </p>
        </div>
        {editingCase && onCancelEdit && (
          <button type="button" className="btn btn-secondary" onClick={onCancelEdit}>
            Cancel editing
          </button>
        )}
      </div>

      <div className="notice" role="note">
        Structural validation checks completeness only—it does not independently verify the factual truth of your submission.
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="stack-lg">
        <fieldset className="form-section">
          <legend>1. Case identity &amp; central question</legend>
          <div className="charge-grid">
            <div className="field">
              <label htmlFor="cb-title">Case title</label>
              <input
                id="cb-title"
                required
                minLength={3}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="cb-category">Category</label>
              <input
                id="cb-category"
                required
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="cb-decision-maker">Decision-maker / subject</label>
            <input
              id="cb-decision-maker"
              required
              minLength={2}
              value={decisionMaker}
              onChange={(e) => setDecisionMaker(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="cb-question">Central question for deliberation</label>
            <textarea
              id="cb-question"
              rows={2}
              required
              minLength={10}
              value={centralQuestion}
              onChange={(e) => setCentralQuestion(e.target.value)}
            />
          </div>
        </fieldset>

        <fieldset className="form-section">
          <legend>2. Summary, background &amp; action under review</legend>
          <div className="field">
            <label htmlFor="cb-summary">Short summary</label>
            <textarea
              id="cb-summary"
              rows={2}
              required
              minLength={10}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="cb-background">Background context</label>
            <textarea
              id="cb-background"
              rows={3}
              required
              minLength={10}
              value={background}
              onChange={(e) => setBackground(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="cb-action">Charge or action under review</label>
            <textarea
              id="cb-action"
              rows={3}
              required
              minLength={10}
              value={chargeOrAction}
              onChange={(e) => setChargeOrAction(e.target.value)}
            />
          </div>
        </fieldset>

        <fieldset className="form-section">
          <legend>3 &amp; 4. Agreed facts vs. Disputed claims</legend>
          <div className="charge-grid">
            <div className="field">
              <label htmlFor="cb-facts">Agreed facts (one per line)</label>
              <textarea
                id="cb-facts"
                rows={5}
                required
                placeholder="Fact 1&#10;Fact 2"
                value={agreedFactsText}
                onChange={(e) => setAgreedFactsText(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="cb-claims">Disputed claims (one per line, optional Topic: Claim)</label>
              <textarea
                id="cb-claims"
                rows={5}
                placeholder="Urgency: Delay would have caused irreversible loss."
                value={disputedClaimsText}
                onChange={(e) => setDisputedClaimsText(e.target.value)}
              />
            </div>
          </div>
        </fieldset>

        <fieldset className="form-section">
          <legend>5. Evidence boundary &amp; exclusions</legend>
          <div className="charge-grid">
            <div className="field">
              <label htmlFor="cb-allowed">Allowed sources (one per line)</label>
              <textarea
                id="cb-allowed"
                rows={3}
                required
                value={allowedSourcesText}
                onChange={(e) => setAllowedSourcesText(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="cb-excluded">Excluded sources / hindsight (one per line)</label>
              <textarea
                id="cb-excluded"
                rows={3}
                required
                value={exclusionsText}
                onChange={(e) => setExclusionsText(e.target.value)}
              />
            </div>
          </div>
        </fieldset>

        <fieldset className="form-section">
          <legend>6 &amp; 7. Deliberation questions &amp; source references</legend>
          <div className="charge-grid">
            <div className="field">
              <label htmlFor="cb-questions">Deliberation questions (one per line, optional Topic: Question)</label>
              <textarea
                id="cb-questions"
                rows={3}
                required
                value={questionsText}
                onChange={(e) => setQuestionsText(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="cb-refs">Optional source references (one per line)</label>
              <textarea
                id="cb-refs"
                rows={3}
                value={referencesText}
                onChange={(e) => setReferencesText(e.target.value)}
              />
            </div>
          </div>
        </fieldset>

        <div className="btn-row">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setShowPreview((v) => !v)}
          >
            {showPreview ? "Hide charge-sheet preview" : "Preview charge sheet"}
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting
              ? "Saving & validating..."
              : editingCase
                ? "Save changes & validate draft"
                : "Create, validate & confirm case"}
          </button>
        </div>
      </form>

      {showPreview && (
        <div className="subpanel" aria-label="Charge sheet preview">
          <h3>Charge-sheet preview</h3>
          <p>
            <strong>Title:</strong> {title || "(empty)"}
          </p>
          <p>
            <strong>Central question:</strong> {centralQuestion || "(empty)"}
          </p>
          <p>
            <strong>Agreed facts ({agreedFacts.length}):</strong>{" "}
            {agreedFacts.map((f) => f.text).join(" | ") || "None"}
          </p>
          <p>
            <strong>Disputed claims ({disputedClaims.length}):</strong>{" "}
            {disputedClaims.map((c) => `${c.topic}: ${c.text}`).join(" | ") || "None"}
          </p>
        </div>
      )}
    </section>
  );
}
