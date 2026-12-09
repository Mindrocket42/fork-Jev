import copy
import json
from types import SimpleNamespace

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from jev_lab import lesson_builder as builder

URL = "/api/lesson-builder"
TOPIC = {"use_case": "Sort fictional library notes into research and reference", "confirm_paid": True}


@pytest.fixture
def install(monkeypatch):
    monkeypatch.setenv("JEV_LESSON_BUILDER_ENABLED", "true")
    monkeypatch.setenv("JEV_LESSON_BUILDER_OPENAI_API_KEY", "fake-only-for-test")
    monkeypatch.delenv("JEV_LESSON_BUILDER_ACCESS_TOKEN", raising=False)
    monkeypatch.delenv("JEV_LESSON_BUILDER_MODEL", raising=False)
    monkeypatch.setattr(builder, "_spend_window", builder._SpendWindow())
    app = FastAPI()
    app.include_router(builder.router)
    return app


@pytest.fixture
def client(install):
    # Wrap the ASGI app so this works with the older TestClient versions in requirements.lock.
    async def local_app(scope, receive, send):
        scope["client"] = ("127.0.0.1", 41212)
        await install(scope, receive, send)

    return TestClient(local_app, base_url="http://localhost")


@pytest.fixture
def pack():
    return {
        "title": "Fictional library",
        "cases": [
            {
                "lesson": name,
                "title": f"Try {name}",
                "state": "A clearly stated example",
                "question": "What happens in this lesson?",
                "choices": ["One", "Two", "Three"],
                "answer": 1,
                "explanation": "Use the sample.",
                "visual": {
                    "nodes": [
                        {"label": "Source", "value": "A clearly stated example"},
                        {"label": "Judgment", "value": "Two"},
                        {"label": "Rule", "value": "Use the sample."},
                    ],
                    "signal": None,
                    "timings": None,
                    "box": {"top": 0.2, "bottom": 0.4, "left": 0.1, "right": 0.8} if name == "box" else None,
                    "box_target": "Stamp" if name == "box" else None,
                },
            }
            for name in builder.LESSON_IDS
        ],
    }


@pytest.fixture
def mock_provider(monkeypatch, pack):
    state = SimpleNamespace(pack=pack, calls=[], finish="stop", refusal=None, status=200)

    def mock_response(request):
        state.calls.append(request)
        return httpx.Response(state.status, json={"choices": [{
            "finish_reason": state.finish,
            "message": {"content": json.dumps(state.pack), "refusal": state.refusal},
        }]})

    async_client = httpx.AsyncClient
    monkeypatch.setattr(builder.httpx, "AsyncClient", lambda **kw: async_client(
        **kw, transport=httpx.MockTransport(mock_response)
    ))
    return state


def test_disabled_default_503(client, monkeypatch, mock_provider):
    monkeypatch.delenv("JEV_LESSON_BUILDER_ENABLED")
    assert client.get(f"{URL}/status").json()["enabled"] is False
    assert client.post(f"{URL}/generate", json=TOPIC).status_code == 503
    assert not mock_provider.calls


def test_disabled_without_separate_key(client, monkeypatch, mock_provider):
    monkeypatch.delenv("JEV_LESSON_BUILDER_OPENAI_API_KEY")
    monkeypatch.setenv("OPENAI_API_KEY", "wrong-key-for-this-service")
    assert client.post(f"{URL}/generate", json=TOPIC).status_code == 503
    assert not mock_provider.calls


def test_validation_and_confirmation(client, mock_provider):
    for value, code in [
        ({**TOPIC, "confirm_paid": False}, 400),
        ({**TOPIC, "confirm_paid": "true"}, 422),
        ({"use_case": TOPIC["use_case"]}, 422),
        ({**TOPIC, "use_case": "x" * 701}, 422),
        ({**TOPIC, "use_case": "x" * 4100}, 413),
    ]:
        assert client.post(f"{URL}/generate", json=value).status_code == code
    assert not mock_provider.calls


def test_a_pack_costs_one_explicit_capped_call(client, pack, mock_provider):
    status = client.get(f"{URL}/status").json()
    assert status["enabled"] and not status["requires_access_token"]
    assert status["model"] == builder.DEFAULT_MODEL
    response = client.post(f"{URL}/generate", json=TOPIC)
    assert response.status_code == 200
    assert response.json() == pack
    assert response.headers["cache-control"] == "no-store"
    assert client.post(f"{URL}/generate", json=TOPIC).status_code == 429
    [request] = mock_provider.calls
    payload = json.loads(request.content)
    assert str(request.url) == builder.OPENAI_ENDPOINT
    assert payload["n"] == 1
    assert payload["store"] is False
    assert payload["max_completion_tokens"] == builder.MAX_OUTPUT_TOKENS
    assert payload["response_format"]["json_schema"]["strict"] is True
    assert payload["response_format"]["json_schema"]["schema"]["additionalProperties"] is False
    assert payload["messages"][-1]["content"] == TOPIC["use_case"]


@pytest.mark.parametrize("bad_shape", ["duplicate", "bad_choice", "bad_answer", "truncated"])
def test_bad_generation_is_neither_returned_nor_retried(client, mock_provider, bad_shape):
    mock_provider.pack = copy.deepcopy(mock_provider.pack)
    if bad_shape == "duplicate":
        mock_provider.pack["cases"][-1]["lesson"] = mock_provider.pack["cases"][0]["lesson"]
    elif bad_shape == "bad_choice":
        mock_provider.pack["cases"][0]["choices"] = ["one", "One", "  "]
    elif bad_shape == "bad_answer":
        mock_provider.pack["cases"][0]["answer"] = 3
    elif bad_shape == "truncated":
        mock_provider.finish = "length"
    response = client.post(f"{URL}/generate", json=TOPIC)
    assert response.status_code == 502
    assert "fake-only-for-test" not in response.text
    assert len(mock_provider.calls) == 1


def test_host_origin_and_token(client, install, monkeypatch, mock_provider):
    remote = TestClient(install)
    assert remote.get(f"{URL}/status").json()["enabled"] is False
    assert remote.post(f"{URL}/generate", json=TOPIC).status_code == 403
    assert client.post(f"{URL}/generate", json=TOPIC, headers={"host": "public.example"}).status_code == 403
    assert client.post(f"{URL}/generate", json=TOPIC, headers={"origin": "https://other.example"}).status_code == 403
    assert not mock_provider.calls
    token = "test-only-not-a-secret-" * 2
    monkeypatch.setenv("JEV_LESSON_BUILDER_ACCESS_TOKEN", token)
    status = remote.get(f"{URL}/status").json()
    assert status["enabled"] and status["requires_access_token"] and token not in json.dumps(status)
    assert remote.post(f"{URL}/generate", json=TOPIC).status_code == 401
    assert remote.post(f"{URL}/generate", json=TOPIC, headers={"Authorization": f"Bearer {token}"}).status_code == 200
    assert len(mock_provider.calls) == 1


def test_budget_window_reserves_before_provider_call(monkeypatch):
    window = builder._SpendWindow()
    now = 1_000.0
    monkeypatch.setattr(builder.time, "monotonic", lambda: now)
    for _ in range(builder.MAX_GENERATIONS_PER_HOUR):
        window.reserve()
        with pytest.raises(builder.HTTPException, match="already"):
            window.reserve()
        window.release()
        now += builder.GENERATION_INTERVAL_SECONDS
    with pytest.raises(builder.HTTPException, match="hourly"):
        window.reserve()
    now += 3600
    window.reserve()
    window.release()
