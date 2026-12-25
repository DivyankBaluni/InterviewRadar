import { Router } from 'express';
import { requireAdmin } from '../middleware/auth.js';
import { enqueueScrape } from '../services/queue.js';
import { supabase, isLocalMode } from '../db/supabase.js';
import { localStore } from '../db/localStore.js';
import { logger } from '../lib/logger.js';

const router = Router();
router.use(requireAdmin);

// POST /admin/scraper/trigger
router.post('/scraper/trigger', async (req, res, next) => {
  try {
    const { role, domain, company, sources = ['reddit', 'glassdoor'] } = req.body;
    const jobs = await Promise.all(
      sources.map((src) => enqueueScrape(src, { role, domain, company }))
    );
    logger.info({ event: 'scrape_triggered', role, domain, sources });
    res.json({ ok: true, jobs: jobs.map((j) => j.id) });
  } catch (err) {
    next(err);
  }
});

// GET /admin/stats
router.get('/stats', async (req, res, next) => {
  try {
    if (isLocalMode) {
      return res.json(localStore.getStats());
    }

    const [{ count: qCount }, { count: sCount }, { count: uCount }] = await Promise.all([
      supabase.from('questions').select('*', { count: 'exact', head: true }).eq('is_active', true),
      supabase.from('sessions').select('*', { count: 'exact', head: true }),
      supabase.from('users').select('*', { count: 'exact', head: true }),
    ]);
    res.json({ active_questions: qCount, total_sessions: sCount, total_users: uCount });
  } catch (err) {
    next(err);
  }
});

// DELETE /admin/questions/:id — hard delete for spam
router.delete('/questions/:id', async (req, res, next) => {
  try {
    if (isLocalMode) {
      localStore.deleteQuestion(req.params.id);
      return res.json({ deleted: true });
    }

    const { error } = await supabase.from('questions').delete().eq('id', req.params.id);
    if (error) throw error;
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
