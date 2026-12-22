# The Tribunal — Independent Newbie UI/UX, Theme & Live Model Audit (`audit-antigravity.md`)

**Branch:** `expt-vaibhav`  
**Date:** 2026-12-22  
**Persona:** First-time visitor with zero legal or courtroom knowledge.  
**Live Backend Run:** 1 controlled Multi-Model Room execution on `TRB-JS-001` via AICredits (`https://api.aicredits.in/v1`) in an isolated temp SQLite DB (zero extra retries or wasted credits).  
**Visual Inspection Note:** Chrome remote debugging (`DevToolsActivePort`) was unavailable, so the UI/typography/theme findings below come from direct inspection of `frontend/src/index.css` and all React components rather than live browser screenshots.

---

## Executive Summary

- **Live AICredits Integration Works — and the Validation Barrier Saved Credits:** On the single live Multi-Model run (`TRB-JS-001`), **2 of 4 advocates completed**, **1 returned `INVALID_OUTPUT`** (4 argument points instead of 3), and **1 returned `HTTP_403`** (model not permitted on this API key). The backend **correctly blocked all 3 judges (`PENDING`)**, preventing wasted judge tokens.
- **Hidden Cost/Latency Risk Detected (`qwen3.7-flash`):** `aicredits/qwen/qwen3.7-flash` produced strong output but took **46.3 seconds** and emitted **5,013 output tokens** (likely hidden reasoning tokens) vs. **6.4s / 490 tokens** for `google/gemma-3-12b-it` (~10× cheaper and 7× faster).
- **Strong Core UX Architecture:** The 4-stage deliberation flow (`Advocate Briefs → Judge Rulings → Compare & Weigh → Your Judgment`) and the persistent `View Charge Sheet` drawer genuinely help a non-lawyer follow the sequence without getting lost.
- **Remaining UX & Visual Polish Gaps:** No live execution progress screen (users stare at a frozen button while slow models run), `CaseLibraryView.tsx` still displays raw `role_key` / technical IDs in a few spots, and `index.css` has minor typography/spacing inconsistencies (mixing `Georgia` serif headings on `<h2>` with plain sans-serif on `<h3>`/`<h4>`, inline `style={{ ... }}` overrides, and inconsistent button sizing across cards).

---

## Live 7-Model AICredits Test Run Results (`TRB-JS-001`)

| Role | Model | Status | Input Tokens | Output Tokens | Latency | Error / Finding |
|---|---|---|---:|---:|---:|---|
| `advocate_1` (Jon Snow) | `aicredits/upstage/solar-mini-4-5` | `INVALID_OUTPUT` | 1,858 | 847 | 2,496 ms | `SCHEMA_VALIDATION_FAILED`: `argument` had **4 items** instead of max 3. Fast & valid JSON otherwise. |
| `advocate_2` (Tyrion) | `aicredits/qwen/qwen3.7-flash` | `COMPLETED` | 1,870 | **5,013** | **46,303 ms** | Excellent content (explicitly labeled guesses & admitted complicity), **but 10× tokens & 7× slower** than Gemma. |
| `advocate_3` (Daenerys) | `aicredits/amazon/nova-lite-v1` | `FAILED` | — | — | — | `HTTP_403`: *"This API key is not permitted to use model 'amazon/nova-lite-v1'."* |
| `advocate_4` (Grey Worm) | `aicredits/google/gemma-3-12b-it` | `COMPLETED` | 1,788 | 490 | 6,427 ms | Clean, crisp, schema-valid JSON. Best speed/cost/quality balance tested. |
| `judge_1` (Kant) | `aicredits/mistralai/mistral-5-nano` | `PENDING` | — | — | — | Not called — blocked by advocate validation barrier (saved credits). |
| `judge_2` (Mill) | `aicredits/nvidia/nemotron-3-nano-30b-a3b` | `PENDING` | — | — | — | Not called — blocked by advocate validation barrier (saved credits). |
| `judge_3` (Arendt) | `aicredits/z-ai/glm-4.7-flash` | `PENDING` | — | — | — | Not called — blocked by advocate validation barrier (saved credits). |

