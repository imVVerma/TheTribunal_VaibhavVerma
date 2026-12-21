# The Tribunal

**Author:** Vaibhav Verma  
**Course:** Agentic Software Engineering (Plaksha University, Winter Term, Dec 2026)  
**Repository:** https://github.com/imVVerma/TheTribunal_VaibhavVerma.git  
**Status:** Turn 008 Checkpoint-Ready (Two-step Library→Workspace UX, Tabbed Charge Sheet, Editable Copy/Drafts; 19 backend tests, 3 frontend UI tests, and TypeScript/Vite build passing)

The Tribunal is a web application in which seven independent language-model role executions (four advocates and three judges) examine a structured charge sheet through a defined workflow, while the human user makes and records the final judgment.

## Core Design Principles

- **Two courtroom modes:**
  - **Multi-Model Room:** Seven distinct model identities (one per role).
  - **Single-Model Courtroom:** One model identity invoked across seven separate role calls.
- **Strict isolation & validation barriers:**
  - Four advocates run independently on the same charge sheet and never see each other's outputs.
  - All four advocate submissions must pass schema validation before judges begin.
  - Three judges run independently on the charge sheet plus all four validated advocate outputs, and never see another judge's ruling.
- **No combined AI verdict:** The three judge rulings (`JUSTIFIED` or `NOT JUSTIFIED`) are displayed side by side and are never merged, averaged, or tallied into a majority verdict.
- **Failures are explicit:** Failed or invalid runs remain clearly marked as failures (`FAILED` / `INVALID_OUTPUT`) and are never coerced into verdicts. Retries create new attempts while preserving prior history.
- **Human judgment remains final:** The user records `JUSTIFIED`, `NOT JUSTIFIED`, or `UNDECIDED` with optional reasoning separately from all model outputs.

## Project Documentation (Audit & Engineering Trail)

| Document | Purpose |
|---|---|
| [`SPEC.md`](./SPEC.md) | Product intent, functional requirements, role rules, falsifiable hypothesis, and definition of done |
| [`CONTEXT.md`](./CONTEXT.md) | Settled decisions, non-negotiable rules, milestone plan, and open questions |
| [`ARCHITECTURE.md`](./ARCHITECTURE.md) | System boundaries, lifecycle state machine, data model, API outline, and security/test plan |
| [`DESIGN.md`](./DESIGN.md) | UI/UX architecture, accessibility requirements, and status-display rules |
| [`AGENTS.md`](./AGENTS.md) | Instructions and invariants loaded by coding agents before making changes |
| [`BUDGET.md`](./BUDGET.md) | Token usage, latency, and API cost tracking |
| [`AUDIT_LOG.md`](./AUDIT_LOG.md) | Chronological record of agent turns, decisions, verification commands, and commit trail |

## Delivery Milestones

- **Checkpoint — December 22, 2026 (12:00):** Target completion of the core end-to-end application: repository with specification/context/audit trail, authentication and ownership, PostgreSQL persistence, seeded reference case (`TRB-JS-001`), Case Library & Case Builder, 7-role orchestrator with validation barriers and both courtroom modes (using mocked providers and any configured live providers), results UI + human judgment, and automated isolation/validation tests.
- **Final — December 24, 2026 (23:59):** Polish, case customization / audit view refinements, live multi-run mode comparison against the falsifiable hypothesis, updated `BUDGET.md` measurements, and verified public deployment URL.

## Repository Status & Setup

- **Stack:** React + TypeScript + Vite (`frontend/`), Python + FastAPI + Pydantic (`backend/`), version-controlled case & role profile data (`data/`). PostgreSQL persistence, auth, and 7-role orchestration are scheduled for Turns 003–005.
- **Live deployment URL:** *Pending deployment.*

### Local Development & Tests

**Backend (`backend/`):**
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
.\.venv\Scripts\alembic.exe upgrade head
.\.venv\Scripts\pytest.exe -v
.\.venv\Scripts\uvicorn.exe app.main:app --reload
```

**Frontend (`frontend/`):**
```powershell
cd frontend
npm install
npm test
npm run build
npm run dev
```

### Verified API Endpoints

- `GET /health`
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- `GET /api/cases`, `POST /api/cases`, `GET /api/cases/{case_id}`, `PATCH /api/cases/{case_id}`, `POST /api/cases/{case_id}/duplicate`, `POST /api/cases/{case_id}/validate`, `GET /api/cases/{case_id}/advocates`
- `GET /api/profiles/judges`, `GET /api/models`
- `GET /api/sessions`, `POST /api/sessions`, `GET /api/sessions/{session_id}`, `POST /api/sessions/{session_id}/start`, `POST /api/sessions/{session_id}/agents/{role_key}/retry`, `POST /api/sessions/{session_id}/judgment`, `GET /api/sessions/{session_id}/audit`
