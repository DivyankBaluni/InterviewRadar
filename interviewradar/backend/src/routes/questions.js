import { Router } from 'express';
import { supabase, isLocalMode } from '../db/supabase.js';
import { localStore } from '../db/localStore.js';
import { getCachedQuestions, setCachedQuestions } from '../services/cache.js';
import { enqueueRevalidation } from '../services/queue.js';
import { applyFreshnessScores, rankQuestions } from '../lib/freshness.js';
import { logger } from '../lib/logger.js';

const router = Router();

// GET /questions?role=SDE-2&domain=Backend&difficulty=Mid&company=Google&page=1
router.get('/', async (req, res, next) => {
  try {
    const { role = 'SDE', domain = 'Backend', difficulty = 'Mid', company, page = 1 } = req.query;
    const limit  = 20;
    const offset = (Number(page) - 1) * limit;

    // Try cache first (skip when company filter is specified so company results stay accurate)
    if (!company) {
      const cached = await getCachedQuestions(role, domain, difficulty);
      if (cached) {
        const ranked = rankQuestions(cached, req.userAvgScore ?? 60);
        return res.json({ questions: ranked.slice(offset, offset + limit), source: 'cache' });
      }
    }

    if (isLocalMode) {
      const data = localStore.listQuestions({ role, difficulty, company, offset, limit });
      const withFreshness = applyFreshnessScores(data);
      if (!company) await setCachedQuestions(role, domain, difficulty, withFreshness);
      return res.json({ questions: withFreshness, source: 'local' });
    }

    // Cache miss → query Supabase
    let query = supabase
      .from('questions')
      .select('*')
      .eq('is_active', true)
      .contains('target_role', [role])
      .gt('freshness_score', 10)
      .order('freshness_score', { ascending: false })
      .range(offset, offset + limit - 1);

    if (difficulty !== 'Any') query = query.eq('difficulty', difficulty);
    if (company)             query = query.contains('company_tags', [company]);

    const { data, error } = await query;
    if (error) throw error;

    const withFreshness = applyFreshnessScores(data);
    if (!company) await setCachedQuestions(role, domain, difficulty, withFreshness);

    res.json({ questions: withFreshness, source: 'db' });
  } catch (err) {
    next(err);
  }
});

// POST /questions/:id/flag
router.post('/:id/flag', async (req, res, next) => {
  try {
    const { id } = req.params;

    if (isLocalMode) {
      const q = localStore.flagQuestion(id);
      if (!q) return res.status(404).json({ error: 'Question not found' });
      logger.info({ event: 'question_flagged', questionId: id, newCount: q.flag_count });
      return res.json({ success: true, flag_count: q.flag_count, deactivated: q.flag_count >= 5 });
    }

    // Increment flag count
    const { data: q, error: fetchErr } = await supabase
      .from('questions')
      .select('flag_count')
      .eq('id', id)
      .single();
    if (fetchErr || !q) return res.status(404).json({ error: 'Question not found' });

    const newCount = (q.flag_count ?? 0) + 1;
    const updates  = { flag_count: newCount };
    if (newCount >= 5) updates.is_active = false;

    const { error: updateErr } = await supabase
      .from('questions')
      .update(updates)
      .eq('id', id);
    if (updateErr) throw updateErr;

    logger.info({ event: 'question_flagged', questionId: id, newCount });

    // Queue re-validation at threshold 3 (best-effort)
    if (newCount === 3) {
      await enqueueRevalidation(id).catch((err) =>
        logger.warn({ event: 'revalidate_enqueue_fail', questionId: id, err: err.message })
      );
    }

    res.json({ success: true, flag_count: newCount, deactivated: newCount >= 5 });
  } catch (err) {
    next(err);
  }
});

export default router;
