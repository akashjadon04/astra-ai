import base64
import json
import re
import pytest
from fastapi.testclient import TestClient

import main


class _FakeQuery:
    def __init__(self, rows):
        self._rows = rows

    def select(self, *_args, **_kwargs):
        return self

    def eq(self, col, val):
        self._rows = [r for r in self._rows if r.get(col) == val]
        return self

    def order(self, *_args, **_kwargs):
        return self

    def limit(self, n):
        self._rows = self._rows[:n]
        return self

    def delete(self):
        return self

    def update(self, *_args, **_kwargs):
        return self

    def insert(self, *_args, **_kwargs):
        return self

    def execute(self):
        return type("Res", (), {"data": self._rows, "count": len(self._rows)})()


class _FakeSupabase:
    def __init__(self, tables):
        self._tables = tables

    def table(self, name):
        return _FakeQuery(list(self._tables.get(name, [])))


def test_health_models_and_observability_endpoints():
    with TestClient(main.app) as client:
        r_health = client.get("/health")
        assert r_health.status_code == 200
        body = r_health.json()
        assert "ONLINE" in body["status"]
        assert "uptime_seconds" in body
        assert body["runtime"] in ("vercel-serverless", "asgi-persistent")
        assert body["providers"]["supabase"] is True

        r_models = client.get("/v1/models")
        assert r_models.status_code == 200
        ids = [m["id"] for m in r_models.json()["data"]]
        assert {"astra-flash", "astra-thinking", "astra-canvas", "astra-agent", "astra-vision"}.issubset(ids)

        for ep in ("/v1/models/stats", "/v1/shield/status", "/v1/circuits/status", "/v1/cache/stats"):
            r = client.get(ep)
            assert r.status_code == 200, f"{ep} returned {r.status_code}"


def test_unauthenticated_and_ownership_guards():
    with TestClient(main.app) as client:
        assert client.get("/v1/chats/user@example.com").status_code in (401, 403)
        assert client.post("/v1/chat/streaming", json={"user_id": "a", "mode": "flash", "messages": []}).status_code in (401, 403)
        assert client.post("/v1/voice/transcribe").status_code in (401, 403)
        assert client.post("/v1/vision/generate", json={"prompt": "test"}).status_code in (401, 403)
        assert client.get("/v1/search?q=test").status_code in (401, 403)
        assert client.get("/v1/admin/metrics?admin_key=wrong").status_code == 403

        # Verify ownership 403s are NEVER swallowed into 200 OK
        fake_db = _FakeSupabase({"zyrova_chats": [{"id": "chat-1", "user_email": "owner@example.com"}]})
        main.app.dependency_overrides[main.get_current_user] = lambda: {"id": "u2", "email": "other@example.com"}
        main.app.dependency_overrides[main.get_supabase] = lambda: fake_db
        try:
            assert client.get("/v1/chats/owner@example.com").status_code == 403
            assert client.get("/v1/chats/chat-1/messages").status_code == 403
            assert client.post("/v1/messages/save", json={"chat_id": "chat-1", "content": "hi"}).status_code == 403
            assert client.delete("/v1/chats/chat-1").status_code == 403
            assert client.patch("/v1/chats/chat-1/title", json={"title": "x"}).status_code == 403
            assert client.get("/v1/user/owner@example.com/stats").status_code == 403
            assert client.delete("/v1/chats/user/owner@example.com/all").status_code == 403
            assert client.post(
                "/v1/voice/transcribe",
                files={"audio": ("empty.webm", b"", "audio/webm")},
            ).status_code == 400
        finally:
            main.app.dependency_overrides.clear()


def test_detect_tool_intent_variants():
    assert main.detect_tool_intent([{"role": "user", "content": "Calculate 12 * 15"}])[0] == "calculator"
    assert main.detect_tool_intent([{"role": "user", "content": "What is the weather in Tokyo?"}])[0] == "weather"
    wiki = main.detect_tool_intent([{"role": "user", "content": "Search Wikipedia for Alan Turing"}])
    assert wiki == ("wikipedia", "Alan Turing")
    assert main.detect_tool_intent([{"role": "user", "content": "100 km to miles"}])[0] == "units"
    assert main.detect_tool_intent([{"role": "user", "content": "Convert 100 USD to INR"}])[0] == "currency"
    assert main.detect_tool_intent([{"role": "user", "content": "Price of bitcoin"}]) == ("crypto", "bitcoin")


def test_quality_gate_and_local_tools():
    assert main.QualityGate.is_thin("493") is True
    assert main.QualityGate.is_thin("493", allow_short=True) is False
    assert main.QualityGate.is_thin("I cannot answer that.", allow_short=True) is True
    assert main.QualityGate.is_thin("   ", allow_short=True) is True
    assert "62.137" in main.WebTools.convert_units(100, "km", "miles")
    assert "10063" in main.WebTools.calculate("347 * 29")


def test_inject_system_context_and_non_vision_sanitizer():
    msgs = [{"role": "system", "content": "BASE"}, {"role": "user", "content": "hi"}]
    main._inject_system_context(msgs, "TOOL_DATA")
    assert len(msgs) == 2
    assert msgs[0]["role"] == "system"
    assert "BASE" in msgs[0]["content"] and "TOOL_DATA" in msgs[0]["content"]

    vmsgs = [{"role": "user", "content": [{"type": "text", "text": "hello"}, {"type": "image_url", "image_url": {"url": "data:image/png;base64,abc"}}]}]
    flat = main._flatten_for_non_vision(vmsgs, "openai/gpt-oss-120b")
    assert flat[0]["content"] == "hello"
    for vision_id in ("google/gemini-2.5-flash", "nvidia/nemotron-3.5-super-vl:free"):
        kept = main._flatten_for_non_vision(vmsgs, vision_id)
        assert isinstance(kept[0]["content"], list)


