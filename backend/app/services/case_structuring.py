"""Preparatory Case Structuring Assistant (deterministic mock adapter).

This is an 8th pre-courtroom helper kept strictly separate from the seven
deliberation agents. It organizes a user's plain-language description into an
editable draft charge sheet and four case-specific advocate perspectives without
inventing facts, fabricating sources, or auto-approving the case.
"""

import re

from app.schemas.case import (
    AdvocateProfile,
    AdvocateSide,
    CaseStructureDraft,
    CaseStructureRequest,
    CaseStructureResponse,
    ClaimItem,
    ClarifyingQuestion,
    DeliberationQuestion,
    EvidenceBoundary,
    FactItem,
    StructureStatus,
)


def _split_sentences(text: str) -> list[str]:
    parts = [p.strip() for p in re.split(r"(?<=[.!?])\s+|\r?\n+", text.strip()) if p.strip()]
    return [p for p in parts if len(p) >= 8]


def _derive_title(description: str) -> str:
    first = _split_sentences(description)[0] if _split_sentences(description) else description.strip()
    words = first.split()
    snippet = " ".join(words[:9]).rstrip(".,;:!?")
    if len(snippet) < 3:
        return "Untitled Custom Case"
    return snippet + ("..." if len(words) > 9 else "")


def _infer_topic(text: str) -> tuple[str, str, str, str, str]:
    """Infer sensible representative role labels from topic keywords without inventing facts."""
    lower = text.lower()
    if any(k in lower for k in ("facial recognition", "camera", "surveillance", "privacy", "cctv")):
        return (
            "Public Safety & Technology Policy",
            "City Government / Public Safety Authority",
            "Public Safety Official",
            "Policy & Operations Lead",
            "Civil Liberties Advocate",
        )
    if any(k in lower for k in ("ai ", "artificial intelligence", "algorithm", "automation", "model", "shut down")):
        return (
            "AI Governance & Safety",
            "System Operator / Leadership",
            "Safety & Risk Lead",
            "Systems Governance Director",
            "Affected User Representative",
        )
    if any(k in lower for k in ("climate", "emissions", "carbon", "environment", "energy", "pipeline")):
        return (
            "Environmental & Energy Policy",
            "Regulatory Authority",
            "Energy Reliability Advocate",
            "Economic Transition Planner",
            "Environmental Protection Advocate",
        )
    if any(k in lower for k in ("medical", "hospital", "triage", "patient", "vaccine", "drug", "health")):
        return (
            "Public Health & Medical Ethics",
            "Medical Committee / Health Authority",
            "Public Health Official",
            "Clinical Operations Lead",
            "Patient Rights Advocate",
        )
    return (
        "Ethical & Policy Decision",
        "Decision-Making Authority",
        "Proponent of the Decision",
        "Operational / Institutional Adviser",
        "Rights & Accountability Critic",
    )


