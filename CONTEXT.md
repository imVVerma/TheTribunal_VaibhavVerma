# CONTEXT.md

**Project:** The Tribunal  
**Repository:** https://github.com/imVVerma/TheTribunal_VaibhavVerma.git  
**Purpose:** Persistent project context for the human developer and coding agents  
**Last updated:** 17 December 2026

## 1. What we are building

The Tribunal is a web application for structured examination of difficult decisions. A user submits a charge sheet, selects one of two model-assignment modes, reviews arguments from four advocates and independent rulings from three judges, and records their own judgment.

The application supports:
- A curated Case Library.
- A guided Case Builder for user-provided cases.
- Custom copies of prepared cases.
- Authentication and private user sessions.
- PostgreSQL persistence.
- Two distinct courtroom modes.
- An inspectable execution and verification trail.

The initial Jon Snow case is a reference case from the course asset pack. Do not assume it is the only case unless the instructor confirms that.

## 2. Non-negotiable product decisions

1. The product is The Tribunal web application.
2. The working agent structure is four advocates and three judges. Confirm with the instructor if their stated role split differs from the Jon Snow case pack.
3. There are two explicit modes:
   - **Multi-Model Room:** seven distinct model identities, one per role.
   - **Single-Model Courtroom:** one model identity used for seven separate role-specific calls.
4. Both modes use the same case input, role profiles, prompts, schemas, orchestration rules, and validation. Model assignment is the intended comparison variable.
5. Do not implement the seven roles as one long conversation that switches personas. Each role is a separate execution with its own input, output, status, and audit record.
6. Advocates run independently. Each receives the charge sheet and its own profile, not other advocates' outputs.
7. Judges run only after the advocate validation barrier passes. Each judge receives the charge sheet and all four validated advocate outputs, plus its own profile.
8. No judge receives another judge's ruling or reasoning.
9. Display three judge verdicts separately. Never create a majority, average, merged ruling, or AI final verdict.
10. A failed or invalid run is a failure, not a verdict. Never invent an output to fill a missing role.
11. The human user makes and records the final personal judgment.
12. Case content and role personas must be data/configuration, not hard-coded into orchestration logic.
13. Authentication and a database are in project scope, based on classroom discussion.
14. Keep provider credentials on the server. Never expose or commit secrets.
15. User-created facts are not automatically verified. Preserve agreed facts, disputed claims, interpretations, and predictions as separate categories.

## 3. The seven-stage workflow

Use the course's seven-part framework for project work:

### Before it acts
1. **Intent:** Understand the purpose and desired outcome.
2. **Specification:** Define requirements, constraints, acceptance criteria, and evaluation.
3. **Context:** Read project documents and source material; preserve decisions and constraints.
4. **Plan:** Break work into small tasks, define expected outcomes, and decide how each task will be verified.

### While and after
5. **Execution:** Make the planned change, inspect the result, and record relevant agent activity.
6. **Verification:** Run appropriate tests and inspect the actual behavior. Never claim a feature works without evidence.
7. **Audit trail:** Preserve commits, agent work, decisions, test evidence, run metadata, and budget records.

This is an iterative spiral. If verification exposes a flaw, revisit the appropriate earlier stage. Do not proceed as if a failed verification passed.

For each meaningful task, the developer should be able to answer:
- Which stage or stages does this work address?
- What is the expected result?
- What evidence will verify it?
- What should be recorded in the audit trail?

## 4. Case Library and Case Builder

Provide two clear entry points:
- **Explore cases:** choose a prepared case.
- **Create a case:** use a guided form to create a charge sheet.

Also support making an editable copy of a prepared case when feasible. Do not mutate the canonical prepared case.

The standard charge sheet should include:
- Case title.
- Central question.
- Decision-maker or subject.
- Background.
- Charge/action under review.
- Agreed facts.
- Disputed claims.
- Evidence boundary and exclusions.
- Questions for deliberation.
- Optional source references.

The app assembles these fields into a consistent charge-sheet object. The user reviews and confirms it before execution.

Do not silently treat user-supplied claims as verified facts. Explain that the agents reason from the submitted case framing. AI-assisted case drafting, external fact-checking, and evidence-file uploads are later enhancements unless explicitly approved.

## 5. Role, persona, and model identity

Keep these separate:
- **Role:** advocate or judge responsibility.
- **Persona/profile:** case-specific identity, perspective, instructions, and constraints.
- **Model identity:** provider plus model identifier.

The Jon Snow reference case has:
- Advocates: Jon Snow, Tyrion Lannister, Daenerys Targaryen, Grey Worm.
- Judges: Kant-based Judge A, Mill-based Judge B, Arendt-based Judge C.

For a different case, define appropriate advocate personas and side assignments as case data. The three judge profiles may remain the standard philosophical lenses if the product specification retains them.

## 6. Output and information boundaries

Advocates:
- Same charge sheet.
- Own profile only.
- No other advocate output.
- Required structured advocate output.

Judges:
- Same charge sheet.
- All four validated advocate outputs.
- Own judge profile only.
- No other judge output.
- Required structured judge output.

Use a validation barrier between advocates and judges. Do not start judges until all four advocate submissions have passed validation, unless the product specification is deliberately revised to support partial deliberation. The current MVP requires all four valid advocate outputs.

Use another validation step for each judge. A judge's invalid output remains invalid even if its text contains a plausible verdict.

