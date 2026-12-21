import { ChangeEvent, useEffect, useState } from "react";
import { api, ApiError } from "../api/client";
import {
  getChatGptDeepLink,
  getClaudeDeepLink,
  TRIBUNAL_CASE_PROMPT,
} from "../utils/casePrompt";
import type {
  AdvocateProfile,
  ChargeSheet,
  ClaimItem,
  DeliberationQuestion,
  FactItem,
  UserPublic,
} from "../types/tribunal";

interface CaseBuilderViewProps {
  user: UserPublic | null;
  editingCase?: ChargeSheet | null;
  onCancelEdit?: () => void;
  onRequireAuth: () => void;
  onCaseSavedAndConfirmed: (saved: ChargeSheet) => Promise<void>;
}

type BuilderStep = 1 | 2 | 3 | 4;
type PreviewTab = "overview" | "facts" | "claims" | "boundary";

const STEP_LABELS: { step: BuilderStep; label: string }[] = [
  { step: 1, label: "Prepare & import JSON" },
  { step: 2, label: "Question & advocates" },
  { step: 3, label: "Facts & rules" },
  { step: 4, label: "Review & approve" },
];

function makeDefaultAdvocates(decisionMaker: string): AdvocateProfile[] {
  const dm = decisionMaker.trim() || "the decision-maker";
  return [
    {
      role_key: "advocate_1",
      display_name: "Primary Supporter",
      side: "DEFENSE",
      subtitle: "Defense — Primary supporter of the decision",
      task: `Argue that ${dm}'s decision was justified given the facts and risks known at the time.`,
      background: "Represents the core case in favor of the decision.",
      values: ["Harm prevention", "Practical responsibility"],
      key_evidence_to_stress: ["Agreed facts in the record"],
      how_to_argue: "Ground claims in agreed facts and address trade-offs honestly.",
      must_admit: ["Uncertainty exists in any difficult decision"],
      blind_spots: ["May overweight short-term urgency"],
      tone: "Calm and concrete.",
      must_not: ["Do not invent facts."],
    },
    {
      role_key: "advocate_2",
      display_name: "Strategic Adviser",
      side: "DEFENSE",
      subtitle: "Defense — Institutional and outcomes perspective",
      task: "Argue that realistic alternatives carried greater risk than the chosen action.",
      background: "Represents the institutional and feasibility perspective.",
      values: ["Effectiveness", "Long-term stability"],
      key_evidence_to_stress: ["Constraints and trade-offs"],
      how_to_argue: "Compare likely outcomes while labeling predictions clearly.",
      must_admit: ["Predictions are not proof"],
      blind_spots: ["May trust forecasts too heavily"],
      tone: "Analytical and candid.",
      must_not: ["Do not present guesses as facts."],
    },
    {
      role_key: "advocate_3",
      display_name: "Rights & Process Critic",
      side: "PROSECUTION",
      subtitle: "Prosecution — Primary critic of the decision",
      task: `Argue that ${dm}'s decision was not justified because it violated rights, duties, or due process.`,
      background: "Represents principled opposition to the decision.",
      values: ["Individual rights", "Accountability"],
      key_evidence_to_stress: ["Limits and unaddressed harms"],
      how_to_argue: "Separate the goal from whether the chosen method was justified.",
      must_admit: ["Supporters faced competing pressures"],
      blind_spots: ["May understate risks of waiting"],
      tone: "Principled and grounded.",
      must_not: ["Do not invent evidence of malice."],
    },
    {
      role_key: "advocate_4",
      display_name: "Affected Stakeholder",
      side: "PROSECUTION",
      subtitle: "Prosecution — Oversight and affected-community perspective",
      task: "Challenge whether burdens fell unfairly on people without adequate voice or safeguards.",
      background: "Represents those directly impacted by the action.",
      values: ["Fairness", "Transparency"],
      key_evidence_to_stress: ["Who bears the cost versus who decides"],
      how_to_argue: "Test necessity and missing safeguards against the submitted record.",
      must_admit: ["Certainty is rarely complete before acting"],
      blind_spots: ["May focus narrowly on immediate burdens"],
      tone: "Direct and fair.",
      must_not: ["Do not fabricate statistics."],
    },
  ];
}

