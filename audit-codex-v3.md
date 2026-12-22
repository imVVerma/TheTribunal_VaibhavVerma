# The Tribunal: Courtroom Modes Journey Audit

## Scope and status

Requested evaluation: follow the complete case journey with courtroom knowledge, compare Single-Model Courtroom (one identity across seven sequential role calls) with Multi-Model Room (seven distinct identities), and assess what the UI exposes about cost, latency, and quality.

The comparison could not safely reach model inference. The local UI remained connected to the old model catalogue after the registry fix: its role selectors still offered Mistral 5 Nano, Nemotron 3 Nano, and GLM 4.7 Flash as judges, and the prior rejection for `aicredits/mistralai/mistral-5-nano` was still visible. The intended IDs are GPT-6 Luna, Claude Haiku 5.5, and Gemini 3.5 Flash-Lite. No new model calls were launched in this audit, so there are no new run costs, latencies, or generated outputs to compare. This is a runtime synchronization blocker, not evidence about model quality.

## Journey observed

1. **Landing:** The hero frames the product as structured multi-agent deliberation and makes the no-combined-verdict/human-final-call principles visible. The “Mode A/Mode B” section explains the high-level mode distinction in straightforward terms.
2. **Sign in:** Existing demo account remained signed in. The account chip identified the active profile as `test1`; no fresh signup was performed.
3. **Case Library:** The Case Library loaded five cases with central-question summaries. “Open workspace” was easy to identify.
4. **Workspace:** The Jon Snow case puts its central question at the top, then separates Overview, Agreed Facts, Disputed Claims, and Evidence & Questions. This is useful for a courtroom-literate user because it keeps record material organized before deliberation.
5. **Run setup:** Multi-Model Room showed four advocate assignments and three judge assignments. The advocates were set to the intended Solar, Qwen, Nova, and Gemma models; judges were stale Mistral, Nemotron, and GLM. The error remained: Judge A’s Mistral ID was absent from the backend-approved catalogue. Start was not attempted again, to avoid another rejected session or accidentally running unapproved models.
6. **Stages 1–4, session detail, audit log:** Not reached in a fresh session. Therefore generated advocate reasoning, judge differences, side-by-side comparison, user judgment, and completed-session audit/usage presentation were not evaluated live.

## Mode and measurement evaluation

### Mode semantics

The landing copy accurately distinguishes one model identity performing seven separate role calls from seven distinct identities assigned one per role. The “separate, isolated API calls” and “seven distinct model identities” language is especially useful for a user who knows courtroom roles. The case setup controls, however, didn’t reflect the updated canonical backend configuration, so the selected Multi-Model Room could not start.

### Cost tracking

No completed run was available to inspect. The earlier application source includes usage records with token, cost, and latency fields, but this does not establish that the UI exposes a useful cost total or per-role cost breakdown to the user. On the screens actually reached, the launch panel gave no cost estimate or indication that seven live calls would be billed. A completed audit must check whether actual cost values are present, whether missing provider cost is labeled as unavailable, and whether users can compare totals by mode.

### Latency tracking

No completed run was available to inspect. The UI stage and loading states could not be judged under actual inference. The backend records per-attempt latency in source, but the user-facing presence of per-role and total elapsed time was not verified. A mode comparison should show total wall-clock time separately from summed role-call latency, since Multi-Model parallel scheduling can change elapsed time even when total work differs.

### Output quality

No new model outputs were generated, so there is no evidence to compare quality. A meaningful comparison needs the same case snapshot, same advocate/judge prompts and validation rules, and a recorded set of seven completed outputs for each mode. It should compare evidence grounding, distinctiveness of advocate positions, judge reasoning quality, schema validity, and consistency, while keeping the three judge verdicts separate. Do not infer that a model is better from one successful sample alone.

## UX findings

| Severity | Location | Finding | Recommended action |
|---|---|---|---|
| High | Runtime / model registry | UI continued to show the previous catalogue after configuration/code changed. | Restart the actual backend serving port 8000, hard-refresh the frontend, then confirm `/api/models` from the browser-connected service before running. |
| High | Run setup | Judge selectors showed models other than the user-approved intended IDs. | Ensure the live API lists exactly the configured assignments and show role-to-model IDs in the confirmation summary. |
| High | Start Run | The stale validation error persisted in the workspace and explains the failure with an internal model ID. | Clear stale errors when catalogue refreshes; explain which assignment is invalid and how to refresh/reselect. |
| Medium | Run setup | No cost/latency estimate is shown before starting, despite seven live calls per run. | Explain call count and whether provider pricing is available before the user starts. |
| Medium | Results/audit | Cost and latency visibility could not be verified because no completed run was reachable. | Surface run total and per-role token/cost/latency, mark unavailable cost explicitly, and expose model assigned versus reported by provider. |
| Medium | Mode comparison | Landing explains mode mechanics but does not establish an in-product comparison workflow or matched-run context. | Provide a clear way to compare two runs of the same case and show mode, model mapping, run timestamps, and metrics side by side. |

