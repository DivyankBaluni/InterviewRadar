import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../store';
import { createSession } from '../api/client';
import { NavBar, Spinner } from '../components';
import { ROLES, COMPANIES, DIFFICULTIES } from '../lib/utils';

export default function SessionSetupView() {
  const navigate = useNavigate();
  const user     = useStore((s) => s.user);
  const prefs    = useStore((s) => s.prefs);
  const setPrefs = useStore((s) => s.setPrefs);

  const [role,    setRole]    = useState(prefs.role       ?? 'SDE-2');
  const [domain,  setDomain]  = useState(prefs.domain     ?? 'Backend');
  const [company, setCompany] = useState(prefs.company    ?? 'Any company');
  const [diff,    setDiff]    = useState(prefs.difficulty  ?? 'Mid');
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState(null);

  const domains = ROLES.find((r) => r.id === role)?.domains ?? [];

  const start = async () => {
    setLoading(true); setError(null);
    try {
      setPrefs({ role, domain, company, difficulty: diff });
      const data = await createSession({ role, domain, company: company !== 'Any company' ? company : null, difficulty: diff });
      navigate(`/session/${data.session_id}`);
    } catch (err) {
      setError(err.response?.data?.error ?? 'Failed to start session. Please try again.');
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen">
      <NavBar user={user} onDashboard={() => navigate('/dashboard')}>
        <button onClick={() => navigate('/dashboard')} className="text-sm text-radar-muted hover:text-white transition-colors">
          ← Dashboard
        </button>
      </NavBar>

      <main className="max-w-lg mx-auto px-5 py-12">
        <h2 className="text-2xl font-bold mb-2 animate-in">Configure your session</h2>
        <p className="text-radar-muted text-sm mb-8 animate-in">
          AI generates 6 fresh questions from real interview reports. Estimated time: 20–35 min.
        </p>

        <div className="card p-6 animate-in-1">
          {/* Role */}
          <div className="mb-6">
            <label className="block text-xs text-radar-muted uppercase tracking-widest mb-3">Role</label>
            <div className="flex flex-wrap gap-2">
              {ROLES.map((r) => (
                <button
                  key={r.id}
                  onClick={() => { setRole(r.id); setDomain(ROLES.find((x) => x.id === r.id).domains[0]); }}
                  className={`px-4 py-2 rounded-lg text-sm font-semibold border transition-all ${
                    role === r.id
                      ? 'bg-radar-primary/15 border-radar-primary text-radar-primary'
                      : 'bg-transparent border-radar-border text-radar-dim hover:border-radar-primary/40'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          {/* Domain */}
          <div className="mb-6">
            <label className="block text-xs text-radar-muted uppercase tracking-widest mb-3">Domain</label>
            <div className="flex flex-wrap gap-2">
              {domains.map((d) => (
                <button
                  key={d}
                  onClick={() => setDomain(d)}
                  className={`px-4 py-2 rounded-lg text-sm font-semibold border transition-all ${
                    domain === d
                      ? 'bg-radar-purple/15 border-radar-purple text-radar-purple'
                      : 'bg-transparent border-radar-border text-radar-dim hover:border-radar-purple/40'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          {/* Company + Difficulty */}
          <div className="grid grid-cols-2 gap-4 mb-6">
            <div>
              <label className="block text-xs text-radar-muted uppercase tracking-widest mb-3">Company</label>
              <select
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                className="input"
              >
                {COMPANIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-radar-muted uppercase tracking-widest mb-3">Difficulty</label>
              <div className="flex gap-2">
                {DIFFICULTIES.map((d) => (
                  <button
                    key={d.id}
                    onClick={() => setDiff(d.id)}
                    className={`flex-1 py-2 rounded-lg text-xs font-semibold border transition-all ${
                      diff === d.id
                        ? 'bg-radar-green/15 border-radar-green text-radar-green'
                        : 'bg-transparent border-radar-border text-radar-muted hover:border-radar-green/40'
                    }`}
                  >
                    {d.id}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Session info */}
          <div className="bg-radar-surface rounded-lg px-4 py-3 mb-5 text-xs text-radar-muted leading-relaxed">
            <span className="text-white font-semibold">What to expect:</span>{' '}
            6 AI-generated questions mixing {role === 'PM' ? 'product, behavioral, and analytical' : 'DSA, system design, and behavioral'} topics.
            Each answer is scored on 4 dimensions with actionable feedback.
          </div>

          {error && (
            <div className="bg-red-500/10 border border-red-500/25 text-red-400 text-sm rounded-lg px-4 py-3 mb-4">
              {error}
            </div>
          )}

          <button
            onClick={start}
            disabled={loading}
            className="btn-primary w-full flex items-center justify-center gap-2 py-3"
          >
            {loading ? <><Spinner size={18} /> Generating questions…</> : '🎯 Begin interview'}
          </button>
        </div>
      </main>
    </div>
  );
}
