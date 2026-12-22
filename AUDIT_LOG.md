# AUDIT_LOG.md

**Project:** The Tribunal (`TheTribunal_VaibhavVerma`)  
**Repository:** https://github.com/imVVerma/TheTribunal_VaibhavVerma.git  
**Coding Agent:** Antigravity (note: confirm instructor acceptance vs. OpenCode; all plans, prompts, decisions, and verification outputs are recorded here so the audit trail lives inside the repository)

## Purpose

This file preserves the engineering audit trail linking **Intent → Specification → Context → Plan → Execution → Verification → Audit trail** across every meaningful build turn.

### Rules for every turn
1. Commit before starting a new agent build turn (`git status` clean, clear commit message explaining what changed and why).
2. Log each meaningful turn below using the entry template.
3. Record exact commands/tests executed and observed pass/fail output—never claim verification without evidence.
4. Keep secrets, API keys, and credentials out of this log.
5. Update `BUDGET.md` whenever model runs or paid API calls occur.

---

## Session / Turn Log

### Turn 001 — Foundation Audit & Repository Initialization
- **Date:** 2026-12-17
- **Agent / Tool:** Antigravity (planning & documentation setup; no application code written)
- **Workflow stages covered:** Intent, Specification, Context, Plan, Audit trail
- **Goal:** Review course materials and existing foundation documents, initialize a clean flat Git repository connected to GitHub, and add missing repository-check artifacts (`README.md`, `AUDIT_LOG.md`, `.gitignore`).
- **Inputs reviewed:**
  - `Agentic AI_Course_Outline.md`
  - `The Tribunal.txt`
  - `The Tribunal_ the Jon Snow case asset pack.docx` (`TRB-JS-001`)
  - Classroom slides (`The Tribunal: definition of done`, `The anatomy of an agentic workflow`)
  - Foundation bundle (`AGENTS.md`, `SPEC.md`, `CONTEXT.md`, `ARCHITECTURE.md`, `DESIGN.md`, `BUDGET.md`)
- **Files created / updated:**
  - Flattened foundation docs into repository root: `AGENTS.md`, `SPEC.md`, `CONTEXT.md`, `ARCHITECTURE.md`, `DESIGN.md`, `BUDGET.md`
  - Created `README.md`
  - Created `AUDIT_LOG.md`
  - Created `.gitignore`
  - Updated `AGENTS.md` and `CONTEXT.md` with repository URL, audit-log workflow rules, and milestone split (majority complete by Dec 22 checkpoint; polish/live eval/deployment verification by Dec 24 final)
- **Key decisions recorded:**
  - Remote repository: `https://github.com/imVVerma/TheTribunal_VaibhavVerma.git`
  - Target delivery split: build majority of core application by Dec 22 (12:00) checkpoint; reserve Dec 22–24 for polish, live mode-comparison runs, `BUDGET.md` updates, and final deployment verification.
  - Primary coding agent: Antigravity (pending instructor confirmation vs. OpenCode; `AUDIT_LOG.md` maintained in-repo to satisfy the agent-work record requirement).
  - Provider/models & falsifiable hypothesis thresholds remain open until models are selected.
- **Verification run:**
  - Verified remote connectivity via `git ls-remote https://github.com/imVVerma/TheTribunal_VaibhavVerma.git` (empty repository confirmed).
  - Verified clean initial commit in local `main` branch (`git status`, `git log -1`).
- **Open items for next turn:**
  - Confirm OpenCode vs. Antigravity policy with instructor.
  - Settle falsifiable hypothesis thresholds (`SPEC.md` §10) and model/provider selection once available.
  - Turn 002: Extract `TRB-JS-001` case and role-profile data from the asset pack and scaffold backend + frontend + tests.