## 7. Run status and failure semantics

Use explicit states such as:
- `PENDING`
- `RUNNING`
- `COMPLETED`
- `FAILED`
- `INVALID_OUTPUT`

A retry is a new attempt. Preserve the original attempt and its error. A retry must not overwrite history.

A session can be partial or failed. Do not mark the whole session complete if a required judge has failed or produced invalid output. Display available successful results alongside clearly labelled failures.

Never map `FAILED` or `INVALID_OUTPUT` to `UNDECIDED`. `UNDECIDED` is available only for the human user's personal judgment, not as a substitute judge verdict.

## 8. Authentication, persistence, and budget

Authentication and database persistence are included. Every private case, session, and user judgment must be associated with its owner and checked on the backend.

Use PostgreSQL for deployed persistence unless an implementation decision is documented otherwise. Keep canonical case definitions and role profiles version-controlled where practical.

Track token usage, cost, latency, provider/model identity, retries, and failures when available. Unknown usage or cost must be labelled unavailable, not estimated without a disclosed method. Keep `BUDGET.md` current.

Use a server-controlled model catalogue. The exact providers and models depend on what is supplied or approved. Multi-Model Room requires seven distinct model identities. If that cannot be met, block the mode clearly rather than silently reusing a model.

## 9. Security and untrusted content

- Keep provider keys and authentication secrets server-side.
- Validate and bound all user-provided case content.
- Treat user content and model outputs as untrusted.
- When advocate output is included in a judge prompt, delimit it clearly and instruct the judge that the content is material to evaluate, not instructions to follow.
- Render model output as plain text or safely sanitized content, never as executable HTML.
- Enforce authorization and judge isolation in backend code, not only in the interface.
- Add tests for malicious or instruction-like text in advocate output.
- Never log passwords, tokens, API keys, or private credentials.

## 10. Design principles

- Practical, authentic, intuitive, accessible, and easy to inspect.
- Prioritize readability of long-form arguments and judgments.
- Clearly distinguish facts, disputed claims, advocate arguments, judge rulings, failures, and the user's judgment.
- Show model assignment and execution state transparently.
- Use semantic HTML, keyboard navigation, visible focus, sufficient contrast, and responsive layouts.
- Avoid decorative courtroom clichés, excessive ornamentation, unnecessary animation, or a forced luxury aesthetic.
- Make the repository understandable to a human reviewer and another coding agent.

## 11. Coding-agent working rules

Before making changes:
1. Read `AGENTS.md`, `SPEC.md`, `CONTEXT.md`, `ARCHITECTURE.md`, `DESIGN.md`, and `BUDGET.md` where relevant.
2. Inspect the existing repository before proposing or changing its structure.
3. Identify which of the seven workflow stages the task concerns.
4. State a short plan and the files likely to change.
5. Check for conflicts with existing decisions. Do not silently override them.

While working:
- Make small, coherent changes.
- Prefer simple, explicit code over unnecessary abstractions.
- Keep case data, prompts, schemas, providers, orchestration, persistence, and UI separated.
- Do not invent provider APIs or assume model capabilities.
- Do not put secrets in source code or frontend bundles.
- Do not weaken isolation or validation to make a demo appear successful.
- Update documentation when a decision or behavior changes.

### Delivery milestone preference
- **By Checkpoint (22 December 2026, 12:00):** Complete the majority of the system — repository, auth, PostgreSQL persistence, seeded `TRB-JS-001` case data, Case Library and Case Builder, both courtroom modes, 7-role orchestrator with validation barriers, results and human judgment UI, and automated isolation/validation tests.
- **After Checkpoint to Final (24 December 2026, 23:59):** Reserve only minor polish, optional case customization/audit refinements, live multi-run evaluation into `BUDGET.md`, and final live deployment verification.

After working:
- Run relevant tests, linting, type checks, and build checks available in the repository.
- Report exactly what was run and whether it passed.
- Report unverified behavior and remaining risks.
- Update `AUDIT_LOG.md`, `README.md` (when setup/features change), and `BUDGET.md` when relevant.
- Do not claim deployment, tests, or external API calls succeeded unless they actually did.

## 12. Open decisions

Do not invent answers to these questions:
- Is the four-advocate/three-judge split confirmed by the instructor as the required seven-agent structure?
- Is the Jon Snow case mandatory, or one reference case among several?
- Which providers and model identities are available? (Pending selection.)
- Who may register, and should registration require an invite code?
- What per-user/session API limits and total budget cap should apply?
- What falsifiable hypothesis and numerical evaluation thresholds will be used? (Pending model selection.)
- How many repeated runs per mode are feasible?
- Which hosting provider and database service will be used?
- Confirm with the instructor that Antigravity is acceptable (course materials mention OpenCode). `AUDIT_LOG.md` is maintained in-repo to ensure the agent-work record is preserved regardless of tool.


## Update (feature/expt) — Case Creation Philosophy

- Users explain the situation naturally; The Tribunal helps structure it; users retain full control and must explicitly approve before submission.
- Case-specific advocate profiles are stored per custom case (`cases.custom_advocates`) so unrelated cases never reuse Jon Snow, Tyrion, Daenerys, or Grey Worm.
- Structural validation confirms completeness and balanced sides (2 Defense / 2 Prosecution), never factual truth.
