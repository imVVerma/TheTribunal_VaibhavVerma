# The Tribunal: First-Time User UI/UX Audit

## Executive Summary
- The four-stage deliberation structure is visible and preserves a useful separation between advocates, judges, comparison, and the user's own judgment.
- The product's central promise (independent voices; human makes the final call) is stated clearly on the landing page and reinforced in the session view.
- Newcomer comprehension is held back by legal/technical vocabulary (charge sheet, prosecution, verdict, philosophical lens, validation) and model configuration exposed before a run.
- The staged session view provides unusually thorough comparison material, but dense text and tabular layouts put substantial reading effort on the user.
- This was a source-based inspection; no authenticated live run or populated session was available to validate real content rendering or responsive behavior in-browser.

## Screen-by-Screen Newbie Walkthrough

1. **Landing Page (`LandingView.tsx`)** — The hero communicates that the app compares multiple perspectives and the user decides. The four-step pipeline and featured case establish a path. “Advocates,” “deliberation,” and “charge sheet” style language needs plain-language glosses; visitors can encounter a sign-in gate when trying to explore, which interrupts the promised exploration before a sample is available.
2. **Auth (`AuthPanel.tsx`)** — Log in and sign up are conventional. Explain briefly why an account is needed and what will be saved; otherwise the gate feels like an unexplained prerequisite. Switching modes should preserve a clear return path to exploration.
3. **Case Library / case detail (`CaseLibraryView.tsx`)** — Case selection and case facts/evidence boundaries support informed choice. “Charge sheet,” “case type,” role names, model modes, and “Needs 7 models” are system/domain concepts. Run setup mixes case review with technical model assignment, increasing cognitive load. The required reviewed checkbox is responsible but its label is procedural rather than reassuring.
4. **Create Case / JSON Import (`CaseBuilderView.tsx`)** — The numbered preparation/import and editing steps provide structure. JSON is a power-user format and the external AI preparation flow assumes familiarity with AI-generated structured data. Keep manual entry as the obvious beginner route, show a small example, and explain validation as format checking rather than truth checking (the latter note is already present at launch).
5. **Case Workspace / Start Run (`CaseLibraryView.tsx`)** — The launch panel makes the main action and review requirement visible. “Single-Model Courtroom,” “Multi-Model Room,” “role calls,” and model IDs are jargon. The primary action “Start Tribunal” does not preview duration, what happens next, or that results open in Sessions. Disabled states need nearby plain-language explanation.
6. **Stage 1: Advocates (`SessionDetailView.tsx`)** — “Hear both sides” is a strong plain-language heading. Four briefs split into Defense and Prosecution, but those terms are unexplained and may imply formal legal procedure. Content distinguishes evidence/reasons and uncertainties, which helps, yet long cards make it hard to retain each advocate's position while reading the next.
7. **Stage 2: Judges** — Independence and no-merging are clearly stated. Verdict, philosophical lens, principle, objection, and doubt fields explain reasoning, but the lens terminology and “working rules” need plain-language descriptions. Three full cards make differences difficult to hold in working memory.
8. **Stage 3: Compare & Weigh** — The legend and judge matrix provide useful structure. “Presentation Layer Only,” “validated,” and “flipping doubt” are technical or unnatural. Wide matrix cells are text-heavy; a comparison should foreground the key difference and let users expand details. The “Inspect Facts & Boundaries” button reads as a developer or policy tool.
9. **Stage 4: Your Judgment** — Separate human judgment is a trustworthy concept and the staged flow has back navigation. The user needs a concise neutral recap and plain-language definitions of available verdict choices before committing. “Weighing Context” and “Final Decision” may sound more final/official than the exploratory exercise is.
10. **Sessions List** — “My sessions” is understandable after a run; empty state gives a next step. “Partial,” “Blocked,” and case version metadata need explanations. Delete confirmation is a good safety affordance.
11. **Technical / Audit Log (`SessionDetailView.tsx`)** — Making technical execution details optional keeps the main flow focused. The title is clear to technical users; status/error fields should include human-readable explanations and distinguish system failure from a substantive result.

## Advocates, Judges & Deliberation Clarity Review

- **Advocates:** The two-side grouping is easy to scan. Each brief's “position,” evidence/reasons, objection, and uncertainty structure helps separate claims from support. Explicitly define “agreed facts” versus disputed claims and label predictions/opinions in ordinary language at the point of use. Role identity should remain visible in every expanded/collapsed state.
- **Judges:** Each ruling supplies a verdict, principle, fact-grounded reasons, strongest objection/response, and a doubt that could change the outcome. This is a strong trust pattern. Explain that a “lens” is a way of prioritizing values, with a one-line everyday description beside each judge's named lens.
- **Differences:** Independent cards and a matrix expose distinct verdicts and reasoning dimensions, but users still have to remember four advocate briefs and scan dense judge cards. Add a short “how these differ” summary sourced from visible outputs, plus persistent judge names/lenses and links back to relevant arguments. Do not imply an advocate caused a particular judge ruling unless the system actually records that link.
- **Transition to decision:** The back/continue actions make sequence clear. Before the judgment form, offer a short recap of the central question, key agreed facts, disputed points, and judge disagreements. Explain that the user's judgment is their own and can be saved separately; this is already reinforced in the save confirmation.

## Typography & Design Theme Consistency Audit

