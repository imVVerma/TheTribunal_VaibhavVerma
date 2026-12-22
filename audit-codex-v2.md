# The Tribunal UX Audit v2: Sign-Up to Judgment

## Scope and Evidence

This audit follows the first-time journey through the live local app using the supplied demo account. Sign-in succeeded and the prepared Jon Snow case workspace loaded. The attempt to start a seven-role live run was blocked before any model call: the workspace submitted `aicredits/mistralai/mistral-5-nano` for Judge A, and the backend rejected it because it was not in the approved available catalogue. The running UI catalogue showed Solar Mini 4.5, Qwen 3.7 Flash, Nova Lite, Gemma 3, Mistral 5 Nano, Nemotron 3 Nano, and GLM 4.7 Flash. The `.env` model lists include different judge IDs, including Gemini Flash Preview, while the inspected source catalogue still contains Gemini Flash Lite. This points to a stale or mismatched running backend/model catalogue.

No live deliberation completed, no generated advocate or judge content was available to assess, and no judgment was submitted. Findings below distinguish observed screens from unobserved downstream stages.

## Executive Summary

- Sign-in is direct and immediately successful with existing credentials; after authentication the user lands in a populated Case Library.
- Case Library gives a clear next action (“Open workspace”) and previews each dilemma, but exposes technical model/provider selection as part of the main decision path.
- The Jon Snow workspace has a strong central question and a useful tabbed charge sheet (overview, agreed facts, disputed claims, evidence/questions).
- The run setup failed before inference because the selected model identity was not accepted by the running backend. This is a journey-stopping issue, not a content-quality result.
- Stages 1–4, saved judgment, and session review could not be assessed with generated content; this audit must not be read as validation of those stages.

## Journey Walkthrough

### 1. Sign up / sign in

The app opened on **Create an account** with Register selected. The supporting copy explains the value of signing in (custom cases, copies, deliberations, saved judgments). The available choice to switch to Sign in was clearly exposed. Using the supplied existing credentials succeeded, and the user was redirected into Case Library. The app retained a session and showed the account chip “test1.”

**Newbie impression:** Simple enough to recover from the register-first landing. The copy under “Sign in” still says “Sign in to create...” which is broad but clear enough. As a sign-in user, it would be more reassuring to explicitly confirm “Signed in as…” or show a welcome state; the account chip is the only success cue.

### 2. Case Library

The heading and intro explain the task: choose a curated case or custom draft to open in the workspace. Search and case-type filters are visible. Five cases appeared, each with a title, ID/type, and short central dilemma. “Open workspace” is an understandable next action. The provided Jon Snow case copy is enough to understand the question before opening it.

**Newbie impression:** This is a solid browse-and-select step. “Base case,” version numbers, and “My Custom / Copies” are minor unexplained system terms, but do not block choosing a case. “Duplicate” is adjacent to “Open workspace” and should clarify whether the copy is personal/editable.

### 3. Case Workspace and run setup

The workspace opens with a breadcrumb back to Cases, title, case code/version, dilemma category, and a prominent central question. Four tabs separate Overview, Agreed Facts, Disputed Claims, and Evidence & Questions. This is one of the clearest parts of the journey: the user can inspect the record before starting.

The right-side “Run deliberation” panel asks the user to choose Single-Model Courtroom or Multi-Model Room, shows role-to-model selectors, states that structural validation does not prove factual truth, and requires a checkbox confirming review. The checkbox is a good safeguard. However, the model list and role assignment details are technical and distract from the user’s aim of exploring the dilemma.

### 4. Start Run (observed failure)

I selected Multi-Model Room and the required review checkbox, then clicked “Start Tribunal.” Instead of a clear preflight or progress state, an inline error appeared: `Model 'aicredits/mistralai/mistral-5-nano' for 'judge_1' is not in the approved available catalogue.` This prevented the session from starting. No advocate or judge API calls were made.

**Newbie impact:** The user sees a backend identifier and “approved available catalogue,” neither of which explains what to fix. It appears that an available model can be selected and then rejected, breaking trust at the exact point where the core experience should begin.

### 5. Stage 1: Advocates — not reached

Not evaluated live. No generated advocate arguments, evidence, or opinions were visible. The first audit’s source-based observations remain hypotheses until this stage can be viewed with a completed run.

### 6. Stage 2: Judges — not reached

Not evaluated live. No judge reasoning or independent verdicts were generated.

### 7. Stage 3: Compare & Weigh — not reached

Not evaluated live. No actual compare matrix or judge differences were reviewed with populated content.

### 8. Stage 4: Your Judgment — not reached

Not evaluated live. No judgment options were submitted and no saved judgment was verified.

### 9. Session list / saved result — not reached

No session was created, so session history and persistence after judgment could not be evaluated.

## Content Quality for a Newbie

There was no generated content to rate. The case brief itself was understandable: its central question is direct and the overview gives concrete context. The record’s separate tabs for agreed facts and disputed claims are promising scaffolding for a non-expert. I cannot make claims about whether advocates distinguish evidence from opinion, whether judge reasoning is comprehensible, or whether the final comparison supports a sound human judgment without a successful live run.

## Top Journey Issues

| Severity | Screen | Observed issue | Suggested fix |
|---|---|---|---|
| High | Start Run / model assignment | UI lets a user select a model that the backend rejects as not approved. | Make the UI catalogue and backend validator use the same live configuration; validate assignments before enabling Start. |
| High | Start Run / error state | Raw model ID and backend phrase “approved available catalogue” provide no user-level recovery. | Say which role needs a valid model, offer a refresh/reselect action, and explain that no run started. |
| High | Start Run / configuration | Available choices in the live UI did not match the configured `.env` judge list (including the user’s Gemini Flash Preview selection). | Reload backend configuration after `.env` changes and display exact model ID/status per role; show a clear stale-configuration warning. |
| Medium | Auth landing | Register tab is selected by default even though the supplied user already had an account. | Offer a neutral sign-in/register choice or remember the user’s last selected mode. |
| Medium | Auth success | Transition into Case Library is the only clear sign-in confirmation. | Show a brief “Signed in” confirmation and account name in context. |
| Medium | Case Library | “Base case” and version metadata are visible without explanation. | Explain that base cases are curated starting points and versions identify saved revisions. |
| Low | Case Library | Duplicate sits beside Open workspace with little inline explanation. | Add “Make editable copy” language and clarify that the prepared original remains unchanged. |
| Medium | Content stages | Generated content quality remains unverified because no session ran. | Re-run this audit after the server catalogue is refreshed and a complete session reaches saved judgment. |

## What Worked Well

- Existing-user sign-in was easy to discover from the register-first screen.
- Successful sign-in led straight to the relevant Case Library.
- Case cards give a short, meaningful dilemma preview before a user commits to opening a workspace.
- The workspace makes the central question prominent and puts supporting record categories into separate tabs.
- “Agreed Facts” and “Disputed Claims” are plain-language distinctions that can help beginners orient themselves.
- The evidence-truth disclaimer and review checkbox encourage careful reading before a run.
- The invalid assignment was rejected before generating a misleading partial or fabricated result.

## Final Score

- **Sign-up/sign-in clarity: 8/10** — The switch from registration to sign-in was easy and successful, though the confirmation is understated.
- **Journey flow to run: 6/10** — Case selection and review are straightforward, but the live model mismatch blocks the core action.
- **Judgment journey: Not scored** — The live run did not start, so downstream deliberation and judgment cannot be evaluated.