### Turn 002 — Extract TRB-JS-001 Data & Scaffold Monorepo
- **Date:** 2026-12-17
- **Agent / Tool:** Antigravity
- **Workflow stages covered:** Context, Plan, Execution, Verification, Audit trail
- **Pre-turn commit:** `fc92757` (`Modify course term in README`, fast-forwarded from `origin/main`)
- **Goal / Prompt summary:** Extract the Jon Snow reference case (`TRB-JS-001`) and all seven role profiles into version-controlled data files, and scaffold the FastAPI backend and React + TypeScript frontend with initial schema and smoke tests.
- **Plan:** Create `data/cases/trb-js-001.json`, `data/profiles/trb-js-001_advocates.json`, `data/profiles/default_judges.json`, `.env.example`, `backend/` FastAPI + Pydantic schemas + `pytest` tests, and `frontend/` React + Vite + Vitest scaffold; verify backend tests and frontend tests + build pass.
- **Files changed:**
  - Added `.env.example`
  - Added `data/cases/trb-js-001.json`, `data/profiles/trb-js-001_advocates.json`, `data/profiles/default_judges.json`
  - Added `backend/requirements.txt`, `backend/pyproject.toml`, `backend/app/__init__.py`, `backend/app/config.py`, `backend/app/schemas/__init__.py`, `backend/app/schemas/case.py`, `backend/app/services/__init__.py`, `backend/app/services/data_loader.py`, `backend/app/main.py`, `backend/tests/test_case_data_and_schemas.py`
  - Added `frontend/package.json`, `frontend/package-lock.json`, `frontend/tsconfig.json`, `frontend/vite.config.ts`, `frontend/index.html`, `frontend/src/testSetup.ts`, `frontend/src/types/tribunal.ts`, `frontend/src/index.css`, `frontend/src/App.tsx`, `frontend/src/main.tsx`, `frontend/src/App.test.tsx`
  - Updated `README.md` and `AUDIT_LOG.md`
- **Verification run:**
  - Backend: `.\.venv\Scripts\pytest.exe -v` in `backend/` → **4 passed** (`test_trb_js_001_case_and_profiles_load_cleanly`, `test_advocate_output_enforces_three_points_and_120_word_closing`, `test_judge_output_rejects_undecided_and_requires_two_reasons`, `test_api_health_and_prepared_case_endpoints`).
  - Frontend: `npm test` in `frontend/` → **1 passed** (`src/App.test.tsx`).
  - Frontend build: `npm run build` (`tsc -b && vite build`) in `frontend/` → **passed** (`dist/` built cleanly).
- **Unverified / limitations:**
  - Database persistence, user authentication/ownership, Case Builder write APIs, 7-role LLM orchestration, and live provider adapters are not implemented yet (scheduled for Turns 003–005).
  - Frontend fetch of `/api/cases` against a live running `uvicorn` server in a browser was not run yet (unit test mocked `fetch`; API endpoints were tested via FastAPI `TestClient`).
- **Decisions / Spec updates:** None (`TRB-JS-001` facts, disputed claims, evidence boundary, and role limits extracted directly from the course asset pack).
- **Model / API usage:** None (`BUDGET.md` unchanged; no LLM API calls made).

### Turn 003 — Database Schema, Alembic Migrations, Auth & Ownership
- **Date:** 2026-12-17
- **Agent / Tool:** Antigravity
- **Workflow stages covered:** Specification, Context, Plan, Execution, Verification, Audit trail
- **Pre-turn commit:** `efacc13` (`Turn 002: Extract TRB-JS-001 data and scaffold backend/frontend`)
- **Goal / Prompt summary:** Implement the relational data model, Alembic migrations, HTTP-only session authentication, optional invite-code guard, prepared-case DB seeding, and backend ownership checks.
- **Plan:** Add SQLAlchemy ORM models (`users`, `user_sessions`, `cases`, `tribunal_sessions`, `agent_runs`, `agent_run_attempts`, `human_judgments`, `audit_events`, `usage_records`), initialize Alembic and generate the initial migration, implement scrypt password hashing + HMAC-hashed session cookies + `/api/auth/*` and `/api/sessions*` ownership-checked routes, and verify with `alembic upgrade head` and `pytest`.
- **Files changed:**
  - Updated `backend/requirements.txt` (added `alembic`)
  - Added `backend/app/db.py`, `backend/app/models/__init__.py`, `backend/app/models/entities.py`
  - Added `backend/alembic.ini`, `backend/alembic/env.py`, `backend/alembic/README`, `backend/alembic/script.py.mako`, `backend/alembic/versions/b578f32f002f_initial_schema.py`
  - Added `backend/app/services/security.py`, `backend/app/services/seeder.py`
  - Added `backend/app/schemas/auth.py`, `backend/app/dependencies/__init__.py`, `backend/app/dependencies/auth.py`
  - Added `backend/app/routers/__init__.py`, `backend/app/routers/auth.py`, `backend/app/routers/sessions.py`
  - Updated `backend/app/main.py` (lifespan DB init/seeding + auth/sessions routers)
  - Added `backend/tests/test_auth_and_ownership.py`
  - Updated `.gitignore`, `README.md`, and `AUDIT_LOG.md`
