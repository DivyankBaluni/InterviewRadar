# InterviewRadar — File-by-File Architecture & Execution Traces

This document explains **what every file in the repository does**, **how files connect to each other**, and **the exact step-by-step execution flow from startup to final completion** — including how errors, edge cases, and fallback paths are handled.

---

## Part 1: Every File & Its Responsibility

### Root & Configuration
| File | Purpose & Responsibility |
|---|---|
| `package.json` | npm workspace root (`frontend`, `backend`). `npm run dev` uses `concurrently` to start Vite (`:5173`) and Express (`:3001`) together. |
| `.env.example` | Template for all external credentials (`ANTHROPIC_API_KEY`, `SUPABASE_*`, `UPSTASH_REDIS_*`, `REDIS_URL`, `AWS_*`, `REDDIT_*`, `PORT`, `FRONTEND_URL`). |
| `railway.toml` | Railway deployment configuration for the backend service. |
| `.github/workflows/ci.yml` | CI pipeline running lint and build checks. |

### Frontend (`frontend/`)
| File | Purpose & Responsibility |
|---|---|
| `frontend/index.html` | HTML shell with `#root` mount point and Google Fonts (`Syne`, `DM Sans`, `JetBrains Mono`). |
| `frontend/vite.config.js` | Vite dev server on `:5173`, `@` path alias → `./src`, and `/api` proxy → `http://localhost:3001`. |
| `frontend/tailwind.config.js` & `postcss.config.js` | Custom `radar-*` color tokens, font families, and Tailwind/PostCSS build config. |
| `frontend/vercel.json` | SPA rewrite rules for production deployment on Vercel. |
| `frontend/src/index.css` | Tailwind base/components/utilities + custom animations (`animate-in`, `score-bar`, `radar-bg`) and badge/button utility classes. |
| `frontend/src/main.jsx` | React entrypoint: mounts `<BrowserRouter><App /></BrowserRouter>` into `#root`. |
| `frontend/src/App.jsx` | Defines all routes (`/`, `/onboarding`, `/dashboard`, `/session/new`, `/session/:id`, `/results/:id`) and `PrivateRoute` auth guard. |
| `frontend/src/store.js` | Zustand global store (`useStore`) persisted to `localStorage` (`ir-store`): `user`, `token`, `prefs`, `activeSession`, `sessions`. |
| `frontend/src/api/client.js` | Axios instance (`/api/v1`) with JWT request interceptor, `401` auto-logout response interceptor, and typed API functions (`login`, `register`, `getQuestions`, `flagQuestion`, `createSession`, `submitAnswer`, `getSession`, `listSessions`, `getDashboard`, `updateProfile`, `triggerScraper`). |
| `frontend/src/lib/supabase.js` | Guarded browser Supabase client (returns `null` if `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` are unset). |
| `frontend/src/lib/utils.js` | Constants (`ROLES`, `COMPANIES`, `DIFFICULTIES`, `CATEGORY_CLASS`) and helpers (`computeFreshness`, `freshnessLabel`, `scoreColor`, `scoreLabel`, `formatDuration`). |
| `frontend/src/components/index.jsx` | Reusable UI components: `FreshnessBadge`, `CategoryBadge`, `DifficultyBadge`, `ScoreCircle`, `DimBar`, `NavBar`, `Spinner`, `EmptyState`, `ProgressBar`. |
| `frontend/src/views/LandingView.jsx` | Login, registration, and "Try demo account" (`demo@interviewradar.dev`) view. |
| `frontend/src/views/OnboardingView.jsx` | 3-step onboarding wizard (Role → Domain & Company → Difficulty) saving to Zustand and `PATCH /users/me`. |
| `frontend/src/views/DashboardView.jsx` | Fetches dashboard stats + session list; renders stat cards, `AreaChart` score trend, `RadarChart` category performance, and clickable session history. |
| `frontend/src/views/SessionSetupView.jsx` | Pre-filled from `prefs`; calls `POST /sessions` and navigates to `/session/:id`. |
| `frontend/src/views/InterviewView.jsx` | Runs the live Q&A loop: loads session & questions, tracks elapsed timer, toggles hints, flags questions, submits answers, renders evaluation rubric, and navigates to `/results/:id` when `session_complete` is `true`. |
| `frontend/src/views/ResultsView.jsx` | Loads completed session via `GET /sessions/:id`; renders `ScoreCircle`, metadata/duration, average 4-dimension `DimBar`s, and per-question feedback cards. |

