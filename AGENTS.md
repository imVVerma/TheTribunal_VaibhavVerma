# AGENTS.md

## Read these documents first

Before changing the project, read:
1. `SPEC.md` for product intent, requirements, definition of done, and scope.
2. `CONTEXT.md` for settled decisions, domain constraints, and working rules.
3. `ARCHITECTURE.md` for system boundaries, data flow, run lifecycle, and validation.
4. `DESIGN.md` for interface behavior and accessibility.
5. `BUDGET.md` before and after work involving model calls, evaluation runs, or paid APIs.
6. `AUDIT_LOG.md` to review prior turns and append a new turn entry after completing work.

If documents conflict, do not silently choose one. Identify the conflict and ask the developer or propose a documented resolution. `SPEC.md` defines product requirements; `CONTEXT.md` preserves project decisions; `ARCHITECTURE.md` describes the proposed technical design; `DESIGN.md` describes the interface.

## Follow the seven-stage workflow

Use the course's framework:
1. **Intent:** Confirm the goal of the task.
2. **Specification:** Identify relevant requirements and acceptance criteria.
3. **Context:** Read the relevant project files and inspect the existing code.
4. **Plan:** State a short implementation plan and verification approach.
5. **Execution:** Make small, focused changes.
6. **Verification:** Run relevant tests, type checks, linting, and builds. Inspect results.
7. **Audit trail:** Summarize changes, commands/tests, outcomes, limitations, and decisions.

The workflow is iterative. If verification fails, fix the issue or report it honestly. Do not proceed as if it passed.

## Project invariants

- Preserve both courtroom modes.
- Multi-Model Room requires seven distinct model identities.
- Single-Model Courtroom uses one model identity for seven separate role calls.
- The working role structure is four advocates and three judges, subject to instructor confirmation.
- Advocates do not receive other advocates' outputs.
- Judges run only after all four advocate outputs pass validation in the MVP.
- Each judge receives the charge sheet and all four validated advocate outputs, but no other judge's output.
- Never combine the three judge verdicts.
- Never represent a failed or invalid run as a verdict.
- Retrying creates a new attempt and preserves the prior attempt.
- The human user's judgment remains separate from agent outputs.
- Keep role, persona, and model identity separate.
- Keep provider credentials and authentication secrets out of the frontend, repository, and logs.
- Treat user-provided case content and model outputs as untrusted.
- Preserve the distinction between agreed facts, disputed claims, interpretations, and predictions.

## Implementation expectations

- Inspect the current repository before creating or moving files.
- Reuse existing patterns where sensible; avoid unnecessary rewrites.
- Keep changes small and coherent.
- Keep case data, role profiles, prompts, schemas, providers, orchestration, persistence, and UI separated.
- Use typed request/response models and server-side validation.
- Enforce ownership and information boundaries in backend logic.
- Use mocked provider adapters for deterministic tests.
- Do not invent provider APIs, model identifiers, or capabilities.
- Do not hard-code secrets or place them in client-visible configuration.
- Do not add dependencies without a reason.
- Update documentation when behavior or decisions change.
- Do not implement optional features at the expense of the definition of done.

## Before finishing a task

Report:
- What changed.
- Which requirements were addressed.
- Files changed.
- Tests and commands run, with pass/fail results.
- What remains unverified.
- Any new decisions or open questions.
- Any model usage, token counts, cost, or unavailable cost data relevant to `BUDGET.md`.
- An updated entry in `AUDIT_LOG.md` linking the turn to commits and verification evidence.

Never claim that a test, API call, deployment, or feature succeeded unless you observed evidence of success.

## Tooling note

The course materials mention OpenCode, while the developer has chosen to use Antigravity as the primary coding agent. Keep project instructions tool-agnostic where possible, and confirm with the instructor that Antigravity is acceptable for assessment. Because Antigravity stores conversation transcripts outside the repository, preserve prompts, plans, decisions, and verification records inside `AUDIT_LOG.md` (and commit before each build turn) so the repository contains a complete record of work.
