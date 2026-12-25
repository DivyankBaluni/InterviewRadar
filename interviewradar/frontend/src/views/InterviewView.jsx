import { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useStore } from '../store';
import { getSession, submitAnswer, flagQuestion } from '../api/client';
import {
  NavBar, CategoryBadge, DifficultyBadge, FreshnessBadge, DimBar,
  ProgressBar, Spinner,
} from '../components';
import { formatDuration } from '../lib/utils';

const DIM_DEFS = [
  { key: 'score_correctness', label: 'Correctness',          max: 40, color: '#3b82f6' },
  { key: 'score_clarity',     label: 'Clarity & comm.',      max: 25, color: '#8b5cf6' },
  { key: 'score_edge_cases',  label: 'Edge case handling',   max: 20, color: '#f59e0b' },
  { key: 'score_reasoning',   label: 'Structured reasoning', max: 15, color: '#10b981' },
];

export default function InterviewView() {
  const { id }   = useParams();
  const navigate = useNavigate();
  const user     = useStore((s) => s.user);
  const addSession = useStore((s) => s.addSession);

  // Session state
  const [session,         setSession]         = useState(null);
  const [questions,       setQuestions]       = useState([]);
  const [qIndex,          setQIndex]          = useState(0);
  const [answer,          setAnswer]          = useState('');
  const [evaluation,      setEval]            = useState(null);
  const [sessionComplete, setSessionComplete] = useState(false);
  const [submitting,      setSubmitting]      = useState(false);
  const [submitError,     setSubmitError]     = useState(null);
  const [loading,         setLoading]         = useState(true);
  const [showHint,        setShowHint]        = useState(false);
  const [flagged,         setFlagged]         = useState(false);

  // Timer
  const [elapsed, setElapsed] = useState(0);
  const timerRef = useRef(null);

  useEffect(() => {
    timerRef.current = setInterval(() => setElapsed((t) => t + 1), 1000);
    return () => clearInterval(timerRef.current);
  }, []);

  // Load session on mount
  useEffect(() => {
    getSession(id)
      .then((data) => {
        setSession(data.session);
        setQuestions(data.questions ?? []);
        setQIndex(data.current_question_index ?? 0);
        setLoading(false);
      })
      .catch(() => navigate('/dashboard'));
  }, [id, navigate]);

  const q = questions[qIndex];

  const handleSubmit = useCallback(async () => {
    if (!answer.trim() || submitting || !q) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const data = await submitAnswer(id, {
        question_id:         q.id,
        question_text:       q.text,
        question_category:   q.category,
        question_difficulty: q.difficulty,
        answer,
      });
      setEval(data.evaluation);
      setSessionComplete(Boolean(data.session_complete));
      if (data.session_complete && data.session_summary) {
        addSession({ ...data.session_summary, date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) });
      }
    } catch (err) {
      setSubmitError(err.response?.data?.error ?? 'Failed to evaluate answer. Please try again.');
    }
    setSubmitting(false);
  }, [answer, id, q, submitting, addSession]);

  const handleNext = () => {
    if (sessionComplete || qIndex + 1 >= questions.length) {
      navigate(`/results/${id}`);
    } else {
      setQIndex((i) => i + 1);
      setAnswer('');
      setEval(null);
      setSessionComplete(false);
      setSubmitError(null);
      setShowHint(false);
      setFlagged(false);
    }
  };

  const handleFlag = async () => {
    if (flagged) return;
    await flagQuestion(q.id).catch(() => {});
    setFlagged(true);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Spinner size={36} />
      </div>
    );
  }

  const total = questions.length;
  const scoreColor =
    (evaluation?.total ?? 0) >= 70
      ? 'text-radar-green'
      : (evaluation?.total ?? 0) >= 50
      ? 'text-radar-accent'
      : 'text-radar-red';

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top bar */}
      <nav className="border-b border-radar-border bg-radar-surface/70 backdrop-blur-sm sticky top-0 z-20">
        <div className="max-w-3xl mx-auto px-5 h-14 flex items-center justify-between">
          <span className="font-display text-base font-bold">
            Interview<span className="text-radar-primary">Radar</span>
          </span>
          <div className="flex items-center gap-5">
            <span className="font-mono text-sm text-radar-accent tabular-nums">
              {formatDuration(elapsed * 1000)}
            </span>
            <span className="text-sm text-radar-muted">
              Q{qIndex + 1} <span className="text-radar-border">of</span> {total}
            </span>
          </div>
        </div>
      </nav>

      {/* Progress */}
      <ProgressBar value={qIndex} max={total} />

      {/* Content */}
      <main className="flex-1 max-w-3xl mx-auto w-full px-5 py-7">
        {/* Question card */}
        <div
          className="card mb-5 animate-in"
          style={{ borderLeft: `3px solid ${q ? ({ DSA: '#8b5cf6', 'System Design': '#10b981', Behavioral: '#f59e0b', SQL: '#06b6d4', Product: '#ef4444', ML: '#3b82f6' }[q.category] ?? '#3b82f6') : '#3b82f6'}` }}
        >
          <div className="flex items-start justify-between mb-4 gap-3">
            <div className="flex flex-wrap gap-2">
              {q && <CategoryBadge cat={q.category} />}
              {q && <DifficultyBadge difficulty={q.difficulty} />}
              {q && <FreshnessBadge score={q.freshness_score} />}
            </div>
            <div className="flex gap-2 shrink-0">
              <button
                onClick={() => setShowHint((h) => !h)}
                className="text-xs text-radar-muted border border-radar-border rounded-md px-2.5 py-1 hover:border-radar-primary/40 transition-colors"
              >
                {showHint ? 'Hide hint' : '💡 Hint'}
              </button>
              <button
                onClick={handleFlag}
                title="Flag as bad question"
                className={`text-xs border rounded-md px-2.5 py-1 transition-colors ${
                  flagged
                    ? 'text-radar-red border-radar-red/30 bg-radar-red/10'
                    : 'text-radar-muted border-radar-border hover:border-radar-red/30'
                }`}
              >
                {flagged ? '🚩 Flagged' : '🚩'}
              </button>
            </div>
          </div>

          <p className="font-mono text-[15px] leading-relaxed text-white">
            {q?.text}
          </p>

          {showHint && q?.hint && (
            <div className="mt-4 bg-radar-accent/10 border border-radar-accent/25 text-radar-accent text-sm rounded-lg px-4 py-3 italic">
              💡 {q.hint}
            </div>
          )}
        </div>

        {/* Answer area */}
        {!evaluation && (
          <div className="animate-in-1">
            <textarea
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder="Type your answer here… Explain your approach step-by-step, consider edge cases, and structure your reasoning clearly."
              rows={10}
              className="input font-mono text-sm leading-relaxed resize-y mb-3"
            />
            <div className="flex items-center justify-between">
              <span className="text-xs text-radar-muted">{answer.length} characters</span>
              <button
                onClick={handleSubmit}
                disabled={submitting || !answer.trim()}
                className="btn-primary flex items-center gap-2"
              >
                {submitting ? <><Spinner size={16} /> Evaluating…</> : 'Submit answer →'}
              </button>
            </div>
            {submitError && (
              <div className="mt-3 bg-red-500/10 border border-red-500/25 text-red-400 text-sm rounded-lg px-4 py-3">
                {submitError}
              </div>
            )}
          </div>
        )}

        {/* Evaluation */}
        {evaluation && (
          <div className="animate-in">
            {/* Score card */}
            <div
              className="card mb-4"
              style={{
                borderLeft: `3px solid ${(evaluation.total ?? 0) >= 70 ? '#10b981' : (evaluation.total ?? 0) >= 50 ? '#f59e0b' : '#ef4444'}`,
              }}
            >
              <div className="flex items-center justify-between mb-5">
                <span className="font-semibold">Evaluation</span>
                <span className={`font-display text-3xl font-bold ${scoreColor}`}>
                  {evaluation.total}
                  <span className="text-base text-radar-muted font-normal">/100</span>
                </span>
              </div>

              {DIM_DEFS.map((d, i) => (
                <DimBar
                  key={d.key}
                  label={d.label}
                  score={evaluation[d.key] ?? 0}
                  max={d.max}
                  color={d.color}
                  delay={i * 0.12}
                />
              ))}
            </div>

            {/* Feedback */}
            <div className="card mb-4 space-y-3">
              {evaluation.strength && (
                <div className="bg-radar-green/10 border border-radar-green/25 text-radar-green text-sm rounded-lg px-4 py-3">
                  <span className="font-semibold">✓ Strength: </span>
                  {evaluation.strength}
                </div>
              )}
              {(evaluation.improvements ?? []).map((imp, i) => (
                <div
                  key={i}
                  className="bg-radar-surface border border-radar-border text-radar-dim text-sm rounded-lg px-4 py-3"
                >
                  <span className="text-radar-accent font-semibold">↗ Improve {i + 1}: </span>
                  {imp}
                </div>
              ))}
              {evaluation.follow_up && (
                <div className="bg-radar-primary/10 border border-radar-primary/25 text-radar-primary text-sm rounded-lg px-4 py-3">
                  <span className="font-semibold">💬 Follow-up: </span>
                  <em>{evaluation.follow_up}</em>
                </div>
              )}
            </div>

            <button onClick={handleNext} className="btn-primary w-full py-3">
              {sessionComplete || qIndex + 1 >= total ? '✅ See results →' : 'Next question →'}
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
