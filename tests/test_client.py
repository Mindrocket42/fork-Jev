"""Python client matches the TypeScript harness: keys, redaction, retries."""

import json

import httpx
import pytest

from jev_lab.client import DEFAULT_MODEL, OpenRouterError, load_api_key, system_one

FIXTURE_KEY = "apikey_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"


def _isolate(monkeypatch) -> None:
    monkeypatch.delenv("JEV_OFFLINE", raising=False)
    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)


def test_default_model_is_pinned():
    assert DEFAULT_MODEL == "typesafe/jev-1.14"


def test_offline_env_ignores_key(monkeypatch):
    monkeypatch.setenv("JEV_OFFLINE", "1")
    monkeypatch.setenv("OPENROUTER_API_KEY", "present-but-offline")
    assert load_api_key() == ""


def test_openrouter_key_is_the_only_live_credential(monkeypatch):
    _isolate(monkeypatch)
    monkeypatch.setenv("TYPESAFE_API_KEY", "old-key")
    assert load_api_key() == ""
    monkeypatch.setenv("OPENROUTER_API_KEY", "  openrouter-key  ")
    assert load_api_key() == "openrouter-key"


def _decisions(answers):
    return {"model": DEFAULT_MODEL, "answers": answers}


def test_system_one_redacts_state_and_pins_model():
    seen: dict[str, str] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen["body"] = request.content.decode()
        seen["auth"] = request.headers["Authorization"]
        return httpx.Response(
            200,
            json=_decisions({"ok": {"type": "noul", "noul": 1}}),
        )

    result = system_one(
        {"note": f"leak {FIXTURE_KEY}", "api_key": "super-secret-key-value"},
        {"ok": {"type": "noul", "instructions": "ok?"}},
        api_key="test-key-value",
        transport=httpx.MockTransport(handler),
        sleep=lambda _seconds: None,
    )
    body = seen["body"]
    assert FIXTURE_KEY not in body
    assert "apikey_" not in body
    assert "super-secret-key-value" not in body
    assert "test-key-value" not in body
    assert "[REDACTED]" in body
    assert json.loads(body)["model"] == "typesafe/jev-1.14"
    assert seen["auth"] == "Bearer test-key-value"
    assert result["answers"]["ok"]["noul"] == 1


def test_system_one_retries_429_then_succeeds():
    calls = {"n": 0}

    def handler(_request: httpx.Request) -> httpx.Response:
        calls["n"] += 1
        if calls["n"] == 1:
            return httpx.Response(429, json={"error": "slow"}, headers={"retry-after": "0"})
        return httpx.Response(200, json=_decisions({"x": {"type": "noul", "noul": 1}}))

    result = system_one(
        "hi",
        {"x": {"type": "noul", "instructions": "yes?"}},
        api_key="test-key-value",
        transport=httpx.MockTransport(handler),
        retries=2,
        sleep=lambda _seconds: None,
    )
    assert calls["n"] == 2
    assert result["answers"]["x"]["noul"] == 1


def test_system_one_error_does_not_echo_the_key():
    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(401, json={"error": f"rejected {FIXTURE_KEY}"})

    try:
        system_one(
            "hi",
            {"x": {"type": "noul", "instructions": "yes?"}},
            api_key="test-key-value",
            transport=httpx.MockTransport(handler),
            sleep=lambda _seconds: None,
        )
    except OpenRouterError as exc:
        assert exc.status_code == 401
        assert FIXTURE_KEY not in exc.body
        assert "apikey_" not in str(exc)
        assert "[REDACTED]" in exc.body
    else:
        raise AssertionError("expected OpenRouterError")


def test_openrouter_sends_native_decisions_and_preserves_scores(monkeypatch):
    _isolate(monkeypatch)
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-router-credential")
    questions = {
        "go": {"type": "noul", "instructions": {"question": "Go?"}},
        "urgency": {"type": "score", "instructions": "How urgent?", "criteria": ["Low", "Medium", "High"]},
    }
    answers = {
        "go": {"type": "noul", "noul": 0.8},
        "urgency": {"type": "score", "score": 1.8, "confidence": 0.8},
    }

    def handler(request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content)
        assert str(request.url) == "https://openrouter.ai/api/alpha/decisions"
        assert body["model"] == "typesafe/jev-1.14"
        assert request.headers["Authorization"] == "Bearer test-router-credential"
        assert json.loads(body["questions"]["go"]["instructions"]) == questions["go"]["instructions"]
        assert body["questions"]["urgency"] == questions["urgency"]
        assert json.loads(body["state"])["token"] == "[REDACTED]"
        return httpx.Response(200, json={
            **_decisions(answers),
            "usage": {"input_tokens": 9, "output_tokens": 4},
        })

    assert system_one({"token": "private"}, questions, transport=httpx.MockTransport(handler)) == {
        "model": "typesafe/jev-1.14", "answers": answers, "usage": {"input_tokens": 9, "output_tokens": 4},
    }


def test_openrouter_rejects_malformed_answers(monkeypatch):
    _isolate(monkeypatch)
    monkeypatch.setenv("OPENROUTER_API_KEY", "test-router-credential")
    transport = httpx.MockTransport(lambda _request: httpx.Response(200, json=_decisions({
        "go": {"type": "noul", "noul": "yes"},
    })))
    with pytest.raises(OpenRouterError, match="OpenRouter returned invalid typed answers") as error:
        system_one("state", {"go": {"type": "noul", "instructions": "Go?"}}, transport=transport)
    assert error.value.status_code == 502