- **Verification run:**
  - Alembic migration: `.\.venv\Scripts\alembic.exe revision --autogenerate -m "initial schema"` and `.\.venv\Scripts\alembic.exe upgrade head` against SQLite → **passed** (all 9 tables created cleanly).
  - Backend: `.\.venv\Scripts\pytest.exe -v` in `backend/` → **10 passed** (6 new auth/seeding/ownership tests + 4 existing schema/case tests).
- **Unverified / limitations:**
  - PostgreSQL migration execution against a live Postgres server has not been run yet (verified against SQLite; `psycopg` driver not added yet until deployment target is selected).
  - Case Builder CRUD (`POST /api/cases`, `PATCH`, `duplicate`, `validate`) and 7-role orchestration are scheduled for Turns 004–005.
- **Decisions / Spec updates:**
  - Authentication uses server-side `user_sessions` with HMAC-SHA256 hashed tokens and HTTP-only `SameSite=Lax` cookies (`tribunal_session`), plus optional `INVITE_CODE` gating via `.env`.
  - Passwords are hashed with Python stdlib `hashlib.scrypt` (`n=16384, r=8, p=1`) and random 16-byte per-user salts.
- **Model / API usage:** None (`BUDGET.md` unchanged; no LLM API calls made).

### Turn 004 — Case Library, Case Builder CRUD, Duplication & Validation
- **Date:** 2026-12-17
- **Agent / Tool:** Antigravity
- **Workflow stages covered:** Specification, Context, Plan, Execution, Verification, Audit trail
- **Pre-turn commit:** `01aa52f` (`Turn 003: Add DB schema, Alembic migrations, cookie auth, and ownership checks`)
- **Goal / Prompt summary:** Implement database-backed Case Library listing, Case Builder creation/editing, canonical-preserving case duplication, deterministic charge-sheet validation with confirmation, and default generic advocate profiles for custom cases.
- **Plan:** Add `data/profiles/generic_advocates.json`, `get_optional_current_user`, `CaseCreateRequest` / `CaseUpdateRequest` / `CaseValidationReport` schemas, `case_service.py`, `routers/cases.py`, and CRUD/ownership/validation tests; run full `pytest` suite.
- **Files changed:**
  - Added `data/profiles/generic_advocates.json`
  - Updated `backend/app/dependencies/auth.py` (`get_optional_current_user`)
  - Updated `backend/app/schemas/case.py` (`CaseCreateRequest`, `CaseUpdateRequest`, `CaseValidateRequest`, `CaseValidationReport`, `CaseRecordOut`)
  - Added `backend/app/services/case_service.py`, `backend/app/routers/cases.py`
  - Updated `backend/app/main.py` (wired `cases.router`)
  - Updated `backend/tests/test_case_data_and_schemas.py` and added `backend/tests/test_cases_crud_and_validation.py`
  - Updated `README.md` and `AUDIT_LOG.md`
- **Verification run:**
  - Backend: `.\.venv\Scripts\pytest.exe -v` in `backend/` → **13 passed** (covers prepared case listing, custom case CRUD + version bumping, validation overlap detection, canonical immutability, duplication ownership isolation, and all prior auth/schema tests).