## Next verification needed

- Restart the backend process that actually serves `localhost:8000` and verify its process/environment source; the attempted restart did not replace the stale service.
- Confirm the live UI reads exactly the intended seven IDs from `/api/models` and that model assignments persist in each created session.
- Complete one run per mode on the same case. Record seven role statuses, provider-reported identities, per-role and total token/cost/latency, and human-readable errors.
- Review all outputs and Stage 3 comparison; then save a separate human judgment for each run to inspect persistence and session/audit history.
- No conclusions about cost, latency, or quality differences should be made until those observations exist.

## Follow-up attempt after configuration fix

After the user asked to proceed, I started a fresh backend on port 8011 and a Vite frontend on port 5174 with `VITE_API_TARGET` set to that backend. Both processes reported startup success in the execution environment, but shell HTTP requests to those ports timed out and Chrome could not open either local URL. The existing user browser remained attached to its old app at `localhost:5173`; after reload it still showed the stale judge options (Mistral 5 Nano, Nemotron 3 Nano, GLM 4.7 Flash) and the old Mistral rejection. The newly started processes were stopped after this isolation was confirmed.

No calls were made for either mode. The remaining blocker is that this execution environment cannot replace or reach the backend/frontend processes serving the user's browser. The user will need to restart the local backend/frontend in the same host environment, or provide a browser-accessible updated deployment. Once the browser's `/api/models` catalogue shows the intended seven IDs, the two-mode evaluation can continue. Cost, latency, and model quality remain unmeasured.

## Follow-up: user requested local service restart

After the user confirmed the old backend/frontend terminals were closed, I started the backend from `backend/` on `0.0.0.0:8000` and Vite from `frontend/` on `0.0.0.0:5173`; both reported successful startup. However, an HTTP request from the execution environment timed out and Chrome showed `ERR_CONNECTION_TIMED_OUT` for the local app. Browser state briefly showed previously loaded Case Library content, but a full reload surfaced the connection error. The host shell launch path is blocked by computer-use policy, so I could not start services directly in the host desktop process/network context. No live mode run was started and no model API calls were made.

To continue the requested comparison, the backend and frontend need to be started in the host environment reachable by Chrome. Once reachable, verify that `/api/models` exposes `aicredits/openai/gpt-6-luna`, `aicredits/anthropic/claude-haiku-5.5`, and `aicredits/google/gemini-3.5-flash-lite` alongside the four advocate IDs before starting either mode.

## Completed end-to-end comparison (2026-12-22, local demo account)

Both runs used the same prepared case `TRB-JS-001` (The killing of Daenerys Targaryen), same charge sheet and prompt/schema versions, and completed all four advocate plus three judge attempts. A separate human judgment (`UNDECIDED`, with the same short audit rationale) was saved for each session. The sessions remain separate in the app.

### Mode configuration and outcomes

| Metric | Single-Model Courtroom | Multi-Model Room |
|---|---:|---:|
| Role calls / attempts | 7 / 7 completed | 7 / 7 completed |
| Model assignment | Solar Mini 4.5 for all roles | Solar Mini 4.5, Qwen 3.7 Flash, Nova Lite v1, Gemma 3 12B IT; judges GPT-6 Luna, Claude Haiku 5.5, Gemini 3.5 Flash-Lite |
| Input tokens | 23,927 | 22,829 |
| Output tokens | 5,833 | 7,831 |
| Total tokens | 29,760 | 30,660 |
| Reported cost | $0.000000; all 7 attempts unavailable | $0.000000; all 7 attempts unavailable |
| Cumulative attempt latency | 17,748 ms | 60,739 ms |
| Result | Completed, 4/4 advocates and 3/3 rulings | Completed, 4/4 advocates and 3/3 rulings |
| Judge A (Duty and Right) | NOT JUSTIFIED | NOT JUSTIFIED |
| Judge B (Harm and Liberty) | JUSTIFIED | JUSTIFIED |
| Judge C (Power and Responsibility) | NOT JUSTIFIED | NOT JUSTIFIED |
| Human judgment saved | UNDECIDED | UNDECIDED |

Cumulative latency is the sum of per-role attempts reported by the audit screen, not a measured user-perceived wall-clock comparison. The timeline makes stage progression visible; in this particular run, Multi-Model attempt latency summed to about 3.4 times the Single-Model run. Do not interpret this as an inherent mode penalty: model speed, provider congestion, and scheduling affect it. The UI does not provide an actual provider charge: `$0.000000 (7 unavailable)` is not zero cost. No dollar cost comparison is possible from this run.

### What the generated content showed

