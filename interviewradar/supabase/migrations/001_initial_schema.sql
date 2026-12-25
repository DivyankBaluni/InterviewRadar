-- ============================================================================
-- InterviewRadar — Initial Schema
-- Run via: supabase db push  OR  supabase migration up
-- ============================================================================

-- ─── Extensions ──────────────────────────────────────────────────────────────
create extension if not exists "uuid-ossp";
create extension if not exists "pg_trgm";       -- fuzzy text search

-- ─── Users ───────────────────────────────────────────────────────────────────
create table public.users (
  id                uuid        primary key references auth.users(id) on delete cascade,
  email             text        not null unique,
  display_name      text,
  target_role       text        default 'SDE',
  target_domain     text        default 'Backend',
  target_company    text,
  difficulty        text        default 'Mid'
                                check (difficulty in ('Entry','Mid','Senior')),
  streak            integer     default 0,
  last_active_at    timestamptz,
  created_at        timestamptz default now(),
  updated_at        timestamptz default now()
);

alter table public.users enable row level security;

create policy "Users can read own row"
  on public.users for select
  using (auth.uid() = id);

create policy "Users can update own row"
  on public.users for update
  using (auth.uid() = id);

-- ─── Questions ────────────────────────────────────────────────────────────────
create table public.questions (
  id               uuid         primary key default uuid_generate_v4(),
  text             text         not null,
  category         text         not null
                                check (category in ('DSA','System Design','Behavioral','SQL','Product','ML')),
  difficulty       text         not null
                                check (difficulty in ('Easy','Medium','Hard')),
  target_role      text[]       not null default '{}',   -- e.g. ['SDE','SDE-2']
  company_tags     text[]       default '{}',             -- e.g. ['Google','Meta']
  source           text         not null
                                check (source in ('reddit','glassdoor','blind','twitter','manual')),
  source_url       text,
  scraped_at       timestamptz  not null default now(),
  freshness_score  integer      not null default 100
                                check (freshness_score between 0 and 100),
  is_active        boolean      not null default true,
  flag_count       integer      not null default 0,
  deactivated_reason text,
  validated_at     timestamptz,
  created_at       timestamptz  default now()
);

-- Full-text search
create index questions_text_trgm_idx on public.questions using gin (text gin_trgm_ops);
create index questions_role_idx      on public.questions using gin (target_role);
create index questions_company_idx   on public.questions using gin (company_tags);
create index questions_active_idx    on public.questions (is_active, freshness_score desc);
create index questions_category_idx  on public.questions (category);

-- RLS: questions are public-read, write only via service role
alter table public.questions enable row level security;

create policy "Anyone can read active questions"
  on public.questions for select
  using (is_active = true);

-- ─── Sessions ─────────────────────────────────────────────────────────────────
create table public.sessions (
  id              uuid        primary key default uuid_generate_v4(),
  user_id         uuid        not null references public.users(id) on delete cascade,
  role            text        not null,
  domain          text        not null,
  company         text,
  difficulty      text        not null,
  overall_score   integer     check (overall_score between 0 and 100),
  started_at      timestamptz not null default now(),
  completed_at    timestamptz,
  transcript_url  text,       -- pre-signed S3 URL (refreshed on demand)
  transcript_key  text        -- permanent S3 key for re-signing
);

create index sessions_user_idx     on public.sessions (user_id, started_at desc);
create index sessions_complete_idx on public.sessions (user_id, completed_at desc)
  where completed_at is not null;

alter table public.sessions enable row level security;

create policy "Users can read own sessions"
  on public.sessions for select
  using (auth.uid() = user_id);

create policy "Users can insert own sessions"
  on public.sessions for insert
  with check (auth.uid() = user_id);

create policy "Users can update own sessions"
  on public.sessions for update
  using (auth.uid() = user_id);

-- ─── Evaluations ─────────────────────────────────────────────────────────────
create table public.evaluations (
  id                uuid        primary key default uuid_generate_v4(),
  session_id        uuid        not null references public.sessions(id) on delete cascade,
  question_id       uuid        references public.questions(id) on delete set null,
  user_answer       text        not null,
  score_correctness integer     not null check (score_correctness between 0 and 40),
  score_clarity     integer     not null check (score_clarity     between 0 and 25),
  score_edge_cases  integer     not null check (score_edge_cases  between 0 and 20),
  score_reasoning   integer     not null check (score_reasoning   between 0 and 15),
  total_score       integer     generated always as (
                                  score_correctness + score_clarity + score_edge_cases + score_reasoning
                                ) stored,
  feedback          text,       -- pipe-separated improvement suggestions
  evaluated_at      timestamptz not null default now()
);