**Total tokens consumed:** `5,516` input / `6,350` output across 3 billed calls (`nova-lite-v1` failed at authz; all 3 judges skipped).

### Immediate Action Items From the Live Run
1. **Enable or replace `amazon/nova-lite-v1`** on your AICredits API key dashboard (currently returns `403`).
2. **Watch `qwen/qwen3.7-flash` token burn:** If AICredits bills reasoning tokens inside `completion_tokens`, running it repeatedly will drain ₹50 much faster than `gemma-3-12b-it` or `solar-mini-4-5`. Consider setting `max_tokens` or swapping it for a non-thinking flash model in the default lineup.
3. **One subtle prompt/schema observation:** `solar-mini-4-5` was **only** rejected because it wrote 4 bullets instead of 3. Making the advocate prompt explicitly shout *"EXACTLY 3 items in `argument` array"* (or testing retry) will cut down unnecessary `INVALID_OUTPUT` failures.
4. **Live-output quality note:** In `advocate_2`'s Tyrion response, the model wrote `"I must label this as a guess"` and explicitly admitted Tyrion's complicity — **huge win** that your evidence rules actually steer live models well. In `advocate_4`'s Grey Worm response, Gemma used slightly generic phrasing (*"Westerosi society"*, *"due process"*), which is still faithful to the charge sheet and very readable for a newbie.

---

## Screen-by-Screen Newbie Walkthrough

### 1. Public Landing Page (`LandingView.tsx`)
- **Clarity:** Strong. Eyebrow, headline, 4-step `How it works` cards, `Courtroom modes`, and Reference Case card give an immediate mental model without legalese.
- **Auth gating:** Clean and predictable—signed-out navbar shows only **The Tribunal**, **Log in** (outlined), and **Sign up** (solid indigo), and all 3 landing CTAs route to Sign in/up.

### 2. Auth Screen (`AuthPanel.tsx`)
- **Clarity:** Clean, minimal, centered card with clear `Sign in` / `Register` tabs.
- **Minor newbie gap:** Shows `Invite code (if required)` even when `INVITE_CODE` is empty in dev, which makes a newbie wonder *"Do I need a code to register?"*

### 3. Case Library (`CaseLibraryView.tsx` — Step 1)
- **Clarity:** Much improved with 4 real curated cases (`TRB-JS-001`, `TRB-HP-001`, `TRB-TM-001`, `TRB-RW-001`). Human badges (`Base case`, `Custom copy`, `Ready`, `Draft`) and inline `Delete → Confirm delete / Cancel` (hiding `Open workspace` and `Edit`) feel purposeful.
- **Minor friction:** Showing raw IDs like `TRB-JS-001` as the first badge on every card slightly competes with the human title.

### 4. Create Case / JSON Import (`CaseBuilderView.tsx`)
- **Clarity:** `Continue with ChatGPT ↗`, `Continue with Claude ↗`, and `Copy instructions` + file/paste import is intuitive and avoids overwhelming beginners with jargon upfront.
- **Minor friction:** On Step 1B, if a user uploads a `.json` file, the raw JSON also fills the textarea below without a clear `"Loaded filename.json ✓"` confirmation badge. And in Step 2, the `"Defense (Supports)"` / `"Prosecution (Challenges)"` dropdown text helps newbies much more than bare enum names—keep that!

### 5. Case Workspace (`CaseLibraryView.tsx` — Step 2)
- **Clarity:** The 2-column layout (Charge Sheet Reader left, sticky Launch Panel right) is clean and keeps the confirmation checkbox right above `Start Tribunal →`.
- **Big live-LLM friction:** Clicking `Start Tribunal →` blocks synchronously on `POST /api/sessions/{id}/start`. With real models like `qwen3.7-flash` taking **46 seconds**, a user will stare at a disabled `"Running deliberation..."` button with **no progress indicator**, no timer, and no idea if the app froze.