- **Unverified / limitations:**
  - Frontend Case Builder UI and 7-role orchestration engine are not implemented yet (scheduled for Turns 005–006).
- **Decisions / Spec updates:**
  - User-authored cases default to `generic_advocates` (`data/profiles/generic_advocates.json`) and `default_judges` so custom cases can run immediately through the 7-role workflow without custom persona authoring.
  - Editing a confirmed custom/copied case resets `is_confirmed=False` and bumps the minor version (`1.0` → `1.1`).
- **Model / API usage:** None (`BUDGET.md` unchanged; no LLM API calls made).

### Turn 005 — Core 7-Role Orchestrator, Validation Barriers, Mocked Providers & Audit APIs
- **Date:** 2026-12-17
- **Agent / Tool:** Antigravity
- **Workflow stages covered:** Specification, Context, Plan, Execution, Verification, Audit trail
- **Pre-turn commit:** `d7149be` (`Turn 004: Add Case Library, Case Builder CRUD, duplication, and validation`)
- **Goal / Prompt summary:** Implement the server-controlled model catalogue, courtroom mode validator, versioned prompt builder with untrusted-content delimiting, provider adapter layer with deterministic mocked models, 7-role orchestrator with advocate/judge validation barriers, retry history preservation, human judgment recording, and audit trail endpoints.
- **Plan:** Add `schemas/session.py`, `services/model_catalogue.py`, `services/prompts.py`, `services/providers.py`, `services/orchestrator.py`, `routers/models.py`, and full `routers/sessions.py`; verify all isolation, barrier, failure, prompt-injection, and ownership behaviors with `pytest`.
- **Files changed:**
  - Updated `backend/app/config.py` (added `max_sessions_per_user` and server-side provider key env fields)
  - Added `backend/app/schemas/session.py`
  - Added `backend/app/services/model_catalogue.py`, `backend/app/services/prompts.py`, `backend/app/services/providers.py`, `backend/app/services/orchestrator.py`
  - Added `backend/app/routers/models.py` and expanded `backend/app/routers/sessions.py`
  - Updated `backend/app/main.py` (wired `models.router`)
  - Added `backend/tests/test_orchestrator_and_isolation.py`
  - Updated `README.md` and `AUDIT_LOG.md`
- **Verification run:**
  - Backend: `.\.venv\Scripts\pytest.exe -v` in `backend/` → **19 passed** (6 new orchestrator/isolation/barrier/injection/retry/partial-failure tests + 13 prior tests).
- **Unverified / limitations:**
  - Live external LLM provider adapters (`openai`, `anthropic`, `gemini`, `openrouter`) are deferred until provider/model selection in Turn 008; current runs use `DeterministicMockProviderAdapter`.
  - Frontend interactive UI (auth, Case Builder, mode selector, deliberation view, 3-judge comparison, human judgment, audit view) is scheduled for Turn 006.
- **Decisions / Spec updates:**
  - All 7 mock catalogue entries (`mock/advocate-alpha..delta`, `mock/judge-kant-lens..arendt-lens`) behave deterministically offline while enforcing the exact same Multi-Model (7 distinct identities) vs. Single-Model (1 identity, 7 calls) constraints.
  - Advocate outputs injected into judge prompts are escaped for `<<<`/`>>>` delimiter breakouts and wrapped with explicit untrusted-material instructions.
- **Model / API usage:** None (`BUDGET.md` unchanged; deterministic offline mock adapter only).

