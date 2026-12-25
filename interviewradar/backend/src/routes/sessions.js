import { Router } from 'express';
import { z }      from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { supabase, isLocalMode } from '../db/supabase.js';
import { localStore } from '../db/localStore.js';
import { generateInterviewQuestions, evaluateAnswer } from '../services/ai.js';
import { uploadTranscript, getTranscriptUrl }         from '../services/storage.js';
import { logger } from '../lib/logger.js';

const router = Router();

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const createSchema = z.object({
  role:       z.string().min(1),
  domain:     z.string().min(1),
  difficulty: z.enum(['Entry', 'Mid', 'Senior']),
  company:    z.string().nullable().optional(),
});

const answerSchema = z.object({
  question_id:         z.string().optional().nullable(),
  answer:              z.string().trim().min(1, 'Answer cannot be empty'),
  question_text:       z.string().optional(),
  question_category:   z.string().optional(),
  question_difficulty: z.string().optional(),
});

function formatDurationLabel(startedAt, completedAt) {
  if (!startedAt || !completedAt) return null;
  const ms = Math.max(0, new Date(completedAt).getTime() - new Date(startedAt).getTime());
  const mins = Math.floor(ms / 60000);
  const secs = Math.floor((ms % 60000) / 1000);
  return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
}

function normalizeEvalRow(e, qMap = {}) {
  const total =
    e.total ??
    e.total_score ??
    (e.score_correctness ?? 0) + (e.score_clarity ?? 0) + (e.score_edge_cases ?? 0) + (e.score_reasoning ?? 0);

  const improvements =
    Array.isArray(e.improvements) && e.improvements.length
      ? e.improvements
      : e.feedback
        ? String(e.feedback).split(' | ').filter(Boolean)
        : [];

  const question =
    qMap[e.question_id] ??
    (e.question_text
      ? {
          id: e.question_id,
          text: e.question_text,
          category: e.question_category ?? 'DSA',
          difficulty: e.question_difficulty ?? 'Medium',
        }
      : null);

  return {
    ...e,
    total,
    total_score: total,
    improvements,
    question,
  };
}

// POST /sessions — create session + generate AI questions
router.post('/', async (req, res, next) => {
  try {
    const { role, domain, difficulty, company } = createSchema.parse(req.body);
    const userId    = req.user.id;
    const sessionId = uuidv4();

    // Generate questions via AI (or local fallback)
    const questions = await generateInterviewQuestions({ role, domain, company, difficulty });

    const sessionRecord = {
      id:         sessionId,
      user_id:    userId,
      role,
      domain,
      company:    company ?? null,
      difficulty,
      questions,
      started_at: new Date().toISOString(),
      completed_at: null,
      overall_score: null,
      transcript_url: null,
    };

    if (isLocalMode) {
      localStore.createSession(sessionRecord);
    } else {
      const { error: sessionErr } = await supabase.from('sessions').insert({
        id:         sessionId,
        user_id:    userId,
        role,
        domain,
        company:    company ?? null,
        difficulty,
        questions,
        started_at: sessionRecord.started_at,
      });
      if (sessionErr) throw sessionErr;
    }

    logger.info({ event: 'session_created', sessionId, userId, role, domain });

    res.status(201).json({
      session_id: sessionId,
      questions,
      current_question_index: 0,
    });
  } catch (err) {
    next(err.issues ? Object.assign(new Error('Validation error'), { status: 400 }) : err);
  }
});

