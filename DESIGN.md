# DESIGN.md

**Project:** The Tribunal  
**Status:** Interface design brief  
**Version:** 0.1  
**Last updated:** 17 December 2026

## 1. Design intent

The interface should make a complex multi-agent process understandable without making it feel like a theatrical courtroom simulation.

The design must be practical, authentic, intuitive, accessible, and easy to inspect. The primary interface challenge is helping users understand:
- What case they are examining.
- What information is established, disputed, or uncertain.
- Which agents are working and what each one has received.
- Which outputs are valid, invalid, or failed.
- How the three judge rulings differ without combining them.
- Where the user's own judgment begins.

Prefer clear information architecture and readable content over decorative effects.

## 2. Visual and interaction principles

- Readability first, especially for long arguments and judgments.
- Clear hierarchy, consistent spacing, and restrained color.
- Distinguish facts, disputed claims, interpretations, predictions, agent arguments, judge rulings, failures, and user judgment.
- Use plain language for technical statuses.
- Show model assignments transparently.
- Use semantic HTML and accessible labels.
- Ensure keyboard navigation, visible focus, sufficient contrast, and responsive layouts.
- Avoid ornamental gavels, courtroom stock imagery, heavy textures, unnecessary animations, and forced premium styling.
- Do not rely on color alone to communicate status.

## 3. Main navigation

Suggested primary navigation:
- **Cases**
- **Create a case**
- **My sessions**
- **Account**

A case page should offer clear actions to start a session or create a customized copy.

## 4. Start a case

The first screen should present two clear paths:

### Explore cases
Show a searchable/browsable list of prepared cases. Each case preview should include:
- Title.
- Central question.
- Short summary.
- Case category, if useful.
- Evidence-boundary preview.
- Action to inspect the charge sheet.

### Create a case
Open a guided, multi-section form. Do not place every field in one intimidating wall of inputs.

Suggested sections:
1. Case identity and central question.
2. Background and decision under review.
3. Agreed facts.
4. Disputed claims.
5. Evidence boundary and exclusions.
6. Questions for deliberation.
7. Source references.

Allow users to save a draft and review a complete charge-sheet preview before submission.

For a prepared case, offer **Use this case** and, where supported, **Customize a copy**. Make clear that a customized copy does not alter the original.

## 5. Charge-sheet review

Before starting a Tribunal session, show the assembled charge sheet in a readable review view.

Use separate visual sections for:
- Agreed facts.
- Disputed claims.
- Background.
- Evidence allowed.
- Evidence excluded.
- Questions for deliberation.

Include a clear statement that structural validation does not independently verify the truth of user-provided content. Require the user to confirm the charge sheet before proceeding.

## 6. Courtroom mode selection

Present two equally understandable mode choices.

**Multi-Model Room**
- Explain that seven distinct model identities are assigned across the seven roles.
- Show the model assigned to each role.
- Explain that models may come from fewer than seven providers.
- Do not enable start if seven distinct identities are not configured.

**Single-Model Courtroom**
- Explain that one model identity powers all seven roles.
- Show the selected model once and make clear that each role still runs as a separate call.

Do not imply that one mode is automatically more accurate, fair, or neutral.

## 7. Deliberation progress

Show the workflow in clear stages:

1. Charge sheet confirmed.
2. Advocates running.
3. Advocate validation.
4. Judges running.
5. Judge validation.
6. Results ready.
7. User judgment.

This is the user-facing representation of the seven-stage engineering framework's execution and verification concepts. Do not confuse the product's runtime stages with the full development workflow. The seven course stages (Intent, Specification, Context, Plan, Execution, Verification, Audit trail) should also be documented in the project and can be shown in an audit/process page, not necessarily as seven runtime steps.

### Agent status display

Each role should have:
- Role/persona name.
- Role type: advocate or judge.
- Assigned model identity.
- Current state.
- Attempt count, if retried.
- Start/end time or duration where available.
- A short error explanation when failed.

Use text labels and icons, not color alone.

Suggested visible status labels:
- Pending
- Running
- Completed
- Failed
- Invalid output

A failed or invalid role must never display a verdict badge or verdict-shaped placeholder.

### Validation barriers

Show that judges are waiting for advocate validation. If an advocate fails:
- Explain that the judge stage is blocked.
- Show which advocate needs attention.
- Preserve and display the other successful advocate outputs.
- Offer retry if permitted.
- Do not imply that the Tribunal has completed.

If one or more judges fail after the advocate barrier passes:
- Display successful judge rulings.
- Display failed/invalid judge cards separately.
- Mark the overall session as partial.
- Do not synthesize a missing verdict.

## 8. Results layout

### Advocates
Show four advocate submissions in clearly identified sections. Make side/position visible without collapsing the argument into a score.

### Judges
Show three judge rulings side by side on wide screens, with a stacked layout on narrow screens. Each ruling should include:
- Judge profile/principle.
- Verdict.
- Main principle.
- Reasons.
- Strongest objection and answer.
- Doubt that could change the verdict.

Do not add a combined verdict, majority indicator, consensus score, or automatic winner.

### Human judgment
Place the user's judgment in a visually distinct section after the agent results.

Allow:
- `JUSTIFIED`
- `NOT JUSTIFIED`
- `UNDECIDED`
- Optional written reasoning.

Label it as **Your judgment**, not as another agent verdict. It must not overwrite or change any model output.

## 9. Audit view

Provide a clear, inspectable session record:
- Case ID and version.
- Selected courtroom mode.
- Model assignments.
- Role execution order and timestamps.
- Status and attempt history.
- Validation results.
- Safe error details.
- Prompt/profile/schema version references.
- Token usage, cost, and latency where available.

Do not expose API keys, passwords, private credentials, or internal secrets.

The audit view should help a reviewer understand what happened without requiring them to read raw server logs.

## 10. Responsive and accessible behavior

- Desktop: use available width for comparison, particularly the three judge rulings.
- Tablet/mobile: stack cards and preserve reading order.
- Long-form text must wrap naturally and remain readable.
- Controls must have labels and keyboard support.
- Focus states must be visible.
- Status must be conveyed with text as well as visual treatment.
- Avoid hover-only interactions.
- Respect reduced-motion preferences if any motion is used.

## 11. Design acceptance checklist

- [ ] A new user can distinguish Explore cases from Create a case.
- [ ] The Case Builder separates agreed facts from disputed claims.
- [ ] Users can preview and confirm the complete charge sheet.
- [ ] The two courtroom modes are clearly explained.
- [ ] The seven role assignments are visible before a run.
- [ ] Progress and validation barriers are understandable.
- [ ] Failed/invalid runs cannot be mistaken for verdicts.
- [ ] Three judge rulings remain separate.
- [ ] The user's judgment is clearly distinct from AI output.
- [ ] The interface works with keyboard navigation and narrow screens.
- [ ] Color is not the only status indicator.
