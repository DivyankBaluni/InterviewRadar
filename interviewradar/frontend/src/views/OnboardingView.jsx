import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../store';
import { updateProfile } from '../api/client';
import { ROLES, COMPANIES, DIFFICULTIES } from '../lib/utils';

const STEP_LABELS = [
  'What role are you preparing for?',
  'Tell us about your focus.',
  'Set your experience level.',
];

export default function OnboardingView() {
  const [step, setStep]     = useState(0);
  const [role, setRole]     = useState(null);
  const [domain, setDomain] = useState(null);
  const [company, setCompany] = useState('Any company');
  const [difficulty, setDiff] = useState('Mid');

  const setPrefs = useStore((s) => s.setPrefs);
  const setUser  = useStore((s) => s.setUser);
  const user     = useStore((s) => s.user);
  const token    = useStore((s) => s.token);
  const navigate = useNavigate();

  const roleObj  = ROLES.find((r) => r.id === role);
  const domains  = roleObj?.domains ?? [];

  const pickRole = (id) => {
    setRole(id);
    setDomain(ROLES.find((r) => r.id === id).domains[0]);
    setStep(1);
  };

  const finish = async () => {
    setPrefs({ role, domain, company, difficulty });
    try {
      const updated = await updateProfile({
        target_role: role,
        target_domain: domain,
        target_company: company !== 'Any company' ? company : null,
        difficulty,
      });
      if (updated) setUser({ ...user, ...updated }, token);
    } catch {
      // Non-fatal: preferences are still saved locally
    }
    navigate('/dashboard');
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6">
      <div className="w-full max-w-xl">
        {/* Logo */}
        <div className="flex items-center gap-2 mb-8">
          <span className="font-display text-lg font-bold">
            Interview<span className="text-radar-primary">Radar</span>
          </span>
        </div>

        {/* Progress */}
        <div className="h-0.5 bg-radar-surface rounded-full mb-8">
          <div
            className="h-full bg-radar-primary rounded-full transition-all duration-500"
            style={{ width: `${((step + 1) / 3) * 100}%` }}
          />
        </div>

        <p className="text-xs text-radar-muted mb-2 uppercase tracking-widest">Step {step + 1} of 3</p>
        <h2 className="text-2xl font-bold mb-6 animate-in">
          {step === 0
            ? `Hi ${user?.display_name?.split(' ')[0] ?? 'there'}. ${STEP_LABELS[0]}`
            : STEP_LABELS[step]}
        </h2>

        {/* ── Step 0: Role ── */}
        {step === 0 && (
          <div className="grid grid-cols-2 gap-3 animate-in">
            {ROLES.map((r) => (
              <button
                key={r.id}
                onClick={() => pickRole(r.id)}
                className={`card-hover text-left p-5 rounded-xl transition-all ${
                  role === r.id ? 'border-radar-primary/60 bg-radar-primary/5' : ''
                }`}
              >
                <div className="text-xl mb-2">
                  {{ SDE: '⚙️', 'SDE-2': '🔧', PM: '📱', DS: '📊' }[r.id]}
                </div>
                <div className="font-semibold text-sm text-white">{r.label}</div>
                <div className="text-xs text-radar-muted mt-1">{r.domains.join(' · ')}</div>
              </button>
            ))}
          </div>
        )}

        {/* ── Step 1: Domain + Company ── */}
        {step === 1 && (
          <div className="animate-in">
            <p className="text-xs text-radar-muted uppercase tracking-widest mb-3">Specialization</p>
            <div className="flex flex-wrap gap-2 mb-6">
              {domains.map((d) => (
                <button
                  key={d}
                  onClick={() => setDomain(d)}
                  className={`px-4 py-2 rounded-full text-sm font-semibold border transition-all ${
                    domain === d
                      ? 'bg-radar-primary/20 border-radar-primary text-radar-primary'
                      : 'bg-transparent border-radar-border text-radar-dim hover:border-radar-primary/40'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>

            <p className="text-xs text-radar-muted uppercase tracking-widest mb-3">Target company</p>
            <div className="flex flex-wrap gap-2 mb-8">
              {COMPANIES.map((c) => (
                <button
                  key={c}
                  onClick={() => setCompany(c)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                    company === c
                      ? 'bg-radar-accent/15 border-radar-accent text-radar-accent'
                      : 'bg-transparent border-radar-border text-radar-muted hover:border-radar-accent/30'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>

            <button
              onClick={() => domain && setStep(2)}
              disabled={!domain}
              className="btn-primary w-full"
            >
              Continue →
            </button>
          </div>
        )}

        {/* ── Step 2: Difficulty ── */}
        {step === 2 && (
          <div className="animate-in">
            <div className="grid grid-cols-3 gap-3 mb-8">
              {DIFFICULTIES.map((d) => (
                <button
                  key={d.id}
                  onClick={() => setDiff(d.id)}
                  className={`card text-center py-6 cursor-pointer rounded-xl transition-all ${
                    difficulty === d.id
                      ? 'border-radar-green/60 bg-radar-green/5'
                      : 'card-hover'
                  }`}
                >
                  <div className="text-xl mb-2">
                    {{ Entry: '🌱', Mid: '⚡', Senior: '🔥' }[d.id]}
                  </div>
                  <div className="font-bold text-white text-sm">{d.label}</div>
                  <div className="text-xs text-radar-muted mt-1">{d.desc}</div>
                </button>
              ))}
            </div>
            <button onClick={finish} className="btn-primary w-full">
              Go to dashboard →
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