// POST /sessions/:id/answer — evaluate one answer; complete session on last question
router.post('/:id/answer', async (req, res, next) => {
  try {
    const { id: sessionId } = req.params;
    const { question_id, answer, question_text, question_category, question_difficulty } = answerSchema.parse(req.body);
    const userId = req.user.id;

    // Verify session belongs to user
    let session;
    if (isLocalMode) {
      session = localStore.getSession(sessionId, userId);
    } else {
      const { data, error: sErr } = await supabase
        .from('sessions')
        .select('*')
        .eq('id', sessionId)
        .eq('user_id', userId)
        .single();
      if (!sErr) session = data;
    }
    if (!session) return res.status(404).json({ error: 'Session not found' });

    // Resolve question text/category/difficulty from session.questions or DB
    const sessionQuestions = Array.isArray(session.questions) ? session.questions : [];
    const matchedSessionQ  = sessionQuestions.find((q) => q.id === question_id);

    let qText = question_text ?? matchedSessionQ?.text;
    let qCat  = question_category ?? matchedSessionQ?.category ?? 'DSA';
    let qDiff = question_difficulty ?? matchedSessionQ?.difficulty ?? 'Medium';

    const dbQuestionId = question_id && UUID_RE.test(question_id) ? question_id : null;
    if (!isLocalMode && dbQuestionId && !qText) {
      const { data: q } = await supabase.from('questions').select('text,category,difficulty').eq('id', dbQuestionId).single();
      if (q) { qText = q.text; qCat = q.category; qDiff = q.difficulty; }
    }

    // Run AI evaluation
    const evaluation = await evaluateAnswer({
      question:   qText ?? 'Interview question',
      category:   qCat,
      difficulty: qDiff,
      answer,
      role:       session.role,
    });

    const evalId = uuidv4();
    const evalRecord = {
      id:                  evalId,
      session_id:          sessionId,
      question_id:         dbQuestionId,
      question_text:       qText ?? null,
      question_category:   qCat,
      question_difficulty: qDiff,
      user_answer:         answer,
      score_correctness:   evaluation.score_correctness,
      score_clarity:       evaluation.score_clarity,
      score_edge_cases:    evaluation.score_edge_cases,
      score_reasoning:     evaluation.score_reasoning,
      total:               evaluation.total,
      strength:            evaluation.strength ?? null,
      improvements:        evaluation.improvements ?? [],
      follow_up:           evaluation.follow_up ?? null,
      feedback:            (evaluation.improvements ?? []).join(' | '),
      evaluated_at:        new Date().toISOString(),
    };

    let allEvals;
    if (isLocalMode) {
      localStore.createEvaluation(evalRecord);
      allEvals = localStore.listEvaluationsBySession(sessionId);
    } else {
      const { error: evalErr } = await supabase.from('evaluations').insert({
        id:                  evalRecord.id,
        session_id:          evalRecord.session_id,
        question_id:         evalRecord.question_id,
        question_text:       evalRecord.question_text,
        question_category:   evalRecord.question_category,
        question_difficulty: evalRecord.question_difficulty,
        user_answer:         evalRecord.user_answer,
        score_correctness:   evalRecord.score_correctness,
        score_clarity:       evalRecord.score_clarity,
        score_edge_cases:    evalRecord.score_edge_cases,
        score_reasoning:     evalRecord.score_reasoning,
        strength:            evalRecord.strength,
        improvements:        evalRecord.improvements,
        follow_up:           evalRecord.follow_up,
        feedback:            evalRecord.feedback,
        evaluated_at:        evalRecord.evaluated_at,
      });
      if (evalErr) throw evalErr;

      const { data: fetchedEvals } = await supabase
        .from('evaluations')
        .select('*')
        .eq('session_id', sessionId);
      allEvals = fetchedEvals ?? [];
    }

    const SESSION_Q_COUNT = sessionQuestions.length || 6;
    const isComplete      = (allEvals?.length ?? 0) >= SESSION_Q_COUNT;

    let sessionSummary = null;
    if (isComplete) {
      const avgScore = Math.round(
        allEvals.reduce(
          (a, e) => a + e.score_correctness + e.score_clarity + e.score_edge_cases + e.score_reasoning,
          0
        ) / allEvals.length
      );
      const completedAt = new Date().toISOString();

      if (isLocalMode) {
        localStore.updateSession(sessionId, {
          completed_at:  completedAt,
          overall_score: avgScore,
        });
        localStore.updateUser(userId, { last_active_at: completedAt });
      } else {
        const transcript    = { session, evaluations: allEvals };
        const s3Key         = await uploadTranscript(userId, sessionId, transcript).catch(() => null);
        const transcriptUrl = s3Key ? await getTranscriptUrl(s3Key).catch(() => null) : null;

        await supabase.from('sessions').update({
          completed_at:   completedAt,
          overall_score:  avgScore,
          transcript_url: transcriptUrl,
        }).eq('id', sessionId);

        await supabase.from('users').update({ last_active_at: completedAt }).eq('id', userId);
      }

      sessionSummary = {
        id:            sessionId,
        overall_score: avgScore,
        role:          session.role,
        domain:        session.domain,
        questions:     SESSION_Q_COUNT,
        duration:      formatDurationLabel(session.started_at, completedAt),
      };
      logger.info({ event: 'session_complete', sessionId, avgScore });
    }

    res.json({
      evaluation: { ...evaluation, id: evalId },
      session_complete: isComplete,
      session_summary: sessionSummary,
    });
  } catch (err) {
    next(err.issues ? Object.assign(new Error('Validation error'), { status: 400 }) : err);
  }
});

