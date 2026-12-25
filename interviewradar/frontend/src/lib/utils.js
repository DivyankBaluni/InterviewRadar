// ─── Freshness ────────────────────────────────────────────────────────────────

/**
 * Compute freshness score: 100 * exp(-λ * days)
 * λ = 0.03 → ~50% at 23 days, ~5% at 100 days
 */
export function computeFreshness(scrapedAt, lambda = 0.03) {
  const days = (Date.now() - new Date(scrapedAt).getTime()) / 86400000;
  return Math.round(100 * Math.exp(-lambda * days));
}

export function freshnessLabel(score) {
  if (score >= 85) return { label: 'Hot',    color: 'text-red-400',    dot: '🔴' };
  if (score >= 60) return { label: 'Recent', color: 'text-amber-400',  dot: '🟡' };
  return              { label: 'Archive', color: 'text-radar-muted', dot: '⚫' };
}

// ─── Category mapping ─────────────────────────────────────────────────────────

export const CATEGORY_CLASS = {
  DSA:            'tag-dsa',
  'System Design':'tag-system',
  Behavioral:     'tag-behav',
  SQL:            'tag-sql',
  Product:        'tag-product',
  ML:             'tag-ml',
};

export const CATEGORIES = Object.keys(CATEGORY_CLASS);

// ─── Score helpers ────────────────────────────────────────────────────────────

export function scoreColor(score) {
  if (score >= 75) return 'text-radar-green';
  if (score >= 50) return 'text-radar-accent';
  return 'text-radar-red';
}

export function scoreBorderColor(score) {
  if (score >= 75) return 'border-radar-green';
  if (score >= 50) return 'border-radar-accent';
  return 'border-radar-red';
}

export function scoreLabel(score) {
  if (score >= 80) return 'Excellent';
  if (score >= 70) return 'Strong';
  if (score >= 55) return 'Good';
  if (score >= 40) return 'Fair';
  return 'Needs work';
}

// ─── Misc ─────────────────────────────────────────────────────────────────────

export const ROLES = [
  { id: 'SDE',   label: 'Software Engineer', domains: ['Backend', 'Frontend', 'Fullstack', 'Mobile'] },
  { id: 'SDE-2', label: 'Senior SWE',        domains: ['Backend', 'Systems', 'Fullstack', 'Infrastructure'] },
  { id: 'PM',    label: 'Product Manager',   domains: ['Consumer', 'B2B', 'Platform', 'Growth'] },
  { id: 'DS',    label: 'Data Scientist',    domains: ['ML Engineering', 'Analytics', 'Research', 'MLOps'] },
];

export const COMPANIES = [
  'Any company', 'Google', 'Meta', 'Amazon', 'Microsoft',
  'Apple', 'Netflix', 'Stripe', 'Uber', 'Airbnb', 'OpenAI',
];

export const DIFFICULTIES = [
  { id: 'Entry',  label: 'Entry',  desc: '0–2 yrs' },
  { id: 'Mid',    label: 'Mid',    desc: '2–5 yrs' },
  { id: 'Senior', label: 'Senior', desc: '5+ yrs'  },
];

export function formatDuration(ms) {
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return `${m}:${String(s).padStart(2, '0')}`;
}