### Turn 006 — Full Interactive React + TypeScript Frontend UI
- **Date:** 2026-12-17
- **Agent / Tool:** Antigravity
- **Workflow stages covered:** Specification, Context, Plan, Execution, Verification, Audit trail
- **Pre-turn commit:** `47110d1` (`Turn 005: Add 7-role orchestrator, barriers, mock providers, judgment & audit APIs`)
- **Goal / Prompt summary:** Build the complete React + TypeScript frontend covering authentication, Case Library, guided Case Builder, case customization, mode/model assignment, deliberation progress and validation barriers, separate 4-advocate & side-by-side 3-judge results, retry controls, personal human judgment, and inspectable audit view.
- **Plan:** Expand `types/tribunal.ts`, add typed `api/client.ts` with cookie credentials, implement `AuthPanel`, `CaseLibraryView`, `CaseBuilderView`, `SessionsListView`, and `SessionDetailView`, style responsively in `index.css` per `DESIGN.md`, and verify with Vitest + `tsc -b && vite build`.
- **Files changed:**
  - Updated `frontend/src/types/tribunal.ts`, `frontend/src/App.tsx`, `frontend/src/index.css`, `frontend/src/App.test.tsx`
  - Added `frontend/src/api/client.ts`
  - Added `frontend/src/components/AuthPanel.tsx`, `frontend/src/components/CaseLibraryView.tsx`, `frontend/src/components/CaseBuilderView.tsx`, `frontend/src/components/SessionsListView.tsx`, `frontend/src/components/SessionDetailView.tsx`
  - Updated `README.md` and `AUDIT_LOG.md`
- **Verification run:**
  - Frontend tests: `npm test` (`vitest run`) in `frontend/` → **2 passed** (`App.test.tsx`: verifies navigation, agreed facts vs. disputed claims separation, `<7` model Multi-Model Room blocking, separate judge rulings without combined verdict, no verdict rendered on failed/invalid judges, literal plain-text rendering of `<script>` text, and `UNDECIDED` human judgment).
  - Frontend build: `npm run build` (`tsc -b && vite build`) in `frontend/` → **passed** (36 modules transformed, clean bundle).
- **Unverified / limitations:**
  - Live interactive browser click-through against running `uvicorn` + `vite` servers has not been performed yet (scheduled for Turn 007 pre-checkpoint verification).
- **Decisions / Spec updates:**
  - All model outputs and case strings render via React JSX text nodes (never raw HTML injection).
  - Judge cards lay out side-by-side in 3 columns on desktop (`> 960px`) and stack on narrower screens.
- **Model / API usage:** None (`BUDGET.md` unchanged; no live LLM API calls).

### Turn 007 — Pre-Checkpoint Verification & Documentation Polish
- **Date:** 2026-12-18
- **Agent / Tool:** Antigravity
- **Workflow stages covered:** Verification, Audit trail
- **Pre-turn commit:** `fb4cf59` (`Turn 006: Add full React + TypeScript frontend UI and tests`)
- **Goal / Prompt summary:** Run full-stack verification across backend and frontend test suites, attempt live local browser end-to-end verification, and document verified API endpoints and checkpoint readiness in `README.md` and `AUDIT_LOG.md`.
- **Plan:** Run `pytest`, `npm test`, and `npm run build`; configure configurable `VITE_API_TARGET` in `frontend/vite.config.ts`; test live local app in Chrome via browser subagent; clean up temporary artifacts and commit.
- **Files changed:**
  - Updated `frontend/vite.config.ts` (added `VITE_API_TARGET` env fallback to `http://localhost:8000`)
  - Updated `README.md` and `AUDIT_LOG.md`
- **Verification run:**
  - Backend: `backend\.venv\Scripts\pytest.exe backend -v` → **19 passed** (`6.89s`).
  - Frontend tests: `npm test` in `frontend/` → **2 passed** (`App.test.tsx`).
  - Frontend build: `npm run build` (`tsc -b && vite build`) in `frontend/` → **passed** (`36 modules transformed`).
  - Live Chrome browser E2E check (`http://localhost:5174` against temp backend `127.0.0.1:8001`): **Not executed** — Chrome DevTools remote debugging (`DevToolsActivePort`) was not active on the host Chrome instance. Temporary verification servers were shut down and `tribunal_e2e_verify.db` removed.
- **Unverified / limitations:**
  - Live browser UI click-through against the running FastAPI + Vite dev servers remains unverified by automated browser tooling (backend API endpoints and UI components were verified separately via FastAPI `TestClient` and Vitest).
  - Live LLM provider adapters (`openai`, `anthropic`, `gemini`, `openrouter`), PostgreSQL live DB deployment, and `SPEC.md` §10 mode-comparison batch runs remain for Phase 2 (Turns 008–009).