### Backend (`backend/src/`)
| File | Purpose & Responsibility |
|---|---|
| `backend/src/index.js` | Express entrypoint: loads `dotenv`, attaches `helmet`, `cors`, `express.json`, `morgan`, `/health`, `/api/v1` sub-routers, global error handler, and `app.listen(PORT)`. |
| `backend/src/db/supabase.js` | Detects whether Supabase env vars are configured (`isLocalMode`). Exports `supabase` client or `null`. |
| `backend/src/db/localStore.js` | JSON-file-backed (`backend/.local-data.json`) local store for `users`, `sessions`, `evaluations`, `questions`, and `tokens` when `isLocalMode` is `true`. |
| `backend/src/middleware/auth.js` | `authenticate` (verifies Bearer token via `localStore` or `supabase.auth.getUser`) and `requireAdmin` (checks `user_metadata.role === 'admin'`). |
| `backend/src/middleware/rateLimit.js` | `authLimiter` (10 req/min on `/auth`) and `apiLimiter` (60 req/min per `req.user.id` on protected routes). |
| `backend/src/routes/auth.js` | `POST /login` and `POST /register` (Zod validation, Supabase Auth or `localStore`, handles `requires_confirmation`). |
| `backend/src/routes/users.js` | `GET /me`, `PATCH /me` (profile preferences), and `GET /me/dashboard` (avg score, streak, score trend, category scores). |
| `backend/src/routes/questions.js` | `GET /questions` (cache-first + freshness ranking) and `POST /questions/:id/flag` (increments `flag_count`, auto-deactivates at 5, queues AI re-validation at 3). |
| `backend/src/routes/sessions.js` | `POST /sessions` (generates & persists 6 questions), `POST /sessions/:id/answer` (evaluates answer, persists evaluation, completes session & uploads S3 transcript on last question), `GET /sessions/:id`, `GET /sessions`. |
| `backend/src/routes/admin.js` | Admin-only routes: `POST /scraper/trigger`, `GET /stats`, `DELETE /questions/:id`. |
| `backend/src/services/ai.js` | Anthropic Claude Sonnet integration (`generateInterviewQuestions`, `validateQuestion`, `evaluateAnswer`, `deduplicateQuestion`) with automatic category-aware local fallback when `ANTHROPIC_API_KEY` is absent. |
| `backend/src/services/cache.js` | Upstash Redis REST cache (`getCachedQuestions`, `setCachedQuestions`, `invalidateQuestionCache`, `incrementScrapeCounter`) with in-memory `Map` fallback. |
| `backend/src/services/queue.js` | BullMQ queues (`scrape_reddit`, `scrape_twitter`, `scrape_glassdoor`, `validate_questions`) using TCP `REDIS_URL`, with safe no-op fallback if unconfigured. |
| `backend/src/services/storage.js` | AWS S3 transcript uploader (`uploadTranscript`) and 1-hour pre-signed URL generator (`getTranscriptUrl`), returning `null` if AWS keys are absent. |
| `backend/src/lib/freshness.js` | `computeFreshness` (`100 * exp(-0.03 * days)`), `applyFreshnessScores`, `rankQuestions` (weighted by user avg score), and `freshnessLabel`. |
| `backend/src/lib/logger.js` | Structured JSON stdout/stderr logger (`info`, `warn`, `error`, `debug`). |

### Workers, Scripts & Database (`workers/`, `scripts/`, `supabase/`)
| File | Purpose & Responsibility |
|---|---|
| `workers/index.js` | Standalone BullMQ worker runner connecting to `REDIS_URL`; registers `scrape_reddit`, `scrape_glassdoor`, and `validate_questions` workers with graceful `SIGTERM` shutdown. |
| `workers/reddit.js` | Authenticates with Reddit OAuth, fetches recent posts from 6 tech subreddits, extracts candidate questions via regex, validates & deduplicates via `ai.js`, and inserts into Supabase `questions`. |
| `workers/glassdoor.js` | Launches headless Puppeteer, scrapes Glassdoor interview cards, validates & deduplicates via `ai.js`, and inserts into Supabase `questions`. |
| `workers/validator.js` | Re-validates a question when `flag_count === 3`: deactivates if invalid, or resets `flag_count = 0` if valid. |
| `scripts/seed.js` | One-off CLI script (`node scripts/seed.js`) to insert 30 sample questions into Supabase. |
| `scripts/update-freshness.js` | Nightly cron script (`node scripts/update-freshness.js`) to recompute `freshness_score` for active questions and deactivate stale ones (`score < 5`). |
| `supabase/migrations/001_initial_schema.sql` | Initial tables (`users`, `questions`, `sessions`, `evaluations`, `question_flags`), RLS policies, `update_freshness_scores()`, `user_dashboard_stats` view, and 10 seed questions. |
| `supabase/migrations/002_indexes_and_triggers.sql` | Composite/partial indexes, `user_category_scores` view, and `on_session_completed` trigger (`update_user_streak()`). |
| `supabase/migrations/003_session_questions.sql` | Adds `sessions.questions` (`jsonb`) and evaluation detail columns (`question_text`, `question_category`, `question_difficulty`, `strength`, `improvements`, `follow_up`). |

