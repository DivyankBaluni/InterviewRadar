import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer,
  RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
} from 'recharts';
import { useStore } from '../store';
import { getDashboard, listSessions } from '../api/client';
import { NavBar, Spinner, EmptyState } from '../components';
import { scoreColor } from '../lib/utils';

const RADAR_CATS = ['DSA', 'System Design', 'Behavioral', 'SQL', 'Product'];

export default function DashboardView() {
  const navigate = useNavigate();
  const user     = useStore((s) => s.user);
  const logout   = useStore((s) => s.logout);
  const localSessions = useStore((s) => s.sessions);

  const [dash,     setDash]     = useState(null);
  const [sessions, setSessions] = useState(localSessions);
  const [loading,  setLoading]  = useState(true);

  useEffect(() => {
    Promise.all([
      getDashboard().catch(() => null),
      listSessions().catch(() => null),
    ])
      .then(([dashData, sessData]) => {
        if (dashData) setDash(dashData);
        if (sessData?.sessions) setSessions(sessData.sessions);
      })
      .finally(() => setLoading(false));
  }, []);

  const greeting = new Date().getHours() < 12 ? 'Good morning' : 'Good afternoon';
  const localAvg = sessions.length
    ? Math.round(sessions.reduce((a, s) => a + (s.overall_score ?? 0), 0) / sessions.length)
    : null;

  const stats = dash ?? {
    avg_score:       localAvg,
    session_count:   sessions.length,
    streak:          0,
    category_scores: RADAR_CATS.map((cat) => ({ cat, score: 0 })),
    score_trend:     sessions.slice(0, 8).reverse().map((s) => ({ date: s.date, score: s.overall_score ?? 0 })),
  };

  const radarData = (stats.category_scores ?? []).map((r) => ({ cat: r.cat, score: r.score }));

  return (
    <div className="min-h-screen">
      <NavBar user={user} onDashboard={() => {}}>
        <span className="badge bg-radar-primary/15 text-radar-primary border border-radar-primary/30">
          {user?.target_role ?? 'SDE-2'}
        </span>
        <button
          onClick={() => { logout(); navigate('/'); }}
          className="text-xs text-radar-muted hover:text-white transition-colors"
        >
          Sign out
        </button>
        <div
          className="w-8 h-8 rounded-full bg-radar-primary flex items-center justify-center text-white text-sm font-bold cursor-pointer"
          title={user?.display_name}
        >
          {(user?.display_name ?? 'U')[0].toUpperCase()}
        </div>
      </NavBar>

      <main className="max-w-5xl mx-auto px-5 py-8">
        {/* Greeting */}
        <div className="mb-7 animate-in">
          <h2 className="text-2xl font-bold">
            {greeting}, {user?.display_name?.split(' ')[0]} 👋
          </h2>
          {stats.streak > 0 && (
            <p className="text-radar-muted mt-1 text-sm">
              You're on a{' '}
              <span className="text-radar-accent font-semibold">{stats.streak}-day streak</span>.
              Keep it going.
            </p>
          )}
        </div>

        {loading ? (
          <div className="flex justify-center py-20"><Spinner size={32} /></div>
        ) : (
          <>
            {/* Stat cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5 animate-in-1">
              {[
                { label: 'Sessions',      value: stats.session_count ?? 0,                    icon: '📋' },
                { label: 'Avg score',     value: stats.avg_score != null ? `${stats.avg_score}` : '—', icon: '📈' },
                { label: 'Day streak',    value: stats.streak ?? 0,                            icon: '🔥' },
                { label: 'Questions done',value: (stats.session_count ?? 0) * 6,              icon: '✅' },
              ].map(({ label, value, icon }) => (
                <div key={label} className="card text-center py-5">
                  <div className="text-2xl mb-2">{icon}</div>
                  <div className="font-display text-2xl font-bold text-white">{value}</div>
                  <div className="text-xs text-radar-muted mt-1">{label}</div>
                </div>
              ))}
            </div>

            {/* Charts row */}
            <div className="grid md:grid-cols-3 gap-4 mb-5 animate-in-2">
              {/* Score trend */}
              <div className="card md:col-span-2">
                <p className="text-sm font-semibold mb-4">Score trend</p>
                {stats.score_trend?.length > 1 ? (
                  <ResponsiveContainer width="100%" height={160}>
                    <AreaChart data={stats.score_trend}>
                      <defs>
                        <linearGradient id="trendGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%"   stopColor="#3b82f6" stopOpacity={0.28} />
                          <stop offset="100%" stopColor="#3b82f6" stopOpacity={0}    />
                        </linearGradient>
                      </defs>
                      <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis domain={[0, 100]} tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={{ background: '#101827', border: '1px solid rgba(59,130,246,0.2)', borderRadius: 8, fontSize: 12, color: '#f1f5f9' }}
                      />
                      <Area type="monotone" dataKey="score" stroke="#3b82f6" strokeWidth={2} fill="url(#trendGrad)" />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-40 flex items-center justify-center text-radar-muted text-sm">
                    Complete 2+ sessions to see your trend
                  </div>
                )}
              </div>

              {/* CTA + avg */}
              <div className="card flex flex-col items-center justify-center gap-4 py-8">
                <div className={`font-display text-5xl font-bold ${scoreColor(stats.avg_score ?? 0)}`}>
                  {stats.avg_score ?? '—'}
                </div>
                <div className="text-radar-muted text-sm">Average score</div>
                <button
                  onClick={() => navigate('/session/new')}
                  className="btn-primary w-full flex items-center justify-center gap-2"
                >
                  🎯 Start interview
                </button>
              </div>
            </div>

            {/* Category radar */}
            {radarData.some((r) => r.score > 0) && (
              <div className="card mb-5 animate-in-3">
                <p className="text-sm font-semibold mb-4">Category performance</p>
                <ResponsiveContainer width="100%" height={220}>
                  <RadarChart data={radarData}>
                    <PolarGrid stroke="rgba(59,130,246,0.18)" />
                    <PolarAngleAxis dataKey="cat" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                    <Radar
                      dataKey="score"
                      stroke="#3b82f6"
                      strokeWidth={2}
                      fill="#3b82f6"
                      fillOpacity={0.28}
                      isAnimationActive={false}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* Recent sessions */}
            <div className="card animate-in-3">
              <div className="flex items-center justify-between mb-4">
                <p className="text-sm font-semibold">Recent sessions</p>
                <button
                  onClick={() => navigate('/session/new')}
                  className="text-xs text-radar-primary hover:underline"
                >
                  + New session
                </button>
              </div>
              {sessions.length === 0 ? (
                <EmptyState
                  icon="🎯"
                  title="No sessions yet"
                  desc="Complete your first mock interview to see your history here."
                  action={
                    <button onClick={() => navigate('/session/new')} className="btn-primary px-6">
                      Start now
                    </button>
                  }
                />
              ) : (
                sessions.slice(0, 8).map((s, i) => {
                  const score = s.overall_score;
                  const dateLabel = s.date ?? (s.started_at
                    ? new Date(s.started_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
                    : '—');
                  const qCount = s.question_count ?? s.questions ?? 6;
                  return (
                    <div
                      key={s.id}
                      onClick={() => navigate(s.completed_at ? `/results/${s.id}` : `/session/${s.id}`)}
                      className={`flex items-center justify-between py-3 cursor-pointer hover:bg-radar-surface/40 px-2 -mx-2 rounded-lg transition-colors ${
                        i < Math.min(sessions.length, 8) - 1 ? 'border-b border-radar-border' : ''
                      }`}
                    >
                      <div>
                        <div className="text-sm font-semibold text-white">
                          {s.role} · {s.domain}
                          {s.company ? ` · ${s.company}` : ''}
                        </div>
                        <div className="text-xs text-radar-muted mt-0.5">
                          {dateLabel} · {qCount} questions{s.duration ? ` · ${s.duration}` : s.completed_at ? '' : ' · In progress'}
                        </div>
                      </div>
                      <div className={`font-display text-xl font-bold ${score != null ? scoreColor(score) : 'text-radar-muted'}`}>
                        {score ?? '—'}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
