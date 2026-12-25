import { CATEGORY_CLASS, freshnessLabel } from '../lib/utils';

// ─── FreshnessBadge ───────────────────────────────────────────────────────────
export function FreshnessBadge({ score }) {
  const { label, color } = freshnessLabel(score);
  return (
    <span className={`badge bg-radar-surface border border-radar-border ${color} text-xs`}>
      {label} · {score}
    </span>
  );
}

// ─── CategoryBadge ────────────────────────────────────────────────────────────
export function CategoryBadge({ cat }) {
  return <span className={CATEGORY_CLASS[cat] ?? 'tag-dsa'}>{cat}</span>;
}

// ─── DifficultyBadge ──────────────────────────────────────────────────────────
export function DifficultyBadge({ difficulty }) {
  const cls = {
    Easy:   'badge bg-emerald-500/15 text-emerald-300 border border-emerald-500/20',
    Medium: 'badge bg-amber-500/15 text-amber-300 border border-amber-500/20',
    Hard:   'badge bg-red-500/15 text-red-300 border border-red-500/20',
  }[difficulty] ?? 'badge bg-radar-surface text-radar-dim border border-radar-border';
  return <span className={cls}>{difficulty}</span>;
}

// ─── ScoreCircle ──────────────────────────────────────────────────────────────
export function ScoreCircle({ score, size = 100 }) {
  const r = (size / 2) - 8;
  const circ = 2 * Math.PI * r;
  const dash = circ * (score / 100);
  const color = score >= 75 ? '#10b981' : score >= 50 ? '#f59e0b' : '#ef4444';

  return (
    <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={6} />
      <circle
        cx={size / 2} cy={size / 2} r={r}
        fill="none" stroke={color} strokeWidth={6}
        strokeDasharray={`${dash} ${circ}`}
        strokeLinecap="round"
        style={{ transition: 'stroke-dasharray 1.2s cubic-bezier(.4,0,.2,1)' }}
      />
      <text
        x="50%" y="50%"
        dominantBaseline="central" textAnchor="middle"
        style={{ transform: 'rotate(90deg)', transformOrigin: 'center', fill: color, fontSize: size * 0.28, fontWeight: 700, fontFamily: 'Syne, sans-serif' }}
      >
        {score}
      </text>
    </svg>
  );
}

// ─── DimBar ───────────────────────────────────────────────────────────────────
export function DimBar({ label, score, max, color, delay = 0 }) {
  const pct = Math.round((score / max) * 100);
  return (
    <div className="mb-3">
      <div className="flex justify-between text-sm mb-1.5">
        <span className="text-radar-muted">{label}</span>
        <span className="font-semibold" style={{ color }}>
          {score}<span className="text-radar-muted font-normal">/{max}</span>
        </span>
      </div>
      <div className="h-1.5 bg-radar-surface rounded-full overflow-hidden">
        <div
          className="h-full rounded-full score-bar"
          style={{ '--target-w': `${pct}%`, background: color, animationDelay: `${delay}s` }}
        />
      </div>
    </div>
  );
}

// ─── NavBar ───────────────────────────────────────────────────────────────────
export function NavBar({ user, onDashboard, children }) {
  return (
    <nav className="border-b border-radar-border bg-radar-surface/70 backdrop-blur-sm sticky top-0 z-20">
      <div className="max-w-5xl mx-auto px-5 h-14 flex items-center justify-between">
        <button
          onClick={onDashboard}
          className="font-display text-lg font-bold tracking-tight text-white hover:text-radar-primary transition-colors"
        >
          Interview<span className="text-radar-primary">Radar</span>
        </button>
        <div className="flex items-center gap-3">{children}</div>
      </div>
    </nav>
  );
}

// ─── Spinner ──────────────────────────────────────────────────────────────────
export function Spinner({ size = 20 }) {
  return (
    <svg
      width={size} height={size} viewBox="0 0 24 24" fill="none"
      className="animate-spin" stroke="currentColor" strokeWidth={2}
    >
      <circle cx="12" cy="12" r="10" opacity={0.25} />
      <path d="M12 2a10 10 0 0 1 10 10" strokeLinecap="round" />
    </svg>
  );
}

// ─── EmptyState ───────────────────────────────────────────────────────────────
export function EmptyState({ icon, title, desc, action }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="text-4xl mb-4">{icon}</div>
      <h3 className="text-lg font-semibold text-white mb-2">{title}</h3>
      <p className="text-radar-muted text-sm max-w-xs mb-6">{desc}</p>
      {action}
    </div>
  );
}

// ─── ProgressBar ──────────────────────────────────────────────────────────────
export function ProgressBar({ value, max, color = 'bg-radar-primary' }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="h-1 bg-radar-surface rounded-full overflow-hidden">
      <div
        className={`h-full rounded-full transition-all duration-500 ${color}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
