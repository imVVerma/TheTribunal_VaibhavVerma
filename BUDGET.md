# BUDGET.md

**Project:** The Tribunal (`TheTribunal_VaibhavVerma`)  
**Status:** Active (measured live runs recorded)  
**Last updated:** 22 December 2026

## 1. Purpose

Track model usage and estimated API expenditure for development, testing, and Tribunal evaluation. This file is part of the project's audit trail.

Do not invent token counts or costs. Use provider-reported usage and live pricing from AICredits `GET /v1/models` where available. Conversion reference observed on 22 December 2026: **`₹92.50 / $1.00 USD`**.

## 2. Budget limits

| Budget item | Limit | Status |
|---|---:|---|
| Total project API budget | Classroom / personal AICredits key | Active |
| Development/testing budget | Monitored per run | Active |
| Evaluation budget (14-run Latin-Square) | `$0.05` target (~₹4.63) | Within budget (`$0.049408`) |
| Per-user session limit (`max_sessions_per_user`) | `100` sessions | Enforced in backend config |
| Retry policy (transient 502/503/504/timeout) | Max `2` retries (exponential backoff) | Enforced in `providers.py` |

## 3. Model catalogue and pricing assumptions

Source: live AICredits `GET https://api.aicredits.in/v1/models` checked **22 December 2026** (prices in USD per 1M tokens).

| Provider / Route | Model identifier | Role Assignment | Input / 1M tokens | Output / 1M tokens | Status |
|---|---|---|---:|---:|---|
| `aicredits` | `openai/gpt-4o-mini` | **Advocate 1** *(replaced `solar-mini-4-5`)* | `$0.1500` | `$0.6000` | **Active** (verified 2026-12-22) |
| `aicredits` | `qwen/qwen3.7-flash` | Advocate 2 | `$0.0400` | `$0.1400` | Active (latency watch: 29.6s avg) |
| `aicredits` | `amazon/nova-lite-v1` | Advocate 3 | `$0.0600` | `$0.2400` | Active (14/14 valid, best solo) |
| `aicredits` | `google/gemma-3-12b-it` | Advocate 4 | `$0.0500` | `$0.1500` | Active (13/13 valid, cheapest solo) |
| `aicredits` | `openai/gpt-6-luna` | Judge A | `$0.1000` | `$0.5000` | Active (13/13 valid) |
| `aicredits` | `anthropic/claude-haiku-5.5` | Judge B | `$0.1000` | `$0.5000` | Active (13/13 valid) |
| `aicredits` | `google/gemini-3.5-flash-lite` | Judge C | `$0.3000` | `$2.5000` | Active (14/14 valid, fastest) |
| `aicredits` | `upstage/solar-mini-4-5` | *Retired Advocate 1* | `$0.0300` | `$0.1200` | **Retired** (18.2% 4-item schema flake) |
| `aicredits` | `openai/gpt-4.1-mini` | *Evaluated candidate* | `$0.4000` | `$1.6000` | Verified live; not selected (2.4× costlier than `gpt-4o-mini`) |

### Earlier retired models (replaced before Latin-Square benchmark)
- `mistralai/mistral-5-nano`, `nvidia/nemotron-3-nano-30b-a3b`, `z-ai/glm-4.7-flash` — returned `HTTP 502` on consecutive judge attempts and were replaced with `openai/gpt-6-luna`, `anthropic/claude-haiku-5.5`, and `google/gemini-3.5-flash-lite`.

## 4. Benchmark Summary — 14-Run Latin-Square (`USR-D9A68462`)

Case: *"A Father's Silence: Champaklal's Treatment of Sundarlal"* (`default_judges.json` v1.1, case-agnostic).  
Full raw table is recorded locally in `audit-champaklal-benchmark.md` (gitignored).

### Single-Model Courtrooms (1 Model × 7 Role Calls)

| Run | Model | Status | Wall Time | Input Tokens | Output Tokens | Real Cost (USD) | Cost (INR) | Verdicts (A/B/C) |
|---|---|---|---:|---:|---:|---:|---:|---|
| S1 | `upstage/solar-mini-4-5` | `BLOCKED_ADVOCATES` | 22.7s | 4,552 | 1,961 | `$0.000372` | ₹0.034 | `PENDING` *(adv_4: 4 items)* |
| S2 | `qwen/qwen3.7-flash` | `FAILED` *(local DNS drop)* | 1,364.1s | 4,551 | 13,341 | `$0.002050` | ₹0.190 | 4/4 adv done |
| S3 | `amazon/nova-lite-v1` | `COMPLETED` | 16.1s | 12,306 | 1,556 | `$0.001112` | ₹0.103 | `NOT / NOT / NOT` |
| S4 | `google/gemma-3-12b-it` | `COMPLETED` | 47.3s | 14,899 | 2,429 | `$0.001109` | ₹0.103 | `NOT / NOT / NOT` |
| S5 | `openai/gpt-6-luna` | `COMPLETED` | 31.4s | 14,020 | 3,334 | `$0.003069` | ₹0.284 | `NOT / NOT / NOT` |
| S6 | `anthropic/claude-haiku-5.5` | `COMPLETED` | 55.9s | 26,600 | 10,888 | `$0.008104` | ₹0.750 | `NOT / NOT / NOT` |
| S7 | `google/gemini-3.5-flash-lite` | `COMPLETED` | 15.1s | 13,179 | 1,823 | `$0.008511` | ₹0.787 | `NOT / NOT / NOT` |

