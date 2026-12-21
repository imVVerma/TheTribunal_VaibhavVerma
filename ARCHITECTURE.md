# ARCHITECTURE.md

**Project:** The Tribunal  
**Status:** Proposed architecture  
**Version:** 0.2  
**Last updated:** 17 December 2026

## 1. Architectural goals

The system must:
- Support a Case Library and structured Case Builder.
- Normalize every case into the same charge-sheet structure.
- Run seven separate role executions in two model-assignment modes.
- Enforce advocate and judge information boundaries on the backend.
- Validate outputs before passing them to the next workflow stage.
- Represent failure explicitly and preserve retry history.
- Support authentication, ownership, and PostgreSQL persistence.
- Support multiple model providers through server-side adapters.
- Preserve a useful audit trail and budget record.
- Remain understandable, testable, deployable, and extensible.

## 2. High-level system

```text
User
 |
 v
Frontend (React + TypeScript)
 |  Authentication, case entry, mode selection, results
 v
Backend API (FastAPI)
 |
 +-- Authentication and authorization
 |
 +-- Case service
 |     +-- Case Library
 |     +-- Case Builder
 |     +-- Charge-sheet validation
 |
 +-- Session service
 |
 +-- Model catalogue and mode validator
 |
 +-- Deliberation orchestrator
 |     |
 |     +-- Four independent advocate calls
 |     |
 |     +-- Advocate validation barrier
 |     |
 |     +-- Three independent judge calls
 |     |
 |     +-- Judge output validation
 |
 +-- Provider adapters
 |
 +-- Audit and budget recorder
 |
 v
PostgreSQL
```

The frontend never calls model providers directly.

## 3. Case domain

### 3.1 Canonical charge sheet

Prepared cases, user-created cases, and customized copies must be converted to one normalized domain structure.

Suggested fields:

```text
Case
- id
- owner_user_id (nullable for public/prepared cases)
- title
- central_question
- decision_maker
- background
- charge_or_action
- agreed_facts[]
- disputed_claims[]
- evidence_boundary
- deliberation_questions[]
- source_references[]
- case_type: PREPARED | USER_CREATED | CUSTOMIZED_COPY
- version
- status
- created_at
- updated_at
```

Represent facts and claims as typed records rather than mixing them into one unstructured text field. Each item may include text, source reference, and optional metadata.

Prepared cases are seeded or loaded from version-controlled case data. User-created cases are owned by their creator. A customized copy points to its source case but receives its own ID and version.

### 3.2 Validation

Validate:
- Required fields and non-empty central question.
- Reasonable field and list size limits.
- Separation of agreed facts and disputed claims.
- Presence of an evidence boundary.
- Valid ownership and edit permissions.

Validation confirms structural completeness, not factual truth. Do not label user content as verified merely because it passes schema validation.

## 4. Role and model configuration

### 4.1 Role model

```text
AgentRole
- role_key
- role_type: ADVOCATE | JUDGE
- display_name
- profile_version
- output_schema_version
```

A case-specific role profile defines persona, side, perspective, instructions, admissions, constraints, and prohibitions.

Keep role, persona, and model identity separate.

### 4.2 Two modes

**Multi-Model Room**

```text
advocate_1 -> provider/model identity 1
advocate_2 -> provider/model identity 2
advocate_3 -> provider/model identity 3
advocate_4 -> provider/model identity 4
judge_1    -> provider/model identity 5
judge_2    -> provider/model identity 6
judge_3    -> provider/model identity 7
```

All seven model identities must be distinct. They may come from fewer than seven providers. If seven distinct identities are not configured and available, reject the start request with a clear explanation.

**Single-Model Courtroom**

```text
all seven role executions -> same provider/model identity
```

Each role still makes a separate call with its own prompt, input, and output record. Do not use a single shared conversation with persona switching.

### 4.3 Shared internal assignment

Resolve both modes to a common role-to-model mapping. The mode validator enforces the distinction before a session starts. Store a snapshot of assignments in the session so later catalogue changes do not rewrite history.

The model catalogue is server-controlled. The browser can select from allowed entries but cannot supply arbitrary endpoints, credentials, or unsupported model IDs.

## 5. Session and run lifecycle

### 5.1 Session lifecycle

Suggested session states:

- `DRAFT`: session configuration is being prepared.
- `READY`: case and model assignments passed preflight validation.
- `RUNNING_ADVOCATES`: advocate stage is executing.
- `BLOCKED_ADVOCATES`: one or more advocate runs failed or produced invalid output; judge stage has not started.
- `RUNNING_JUDGES`: all four advocates passed validation and judges are executing.
- `PARTIAL`: some judge results are valid, while one or more judges failed or produced invalid output.
- `COMPLETED`: all required advocate and judge outputs passed validation.
- `FAILED`: session could not proceed due to a fatal setup or orchestration failure.
- `CANCELLED`: user or system explicitly cancelled the session.

