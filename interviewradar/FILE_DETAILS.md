# InterviewRadar — Detailed File-by-File Reference

This document provides an in-depth breakdown of **every source, worker, script, migration, and configuration file** in `interviewradar`: what it exports, how its internal logic works, what files it connects to, and how it handles edge cases or failures.

---

## 1. Root & DevOps Files

### `package.json`
- **Role:** npm workspaces root managing `frontend` and `backend`.
- **Scripts:**
  - `dev`: Runs `concurrently "npm run dev --workspace=frontend" "npm run dev --workspace=backend"` so Vite (`:5173`) and Nodemon (`:3001`) start together.
  - `build`: Runs `vite build` in `frontend`.
  - `lint`: Runs ESLint across both `frontend` and `backend`.

### `.env.example`
- **Role:** Documents all environment variables for cloud mode (`ANTHROPIC_API_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_KEY`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `AWS_*`, `S3_BUCKET_NAME`, `REDDIT_*`, `TWITTER_BEARER_TOKEN`, `NODE_ENV`, `PORT`, `FRONTEND_URL`, `JWT_SECRET`, `LOGTAIL_SOURCE_TOKEN`).
- **Note:** BullMQ workers additionally read `REDIS_URL` (TCP `redis://` or `rediss://`) rather than the HTTPS Upstash REST URL.

### `railway.toml`
- **Role:** Railway deployment manifest using `nixpacks`. Defines two services:
  - `interviewradar-api` → `node backend/src/index.js`
  - `interviewradar-worker` → `node workers/index.js`

### `.github/workflows/ci.yml`
- **Role:** GitHub Actions CI/CD pipeline triggered on `push` (`main`, `develop`) and `pull_request` (`main`).
- **Jobs:**
  1. `lint`: Runs `npm ci` and `npm run lint` on Node 20.
  2. `build-frontend`: Needs `lint`; builds `frontend/dist` with `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` and uploads it as an artifact.
  3. `deploy-frontend` (`main` only): Downloads `frontend-dist` and deploys to Vercel.
  4. `deploy-backend` (`main` only): Deploys `interviewradar-api` and `interviewradar-worker` via Railway CLI.
  5. `migrate` (`main` only): Runs `supabase db push --db-url` to apply SQL migrations.

---

## 2. Frontend (`frontend/`)

### `frontend/index.html`
- **Role:** Single-page HTML shell. Loads Google Fonts (`Syne`, `DM Sans`, `JetBrains Mono`), mounts `#root`, and loads `/src/main.jsx` as an ES module.

### `frontend/vite.config.js`
- **Role:** Configures Vite with `@vitejs/plugin-react`, `@` alias pointing to `./src`, dev server on port `5173`, and a proxy forwarding `/api/*` to `http://localhost:3001` (`changeOrigin: true`).

### `frontend/tailwind.config.js` & `frontend/postcss.config.js`
- **Role:** Extends Tailwind with `fontFamily` (`sans`, `mono`, `display`), custom `radar.*` dark-theme palette (`bg: '#06090f'`, `surface: '#0c1220'`, `card: '#101827'`, `primary: '#3b82f6'`, `accent: '#f59e0b'`, `green: '#10b981'`, `purple: '#8b5cf6'`, `red: '#ef4444'`), and `sweep` / `pulse-slow` / `fade-in` animations.

### `frontend/vercel.json`
- **Role:** Rewrites all routes (`/(.*)`) to `/index.html` for React Router SPA navigation on Vercel, and sets `Cache-Control: public, max-age=31536000, immutable` on `/assets/*`.

### `frontend/src/index.css`
- **Role:** Imports Tailwind layers and defines reusable utility classes (`card`, `card-hover`, `input`, `btn-primary`, `btn-ghost`, `badge`, `tag-dsa`, `tag-system`, `tag-behav`, `tag-sql`, `tag-product`, `tag-ml`, `radar-bg`, `animate-in*`, `score-bar`).

### `frontend/src/main.jsx`
- **Role:** React 18 entrypoint. Renders `<React.StrictMode><BrowserRouter><App /></BrowserRouter></React.StrictMode>` into `#root`.

### `frontend/src/App.jsx`
- **Role:** Top-level router and auth gate.
- **Components:**
  - `PrivateRoute`: Reads `token` from `useStore`. Renders `children` if authenticated; otherwise `<Navigate to="/" replace />`.
  - `App`: Maps `/` → `LandingView`, `/onboarding` → `OnboardingView`, `/dashboard` → `DashboardView`, `/session/new` → `SessionSetupView`, `/session/:id` → `InterviewView`, `/results/:id` → `ResultsView`, and `*` → `/`.