export function CaseBuilderView({
  user,
  editingCase = null,
  onCancelEdit,
  onRequireAuth,
  onCaseSavedAndConfirmed,
}: CaseBuilderViewProps) {
  const [step, setStep] = useState<BuilderStep>(editingCase ? 2 : 1);
  const [previewTab, setPreviewTab] = useState<PreviewTab>("overview");

  // Step 1: External AI + Native JSON Importer
  const [rawJson, setRawJson] = useState("");
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [importing, setImporting] = useState(false);

  // Step 2: Case identity & 4 advocates
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Ethical & Policy Decision");
  const [decisionMaker, setDecisionMaker] = useState("");
  const [centralQuestion, setCentralQuestion] = useState("");
  const [summary, setSummary] = useState("");
  const [chargeOrAction, setChargeOrAction] = useState("");
  const [advocates, setAdvocates] = useState<AdvocateProfile[]>(() => makeDefaultAdvocates(""));

  // Step 3: Structured facts, claims, boundaries & questions
  const [background, setBackground] = useState("");
  const [agreedFacts, setAgreedFacts] = useState<FactItem[]>([{ id: "fact-1", text: "" }]);
  const [disputedClaims, setDisputedClaims] = useState<ClaimItem[]>([]);
  const [allowedSources, setAllowedSources] = useState<string[]>([
    "The approved charge sheet submitted by the user",
  ]);
  const [exclusions, setExclusions] = useState<string[]>([
    "Hindsight events occurring after the decision",
  ]);
  const [questions, setQuestions] = useState<DeliberationQuestion[]>([
    { topic: "Necessity", question: "Was the decision necessary, or were less harmful options available?" },
  ]);
  const [references, setReferences] = useState<string[]>([]);
  const [newFact, setNewFact] = useState("");
  const [newClaimTopic, setNewClaimTopic] = useState("");
  const [newClaimText, setNewClaimText] = useState("");
  const [newSource, setNewSource] = useState("");
  const [newExclusion, setNewExclusion] = useState("");
  const [newQuestionTopic, setNewQuestionTopic] = useState("");
  const [newQuestionText, setNewQuestionText] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    if (editingCase) {
      setStep(2);
      setRawJson("");
      setImportErrors([]);
      setTitle(editingCase.title);
      setCategory(editingCase.category);
      setDecisionMaker(editingCase.decision_maker);
      setCentralQuestion(editingCase.central_question);
      setSummary(editingCase.summary);
      setChargeOrAction(editingCase.charge_or_action);
      setBackground(editingCase.background);
      setAgreedFacts(
        editingCase.agreed_facts.length > 0 ? editingCase.agreed_facts : [{ id: "fact-1", text: "" }]
      );
      setDisputedClaims(editingCase.disputed_claims);
      setAllowedSources(editingCase.evidence_boundary.allowed_sources);
      setExclusions(editingCase.evidence_boundary.exclusions);
      setQuestions(editingCase.deliberation_questions);
      setReferences(editingCase.source_references);
      setAdvocates(
        editingCase.custom_advocates && editingCase.custom_advocates.length === 4
          ? editingCase.custom_advocates
          : makeDefaultAdvocates(editingCase.decision_maker)
      );
    } else {
      setStep(1);
      setRawJson("");
      setCopiedPrompt(false);
      setImportErrors([]);
      setWarnings([]);
      setTitle("");
      setCategory("Ethical & Policy Decision");
      setDecisionMaker("");
      setCentralQuestion("");
      setSummary("");
      setChargeOrAction("");
      setBackground("");
      setAgreedFacts([]);
      setDisputedClaims([]);
      setAllowedSources(["The approved charge sheet submitted by the user"]);
      setExclusions(["Hindsight events occurring after the decision"]);
      setQuestions([
        {
          topic: "Necessity",
          question: "Was the decision necessary, or were less harmful options available?",
        },
      ]);
      setReferences([]);
      setAdvocates(makeDefaultAdvocates(""));
    }
  }, [editingCase]);

  if (!user) {
    return (
      <section className="card stack">
        <h2>{editingCase ? "Edit case draft" : "Create a case"}</h2>
        <p className="muted">Please sign in to create or edit a custom case.</p>
        <div>
          <button type="button" className="btn btn-primary" onClick={onRequireAuth}>
            Log in / Sign up
          </button>
        </div>
      </section>
    );
  }

  async function handleCopyPrompt() {
    try {
      await navigator.clipboard.writeText(TRIBUNAL_CASE_PROMPT);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2500);
    } catch {
      setError("Could not copy automatically. Select and copy the prompt manually.");
    }
  }

  async function handleFileUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError(null);
    setImportErrors([]);
    try {
      const text = await file.text();
      setRawJson(text);
    } catch {
      setError("Failed to read the uploaded file.");
    }
  }

  async function handleImportJson() {
    if (!rawJson.trim()) {
      setError("Upload a .json file or paste the JSON returned by ChatGPT or Claude.");
      return;
    }
    setImporting(true);
    setError(null);
    setImportErrors([]);
    try {
      const result = await api.importCaseJson(rawJson.trim());
      if (!result.valid || !result.draft) {
        setImportErrors(result.errors.length > 0 ? result.errors : ["Imported JSON failed validation."]);
        return;
      }

      setWarnings(result.warnings);
      setTitle(result.draft.title);
      setCategory(result.draft.category);
      setDecisionMaker(result.draft.decision_maker);
      setCentralQuestion(result.draft.central_question);
      setSummary(result.draft.summary);
      setChargeOrAction(result.draft.charge_or_action);
      setBackground(result.draft.background);
      setAgreedFacts(result.draft.agreed_facts);
      setDisputedClaims(result.draft.disputed_claims);
      setAllowedSources(result.draft.evidence_boundary.allowed_sources);
      setExclusions(result.draft.evidence_boundary.exclusions);
      setQuestions(result.draft.deliberation_questions);
      setReferences(result.draft.source_references);
      setAdvocates(result.draft.advocates);
      setStep(2);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not import case JSON.");
    } finally {
      setImporting(false);
    }
  }

  function updateAdvocate(index: number, patch: Partial<AdvocateProfile>) {
    setAdvocates((prev) => prev.map((adv, i) => (i === index ? { ...adv, ...patch } : adv)));
  }

  function addFact() {
    const cleaned = newFact.trim();
    if (cleaned.length < 5) return;
    setAgreedFacts((prev) => [...prev, { id: `fact-${prev.length + 1}`, text: cleaned }]);
    setNewFact("");
  }

  function addClaim() {
    const cleaned = newClaimText.trim();
    if (cleaned.length < 5) return;
    setDisputedClaims((prev) => [
      ...prev,
      {
        id: `claim-${prev.length + 1}`,
        topic: newClaimTopic.trim() || `Claim ${prev.length + 1}`,
        text: cleaned,
      },
    ]);
    setNewClaimTopic("");
    setNewClaimText("");
  }

  function addSource() {
    const cleaned = newSource.trim();
    if (!cleaned) return;
    setAllowedSources((prev) => [...prev, cleaned]);
    setNewSource("");
  }

  function addExclusion() {
    const cleaned = newExclusion.trim();
    if (!cleaned) return;
    setExclusions((prev) => [...prev, cleaned]);
    setNewExclusion("");
  }

  function addQuestion() {
    const cleaned = newQuestionText.trim();
    if (cleaned.length < 5) return;
    setQuestions((prev) => [
      ...prev,
      { topic: newQuestionTopic.trim() || `Question ${prev.length + 1}`, question: cleaned },
    ]);
    setNewQuestionTopic("");
    setNewQuestionText("");
  }

  const defenseCount = advocates.filter((a) => a.side === "DEFENSE").length;
  const prosecutionCount = advocates.filter((a) => a.side === "PROSECUTION").length;
  const advocatesBalanced = defenseCount === 2 && prosecutionCount === 2;

  async function handleSave(approve: boolean) {
    setSubmitting(true);
    setError(null);

    const cleanedFacts = agreedFacts.filter((f) => f.text.trim().length >= 5);
    const cleanedClaims = disputedClaims.filter((c) => c.text.trim().length >= 5);
    const cleanedSources = allowedSources.map((s) => s.trim()).filter(Boolean);
    const cleanedExclusions = exclusions.map((e) => e.trim()).filter(Boolean);
    const cleanedQuestions = questions.filter((q) => q.question.trim().length >= 5);

    if (!advocatesBalanced) {
      setError("Assign exactly two Defense and two Prosecution advocates before saving.");
      setSubmitting(false);
      return;
    }

    const payload = {
      title: title.trim() || "Untitled Custom Case",
      category: category.trim() || "Custom Case",
      summary: (summary.trim() || background.trim()).slice(0, 2000),
      source: editingCase?.source ?? "User-submitted framing",
      decision_maker: decisionMaker.trim() || "Decision-maker",
      central_question: centralQuestion.trim(),
      charge_or_action: (chargeOrAction.trim() || centralQuestion.trim()).slice(0, 3000),
      background: background.trim().slice(0, 5000),
      agreed_facts: cleanedFacts,
      disputed_claims: cleanedClaims,
      evidence_boundary: {
        allowed_sources: cleanedSources,
        exclusions: cleanedExclusions,
        rules_for_using_evidence: ["Separate agreed facts from guesses or contested claims."],
      },
      deliberation_questions: cleanedQuestions,
      source_references: references.map((r) => r.trim()).filter(Boolean),
      custom_advocates: advocates,
    };

    try {
      const saved = editingCase
        ? await api.updateCase(editingCase.case_id, payload)
        : await api.createCase(payload);

      if (approve) {
        const validation = await api.validateCase(saved.case_id, true);
        if (!validation.valid) {
          setError(
            `Saved as draft (${saved.case_id}), but validation failed: ${validation.errors.join("; ")}`
          );
          setSubmitting(false);
          return;
        }
        await onCaseSavedAndConfirmed({ ...saved, is_confirmed: true });
      } else {
        await onCaseSavedAndConfirmed(saved);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save case.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="card workspace-card stack-lg" aria-labelledby="builder-heading">
      <div className="row-between">
        <div>
          <span className="section-kicker">{editingCase ? `Editing ${editingCase.case_id}` : "Case Builder"}</span>
          <h2 id="builder-heading">
            {editingCase ? `Edit draft: ${editingCase.title}` : "Create a custom case"}
          </h2>
          <p className="muted small">
            Describe the situation in your own words. We&apos;ll help organize it into a structured case you can edit and approve.
          </p>
        </div>
        {editingCase && onCancelEdit && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={onCancelEdit}>
            Cancel
          </button>
        )}
      </div>

      {/* Step Indicator */}
      <ol className="builder-steps" aria-label="Case builder steps">
        {STEP_LABELS.map((item) => (
          <li key={item.step}>
            <button
              type="button"
              className={`builder-step-btn ${step === item.step ? "is-active" : ""} ${
                step > item.step ? "is-complete" : ""
              }`}
              onClick={() => setStep(item.step)}
            >
              <span className="builder-step-num">{item.step}</span>
              <span>{item.label}</span>
            </button>
          </li>
        ))}
      </ol>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      {/* STEP 1: External AI + Native JSON Importer */}
      {step === 1 && (
        <div className="stack-lg">
          <div className="subpanel stack">
            <div>
              <span className="section-kicker">Step 1A</span>
              <h3>Prepare your case with ChatGPT, Claude, or any AI</h3>
              <p className="muted small">
                Tell your story in English, Hindi, or Hinglish. The assistant asks up to 3 quick
                questions if needed and outputs a Tribunal-ready JSON block.
              </p>
            </div>

            <div className="btn-row">
              <a
                href={getChatGptDeepLink()}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary"
                style={{ textDecoration: "none" }}
              >
                Continue with ChatGPT ↗
              </a>
              <a
                href={getClaudeDeepLink()}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary"
                style={{ textDecoration: "none" }}
              >
                Continue with Claude ↗
              </a>
              <button type="button" className="btn btn-secondary" onClick={() => void handleCopyPrompt()}>
                {copiedPrompt ? "Copied prompt ✓" : "Copy instructions"}
              </button>
            </div>
            <p className="launch-note" style={{ textAlign: "left" }}>
              Deep links prefill your message box without auto-sending. If a login screen clears the
              box, use <strong>Copy instructions</strong> and paste it manually.
            </p>
          </div>

          <div className="subpanel stack">
            <div>
              <span className="section-kicker">Step 1B</span>
              <h3>Import your prepared JSON</h3>
              <p className="muted small">
                Upload a <code>.json</code> file or paste the entire <code>```json ... ```</code> block
                directly below. The Tribunal validates structure deterministically—zero LLM calls.
              </p>
            </div>

            <div className="field">
              <label htmlFor="cb-json-file">Upload case.json (optional)</label>
              <input
                id="cb-json-file"
                type="file"
                accept=".json,application/json,text/plain"
                onChange={(e) => void handleFileUpload(e)}
              />
            </div>

            <div className="field">
              <label htmlFor="cb-json-paste">Paste JSON from your AI assistant</label>
              <textarea
                id="cb-json-paste"
                rows={8}
                placeholder={'{\n  "title": "...",\n  "central_question": "...",\n  ...\n}'}
                value={rawJson}
                onChange={(e) => setRawJson(e.target.value)}
                style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: "0.84rem" }}
              />
            </div>

            {importErrors.length > 0 && (
              <div className="alert alert-error small" role="alert">
                <strong>Import validation failed:</strong>
                <ul className="plain-list">
                  {importErrors.map((err) => (
                    <li key={err}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="btn-row">
              <button
                type="button"
                className="btn btn-primary"
                disabled={importing}
                onClick={() => void handleImportJson()}
              >
                {importing ? "Validating JSON..." : "Validate & import draft →"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: Central Question & 4 Advocates */}
      {step === 2 && (
        <div className="stack-lg">
          <div className="stack">
            <div className="charge-grid">
              <div className="field">
                <label htmlFor="cb-title">Case title</label>
                <input
                  id="cb-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="cb-category">Category</label>
                <input
                  id="cb-category"
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="cb-decision-maker">Who made the decision?</label>
              <input
                id="cb-decision-maker"
                type="text"
                value={decisionMaker}
                onChange={(e) => setDecisionMaker(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="cb-question">Central question for the Tribunal</label>
              <textarea
                id="cb-question"
                rows={2}
                value={centralQuestion}
                onChange={(e) => setCentralQuestion(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="cb-action">Decision or action under review</label>
              <textarea
                id="cb-action"
                rows={2}
                value={chargeOrAction}
                onChange={(e) => setChargeOrAction(e.target.value)}
              />
            </div>
          </div>

          <div className="stack">
            <div>
              <h3>Four opposing advocate perspectives</h3>
              <p className="muted small">
                Edit these representative roles as needed (2 Defense, 2 Prosecution). Advocates argue
                perspectives for deliberation—they do not imply any real person endorses the output.
              </p>
            </div>

            {!advocatesBalanced && (
              <div className="alert alert-error small" role="alert">
                Currently {defenseCount} Defense and {prosecutionCount} Prosecution. Keep 2 on each side.
              </div>
            )}

            <div className="grid-cards">
              {advocates.map((adv, idx) => (
                <article key={adv.role_key} className="subpanel stack-sm">
                  <div className="row-between">
                    <span className="section-kicker">{adv.role_key.replace("_", " ")}</span>
                    <select
                      aria-label={`Side for ${adv.role_key}`}
                      className="side-select"
                      value={adv.side}
                      onChange={(e) =>
                        updateAdvocate(idx, {
                          side: e.target.value as "DEFENSE" | "PROSECUTION",
                        })
                      }
                    >
                      <option value="DEFENSE">Defense (Supports)</option>
                      <option value="PROSECUTION">Prosecution (Challenges)</option>
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor={`adv-name-${idx}`} className="small">
                      Representative name / role
                    </label>
                    <input
                      id={`adv-name-${idx}`}
                      type="text"
                      value={adv.display_name}
                      onChange={(e) => updateAdvocate(idx, { display_name: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor={`adv-task-${idx}`} className="small">
                      Main argument to represent
                    </label>
                    <textarea
                      id={`adv-task-${idx}`}
                      rows={3}
                      value={adv.task}
                      onChange={(e) => updateAdvocate(idx, { task: e.target.value })}
                    />
                  </div>
                </article>
              ))}
            </div>
          </div>

          <div className="row-between">
            <button type="button" className="btn btn-secondary" onClick={() => setStep(1)}>
              ← Back to import
            </button>
            <button type="button" className="btn btn-primary" onClick={() => setStep(3)}>
              Continue to facts &amp; rules →
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: Facts, Disputed Claims, Evidence Boundary & Questions */}
      {step === 3 && (
        <div className="stack-lg">
          <div className="field">
            <label htmlFor="cb-background">Background context</label>
            <span className="small muted">What context does someone need to understand the situation?</span>
            <textarea
              id="cb-background"
              rows={3}
              value={background}
              onChange={(e) => setBackground(e.target.value)}
            />
          </div>

          <div className="charge-grid">
            <div className="subpanel subpanel-facts stack-sm">
              <h3>Agreed facts</h3>
              <p className="small muted">
                Details all sides accept as established for this case. User-provided facts are not independently verified.
              </p>
              <ul className="editable-list">
                {agreedFacts.map((fact, idx) => (
                  <li key={fact.id} className="editable-item">
                    <span>{fact.text}</span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setAgreedFacts((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
              <div className="inline-add-row">
                <input
                  type="text"
                  placeholder="Add an agreed fact..."
                  value={newFact}
                  onChange={(e) => setNewFact(e.target.value)}
                />
                <button type="button" className="btn btn-secondary btn-sm" onClick={addFact}>
                  Add
                </button>
              </div>
            </div>

            <div className="subpanel subpanel-claims stack-sm">
              <h3>Disputed claims</h3>
              <p className="small muted">
                Interpretations, predictions, or allegations that the two sides disagree about.
              </p>
              <ul className="editable-list">
                {disputedClaims.map((claim, idx) => (
                  <li key={claim.id} className="editable-item">
                    <span>
                      <strong>{claim.topic}:</strong> {claim.text}
                    </span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setDisputedClaims((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
              <div className="stack-sm">
                <input
                  type="text"
                  placeholder="Topic (e.g. Privacy risk)"
                  value={newClaimTopic}
                  onChange={(e) => setNewClaimTopic(e.target.value)}
                />
                <div className="inline-add-row">
                  <input
                    type="text"
                    placeholder="Add a disputed claim..."
                    value={newClaimText}
                    onChange={(e) => setNewClaimText(e.target.value)}
                  />
                  <button type="button" className="btn btn-secondary btn-sm" onClick={addClaim}>
                    Add
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="charge-grid">
            <div className="subpanel stack-sm">
              <h3>Allowed evidence sources</h3>
              <ul className="editable-list">
                {allowedSources.map((src, idx) => (
                  <li key={`${src}-${idx}`} className="editable-item">
                    <span>{src}</span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setAllowedSources((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
              <div className="inline-add-row">
                <input
                  type="text"
                  placeholder="Add allowed source..."
                  value={newSource}
                  onChange={(e) => setNewSource(e.target.value)}
                />
                <button type="button" className="btn btn-secondary btn-sm" onClick={addSource}>
                  Add
                </button>
              </div>
            </div>

            <div className="subpanel stack-sm">
              <h3>Explicitly excluded</h3>
              <ul className="editable-list">
                {exclusions.map((exc, idx) => (
                  <li key={`${exc}-${idx}`} className="editable-item">
                    <span>{exc}</span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setExclusions((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
              <div className="inline-add-row">
                <input
                  type="text"
                  placeholder="Add exclusion..."
                  value={newExclusion}
                  onChange={(e) => setNewExclusion(e.target.value)}
                />
                <button type="button" className="btn btn-secondary btn-sm" onClick={addExclusion}>
                  Add
                </button>
              </div>
            </div>
          </div>

          <div className="subpanel stack-sm">
            <h3>Questions for deliberation</h3>
            <ul className="editable-list">
              {questions.map((q, idx) => (
                <li key={`${q.topic}-${idx}`} className="editable-item">
                  <span>
                    <strong>{q.topic}:</strong> {q.question}
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
            <div className="charge-grid">
              <input
                type="text"
                placeholder="Topic (e.g. Oversight)"
                value={newQuestionTopic}
                onChange={(e) => setNewQuestionTopic(e.target.value)}
              />
              <div className="inline-add-row">
                <input
                  type="text"
                  placeholder="Add a deliberation question..."
                  value={newQuestionText}
                  onChange={(e) => setNewQuestionText(e.target.value)}
                />
                <button type="button" className="btn btn-secondary btn-sm" onClick={addQuestion}>
                  Add
                </button>
              </div>
            </div>
          </div>

          <div className="row-between">
            <button type="button" className="btn btn-secondary" onClick={() => setStep(2)}>
              ← Back to question &amp; advocates
            </button>
            <button type="button" className="btn btn-primary" onClick={() => setStep(4)}>
              Review charge sheet →
            </button>
          </div>
        </div>
      )}

      {/* STEP 4: Review & Approve */}
      {step === 4 && (
        <div className="stack-lg">
          {warnings.length > 0 && (
            <div className="notice small" role="status">
              <strong>Before you approve:</strong>
              <ul className="plain-list">
                {warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="central-question-callout">
            <span className="section-kicker">Central Question</span>
            <p className="case-question">{centralQuestion || "(No central question set yet)"}</p>
          </div>

          <div className="tab-row" role="tablist" aria-label="Charge sheet preview sections">
            <button
              type="button"
              role="tab"
              aria-selected={previewTab === "overview"}
              className={`btn btn-tab ${previewTab === "overview" ? "is-active" : ""}`}
              onClick={() => setPreviewTab("overview")}
            >
              Overview
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={previewTab === "facts"}
              className={`btn btn-tab ${previewTab === "facts" ? "is-active" : ""}`}
              onClick={() => setPreviewTab("facts")}
            >
              Agreed Facts ({agreedFacts.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={previewTab === "claims"}
              className={`btn btn-tab ${previewTab === "claims" ? "is-active" : ""}`}
              onClick={() => setPreviewTab("claims")}
            >
              Disputed Claims ({disputedClaims.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={previewTab === "boundary"}
              className={`btn btn-tab ${previewTab === "boundary" ? "is-active" : ""}`}
              onClick={() => setPreviewTab("boundary")}
            >
              Evidence &amp; Questions ({questions.length})
            </button>
          </div>

          <div className="subpanel" role="tabpanel">
            {previewTab === "overview" && (
              <div className="stack-sm">
                <p>
                  <strong>Decision-maker:</strong> {decisionMaker}
                </p>
                <p>
                  <strong>Charge / action under review:</strong> {chargeOrAction}
                </p>
                <p>
                  <strong>Background:</strong> {background}
                </p>
              </div>
            )}
            {previewTab === "facts" && (
              <ul className="plain-list">
                {agreedFacts.map((f) => (
                  <li key={f.id}>{f.text}</li>
                ))}
              </ul>
            )}
            {previewTab === "claims" && (
              <ul className="plain-list">
                {disputedClaims.map((c) => (
                  <li key={c.id}>
                    <strong>{c.topic}:</strong> {c.text}
                  </li>
                ))}
              </ul>
            )}
            {previewTab === "boundary" && (
              <div className="stack-sm">
                <p>
                  <strong>Allowed:</strong> {allowedSources.join(" · ")}
                </p>
                <p>
                  <strong>Excluded:</strong> {exclusions.join(" · ")}
                </p>
                <ul className="plain-list">
                  {questions.map((q, i) => (
                    <li key={i}>
                      <strong>{q.topic}:</strong> {q.question}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="stack-sm">
            <h3>Assigned advocates ({advocates.length})</h3>
            <div className="grid-cards">
              {advocates.map((adv) => (
                <div key={adv.role_key} className="subpanel stack-sm">
                  <div className="badge-row">
                    <span className="badge">{adv.side}</span>
                  </div>
                  <strong>{adv.display_name}</strong>
                  <p className="small muted">{adv.task}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="row-between">
            <button type="button" className="btn btn-secondary" onClick={() => setStep(3)}>
              ← Back to edit
            </button>
            <div className="btn-row">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={submitting}
                onClick={() => void handleSave(false)}
              >
                Save as draft
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={submitting || !advocatesBalanced}
                onClick={() => void handleSave(true)}
              >
                {submitting ? "Saving & validating..." : "Approve & confirm case"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