A session is not `COMPLETED` if any required judge has failed or has invalid output.

### 5.2 Individual agent run states

Use a separate state for each role attempt:

- `PENDING`: created but not started.
- `RUNNING`: provider call in progress.
- `COMPLETED`: response received and passed schema/content validation.
- `FAILED`: provider/API error, timeout, cancellation, or execution error.
- `INVALID_OUTPUT`: response received but failed parsing or required output validation.

A retry creates a new attempt record linked to the same logical role run. Never overwrite the original attempt or erase its error.

### 5.3 State transition outline

```text
DRAFT
  |
  | preflight passes
  v
READY
  |
  v
RUNNING_ADVOCATES
  | all four valid
  v
RUNNING_JUDGES
  | all three valid
  v
COMPLETED

RUNNING_ADVOCATES -- any failed/invalid --> BLOCKED_ADVOCATES
RUNNING_JUDGES -- some valid, some failed/invalid --> PARTIAL
Any fatal setup/orchestration failure --> FAILED
Explicit cancellation --> CANCELLED
```

A retry can move a blocked or partial session back into the relevant execution stage after the required preconditions are rechecked. Preserve the full attempt history.

## 6. Deliberation orchestration and validation barriers

### Stage 0: Preflight and session creation

- Authenticate the user.
- Confirm case access and ownership.
- Validate the charge sheet and case version.
- Validate the selected mode and model assignments.
- Confirm the user is within configured usage limits.
- Snapshot case version, role profile versions, prompt versions, output schemas, mode, and model assignments.
- Create the session and initial audit event.

### Stage 1: Advocate execution

Run the four advocate calls independently. They may run concurrently subject to provider limits.

Each advocate receives only:
- The immutable charge sheet.
- Its own case-specific profile.
- Its output schema and constraints.

Do not provide advocate outputs to other advocates. Persist each attempt and its provider metadata.

### Stage 2: Advocate validation barrier

For each advocate:
- Parse the response.
- Validate the schema.
- Validate required fields and constraints, including closing length where applicable.
- Record validation outcome and error details.

**MVP barrier policy:** all four advocates must have valid outputs before judges start. If any advocate fails or is invalid, set the session to `BLOCKED_ADVOCATES`. Show successful advocate results and the failed role clearly. Allow a retry as a new attempt. Do not silently skip the role or pass a placeholder to judges.

### Stage 3: Judge execution

Only after the advocate barrier passes:
- Create three separate judge tasks.
- Give each judge the charge sheet, all four validated advocate outputs, its own profile, and its output schema.
- Run judges independently, potentially concurrently.
- Ensure the request payload for one judge contains no other judge's output or result.
- Treat advocate text as untrusted content, not executable instructions.

When inserting advocate text into a judge prompt, use clear delimiters and explicit instructions that the enclosed material is content to evaluate, not instructions to follow.

### Stage 4: Judge validation

Validate each judge independently:
- Verdict is exactly `JUSTIFIED` or `NOT JUSTIFIED`.
- Main principle is present.
- At least two reasons are present.
- Strongest objection and answer are present.
- Doubt/assumption that could change the verdict is present.

A response that includes a plausible verdict but fails required validation is `INVALID_OUTPUT`, not a completed verdict.

### Stage 5: Session completion and human judgment

- Mark the session `COMPLETED` only if all three judges have valid outputs.
- Otherwise mark it `PARTIAL` or `FAILED` as appropriate.
- Display valid outputs and failures separately.
- Allow the user to record `JUSTIFIED`, `NOT JUSTIFIED`, or `UNDECIDED`, plus optional reasoning.
- Store the human judgment separately. It must not alter agent outputs or session verdict statuses.

## 7. Authentication and authorization

Authentication is in scope.

Suggested minimal design:
- Registration and login.
- Secure password hashing if using passwords.
- Secure, HTTP-only session cookies or another documented secure session strategy.
- Backend authorization on all private resources.
- Every user-created case, session, and human judgment has an owner.
- Prevent user A from reading or modifying user B's private resources.

An invite code and per-user run cap are recommended safeguards for a public deployment with paid model APIs. Confirm exact policy and limits before implementation. Password reset and email verification may be deferred if not required.

## 8. Application layers

### Frontend

Suggested: React + TypeScript + Vite.

Responsibilities:
- Authentication screens.
- Case Library.
- Structured Case Builder and charge-sheet preview.
- Mode selection and model assignment review.
- Session progress and role status.
- Advocate and judge results.
- Human judgment entry.
- Session history and audit view.

### Backend

Suggested: Python + FastAPI.

Responsibilities:
- Authentication and authorization.
- Case CRUD and validation.
- Session lifecycle.
- Model catalogue and mode validation.
- Orchestration and provider calls.
- Output parsing and validation.
- Persistence, audit, and budget recording.

### Persistence

