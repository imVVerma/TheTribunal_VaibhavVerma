"""Provider adapter interface and deterministic mocked provider implementation."""

from dataclasses import dataclass
import json
import time
from typing import Any, Protocol

import httpx

from app.config import settings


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


class AICreditsProviderAdapter:
    """OpenAI-compatible HTTP adapter for https://api.aicredits.in/v1."""

    _TRANSIENT_STATUSES = {502, 503, 504}
    _PRICING_TTL_SECONDS = 6 * 3600
    _pricing_cache: dict[str, tuple[float, float]] = {}
    _pricing_loaded_at: float = 0.0

    def __init__(
        self,
        api_key: str,
        base_url: str,
        timeout_seconds: float = 60.0,
        max_transient_retries: int = 2,
        base_backoff_seconds: float = 0.75,
    ) -> None:
        self._api_key = api_key.strip()
        self._base_url = base_url.rstrip("/")
        self._timeout = timeout_seconds
        self._max_transient_retries = max_transient_retries
        self._base_backoff_seconds = base_backoff_seconds

    def _get_token_rates_usd(self, model_id: str) -> tuple[float, float] | None:
        """Fetch and cache (input_cost_per_token, output_cost_per_token) from GET /v1/models."""
        now = time.time()
        if not self._pricing_cache or (now - self._pricing_loaded_at) > self._PRICING_TTL_SECONDS:
            try:
                with httpx.Client(timeout=10.0) as client:
                    resp = client.get(
                        f"{self._base_url}/models",
                        headers={"Authorization": f"Bearer {self._api_key}"},
                    )
                if resp.status_code == 200:
                    models = resp.json().get("data", [])
                    fresh: dict[str, tuple[float, float]] = {}
                    for m in models:
                        mid = m.get("id")
                        cin = m.get("input_cost_per_token")
                        cout = m.get("output_cost_per_token")
                        if (
                            isinstance(mid, str)
                            and isinstance(cin, (int, float))
                            and isinstance(cout, (int, float))
                        ):
                            fresh[mid] = (float(cin), float(cout))
                    if fresh:
                        type(self)._pricing_cache = fresh
                        type(self)._pricing_loaded_at = now
            except Exception:
                # Never fail a deliberation call just because pricing metadata couldn't refresh.
                pass

        slug = model_id.split("/", 1)[1] if model_id.startswith("aicredits/") else model_id
        return self._pricing_cache.get(slug)

    def call_role(self, request: ProviderCallRequest) -> ProviderCallResult:
        if not self._api_key:
            raise ProviderExecutionError(
                category="PROVIDER_UNCONFIGURED",
                message="AICREDITS_API_KEY is not configured on the server.",
            )

        upstream_model = request.model_id
        if upstream_model.startswith("aicredits/"):
            upstream_model = upstream_model.split("/", 1)[1]

        payload: dict[str, Any] = {
            "model": upstream_model,
            "messages": [
                {"role": "system", "content": request.system_prompt},
                {"role": "user", "content": request.user_prompt},
            ],
            "temperature": 0.3,
        }
        headers = {
            "Authorization": f"Bearer {self._api_key}",
            "Content-Type": "application/json",
        }

        response: httpx.Response | None = None
        start = time.perf_counter()
        for attempt in range(self._max_transient_retries + 1):
            try:
                with httpx.Client(timeout=self._timeout) as client:
                    response = client.post(
                        f"{self._base_url}/chat/completions",
                        headers=headers,
                        json=payload,
                    )
            except httpx.TimeoutException as exc:
                if attempt < self._max_transient_retries:
                    time.sleep(self._base_backoff_seconds * (2 ** attempt))
                    continue
                raise ProviderExecutionError(
                    category="TIMEOUT",
                    message=f"AICredits request timed out for model '{upstream_model}'.",
                ) from exc
            except httpx.HTTPError as exc:
                raise ProviderExecutionError(
                    category="NETWORK_ERROR",
                    message=f"Network error calling AICredits for '{upstream_model}': {exc}",
                ) from exc

            if response.status_code in self._TRANSIENT_STATUSES and attempt < self._max_transient_retries:
                time.sleep(self._base_backoff_seconds * (2 ** attempt))
                continue
            break

        assert response is not None
        latency_ms = int((time.perf_counter() - start) * 1000)

        if response.status_code >= 400:
            detail = response.text[:300]
            try:
                err_json = response.json()
                if isinstance(err_json, dict):
                    err_obj = err_json.get("error")
                    if isinstance(err_obj, dict) and err_obj.get("message"):
                        detail = str(err_obj["message"])[:300]
                    elif err_json.get("detail"):
                        detail = str(err_json["detail"])[:300]
            except ValueError:
                pass
            category = "INSUFFICIENT_BALANCE" if response.status_code == 402 else f"HTTP_{response.status_code}"
            raise ProviderExecutionError(
                category=category,
                message=f"AICredits returned {response.status_code} for '{upstream_model}': {detail}",
            )

        try:
            data = response.json()
            raw_content = data["choices"][0]["message"]["content"]
        except (ValueError, KeyError, IndexError, TypeError) as exc:
            raise ProviderExecutionError(
                category="MALFORMED_PROVIDER_RESPONSE",
                message=f"AICredits returned an unexpected payload structure for '{upstream_model}'.",
            ) from exc

        if not isinstance(raw_content, str) or not raw_content.strip():
            raise ProviderExecutionError(
                category="EMPTY_RESPONSE",
                message=f"AICredits returned an empty response for '{upstream_model}'.",
            )

        # Preserve the actual model identity reported upstream (never silently misattribute)
        reported_model = data.get("model") if isinstance(data, dict) else None
        actual_model_id = (
            f"aicredits/{reported_model}"
            if isinstance(reported_model, str) and reported_model.strip() and not reported_model.startswith("aicredits/")
            else (reported_model.strip() if isinstance(reported_model, str) and reported_model.strip() else request.model_id)
        )

        usage = data.get("usage") if isinstance(data, dict) else None
        in_tokens = usage.get("prompt_tokens") if isinstance(usage, dict) else None
        out_tokens = usage.get("completion_tokens") if isinstance(usage, dict) else None
        prompt_tok = in_tokens if isinstance(in_tokens, int) else None
        completion_tok = out_tokens if isinstance(out_tokens, int) else None

        cost_usd: float | None = None
        if prompt_tok is not None and completion_tok is not None:
            rates = self._get_token_rates_usd(actual_model_id) or self._get_token_rates_usd(request.model_id)
            if rates is not None:
                cost_usd = round(prompt_tok * rates[0] + completion_tok * rates[1], 8)

        return ProviderCallResult(
            raw_output=raw_content,
            provider="aicredits",
            model_id=actual_model_id,
            input_tokens=prompt_tok,
            output_tokens=completion_tok,
            cost_usd=cost_usd,
            latency_ms=latency_ms,
        )


def resolve_provider_adapter(provider_name: str) -> ProviderAdapter:
    """Resolve provider adapter by name; rejects unconfigured live providers cleanly."""
    if provider_name == "mock":
        return DeterministicMockProviderAdapter()
    if provider_name == "aicredits":
        if not settings.aicredits_api_key.strip():
            raise ProviderExecutionError(
                category="PROVIDER_UNCONFIGURED",
                message="AICREDITS_API_KEY is not set. Add it to .env and restart the backend.",
            )
        return AICreditsProviderAdapter(
            api_key=settings.aicredits_api_key,
            base_url=settings.aicredits_base_url,
        )
    raise ProviderExecutionError(
        category="PROVIDER_UNCONFIGURED",
        message=f"Provider '{provider_name}' is not configured in this environment.",
    )
