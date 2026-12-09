"""OpenRouter client for Jev typed decisions."""

from __future__ import annotations

import json
import os
import time
from collections.abc import Callable
from typing import Any

import httpx

from jev_lab.redact import contains_secret, redact_secrets, redact_string

OPENROUTER_ENDPOINT = "https://openrouter.ai/api/alpha/decisions"
DEFAULT_MODEL = "typesafe/jev-1.14"


class OpenRouterError(RuntimeError):
    def __init__(self, status_code: int, body: str) -> None:
        self.status_code = status_code
        self.body = body
        super().__init__(f"OpenRouter API {status_code}: {body}")


def load_api_key() -> str:
    if os.getenv("JEV_OFFLINE", "").strip().lower() in {"1", "true", "yes"}:
        return ""
    return os.getenv("OPENROUTER_API_KEY", "").strip()


def _unit_number(value: Any) -> bool:
    return type(value) in (int, float) and 0 <= value <= 1


def _decision_text(value: Any) -> str:
    return value if isinstance(value, str) else json.dumps(value, ensure_ascii=False)


def _decision_question(question: dict[str, Any]) -> dict[str, Any]:
    data = {**question, "instructions": _decision_text(question["instructions"])}
    criteria = data.get("criteria")
    if isinstance(criteria, dict):
        data["criteria"] = {key: _decision_text(value) for key, value in criteria.items()}
    elif isinstance(criteria, list):
        data["criteria"] = [_decision_text(value) for value in criteria]
    return data


def _decision_response(data: dict[str, Any], questions: dict[str, Any]) -> dict[str, Any]:
    try:
        answers = data["answers"]
        if not isinstance(data["model"], str) or not isinstance(answers, dict) or answers.keys() != questions.keys():
            raise ValueError
        for question_id, question in questions.items():
            answer = answers[question_id]
            kind = question["type"]
            if answer["type"] != kind:
                raise ValueError
            if kind == "noul" and not _unit_number(answer["noul"]):
                raise ValueError
            if kind == "score":
                score = answer["score"]
                if type(score) not in (int, float) or not 0 <= score <= len(question["criteria"]) - 1:
                    raise ValueError
                if "confidence" in answer and not _unit_number(answer["confidence"]):
                    raise ValueError
            if kind == "choice":
                criteria = question["criteria"]
                probabilities = answer["probabilities"]
                if (
                    answer["choice"] not in criteria
                    or not _unit_number(answer["confidence"])
                    or probabilities.keys() != criteria.keys()
                    or not all(_unit_number(value) for value in probabilities.values())
                ):
                    raise ValueError
    except (AttributeError, IndexError, KeyError, TypeError, ValueError) as exc:
        raise OpenRouterError(502, "OpenRouter returned invalid typed answers.") from exc
    return data


def system_one(
    state: Any,
    questions: dict[str, Any],
    *,
    model: str | None = None,
    api_key: str | None = None,
    timeout: float = 30.0,
    retries: int = 3,
    transport: httpx.BaseTransport | None = None,
    sleep: Callable[[float], None] = time.sleep,
) -> dict[str, Any]:
    key = (api_key if api_key is not None else load_api_key()).strip()
    if not key:
        raise OpenRouterError(
            401,
            "Set OPENROUTER_API_KEY to enable live decisions.",
        )

    try:
        payload = {
            "model": model or DEFAULT_MODEL,
            "state": _decision_text(redact_secrets(state)),
            "questions": {key: _decision_question(question) for key, question in questions.items()},
        }
        encoded = json.dumps(payload)
    except (AttributeError, KeyError, TypeError, ValueError) as exc:
        raise OpenRouterError(400, "Invalid state or question definition.") from exc
    if key in encoded or contains_secret(encoded):
        raise OpenRouterError(400, "Refusing to send data that still looks like it contains a secret.")

    def safe_detail(value: str, limit: int) -> str:
        return redact_string(value.replace(key, "[REDACTED]"))[:limit]

    last_error: OpenRouterError | None = None
    with httpx.Client(timeout=timeout, transport=transport) as client:
        for attempt in range(retries + 1):
            try:
                response = client.post(
                    OPENROUTER_ENDPOINT,
                    headers={
                        "Authorization": f"Bearer {key}",
                        "Content-Type": "application/json",
                    },
                    json=payload,
                )
            except httpx.RequestError as exc:
                raise OpenRouterError(502, f"OpenRouter request failed: {safe_detail(str(exc), 200)}") from exc

            if response.status_code in {429, 529}:
                retry_after = response.headers.get("retry-after", "")
                try:
                    parsed = float(retry_after) if retry_after else 0.0
                except ValueError:
                    parsed = 0.0
                wait = parsed if parsed > 0 else 0.25 * 2**attempt
                detail = safe_detail(response.text, 400) or "rate limited"
                last_error = OpenRouterError(response.status_code, detail)
                if attempt < retries:
                    sleep(wait)
                    continue
                break

            if response.status_code >= 400:
                last_error = OpenRouterError(response.status_code, safe_detail(response.text, 400))
                if response.status_code >= 500 and attempt < retries:
                    sleep(0.25 * 2**attempt)
                    continue
                raise last_error

            if len(key) >= 8 and key in response.text:
                raise OpenRouterError(502, "OpenRouter returned the API key in its response.")
            try:
                data = response.json()
            except ValueError as exc:
                snippet = safe_detail(response.text, 200)
                raise OpenRouterError(
                    502,
                    f"OpenRouter API returned non-JSON: {snippet}",
                ) from exc
            return _decision_response(data, questions)

    raise last_error or OpenRouterError(429, "Rate limited after retries.")
