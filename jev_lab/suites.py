"""Canned domain suites and opt-in OpenRouter LLM use-case suite synthesizer.

Keeps API keys strictly server-side, estimates inference cost up front, never
substitutes mock data for a live failure, and validates/normalizes every field
against TypeSafe's exact mathematical formulas.
"""

from __future__ import annotations

import json
import os
import re
import time
from pathlib import Path
from typing import Any

import httpx

from jev_lab.client import DEFAULT_MODEL, OpenRouterError, load_api_key, system_one
from jev_lab.cost import JEV_INPUT_PER_MTOK
from jev_lab.policy import choice_confidence, score_confidence
from jev_lab.redact import contains_secret, redact_secrets, redact_string

ROOT = Path(__file__).resolve().parents[1]
SUITES_PATH = ROOT / "data" / "suites.json"
OPENROUTER_CHAT_ENDPOINT = "https://openrouter.ai/api/v1/chat/completions"
DEFAULT_GENERATOR_MODEL = os.getenv("OPENROUTER_GENERATOR_MODEL", "google/gemini-2.5-flash")

# Representative OpenRouter rates (USD per 1M tokens) for transparent pre-flight bill preview.
GENERATOR_MODELS: list[dict[str, Any]] = [
    {
        "id": "google/gemini-2.5-flash",
        "label": "Gemini 2.5 Flash",
        "tier": "Fast & economical",
        "input_per_mtok": 0.30,
        "output_per_mtok": 2.50,
    },
    {
        "id": "openai/gpt-4.1-mini",
        "label": "GPT-4.1 Mini",
        "tier": "Balanced JSON reliability",
        "input_per_mtok": 0.40,
        "output_per_mtok": 1.60,
    },
    {
        "id": "anthropic/claude-3.5-haiku",
        "label": "Claude 3.5 Haiku",
        "tier": "Crisp domain writing",
        "input_per_mtok": 0.80,
        "output_per_mtok": 4.00,
    },
    {
        "id": "google/gemini-2.5-pro",
        "label": "Gemini 2.5 Pro",
        "tier": "Deepest nuance",
        "input_per_mtok": 1.25,
        "output_per_mtok": 10.00,
    },
]

_MODEL_PRICE_MAP = {m["id"]: m for m in GENERATOR_MODELS}


def load_canned_suites() -> list[dict[str, Any]]:
    raw = json.loads(SUITES_PATH.read_text(encoding="utf-8"))
    return list(raw.get("suites") or [])


def _rates_for_model(model_id: str) -> tuple[float, float, bool]:
    info = _MODEL_PRICE_MAP.get(model_id)
    if info:
        return float(info["input_per_mtok"]), float(info["output_per_mtok"]), True
    return 0.60, 2.50, False