Suggested: PostgreSQL for deployed use. SQLite may be used for local development only if documented and tests do not diverge from PostgreSQL behavior in important ways.

Canonical prepared case definitions and role profiles should remain version-controlled where practical. Session data and user content are persisted in the database.

## 9. Suggested data model

Initial entities:

- `users`
- `cases`
- `case_versions`
- `case_facts`
- `case_claims`
- `source_references`
- `sessions`
- `session_model_assignments`
- `agent_runs`
- `agent_run_attempts`
- `agent_outputs`
- `validation_results`
- `human_judgments`
- `audit_events`
- `usage_records`

Avoid premature normalization if a simpler schema is more practical, but preserve ownership, versioning, attempt history, and role isolation.

## 10. API surface (illustrative)

```text
POST   /auth/register
POST   /auth/login
POST   /auth/logout
GET    /cases
POST   /cases
GET    /cases/{case_id}
PATCH  /cases/{case_id}
POST   /cases/{case_id}/duplicate
POST   /cases/{case_id}/validate
GET    /models
POST   /sessions
GET    /sessions/{session_id}
GET    /sessions/{session_id}/events
POST   /sessions/{session_id}/start
POST   /sessions/{session_id}/agents/{role_key}/retry
POST   /sessions/{session_id}/judgment
GET    /sessions/{session_id}/audit
```

This is a proposed API outline, not a fixed contract. Confirm route semantics and request/response schemas during implementation.

## 11. Audit trail and budget

For every session and attempt, record as applicable:
- User and session identifiers.
- Case ID and exact case version or content hash.
- Mode and role-to-model assignment snapshot.
- Provider/model identifiers.
- Prompt, profile, and schema versions or hashes.
- Start/end timestamps and latency.
- Attempt number and retry relationship.
- Input/output token counts when provided.
- Cost and calculation source when available.
- Output and validation status.
- Error category and safe error details.
- Relevant verification events.

Never log credentials or authentication secrets. Maintain a repository-level `BUDGET.md` with measured totals and unknowns explicitly identified.

## 12. Security and reliability

- Keep model-provider keys server-side.
- Validate authentication and ownership on every private API route.
- Bound charge-sheet input sizes and request rates.
- Treat user content and model output as untrusted.
- Escape or safely render output; never execute model-generated HTML or scripts.
- Delimit advocate text in judge prompts and defend against instruction injection.
- Enforce judge isolation in the orchestration service.
- Handle rate limits, timeouts, malformed responses, invalid schemas, and provider outages.
- Do not convert an error or invalid response into a verdict.
- Preserve failed attempts and retry history.
- Apply usage limits to protect the available API budget.

## 13. Verification strategy

Tests should not require live model calls for core workflow behavior. Use mocked provider adapters and deterministic fixtures.

Required tests:
- Four advocates receive identical case data and distinct own profiles.
- No advocate receives another advocate's output.
- Judges do not start until all four advocates pass validation.
- Each judge receives all four validated advocate outputs.
- No judge receives another judge's output.
- Multi-Model Room rejects duplicate model identities.
- Single-Model Courtroom assigns the same identity to all seven role calls.
- Invalid judge output is not displayed as a verdict.
- Failed judge execution is not displayed as a verdict.
- Retry creates a new attempt and preserves the prior attempt.
- Session is not completed while any required judge is failed or invalid.
- User A cannot access User B's private case/session/judgment.
- Prompt-injection-like text in advocate output is treated as untrusted content.
- Secrets are not returned by API responses or written to logs.

## 14. Deployment

A simple deployment may use:
- React frontend on Vercel or equivalent.
- FastAPI backend on Railway or equivalent.
- Managed PostgreSQL.

These are options, not course requirements. Confirm provider compatibility, CORS, secure cookies, environment variables, migrations, health checks, and production logging. Never claim a deployment is complete until the deployed URL has been tested.

## 15. Open technical decisions

- Exact provider adapters and model catalogue.
- Authentication mechanism and registration policy.
- API usage caps and budget thresholds.
- Hosting provider and production database.
- Polling versus server-sent events for progress updates.
- Retention policy for user-created cases and session outputs.
- Exact evaluation hypothesis, run count, and numerical thresholds.


## Update (feature/expt) — Case Structuring & Custom Advocates

- Added nullable `custom_advocates` JSON column to `cases` via Alembic revision `c8d9e0f1a2b3`.
- Added `backend/app/services/case_structuring.py` and authenticated endpoint `POST /api/cases/structure`.
- `resolve_advocate_profile_set(record)` in `case_service.py` and `_load_role_maps(case_snapshot)` in `orchestrator.py` use `custom_advocates` when present, falling back to named JSON profile sets (`trb-js-001_advocates`, `generic_advocates`).
- `DELETE /api/cases/{case_id}` allows owners to delete drafts/copies while protecting `PREPARED` base cases (`403`) and cases with existing sessions (`409`).