### `frontend/src/store.js`
- **Role:** Zustand store (`useStore`) wrapped with `persist` middleware (`localStorage` key `'ir-store'`).
- **State & Actions:**
  - `user`, `token`, `setUser(user, token)`, `logout()` (clears `user`, `token`, `sessions`).
  - `prefs` (`{ role: 'SDE-2', domain: 'Backend', company: 'Any company', difficulty: 'Mid' }`), `setPrefs(prefs)`.
  - `activeSession`, `setActiveSession`, `updateSession`, `clearSession`.
  - `sessions`, `addSession(session)` (prepends and caps at 50).
- **Persistence:** `partialize` saves `user`, `token`, `prefs`, and `sessions`.

### `frontend/src/api/client.js`
- **Role:** Central Axios HTTP client (`baseURL: '/api/v1'`).
- **Interceptors:**
  - Request: Reads `useStore.getState().token` and sets `Authorization: Bearer <token>`.
  - Response: On HTTP `401`, calls `useStore.getState().logout()` and rejects the promise.
- **Exported Functions:** `login`, `register`, `getQuestions`, `flagQuestion`, `createSession`, `submitAnswer`, `getSession`, `listSessions`, `getDashboard`, `updateProfile`, `triggerScraper`.

### `frontend/src/lib/supabase.js`
- **Role:** Conditionally initializes `@supabase/supabase-js` `createClient` only when both `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are defined; otherwise exports `null` so missing env vars do not crash the client bundle.

### `frontend/src/lib/utils.js`
- **Role:** Shared frontend constants and formatting helpers.
- **Exports:** `computeFreshness`, `freshnessLabel`, `CATEGORY_CLASS`, `CATEGORIES`, `scoreColor`, `scoreBorderColor`, `scoreLabel`, `ROLES` (`SDE`, `SDE-2`, `PM`, `DS` with their domains), `COMPANIES`, `DIFFICULTIES`, `formatDuration(ms)`.

### `frontend/src/components/index.jsx`
- **Role:** Shared UI primitives used across views:
  - `FreshnessBadge({ score })`: Displays `Hot`/`Recent`/`Archive` + score.
  - `CategoryBadge({ cat })`: Applies `CATEGORY_CLASS[cat]` pill styling.
  - `DifficultyBadge({ difficulty })`: Color-coded `Easy`/`Medium`/`Hard` pill.
  - `ScoreCircle({ score, size })`: SVG circular progress ring with centered numeric score.
  - `DimBar({ label, score, max, color, delay })`: Animated horizontal rubric bar (`score/max`).
  - `NavBar({ user, onDashboard, children })`: Sticky top bar with logo button and right-side slot.
  - `Spinner({ size })`: SVG loading spinner.
  - `EmptyState({ icon, title, desc, action })`: Centered placeholder state.
  - `ProgressBar({ value, max, color })`: Top progress bar (guards `max <= 0` to avoid `NaN%`).

### `frontend/src/views/LandingView.jsx`
- **Role:** Public auth page (`/`).
- **Behavior:**
  - Switches between `Sign in` (`login`) and `Create account` (`register`) tabs with accessible `<label htmlFor>` + `id`/`name`/`autoComplete` attributes.
  - Includes a **Try demo account** button (`demo@interviewradar.dev` / `demo1234`) in `login` mode.
  - Handles `requires_confirmation` / missing `access_token` gracefully by prompting email verification instead of navigating with an undefined token.
  - On success, stores `{ user, access_token }` in Zustand and navigates to `/onboarding` (`is_new`) or `/dashboard`.

### `frontend/src/views/OnboardingView.jsx`
- **Role:** 3-step onboarding wizard (`/onboarding`).
- **Behavior:**
  - Step 0: Picks target role (`ROLES`) and auto-selects its first domain.
  - Step 1: Picks specialization domain and target company (`COMPANIES`).
  - Step 2: Picks experience difficulty (`DIFFICULTIES`).
  - `finish()`: Saves preferences to Zustand (`setPrefs`), persists `target_role`, `target_domain`, `target_company`, `difficulty` via `updateProfile` (`PATCH /api/v1/users/me`, best-effort), updates `user` in store, and navigates to `/dashboard`.

### `frontend/src/views/DashboardView.jsx`
- **Role:** Main analytics & session hub (`/dashboard`).
- **Behavior:**
  - On mount, fetches `getDashboard()` and `listSessions()` in parallel.
  - Renders `NavBar` with role badge, **Sign out** button, and user initial avatar.
  - Renders 4 KPI cards (`Sessions`, `Avg score`, `Day streak`, `Questions done`).
  - Renders `AreaChart` for `score_trend` (or `"Complete 2+ sessions to see your trend"` when `<= 1` session) and `RadarChart` for `category_scores` (`isAnimationActive={false}` so the polygon renders immediately).
  - Renders clickable `Recent sessions` rows that route to `/results/:id` (completed) or `/session/:id` (in progress).

### `frontend/src/views/SessionSetupView.jsx`
- **Role:** Pre-interview configuration page (`/session/new`).
- **Behavior:**
  - Initializes `role`, `domain`, `company`, `difficulty` from `useStore.prefs`.
  - Clicking **Begin interview** saves `prefs`, calls `createSession(...)` (`POST /api/v1/sessions`), and navigates to `/session/${data.session_id}`. Displays an error banner if creation fails.

### `frontend/src/views/InterviewView.jsx`
- **Role:** Active mock interview runner (`/session/:id`).
- **Behavior:**
  - Loads session, `questions`, and `current_question_index` from `getSession(id)` (redirects to `/dashboard` on 404/error).
  - Runs a 1-second `setInterval` elapsed timer displayed via `formatDuration`.
  - Supports **Hint** toggle (`showHint`) and **Flag** (`flagQuestion(q.id)`).
  - On **Submit answer →**, sends `question_id`, `question_text`, `question_category`, `question_difficulty`, and `answer` to `submitAnswer`. Displays any API error in `submitError`.
  - Renders evaluation score (`/100`), 4 `DimBar`s (`score_correctness` /40, `score_clarity` /25, `score_edge_cases` /20, `score_reasoning` /15), `strength`, `improvements`, and `follow_up`.
  - Tracks top-level `data.session_complete` (`sessionComplete` state); when complete or on last question, button becomes **✅ See results →** and navigates to `/results/${id}`.

### `frontend/src/views/ResultsView.jsx`
- **Role:** Post-session summary (`/results/:id`).
- **Behavior:**
  - Fetches `getSession(id)` and displays `ScoreCircle`, `scoreLabel(score)`, session metadata (`role`, `domain`, `company`, question count, `duration`), average 4-dimension `DimBar`s, and per-question breakdown (supporting both `ev.total` / `ev.total_score`, `ev.question?.text` / `ev.question_text`, and `ev.improvements` / pipe-split `ev.feedback`).

---

## 3. Backend (`backend/src/`)

### `backend/src/index.js`
- **Role:** Express application entrypoint on `PORT` (default `3001`).
- **Middleware Stack:** `helmet()` → `cors({ origin: FRONTEND_URL, credentials: true })` → `express.json({ limit: '2mb' })` → `morgan('combined')` → `GET /health` → `/api/v1` router → global 4-arg error handler.

### `backend/src/db/supabase.js`
- **Role:** Checks `SUPABASE_URL` and `SUPABASE_SERVICE_KEY`. Exports `isLocalMode` (`true` if missing or placeholder) and `supabase` (`createClient(...)` with `autoRefreshToken: false, persistSession: false`, or `null` in local mode).

### `backend/src/db/localStore.js`
- **Role:** File-backed JSON store (`backend/.local-data.json`) used when `isLocalMode === true`.
- **Pre-seeded Data:** 8 sample questions across `DSA`, `System Design`, `Behavioral`, `SQL`, `Product`, `ML` and 1 demo user (`demo@interviewradar.dev` / `demo1234`, SHA-256 hashed password).
- **Methods:** `register`, `login`, `getUserByToken`, `getUserById`, `updateUser`, `listQuestions`, `flagQuestion`, `createSession`, `getSession`, `updateSession`, `listSessions`, `listCompletedSessions`, `createEvaluation`, `listEvaluationsBySession`, `listEvaluationsBySessionIds`, `getStats`, `deleteQuestion`.

### `backend/src/middleware/auth.js`
- **Role:**
  - `authenticate`: Extracts `Bearer <token>`. In `isLocalMode`, resolves via `localStore.getUserByToken(token)`; otherwise verifies via `supabase.auth.getUser(token)`. Returns `401` on failure; attaches `req.user` and `req.token` on success.
  - `requireAdmin`: Checks `req.user?.user_metadata?.role === 'admin'`; returns `403` otherwise.

### `backend/src/middleware/rateLimit.js`
- **Role:** Configures `express-rate-limit`:
  - `authLimiter`: 10 requests per 60s on `/api/v1/auth`.
  - `apiLimiter`: 60 requests per 60s keyed by `req.user?.id ?? req.ip` on authenticated routes.

### `backend/src/routes/auth.js`
- **Role:**
  - `POST /login`: Validates `{ email, password }` with `zod`, authenticates via `localStore` or `supabase.auth.signInWithPassword`, merges profile from `public.users`, returns `{ access_token, refresh_token, user, is_new: false }`.
  - `POST /register`: Validates `{ email, password, display_name }` with `zod`, creates user via `localStore` or `supabase.auth.signUp` + `public.users` insert, returns `201` with `requires_confirmation: !data.session` if Supabase email confirmation is pending.

### `backend/src/routes/users.js`
- **Role:**
  - `GET /me`: Returns current user profile.
  - `PATCH /me`: Filters body to `['display_name', 'target_role', 'target_domain', 'target_company', 'difficulty']`; rejects empty updates with `400`; updates `localStore` or `public.users`.
  - `GET /me/dashboard`: Aggregates up to 60 completed sessions to compute `avg_score`, `session_count`, consecutive-day `streak`, chronological `score_trend` (last 10), and `category_scores` across `['DSA', 'System Design', 'Behavioral', 'SQL', 'Product']` from real `evaluations` rows.

### `backend/src/routes/questions.js`
- **Role:**
  - `GET /`: Checks Redis/memory cache (when `company` is not filtered), queries `localStore` or `public.questions` (`is_active = true`, `freshness_score > 10`), applies `applyFreshnessScores`, caches result, and ranks via `rankQuestions`.
  - `POST /:id/flag`: Increments `flag_count`; deactivates (`is_active = false`) at `flag_count >= 5`; best-effort calls `enqueueRevalidation(id)` at `flag_count === 3`.

### `backend/src/routes/sessions.js`
- **Role:**
  - `POST /`: Validates `{ role, domain, difficulty, company }`, generates 6 questions via `generateInterviewQuestions`, persists session (including `questions` array), returns `201`.
  - `POST /:id/answer`: Validates `{ question_id, answer, question_text, question_category, question_difficulty }`, verifies session ownership, resolves question metadata, runs `evaluateAnswer`, persists evaluation (using `UUID_RE` check before writing `question_id` UUID column), checks `allEvals.length >= (session.questions.length || 6)`, and on completion calculates `overall_score`, uploads S3 transcript (best-effort), updates `sessions.completed_at` and `users.last_active_at`.
  - `GET /:id`: Verifies ownership, fetches evaluations, normalizes `total` / `improvements` / `question`, computes `duration`, and returns `{ session, questions, evaluations, current_question_index }`.
  - `GET /`: Paginated list (20/page) of user's sessions with `question_count` and `duration`.

### `backend/src/routes/admin.js`
- **Role:** Protected by `requireAdmin`.
  - `POST /scraper/trigger`: Enqueues scrape jobs via `enqueueScrape` for requested `sources`.
  - `GET /stats`: Returns `{ active_questions, total_sessions, total_users }`.
  - `DELETE /questions/:id`: Hard-deletes spam question by ID.

### `backend/src/services/ai.js`
- **Role:** Wraps `@anthropic-ai/sdk` (`claude-sonnet-4-6`) with `parseJSON` markdown-fence stripping, plus category-aware offline fallbacks when `ANTHROPIC_API_KEY` is absent/placeholder:
  - `generateInterviewQuestions({ role, domain, company, difficulty, count })`
  - `validateQuestion(rawText)`
  - `evaluateAnswer({ question, category, difficulty, answer, role })`
  - `deduplicateQuestion(newText, existingTexts)`

### `backend/src/services/cache.js`
- **Role:** Wraps `@upstash/redis` REST client with a 6-hour `QUESTION_TTL` and an in-memory `Map` fallback when Upstash env vars are missing. Handles both string and pre-parsed JSON responses in `getCachedQuestions`. Exports `getCachedQuestions`, `setCachedQuestions`, `invalidateQuestionCache`, `incrementScrapeCounter`, `redis`.

### `backend/src/services/queue.js`
- **Role:** Parses TCP `REDIS_URL` into BullMQ connection options (`host`, `port`, `password`, `username`, `tls`) and creates `redditQueue`, `twitterQueue`, `glassdoorQueue`, and `validateQueue` (3 attempts, exponential backoff). `enqueueScrape` and `enqueueRevalidation` safely no-op with a warning log when `REDIS_URL` is not configured.

### `backend/src/services/storage.js`
- **Role:** Wraps `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner`. `uploadTranscript` writes JSON to `sessions/{userId}/{sessionId}.json`; `getTranscriptUrl` returns a 1-hour pre-signed URL. Both return `null` when AWS credentials are missing/placeholder.

### `backend/src/lib/freshness.js`
- **Role:** Implements `computeFreshness(scrapedAt, lambda = 0.03)` (`round(max(0, 100 * exp(-lambda * days)))`), `applyFreshnessScores`, `rankQuestions(questions, avgScore)` (weights Hard/Medium/Easy based on user's average score), and `freshnessLabel`.

### `backend/src/lib/logger.js`
- **Role:** Structured JSON logger writing `{ ts, level, ... }` lines to `stdout` (`info`, `warn`, `debug` in non-prod) and `stderr` (`error`).

---

## 4. Workers, Scripts & Database (`workers/`, `scripts/`, `supabase/`)

### `workers/index.js`
- **Role:** Standalone BullMQ worker process. Requires `REDIS_URL` (exits with code 1 if missing). Starts `redditWorker` (`concurrency: 1`, rate-limited 1 job/10s), `glassdoorWorker` (`concurrency: 1`), and `validateWorker` (`concurrency: 3`), attaches `completed`/`failed`/`error` listeners, and drains on `SIGTERM`.

### `workers/reddit.js`
- **Role:** Exports `scrapeReddit({ role, domain, company })`. Increments daily scrape counter, obtains Reddit OAuth client-credentials token, fetches top 50 `/new.json` posts across 6 subreddits (`cscareerquestions`, `ExperiencedDevs`, `leetcode`, `MachineLearning`, `ProductManagement`, `dataengineering`), extracts candidates via 5 regex patterns, validates & deduplicates via `ai.js`, infers role/company tags, and inserts into `questions`.

### `workers/glassdoor.js`
- **Role:** Exports `scrapeGlassdoor({ role, domain, company })`. Launches headless Puppeteer, searches Glassdoor interview questions, extracts `[data-test="interview-question"]` elements, validates & deduplicates via `ai.js`, and inserts into `questions` (always closes browser in `finally`).

### `workers/validator.js`
- **Role:** Exports `revalidateQuestion({ questionId })`. Fetches question text from Supabase, runs `validateQuestion(q.text)`: if invalid, sets `is_active = false, deactivated_reason = 'ai_revalidation'`; if valid, resets `flag_count = 0` and updates `validated_at`.

### `scripts/seed.js`
- **Role:** Standalone CLI script inserting 30 curated sample questions (`source: 'manual'`, `freshness_score: 95`) into Supabase `questions`.

### `scripts/update-freshness.js`
- **Role:** Standalone nightly maintenance script that recalculates `freshness_score` for all active questions in chunks of 500 via `upsert`, and deactivates any question whose score drops below `5`.

### `supabase/migrations/001_initial_schema.sql`
- **Role:** Enables `uuid-ossp` and `pg_trgm`; creates `users`, `questions`, `sessions`, `evaluations` (with generated `total_score`), and `question_flags` tables; configures RLS policies; defines `update_freshness_scores()` and `user_dashboard_stats` view; inserts 10 initial seed questions.

### `supabase/migrations/002_indexes_and_triggers.sql`
- **Role:** Adds `questions_role_cat_fresh_idx` and `questions_flagged_idx` partial indexes, creates `user_category_scores` view, and installs the `on_session_completed` trigger (`update_user_streak()`) to automatically maintain `users.streak` and `last_active_at`.

### `supabase/migrations/003_session_questions.sql`
- **Role:** Adds `sessions.questions` (`jsonb`) and evaluation detail columns (`question_text`, `question_category`, `question_difficulty`, `strength`, `improvements`, `follow_up`) so full session questions and rubric details persist in Postgres.
