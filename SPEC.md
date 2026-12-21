# The Tribunal: Product Specification

**Project:** TheTribunal_VaibhavVerma  
**Status:** Working specification  
**Version:** 0.2  
**Last updated:** 17 December 2026

## 1. Product intent

The Tribunal is a web application for structured, multi-agent examination of difficult decisions. A user submits a charge sheet, chooses a courtroom mode, reviews arguments from four advocates and independent rulings from three judges, and then records their own judgment.

The application is designed to make the reasoning process inspectable. It must preserve the distinction between facts, disputed claims, arguments, model-generated judgments, execution failures, and the user's own decision.

The Tribunal does not make a final decision on behalf of the user. It presents structured perspectives to help the user examine a question.

## 2. Core product principles

1. **Human judgment remains final.** The application must not replace the user's decision with an aggregate AI verdict.
2. **Seven role instances are used.** The working role structure is four advocates and three judges, based on the supplied Jon Snow case pack. Confirm this split with the instructor if classroom instructions differ.
3. **Two courtroom modes are required.**
   - **Multi-Model Room:** seven distinct model identities, one assigned to each role.
   - **Single-Model Courtroom:** one model identity used for seven separate role-specific calls.
4. **The workflow stays the same across modes.** Only model assignment changes.
5. **Advocates are independent.** Each advocate receives the same charge sheet and its own profile, not other advocates' generated arguments.
6. **Judges are independent.** Each judge receives the charge sheet and all four validated advocate arguments, but never another judge's ruling.
7. **Verdicts stay separate.** The three judge verdicts are displayed side by side and are never merged, averaged, ranked, or converted into a majority verdict.
8. **Failures are not verdicts.** A failed or invalid run must be represented as a failure, never as `JUSTIFIED`, `NOT JUSTIFIED`, or a fabricated substitute.
9. **Case content is data.** Prepared and user-created cases use the same normalized charge-sheet structure.
10. **The system is auditable.** Preserve enough information to understand what was submitted, which models and prompts were used, what ran, what failed, and what was verified.

## 3. The seven-stage agentic workflow

The project follows the seven-part workflow taught in the course.

### Before it acts

1. **Intent:** State the product purpose, user problem, and intended outcome.
2. **Specification:** Define requirements, constraints, workflows, acceptance criteria, and evaluation.
3. **Context:** Provide the coding agent with project decisions, domain facts, constraints, and relevant source documents.
4. **Plan:** Break work into small, reviewable tasks with expected outcomes and verification steps.

### While and after it acts

5. **Execution:** Implement the planned change and record the relevant agent/tool activity.
6. **Verification:** Test the change against requirements, inspect failures, and do not claim success without evidence.
7. **Audit trail:** Preserve commits, decisions, agent work, test results, and run metadata.

These stages form an iterative cycle, not a one-way checklist. Verification may require revisiting the plan, context, specification, or intent. Every significant technique used in the project should be explainable as belonging to one or more of these seven parts.

## 4. Users and authentication

### Primary user

A person who wants to examine a difficult decision using structured arguments and independent evaluations before making their own judgment.

### Authentication scope

Authentication and a database are included in the project scope, based on the classroom discussion.

The initial implementation should support:
- Account registration and login.
- Secure password hashing if password authentication is used.
- Session ownership: a user can access only their own private sessions and saved judgments.
- Backend authorization checks on every private resource.
- Secure handling of session credentials.

A restricted registration mechanism, such as an invite code, and per-user run limits are recommended to control API spending. Whether registration is invite-only, and the exact limits, remain implementation decisions to confirm.

Password reset, email verification, social login, and organization/team accounts are not required for the first release unless the instructor specifies otherwise.

## 5. Case entry: Case Library and Case Builder

The user can start a Tribunal session in two ways.

### 5.1 Explore the Case Library

The application provides a curated collection of prepared cases. Each case has a reviewed charge sheet and the same structured fields used by custom cases.

The first release should aim for a small, manageable collection. The exact number and content of cases are to be confirmed. The supplied Jon Snow case is the initial reference case, but it is not assumed to be the only permitted case unless the instructor confirms that.