- **Decisions / Spec updates:** None.
- **Model / API usage:** None (`BUDGET.md` unchanged; no live LLM API calls).

### Turn 008 — Case Library & Workspace UX Refinement (Two-Step, Tabbed Review, Editable Copies, Filter Toolbar)
- **Date:** 2026-12-18
- **Agent / Tool:** Antigravity
- **Workflow stages covered:** Intent, Specification, Context, Plan, Execution, Verification, Audit trail
- **Pre-turn commit:** `9546477` (`Turn 007: Pre-checkpoint verification, API docs, and configurable Vite proxy`)
- **Goal / Prompt summary:** Address user testing feedback by separating the Case Library from the Case Workspace (`Open in workspace →` / `← Back to Case Library`), replacing the dense 4-card grid with a pinned Central Question plus Tabbed Charge-Sheet sections (`Overview`, `Agreed Facts`, `Disputed Claims`, `Evidence & Questions`), wiring `Customize a copy` and `Edit draft` to a pre-filled `CaseBuilderView` (`PATCH /api/cases/{case_id}`), and placing a prominent search/filter toolbar directly above the case cards.
- **Plan:** Update `DESIGN.md` (v0.2) with the agreed UX decisions; add `editingCase` support to `CaseBuilderView.tsx`; refactor `CaseLibraryView.tsx` into Two-Step + Tabbed Workspace + Filter Toolbar; update `App.tsx`, `index.css`, and `App.test.tsx`; verify with `pytest`, `vitest`, and `vite build`.
- **Files changed:**
  - Updated `DESIGN.md` (v0.2)
  - Updated `frontend/src/components/CaseBuilderView.tsx`, `frontend/src/components/CaseLibraryView.tsx`, `frontend/src/App.tsx`, `frontend/src/index.css`, `frontend/src/App.test.tsx`
  - Updated `README.md` and `AUDIT_LOG.md`
- **Verification run:**
  - Backend: `backend\.venv\Scripts\pytest.exe backend -v` → **19 passed** (`9.95s`).
  - Frontend tests: `npm test` (`vitest run`) in `frontend/` → **3 passed** (`App.test.tsx`: covers Two-Step navigation, filter toolbar, tabbed charge-sheet switching, `Customize a copy` opening pre-filled edit mode, and separate judge/human judgment behavior).
  - Frontend build: `npm run build` (`tsc -b && vite build`) in `frontend/` → **passed** (`36 modules transformed`).
- **Unverified / limitations:**
  - Interactive browser click-through on the updated UX awaits user verification on `http://localhost:5173`.
  - Live LLM provider adapters, PostgreSQL deployment, and `SPEC.md` §10 mode-comparison batch runs remain for the upcoming Final-milestone turns.
- **Decisions / Spec updates:**
  - `DESIGN.md` §4–5 updated to specify Two-Step `Case Library → Case Workspace`, prominent filter toolbar with type pills + count, Tabbed Charge-Sheet review, and `Customize a copy` / `Edit draft` edit-mode routing.
- **Model / API usage:** None (`BUDGET.md` unchanged; deterministic offline mock adapter only).

---

## Entry Template (Copy for New Turns)

```markdown
### Turn XXX — <Short Title>
- **Date:** YYYY-MM-DD
- **Agent / Tool:** <Antigravity / OpenCode / Manual>
- **Workflow stages covered:** <Intent / Specification / Context / Plan / Execution / Verification / Audit trail>
- **Pre-turn commit:** <commit hash or "clean working tree">
- **Goal / Prompt summary:** <1–3 sentences on what was asked and why>
- **Plan:** <Files expected to change and verification plan>
- **Files changed:** <List of files created/modified/deleted>
- **Verification run:** <Exact commands/tests run and observed pass/fail results>
- **Unverified / limitations:** <Anything not yet tested or deferred>
- **Decisions / Spec updates:** <Any updates to SPEC.md, CONTEXT.md, ARCHITECTURE.md, or BUDGET.md>
- **Post-turn commit:** <commit hash and summary>
```


