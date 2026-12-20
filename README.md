# OgakAI

**[Live Website → https://ogak-ai.vercel.app](https://ogak-ai.vercel.app)**

A full-stack, ChatGPT-style AI assistant with Google sign-in, streaming multi-agent answers, persistent conversations and long-term user memory.

- **Frontend:** React 19 + Vite + Redux Toolkit + Tailwind CSS
- **Backend:** Node.js/Express microservices behind an API gateway
- **Data:** MongoDB Atlas (per service) + Redis (sessions, histories, caches)
- **Auth:** Supabase Auth (Google OAuth) with Redis-backed HTTP-only sessions
- **AI:** LangChain + Groq (chat/coding/search), Google Gemini (vision), optional Tavily web search

---

## Architecture

```
Browser (React, :5173)
        │
        ▼
Gateway (:8000) ── auth check (Redis session cookie)
        │
        ├── /auth   → Auth service  (:8001) → Supabase + MongoDB
        ├── /chat   → Chat service  (:8002) → MongoDB
        ├── /agent  → Agent service (:8003) → LLMs + MongoDB
        └── /me     → current user
                          │
                     Redis (:6379)
```

| Service | Port | Responsibility |
|---|---|---|
| Frontend | 5173 | UI, auth flow, streaming client |
| Gateway | 8000 | CORS, cookies, auth middleware, proxying, SSE passthrough |
| Auth | 8001 | Supabase token verification, user upsert, Redis sessions |
| Chat | 8002 | Conversations and messages, ownership enforcement |
| Agent | 8003 | Routing, LLM generation, streaming, memory |

---

## Features

- Google OAuth login with HTTP-only session cookies
- Streaming (SSE) assistant responses with stop/regenerate support
- Conversation sidebar with persistence and auto-generated titles
- Multi-agent routing: `chat`, `coding`, `search` (vision/pdf/ppt reserved)
- Long-term memory: rolling summaries, per-conversation history, durable user facts
- Markdown rendering with GFM tables and syntax-highlighted code blocks
- Memory management panel (create, edit, delete, clear)
- Rate limiting and graceful Redis degradation

---

## Repository layout

```
.
├── backend/
│   ├── docker-compose.yml        # Redis
│   ├── shared/                   # shared Redis client, key builders, helpers
│   ├── gateway/                  # API gateway (port 8000)
│   └── services/
│       ├── auth/                 # auth service (port 8001)
│       ├── chat/                 # chat service (port 8002)
│       └── agent/                # agent service (port 8003)
└── frontend/                     # React SPA (port 5173)
```

---

## Getting started

### Prerequisites

- Node.js 20+
- Docker (for Redis) or a local Redis instance
- MongoDB Atlas connection strings
- A Supabase project with Google OAuth enabled
- API keys for Groq (and optionally Google Gemini / Tavily)

### 1. Start Redis

```bash
cd backend
docker compose up -d
```

### 2. Configure environment files

Create these files (they are gitignored):

**`backend/gateway/.env`**

```env
PORT=8000
AUTH_SERVICE=http://localhost:8001
CHAT_SERVICE=http://localhost:8002
AGENT_SERVICE=http://localhost:8003
FRONTEND_URL=http://localhost:5173
REDIS_URL=redis://localhost:6379
```

**`backend/services/auth/.env`**

```env
PORT=8001
MONGODB_URL=<auth-mongodb-uri>
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_PUBLISHABLE_KEY=<supabase-publishable-key>
REDIS_URL=redis://localhost:6379
```

**`backend/services/chat/.env`**

```env
PORT=8002
MONGODB_URL=<chat-mongodb-uri>
REDIS_URL=redis://localhost:6379
```

**`backend/services/agent/.env`**

```env
PORT=8003
MONGODB_URL=<agent-mongodb-uri>
CHAT_SERVICE=http://localhost:8002
REDIS_URL=redis://localhost:6379
GROQ_API_KEY=<groq-api-key>
GOOGLE_API_KEY=<google-api-key>
GEMINI_MODEL=gemini-3.8-flash
# Optional
TAVILY_API_KEY=<tavily-api-key>
```

**`frontend/.env`**

```env
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<supabase-publishable-key>
```

### 3. Install dependencies

```bash
cd backend/gateway && npm install
cd ../services/auth && npm install
cd ../chat && npm install
cd ../agent && npm install
cd ../../../frontend && npm install
```

### 4. Run everything

```bash
# terminal 1
cd backend/gateway && npm run dev

# terminal 2
cd backend/services/auth && npm run dev

# terminal 3
cd backend/services/chat && npm run dev

# terminal 4
cd backend/services/agent && npm run dev

# terminal 5
cd frontend && npm run dev
```

Open <http://localhost:5173>.

> Google OAuth redirects back to `window.location.origin`, so add `http://localhost:5173` to your Supabase project's redirect URLs.

---

## Deployment

The repo ships with production entry points and container builds.

### Option A — Docker Compose (single host / VPS)

1. Create the real env files from the templates:

   ```bash
   cp backend/gateway/.env.example backend/gateway/.env
   cp backend/services/auth/.env.example backend/services/auth/.env
   cp backend/services/chat/.env.example backend/services/chat/.env
   cp backend/services/agent/.env.example backend/services/agent/.env
   cp frontend/.env.example frontend/.env
   ```

2. Fill in MongoDB, Supabase, Redis and LLM credentials. Set `NODE_ENV=production`,
   and point `FRONTEND_URL` at the public frontend URL.

3. Build and start:

   ```bash
   VITE_API_URL=https://api.your-domain.com \
   VITE_SUPABASE_URL=https://<ref>.supabase.co \
   VITE_SUPABASE_PUBLISHABLE_KEY=<key> \
   docker compose -f docker-compose.prod.yml up -d --build
   ```

   Frontend: `http://<host>:8080` · Gateway: `http://<host>:8000`

### Option B — Vercel (one project, all services)

The root `vercel.json` deploys the frontend, gateway, auth, chat and agent as
[Vercel Services](https://vercel.com/docs/services) in a single project:

- Public rewrites send `/auth/*`, `/chat/*`, `/agent/*` and `/me` to the
  `gateway` service; every other path goes to the `frontend` Vite app.
- Auth, chat and agent are private services reached through service bindings,
  which inject `AUTH_SERVICE_URL`, `CHAT_SERVICE_URL` and `AGENT_SERVICE_URL`
  automatically (the gateway and agent code reads these when present).
- Because the API is served from the same origin as the frontend, the frontend
  calls relative URLs on deployed hosts and the session cookie stays
  first-party. Do **not** set `VITE_API_URL` on Vercel.

Steps:

1. Push the repo to GitHub and import it at
   [vercel.com/new](https://vercel.com/new) with the repository root as the
   project root. Vercel reads `vercel.json` and detects the five services.
2. Connect a Redis store from the Vercel Marketplace, e.g. **Upstash for
   Redis** (free tier). It injects `REDIS_URL` into Production, Preview and
   Development automatically.
3. Add the following environment variables to the Vercel project (Production
   and Preview as needed):

   | Variable | Used by | Notes |
   |---|---|---|
   | `NODE_ENV` | all | `production` (sets `Secure; SameSite=None` cookies) |
   | `REDIS_URL` | gateway, auth, chat, agent | Injected by the Upstash integration (`rediss://...`) |
   | `FRONTEND_URL` | gateway | Your Vercel URL, e.g. `https://<project>.vercel.app` |
   | `AUTH_MONGODB_URL` | auth | Auth database URI (`MONGODB_URL` works as fallback) |
   | `CHAT_MONGODB_URL` | chat | Chat database URI (`MONGODB_URL` works as fallback) |
   | `AGENT_MONGODB_URL` | agent | Agent database URI (`MONGODB_URL` works as fallback) |
   | `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | auth | Supabase project URL and publishable key |
   | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | frontend | Baked in at build time |
   | `GROQ_API_KEY`, `GOOGLE_API_KEY`, `GEMINI_MODEL` | agent | LLM providers |
   | `TAVILY_API_KEY` | agent | Optional web search |

   Do not set `AUTH_SERVICE`, `CHAT_SERVICE`, `AGENT_SERVICE` or `CHAT_SERVICE`
   for Vercel — the service bindings provide the private `*_URL` values.
4. In Supabase, add `https://<project>.vercel.app` (and any custom domain) to
   **Authentication → URL Configuration → Redirect URLs**.
5. In MongoDB Atlas, allow connections from Vercel (e.g. `0.0.0.0/0` for a
   quick start, or restrict to your deployment egress).
6. Deploy. Agent routes run as Vercel Functions with a 300s max duration, and
   post-response summary/memory work is kept alive with `waitUntil`.

Local verification without a Vercel login:

```bash
npx vercel@latest dev --local
```

### Option C — Managed platforms (Render / Railway / Fly.io + Vercel)

Deploy the four backend services as separate Node web services, then the
frontend as a static site.

| Service | Root directory | Build | Start |
|---|---|---|---|
| Gateway | `backend/gateway` | `npm install` | `npm start` |
| Auth | `backend/services/auth` | `npm install` | `npm start` |
| Chat | `backend/services/chat` | `npm install` | `npm start` |
| Agent | `backend/services/agent` | `npm install` | `npm start` |
| Frontend | `frontend` | `npm run build` | static `dist/` |

Checklist:

- **Runtime:** Node 20+
- **Gateway env:** `AUTH_SERVICE`, `CHAT_SERVICE`, `AGENT_SERVICE` = public URLs
  of the deployed services; `FRONTEND_URL` = deployed frontend origin;
  `REDIS_URL`; `NODE_ENV=production`
- **Auth/Chat/Agent env:** each service's own `MONGODB_URL`, `REDIS_URL`,
  `FRONTEND_URL` (CORS), plus the provider keys for the agent
- **Redis:** use a managed instance (e.g. Upstash) with `rediss://` for TLS
- **MongoDB Atlas:** allow your platform's outbound IPs (or `0.0.0.0/0`)
- **Supabase:** add the deployed frontend URL to *Authentication → URL
  Configuration → Redirect URLs*
- **Frontend env:** `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and
  `VITE_API_URL` pointing at the deployed gateway. Vite bakes env values at
  build time, so rebuild after changing them. (For the single-project Vercel
  Services option above, leave `VITE_API_URL` unset so the app uses
  same-origin `/auth`, `/chat`, `/agent` and `/me` routes.)
- **Cookies across domains:** the auth service already sets
  `SameSite=None; Secure` when `NODE_ENV=production`, and the gateway only
  allows the exact `FRONTEND_URL` origin. HTTPS is required.

`frontend/vercel.json` provides the SPA rewrite for deploying only the frontend
as a standalone Vercel project; the root `vercel.json` is used for the
single-project Services deployment. The Docker image uses nginx with the same
fallback and a `/healthz` endpoint.

### Health checks

Every backend service answers `GET /` with JSON; use that as the platform
health-check path.

---

## API overview

### Gateway

| Method | Route | Description |
|---|---|---|
| GET | `/` | Health check |
| GET | `/me` | Current session user |
| ALL | `/auth/*` | Public auth proxy |
| ALL | `/chat/*` | Authenticated chat proxy |
| ALL | `/agent/*` | Authenticated agent proxy (SSE) |

### Auth

| Method | Route | Description |
|---|---|---|
| POST | `/auth/login` | Verify Supabase token, create session |
| POST | `/auth/logout` | Delete session and clear cookie |

### Chat

| Method | Route | Description |
|---|---|---|
| POST | `/chat/conversation` | Create conversation |
| GET | `/chat/getconversation` | List conversations |
| GET | `/chat/conversation/:id` | Get one conversation |
| PUT | `/chat/conversation` | Rename conversation |
| POST | `/chat/savemessage` | Save a message |
| GET | `/chat/message` | Get messages (paginated) |
| DELETE | `/chat/message/:id` | Delete a message |
| DELETE | `/chat/message` | Clear a conversation |

### Agent

| Method | Route | Description |
|---|---|---|
| POST | `/agent` | One-shot answer |
| POST | `/agent/stream` | SSE stream: `meta`, `token`, `done`, `error` |
| GET/POST | `/agent/memories` | List / create memories |
| PUT/DELETE | `/agent/memories/:id` | Update / delete a memory |
| DELETE | `/agent/memories` | Delete all memories |
| GET | `/agent/memory/metadata` | Conversation memory metadata |
| DELETE | `/agent/memory/conversation/:id` | Clear derived memory |

---

## Memory system

- **Short-term history** — Redis list per user + conversation (60 messages, 7-day TTL)
- **Rolling summary** — MongoDB + Redis cache, refreshed every ~16 messages
- **Long-term memories** — MongoDB with `preference | project | stack | goal | workflow | fact` types, importance scoring, TTL and deduplication
- **Extraction** — intent-based or every N user turns; sensitive credentials are rejected
- **Degradation** — Redis failures fall back to MongoDB / Chat service instead of failing requests

---

## Tests

The agent service has a `node:test` suite:

```bash
cd backend/services/agent
npm test
```

Covers routing, prompt building, history, memory CRUD/retrieval, summaries and extraction.

---

## Notes

- `.env` files, `node_modules` and build output are gitignored — never commit secrets.
- The `vision`, `pdf` and `ppt` agents are placeholders and currently fall back to `chat`.
- The model selector in the UI is presentational; the backend chooses models per agent.