### 6. Stage 1 — Advocate Briefs (`SessionDetailView.tsx`)
- **Clarity:** Defense vs. Prosecution columns, role subtitles, and visually distinct blocks (`Position` indigo, `Supporting arguments` green, `Counterargument` neutral, `Doubt` amber) make it genuinely easy to tell claim from evidence from uncertainty.
- **Minor friction:** `micro-meta` still prints raw `advocate_1` and `aicredits/qwen/qwen3.7-flash`. A newbie doesn't need the `aicredits/` gateway prefix.

### 7. Stage 2 — Judge Rulings (`SessionDetailView.tsx`)
- **Clarity:** 3 separate cards with `Lens: Immanuel Kant / John Stuart Mill / Hannah Arendt (working rules)`, neutral verdict boxes (no red/green "right/wrong" bias), and separated principle/reasons/objection/doubt blocks work very well.

### 8. Stage 3 — Compare & Weigh (`SessionDetailView.tsx`)
- **Clarity:** The single highest-value UX addition. The `Judge comparison matrix` eliminates mental juggling, the category legend reinforces what is fact vs. argument vs. interpretation vs. doubt, and the side-by-side uncertainties panel respects the zero-merged-verdict rule.

### 9. Stage 4 — Your Judgment (`SessionDetailView.tsx`)
- **Clarity:** No longer abrupt. Having the judge verdict reminder, `Open comparison matrix`, optional reflection prompts, and `View Charge Sheet` button right beside the form makes deciding feel grounded.
- **Minor friction:** Clicking `Save your judgment` shows a blue alert banner, but doesn't offer a clear `"Done — back to Sessions"` or calm summary state.

### 10. Sessions List (`SessionsListView.tsx`)
- **Clarity:** Clean rows with inline delete.
- **Minor friction:** `SessionSummary` still doesn't include your saved `human_judgment` verdict, so past runs can't show `Judged: NOT JUSTIFIED` vs. `Pending` at a glance.

---

## Typography & Design Theme Consistency Audit

| Area | Finding | File / Location | Severity |
|---|---|---|---|
| **Font family jump** | `h2`, `.hero-title`, `.section-title`, `.brand-name`, and `.pipeline-step` use **serif (`Georgia`)**, while `h3`, `h4`, `.case-question`, and card titles use **sans-serif (`system-ui`)**. Visually clean overall, *except* `CaseLibraryView` cards use `<h3>` (sans) while the workspace header uses `<h2>` (serif) for the **exact same case title**—creating a subtle identity shift. | `frontend/src/index.css` | Low |
| **Inline styles** | A few components still use inline `style={{ ... }}` instead of utility classes (`marginTop: "0.5rem"`, `textDecoration: "none"`, `fontFamily: "ui-monospace..."`, `textAlign: "left"`). | `SessionDetailView.tsx`, `CaseBuilderView.tsx` | Low |
| **Mixed button sizes** | Some card footers mix `.btn-sm` with default `.btn` size depending on state (e.g., `CaseBuilderView` vs `CaseLibraryView` vs `SessionDetailView`). | `CaseBuilderView.tsx`, `SessionDetailView.tsx` | Low |
| **Color grammar** | Very consistent! Indigo (`#1e3a8a`) = primary action & position, green (`#15803d`) = agreed facts / record evidence, amber (`#b45309`) = disputed claims / doubts / warnings, red (`#b91c1c`) = explicit failures & delete. Verdict boxes correctly stay neutral. | `frontend/src/index.css` | Strength |
| **Raw gateway prefixes** | Displaying `aicredits/google/gemma-3-12b-it` in UI metadata leaks internal routing prefixes to end users. Show the friendly `display_name` (or stripped model slug) in normal views and keep full IDs inside the Audit Log. | `SessionDetailView.tsx`, `CaseLibraryView.tsx` | Medium |