@pytest.mark.asyncio
async def test_inject_attachment_context():
    txt_b64 = base64.b64encode(b"print('astra_ok')").decode()
    red_png_b64 = "iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC"
    ctx = [{"role": "user", "content": "Inspect these"}]
    await main.inject_attachment_context(
        ctx,
        [
            {"name": "demo.py", "type": "text/plain", "url": f"data:text/plain;base64,{txt_b64}"},
            {"name": "red.png", "type": "image/png", "url": f"data:image/png;base64,{red_png_b64}"},
        ],
    )
    assert isinstance(ctx[-1]["content"], list)
    types = [b["type"] for b in ctx[-1]["content"]]
    assert "text" in types and "image_url" in types
    text_blob = next(b["text"] for b in ctx[-1]["content"] if b["type"] == "text")
    assert "astra_ok" in text_blob


@pytest.mark.asyncio
async def test_live_tools_engines_and_chat_completions():
    # Live tool checks
    ddg = await main.WebTools.search_duckduckgo("SpaceX Starship", max_results=3)
    assert "FAILED" not in ddg and "ERROR" not in ddg and "Source:" in ddg

    wx = await main.WebTools.get_weather("Tokyo right now")
    assert "Tokyo" in wx and ("°C" in wx or "Source:" in wx)

    sandbox = await main.WebTools.run_code("print(7 * 13)", "python")
    assert "91" in sandbox

    wiki = await main.WebTools.wikipedia_summary("Alan Turing")
    assert "Turing" in wiki

    crypto = await main.WebTools.crypto_price("bitcoin")
    assert "USD" in crypto and "ERROR" not in crypto

    browse = await main.WebTools.browse_url("https://example.com")
    assert "Example Domain" in browse

    arxiv = await main.WebTools.search_arxiv("attention mechanisms", max_results=2)
    assert "ERROR" not in arxiv

    # Live HTTP /v1/chat/completions across modes (flash, thinking, canvas, agent, vision-read)
    with TestClient(main.app) as client:
        r_flash = client.post("/v1/chat/completions", json={
            "model": "astra-flash",
            "messages": [{"role": "user", "content": "What is 19 * 23? Reply with just the number."}],
            "stream": False,
        })
        assert r_flash.status_code == 200
        assert "437" in r_flash.json()["choices"][0]["message"]["content"]

        r_think = client.post("/v1/chat/completions", json={
            "model": "astra-thinking",
            "messages": [{"role": "user", "content": "Which is larger: 9.11 or 9.9? Reply in one sentence."}],
            "stream": False,
        })
        assert r_think.status_code == 200
        assert "9.9" in r_think.json()["choices"][0]["message"]["content"]

        r_canvas = client.post("/v1/chat/completions", json={
            "model": "astra-canvas",
            "messages": [{"role": "user", "content": "Build a minimal HTML counter widget"}],
            "stream": False,
        })
        assert r_canvas.status_code == 200
        canvas_txt = r_canvas.json()["choices"][0]["message"]["content"]
        canvas_body = re.sub(r"<think>.*?</think>", "", canvas_txt, flags=re.DOTALL)
        assert canvas_body.count("```html") == 1
        assert canvas_body.count("```") == 2
        assert "```html\n<think>" not in canvas_txt
        assert "<html" in canvas_body.lower() or "<!doctype" in canvas_body.lower()
        assert "<tool_call" not in canvas_body.lower()

        r_agent = client.post("/v1/chat/completions", json={
            "model": "astra-agent",
            "messages": [{"role": "user", "content": "Calculate 17 * 29 using the CALCULATE tool and reply concisely."}],
            "stream": False,
        })
        assert r_agent.status_code == 200
        assert "493" in r_agent.json()["choices"][0]["message"]["content"]

        red_png_b64 = "iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC"
        r_vision = client.post("/v1/chat/completions", json={
            "model": "astra-vision",
            "messages": [{
                "role": "user",
                "content": [
                    {"type": "text", "text": "What solid color is this square? Answer in 1-2 words."},
                    {"type": "image_url", "image_url": {"url": f"data:image/png;base64,{red_png_b64}"}},
                ],
            }],
            "stream": False,
        })
        assert r_vision.status_code == 200
        assert len(r_vision.json()["choices"][0]["message"]["content"].strip()) > 0

        # SSE streaming contract check
        with client.stream("POST", "/v1/chat/completions", json={
            "model": "astra-flash",
            "messages": [{"role": "user", "content": "Say hello in two words."}],
            "stream": True,
        }) as sr:
            assert sr.status_code == 200
            raw_lines = [ln for ln in sr.iter_lines() if ln]
            assert any("data: [DONE]" in ln for ln in raw_lines)

    await main.WebTools.close_sandbox_browser()
    await main.NetworkManager.close_client()


def test_serverless_multi_loop_safety():
    import asyncio

    async def _exercise_loop(tag: str):
        await main.SemanticCache.set("flash", f"loop-{tag}", False, f"val-{tag}")
        val = await main.SemanticCache.get("flash", f"loop-{tag}", False)
        assert val == f"val-{tag}"
        await main.ModelPerformanceTracker.record("qwen/qwen3.8-27b", "success", 123.0)
        assert await main.CircuitBreaker.can_proceed("qwen/qwen3.8-27b") is True
        client = await main.NetworkManager.get_client()
        assert client is not None and not client.is_closed
        await main.NetworkManager.close_client()

    asyncio.run(_exercise_loop("one"))
    asyncio.run(_exercise_loop("two"))
