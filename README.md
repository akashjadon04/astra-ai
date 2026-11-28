# Astra AI — Unified Full-Stack Monorepo

Multimodal AI workspace featuring 5 flagship compute modes (**Flash**, **Deep Think**, **Dual-Engine Live Canvas**, **19-Tool Autonomous ReAct Agent**, and **Vision**), real-time SSE streaming, Supabase authentication & history persistence, and per-provider FSM circuit breakers.

Engineered by **Akash Jadon** for **Evolnex Digital**.

---

## Repository Layout

| Directory | Stack | Purpose |
|---|---|---|
| [`frontend/`](./frontend) | Next.js 16.2, React 19, TypeScript, Tailwind CSS v4, Zustand, Supabase SSR, Three.js | Interactive chat workspace, live `iframe` Canvas sandbox, `<think>` reasoning trace UI, ReAct tool terminal, voice input |
| [`backend/`](./backend) | Python 3.11+, FastAPI, Uvicorn, `httpx`, Supabase, `pypdf`, `python-docx`, Playwright | Multi-model cascading router (`Groq`, `NVIDIA NIM`, `OpenRouter`, `Gemini`), `CanvasEngine`, `ReActAgentEngine`, 19 tools, JWT auth & rolling token limits, `Dockerfile` |

---

## Core Capabilities

- **5 Modes in Composer**:
  - **Flash (`flash`)**: Fast responses (`qwen/qwen3.8-27b`, `openai/gpt-oss-120b` on Groq -> `nvidia/nemotron-3.5-super-vl-120b-a12b` on NVIDIA -> OpenRouter `:free` & Gemini Direct fallback) with automatic pre-flight tool detection.
  - **Think (`thinking`)**: Extended reasoning (`openai/gpt-oss-120b`, `nvidia/nemotron-3-ultra-550b-a55b`, `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning`, `qwen/qwen3.8-27b`) streamed with a real-time `<think>` parser.
  - **Canvas (`cowork`)**: Parallel Logic + UI architecture planners (`qwen/qwen3.8-27b` + `nvidia/nemotron-3.5-super-vl-120b-a12b`) synthesizing standalone HTML + React + Babel + Tailwind apps rendered live in an in-app sandbox.
  - **Agent (`apex`)**: 5-loop ReAct orchestrator with 19 tools (DuckDuckGo Lite web search, Wandbox multi-language code sandbox, Playwright + HTTP fallback web browser, Wikipedia + MediaWiki search, Open-Meteo weather & world clock, Frankfurter FX currency, CoinGecko/Coinbase/Binance/Kraken crypto, arXiv, GitHub, Hacker News, dictionary, unit converter, QR generator, IP geolocation, AST calculator).
  - **Vision (`vision`)**: Image generation via Pollinations Flux endpoints and multimodal image/`pypdf`/`python-docx` analysis.
- **Resilience & Security**:
  - `CircuitBreaker` (`CLOSED` / `OPEN` / `HALF_OPEN`), `RateLimitShield`, `ModelPerformanceTracker`, `SemanticCache` (500-slot LRU), TTL-bounded auth cache, `Vault` multi-key rotation, bounded IP/user rate limiting, Supabase JWT auth, and rolling 5h/1d/7d free-tier usage windows.
  - Ready for always-on container hosts (`backend/Dockerfile`, `backend/Procfile`, `backend/render.yaml`).

---

## Local Development

### 1. Backend
```bash
cd backend
cp .env.example .env   # fill Supabase & provider keys
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

### 2. Frontend
```bash
cd frontend
cp .env.example .env.local   # fill NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, NEXT_PUBLIC_BACKEND_URL
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Testing & Verification

### Backend Unit & Live Integration Tests
```bash
cd backend
.venv/bin/pytest -v test_astra.py
```

### Frontend Typecheck, Lint & Production Build
```bash
cd frontend
npx next typegen && ./node_modules/.bin/tsc --noEmit && npm run lint && npm run build
```

---

## Database Setup
Run [`backend/supabase_migration.sql`](./backend/supabase_migration.sql) in the Supabase SQL Editor to provision `zyrova_users`, `zyrova_chats`, `zyrova_messages`, `zyrova_token_usage`, and `zyrova_presence`.

---

## Live Production Deployments (Vercel)

- **Frontend (`astra-ai`)**: https://astra-ai-sandy-two.vercel.app
- **Backend (`astra-ai-backend`)**: https://astra-ai-backend-navy.vercel.app (`/health`, `/v1/models`, `/v1/chat/streaming`, `/v1/chat/completions`)
- **Legacy Rollback Backups**:
  - Frontend backup: https://astra-frontend-backup.vercel.app
  - Backend backup: `https://astra-backend-api-prtx.onrender.com`
  - Git revert tag/branch: `backup-pre-vercel` (`backup/pre-vercel-backend`)
