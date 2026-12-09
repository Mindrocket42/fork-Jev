import json

import httpx
from fastapi.testclient import TestClient

from app import app
from jev_lab.policy import choice_confidence, noul_certainty, pad_box_edges, score_confidence
from jev_lab.suites import estimate_suite_bill, generate_custom_suite, load_canned_suites

FIXTURE_KEY = "apikey_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"


def test_exact_typesafe_confidence_formulas():
    # Official TypeSafe docs table for Choice confidence = 0.5 across n=2, 3, 10
    assert choice_confidence([0.75, 0.25]) == 0.5
    assert abs(choice_confidence([2 / 3, 1 / 6, 1 / 6]) - 0.5) < 0.001
    assert abs(choice_confidence([0.55] + [0.05] * 9) - 0.5) < 0.001

    # Official TypeSafe docs examples for Score confidence
    assert score_confidence([0.0, 0.5, 0.5]) == 0.25
    assert score_confidence([0.5, 0.0, 0.5]) == 0.0
    assert abs(score_confidence([0.0, 0.52, 0.48]) - 0.28) < 0.005

    # Noul certainty |2p - 1|
    assert noul_certainty(0.5) == 0.0
    assert noul_certainty(1.0) == 1.0
    assert noul_certainty(0.0) == 1.0
    assert noul_certainty(0.75) == 0.5


def test_pad_box_edges():
    raw = {"left": 0.44, "top": 0.25, "right": 0.84, "bottom": 0.82}
    tight = pad_box_edges(raw, confidence=0.92, min_confidence=0.6, pad=0.05)
    assert tight == raw

    padded = pad_box_edges(raw, confidence=0.45, min_confidence=0.6, pad=0.05)
    assert padded == {"left": 0.39, "top": 0.2, "right": 0.89, "bottom": 0.87}

    clamped = pad_box_edges({"left": 0.02, "top": 0.01, "right": 0.99, "bottom": 0.98}, 0.2, pad=0.05)
    assert clamped == {"left": 0.0, "top": 0.0, "right": 1.0, "bottom": 1.0}


def test_canned_suites_complete_structure():
    with TestClient(app) as client:
        r = client.get("/api/suites")
    assert r.status_code == 200
    body = r.json()
    suites = body["suites"]
    assert len(suites) == 3
    for s in suites:
        assert set(s["primitives"].keys()) == {"noul", "choice", "score", "box"}
        assert len(s["playground"]["presets"]) >= 3
        assert len(s["jaggedness"]) >= 4
        assert len(s["pipeline"]["stages"]) == 5
        assert s["patterns"]["fan_out"]["scenarios"]
        assert s["patterns"]["probability_routing"]["actions"]
        assert s["patterns"]["composite_scoring"]["candidates"]


def test_suite_bill_estimate_endpoint():
    with TestClient(app) as client:
        r = client.post(
            "/api/suites/estimate",
            json={
                "use_case": "Triage incoming vendor NDAs for risky indemnity clauses",
                "model": "google/gemini-2.5-flash",
                "verify_with_jev": True,
            },
        )
    assert r.status_code == 200
    est = r.json()
    assert est["llm"]["est_usd"] > 0
    assert est["jev"]["output_tokens_billed"] == 0
    assert est["jev"]["calls"] == 3
    assert est["ratio_llm_to_jev"] > 50


def test_suite_generate_requires_key():
    with TestClient(app) as client:
        r = client.post(
            "/api/suites/generate",
            json={"use_case": "Legal NDA clause triage and redlining"},
        )
    assert r.status_code == 400
    assert "OPENROUTER_API_KEY" in r.text


def test_suite_generate_redacts_errors(monkeypatch):
    monkeypatch.setattr("app.load_api_key", lambda: FIXTURE_KEY)

    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(401, text=f"unauthorized for {FIXTURE_KEY}")

    monkeypatch.setattr(
        "app.generate_custom_suite",
        lambda *args, **kwargs: generate_custom_suite(
            *args,
            **kwargs,
            api_key=FIXTURE_KEY,
            transport=httpx.MockTransport(handler),
        ),
    )
    with TestClient(app) as client:
        r = client.post(
            "/api/suites/generate",
            json={"use_case": "Legal NDA clause triage and redlining"},
        )
    assert r.status_code == 401
    assert "apikey_" not in r.text
    assert "[REDACTED]" in r.text


def test_suite_generate_end_to_end_with_jev_verification():
    sample_suite = load_canned_suites()[0]
    sample_suite["name"] = "Legal NDA Triage"

    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/chat/completions"):
            return httpx.Response(
                200,
                json={
                    "model": "google/gemini-2.5-flash",
                    "choices": [{"message": {"content": json.dumps(sample_suite)}}],
                    "usage": {"prompt_tokens": 1600, "completion_tokens": 2800},
                },
            )
        if request.url.path.endswith("/decisions"):
            return httpx.Response(
                200,
                json={
                    "model": "typesafe/jev-1.14",
                    "answers": {
                        "department": {
                            "type": "choice",
                            "choice": "billing",
                            "confidence": 0.92,
                            "probabilities": {
                                "billing": 0.94,
                                "technical": 0.02,
                                "sales": 0.02,
                                "security": 0.02,
                            },
                        },
                        "frustration": {
                            "type": "score",
                            "score": 0.5,
                            "confidence": 0.85,
                            "probabilities": {"0": 0.5, "1": 0.5, "2": 0.0},
                        },
                        "is_urgent": {"type": "noul", "noul": 0.88},
                    },
                    "usage": {"input_tokens": 510, "output_tokens": 0},
                },
            )
        return httpx.Response(404)

    result = generate_custom_suite(
        "Screen vendor NDAs for indemnity clauses",
        verify_with_jev=True,
        api_key="test-key-12345678",
        transport=httpx.MockTransport(handler),
    )
    assert result["verified_with_jev"] is True
    assert result["suite"]["custom"] is True
    assert result["suite"]["name"] == "Legal NDA Triage"
    assert result["billing"]["jev_calls"] == 3
    assert result["billing"]["jev_usd"] > 0
    assert result["billing"]["llm_usd"] > result["billing"]["jev_usd"]
    assert all(p.get("live_verified") for p in result["suite"]["playground"]["presets"][:3])


def test_policy_ticket_custom_thresholds():
    with TestClient(app) as client:
        fx = client.get("/api/fixtures/stripe-outage").json()["response"]["answers"]
        # With default confirm_at=0.50, conf=0.43 -> human; lowering confirm_at=0.40 -> confirm
        r = client.post(
            "/api/policy/ticket",
            json={"answers": fx, "act_at": 0.80, "confirm_at": 0.40},
        )
    assert r.status_code == 200
    assert r.json()["lane"] == "confirm"


def test_estimate_helper_no_jev():
    est = estimate_suite_bill(use_case="Test", verify_with_jev=False)
    assert est["jev"]["calls"] == 0
    assert est["jev"]["est_usd"] == 0.0
    assert est["ratio_llm_to_jev"] is None
