# InterviewRadar — Layer-by-Layer Workflow

This document summarizes how **InterviewRadar** works from top to bottom across every architectural layer, including both **Cloud/Production mode** (Supabase, Claude, Upstash Redis, S3) and **Local Demo mode** (automatic fallback when `.env` credentials are not set).

---

## High-Level System Flow

```text
Browser (React + Vite on :5173)
   │  axios /api/v1/*  (Vite proxy in dev → :3001)
   ▼
Express API Server (backend/src/index.js on :3001)
   ├── Security & Logging: helmet, cors, morgan, rateLimit
   ├── Auth Middleware: authenticate (Supabase JWT or localStore token)
   ├── Route Handlers: /auth, /questions, /sessions, /users, /admin
   └── Services Layer:
         ├── AI Service       (Anthropic Claude Sonnet ↔ heuristic fallback)
         ├── Cache Service    (Upstash Redis REST ↔ in-memory Map fallback)
         ├── Queue Service    (BullMQ over TCP REDIS_URL ↔ no-op fallback)
         └── Storage Service  (AWS S3 pre-signed transcripts ↔ null fallback)
   │
   ▼
Data Layer
   ├── Production: Supabase Postgres (RLS, triggers, views, migrations 001–003)
   └── Local Demo: backend/.local-data.json (via backend/src/db/localStore.js)

Background Workers (workers/index.js — separate process)
   ├── scrape_reddit      → workers/reddit.js    (Reddit OAuth → AI validate & dedup → Postgres)
   ├── scrape_glassdoor   → workers/glassdoor.js (Puppeteer → AI validate & dedup → Postgres)
   └── validate_questions → workers/validator.js (Re-validates flagged questions on flag_count >= 3)
```

---

## Layer 1: Presentation Layer (`frontend/`)

- **Boot & Routing:** `frontend/index.html` loads `frontend/src/main.jsx`, which mounts `App.jsx` inside `BrowserRouter`.
- **Auth Guard:** `PrivateRoute` in `App.jsx` checks `useStore((s) => s.token)`. Unauthenticated users are redirected to `/` (`LandingView`).
- **State Management (`frontend/src/store.js`):** Zustand store persisted to `localStorage` under key `ir-store`, holding `user`, `token`, `prefs` (`role`, `domain`, `company`, `difficulty`), `activeSession`, and `sessions`.
- **Views:**
  1. `LandingView.jsx` (`/`): Login, registration, or one-click **Try demo account** (`demo@interviewradar.dev`).
  2. `OnboardingView.jsx` (`/onboarding`): 3-step wizard (Role → Domain & Company → Difficulty) that saves to Zustand and `PATCH /api/v1/users/me`.
  3. `DashboardView.jsx` (`/dashboard`): Fetches `GET /api/v1/users/me/dashboard` and `GET /api/v1/sessions` in parallel to render stat cards, Recharts `AreaChart` (score trend), Recharts `RadarChart` (category performance), and clickable session history.
  4. `SessionSetupView.jsx` (`/session/new`): Configures interview parameters and calls `POST /api/v1/sessions`, then navigates to `/session/:id`.
  5. `InterviewView.jsx` (`/session/:id`): Loads session + 6 questions via `GET /api/v1/sessions/:id`, runs a live elapsed timer, supports **Hint** toggling and **Flag** (`POST /api/v1/questions/:id/flag`), submits answers via `POST /api/v1/sessions/:id/answer`, displays the 4-dimension rubric breakdown, and routes to `/results/:id` when `session_complete` is `true`.
  6. `ResultsView.jsx` (`/results/:id`): Displays overall `ScoreCircle`, session duration/metadata, average rubric dimension bars, and per-question feedback cards.

---

## Layer 2: API Transport & Proxy Layer (`frontend/src/api/client.js` & `vite.config.js`)

- **Axios Client (`client.js`):** Configured with `baseURL: '/api/v1'`.
  - **Request Interceptor:** Reads `useStore.getState().token` and injects `Authorization: Bearer <token>`.
  - **Response Interceptor:** Automatically calls `useStore.getState().logout()` on any `401` response.
- **Dev Proxy (`vite.config.js`):** Forwards `/api/*` requests from `:5173` to `http://localhost:3001` so browser requests remain same-origin in development.

---

## Layer 3: Express API & Middleware Layer (`backend/src/`)

