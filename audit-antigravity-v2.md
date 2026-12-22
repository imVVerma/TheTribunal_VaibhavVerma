# The Tribunal — Newbie UI/UX, Visual Chrome & Live Model Audit v2 (`audit-antigravity-v2.md`)

**Branch:** `expt-vaibhav`  
**Date:** 2026-12-22  
**Persona:** Complete newcomer with zero legal or courtroom knowledge.  
**Sources:**
1. **Live Chrome Visual Walkthrough** on `http://localhost:5173` (signed-out Landing Page, `Log in`, `Sign up` — zero paid calls triggered by browser).
2. **Live AICredits Run v2** on `TRB-JS-001` (resumed v1 session: retried `advocate_1` + `advocate_3`, then ran all 3 judges; reused already-validated Qwen & Gemma briefs to avoid double billing).

---

## Executive Summary

- **All 4 Advocates Now Pass (`4/4 COMPLETED`)**: Tightening `prompts.py` with `"EXACTLY 3 items"` fixed `upstage/solar-mini-4-5` on the very first retry (**3.0s / 722 out tokens**), and enabling `amazon/nova-lite-v1` worked brilliantly (**2.5s / 238 out tokens** — fastest & cheapest model tested!).
- **All 3 Judges Hit Upstream `HTTP_502`**: `mistral-5-nano`, `nemotron-3-nano-30b-a3b`, and `glm-4.7-flash` all returned AICredits' *"The model provider is temporarily unavailable. You were not charged for this request."* Our backend handled this honestly — **zero faked verdicts**, preserved full retry history, and marked the session `FAILED`.
- **Visual Design Looks Strong in Chrome**: Warm off-white background, crisp white rounded cards, charcoal text (`rgb(20, 25, 35)`), deep navy accents (`#1e3a8a`), intentional **Georgia serif + system-ui sans** pairing, and great button contrast.
- **Concrete Visual Bugs Caught by Chrome**: Cramped tab-to-form gap on the Auth card, `Log in / Sign up` vs. `Sign in / Register` naming mismatch, stale *"Sign in to..."* subtitle on the `Register` tab, ambiguous `Invite code (if required)` field, narrow hero headline leaving unused right-side space, and a console `404` (likely missing favicon).

---

## Live 7-Model AICredits Results (v1 → v2 Comparison)

| Role | Model | v1 Status | v2 Status | Attempts | In / Out Tokens | Latency | Notes |
|---|---|---|---|---:|---:|---:|---|
| `advocate_1` (Jon Snow) | `aicredits/upstage/solar-mini-4-5` | `INVALID_OUTPUT` (4 bullets) | **`COMPLETED`** | 2 | 1,908 / 722 | 3,054 ms | Fixed immediately by `"EXACTLY 3 items"` prompt rule. Very strong quality. |
| `advocate_2` (Tyrion) | `aicredits/qwen/qwen3.7-flash` | `COMPLETED` | **`COMPLETED`** *(reused)* | 1 | 1,870 / **5,013** | **46,303 ms** | Best nuance & self-critique, **but 21× more output tokens than Nova Lite**. |
| `advocate_3` (Daenerys) | `aicredits/amazon/nova-lite-v1` | `FAILED` (`HTTP_403`) | **`COMPLETED`** | 2 | 1,785 / **238** | **2,477 ms** | Fastest & cheapest working model! Crisp, faithful to charge sheet. |
| `advocate_4` (Grey Worm) | `aicredits/google/gemma-3-12b-it` | `COMPLETED` | **`COMPLETED`** *(reused)* | 1 | 1,788 / 490 | 6,427 ms | Clean, fast, schema-valid JSON. Great value. |
| `judge_1` (Kant) | `aicredits/mistralai/mistral-5-nano` | `PENDING` (barrier) | `FAILED` (`HTTP_502`) | 1 | — | — | Upstream provider temporarily unavailable (not charged). |
| `judge_2` (Mill) | `aicredits/nvidia/nemotron-3-nano-30b-a3b` | `PENDING` (barrier) | `FAILED` (`HTTP_502`) | 1 | — | — | Upstream provider temporarily unavailable (not charged). |
| `judge_3` (Arendt) | `aicredits/z-ai/glm-4.7-flash` | `PENDING` (barrier) | `FAILED` (`HTTP_502`) | 1 | — | — | Upstream provider temporarily unavailable (not charged). |

### Key Model Takeaways
1. **Winners for cost & speed:** **`amazon/nova-lite-v1`** (2.5s / 238 out), **`google/gemma-3-12b-it`** (6.4s / 490 out), and **`upstage/solar-mini-4-5`** (3.0s / 722 out).
2. **Credit-burn warning:** **`qwen/qwen3.7-flash`** produced 5,013 output tokens and took 46.3s for one brief — likely hidden reasoning tokens. Consider swapping it or capping tokens for everyday test runs.
3. **Judge fallback recommendation:** All three chosen judge models returned `502` simultaneously from AICredits' upstream provider. Worth retrying later or swapping to reliable judge models from providers already proven alive in this run (e.g., Upstage, Amazon, Google, or Qwen).

---

## Live Chrome Visual Walkthrough (`http://localhost:5173`)

### Overall Visual Aesthetic
- **Warm, calm, trustworthy editorial theme:** off-white background, rounded white cards, soft hairline borders, charcoal ink (`rgb(20, 25, 35)`), muted slate secondary copy, and deep navy accents (`#1e3a8a`).
- **Strong contrast & readability** on headings, body copy, and primary buttons. No horizontal overflow or awkward wrapping on desktop.