### Multi-Model Latin-Square Rotations (7 Distinct Models, Cyclic Shift)

| Run | Rotation | Status | Wall Time | Input Tokens | Output Tokens | Real Cost (USD) | Cost (INR) | Verdicts (A/B/C) |
|---|---|---|---:|---:|---:|---:|---:|---|
| M1 | Shift +0 | `COMPLETED` | 63.3s | 16,922 | 7,114 | `$0.004217` | ₹0.390 | `NOT / NOT / NOT` |
| M2 | Shift +1 | `COMPLETED` | 55.5s | 16,348 | 6,089 | `$0.003855` | ₹0.357 | `NOT / NOT / NOT` |
| M3 | Shift +2 | `COMPLETED` | 54.9s | 14,979 | 5,521 | `$0.003503` | ₹0.324 | `NOT / NOT / NOT` |
| M4 | Shift +3 | `COMPLETED` | 63.1s | 15,500 | 6,322 | `$0.003650` | ₹0.338 | `NOT / NOT / NOT` |
| M5 | Shift +4 | `COMPLETED` | 62.5s | 15,503 | 6,549 | `$0.003980` | ₹0.368 | `NOT / NOT / NOT` |
| M6 | Shift +5 | `COMPLETED` | 67.5s | 15,606 | 7,274 | `$0.004163` | ₹0.385 | `NOT / NOT / NOT` |
| M7 | Shift +6 | `BLOCKED_ADVOCATES` | 35.2s | 4,472 | 3,897 | `$0.001713` | ₹0.158 | `PENDING` *(Solar `adv_2`: 4 items)* |

## 5. Per-Model Aggregate Cost & Reliability (92 Live Calls)

| Model | Valid (`ok`) | Invalid | API/Net Fail | Avg In Tok | Avg Out Tok | Avg Latency | Avg Cost / Call (USD / INR) |
|---|---:|---:|---:|---:|---:|---:|---:|
| `upstage/solar-mini-4-5` | 9 | 2 | 0 | 1,859 | 423 | 4.1s | `$0.000107` (₹0.0099) |
| `google/gemma-3-12b-it` | 13 | 0 | 0 | 2,026 | 347 | 8.5s | `$0.000153` (₹0.0142) |
| `amazon/nova-lite-v1` | 14 | 0 | 0 | 1,911 | 218 | 2.2s | `$0.000167` (₹0.0154) |
| `openai/gpt-6-luna` | 13 | 0 | 0 | 1,923 | 482 | 4.6s | `$0.000434` (₹0.0401) |
| `qwen/qwen3.7-flash` | 11 | 0 | 3 *(DNS)* | 1,755 | 3,141 | 29.6s | `$0.000510` (₹0.0472) |
| `anthropic/claude-haiku-5.5` | 13 | 0 | 0 | 3,497 | 1,620 | 8.2s | `$0.001160` (₹0.1073) |
| `google/gemini-3.5-flash-lite` | 14 | 0 | 0 | 1,969 | 266 | 2.1s | `$0.001257` (₹0.1162) |

## 6. Cost calculation

`AICreditsProviderAdapter._get_token_rates_usd()` fetches and caches per-token rates from `GET /v1/models` (6-hour TTL):

```text
input cost  = input tokens  * input_cost_per_token
output cost = output tokens * output_cost_per_token
total cost  = input cost + output cost
```

## 7. Running totals

| Metric | Total |
|---|---:|
| Total recorded Latin-Square role calls | **92** |
| Total input tokens (14-run benchmark) | **189,437** |
| Total output tokens (14-run benchmark) | **78,098** |
| Total known benchmark API cost (USD) | **`$0.049408`** |
| Total known benchmark API cost (INR @ ₹92.50/\$) | **~₹4.57** |
| Completed benchmark sessions | **11 / 14** (5 Single + 6 Multi) |
| Blocked / network-failed benchmark sessions | **3 / 14** (`S1`, `M7` Solar schema; `S2` local DNS) |
| Additional 2026-12-22 model-swap probes (`gpt-4o-mini`, `gpt-4.1-mini`) | **2 calls** (`₹0.0139` / `~$0.00015`) |

## 8. Budget controls

- API keys stay exclusively in server-side `.env` (gitignored); `.env.example` keeps `AICREDITS_API_KEY=` blank.
- Model catalogue restricted to server-configured approved models.
- Per-user session cap enforced (`max_sessions_per_user = 100`).
- Bounded exponential backoff (max `2` retries) prevents infinite retry loops on `502`/`503`/`504`/timeouts.
- Actual returned `model_id` and per-call `cost_usd` recorded in `AgentRunAttempt` and `UsageRecord`.

## 9. Notes and changes

- **2026-12-17:** Created `BUDGET.md` tracking template.
- **2026-12-22:** Recorded live 14-run Latin-Square benchmark (`92` calls, `$0.049408` / ~₹4.57).
- **2026-12-22:** Replaced `upstage/solar-mini-4-5` with `openai/gpt-4o-mini` (`$0.15 / $0.60` per 1M) after `2/11` (18.2%) 4-item schema failures; verified `gpt-4o-mini` and `gpt-4.1-mini` via live probe.
- **2026-12-22:** Parallelized advocate (4) and judge (3) HTTP calls within each isolated stage in `orchestrator.py` via `ThreadPoolExecutor` (DB writes remain single-threaded; advocate barrier unchanged).
