# InterviewRadar

> AI-powered mock interview preparation — fresh questions scraped daily, evaluated by Claude, scored with a rubric.

> **Documentation:**
> - [WORKFLOW.md](./WORKFLOW.md) — Summarized layer-by-layer working of the project (Frontend, API, Services, Database, Workers).
> - [FILE_ARCHITECTURE.md](./FILE_ARCHITECTURE.md) — File-by-file summary and end-to-end execution traces from entrypoint to completion.
> - [FILE_DETAILS.md](./FILE_DETAILS.md) — Detailed reference for every file, its exports, internal functions, connections, and error handling.

---

## Table of Contents

1. [Overview](#overview)
2. [Architecture](#architecture)
3. [Tech Stack](#tech-stack)
4. [Project Structure](#project-structure)
5. [Getting Started](#getting-started)
6. [Environment Variables](#environment-variables)
7. [Database Schema](#database-schema)
8. [API Reference](#api-reference)
9. [Question Freshness System](#question-freshness-system)
10. [AI Evaluation Rubric](#ai-evaluation-rubric)
11. [Scraper Workers](#scraper-workers)
12. [Deployment](#deployment)
13. [Roadmap](#roadmap)

---

## Overview

InterviewRadar solves one problem: **stale prep material**.

Most interview prep sites serve the same questions for years. InterviewRadar scrapes Reddit (`r/cscareerquestions`, `r/ExperiencedDevs`), Glassdoor, and Blind daily, validates candidates through Claude AI, and assigns a **freshness score** that decays over time using an exponential function. Users get a real-time dashboard showing how "hot" each question is, then practice with a full AI-interviewer experience — scored on four rubric dimensions with actionable feedback.

**Core MVP features:**
- ✅ Auth via Supabase (email/password)
- ✅ Role × Domain × Company × Difficulty targeting
- ✅ 6-question AI-generated interview sessions (Claude Sonnet)
- ✅ Rubric-based evaluation: Correctness, Clarity, Edge Cases, Reasoning
- ✅ Freshness scoring with exponential decay
- ✅ Session history + score trend dashboard
- ✅ Question flagging → automated re-validation pipeline
- ✅ Session transcript upload to S3

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         CLIENT (React)                           │
│  Landing → Onboarding → Dashboard → Session Setup → Interview   │
│                            │ Recharts dashboard                  │
└────────────────────────────┼────────────────────────────────────┘
                             │ HTTPS (Vercel CDN)
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│                      API (Express / Railway)                     │
│  /auth  /questions  /sessions  /users  /admin                   │
│   ├── JWT auth middleware                                        │
│   ├── Rate limiter (express-rate-limit)                          │
│   ├── Claude AI service  ──────────────────────► Anthropic API  │
│   ├── Cache service      ──────────────────────► Upstash Redis  │
│   └── Storage service    ──────────────────────► AWS S3         │
└────────────────────────────┬────────────────────────────────────┘
                             │
                ┌────────────┴────────────┐
                ▼                         ▼
┌──────────────────────┐    ┌──────────────────────────────────────┐
│   Supabase (Postgres) │    │      BullMQ Workers (Railway)        │
│  users               │    │  scrape_reddit     (Reddit API)      │
│  questions           │    │  scrape_glassdoor  (Puppeteer)       │
│  sessions            │    │  validate_questions (Claude AI)      │
│  evaluations         │    └──────────────────────────────────────┘
│  question_flags      │
│  RLS policies        │
└──────────────────────┘
```

---

## Tech Stack

| Layer       | Technology                          | Reason                                      |
|-------------|-------------------------------------|---------------------------------------------|
| Frontend    | React 18 + Vite + Tailwind CSS      | Fast HMR, utility-first styling             |
| Routing     | React Router v6                     | File-based mental model, nested routes      |
| State       | Zustand + `persist` middleware      | Minimal boilerplate, localStorage sync      |
| Charts      | Recharts                            | Composable, responsive                      |
| Backend     | Node.js + Express                   | Lightweight, good ecosystem                 |
| Auth        | Supabase Auth (JWT)                 | Built-in email auth, RLS integration        |
| Database    | Supabase (Postgres)                 | Row-level security, real-time, free tier    |
| Cache       | Upstash Redis (REST)                | Serverless-friendly, question pool cache    |
| Queue       | BullMQ + Upstash Redis              | Reliable job processing, retry logic        |
| AI          | Anthropic Claude Sonnet             | Question generation + answer evaluation     |
| Storage     | AWS S3                              | Session transcript storage (JSON)           |
| Scraping    | Reddit API + Puppeteer              | Primary sources for fresh questions         |
| CI/CD       | GitHub Actions                      | Lint → Build → Deploy pipeline              |
| Hosting     | Vercel (frontend) + Railway (API)   | Zero-config deploys                         |

---

## Project Structure

```
interviewradar/
├── .github/
│   └── workflows/
│       └── ci.yml                  # CI/CD pipeline
├── frontend/
│   ├── src/
│   │   ├── api/
│   │   │   └── client.js           # Axios API client + interceptors
│   │   ├── components/
│   │   │   └── index.jsx           # Badge, DimBar, ScoreCircle, NavBar, etc.
│   │   ├── lib/
│   │   │   ├── supabase.js         # Optional guarded Supabase client
│   │   │   └── utils.js            # Freshness, scoring helpers, constants
│   │   ├── views/
│   │   │   ├── LandingView.jsx     # Auth (login / register / demo account)
│   │   │   ├── OnboardingView.jsx  # 3-step wizard (saves to store + PATCH /users/me)
│   │   │   ├── DashboardView.jsx   # Stats, trend chart, category radar, history
│   │   │   ├── SessionSetupView.jsx# Configure interview params
│   │   │   ├── InterviewView.jsx   # Active interview + evaluation
│   │   │   └── ResultsView.jsx     # Post-session breakdown
│   │   ├── App.jsx                 # Route definitions
│   │   ├── store.js                # Zustand global state
│   │   ├── main.jsx                # React entry point
│   │   └── index.css               # Tailwind + global styles
│   ├── index.html
│   ├── tailwind.config.js
│   ├── vite.config.js
│   └── package.json
├── backend/
│   └── src/
│       ├── db/
│       │   ├── localStore.js       # JSON-backed local demo store (no external DB needed)
│       │   └── supabase.js         # Supabase service-role client (auto-switches to local mode)
│       ├── lib/
│       │   ├── freshness.js        # Exponential decay scoring + ranking
│       │   └── logger.js           # Structured JSON logger
│       ├── middleware/
│       │   ├── auth.js             # JWT / local token verification + admin guard
│       │   └── rateLimit.js        # Per-user & public auth rate limits
│       ├── routes/
│       │   ├── auth.js             # POST /auth/login, /auth/register
│       │   ├── questions.js        # GET /questions, POST /questions/:id/flag
│       │   ├── sessions.js         # CRUD /sessions + POST /sessions/:id/answer
│       │   ├── users.js            # GET/PATCH /users/me, GET /users/me/dashboard
│       │   └── admin.js            # Admin-only: trigger scraper, stats, delete
│       ├── services/
│       │   ├── ai.js               # Claude (with local heuristic fallback)
│       │   ├── cache.js            # Upstash Redis (with in-memory Map fallback)
│       │   ├── queue.js            # BullMQ queue definitions + dispatch helpers
│       │   └── storage.js          # S3: upload + pre-sign transcript URLs
│       └── index.js                # Express app + middleware stack
├── workers/
│   ├── glassdoor.js                # Puppeteer Glassdoor scraper
│   ├── reddit.js                   # Reddit API scraper
│   ├── validator.js                # Re-validation for flagged questions
│   └── index.js                    # BullMQ worker runner (all queues)
├── scripts/
│   ├── seed.js                     # Seed 30 sample questions into Supabase
│   └── update-freshness.js         # Nightly freshness decay cron script
├── supabase/
│   └── migrations/
│       ├── 001_initial_schema.sql      # Tables, RLS, indexes, seed data
│       ├── 002_indexes_and_triggers.sql# Composite indexes, category view, streak trigger
│       └── 003_session_questions.sql   # Session questions + evaluation detail columns
├── .env.example
├── .gitignore
├── package.json                    # Root workspace
├── README.md
├── WORKFLOW.md
└── FILE_ARCHITECTURE.md
```

---

## Getting Started

### Prerequisites

- Node.js ≥ 20
- **Local Demo Mode (Zero Setup):** Works out of the box with no `.env` file using an automatic local JSON store (`backend/.local-data.json`), in-memory cache, and heuristic AI evaluator.
- **Production / Cloud Mode (Optional):**
  - A [Supabase](https://supabase.com) project
  - An [Anthropic](https://console.anthropic.com) API key
  - An [Upstash](https://upstash.com) Redis database (REST URL for cache + TCP `REDIS_URL` for BullMQ workers)
  - An AWS S3 bucket (or compatible: Cloudflare R2, MinIO)
  - Reddit API credentials (free)

### 1. Clone & install

```bash
git clone https://github.com/your-org/interviewradar.git
cd interviewradar
npm install          # installs all workspace dependencies
```

### 2. Configure environment

```bash
cp .env.example .env
# Fill in all values — see Environment Variables section below
```

### 3. Apply database migrations

```bash
# Install Supabase CLI if needed: npm install -g supabase
supabase login
supabase link --project-ref <your-project-ref>
supabase db push
```

### 4. Start the application (one command)

You can run the merged app in either mode with a single command from the root `interviewradar/` folder:

```bash
# Option A: Single merged server (builds frontend + serves UI & API together on port 3001)
npm start

# Option B: Development mode with Vite HMR (runs frontend :5173 + backend :3001 simultaneously)
npm run dev

# Optional: In a separate terminal, start the background scraper/validation workers (requires REDIS_URL)
npm run worker --workspace=backend
```

### 5. Open the app

- If using **`npm start`** (merged server): open [http://localhost:3001](http://localhost:3001)
- If using **`npm run dev`** (HMR dev mode): open [http://localhost:5173](http://localhost:5173)

Create an account and complete onboarding — or click **Try demo account** (`demo@interviewradar.dev` / `demo1234`) when running in local demo mode.

---

## Environment Variables

Copy `.env.example` to `.env` and fill in each value:

| Variable                      | Description                                         |
|-------------------------------|-----------------------------------------------------|
| `ANTHROPIC_API_KEY`           | Your Anthropic API key (`sk-ant-...`)               |
| `SUPABASE_URL`                | Supabase project URL                                |
| `SUPABASE_ANON_KEY`           | Safe for frontend (Vite prefix: `VITE_`)            |
| `SUPABASE_SERVICE_KEY`        | Full access — backend only, never expose            |
| `UPSTASH_REDIS_REST_URL`      | Upstash Redis REST URL                              |
| `UPSTASH_REDIS_REST_TOKEN`    | Upstash Redis token                                 |
| `AWS_ACCESS_KEY_ID`           | AWS credentials for S3                              |
| `AWS_SECRET_ACCESS_KEY`       | AWS credentials for S3                              |
| `AWS_REGION`                  | e.g. `ap-south-1`                                  |
| `S3_BUCKET_NAME`              | Bucket for session transcripts                      |
| `REDDIT_CLIENT_ID`            | Reddit app client ID                                |
| `REDDIT_CLIENT_SECRET`        | Reddit app client secret                            |
| `REDDIT_USER_AGENT`           | e.g. `InterviewRadar/1.0 by u/yourhandle`           |
| `NODE_ENV`                    | `development` or `production`                       |
| `PORT`                        | API server port (default `3001`)                    |
| `FRONTEND_URL`                | Frontend origin for CORS (e.g. `http://localhost:5173`) |

**Frontend** variables must be prefixed with `VITE_` so Vite injects them at build time:
```
VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...
VITE_API_BASE_URL=http://localhost:3001
```

---

## Database Schema

### `users`
Extends Supabase `auth.users`. Stores display name and interview preferences.

### `questions`
Core question bank. Key fields:
- `text` — the question (full-text indexed with `pg_trgm`)
- `category` — `DSA | System Design | Behavioral | SQL | Product | ML`
- `target_role` — `text[]`, e.g. `{SDE, SDE-2}`
- `company_tags` — `text[]`, e.g. `{Google, Meta}`
- `scraped_at` — timestamp used to compute `freshness_score`
- `freshness_score` — 0–100, updated nightly by `update_freshness_scores()`
- `flag_count` — incremented per user flag; question deactivated at 5

### `sessions`
One row per mock interview. Linked to `users`. Stores `overall_score` on completion and a pre-signed `transcript_url` pointing to S3.

### `evaluations`
One row per question answered in a session. Stores four dimension scores (correct, clarity, edge_cases, reasoning). A generated column `total_score` sums them.

### `question_flags`
One flag per (user, question) pair — prevents spam. Triggers re-validation job at `flag_count = 3`.

---

## API Reference

All endpoints are prefixed `/api/v1`. Authenticated routes require `Authorization: Bearer <token>`.

### Auth

| Method | Path              | Body                             | Response                    |
|--------|-------------------|----------------------------------|-----------------------------|
| POST   | `/auth/login`     | `{ email, password }`            | `{ access_token, user, is_new }` |
| POST   | `/auth/register`  | `{ email, password, display_name }` | `{ access_token, user, is_new }` |

### Questions

| Method | Path                     | Query / Body                     | Response                    |
|--------|--------------------------|----------------------------------|-----------------------------|
| GET    | `/questions`             | `role, domain, difficulty, company, page` | `{ questions[], source }` |
| POST   | `/questions/:id/flag`    | —                                | `{ success, flag_count }`   |

### Sessions

| Method | Path                        | Body / Query                     | Response                    |
|--------|-----------------------------|----------------------------------|-----------------------------|
| POST   | `/sessions`                 | `{ role, domain, difficulty, company }` | `{ session_id, questions[] }` |
| GET    | `/sessions`                 | `page`                           | `{ sessions[] }`            |
| GET    | `/sessions/:id`             | —                                | `{ session, evaluations[], current_question_index }` |
| POST   | `/sessions/:id/answer`      | `{ question_id, answer, question_text, ... }` | `{ evaluation, session_complete, session_summary }` |

### Users

| Method | Path                   | Body                          | Response              |
|--------|------------------------|-------------------------------|-----------------------|
| GET    | `/users/me`            | —                             | User profile object   |
| PATCH  | `/users/me`            | `{ display_name, target_role, ... }` | Updated profile |
| GET    | `/users/me/dashboard`  | —                             | `{ avg_score, session_count, streak, score_trend[], category_scores[] }` |

### Admin *(requires `role: admin` in user metadata)*

| Method | Path                         | Body                          | Response              |
|--------|------------------------------|-------------------------------|-----------------------|
| POST   | `/admin/scraper/trigger`     | `{ role, domain, company, sources[] }` | `{ jobs[] }` |
| GET    | `/admin/stats`               | —                             | `{ active_questions, total_sessions, total_users }` |
| DELETE | `/admin/questions/:id`       | —                             | `{ deleted: true }`   |

---

## Question Freshness System

Freshness is computed with **exponential decay**:

```
freshness_score = round(100 × e^(−λ × days_since_scraped))
```

Where `λ = 0.03`, giving:

| Age         | Score |
|-------------|-------|
| Scraped today | ~100 |
| 7 days      | ~81   |
| 14 days     | ~65   |
| 23 days     | ~50   |
| 30 days     | ~41   |
| 60 days     | ~17   |
| 100 days    | ~5    |

A **nightly Postgres function** (`update_freshness_scores`) recomputes scores for all active questions. It can be scheduled with `pg_cron`:

```sql
select cron.schedule(
  'nightly-freshness',
  '0 2 * * *',
  'select update_freshness_scores()'
);
```

Questions are surfaced to users ranked by a **weighted freshness score** that also factors in the user's historical average, giving harder/easier questions to users who need them.

---

## AI Evaluation Rubric

Each answer is scored by Claude on four dimensions:

| Dimension         | Max  | What it measures                                         |
|-------------------|------|----------------------------------------------------------|
| **Correctness**   | 40   | Technical accuracy, completeness, correct algorithm/approach |
| **Clarity**       | 25   | Communication quality, structure, conciseness           |
| **Edge Cases**    | 20   | Boundary conditions, error handling, constraints        |
| **Reasoning**     | 15   | Systematic thinking, trade-off articulation             |
| **Total**         | 100  |                                                          |

Claude also returns:
- `strength` — one specific thing the candidate did well
- `improvements[]` — 2–3 actionable suggestions
- `follow_up` — a contextual probe question (shown in the UI, optional to answer)

---

## Scraper Workers

Workers run as a separate Railway service (`npm run worker --workspace=backend`).

### Reddit Worker
- Authenticates with the Reddit OAuth2 client-credentials flow
- Fetches `/new` from 6 subreddits every scheduled run
- Applies regex patterns to extract question candidates from post text
- Each candidate goes through:
  1. **AI validation** (Claude) — is it a real interview question?
  2. **Deduplication** (Claude) — is it semantically identical to an existing question?
  3. **Insert** — stored with `freshness_score: 98` and inferred metadata

### Glassdoor Worker *(stub — implement with Puppeteer)*
The scaffold is in place. Glassdoor requires headless browser automation; fill in `workers/glassdoor.js` using Puppeteer with stealth plugins.

### Validation Worker
- Triggered automatically when `flag_count` reaches 3 on any question
- Re-validates question text through Claude
- Deactivates if Claude agrees it's invalid; resets `flag_count` if valid

---

## Deployment

### Frontend → Vercel

```bash
cd frontend
npx vercel --prod
```

Set environment variables in the Vercel dashboard (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_API_BASE_URL`).

### API + Workers → Railway

```bash
npm install -g @railway/cli
railway login

# Create two services: one for the API, one for the workers
railway init
railway up --service interviewradar-api     # runs: node backend/src/index.js
railway up --service interviewradar-worker  # runs: node workers/index.js
```

Set all backend environment variables in the Railway dashboard.

### Database → Supabase

```bash
supabase db push                    # applies migrations
# Enable pg_cron for nightly freshness updates:
# Dashboard → Database → Extensions → pg_cron
```

### Full CI/CD via GitHub Actions

Push to `main` → GitHub Actions runs:
1. ESLint on both workspaces
2. Vite production build
3. Deploy frontend to Vercel
4. Deploy API + worker to Railway
5. Push any pending Supabase migrations

Set the following GitHub Secrets:
`VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `RAILWAY_TOKEN`, `SUPABASE_DB_URL`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`

---

## Roadmap

### Phase 2 (next sprint)
- [ ] Twitter/X scraper (trending interview threads)
- [ ] Blind scraper (Puppeteer + stealth)
- [ ] Follow-up question answering in the interview UI
- [ ] Per-category performance radar chart
- [ ] Company-specific question sets ("Google Backend Pack")

### Phase 3
- [ ] Voice interview mode (Web Speech API)
- [ ] Peer mock interviews (WebRTC, 2-player rooms)
- [ ] Spaced repetition — surface weak categories more often
- [ ] Resume upload → personalized question targeting
- [ ] Stripe subscription (free: 3 sessions/week, Pro: unlimited)

### Phase 4
- [ ] Mobile app (React Native / Expo)
- [ ] Slack bot integration (`/interview me`)
- [ ] Recruiter dashboard (track candidate prep progress)

---

## Contributing

1. Fork the repo and create a feature branch: `git checkout -b feat/my-feature`
2. Follow the existing file structure and naming conventions
3. Run `npm run lint` before opening a PR
4. Open a PR against `develop` — we squash-merge to `main` on release

## License

MIT © 2026 InterviewRadar