// GET /sessions/:id — retrieve session + questions + all evaluations
router.get('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    let session;
    let evaluations;
    let qMap = {};

    if (isLocalMode) {
      session = localStore.getSession(id, userId);
      if (!session) return res.status(404).json({ error: 'Session not found' });
      evaluations = localStore.listEvaluationsBySession(id);
    } else {
      const { data: sData, error } = await supabase
        .from('sessions').select('*').eq('id', id).eq('user_id', userId).single();
      if (error || !sData) return res.status(404).json({ error: 'Session not found' });
      session = sData;

      const { data: eData } = await supabase
        .from('evaluations').select('*').eq('session_id', id).order('evaluated_at', { ascending: true });
      evaluations = eData ?? [];

      const qIds = evaluations.map((e) => e.question_id).filter(Boolean);
      if (qIds.length) {
        const { data: questions } = await supabase.from('questions').select('id,text,category,difficulty').in('id', qIds);
        qMap = Object.fromEntries((questions ?? []).map((q) => [q.id, q]));
      }
    }

    const evalsWithQ = (evaluations ?? []).map((e) => normalizeEvalRow(e, qMap));
    const sessionQuestions = Array.isArray(session.questions) ? session.questions : [];
    const duration = formatDurationLabel(session.started_at, session.completed_at);

    res.json({
      session: { ...session, duration },
      questions: sessionQuestions,
      evaluations: evalsWithQ,
      current_question_index: Math.min(evalsWithQ.length, Math.max(0, sessionQuestions.length - 1)),
    });
  } catch (err) {
    next(err);
  }
});

// GET /sessions — list user's sessions
router.get('/', async (req, res, next) => {
  try {
    const userId = req.user.id;
    const { page = 1 } = req.query;
    const limit  = 20;
    const offset = (Number(page) - 1) * limit;

    let rows;
    if (isLocalMode) {
      rows = localStore.listSessions(userId, { offset, limit });
    } else {
      const { data, error } = await supabase
        .from('sessions')
        .select('id, role, domain, company, started_at, completed_at, overall_score, questions')
        .eq('user_id', userId)
        .order('started_at', { ascending: false })
        .range(offset, offset + limit - 1);
      if (error) throw error;
      rows = data ?? [];
    }

    const sessions = rows.map((s) => ({
      id:             s.id,
      role:           s.role,
      domain:         s.domain,
      company:        s.company,
      started_at:     s.started_at,
      completed_at:   s.completed_at,
      overall_score:  s.overall_score,
      question_count: Array.isArray(s.questions) && s.questions.length ? s.questions.length : 6,
      duration:       formatDurationLabel(s.started_at, s.completed_at),
    }));

    res.json({ sessions });
  } catch (err) {
    next(err);
  }
});

export default router;