## Turn — Live AICredits Integration, 6-Audit Synthesis & Polish (`expt-vaibhav`, 2026-12-22)

- **AICredits gateway wired (`providers.py`, `model_catalogue.py`, `config.py`):** OpenAI-compatible HTTP adapter for `https://api.aicredits.in/v1` with bounded exponential backoff (`502`/`503`/`504`/timeouts, max 2 retries), actual returned model ID preservation (`attempt.model_id`), and 7 live models alongside 7 offline mock models.
- **Prompt constraint tightened (`prompts.py`):** Added explicit `EXACTLY 3 items` instruction for advocate `argument` array, resolving `upstage/solar-mini-4-5` `INVALID_OUTPUT` on first retry.
- **Audits recorded:** `audit-antigravity.md`, `audit-antigravity-v2.md`, `audit-antigravity-v3.md`, `audit-codex.md`, `audit-codex-v2.md`, `audit-codex-v3.md`.
- **Synthesis fixes applied:**
  - `SessionSummary.human_verdict` returned from `/api/sessions` and shown in `SessionsListView.tsx` alongside plain-language statuses (`Some responses missing`, `Could not start`, `Run failed`).
  - `SessionDetailView.tsx`: replaced misleading `$0.000000 (7 unavailable)` with `Cost unavailable (not reported by provider)`, labeled `Sum of role-call latency`, stripped `aicredits/`/`mock/` prefixes on primary cards, simplified `Compare & Weigh` labels, and added plain-language verdict definitions in Stage 4.
  - `AuthPanel.tsx` & `index.css`: segmented `Log in / Sign up` tabs with proper spacing, fixed Register subtitle, consistent naming, and optional invite-code helper text.
  - `CaseLibraryView.tsx`: live elapsed timer + stage hint while deliberation runs; renamed `Duplicate` to `Make copy` with tooltip.
  - `LandingView.tsx`: plain-language copy pass replacing legal/technical jargon.
  - `frontend/index.html`: inline SVG favicon (eliminates console `404`).
- **Verification:** Backend `pytest` + frontend `vitest` + `tsc -b && vite build` executed prior to commit.

## Turn — Model Swap, Stage Parallelization & `BUDGET.md` Update (`expt-vaibhav`, 2026-12-22)

- **Benchmark basis:** 14-run Latin-Square on `USR-D9A68462` (`92` live calls, `189,437` in / `78,098` out tokens, **`$0.049408` / ~₹4.57**; `33/33` completed judge rulings unanimously `NOT JUSTIFIED`).
- **Model swap (`.env`, `.env.example`):** Replaced `upstage/solar-mini-4-5` (**2/11 = 18.2%** 4-item schema failures causing `S1` & `M7` blocks) with **`openai/gpt-4o-mini`** (`$0.15 / $0.60` per 1M tokens, verified live at `1.92s` / ₹0.0041 probe cost vs `gpt-4.1-mini` at `2.4×` cost).
- **Stage parallelization (`backend/app/services/orchestrator.py`):** Added `_execute_stage_parallel()` using `ThreadPoolExecutor` for isolated Phase 1 (4 advocates) and Phase 2 (3 judges) HTTP calls to cut Multi-Model wall time (`54.9–67.5s` sequential sum → `max(adv) + max(judge)`). All SQLAlchemy `Session` access, validation, and audit writes stay single-threaded on the main thread in deterministic role order; the advocate validation barrier remains strictly enforced. Rationale documented directly in module/function docstrings.
- **Budget updated (`BUDGET.md`):** Recorded live AICredits `/v1/models` pricing, 14-run benchmark table, per-model averages, running totals, and 2026-12-22 change notes (`94` total calls including 2 swap probes ≈ **`$0.049558` / ~₹4.58**).
- **Detailed report:** `audit-observations-and-decisions.md` (gitignored).
