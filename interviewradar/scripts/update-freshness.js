/**
 * Standalone script — run via cron or Railway cron job
 * Schedule: 0 2 * * *  (2 AM daily)
 *
 * Updates freshness_score for all active questions using
 * exponential decay: score = round(100 * exp(-0.03 * days))
 *
 * Usage: node scripts/update-freshness.js
 */
import 'dotenv/config';
import { supabase } from '../backend/src/db/supabase.js';
import { logger }   from '../backend/src/lib/logger.js';

const LAMBDA = 0.03;

async function run() {
  logger.info({ event: 'freshness_update_start' });

  const { data: questions, error } = await supabase
    .from('questions')
    .select('id, scraped_at')
    .eq('is_active', true);

  if (error) { logger.error({ event: 'freshness_fetch_fail', err: error.message }); process.exit(1); }

  const now     = Date.now();
  const updates = questions.map((q) => {
    const days  = (now - new Date(q.scraped_at).getTime()) / 86_400_000;
    const score = Math.max(0, Math.round(100 * Math.exp(-LAMBDA * days)));
    return { id: q.id, freshness_score: score };
  });

  // Batch upsert in chunks of 500
  const CHUNK = 500;
  for (let i = 0; i < updates.length; i += CHUNK) {
    const { error: upErr } = await supabase
      .from('questions')
      .upsert(updates.slice(i, i + CHUNK), { onConflict: 'id' });
    if (upErr) logger.warn({ event: 'freshness_chunk_fail', err: upErr.message });
  }

  // Deactivate stale questions (score < 5 — older than ~100 days)
  const stale = updates.filter((u) => u.freshness_score < 5).map((u) => u.id);
  if (stale.length) {
    await supabase.from('questions').update({ is_active: false }).in('id', stale);
    logger.info({ event: 'questions_deactivated', count: stale.length });
  }

  logger.info({ event: 'freshness_update_done', total: updates.length, deactivated: stale.length });
}

run().catch((err) => { logger.error({ err: err.message }); process.exit(1); });
