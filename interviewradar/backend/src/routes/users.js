import { Router } from 'express';
import { supabase, isLocalMode } from '../db/supabase.js';
import { localStore } from '../db/localStore.js';

const router = Router();

// GET /users/me — current user profile
router.get('/me', async (req, res, next) => {
  try {
    if (isLocalMode) {
      const user = localStore.getUserById(req.user.id);
      if (!user) return res.status(404).json({ error: 'User not found' });
      return res.json(user);
    }

    const { data, error } = await supabase
      .from('users')
      .select('*')
      .eq('id', req.user.id)
      .single();
    if (error) throw error;
    res.json(data);
  } catch (err) {
    next(err);
  }
});

// PATCH /users/me — update preferences
router.patch('/me', async (req, res, next) => {
  try {
    const allowed = ['display_name', 'target_role', 'target_domain', 'target_company', 'difficulty'];
    const updates = Object.fromEntries(
      Object.entries(req.body).filter(([k, v]) => allowed.includes(k) && v !== undefined)
    );

    if (!Object.keys(updates).length) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }

    if (isLocalMode) {
      const updated = localStore.updateUser(req.user.id, updates);
      if (!updated) return res.status(404).json({ error: 'User not found' });
      return res.json(updated);
    }

    const { data, error } = await supabase
      .from('users')
      .update(updates)
      .eq('id', req.user.id)
      .select()
      .single();
    if (error) throw error;
    res.json(data);
  } catch (err) {
    next(err);
  }
});

// GET /users/me/dashboard — aggregated stats for the dashboard
router.get('/me/dashboard', async (req, res, next) => {
  try {
    const userId = req.user.id;

    let sessions;
    if (isLocalMode) {
      sessions = localStore.listCompletedSessions(userId, 60);
    } else {
      const { data, error } = await supabase
        .from('sessions')
        .select('id, overall_score, started_at, completed_at, role, domain, company')
        .eq('user_id', userId)
        .not('completed_at', 'is', null)
        .order('started_at', { ascending: false })
        .limit(60);
      if (error) throw error;
      sessions = data ?? [];
    }

    if (!sessions.length) {
      return res.json({
        avg_score: null,
        session_count: 0,
        streak: 0,
        score_trend: [],
        category_scores: [],
      });
    }

    const avg_score = Math.round(
      sessions.reduce((a, s) => a + (s.overall_score ?? 0), 0) / sessions.length
    );

    // Streak (consecutive days with at least one session)
    const sessionDates = [...new Set(
      sessions.map((s) => new Date(s.started_at).toDateString())
    )].sort((a, b) => new Date(b) - new Date(a));

    let streak = 0;
    const today     = new Date().toDateString();
    const yesterday = new Date(Date.now() - 86400000).toDateString();
    if (sessionDates[0] === today || sessionDates[0] === yesterday) {
      streak = 1;
      for (let i = 1; i < sessionDates.length; i++) {
        const prev = new Date(sessionDates[i - 1]);
        const curr = new Date(sessionDates[i]);
        const diffDays = Math.round((prev - curr) / 86400000);
        if (diffDays === 1) streak++;
        else break;
      }
    }

    // Score trend (last 10 sessions, chronological)
    const score_trend = sessions
      .slice(0, 10)
      .reverse()
      .map((s) => ({
        date: new Date(s.started_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        score: s.overall_score ?? 0,
      }));

    // Category scores — computed from real evaluations
    const sessionIds = sessions.map((s) => s.id);
    let evals;
    if (isLocalMode) {
      evals = localStore.listEvaluationsBySessionIds(sessionIds);
    } else {
      const { data } = await supabase
        .from('evaluations')
        .select('session_id, question_category, score_correctness, score_clarity, score_edge_cases, score_reasoning')
        .in('session_id', sessionIds);
      evals = data ?? [];
    }

    const catBuckets = {};
    for (const e of evals) {
      const cat = e.question_category || 'General';
      const total =
        (e.score_correctness ?? 0) +
        (e.score_clarity ?? 0) +
        (e.score_edge_cases ?? 0) +
        (e.score_reasoning ?? 0);
      if (!catBuckets[cat]) catBuckets[cat] = [];
      catBuckets[cat].push(total);
    }

    const RADAR_CATS = ['DSA', 'System Design', 'Behavioral', 'SQL', 'Product'];
    const category_scores = RADAR_CATS.map((cat) => {
      const scores = catBuckets[cat];
      return {
        cat,
        score: scores?.length
          ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
          : 0,
      };
    });

    res.json({
      avg_score,
      session_count: sessions.length,
      streak,
      score_trend,
      category_scores,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
