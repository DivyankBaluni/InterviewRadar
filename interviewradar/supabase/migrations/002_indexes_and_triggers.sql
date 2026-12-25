-- ============================================================================
-- Migration 002: pg_cron + performance indexes + category stats view
-- ============================================================================

-- Enable pg_cron (requires superuser — run via Supabase dashboard extensions)
-- create extension if not exists pg_cron;

-- ─── Schedule nightly freshness update ───────────────────────────────────────
-- Uncomment after enabling pg_cron:
-- select cron.schedule('nightly-freshness', '0 2 * * *', 'select update_freshness_scores()');

-- ─── Composite index: role + category + freshness (common filter pattern) ────
create index if not exists questions_role_cat_fresh_idx
  on public.questions (freshness_score desc, category)
  where is_active = true;

-- ─── Partial index: only flag-heavy questions ─────────────────────────────────
create index if not exists questions_flagged_idx
  on public.questions (flag_count desc)
  where flag_count >= 3 and is_active = true;

-- ─── Per-user category performance view ──────────────────────────────────────
create or replace view public.user_category_scores as
select
  s.user_id,
  q.category,
  count(e.id)                                       as attempts,
  round(avg(
    e.score_correctness + e.score_clarity +
    e.score_edge_cases  + e.score_reasoning
  ))::int                                           as avg_score
from public.evaluations  e
join public.sessions     s on s.id = e.session_id
join public.questions    q on q.id = e.question_id
group by s.user_id, q.category;

-- ─── Add streak column update trigger ────────────────────────────────────────
create or replace function update_user_streak()
returns trigger language plpgsql as $$
declare
  last_session_date date;
  today_date        date := current_date;
  yesterday_date    date := current_date - 1;
begin
  -- Get the date of the user's second-most-recent completed session
  select date(started_at) into last_session_date
  from   public.sessions
  where  user_id      = new.user_id
    and  completed_at is not null
    and  id           != new.id
  order  by started_at desc
  limit  1;

  -- Increment streak if last session was yesterday; reset otherwise
  if last_session_date = yesterday_date then
    update public.users
    set    streak = streak + 1,
           last_active_at = now()
    where  id = new.user_id;
  elsif last_session_date < yesterday_date or last_session_date is null then
    update public.users
    set    streak = 1,
           last_active_at = now()
    where  id = new.user_id;
  end if;

  return new;
end;
$$;

create trigger on_session_completed
  after update of completed_at on public.sessions
  for each row
  when (old.completed_at is null and new.completed_at is not null)
  execute function update_user_streak();