- `frontend/src/index.css` defines a coherent system sans body font and Georgia-like serif for brand and major headings. This is appropriate, but global `h2` is serif while `h3` is sans; custom headings in cards and stage panels can therefore feel inconsistent when semantic level changes rather than visual importance changes.
- Scale is generally restrained (`h2` 1.55rem, `h3` 1.12rem, small/meta labels below 1rem). Dense deliberation labels and micro-meta are at risk of becoming too small beside long body text. The serif/sans distinction works best for page-level headings; ensure nested card headings use consistent hierarchy.
- Palette is disciplined: warm neutral background, white surfaces, navy action color, and green/amber/red status colors. Fact/claim accents use green/amber in `.subpanel-facts` and `.subpanel-claims`; keep a visible text label so meaning never depends on color alone.
- Left accents appear on featured case, facts, claims, and central question. The pattern is legible but meanings vary by context; preserve semantic mapping consistently and avoid stacking inner and outer accents where both appear.
- Badges/pills cover status, role, and mode concepts. Their compact styling is consistent, but labels such as `PARTIAL`, `INVALID_OUTPUT`, and “Needs 7 models” expose implementation language; translate these to user-facing copy and provide explanation on hover/focus or inline.
- Buttons have clear primary, secondary, ghost, danger, and tab variants. The launch CTA and stage continuation use primary consistently. Small action buttons in dense rows can compete with content; destructive action is appropriately outlined and requires confirmation.
- Cards and grids use consistent radii, borders, and spacing tokens. `grid-cards` has a 310px minimum and `.judges-grid` switches to one column below 960px; compare tables use horizontal scrolling. These are sensible fallbacks, but narrow screens should be checked for clipped action rows, sticky launch panel overlap, and long unbroken technical identifiers.
- Alignment is mostly built on shared flex/grid helpers. Some inline margins in `SessionDetailView.tsx` and numerous component-specific classes bypass tokens, making spacing drift more likely. Source review cannot confirm actual viewport behavior; browser inspection with populated data remains outstanding.

## Top 10 Ranked Issues (Severity | Location | Problem | Fix)

| Severity | Location | Problem | Fix |
|---|---|---|---|
| High | Case Library / `CaseLibraryView.tsx` launch panel | Courtroom modes, seven role model assignments, and model IDs confront a beginner before they can start. | Put a “Use recommended setup” default first; collapse advanced model choices and explain each mode in plain language. |
| High | Auth / `AuthPanel.tsx`, landing-to-cases transition | Exploration can hit a sign-in wall without explaining why or offering a meaningful preview. | Explain what account enables and provide a read-only sample case/results walkthrough before the gate. |
| High | Stage 3 / `SessionDetailView.tsx` comparison matrix | Dense multi-column text requires remembering earlier cards and is difficult to compare, especially on narrow screens. | Add a concise differences summary and progressive disclosure per judge; provide a stacked mobile comparison with labels. |
| High | Stage 4 / `SessionDetailView.tsx` judgment form | A newcomer may not know what verdict choices mean or how to weigh uncertainty. | Define choices in plain language and show a neutral recap plus a short decision prompt before submission. |
| Medium | Stage 1 / `SessionDetailView.tsx` advocate groups | Defense/prosecution assumes courtroom knowledge; evidence, argument, and prediction distinctions are not self-explanatory. | Rename or gloss as “supports the action” / “opposes the action”; label fact, interpretation, and prediction explicitly. |
| Medium | Stage 2 / judge cards | “Philosophical lens,” “principle,” and “doubt that could flip verdict” are abstract labels; three cards are hard to retain. | Add plain-language helper text and compact each judge into verdict + top reason + key uncertainty, with details expandable. |
| Medium | Create Case / `CaseBuilderView.tsx` JSON import | JSON and “validate” create an intimidating technical path for first-time users. | Lead with guided manual form; add an example JSON and explain that validation checks structure, not truth. |
| Medium | Run launch / `CaseLibraryView.tsx` | “Start Tribunal” is abrupt and does not set expectations for processing or where results appear. | Say what will run and where results will open; show progress and an estimated wait where available. |
| Low | Sessions List / `SessionsListView.tsx` | “Partial” and “Blocked” statuses are unclear and may be mistaken for legal outcomes. | Use “Some responses missing” / “Could not start” with a short cause and recovery action. |
| Low | Shared styles / `index.css`; `SessionDetailView.tsx` | Tiny metadata, inline spacing, and technical status pills produce visual density and local inconsistency. | Raise secondary text legibility, replace inline spacing with shared classes/tokens, and standardize user-facing status treatments. |

## What Works Well (Keep As-Is)

- The landing page states that the human makes the final call; it avoids implying a single authoritative AI verdict.
- Four visible stages and explicit back/continue controls provide a dependable reading path.
- Advocate isolation and independent judge rulings are clearly disclosed, supporting trust in the process.
- The interface preserves judge verdicts separately and does not invent a combined result.
- Fact, argument, interpretation, and uncertainty have distinct legend/category treatments in Compare & Weigh.
- The launch review checkbox and the warning that structural validation does not establish factual truth are responsible cues.
- Technical audit details are optional, keeping execution metadata out of the primary reading path.
- Human judgment is stored separately from AI rulings, and the save confirmation states that separation.
- Delete requires a confirmation step; empty states point users toward a sensible next action.
- CSS uses centralized color, radius, and shadow variables, with responsive grid breakpoints and visible keyboard focus outlines.

## Final Score

- **Clarity: 6/10** — The journey is signposted, but domain and model terminology assumes knowledge the persona does not have.
- **Flow: 7/10** — Staged navigation is coherent; account gating, run setup, and the step into judgment need more explanation and support.
- **Visual Consistency: 7/10** — Shared palette, tokens, cards, and button variants are solid, though dense text and small metadata weaken readability.
