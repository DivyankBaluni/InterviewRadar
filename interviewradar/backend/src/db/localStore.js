import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { v4 as uuidv4 } from 'uuid';
import crypto from 'crypto';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_FILE = path.resolve(__dirname, '../../.local-data.json');

const SEED_QUESTIONS = [
  {
    id: '11111111-1111-4111-8111-111111111101',
    text: 'Given an array of integers, find all pairs that sum to a target value. What is the optimal time and space complexity?',
    category: 'DSA',
    difficulty: 'Easy',
    target_role: ['SDE', 'SDE-2'],
    company_tags: ['Google', 'Amazon'],
    source: 'manual',
    scraped_at: new Date().toISOString(),
    freshness_score: 95,
    is_active: true,
    flag_count: 0,
    hint: 'Consider trading O(n) extra space for O(n) lookup time with a hash set.',
  },
  {
    id: '11111111-1111-4111-8111-111111111102',
    text: 'Design a URL shortener like bit.ly. Walk through the entire system architecture including storage, caching, and analytics.',
    category: 'System Design',
    difficulty: 'Medium',
    target_role: ['SDE-2', 'SDE'],
    company_tags: ['Meta', 'Stripe'],
    source: 'reddit',
    scraped_at: new Date().toISOString(),
    freshness_score: 94,
    is_active: true,
    flag_count: 0,
    hint: 'Think about base62 encoding, read-to-write ratio, and cache eviction.',
  },
  {
    id: '11111111-1111-4111-8111-111111111103',
    text: 'Tell me about a time you disagreed with a technical decision your team made. How did you handle it?',
    category: 'Behavioral',
    difficulty: 'Medium',
    target_role: ['SDE', 'SDE-2', 'PM'],
    company_tags: ['Amazon', 'Google'],
    source: 'glassdoor',
    scraped_at: new Date().toISOString(),
    freshness_score: 92,
    is_active: true,
    flag_count: 0,
    hint: 'Use the STAR framework and emphasize data-driven alignment and outcome.',
  },
  {
    id: '11111111-1111-4111-8111-111111111104',
    text: 'Implement an LRU cache with O(1) get and put operations.',
    category: 'DSA',
    difficulty: 'Medium',
    target_role: ['SDE', 'SDE-2'],
    company_tags: ['Google', 'Meta', 'Amazon'],
    source: 'reddit',
    scraped_at: new Date().toISOString(),
    freshness_score: 96,
    is_active: true,
    flag_count: 0,
    hint: 'Combine a hash map for O(1) lookup with a doubly linked list for O(1) eviction.',
  },
  {
    id: '11111111-1111-4111-8111-111111111105',
    text: 'Design a distributed rate limiter that can handle 1 million requests per second across multiple data centers.',
    category: 'System Design',
    difficulty: 'Hard',
    target_role: ['SDE-2'],
    company_tags: ['Stripe', 'Uber'],
    source: 'blind',
    scraped_at: new Date().toISOString(),
    freshness_score: 91,
    is_active: true,
    flag_count: 0,
    hint: 'Compare token bucket vs sliding window log and discuss Redis atomicity.',
  },
  {
    id: '11111111-1111-4111-8111-111111111106',
    text: 'Write SQL to find the top 3 products by revenue for each region, where revenue is calculated from an orders table.',
    category: 'SQL',
    difficulty: 'Medium',
    target_role: ['DS', 'SDE'],
    company_tags: ['Amazon', 'Stripe'],
    source: 'manual',
    scraped_at: new Date().toISOString(),
    freshness_score: 90,
    is_active: true,
    flag_count: 0,
    hint: 'Use a CTE with SUM() GROUP BY followed by DENSE_RANK() OVER (PARTITION BY region ...).',
  },
  {
    id: '11111111-1111-4111-8111-111111111107',
    text: 'How would you prioritize a backlog with competing requests from 3 different enterprise customers?',
    category: 'Product',
    difficulty: 'Medium',
    target_role: ['PM'],
    company_tags: ['Airbnb', 'Stripe'],
    source: 'glassdoor',
    scraped_at: new Date().toISOString(),
    freshness_score: 89,
    is_active: true,
    flag_count: 0,
    hint: 'Frame around RICE/impact vs effort, strategic alignment, and platform reusability.',
  },
  {
    id: '11111111-1111-4111-8111-111111111108',
    text: 'How would you design an ML pipeline to detect fraudulent transactions in real time with < 50ms p99 latency?',
    category: 'ML',
    difficulty: 'Hard',
    target_role: ['DS', 'SDE-2'],
    company_tags: ['Stripe', 'OpenAI'],
    source: 'reddit',
    scraped_at: new Date().toISOString(),
    freshness_score: 93,
    is_active: true,
    flag_count: 0,
    hint: 'Separate online feature store lookups from async model retraining and threshold tuning.',
  },
];

function hashPassword(password) {
  return crypto.createHash('sha256').update(String(password)).digest('hex');
}

function defaultState() {
  return {
    users: [
      {
        id: '00000000-0000-4000-8000-000000000001',
        email: 'demo@interviewradar.dev',
        password_hash: hashPassword('demo1234'),
        display_name: 'Demo Candidate',
        target_role: 'SDE-2',
        target_domain: 'Backend',
        target_company: 'Google',
        difficulty: 'Mid',
        streak: 1,
        last_active_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
        user_metadata: { role: 'user' },
      },
    ],
    sessions: [],
    evaluations: [],
    questions: SEED_QUESTIONS,
    tokens: {},
  };
}

