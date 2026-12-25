-- ============================================================================
-- Migration 003: Persist session questions & full evaluation details
-- ============================================================================

alter table public.sessions
  add column if not exists questions jsonb not null default '[]'::jsonb;

alter table public.evaluations
  add column if not exists question_text       text,
  add column if not exists question_category   text,
  add column if not exists question_difficulty text,
  add column if not exists strength            text,
  add column if not exists improvements        jsonb default '[]'::jsonb,
  add column if not exists follow_up           text;
