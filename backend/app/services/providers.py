"""Provider adapter interface and deterministic mocked provider implementation."""

from dataclasses import dataclass
import json
from typing import Any, Protocol


@dataclass(frozen=True)
class ProviderCallRequest:
    """Normalized request passed to any LLM provider adapter."""

    provider: str
    model_id: str
    role_key: str
    role_type: str
    system_prompt: str
    user_prompt: str
    case_snapshot: dict[str, Any]
    role_profile_summary: dict[str, Any]


@dataclass(frozen=True)
class ProviderCallResult:
    """Normalized response + usage metadata returned by a provider adapter."""

    raw_output: str
    provider: str
    model_id: str
    input_tokens: int | None
    output_tokens: int | None
    cost_usd: float | None
    latency_ms: int


class ProviderExecutionError(Exception):
    """Typed provider failure (timeout, HTTP error, configuration missing)."""

    def __init__(self, category: str, message: str) -> None:
        super().__init__(message)
        self.category = category
        self.message = message


class ProviderAdapter(Protocol):
    """Protocol implemented by mock and live model provider adapters."""

    def call_role(self, request: ProviderCallRequest) -> ProviderCallResult:
        """Execute a single isolated role call and return raw text + metadata."""


class DeterministicMockProviderAdapter:
    """Offline deterministic provider adapter for development and testing.

    Generates schema-valid JSON grounded in the supplied case snapshot and role
    profile without making external network calls.
    """

    def call_role(self, request: ProviderCallRequest) -> ProviderCallResult:
        facts = request.case_snapshot.get("agreed_facts", [])
        fact_1 = facts[0]["text"] if len(facts) > 0 else "Primary agreed fact in record."
        fact_2 = facts[1]["text"] if len(facts) > 1 else fact_1
        title = request.case_snapshot.get("title", "the case under review")

        if request.role_type == "ADVOCATE":
            side = str(request.role_profile_summary.get("side", "DEFENSE"))
            name = str(request.role_profile_summary.get("display_name", request.role_key))
            justified_phrase = (
                "was justified as a last-resort protective choice"
                if side == "DEFENSE"
                else "was not justified because unilateral force bypassed lawful process"
            )
            payload = {
                "position": f"From {name}'s perspective ({request.model_id}), the action in {title} {justified_phrase}.",
                "argument": [
                    f"Record baseline: {fact_1}",
                    f"Contextual pressure: {fact_2}",
                    f"Role lens ({side}): evaluates urgency, alternatives, and responsibility under the evidence boundary.",
                ],
                "strongest_point_against": (
                    "There was no public trial and the subject was not physically attacking at that instant."
                    if side == "DEFENSE"
                    else "Existing public institutions had weakened and severe future harm was feared."
                ),
                "strongest_point_answer": (
                    "Wait-and-see carried severe foreseeable risk given the forces already demonstrated."
                    if side == "DEFENSE"
                    else "Fear and speculative forecasts cannot substitute for public accountability and restraint."
                ),
                "doubt": "What if a non-lethal public confrontation or restraint could have prevented escalation?",
                "closing": (
                    f"Submitted by {name} ({side}). Weigh only the agreed facts and clearly labeled guesses, "
                    "and leave the final ruling to the independent judges."
                ),
            }
        else:
            thinker = str(request.role_profile_summary.get("thinker_basis", "Ethical Framework"))
            # Kant/Arendt lenses lean NOT JUSTIFIED; Mill lens leans JUSTIFIED in mock fixture
            # so Multi-Model and Single-Model showcase distinct philosophical lenses cleanly.
            if request.role_key == "judge_2":
                verdict = "JUSTIFIED"
                principle = "Harm prevention and protection of long-term human liberty."
                objection = "Unilateral killing sets a dangerous precedent that weakens institutional norms."
                answer = "When institutions have collapsed and mass harm is foreseeable, lesser-evil harm prevention governs."
            elif request.role_key == "judge_3":
                verdict = "NOT JUSTIFIED"
                principle = "Preserving shared political space and personal responsibility without substituting terror for politics."
                objection = "Acting alone halted an immediate threat from overwhelming military power."
                answer = "Replacing one unilateral act of violence with private execution forecloses collective political judgment."
            else:
                verdict = "NOT JUSTIFIED"
                principle = "Universalizable moral duty and lawful public authority over private execution."
                objection = "Lawful courts had effectively collapsed in the aftermath of the battle."
                answer = "Institutional collapse does not authorize an individual to act as private judge and executioner."

            payload = {
                "verdict": verdict,
                "main_principle": f"{principle} (Working interpretation via {thinker}; {request.model_id})",
                "reasons": [
                    f"Fact grounding 1: {fact_1}",
                    f"Fact grounding 2: {fact_2}",
                ],
                "strongest_objection": objection,
                "strongest_objection_answer": answer,
                "doubt": "Whether immediate non-lethal restraint had a realistic chance of succeeding at that moment.",
            }

        raw = json.dumps(payload)
        approx_in = max(120, len(request.user_prompt) // 4)
        approx_out = max(80, len(raw) // 4)
        return ProviderCallResult(
            raw_output=raw,
            provider=request.provider,
            model_id=request.model_id,
            input_tokens=approx_in,
            output_tokens=approx_out,
            cost_usd=0.0,
            latency_ms=15,
        )


def resolve_provider_adapter(provider_name: str) -> ProviderAdapter:
    """Resolve provider adapter by name; rejects unconfigured live providers cleanly."""
    if provider_name == "mock":
        return DeterministicMockProviderAdapter()
    raise ProviderExecutionError(
        category="PROVIDER_UNCONFIGURED",
        message=f"Provider '{provider_name}' is not configured in this environment.",
    )
