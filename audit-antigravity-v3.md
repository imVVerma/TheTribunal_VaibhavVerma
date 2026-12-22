# The Tribunal — Newbie UI/UX & Live Model Audit v3 (`audit-antigravity-v3.md`)

**Branch:** `expt-vaibhav`  
**Date:** 2026-12-22  
**Changes Since v2:**
- Added `AICREDITS_ADVOCATE_MODELS` and `AICREDITS_JUDGE_MODELS` to `.env.example` and `.env` (preserving `AICREDITS_API_KEY` untouched).
- Retried **only** the 3 judges (`judge_1`, `judge_2`, `judge_3`) on the existing session (reused all 4 already-validated advocate briefs — zero double billing).

---

## Executive Summary

- **4/4 Advocates Confirmed Live & Valid:** `upstage/solar-mini-4-5`, `qwen/qwen3.7-flash`, `amazon/nova-lite-v1`, and `google/gemma-3-12b-it` are all `COMPLETED` and passing schema validation.
- **3/3 Judges Returned `HTTP_502` Again (2nd Consecutive Attempt):** `mistralai/mistral-5-nano`, `nvidia/nemotron-3-nano-30b-a3b`, and `z-ai/glm-4.7-flash` all returned AICredits' upstream `502` (*"The model provider is temporarily unavailable. You were not charged for this request."*).
- **Root-Cause Verdict:** This is **not** a Tribunal backend/prompt bug — those three specific model endpoints are currently unavailable/unrouted upstream on AICredits.
- **Credit Cost for v3:** **₹0** (AICredits explicitly does not charge for `502` responses, and all 4 completed advocates were reused).

---

## Full v1 → v2 → v3 Model Status Table (`TRB-JS-001`)

| Role | Model | v1 | v2 | v3 | Tokens (in/out) | Latency | Verdict / Error |
|---|---|---|---|---|---:|---:|---|
| `advocate_1` (Jon Snow) | `aicredits/upstage/solar-mini-4-5` | `INVALID_OUTPUT` | **`COMPLETED`** | **`COMPLETED`** *(reused)* | 1,908 / 722 | 3,054 ms | Passed after `"EXACTLY 3 items"` prompt fix |
| `advocate_2` (Tyrion) | `aicredits/qwen/qwen3.7-flash` | `COMPLETED` | `COMPLETED` *(reused)* | **`COMPLETED`** *(reused)* | 1,870 / **5,013** | **46,303 ms** | Strongest nuance; high token/latency cost |
| `advocate_3` (Daenerys) | `aicredits/amazon/nova-lite-v1` | `FAILED` (`403`) | **`COMPLETED`** | **`COMPLETED`** *(reused)* | 1,785 / **238** | **2,477 ms** | Fastest & cheapest model tested |
| `advocate_4` (Grey Worm) | `aicredits/google/gemma-3-12b-it` | `COMPLETED` | `COMPLETED` *(reused)* | **`COMPLETED`** *(reused)* | 1,788 / 490 | 6,427 ms | Clean, fast, reliable JSON |
| `judge_1` (Kant) | `aicredits/mistralai/mistral-5-nano` | `PENDING` | `FAILED` (`502`) | `FAILED` (`502`) | — | — | Upstream 502 (not charged) |
| `judge_2` (Mill) | `aicredits/nvidia/nemotron-3-nano-30b-a3b` | `PENDING` | `FAILED` (`502`) | `FAILED` (`502`) | — | — | Upstream 502 (not charged) |
| `judge_3` (Arendt) | `aicredits/z-ai/glm-4.7-flash` | `PENDING` | `FAILED` (`502`) | `FAILED` (`502`) | — | — | Upstream 502 (not charged) |

---

## What Happened With the Audit Trail & Retry Safety
- `advocate_1` preserved Attempt #1 (`INVALID_OUTPUT`) alongside Attempt #2 (`COMPLETED`).
- `advocate_3` preserved Attempt #1 (`HTTP_403`) alongside Attempt #2 (`COMPLETED`).
- `judge_1..3` each preserved Attempt #1 (`HTTP_502`) and Attempt #2 (`HTTP_502`), never fabricated verdicts, and kept session status honestly marked as `FAILED`.

---

## Recommended Next Action
1. **Swap the 3 judge model IDs** to currently live, permitted models on your `aicredits.in` dashboard (for example, check exact live slugs for **Gemini Flash**, **GPT-4o-mini / GPT-4.1-mini**, **Claude Haiku**, or **DeepSeek** — or temporarily verify end-to-end judge rendering using `upstage/solar-mini-4-5`, `amazon/nova-lite-v1`, and `google/gemma-3-12b-it` in Single-Model mode).
2. **UI polish queue (unchanged from v2 Chrome walkthrough):**
   - Add spacing and segmented-tab styling on `AuthPanel.tsx` + fix stale *"Sign in to..."* subtitle on `Register` tab.
   - Standardize `Log in / Sign up` terminology across navbar and auth card.
   - Add inline SVG favicon in `frontend/index.html` to eliminate the `404` console error.
   - Add a live execution progress view during `startSession()` so slow models like `qwen3.7-flash` (46s) don't look frozen.
   - Hide raw `aicredits/` gateway prefix from primary cards (keep full slug inside `Technical / Audit log`).

---

## Final Scores (v3)
- **Clarity:** **8.0 / 10** — Unchanged since v2 (awaiting auth & jargon polish).
- **Flow:** **7.2 / 10** — Retry history & explicit `502` failure honesty work great; live progress indicator still needed.
- **Visual Consistency:** **8.4 / 10** — Strong warm editorial palette; auth spacing and favicon polish queued.