---

## Part 2: End-to-End Execution Traces (Start → Finish)

### Trace 1: App Startup (`npm run dev`)
1. Root `package.json` runs `concurrently` for `frontend` and `backend`.
2. **Frontend boot:** `vite` reads `frontend/vite.config.js` and serves `frontend/index.html` on `:5173`. `index.html` loads `frontend/src/main.jsx` → mounts `App.jsx`.
3. **Backend boot:** `nodemon` runs `backend/src/index.js`:
   - `dotenv/config` loads `.env` (if present).
   - `db/supabase.js` checks `SUPABASE_URL` / `SUPABASE_SERVICE_KEY` and sets `isLocalMode`.
   - `services/ai.js`, `cache.js`, `queue.js`, `storage.js` initialize their cloud clients or local fallbacks.
   - Express registers middleware (`helmet`, `cors`, `express.json`, `morgan`), `/health`, `/api/v1/*`, and starts listening on `:3001`.

---

### Trace 2: User Registration / Login → Onboarding → Dashboard
1. User opens `http://localhost:5173/`. `App.jsx` matches `/` → renders `LandingView.jsx`.
2. User submits **Create account** (or **Sign in** / **Try demo account**):
   - `LandingView.jsx` calls `register(email, pass, name)` (or `login(...)`) in `frontend/src/api/client.js`.
   - Axios sends `POST /api/v1/auth/register` → Vite proxies to `:3001`.
   - `backend/src/index.js` routes `/api/v1/auth` through `authLimiter` (`rateLimit.js`) → `routes/auth.js`.
   - `routes/auth.js` validates body with `zod`:
     - **If `isLocalMode`:** `localStore.register()` hashes password, creates user in `backend/.local-data.json`, generates `local_<uuid>` token, returns `201` with `{ access_token, user, is_new: true }`.
     - **If Supabase mode:** calls `supabase.auth.signUp()`, inserts row into `public.users`, returns `201`. *(If email confirmation is enabled and `data.session` is `null`, `LandingView.jsx` catches `requires_confirmation: true` and prompts the user to confirm their email instead of navigating with a missing token.)*
3. `LandingView.jsx` calls `useStore.setUser(data.user, data.access_token)` (persisted to `localStorage` `ir-store`) and navigates:
   - `is_new: true` → `/onboarding` (`OnboardingView.jsx`)
   - `is_new: false` → `/dashboard` (`DashboardView.jsx`)
4. **Onboarding (`OnboardingView.jsx`):**
   - `PrivateRoute` in `App.jsx` checks `token` in `useStore`.
   - User picks Role → Domain + Company → Difficulty and clicks **Go to dashboard →**.
   - `finish()` updates Zustand (`setPrefs`) and sends `PATCH /api/v1/users/me` (`updateProfile` → `authenticate` → `routes/users.js`), then navigates to `/dashboard`.
5. **Dashboard (`DashboardView.jsx`):**
   - Mounts and runs `Promise.all([getDashboard(), listSessions()])`.
   - `client.js` attaches `Authorization: Bearer <token>`.
   - `authenticate` (`middleware/auth.js`) resolves `req.user`; `apiLimiter` checks user rate limit.
   - `routes/users.js` (`GET /me/dashboard`) aggregates completed sessions, streak, score trend, and category averages from `evaluations`.
   - `routes/sessions.js` (`GET /`) returns recent sessions with `question_count` and `duration`.
   - `DashboardView.jsx` renders stat cards, `AreaChart`, `RadarChart`, and clickable session rows.

---