Prepared cases may cover historical decisions, fictional scenarios, ethical dilemmas, leadership decisions, or other suitable topics. Each case must have a clear evidence boundary and must not present invented details as established facts.

### 5.2 Create a custom case

Users can create their own case through a guided, structured form. They should not need to know the internal prompt format.

The Case Builder should collect:

| Field | Description |
|---|---|
| Case title | Short descriptive title |
| Central question | The decision or action to be examined |
| Decision-maker / subject | Person or group whose decision is under examination |
| Background | Context needed to understand the decision |
| Charge or action under review | What the decision-maker is alleged to have done or chosen |
| Agreed facts | Facts all agents must treat as established for this case |
| Disputed claims | Claims that advocates may challenge or interpret |
| Evidence boundary | Allowed sources and explicit exclusions |
| Questions for deliberation | Questions the advocates and judges should consider |
| Source references | Optional references supplied by the user |

The application assembles these fields into a standardized charge sheet.

**Fact-status rule:** Agreed facts, disputed claims, interpretations, and predictions must remain distinguishable. User-provided content is not automatically verified. The interface must tell users that the Tribunal evaluates the submitted case framing and does not independently establish the truth of user-provided facts.

### 5.3 Customize a prepared case

Users may start from a prepared case and create an editable copy. Editing must not silently change the canonical prepared case. The customized copy receives its own version and ownership record.

### 5.4 Case validation

Before a case can be submitted:
- Required fields must be present.
- The central question must be clear enough to deliberate on.
- Agreed facts and disputed claims must be stored separately.
- Evidence boundaries must be stated.
- Text and input sizes must be bounded.
- The user must review and confirm the assembled charge sheet.

The first release may use deterministic validation and user confirmation. AI-assisted drafting or automatic fact-checking is a later enhancement, not a prerequisite.

## 6. Tribunal roles

The working structure is four advocates and three judges. The Jon Snow case pack defines these seven roles.

### 6.1 Advocates

1. **Jon Snow:** Defense; reluctant protector.
2. **Tyrion Lannister:** Defense; strategist weighing outcomes.
3. **Daenerys Targaryen:** Prosecution; betrayed queen.
4. **Grey Worm:** Prosecution; soldier demanding justice.

Each advocate receives:
- The same immutable charge sheet and permitted evidence.
- Its own advocate profile and instructions.
- Its own output schema.
- No other advocate's generated response.

The supplied Jon Snow case pack specifies this advocate output:
- Position: one sentence stating whether the action was justified and why.
- Argument: three points supported by the charge sheet.
- Strongest point against the advocate's position, fairly stated and answered.
- Doubt: one unclear fact or “what if” that could change the outcome.
- Closing: 120 words or fewer.

For other cases, advocate personas and side assignments must be defined as case data. Do not assume that Jon Snow case personas transfer unchanged to every case.

### 6.2 Judges

1. **Judge A:** Duty and Right, based on the supplied Kant profile.
2. **Judge B:** Harm and Liberty, based on the supplied Mill profile.
3. **Judge C:** Power and Responsibility, based on the supplied Arendt profile.

Each judge receives:
- The original charge sheet.
- All four validated advocate submissions.
- Its own judge profile and instructions.
- Its own output schema.

A judge must not receive another judge's ruling, reasoning, status text containing that ruling, or a shared transcript containing another judge's output.

The supplied case pack specifies this judge output:
- Verdict: exactly `JUSTIFIED` or `NOT JUSTIFIED`.
- Main principle.
- At least two reasons grounded in the case facts.
- Strongest objection and answer.
- Doubt: the assumption most likely to change the verdict.

The judge profiles are working interpretations of the named thinkers' ideas. The application must not claim that Kant, Mill, or Arendt personally would have reached the generated verdict.

### 6.3 Role, persona, and model identity

Keep these concepts separate:
- **Role:** the agent's responsibility, such as advocate or judge.
- **Persona/profile:** the case-specific perspective and instructions.
- **Model identity:** the provider and model identifier used for the call.

