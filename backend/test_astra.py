import json
import pytest
from fastapi.testclient import TestClient

import main


def test_health_and_models_endpoints():
    with TestClient(main.app) as client:
        r_health = client.get("/health")
        assert r_health.status_code == 200
        body = r_health.json()
        assert "ONLINE" in body["status"]

        r_models = client.get("/v1/models")
        assert r_models.status_code == 200
        ids = [m["id"] for m in r_models.json()["data"]]
        assert {"astra-flash", "astra-thinking", "astra-canvas", "astra-agent", "astra-vision"}.issubset(ids)


def test_detect_tool_intent_variants():
    assert main.detect_tool_intent([{"role": "user", "content": "Calculate 12 * 15"}])[0] == "calculator"
    assert main.detect_tool_intent([{"role": "user", "content": "What is the weather in Tokyo?"}])[0] == "weather"
    wiki = main.detect_tool_intent([{"role": "user", "content": "Search Wikipedia for Alan Turing"}])
    assert wiki == ("wikipedia", "Alan Turing")
    assert main.detect_tool_intent([{"role": "user", "content": "100 km to miles"}])[0] == "units"
    assert main.detect_tool_intent([{"role": "user", "content": "Convert 100 USD to INR"}])[0] == "currency"
    assert main.detect_tool_intent([{"role": "user", "content": "Price of bitcoin"}]) == ("crypto", "bitcoin")


def test_quality_gate_allows_short_factual_when_enabled():
    assert main.QualityGate.is_thin("493") is True
    assert main.QualityGate.is_thin("493", allow_short=True) is False
    assert main.QualityGate.is_thin("I cannot answer that.", allow_short=True) is True
    assert main.QualityGate.is_thin("   ", allow_short=True) is True


def test_inject_system_context_merges_into_leading_system():
    msgs = [{"role": "system", "content": "BASE"}, {"role": "user", "content": "hi"}]
    main._inject_system_context(msgs, "TOOL_DATA")
    assert len(msgs) == 2
    assert msgs[0]["role"] == "system"
    assert "BASE" in msgs[0]["content"] and "TOOL_DATA" in msgs[0]["content"]


def test_flatten_for_non_vision():
    msgs = [{"role": "user", "content": [{"type": "text", "text": "hello"}, {"type": "image_url", "image_url": {"url": "data:image/png;base64,abc"}}]}]
    flat = main._flatten_for_non_vision(msgs, "deepseek/deepseek-chat")
    assert flat[0]["content"] == "hello"
    kept = main._flatten_for_non_vision(msgs, "google/gemini-2.5-flash")
    assert isinstance(kept[0]["content"], list)


@pytest.mark.asyncio
async def test_live_tools_and_engines():
    # Live tool checks
    ddg = await main.WebTools.search_duckduckgo("SpaceX Starship", max_results=3)
    assert "FAILED" not in ddg and "ERROR" not in ddg and "Source:" in ddg

    wx = await main.WebTools.get_weather("Tokyo")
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

    # Live CanvasEngine single-fence & planner check
    canvas_chunks = []
    async for ch in main.CanvasEngine.execute(
        [{"role": "user", "content": "Build a minimal HTML counter widget"}],
        is_uncensored=False,
    ):
        if ch.startswith("data: ") and "[DONE]" not in ch:
            payload = json.loads(ch[6:])
            if "token" in payload:
                canvas_chunks.append(payload["token"])
    canvas_out = "".join(canvas_chunks)
    assert canvas_out.count("```html") == 1
    assert "<html" in canvas_out.lower() or "<!doctype" in canvas_out.lower()

    # Live ReActAgentEngine (apex) check
    agent_tokens = []
    async for ch in main.ReActAgentEngine.execute(
        [{"role": "user", "content": "Calculate 17 * 29 using the CALCULATE tool and reply concisely."}],
        is_uncensored=False,
    ):
        if ch.startswith("data: ") and "[DONE]" not in ch:
            payload = json.loads(ch[6:])
            if "token" in payload:
                agent_tokens.append(payload["token"])
    agent_out = "".join(agent_tokens)
    assert "493" in agent_out

    if main.NetworkManager._client and not main.NetworkManager._client.is_closed:
        await main.NetworkManager._client.aclose()