### Trace 3: Interview Creation → Answering Q1–Q6 → Results
1. User clicks **Start interview** → `/session/new` (`SessionSetupView.jsx`), pre-filled from `useStore.prefs`.
2. User clicks **Begin interview**:
   - `createSession(...)` sends `POST /api/v1/sessions` → `authenticate` → `routes/sessions.js`.
   - `sessions.js` validates `{ role, domain, difficulty, company }` with `zod`, calls `generateInterviewQuestions(...)` in `services/ai.js` (Claude Sonnet or local fallback), persists the session **including the `questions` array** in `sessions` (Supabase or `localStore`), and returns `201` `{ session_id, questions, current_question_index: 0 }`.
   - `SessionSetupView.jsx` navigates to `/session/:id`.
3. **Active Interview (`InterviewView.jsx`):**
   - Calls `getSession(id)` (`GET /api/v1/sessions/:id`) → `routes/sessions.js` verifies `user_id` ownership and returns `{ session, questions, evaluations, current_question_index }`.
   - User can toggle **Hint** (local state) or click **🚩 Flag**:
     - `flagQuestion(q.id)` → `POST /api/v1/questions/:id/flag` → `routes/questions.js` increments `flag_count`.
     - **If `flag_count === 3`:** calls `enqueueRevalidation(id)` (`services/queue.js`), which pushes a job to `validate_questions` so `workers/validator.js` re-checks the question via AI.
     - **If `flag_count >= 5`:** sets `is_active = false` immediately.
   - User types an answer and clicks **Submit answer →**:
     - `submitAnswer(id, { question_id, question_text, question_category, question_difficulty, answer })` → `POST /api/v1/sessions/:id/answer`.
     - `routes/sessions.js` validates `answer`, resolves question metadata from `session.questions` (or `questions` table), calls `evaluateAnswer(...)` (`services/ai.js`), and inserts the evaluation row into `evaluations`.
     - Checks `allEvals.length >= session.questions.length`:
       - **Questions 1–5 (`session_complete: false`):** Returns `{ evaluation, session_complete: false }`. `InterviewView.jsx` renders the 4-dimension rubric (`DimBar`s), strength, improvements, and follow-up, with **Next question →**.
       - **Question 6 (`session_complete: true`):** Computes `overall_score` average, uploads transcript JSON to S3 via `services/storage.js` (best-effort), updates `sessions.completed_at` and `users.last_active_at`, and returns `{ evaluation, session_complete: true, session_summary }`. `InterviewView.jsx` adds the summary to `useStore` and changes the button to **✅ See results →**.
4. **Results (`ResultsView.jsx`):**
   - Navigating to `/results/:id` calls `getSession(id)` (`GET /api/v1/sessions/:id`) and renders `ScoreCircle`, duration/metadata, average rubric `DimBar`s, and per-question feedback cards.

---

### Trace 4: What Happens When Something Goes Wrong?
| Scenario | Responsible File(s) | How It Is Handled |
|---|---|---|
| **Missing/expired JWT or `401` from API** | `middleware/auth.js`, `frontend/src/api/client.js`, `App.jsx` | `authenticate` returns `401`; Axios response interceptor calls `useStore.getState().logout()`, clearing token; `PrivateRoute` redirects to `/`. |
| **Rate limit exceeded (>10/min auth or >60/min API)** | `backend/src/middleware/rateLimit.js` | Returns `429 { error: 'Too many requests. Please slow down.' }`. |
| **Invalid request payload (bad email, empty answer)** | `routes/auth.js`, `routes/sessions.js`, `index.js` | `zod.parse()` throws `issues`; route passes `400 Validation error` to Express error handler; UI displays red error banner. |
| **Session not found or belongs to another user** | `routes/sessions.js`, `InterviewView.jsx`, `ResultsView.jsx` | Backend filters by `id` AND `user_id` and returns `404`; frontend `.catch()` redirects cleanly to `/dashboard`. |
| **No `.env` / external keys (Supabase, Claude, Redis, S3)** | `db/supabase.js`, `db/localStore.js`, `services/ai.js`, `cache.js`, `queue.js`, `storage.js` | Automatically switches to local JSON persistence, heuristic AI, in-memory cache, and no-op queue/S3 without crashing. |
| **Redis / BullMQ unavailable during question flagging** | `routes/questions.js`, `services/queue.js` | `enqueueRevalidation` is wrapped in `.catch(...)` and logs a warning so the user's flag request still succeeds. |