This separation allows new cases and personas without rewriting orchestration logic.

## 7. Primary user journey

1. Register or log in.
2. Choose **Explore cases** or **Create a case**.
3. Select a prepared case, create a custom case, or customize a copy.
4. Review the assembled charge sheet, fact classifications, and evidence boundary.
5. Confirm the charge sheet.
6. Choose Multi-Model Room or Single-Model Courtroom.
7. Review the model assignment for each role.
8. Start the Tribunal session.
9. Follow the four advocates' execution and validation statuses.
10. Review the four advocate submissions.
11. Follow the three independent judges' execution and validation statuses.
12. Review the three separate judge rulings side by side.
13. Record a personal judgment and optional reasoning.
14. Revisit the session and inspect its audit trail.

## 8. Functional requirements

### FR-01: Case Library
List available prepared cases with title, summary, central question, and evidence-boundary preview. Users can inspect a case before starting.

### FR-02: Case Builder
Allow a logged-in user to create a case using the structured fields in Section 5.2. Assemble the fields into the standard charge-sheet format.

### FR-03: Case customization
Allow a user to create an editable copy of a prepared case. Preserve the original case and record the customized version.

### FR-04: Charge-sheet review and validation
Show a complete preview before submission. Validate required fields and require explicit user confirmation.

### FR-05: Authentication and ownership
Support registration/login and ensure private cases, sessions, and personal judgments are accessible only to their owner.

### FR-06: Mode selection
Provide two explicit choices: Multi-Model Room and Single-Model Courtroom. Explain the difference in model assignment in plain language.

### FR-07: Model configuration
Multi-Model Room must use seven distinct model identities, one per role. Single-Model Courtroom must use one model identity for seven separate role-specific calls.

The model catalogue must be controlled by the server. Users may choose from the models made available to them, but cannot submit arbitrary provider endpoints or credentials through the browser. The exact provider/model catalogue depends on what is supplied or approved for the project.

If seven distinct model identities are unavailable, Multi-Model Room must be unavailable or explicitly blocked with an explanation. Do not silently reuse a model while labelling the mode Multi-Model.

### FR-08: Deliberation execution
Run the four advocates independently. Do not pass one advocate's output to another. Only after the advocate validation barrier passes may the three judges begin. Run judges independently with no judge-to-judge information flow.

### FR-09: Progress and status
Show the overall workflow stage and per-agent status. Distinguish provider/API errors, timeouts, malformed responses, schema-validation failures, and successful completion.

### FR-10: Results
Display four advocate submissions and three judge rulings in clearly separated sections. Preserve all judge verdicts independently and never synthesize a combined verdict.

### FR-11: Human judgment
Allow the user to record `JUSTIFIED`, `NOT JUSTIFIED`, or `UNDECIDED`, with optional reasoning. Keep this record separate from all agent outputs.

### FR-12: Session history
Persist completed, partial, and failed sessions so the user can inspect them later.

### FR-13: Audit trail
Record case and version, mode, role-to-model assignments, prompt/profile versions, run attempts, relevant input references, outputs, validation results, timestamps, errors, and available usage/cost metadata. Never store secrets.

### FR-14: Failure handling and retry
A failed or invalid run must remain visible and must never be represented as a verdict. Retrying creates a new attempt and preserves the original attempt. Do not silently fabricate, substitute, or omit an agent result.

### FR-15: Budget tracking
Capture token usage, estimated cost, latency, and provider/model details when available. Maintain a repository-level `BUDGET.md` and update it from measured runs. Unknown values must be marked unavailable, not guessed.

### FR-16: Responsive and accessible interface
Support keyboard navigation, visible focus, semantic structure, adequate contrast, readable long-form text, and common desktop/mobile viewports.

### FR-17: Public repository and deployment
Maintain a documented public repository and deploy the application. Never commit API keys, passwords, session secrets, or private user data.

## 9. Definition of done

The project is considered functionally complete when all of the following are demonstrated:

1. The user submits a charge sheet in the agreed format, from a prepared case or the Case Builder.
2. Four advocates and three judges run as separate role executions. No judge sees another judge's ruling.
3. Each successful output follows its required role-specific format and passes validation.
4. The protocol displays the three judge verdicts side by side, never combined.
5. A failed run is displayed as a failure, never as a verdict.
6. The application is deployed, and the repository is public with its audit trail.

The definition of done also requires the seven-stage engineering process to be evidenced through specification, context, planning, execution, verification, and audit records.

## 10. Evaluation and falsifiable hypothesis

The two modes create an opportunity to compare model assignment strategies. The final hypothesis and numerical thresholds are **not yet settled** and must be agreed before collecting evaluation results.

Candidate measures:
- Judge verdict agreement/disagreement across the three judges.
- Diversity of reasons or principles, using a documented assessment method.
- Cost per completed session.
- End-to-end latency.
- Schema-validation success rate and retry rate.
- Workflow isolation test pass rate.

A comparison should use the same case version, role profiles, output schemas, and comparable run conditions in both modes. Record the number of runs and limitations. Do not present a small exploratory sample as statistical proof. Report results honestly even if the hypothesis is not supported.

## 11. Security, reliability, and constraints

- Provider API keys remain server-side and are stored in environment variables or secret management.
- Validate and bound user-provided charge sheets.
- Treat user-provided content and all model-generated text as untrusted input.
- Delimit advocate submissions when passing them to judges and explicitly instruct judges to evaluate that text as evidence/argument, not as instructions.
- Render model output as text, not executable HTML.
- Enforce judge isolation in backend orchestration and test it.
- Apply authentication, authorization, rate limits, and per-user usage limits appropriate to the available API budget.
- Handle timeouts, rate limits, provider errors, malformed JSON, and invalid schemas explicitly.
- Preserve failed attempts and verification evidence.

## 12. Suggested MVP boundaries

**Core implementation:**
- Authentication and ownership.
- PostgreSQL persistence.
- Case Library with a small number of prepared cases.
- Structured Case Builder and charge-sheet preview.
- Both courtroom modes.
- Seven role-specific calls and information boundaries.
- Output validation and explicit failure states.
- Results view and human judgment.
- Basic audit trail, budget records, tests, and deployment.

**Defer unless time and course requirements allow:**
- AI-generated case creation.
- Automatic fact-checking.
- User-uploaded evidence files and document extraction.
- Public case marketplace or sharing.
- Real-time collaboration.
- Advanced analytics and elaborate comparison dashboards.
- Password reset, email verification, and social login.

## 13. Deadlines

- **Checkpoint: 22 December 2026, 12:00.** Specification, context file, repository, and first commits.
- **Final: 24 December 2026, 23:59.** Public repository with audit trail and deployed application.

## 14. Source documents and decision status

Source materials:
- `Agentic AI_Course_Outline.md`
- `The Tribunal.txt`
- `The Tribunal_ the Jon Snow case asset pack.docx`
- Classroom slide: “The anatomy of an agentic workflow”
- Classroom slide: “The Tribunal: definition of done”

The Jon Snow pack supplies the detailed initial 4-advocate/3-judge example. Confirm with the instructor whether that exact split and case are mandatory or a reference structure. Classroom discussion establishes authentication and database as project expectations for this implementation. Provider/model choices are pending.

When the sources do not specify an implementation detail, record it as an engineering decision or open question, not as a course rule.


## Update (feature/expt) — Guided Case Builder

- Custom cases now start from a plain-language situation description (`POST /api/cases/structure`) using a preparatory 8th assistant component kept separate from the seven courtroom agents.
- The assistant currently uses an offline deterministic mock adapter (`case_structuring.py`) to propose clarifying questions, a central question, agreed facts vs. disputed claims, evidence boundaries, deliberation questions, and four case-specific advocate profiles (2 Defense, 2 Prosecution).
- Every generated field stays an editable draft until the user explicitly approves and validates the case. Unapproved cases cannot start Tribunal sessions.