def _build_default_advocates(
    decision_maker: str,
    supporting_primary: str,
    supporting_secondary: str,
    opposing_primary: str,
    opposing_secondary: str,
    action_summary: str,
) -> list[AdvocateProfile]:
    """Generate four case-specific representative perspectives (2 Defense, 2 Prosecution)."""
    return [
        AdvocateProfile(
            role_key="advocate_1",
            display_name=supporting_primary,
            side=AdvocateSide.DEFENSE,
            subtitle="Defense — Primary supporter of the decision",
            task=f"Argue that {decision_maker}'s decision ({action_summary}) was justified given the pressures and objectives at the time.",
            background=f"Represents the perspective of {supporting_primary}, responsible for weighing immediate risks and practical constraints.",
            values=["Preventing foreseeable harm", "Practical responsibility", "Timely action"],
            key_evidence_to_stress=["Agreed background facts", "Risks of inaction noted in the record"],
            how_to_argue="Ground every claim in the agreed facts. Acknowledge trade-offs and explain why the decision was reasonable compared to available alternatives.",
            must_admit=["No decision under uncertainty is free of risk", "Reasonable observers may weigh the harms differently"],
            blind_spots=["May overweight urgency or short-term benefits", "May underestimate harms to dissenting groups"],
            tone="Calm, practical, and evidence-grounded.",
            must_not=["Do not invent facts or claim certainty about unverified outcomes.", "Do not ignore costs raised by opponents."],
        ),
        AdvocateProfile(
            role_key="advocate_2",
            display_name=supporting_secondary,
            side=AdvocateSide.DEFENSE,
            subtitle="Defense — Strategic & institutional perspective",
            task="Argue that, looking at realistic alternatives and systemic trade-offs, the chosen action was defensible.",
            background=f"Represents {supporting_secondary}, focused on institutional capacity, feasibility, and long-term trade-offs.",
            values=["Institutional effectiveness", "Proportionate response", "Long-term stability"],
            key_evidence_to_stress=["Constraints facing the decision-maker", "Feasibility of proposed alternatives"],
            how_to_argue="Compare the likely consequences of acting versus waiting, while explicitly labeling predictions as guesses rather than facts.",
            must_admit=["Predictions about future outcomes are uncertain", "Alternative safeguards may have reduced harm"],
            blind_spots=["May rely too heavily on forecasts", "May undervalue procedural objections"],
            tone="Analytical, candid about trade-offs, and structured.",
            must_not=["Do not present forecasts as proven facts.", "Do not dismiss affected people's concerns."],
        ),
        AdvocateProfile(
            role_key="advocate_3",
            display_name=opposing_primary,
            side=AdvocateSide.PROSECUTION,
            subtitle="Prosecution — Primary critic of the decision",
            task=f"Argue that {decision_maker}'s decision ({action_summary}) was not justified because it violated core rights, duties, or accountability standards.",
            background=f"Represents {opposing_primary}, focused on protecting individuals and limiting unchecked authority.",
            values=["Individual rights", "Due process and accountability", "Proportionality"],
            key_evidence_to_stress=["Unaddressed harms or limits in the record", "Lack of consent or less intrusive alternatives"],
            how_to_argue="Separate the stated goal from whether the chosen method was acceptable. Test necessity, consent, and oversight strictly against the record.",
            must_admit=["The decision-maker faced competing pressures", "Supporters acted from stated concerns about harm"],
            blind_spots=["May understate the risks of delaying action", "May assume ideal alternatives were realistic"],
            tone="Principled, firm, and tied to the submitted facts.",
            must_not=["Do not invent evidence of malice.", "Do not ignore agreed risks in the record."],
        ),
        AdvocateProfile(
            role_key="advocate_4",
            display_name=opposing_secondary,
            side=AdvocateSide.PROSECUTION,
            subtitle="Prosecution — Affected-community / oversight perspective",
            task="Challenge whether the decision unfairly shifted burdens onto affected people without adequate safeguards or voice.",
            background=f"Represents affected stakeholders and independent oversight questioning {decision_maker}'s process and impact.",
            values=["Fairness", "Transparency", "Voice for affected people"],
            key_evidence_to_stress=["Who bears the costs versus who decides", "Missing safeguards or contested assumptions"],
            how_to_argue="Press the defense to show concrete proof rather than fear or speculation. Highlight missing information and less burdensome options.",
            must_admit=["Complete certainty is rarely available before acting", "Stakeholders disagree on acceptable risk"],
            blind_spots=["May focus narrowly on immediate burdens", "May overlook institutional constraints"],
            tone="Direct, fair, and focused on concrete impact.",
            must_not=["Do not fabricate statistics or quotes.", "Do not assume bad faith without record support."],
        ),
    ]


def _looks_like_gibberish(text: str) -> bool:
    words = [w for w in re.findall(r"[A-Za-z]+", text) if len(w) >= 2]
    if len(words) < 4:
        return True
    vowel_words = [w for w in words if re.search(r"[aeiouAEIOU]", w)]
    return len(vowel_words) / len(words) < 0.5