### 1. Public Landing Page
- **Navbar:** Navy `T` monogram + `The Tribunal / Multi-agent deliberation` on the left; `Log in` (outlined) and `Sign up` (filled navy) on the right. Clean, balanced, unmistakable.
- **Hero:** Eyebrow pill, bold serif headline, concise copy, and two clear CTAs (`Explore Case Library →`, `Create a custom case`).
  - *Visual note:* Headline max-width leaves a lot of empty space on the right half of the wide hero card.
  - *Newbie jargon:* *"charge sheet"*, *"seven independent AI role executions"*, and *"strict isolation barriers, explicit failure states"* read slightly technical/legalistic.
- **How it works (`01`–`04`):** Four equal-width cards in a balanced horizontal row — great rhythm.
  - *Newbie jargon:* *"schema checks"*, *"validated briefs"*, and *"distinct lenses"* aren't briefly explained.
- **Courtroom modes:** Clean symmetrical side-by-side cards (`Mode A` / `Mode B`).
  - *Newbie jargon:* Assumes readers know what *"model identity"* and *"role prompting"* mean.
- **Reference Case card:** Strong navy left bar, clear tags, title, framing question, summary, and right-aligned `Inspect charge sheet →` CTA. Very scannable.
- **Footer:** Clean, minimal single line.

### 2. Auth Screen — `Log in` & `Sign up`
- **Cramped spacing:** The `Sign in` / `Register` tabs sit almost directly on top of the `Email` label with virtually no vertical gap.
- **Naming mismatch:** Navbar says **`Log in` / `Sign up`**, card tabs say **`Sign in` / `Register`**, submit button says **`Sign in` / `Register account`**.
- **Tab styling:** Separate small left-aligned buttons instead of a cohesive segmented control bar.
- **Stale subtitle on `Register`:** Still reads *"Sign in to create custom cases..."* even when the heading is **`Create an account`**.
- **Ambiguous field:** `Invite code (if required)` has no helper text explaining whether it's required right now or safe to leave blank.
- **Navbar state:** Both `Log in` and `Sign up` stay visible and highlighted identically even while on the Auth screen.

### 3. Typography & Technical Notes
- **Font pairing:** Intentional and cohesive — **Georgia (serif)** for brand title, `h2`/`h3`, and step numbers (`01`–`04`); **system-ui (sans)** for body copy, `h4`, badges, labels, and buttons. (Minor inconsistency: case titles render sans-serif on library cards vs. serif in the workspace header.)
- **Console check:** 1 `404` (likely missing favicon) + 2 expected `401`s (signed-out session check).

---

## Top 10 Ranked Issues (Combined Visual + Live Run)

| Rank | Severity | Location | Problem | Fix |
|---:|---|---|---|---|
| **1** | **High** | AICredits Judges (`judge_1..3`) | All 3 judge models returned upstream `HTTP_502` (*"temporarily unavailable"*). | Retry later or swap judges to providers confirmed working (Upstage, Google, Amazon, Qwen). |
| **2** | **High** | `CaseLibraryView.tsx` | Synchronous start call freezes on `"Running deliberation..."` for 45s+ on slow live models. | Add live progress overlay showing stage (`Advocates → Barrier → Judges`) + elapsed timer. |
| **3** | **High** | `model_catalogue.py` (`qwen3.7-flash`) | Burned **5,013 output tokens / 46.3s** for one advocate brief. | Cap output/reasoning tokens or swap for a lighter model for routine test runs. |
| **4** | **Medium** | `AuthPanel.tsx` + `index.css` | Almost zero vertical gap between `Sign in / Register` tabs and the `Email` label; stale *"Sign in to..."* subtitle on `Register` tab. | Add `gap` / `margin-bottom`, convert tabs to a clean segmented control, and swap subtitle text per tab. |
| **5** | **Medium** | `App.tsx` / `AuthPanel.tsx` | Terminology mismatch (`Log in / Sign up` vs. `Sign in / Register`). | Standardize on **`Log in`** / **`Sign up`** everywhere. |
| **6** | **Medium** | `AuthPanel.tsx` | `Invite code (if required)` shows with no explanation even when disabled. | Add concise helper text (*"Leave blank unless given an invite code"*) or hide when not required. |
| **7** | **Medium** | `LandingView.tsx` | Phrases like *"schema checks"*, *"role prompting"*, *"strict isolation barriers"* feel technical to a complete newbie; wide hero leaves empty right half. | Plain-English copy tweaks + subtle balanced hero visual/summary card on the right. |
| **8** | **Medium** | `SessionDetailView.tsx` | Raw `aicredits/` gateway prefix leaks onto primary cards. | Show friendly model name on cards; keep full provider slug in `Technical / Audit log`. |
| **9** | **Low** | `frontend/index.html` | Console logs a `404` on load (likely missing favicon). | Add a minimal inline SVG favicon (`T` monogram matching the brand mark). |
| **10** | **Low** | `SessionsListView.tsx` | Past runs don't display saved human verdict (`JUSTIFIED` / `NOT JUSTIFIED` / `UNDECIDED`). | Include `human_verdict` in `SessionSummary` response and show a badge. |

---

## Final Scores (v2 — Visual + Live Run)

- **Clarity:** **8.0 / 10** — Strong layout and plain visual hierarchy; minor auth wording and landing-page jargon hold it back slightly.
- **Flow:** **7.2 / 10** — 4-stage deliberation flow & persistent Charge Sheet drawer are great; live run still needs a progress view during multi-second LLM calls.
- **Visual Consistency:** **8.4 / 10** — Editorial warm parchment + navy palette looks genuinely refined in Chrome; fixing auth spacing, favicon 404, and `Log in / Sign up` naming will make it crisp.