create index evaluations_session_idx on public.evaluations (session_id);
create index evaluations_question_idx on public.evaluations (question_id)
  where question_id is not null;

alter table public.evaluations enable row level security;

create policy "Users can read own evaluations via session"
  on public.evaluations for select
  using (
    exists (
      select 1 from public.sessions s
      where s.id = evaluations.session_id
        and s.user_id = auth.uid()
    )
  );

-- ─── Question flags (for dedup / quality tracking) ───────────────────────────
create table public.question_flags (
  id          uuid        primary key default uuid_generate_v4(),
  question_id uuid        not null references public.questions(id) on delete cascade,
  user_id     uuid        not null references public.users(id) on delete cascade,
  reason      text,
  created_at  timestamptz default now(),
  unique (question_id, user_id)   -- one flag per user per question
);

alter table public.question_flags enable row level security;

create policy "Users can insert own flags"
  on public.question_flags for insert
  with check (auth.uid() = user_id);

-- ─── Freshness update function (run nightly via pg_cron) ─────────────────────
create or replace function update_freshness_scores()
returns void language plpgsql as $$
declare
  lambda constant float := 0.03;
begin
  update public.questions
  set    freshness_score = greatest(0,
           round(100.0 * exp(-lambda * extract(epoch from (now() - scraped_at)) / 86400))::int
         )
  where  is_active = true;
end;
$$;

-- Schedule: select cron.schedule('nightly-freshness', '0 2 * * *', 'select update_freshness_scores()');

-- ─── Dashboard view (denormalized for fast reads) ────────────────────────────
create or replace view public.user_dashboard_stats as
select
  s.user_id,
  count(s.id)                                        as session_count,
  round(avg(s.overall_score))::int                   as avg_score,
  max(s.overall_score)                               as best_score,
  count(s.id) filter (where s.completed_at >= now() - interval '7 days') as sessions_this_week
from public.sessions s
where s.completed_at is not null
group by s.user_id;

-- ─── Seed: sample questions (10 across categories) ───────────────────────────
insert into public.questions
  (text, category, difficulty, target_role, company_tags, source, scraped_at, freshness_score)
values
  ('Given an array of integers, find all pairs that sum to a target value. What is the optimal time and space complexity?',
   'DSA', 'Easy', '{SDE,SDE-2}', '{Google,Amazon}', 'manual', now(), 95),

  ('Design a URL shortener like bit.ly. Walk through the entire system architecture including storage, caching, and analytics.',
   'System Design', 'Medium', '{SDE-2}', '{Meta,Stripe}', 'manual', now(), 95),

  ('Tell me about a time you disagreed with a technical decision your team made. How did you handle it?',
   'Behavioral', 'Medium', '{SDE,SDE-2}', '{}', 'manual', now(), 95),

  ('Write SQL to find the top 3 products by revenue for each region, where revenue is calculated from an orders table.',
   'SQL', 'Medium', '{DS,SDE}', '{Amazon}', 'manual', now(), 95),

  ('Implement an LRU cache with O(1) get and put operations.',
   'DSA', 'Medium', '{SDE,SDE-2}', '{Google,Meta,Amazon}', 'manual', now(), 95),

  ('Design a distributed rate limiter that can handle 1 million requests per second across multiple data centers.',
   'System Design', 'Hard', '{SDE-2}', '{Stripe,Uber}', 'manual', now(), 95),

  ('Given a binary tree, return the level order traversal as a list of lists.',
   'DSA', 'Easy', '{SDE}', '{Amazon,Microsoft}', 'manual', now(), 95),

  ('How would you prioritize a backlog with competing requests from 3 different enterprise customers?',
   'Product', 'Medium', '{PM}', '{Airbnb}', 'manual', now(), 95),

  ('Design a real-time notification system for a social network with 500 million users.',
   'System Design', 'Hard', '{SDE-2}', '{Meta,Netflix}', 'manual', now(), 95),

  ('You are given a string s and a dictionary of strings wordDict. Return true if s can be segmented into space-separated dictionary words.',
   'DSA', 'Hard', '{SDE,SDE-2}', '{Google,Apple}', 'manual', now(), 95);