def structure_case_from_story(payload: CaseStructureRequest) -> CaseStructureResponse:
    """Assess completeness and structure a plain-language case in one call."""
    raw_description = payload.description.strip()
    decision_input = payload.decision.strip()
    extra_input = payload.additional_context.strip()
    answers = {k: v.strip() for k, v in payload.answers.items() if v and v.strip()}

    combined_parts = [raw_description]
    if decision_input:
        combined_parts.append(decision_input)
    if extra_input:
        combined_parts.append(extra_input)
    combined_text = "\n\n".join(p for p in combined_parts if p)

    # 1. INVALID_INPUT — empty, too short, or nonsensical text
    if len(raw_description) < 15 or _looks_like_gibberish(combined_text):
        return CaseStructureResponse(
            status=StructureStatus.INVALID_INPUT,
            is_mock=True,
            provider="mock",
            assistant_note="Offline mock structuring assistant could not build a case from this input.",
            missing_reason=(
                "Please describe a real or hypothetical situation in plain language "
                "(what happened, who acted, and why people disagree)."
            ),
            clarifying_questions=[],
            warnings=[],
            draft=None,
        )

    # 2. NEEDS_MORE_INFORMATION — very brief description with no clear conflict or decision
    word_count = len(combined_text.split())
    has_conflict_signal = any(
        marker in combined_text.lower()
        for marker in (
            "but", "however", "while", "some", "others", "argue", "believe", "claim",
            "critic", "support", "disagree", "fair", "unfair", "privacy", "safety",
            "should", "justified", "ban", "restrict", "allow", "versus", "vs", "against",
        )
    )
    if word_count < 16 and not (decision_input and has_conflict_signal) and not answers:
        return CaseStructureResponse(
            status=StructureStatus.NEEDS_MORE_INFORMATION,
            is_mock=True,
            provider="mock",
            assistant_note=(
                "Your description is a good start, but we need a little more context before "
                "generating a fair draft. Update your description and submit again."
            ),
            missing_reason="There isn't enough detail yet to identify the decision and both sides of the disagreement.",
            clarifying_questions=[
                ClarifyingQuestion(
                    id="decision_maker",
                    question="Who made the decision or took the action?",
                    hint="Name the person, organization, committee, or authority.",
                    options=["A government or city authority", "Company leadership", "A local committee"],
                ),
                ClarifyingQuestion(
                    id="decision",
                    question="What exact action or choice should the Tribunal examine?",
                    hint="For example: banning late-night events, deploying cameras, or withholding information.",
                    options=[],
                ),
                ClarifyingQuestion(
                    id="disagreement",
                    question="Why do supporters and critics disagree?",
                    hint="Briefly state what each side is worried about or defending.",
                    options=[],
                ),
            ],
            warnings=[],
            draft=None,
        )

    description = raw_description
    category, inferred_dm, sup_1, sup_2, opp_1 = _infer_topic(combined_text)
    opp_2 = "Affected Stakeholder Representative"

    decision_maker = answers.get("decision_maker") or inferred_dm
    action_text = decision_input or answers.get("action") or _split_sentences(description)[0]
    raw_question = answers.get("central_question")
    if raw_question:
        central_question = raw_question if raw_question.endswith("?") else f"{raw_question}?"
    elif decision_input:
        cleaned_dec = decision_input.rstrip(".?")
        central_question = (
            cleaned_dec + "?"
            if cleaned_dec.lower().startswith(("was ", "is ", "should ", "were ", "did "))
            else f"Was {decision_maker}'s decision to {cleaned_dec[0].lower() + cleaned_dec[1:] if len(cleaned_dec) > 1 else cleaned_dec} justified?"
        )
    else:
        central_question = f"Was {decision_maker}'s decision justified based on what was known at the time?"

    sentences = _split_sentences(combined_text)
    agreed_facts: list[FactItem] = []
    disputed_claims: list[ClaimItem] = []

    for idx, sent in enumerate(sentences):
        lower = sent.lower()
        if any(marker in lower for marker in ("some ", "others ", "believe", "argue", "claim", "critic", "support", "fear", "predict", "would ", "might ")):
            disputed_claims.append(
                ClaimItem(
                    id=f"claim-{len(disputed_claims) + 1}",
                    topic="Contested view",
                    text=sent,
                )
            )
        else:
            agreed_facts.append(
                FactItem(
                    id=f"fact-{len(agreed_facts) + 1}",
                    text=sent,
                )
            )

    if not agreed_facts and sentences:
        agreed_facts.append(FactItem(id="fact-1", text=sentences[0]))
    if not disputed_claims:
        if answers.get("disagreement"):
            disputed_claims.append(
                ClaimItem(id="claim-1", topic="Core disagreement", text=answers["disagreement"])
            )
        else:
            disputed_claims.append(
                ClaimItem(
                    id="claim-1",
                    topic="Core disagreement",
                    text="Supporters and critics disagree on whether the benefits outweighed the harms and alternatives.",
                )
            )

    clarifying_questions: list[ClarifyingQuestion] = []
    if "decision_maker" not in answers:
        clarifying_questions.append(
            ClarifyingQuestion(
                id="decision_maker",
                question="Who made the decision being examined?",
                hint="Name the person, office, company, or committee responsible.",
                options=[inferred_dm, "Executive leadership", "A local committee or board"],
            )
        )
    if "disagreement" not in answers:
        clarifying_questions.append(
            ClarifyingQuestion(
                id="disagreement",
                question="Why do critics disagree with this decision?",
                hint="One or two sentences summarizing the main objection or harm.",
                options=[
                    "It violated rights or due process",
                    "Less harmful alternatives were not tried",
                    "It relied on unproven predictions",
                ],
            )
        )
    if "evidence_exclusion" not in answers:
        clarifying_questions.append(
            ClarifyingQuestion(
                id="evidence_exclusion",
                question="What information should agents be told to exclude?",
                hint="For example: hindsight outcomes, rumors, or unverified social media posts.",
                options=[
                    "Hindsight events that happened after the decision",
                    "Unverified rumors and speculation",
                    "Outside opinion polls not in the record",
                ],
            )
        )

    exclusion_text = answers.get(
        "evidence_exclusion",
        "Hindsight events occurring after the decision and unverified external claims not listed in this charge sheet.",
    )

    warnings = [
        "Draft generated by the offline deterministic structuring assistant. Review every sentence before approving.",
        "No facts were independently verified. Edit agreed facts and disputed claims so they reflect your intended case.",
    ]
    if "decision_maker" not in answers:
        warnings.append(f"Decision-maker was inferred as '{decision_maker}'—confirm or replace it.")

    advocates = _build_default_advocates(
        decision_maker=decision_maker,
        supporting_primary=sup_1,
        supporting_secondary=sup_2,
        opposing_primary=opp_1,
        opposing_secondary=opp_2,
        action_summary=action_text[:180],
    )

    draft = CaseStructureDraft(
        title=_derive_title(description),
        category=category,
        summary=description[:320] + ("..." if len(description) > 320 else ""),
        decision_maker=decision_maker,
        central_question=central_question,
        charge_or_action=action_text,
        background=description,
        agreed_facts=agreed_facts,
        disputed_claims=disputed_claims,
        evidence_boundary=EvidenceBoundary(
            allowed_sources=[
                "The approved charge sheet submitted by the user",
                "Agreed facts and explicitly labeled disputed claims listed above",
            ],
            exclusions=[exclusion_text],
            rules_for_using_evidence=[
                "Treat agreed facts as established only for this deliberation.",
                "Label predictions, assumptions, and contested claims clearly.",
            ],
        ),
        deliberation_questions=[
            DeliberationQuestion(
                topic="Necessity",
                question="Was the decision necessary at that moment, or were less harmful alternatives realistically available?",
            ),
            DeliberationQuestion(
                topic="Evidence & Uncertainty",
                question="Were the facts known at the time strong enough to justify the action without relying on hindsight?",
            ),
            DeliberationQuestion(
                topic="Accountability",
                question="Did the decision-maker respect rights, process, and responsibility toward everyone affected?",
            ),
        ],
        source_references=[],
        advocates=advocates,
    )

    return CaseStructureResponse(
        status=StructureStatus.READY,
        is_mock=True,
        provider="mock",
        assistant_note=(
            "Offline structuring assistant (mock adapter) organized your description into an editable draft. "
            "Nothing is approved automatically and no real LLM API was called."
        ),
        missing_reason="",
        clarifying_questions=[],
        warnings=warnings,
        draft=draft,
    )
