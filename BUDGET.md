# BUDGET.md

**Project:** The Tribunal  
**Status:** Tracking template  
**Last updated:** 17 December 2026

## 1. Purpose

Track model usage and estimated API expenditure for development, testing, and Tribunal evaluation. This file is part of the project's audit trail.

Do not invent token counts or costs. Use provider-reported usage where available. If a provider does not return usage or pricing data, record `Unavailable` and explain how any estimate was calculated.

## 2. Budget limits

| Budget item | Limit | Status |
|---|---:|---|
| Total project API budget | To be confirmed | Not set |
| Development/testing budget | To be confirmed | Not set |
| Evaluation budget | To be confirmed | Not set |
| Per-user run limit | To be confirmed | Not set |
| Per-session cost limit | To be confirmed | Not set |

Set these limits before running large batches or exposing the deployed app to public users.

## 3. Model catalogue and pricing assumptions

Record the exact provider, model identifier, pricing source, and date checked before calculating costs.

| Provider | Model identifier | Input price / 1M tokens | Output price / 1M tokens | Currency | Pricing source/date |
|---|---|---:|---:|---|---|
| Pending | Pending | Pending | Pending | Pending | Pending |

Pricing can change. Keep the source and date with each pricing assumption. Account for cached tokens, reasoning tokens, tool calls, or other billable categories when the provider reports them.

## 4. Run log

Add one row per role attempt. Retries must be separate rows.

| Date/time | Session ID | Mode | Role | Provider/model | Attempt | Input tokens | Output tokens | Other billable usage | Cost | Latency | Status |
|---|---|---|---|---|---:|---:|---:|---|---:|---:|---|
| No measured runs recorded yet | | | | | | | | | | | |

## 5. Evaluation batches

Use this section to summarize controlled comparisons between Multi-Model Room and Single-Model Courtroom.

| Batch | Case/version | Mode | Number of sessions | Completed | Failed/partial | Total tokens | Total cost | Mean latency |
|---|---|---|---:|---:|---:|---:|---:|---:|
| No evaluation batch recorded yet | | | | | | | | |

For a fair comparison, keep the case version, role profiles, prompts, schemas, and run conditions consistent. Record deviations.

## 6. Cost calculation

When provider pricing is known and usage is reported:

```text
input cost  = input tokens  / 1,000,000 * input price per 1M
output cost = output tokens / 1,000,000 * output price per 1M
total cost  = input cost + output cost + other billable charges
```

Use the provider's actual billing rules where they differ from this simplified calculation. Record currency and conversion assumptions if converting currencies.

## 7. Running totals

| Metric | Total |
|---|---:|
| Total recorded role attempts | 0 |
| Total input tokens | 0 |
| Total output tokens | 0 |
| Total known API cost | 0 |
| Attempts with unavailable usage/cost | 0 |
| Completed sessions | 0 |
| Failed or partial sessions | 0 |

These totals are placeholders until actual runs are recorded.

## 8. Budget controls

Before enabling live model calls:
- Keep API keys in server-side environment variables or secret management.
- Restrict the model catalogue to approved models.
- Apply authentication and authorization.
- Add per-user and per-session limits.
- Add rate limiting and sensible concurrency limits.
- Set a maximum number of retries.
- Prevent accidental repeated submissions.
- Log usage and cost after every attempt where available.
- Provide a clear error when the configured budget or usage limit is reached.

## 9. Notes and changes

Record changes to provider pricing, budget limits, model assignments, estimation methods, or evaluation conditions here with dates.
