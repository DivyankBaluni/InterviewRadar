import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getSession } from '../api/client';
import { NavBar, ScoreCircle, DimBar, CategoryBadge, Spinner } from '../components';
import { scoreColor, scoreLabel } from '../lib/utils';
import { useStore } from '../store';

const DIM_DEFS = [
  { key: 'score_correctness', label: 'Correctness (40%)',          max: 40, color: '#3b82f6' },
  { key: 'score_clarity',     label: 'Clarity & communication (25%)', max: 25, color: '#8b5cf6' },
  { key: 'score_edge_cases',  label: 'Edge case handling (20%)',   max: 20, color: '#f59e0b' },
  { key: 'score_reasoning',   label: 'Structured reasoning (15%)', max: 15, color: '#10b981' },
];

export default function ResultsView() {
  const { id }   = useParams();
  const navigate = useNavigate();
  const user     = useStore((s) => s.user);

  const [data,    setData]    = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getSession(id)
      .then(setData)
      .catch(() => navigate('/dashboard'))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Spinner size={36} />
      </div>
    );
  }

  const session    = data?.session;
  const evals      = data?.evaluations ?? [];
  const score      = session?.overall_score ?? 0;
  const avgDim     = (key) =>
    evals.length
      ? Math.round(evals.reduce((a, e) => a + (e[key] ?? 0), 0) / evals.length)
      : 0;

  return (
    <div className="min-h-screen">
      <NavBar user={user} onDashboard={() => navigate('/dashboard')}>
        <button onClick={() => navigate('/dashboard')} className="text-sm text-radar-muted hover:text-white transition-colors">
          ← Dashboard
        </button>
      </NavBar>

      <main className="max-w-2xl mx-auto px-5 py-8">
        {/* Hero */}
        <div className="card text-center py-10 mb-5 animate-in">
          <ScoreCircle score={score} size={120} />
          <div className={`font-display text-xl font-bold mt-4 ${scoreColor(score)}`}>
            {scoreLabel(score)}
          </div>
          <p className="text-radar-muted text-sm mt-2">
            {session?.role} · {session?.domain}
            {session?.company ? ` · ${session.company}` : ''}
            {' · '}{evals.length} questions · {session?.duration ?? '—'}
          </p>
        </div>

        {/* Rubric breakdown */}
        <div className="card mb-5 animate-in-1">
          <p className="text-sm font-semibold mb-4">Rubric breakdown (avg)</p>
          {DIM_DEFS.map((d, i) => (
            <DimBar
              key={d.key}
              label={d.label}
              score={avgDim(d.key)}
              max={d.max}
              color={d.color}
              delay={i * 0.12}
            />
          ))}
        </div>

        {/* Per-question breakdown */}
        {evals.length > 0 && (
          <div className="card mb-6 animate-in-2">
            <p className="text-sm font-semibold mb-4">Question-by-question</p>
            {evals.map((ev, i) => {
              const qScore = ev.total ?? ev.total_score ?? 0;
              const qText  = ev.question?.text ?? ev.question_text ?? `Question ${i + 1}`;
              const qCat   = ev.question?.category ?? ev.question_category ?? 'DSA';
              const imps   = ev.improvements?.length
                ? ev.improvements
                : ev.feedback
                  ? ev.feedback.split(' | ').filter(Boolean)
                  : [];
              return (
                <div
                  key={i}
                  className={`py-4 ${i < evals.length - 1 ? 'border-b border-radar-border' : ''}`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-white leading-relaxed mb-2 line-clamp-2">
                        {qText}
                      </p>
                      <CategoryBadge cat={qCat} />
                    </div>
                    <div className={`font-display text-2xl font-bold shrink-0 ${scoreColor(qScore)}`}>
                      {qScore}
                    </div>
                  </div>
                  {ev.strength && (
                    <p className="mt-3 text-xs text-radar-green italic">✓ {ev.strength}</p>
                  )}
                  {imps.length > 0 && (
                    <div className="mt-2 space-y-1">
                      {imps.slice(0, 2).map((imp, j) => (
                        <p key={j} className="text-xs text-radar-muted">↗ {imp}</p>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Actions */}
        <div className="flex gap-3 animate-in-3">
          <button onClick={() => navigate('/dashboard')} className="btn-ghost flex-1">
            ← Dashboard
          </button>
          <button onClick={() => navigate('/session/new')} className="btn-primary flex-1">
            🔄 New session
          </button>
        </div>
      </main>
    </div>
  );
}