- **Entrypoint (`backend/src/index.js`):**
  1. Loads `.env` via `dotenv/config`.
  2. Applies `helmet()`, `cors()` (allowing `FRONTEND_URL`), `express.json({ limit: '2mb' })`, and `morgan` HTTP logging piped to `logger.js`.
  3. Exposes `GET /health` returning `{ status: 'ok', mode: 'local' | 'supabase', ts }`.
  4. Mounts `/api/v1` router:
     - `/auth` → `authLimiter` (10 req/min) → `routes/auth.js`
     - `/questions`, `/sessions`, `/users` → `apiLimiter` (60 req/min/user) → `authenticate` → route handler
     - `/admin` → `apiLimiter` → `authenticate` → `requireAdmin` (inside `admin.js`) → route handler
  5. Global error handler logs stack traces and returns `{ error }` with `err.status ?? 500`.

---

## Layer 4: Domain & External Services Layer (`backend/src/services/` & `lib/`)

- **AI Service (`services/ai.js`):**
  - If `ANTHROPIC_API_KEY` is configured: calls `claude-sonnet-4-6` for `generateInterviewQuestions`, `validateQuestion`, `evaluateAnswer`, and `deduplicateQuestion`.
  - If missing/placeholder: uses deterministic category-aware local generators (`buildFallbackQuestions`, `buildFallbackEvaluation`) so full sessions work offline.
- **Cache Service (`services/cache.js`):**
  - Caches question pools (`questions:{role}:{domain}:{difficulty}`, 6-hour TTL) and daily scrape counters in Upstash Redis REST, falling back to an in-memory `Map` when Upstash is unconfigured.
- **Queue Service (`services/queue.js`):**
  - Parses TCP `REDIS_URL` for BullMQ queues (`scrape_reddit`, `scrape_twitter`, `scrape_glassdoor`, `validate_questions`). Safely no-ops if `REDIS_URL` is absent.
- **Storage Service (`services/storage.js`):**
  - Uploads completed session JSON transcripts to AWS S3 (`sessions/{userId}/{sessionId}.json`) and generates 1-hour pre-signed URLs. Returns `null` when AWS credentials are unconfigured.
- **Freshness & Ranking (`lib/freshness.js`):**
  - Computes exponential decay `round(100 * exp(-0.03 * days_since_scraped))` (~50% at 23 days) and weights question difficulty against the user's historical average score.

---

## Layer 5: Persistence Layer (`backend/src/db/` & `supabase/migrations/`)

- **Auto-Detection (`db/supabase.js`):** Sets `isLocalMode = true` if `SUPABASE_URL` or `SUPABASE_SERVICE_KEY` is missing or still has template placeholders.
- **Production Mode (Supabase Postgres):**
  - `001_initial_schema.sql`: Defines `users`, `questions`, `sessions`, `evaluations` (with generated `total_score`), `question_flags`, RLS policies, `update_freshness_scores()`, and `user_dashboard_stats`.
  - `002_indexes_and_triggers.sql`: Adds composite/partial indexes, `user_category_scores` view, and `on_session_completed` trigger (`update_user_streak()`).
  - `003_session_questions.sql`: Adds `sessions.questions` (`jsonb`) and evaluation detail columns (`question_text`, `question_category`, `question_difficulty`, `strength`, `improvements`, `follow_up`).
- **Local Demo Mode (`db/localStore.js`):**
  - Persists `users`, `sessions`, `evaluations`, `questions` (8 pre-seeded), and active `tokens` in `backend/.local-data.json`, seeded with `demo@interviewradar.dev` / `demo1234`.

---

## Layer 6: Background Workers & Maintenance Scripts (`workers/` & `scripts/`)

- **Worker Runner (`workers/index.js`):** Connects to `REDIS_URL` via BullMQ and runs 3 workers (`scrape_reddit` concurrency 1 + rate limit, `scrape_glassdoor` concurrency 1, `validate_questions` concurrency 3).
- **Scrapers (`workers/reddit.js`, `workers/glassdoor.js`):** Fetch recent interview posts, extract candidate questions, validate & deduplicate via `ai.js`, infer company/role tags, and insert into `questions`.
- **Re-validator (`workers/validator.js`):** Triggered when a question reaches `flag_count === 3`; deactivates invalid questions (`is_active = false`) or resets `flag_count = 0` if valid.
- **Cron Scripts (`scripts/seed.js`, `scripts/update-freshness.js`):** Seed 30 sample questions or recalculate `freshness_score` nightly and deactivate questions with score `< 5`.