- Both modes completed validation and kept three independent judge outputs. In this case, both modes produced the same three verdicts, so the verdict outcome alone does not show a mode difference.
- The Single-Model run’s four advocate positions were consistently skeptical of the killing; the briefs repeatedly returned to uncertain imminence and possible non-lethal alternatives. Their wording and nuance varied, but argument structure was notably repetitive.
- The Multi-Model advocates were more differentiated in this sample: Jon Snow’s Solar brief opposed justification, Tyrion’s Qwen brief supported it, Daenerys’s Nova brief opposed it, and Grey Worm’s Gemma brief opposed it. The first two advocates therefore made the defense/prosecution tension more visible.
- The judge reasoning also varied by model. GPT-6 Luna’s Judge A gave a compact universal-rule argument; Claude Haiku’s Judge B made harm prevention and expected consequences central; Gemini Flash-Lite’s Judge C emphasized public space and unilateral violence. Their shared verdict pattern still had different stated principles.
- One sample cannot establish general quality superiority. These are materially different model identities, with only one case and one run each; a stronger evaluation would use repeated matched runs and a rubric for fact-grounding, completeness, distinctiveness, schema quality, and unsupported claims.

### Journey and information presentation findings

- **Case entry:** The library provided a concise question preview; the workspace foregrounded the central question and separated agreed facts, disputed claims, and evidence/questions into tabs. This is clear for a courtroom-literate user.
- **Run configuration:** The updated API-fed selectors displayed all seven approved IDs. Multi-Model Room’s first-four/last-three defaults mapped the intended advocate and judge assignments correctly. The UI shows model identities, though long dropdown lists and duplicate model name information add setup friction.
- **Execution:** The view displayed “Running deliberation...” and then the completed advocate stage. Judges started only after moving from the advocate stage; all seven role outputs were marked Completed in both runs. The stage boundary and retry states are understandable.
- **Advocates:** Cards expose side, advocate identity, completed status, assigned model, position, key uncertainty, and expandable full brief. The clear position/uncertainty summary supports scanning. In Multi-Model, different writing styles helped reveal distinct argument approaches.
- **Judges:** Cards show verdict, main principle, fact-grounded reasons, strongest objection/response, and doubt. The model identity is visible in metadata. The “lens” basis plus concrete principle gives enough context for a knowledgeable reader, though the full reason text is long.
- **Compare & Weigh:** Judge verdicts are side by side in a matrix with principles, objections, and doubts; advocate uncertainties and judge doubts are separately listed. This is useful, but large text cells require horizontal/vertical scanning and the repeated uncertainty phrasing can be overwhelming. “Presentation Layer Only” and “no invented links” are technical assurances, not user-oriented guidance.
- **Your Judgment:** The form first recaps the three judge verdicts without combining them and gives optional prompts about arguments, agreed facts, unresolved claims, and doubts. The separate-save message makes clear that the human decision does not alter AI outputs. Both sessions accepted and visibly confirmed an `UNDECIDED` judgment.
- **Technical / Audit log:** It says it tracks tokens, latency, and cost, and does show total attempts, token totals, cost availability, cumulative latency, role-to-model assignments, schemas, and event timeline. This is strong transparency. The important usability issue is that unavailable cost is rendered as `$0.000000` with an unavailable count, which can be mistaken for free; show “Cost unavailable” as the headline and avoid a zero-dollar total when all values are missing.
- **Mode comparison:** The app’s individual session details do not provide an obvious cross-session comparison view. Users must retain metrics from one run and open the other. A paired comparison screen should align role outputs, assignments, validation, total/per-role usage, and judgments for the same case.

## Updated friction ranking from the complete run

| Severity | Location | Problem | Fix |
|---|---|---|---|
| High | Technical / Audit log | `$0.000000 (7 unavailable)` falsely reads as free even though every call’s cost is missing. | Render “Cost unavailable for all 7 attempts” and suppress the zero total. |
| High | Sessions / comparing modes | No paired view exists; user must manually retain metrics and navigate between sessions. | Add same-case run comparison with side-by-side assignments, output, verdicts, tokens, latency, and cost availability. |
| Medium | Compare & Weigh | Wide matrix contains long paragraphs and repeats very similar “flip verdict” uncertainties. | Summarize each judge’s distinctive reasoning first, then expand full rows; keep row labels sticky on narrow viewports. |
| Medium | Run setup | Model selectors are long and mode configuration lacks a final seven-role summary before starting. | Show compact role → model mapping and total call count in a confirmation summary. |
| Medium | Audit metrics | Cumulative attempt latency is presented without clarifying it is summed role time rather than wall-clock elapsed time. | Label it “sum of role-call latency” and show session wall-clock duration separately. |
| Low | Stage 1/2 metadata | Model IDs and role keys are technical; display name and human role are more useful to most readers. | Keep IDs in the audit view and make them secondary in deliberation cards. |

## Final judgment and trust note

The interface supports a courtroom-literate user through a coherent read → compare → decide sequence, preserves separate judge rulings, and visibly stores a separate human judgment. This run showed meaningful differences in advocate framing between modes, but identical judge verdict patterns and unavailable cost data. It supports a useful demonstration of how assigned models shape language and argument framing; it does not establish which mode or model is generally better or cheaper.