def estimate_suite_bill(
    *,
    use_case: str = "",
    model_id: str | None = None,
    verify_with_jev: bool = True,
) -> dict[str, Any]:
    """Return a transparent pre-flight token & USD estimate before calling OpenRouter."""
    chosen = (model_id or DEFAULT_GENERATOR_MODEL).strip() or DEFAULT_GENERATOR_MODEL
    in_rate, out_rate, known_rate = _rates_for_model(chosen)

    prompt_tokens = 1550 + max(20, len(use_case) // 4)
    output_tokens = 3200  # Full structured JSON suite across all 6 lessons
    llm_in_usd = (prompt_tokens / 1_000_000) * in_rate
    llm_out_usd = (output_tokens / 1_000_000) * out_rate
    llm_total = llm_in_usd + llm_out_usd

    jev_calls = 3 if verify_with_jev else 0
    jev_in_tokens = jev_calls * 560
    jev_total = (jev_in_tokens / 1_000_000) * JEV_INPUT_PER_MTOK

    return {
        "model": chosen,
        "known_pricing": known_rate,
        "llm": {
            "est_input_tokens": prompt_tokens,
            "est_output_tokens": output_tokens,
            "input_per_mtok_usd": in_rate,
            "output_per_mtok_usd": out_rate,
            "est_usd": round(llm_total, 6),
        },
        "jev": {
            "enabled": verify_with_jev,
            "model": DEFAULT_MODEL,
            "calls": jev_calls,
            "est_input_tokens": jev_in_tokens,
            "output_tokens_billed": 0,
            "est_usd": round(jev_total, 6),
        },
        "est_total_usd": round(llm_total + jev_total, 6),
        "ratio_llm_to_jev": round(llm_total / jev_total, 1) if jev_total > 0 else None,
        "note": (
            "Generative LLM writes the custom curriculum once; Jev runs the live decisions for "
            "fractions of a cent (output free). Actual OpenRouter charges depend on exact tokens."
        ),
    }


def _slugify(text: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return (slug[:36] or "custom-suite").strip("-")


def _normalize_probs_list(values: list[Any], target_len: int) -> list[float]:
    clean = [max(0.0, float(v)) if isinstance(v, (int, float)) else 0.0 for v in values[:target_len]]
    while len(clean) < target_len:
        clean.append(0.0)
    total = sum(clean)
    if total <= 0:
        return [round(1.0 / target_len, 4) for _ in range(target_len)]
    norm = [round(v / total, 4) for v in clean]
    diff = round(1.0 - sum(norm), 4)
    if norm:
        idx = max(range(len(norm)), key=lambda i: norm[i])
        norm[idx] = round(max(0.0, norm[idx] + diff), 4)
    return norm


def _normalize_probs_dict(probs: dict[str, Any], keys: list[str]) -> dict[str, float]:
    vals = _normalize_probs_list([probs.get(k, 0.0) for k in keys], len(keys))
    return {k: vals[i] for i, k in enumerate(keys)}


def _clamp01(value: Any, default: float = 0.5) -> float:
    try:
        return round(max(0.0, min(1.0, float(value))), 4)
    except (TypeError, ValueError):
        return default


def _normalize_box(box: dict[str, Any] | None) -> dict[str, float]:
    src = box or {}
    left = _clamp01(src.get("left"), 0.45)
    top = _clamp01(src.get("top"), 0.20)
    right = _clamp01(src.get("right"), 0.85)
    bottom = _clamp01(src.get("bottom"), 0.50)
    if right <= left + 0.06:
        left = min(left, 0.70)
        right = min(0.95, left + 0.25)
    if bottom <= top + 0.06:
        top = min(top, 0.70)
        bottom = min(0.95, top + 0.22)
    return {"left": left, "top": top, "right": right, "bottom": bottom}


def _strip_json_fences(raw: str) -> str:
    text = raw.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text, flags=re.I)
        text = re.sub(r"\s*```$", "", text)
    return text.strip()


def normalize_suite(raw: dict[str, Any], *, use_case: str) -> dict[str, Any]:
    """Validate and fill any minor omissions so every UI visualization renders cleanly."""
    name = str(raw.get("name") or use_case[:48]).strip()
    suite_id = f"custom-{_slugify(name)}-{int(time.time()) % 10000}"

    # --- Primitives ---
    prim = raw.get("primitives") or {}
    noul = prim.get("noul") or {}
    choice = prim.get("choice") or {}
    score = prim.get("score") or {}
    box = prim.get("box") or {}

    raw_opts = list(choice.get("options") or [])
    if len(raw_opts) < 3:
        raw_opts = [
            {"key": "primary", "label": "Primary Lane", "criteria": "Main workflow path", "in_scope_p": 0.88, "out_of_scope_p": 0.20},
            {"key": "secondary", "label": "Secondary Lane", "criteria": "Alternative valid path", "in_scope_p": 0.08, "out_of_scope_p": 0.55},
            {"key": "escalate", "label": "Specialist Review", "criteria": "Complex or sensitive case", "in_scope_p": 0.04, "out_of_scope_p": 0.25},
        ]
    in_ps = _normalize_probs_list([o.get("in_scope_p", 0.25) for o in raw_opts], len(raw_opts))
    out_ps = _normalize_probs_list([o.get("out_of_scope_p", 0.25) for o in raw_opts], len(raw_opts))
    norm_opts = []
    for i, opt in enumerate(raw_opts[:6]):
        key = _slugify(str(opt.get("key") or opt.get("label") or f"opt_{i}")).replace("-", "_")
        norm_opts.append(
            {
                "key": key,
                "label": str(opt.get("label") or key.replace("_", " ").title()),
                "criteria": str(opt.get("criteria") or "Domain option criteria"),
                "in_scope_p": in_ps[i],
                "out_of_scope_p": out_ps[i],
            }
        )

    raw_levels = list(score.get("levels") or [])
    if len(raw_levels) < 3:
        raw_levels = [
            {"level": 0, "short": "Low", "desc": "Minimal risk or severity"},
            {"level": 1, "short": "Mild", "desc": "Minor signal, monitor"},
            {"level": 2, "short": "Moderate", "desc": "Actionable issue"},
            {"level": 3, "short": "High", "desc": "Urgent operational impact"},
            {"level": 4, "short": "Critical", "desc": "Severe / immediate escalation"},
        ]
    norm_levels = [
        {
            "level": idx,
            "short": str(lv.get("short") or f"Level {idx}"),
            "desc": str(lv.get("desc") or f"Rubric level {idx}"),
        }
        for idx, lv in enumerate(raw_levels[:5])
    ]
    n_lv = len(norm_levels)
    raw_score_presets = list(score.get("presets") or [])
    if len(raw_score_presets) < 3:
        peak = [0.02] * n_lv
        peak[min(2, n_lv - 1)] = 0.88
        adj = [0.0] * n_lv
        adj[min(1, n_lv - 1)] = 0.52
        adj[min(2, n_lv - 1)] = 0.48
        bimodal = [0.0] * n_lv
        bimodal[0] = 0.5
        bimodal[-1] = 0.5
        raw_score_presets = [
            {"id": "clear", "label": "Clear peak", "probs": peak, "note": "Concentrated distribution -> high Score confidence."},
            {"id": "adjacent", "label": "Adjacent split", "probs": adj, "note": "Neighboring levels split -> moderate confidence."},
            {"id": "bimodal", "label": "Opposite-ends trap", "probs": bimodal, "note": "Bimodal split at opposite ends -> confidence = 0.00 exposes hidden risk!"},
        ]
    norm_score_presets = [
        {
            "id": str(sp.get("id") or f"sp-{idx}"),
            "label": str(sp.get("label") or f"Preset {idx + 1}"),
            "probs": _normalize_probs_list(list(sp.get("probs") or []), n_lv),
            "note": str(sp.get("note") or ""),
        }
        for idx, sp in enumerate(raw_score_presets[:4])
    ]

    norm_box_edges = _normalize_box(box.get("box"))
    raw_elements = list(box.get("elements") or [])
    norm_elements = []
    for elem in raw_elements[:6]:
        eb = _normalize_box(elem)
        norm_elements.append(
            {
                "label": str(elem.get("label") or "Region"),
                **eb,
                "tone": elem.get("tone") if elem.get("tone") in {"neutral", "card", "target"} else "card",
            }
        )
    if not any(e["tone"] == "target" for e in norm_elements):
        norm_elements.append(
            {
                "label": str(box.get("target_label") or "Target Region"),
                **norm_box_edges,
                "tone": "target",
            }
        )

    # --- Playground ---
    pg = raw.get("playground") or {}
    pg_questions = pg.get("questions") or {}
    dept_q = pg_questions.get("department") or {
        "type": "choice",
        "instructions": str(choice.get("instructions") or f"Which route handles this {name} item?"),
        "criteria": {o["key"]: o["criteria"] for o in norm_opts},
    }
    if not isinstance(dept_q.get("criteria"), dict) or len(dept_q["criteria"]) < 2:
        dept_q["criteria"] = {o["key"]: o["criteria"] for o in norm_opts}
    dept_keys = list(dept_q["criteria"].keys())

    frust_q = pg_questions.get("frustration") or {
        "type": "score",
        "instructions": str(score.get("instructions") or "How severe or high-risk is this case?"),
        "criteria": [lv["desc"] for lv in norm_levels[:3]],
    }
    if not isinstance(frust_q.get("criteria"), list) or len(frust_q["criteria"]) < 2:
        frust_q["criteria"] = ["Low severity", "Moderate — needs verification", "High severity / urgent"]
    n_pg_levels = len(frust_q["criteria"])

    urgent_q = pg_questions.get("is_urgent") or {
        "type": "noul",
        "instructions": str(noul.get("instructions") or "Does this case require immediate priority intervention?"),
        "criteria": {
            "true": str((noul.get("criteria") or {}).get("true") or "Time-critical or high immediate impact"),
            "false": str((noul.get("criteria") or {}).get("false") or "Can follow standard SLA"),
        },
    }

    norm_presets = []
    for idx, p in enumerate(list(pg.get("presets") or [])[:4]):
        ans = p.get("answers") or {}
        d_ans = ans.get("department") or {}
        d_probs = _normalize_probs_dict(d_ans.get("probabilities") or {}, dept_keys)
        winner = max(dept_keys, key=lambda k: d_probs[k])
        d_conf = choice_confidence(list(d_probs.values()))

        f_ans = ans.get("frustration") or {}
        f_probs_raw = f_ans.get("probabilities") or {}
        f_list = _normalize_probs_list([f_probs_raw.get(str(i), 0.0) for i in range(n_pg_levels)], n_pg_levels)
        f_probs = {str(i): f_list[i] for i in range(n_pg_levels)}
        f_score = round(sum(i * f_list[i] for i in range(n_pg_levels)), 2)
        f_conf = score_confidence(f_list)

        u_ans = ans.get("is_urgent") or {}
        u_val = _clamp01(u_ans.get("noul"), 0.5)

        norm_presets.append(
            {
                "id": _slugify(str(p.get("id") or p.get("label") or f"preset-{idx}")),
                "label": str(p.get("label") or f"Case {idx + 1}"),
                "state": p.get("state") or f"Sample input for {name}",
                "latency_ms": int(p.get("latency_ms") or 185),
                "usage": p.get("usage") or {"input_tokens": 520, "output_tokens": 80},
                "answers": {
                    "department": {"type": "choice", "choice": winner, "confidence": d_conf, "probabilities": d_probs},
                    "frustration": {"type": "score", "score": f_score, "confidence": f_conf, "probabilities": f_probs},
                    "is_urgent": {"type": "noul", "noul": u_val},
                },
                "teaching_note": str(p.get("teaching_note") or ""),
            }
        )

    if not norm_presets:
        raise ValueError("Generated suite contained no playground presets.")

    challenge = pg.get("challenge") or {
        "preset_id": norm_presets[0]["id"],
        "prompt": f"Inspect `{norm_presets[0]['label']}`: given its Choice confidence ({norm_presets[0]['answers']['department']['confidence']}), which lane should code choose with defaults (act ≥ 0.80, confirm ≥ 0.50)?",
        "options": [
            {"id": "act", "label": "Auto-act immediately"},
            {"id": "confirm", "label": "Confirm lane"},
            {"id": "human", "label": "Escalate to human"},
        ],
        "correct_id": (
            "act"
            if norm_presets[0]["answers"]["department"]["confidence"] >= 0.8
            else "confirm"
            if norm_presets[0]["answers"]["department"]["confidence"] >= 0.5
            else "human"
        ),
        "explanation": "Code gates action using calibrated confidence, not just the top label.",
    }

    # --- Patterns, Cost, Jaggedness, Pipeline ---
    cost_profile = raw.get("cost_profile") or {}
    patterns = raw.get("patterns") or {}
    fan_out = patterns.get("fan_out") or {}
    noul_screen = patterns.get("noul_screen") or {}
    prob_routing = patterns.get("probability_routing") or {}
    comp_scoring = patterns.get("composite_scoring") or {}

    raw_jagged = list(raw.get("jaggedness") or [])
    norm_jagged = [
        {
            "id": str(j.get("id") or f"jag-{idx}"),
            "title": str(j.get("title") or "Jagged Edge"),
            "trap_question": str(j.get("trap_question") or ""),
            "sample_state": str(j.get("sample_state") or ""),
            "bad_result": str(j.get("bad_result") or ""),
            "good_fix": str(j.get("good_fix") or ""),
            "good_result": str(j.get("good_result") or ""),
            "code_diff": str(j.get("code_diff") or ""),
        }
        for idx, j in enumerate(raw_jagged[:6])
    ]

    pipeline = raw.get("pipeline") or {}
    stages = list(pipeline.get("stages") or [])[:5]

    return {
        "id": suite_id,
        "custom": True,
        "name": name,
        "badge": "Custom · AI Synthesized",
        "industry": str(raw.get("industry") or "Custom Use Case"),
        "tagline": str(raw.get("tagline") or use_case[:160]),
        "risk_profile": str(raw.get("risk_profile") or "Domain-tuned risk thresholds owned in code."),
        "daily_volume": max(100, int(raw.get("daily_volume") or 20000)),
        "primitives": {
            "noul": {
                "question_id": str(noul.get("question_id") or "priority_flag"),
                "instructions": str(noul.get("instructions") or f"Does this {name} record trigger priority action?"),
                "criteria": {
                    "true": str((noul.get("criteria") or {}).get("true") or "Clear affirmative condition"),
                    "false": str((noul.get("criteria") or {}).get("false") or "Condition not present"),
                },
                "sample_state": str(noul.get("sample_state") or norm_presets[0]["state"]),
                "default_p": _clamp01(noul.get("default_p"), 0.91),
                "ambiguous_state": str(noul.get("ambiguous_state") or "Borderline case with mixed cues."),
                "ambiguous_p": _clamp01(noul.get("ambiguous_p"), 0.51),
                "yes_at": _clamp01(noul.get("yes_at"), 0.7),
                "no_at": _clamp01(noul.get("no_at"), 0.3),
                "yes_action": str(noul.get("yes_action") or "Trigger automated priority workflow"),
                "review_action": str(noul.get("review_action") or "Send to reviewer queue"),
                "no_action": str(noul.get("no_action") or "Continue standard processing"),
            },
            "choice": {
                "question_id": str(choice.get("question_id") or "route_lane"),
                "instructions": str(choice.get("instructions") or dept_q["instructions"]),
                "in_scope_state": str(choice.get("in_scope_state") or norm_presets[0]["state"]),
                "out_of_scope_state": str(choice.get("out_of_scope_state") or "Unrelated message outside all configured options."),
                "companion_noul_instruction": str(choice.get("companion_noul_instruction") or "Does this input match at least one defined category?"),
                "companion_in_scope_p": _clamp01(choice.get("companion_in_scope_p"), 0.95),
                "companion_out_of_scope_p": _clamp01(choice.get("companion_out_of_scope_p"), 0.07),
                "options": norm_opts,
            },
            "score": {
                "question_id": str(score.get("question_id") or "risk_severity"),
                "instructions": str(score.get("instructions") or frust_q["instructions"]),
                "levels": norm_levels,
                "presets": norm_score_presets,
            },
            "box": {
                "question_id": str(box.get("question_id") or "target_region"),
                "instructions": str(box.get("instructions") or f"Locate the key visual evidence region in `image` for {name}"),
                "scene_type": str(box.get("scene_type") or "custom-visual"),
                "scene_title": str(box.get("scene_title") or f"{name} · Visual Grounding"),
                "target_label": str(box.get("target_label") or "Target Visual Region"),
                "box": norm_box_edges,
                "default_confidence": _clamp01(box.get("default_confidence"), 0.88),
                "low_confidence_example": _clamp01(box.get("low_confidence_example"), 0.45),
                "pad_fraction": _clamp01(box.get("pad_fraction"), 0.05),
                "min_confidence": _clamp01(box.get("min_confidence"), 0.6),
                "elements": norm_elements,
            },
        },
        "playground": {
            "questions": {
                "department": {"type": "choice", "instructions": str(dept_q["instructions"]), "criteria": dept_q["criteria"]},
                "frustration": {"type": "score", "instructions": str(frust_q["instructions"]), "criteria": frust_q["criteria"]},
                "is_urgent": {"type": "noul", "instructions": str(urgent_q["instructions"]), "criteria": urgent_q.get("criteria") or {"true": "Yes", "false": "No"}},
            },
            "presets": norm_presets,
            "challenge": challenge,
        },
        "cost_profile": {
            "preset_label": str(cost_profile.get("preset_label") or f"{name} Fan-Out"),
            "state_tokens": max(100, min(16000, int(cost_profile.get("state_tokens") or 1400))),
            "question_tokens": max(25, min(300, int(cost_profile.get("question_tokens") or 80))),
            "n_questions": max(2, min(30, int(cost_profile.get("n_questions") or 9))),
            "daily_requests": max(100, int(cost_profile.get("daily_requests") or raw.get("daily_volume") or 20000)),
            "note": str(cost_profile.get("note") or "Batching all domain judgments over one shared state."),
        },
        "patterns": {
            "fan_out": {"scenarios": list(fan_out.get("scenarios") or [])[:3]},
            "noul_screen": {
                "stage1_question": str(noul_screen.get("stage1_question") or f"Does this {name} input require deeper analysis?"),
                "stage1_tokens": max(80, int(noul_screen.get("stage1_tokens") or 200)),
                "stage2_label": str(noul_screen.get("stage2_label") or "Deep fan-out + Generative LLM synthesis"),
                "stage2_cost_usd": max(0.0005, float(noul_screen.get("stage2_cost_usd") or 0.0045)),
                "default_pass_rate": _clamp01(noul_screen.get("default_pass_rate"), 0.22),
                "daily_volume": max(100, int(noul_screen.get("daily_volume") or 30000)),
            },
            "probability_routing": {
                "actions": list(prob_routing.get("actions") or [])[:3],
            },
            "composite_scoring": {
                "dimensions": list(comp_scoring.get("dimensions") or [])[:4],
                "candidates": list(comp_scoring.get("candidates") or [])[:3],
            },
        },
        "jaggedness": norm_jagged,
        "pipeline": {
            "title": str(pipeline.get("title") or f"{name} Production Pipeline"),
            "sample_input": str(pipeline.get("sample_input") or str(norm_presets[0]["state"])[:180]),
            "stages": stages,
        },
    }


def _synthesis_system_prompt(schema_example: dict[str, Any]) -> str:
    return (
        "You are an expert TypeSafe AI / Jev 1.14 System One systems architect and interactive "
        "curriculum designer (in the style of Brilliant.org). Given a user's domain/use case, "
        "produce a single valid JSON object matching the EXACT structure and field names of the "
        "reference suite below. Return ONLY valid JSON — no prose, no markdown fences.\n\n"
        "STRICT RULES:\n"
        "1. Every judgment must be authentic to the user's domain.\n"
        "2. Playground MUST include 3 presets: (a) a genuinely ambiguous/split case whose Choice "
        "confidence lands below 0.50 (e.g. ~0.58 vs ~0.42 split), (b) a clear high-confidence "
        "auto-act case, and (c) a high-risk / adversarial / escalation case.\n"
        "3. Playground questions MUST keep exact question keys `department` (Choice), "
        "`frustration` (Score with 3 criteria strings), and `is_urgent` (Noul) so the interactive "
        "circuit and policy gate bind seamlessly — tailor their `instructions` and `criteria` 100% "
        "to the user's domain!\n"
        "4. Include a real visual grounding example for Jev 1.14's `Box` primitive (`primitives.box`) "
        "with 4 clean non-overlapping layout `elements` (one with `tone: 'target'`).\n"
        "5. Include 2 `fan_out.scenarios` (each with 6-7 branches showing consumed vs ignored speculative "
        "questions), 3 risk-tiered `probability_routing.actions`, 3 `composite_scoring.dimensions` + "
        "3 `candidates`, 4 domain-specific `jaggedness` Trap-vs-Fix cases (`math`, `dates`, `literal`, "
        "`context_rot`), and a 5-stage `pipeline`.\n\n"
        f"REFERENCE SCHEMA SHAPE:\n{json.dumps(schema_example, ensure_ascii=False)}"
    )


def generate_custom_suite(
    use_case: str,
    *,
    industry: str = "",
    daily_volume: int = 20000,
    risk_level: str = "medium",
    model_id: str | None = None,
    verify_with_jev: bool = True,
    api_key: str | None = None,
    timeout: float = 60.0,
    transport: httpx.BaseTransport | None = None,
) -> dict[str, Any]:
    """Call OpenRouter LLM to synthesize a full domain suite, optionally verifying presets on live Jev."""
    key = (api_key if api_key is not None else load_api_key()).strip()
    if not key:
        raise OpenRouterError(
            401,
            "Set OPENROUTER_API_KEY in .env to synthesize a custom use-case suite.",
        )

    clean_use_case = str(redact_secrets(use_case)).strip()
    clean_industry = str(redact_secrets(industry)).strip()
    if not clean_use_case:
        raise OpenRouterError(400, "Describe your use case before generating.")

    chosen_model = (model_id or DEFAULT_GENERATOR_MODEL).strip() or DEFAULT_GENERATOR_MODEL
    canned = load_canned_suites()
    reference_suite = canned[0]

    user_msg = (
        f"Use case: {clean_use_case}\n"
        f"Industry / team: {clean_industry or 'infer from use case'}\n"
        f"Expected daily volume: {daily_volume}\n"
        f"Risk profile: {risk_level}\n"
        "Synthesize the complete interactive Jev 1.14 learning suite JSON now."
    )

    payload = {
        "model": chosen_model,
        "temperature": 0.4,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": _synthesis_system_prompt(reference_suite)},
            {"role": "user", "content": user_msg},
        ],
    }
    encoded = json.dumps(payload)
    if key in encoded or contains_secret(encoded):
        raise OpenRouterError(400, "Refusing to send a prompt that still looks like it contains a secret.")

    def safe_detail(val: str, limit: int = 350) -> str:
        return redact_string(val.replace(key, "[REDACTED]"))[:limit]

    t0 = time.perf_counter()
    try:
        with httpx.Client(timeout=timeout, transport=transport) as client:
            response = client.post(
                OPENROUTER_CHAT_ENDPOINT,
                headers={
                    "Authorization": f"Bearer {key}",
                    "Content-Type": "application/json",
                    "X-Title": "Jev Lesson Lab",
                },
                json=payload,
            )
    except httpx.RequestError as exc:
        raise OpenRouterError(502, f"OpenRouter LLM request failed: {safe_detail(str(exc), 200)}") from exc

    if response.status_code >= 400:
        raise OpenRouterError(response.status_code, safe_detail(response.text))

    if len(key) >= 8 and key in response.text:
        raise OpenRouterError(502, "OpenRouter returned the API key in its response.")

    try:
        body = response.json()
        content = body["choices"][0]["message"]["content"]
        parsed = json.loads(_strip_json_fences(content))
        if not isinstance(parsed, dict):
            raise ValueError("Expected top-level JSON object.")
        suite = normalize_suite(parsed, use_case=clean_use_case)
    except (KeyError, IndexError, TypeError, ValueError) as exc:
        raise OpenRouterError(502, f"LLM returned unusable suite JSON: {safe_detail(str(exc), 200)}") from exc

    usage = body.get("usage") or {}
    llm_in_tok = int(usage.get("prompt_tokens") or 0)
    llm_out_tok = int(usage.get("completion_tokens") or 0)
    in_rate, out_rate, _ = _rates_for_model(chosen_model)
    llm_usd = (llm_in_tok / 1_000_000) * in_rate + (llm_out_tok / 1_000_000) * out_rate

    jev_calls = 0
    jev_in_tok = 0
    verified = False
    if verify_with_jev:
        questions = suite["playground"]["questions"]
        for preset in suite["playground"]["presets"][:3]:
            jt0 = time.perf_counter()
            jres = system_one(
                preset["state"],
                questions,
                api_key=key,
                transport=transport,
            )
            preset["latency_ms"] = round((time.perf_counter() - jt0) * 1000)
            preset["answers"] = jres["answers"]
            preset["usage"] = jres.get("usage") or preset["usage"]
            preset["live_verified"] = True
            jev_calls += 1
            jev_in_tok += int((jres.get("usage") or {}).get("input_tokens") or 0)
        verified = jev_calls > 0

    jev_usd = (jev_in_tok / 1_000_000) * JEV_INPUT_PER_MTOK
    total_ms = round((time.perf_counter() - t0) * 1000)

    return {
        "suite": suite,
        "verified_with_jev": verified,
        "billing": {
            "llm_model": body.get("model") or chosen_model,
            "llm_input_tokens": llm_in_tok,
            "llm_output_tokens": llm_out_tok,
            "llm_usd": round(llm_usd, 6),
            "jev_model": DEFAULT_MODEL if verified else None,
            "jev_calls": jev_calls,
            "jev_input_tokens": jev_in_tok,
            "jev_usd": round(jev_usd, 6),
            "total_usd": round(llm_usd + jev_usd, 6),
            "latency_ms": total_ms,
        },
    }