---

## Top 10 Ranked Issues

| Rank | Severity | Location | Problem | Concise Fix |
|---:|---|---|---|---|
| **1** | **High** | `model_catalogue.py` / AICredits key | `amazon/nova-lite-v1` returns `HTTP_403` on the current API key, blocking every Multi-Model run. | Permit `amazon/nova-lite-v1` in AICredits dashboard or swap to a permitted model. |
| **2** | **High** | `CaseLibraryView.tsx` (`handleStartSession`) | Synchronous start request leaves users staring at a disabled `"Running deliberation..."` button for 45–90s on live models. | Add a live execution overlay/progress card showing elapsed timer and `Advocates → Barrier → Judges` stage status (or async polling). |
| **3** | **High** | `model_catalogue.py` (`qwen/qwen3.7-flash`) | Consumed **5,013 output tokens / 46.3s** for a single advocate brief (likely reasoning tokens). | Swap for a non-thinking flash model or cap reasoning/output tokens so ₹50 lasts longer. |
| **4** | **Medium** | `prompts.py` + `solar-mini-4-5` | `solar-mini-4-5` produced 4 argument bullets instead of 3 and triggered `INVALID_OUTPUT`. | Reinforce *"EXACTLY 3 items (not 4)"* in the advocate prompt schema instruction. |
| **5** | **Medium** | `SessionDetailView.tsx` | Raw `aicredits/` model prefixes and `advocate_1` IDs appear on primary cards. | Show friendly model name on cards; keep full provider IDs inside `Technical / Audit log`. |
| **6** | **Medium** | `SessionsListView.tsx` + `SessionSummary` | Cannot tell which past runs have a saved human judgment vs. pending. | Include `human_verdict: str | None` on `SessionSummary` and show a badge in the list. |
| **7** | **Medium** | `AuthPanel.tsx` | `Invite code (if required)` input always shows even when invite codes are disabled. | Hide it unless `invite_code` is enabled (or expose a boolean flag from backend config). |
| **8** | **Low** | `CaseBuilderView.tsx` | Uploading a `.json` file gives no `"Loaded <filename>"` confirmation state. | Display the loaded filename + byte size next to the file input. |
| **9** | **Low** | `index.css` / `CaseLibraryView.tsx` | Same case title switches from sans-serif (`<h3>` on card) to serif (`<h2>` in workspace). | Use consistent serif or sans styling for case titles across both views. |
| **10** | **Low** | `SessionDetailView.tsx`, `CaseBuilderView.tsx` | Minor inline `style={{ ... }}` overrides and mixed `.btn-sm` / `.btn` sizing. | Replace with shared classes in `index.css`. |

---

## What Works Well (Keep As-Is)

- **Advocate validation barrier:** Immediately caught the `403` and `4-item` error and refused to waste credits on the 3 judges.
- **Explicit failure honesty:** Failed and invalid runs never appear as verdicts; exact error messages are preserved.
- **Compare & Weigh matrix + Charge Sheet drawer:** Solves the core newbie overload without merging AI verdicts or adding another LLM call.
- **Color grammar:** Consistent meaning for indigo (claims/actions), green (record facts), amber (uncertainties), and neutral slate (judge verdicts).
- **External AI + native JSON importer:** Zero-cost case creation with deterministic validation and clear field-level errors.

---

## Final Scores (Out of 10)

- **Clarity:** **8.0 / 10** — Non-lawyers can now follow the 4-stage journey and tell facts from doubts, held back mainly by raw model IDs and the hidden invite-code ambiguity.
- **Flow:** **7.0 / 10** — Guided reading order (`Advocates → Judges → Compare → Judgment`) is strong, **but** live runs currently freeze on a button for 45s+ with no progress feedback.
- **Visual Consistency:** **8.2 / 10** — Cohesive warm editorial palette, crisp borders, and smart neutral verdict styling; only minor serif/sans and inline-style nits remain.