function loadState() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.questions)) {
        return parsed;
      }
    }
  } catch {
    // Fall back to fresh state if file is unreadable
  }
  const fresh = defaultState();
  saveState(fresh);
  return fresh;
}

function saveState(state) {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2), 'utf8');
  } catch {
    // Ignore write failures in read-only environments
  }
}

function sanitizeUser(u) {
  if (!u) return null;
  const { password_hash: _pw, ...rest } = u;
  return rest;
}

export const localStore = {
  register(email, password, displayName) {
    const state = loadState();
    const existing = state.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
    if (existing) {
      return { error: { message: 'User already registered with this email' } };
    }
    const user = {
      id: uuidv4(),
      email,
      password_hash: hashPassword(password),
      display_name: displayName || email.split('@')[0],
      target_role: 'SDE-2',
      target_domain: 'Backend',
      target_company: null,
      difficulty: 'Mid',
      streak: 0,
      last_active_at: null,
      created_at: new Date().toISOString(),
      user_metadata: { role: 'user' },
    };
    const token = `local_${uuidv4()}`;
    state.users.push(user);
    state.tokens[token] = user.id;
    saveState(state);
    return { user: sanitizeUser(user), access_token: token, refresh_token: token };
  },

  login(email, password) {
    const state = loadState();
    const user = state.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
    if (!user || user.password_hash !== hashPassword(password)) {
      return { error: { message: 'Invalid login credentials' } };
    }
    const token = `local_${uuidv4()}`;
    state.tokens[token] = user.id;
    saveState(state);
    return { user: sanitizeUser(user), access_token: token, refresh_token: token };
  },

  getUserByToken(token) {
    const state = loadState();
    const userId = state.tokens[token];
    if (!userId) return null;
    const user = state.users.find((u) => u.id === userId);
    return sanitizeUser(user);
  },

  getUserById(userId) {
    const state = loadState();
    return sanitizeUser(state.users.find((u) => u.id === userId));
  },

  updateUser(userId, updates) {
    const state = loadState();
    const idx = state.users.findIndex((u) => u.id === userId);
    if (idx === -1) return null;
    state.users[idx] = { ...state.users[idx], ...updates, updated_at: new Date().toISOString() };
    saveState(state);
    return sanitizeUser(state.users[idx]);
  },

  listQuestions({ role, difficulty, company, offset = 0, limit = 20 }) {
    const state = loadState();
    let list = state.questions.filter((q) => q.is_active && q.freshness_score > 10);
    if (role) list = list.filter((q) => !q.target_role?.length || q.target_role.includes(role));
    if (difficulty && difficulty !== 'Any') list = list.filter((q) => q.difficulty === difficulty);
    if (company) list = list.filter((q) => q.company_tags?.includes(company));
    list.sort((a, b) => b.freshness_score - a.freshness_score);
    return list.slice(offset, offset + limit);
  },

  flagQuestion(id) {
    const state = loadState();
    const q = state.questions.find((item) => item.id === id);
    if (!q) return null;
    q.flag_count = (q.flag_count ?? 0) + 1;
    if (q.flag_count >= 5) q.is_active = false;
    saveState(state);
    return q;
  },

  createSession(session) {
    const state = loadState();
    state.sessions.push(session);
    saveState(state);
    return session;
  },

  getSession(sessionId, userId) {
    const state = loadState();
    return state.sessions.find((s) => s.id === sessionId && s.user_id === userId) ?? null;
  },

  updateSession(sessionId, updates) {
    const state = loadState();
    const idx = state.sessions.findIndex((s) => s.id === sessionId);
    if (idx === -1) return null;
    state.sessions[idx] = { ...state.sessions[idx], ...updates };
    saveState(state);
    return state.sessions[idx];
  },

  listSessions(userId, { offset = 0, limit = 20 } = {}) {
    const state = loadState();
    return state.sessions
      .filter((s) => s.user_id === userId)
      .sort((a, b) => new Date(b.started_at) - new Date(a.started_at))
      .slice(offset, offset + limit);
  },

  listCompletedSessions(userId, limit = 60) {
    const state = loadState();
    return state.sessions
      .filter((s) => s.user_id === userId && s.completed_at)
      .sort((a, b) => new Date(b.started_at) - new Date(a.started_at))
      .slice(0, limit);
  },

  createEvaluation(evaluation) {
    const state = loadState();
    state.evaluations.push(evaluation);
    saveState(state);
    return evaluation;
  },

  listEvaluationsBySession(sessionId) {
    const state = loadState();
    return state.evaluations
      .filter((e) => e.session_id === sessionId)
      .sort((a, b) => new Date(a.evaluated_at) - new Date(b.evaluated_at));
  },

  listEvaluationsBySessionIds(sessionIds) {
    const state = loadState();
    const set = new Set(sessionIds);
    return state.evaluations.filter((e) => set.has(e.session_id));
  },

  getStats() {
    const state = loadState();
    return {
      active_questions: state.questions.filter((q) => q.is_active).length,
      total_sessions: state.sessions.length,
      total_users: state.users.length,
    };
  },

  deleteQuestion(id) {
    const state = loadState();
    state.questions = state.questions.filter((q) => q.id !== id);
    saveState(state);
  },
};
