"""Code owns the workflow. Jev returns typed probabilities; this module acts."""

from __future__ import annotations

from typing import Any, Literal

NoulLane = Literal["yes", "no", "review"]
RouteLane = Literal["act", "confirm", "human"]


def noul_decision(
    noul: float,
    *,
    yes_at: float = 0.7,
    no_at: float = 0.3,
) -> NoulLane:
    if noul >= yes_at:
        return "yes"
    if noul <= no_at:
        return "no"
    return "review"


def noul_certainty(noul: float) -> float:
    """Distance from 0.5 uncertainty, scaled 0-1 (matches 2-option Choice confidence)."""
    p = max(0.0, min(1.0, float(noul)))
    return round(abs(2.0 * p - 1.0), 4)


def choice_confidence(probabilities: list[float]) -> float:
    """Exact TypeSafe Choice confidence: (p_max - 1/n) / (1 - 1/n)."""
    n = len(probabilities)
    if n <= 1:
        return 1.0 if n == 1 else 0.0
    p_max = max(float(p) for p in probabilities)
    uniform = 1.0 / n
    raw = (p_max - uniform) / (1.0 - uniform)
    return round(max(0.0, min(1.0, raw)), 4)


def score_confidence(probabilities: list[float]) -> float:
    """Exact TypeSafe Score confidence: distance-aware spread relative to uniform MAD."""
    n = len(probabilities)
    if n <= 1:
        return 1.0 if n == 1 else 0.0
    probs = [max(0.0, float(p)) for p in probabilities]
    total = sum(probs)
    if total <= 0:
        return 0.0
    probs = [p / total for p in probs]
    peak = max(range(n), key=lambda idx: probs[idx])
    spread = sum(p * abs(i - peak) for i, p in enumerate(probs))
    even_spread = sum(abs(i - (n - 1) / 2.0) for i in range(n)) / n
    if even_spread <= 0:
        return 1.0
    return round(max(0.0, min(1.0, 1.0 - spread / even_spread)), 4)


def pad_box_edges(
    box: dict[str, float],
    confidence: float,
    *,
    min_confidence: float = 0.6,
    pad: float = 0.05,
) -> dict[str, float]:
    """Pad normalized Jev 1.14 Box coordinates when confidence is below threshold."""
    left = max(0.0, min(1.0, float(box.get("left", 0.0))))
    top = max(0.0, min(1.0, float(box.get("top", 0.0))))
    right = max(left, min(1.0, float(box.get("right", 1.0))))
    bottom = max(top, min(1.0, float(box.get("bottom", 1.0))))
    if confidence < min_confidence:
        left = max(0.0, left - pad)
        top = max(0.0, top - pad)
        right = min(1.0, right + pad)
        bottom = min(1.0, bottom + pad)
    return {
        "left": round(left, 4),
        "top": round(top, 4),
        "right": round(right, 4),
        "bottom": round(bottom, 4),
    }


def confidence_route(
    confidence: float,
    *,
    act_at: float = 0.8,
    confirm_at: float = 0.5,
) -> RouteLane:
    if confidence >= act_at:
        return "act"
    if confidence >= confirm_at:
        return "confirm"
    return "human"


def composite_score(parts: list[tuple[float, float]]) -> float:
    """Weighted mean of (value, weight) pairs. Values should be 0–1."""
    total_w = sum(weight for _, weight in parts)
    if total_w <= 0:
        return 0.0
    return sum(value * weight for value, weight in parts) / total_w


def ticket_policy(
    answers: dict[str, Any],
    *,
    act_at: float = 0.8,
    confirm_at: float = 0.5,
    urgent_at: float = 0.7,
    angry_at: float = 1.5,
) -> dict[str, Any]:
    """Compose Choice + Score + Noul into one support-ticket action.

    Stakes live here, not in the model:
    - low confidence → human
    - high urgency or high frustration → priority
    - otherwise route to the chosen department
    """
    department = answers.get("department") or {}
    frustration = answers.get("frustration") or {}
    urgent = answers.get("is_urgent") or {}

    choice = department.get("choice")
    confidence = float(department.get("confidence") or 0.0)
    noul = float(urgent.get("noul") or 0.0)
    score = float(frustration.get("score") or 0.0)

    lane = confidence_route(confidence, act_at=act_at, confirm_at=confirm_at)
    priority = "high" if noul >= urgent_at or score >= angry_at else "normal"

    if lane == "human":
        action = "escalate_to_human"
    elif lane == "confirm":
        action = f"confirm_then_route_{choice or 'unknown'}"
    else:
        action = f"route_{choice or 'unknown'}"

    return {
        "action": action,
        "lane": lane,
        "department": choice,
        "priority": priority,
        "confidence": round(confidence, 4),
        "urgency_noul": round(noul, 4),
        "frustration_score": round(score, 4),
        "thresholds": {
            "act_at": act_at,
            "confirm_at": confirm_at,
            "urgent_at": urgent_at,
            "angry_at": angry_at,
        },
    }
