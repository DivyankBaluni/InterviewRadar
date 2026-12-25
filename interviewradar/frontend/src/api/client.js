import axios from 'axios';
import { useStore } from '../store';

const BASE = '/api/v1';

const client = axios.create({ baseURL: BASE });

// Attach JWT on every request
client.interceptors.request.use((config) => {
  const token = useStore.getState().token;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Auto-logout on 401
client.interceptors.response.use(
  (r) => r,
  (err) => {
    if (err.response?.status === 401) useStore.getState().logout();
    return Promise.reject(err);
  }
);

// ─── Auth ─────────────────────────────────────────────────────────────────────
export const login = (email, password) =>
  client.post('/auth/login', { email, password }).then((r) => r.data);

export const register = (email, password, displayName) =>
  client.post('/auth/register', { email, password, display_name: displayName }).then((r) => r.data);

// ─── Questions ────────────────────────────────────────────────────────────────
export const getQuestions = (params) =>
  client.get('/questions', { params }).then((r) => r.data);

export const flagQuestion = (id) =>
  client.post(`/questions/${id}/flag`).then((r) => r.data);

// ─── Sessions ─────────────────────────────────────────────────────────────────
export const createSession = (body) =>
  client.post('/sessions', body).then((r) => r.data);

export const submitAnswer = (sessionId, body) =>
  client.post(`/sessions/${sessionId}/answer`, body).then((r) => r.data);

export const getSession = (id) =>
  client.get(`/sessions/${id}`).then((r) => r.data);

export const listSessions = (params) =>
  client.get('/sessions', { params }).then((r) => r.data);

// ─── Dashboard & Profile ──────────────────────────────────────────────────────
export const getDashboard = () =>
  client.get('/users/me/dashboard').then((r) => r.data);

export const updateProfile = (body) =>
  client.patch('/users/me', body).then((r) => r.data);

// ─── Admin ────────────────────────────────────────────────────────────────────
export const triggerScraper = (role, domain) =>
  client.post('/admin/scraper/trigger', { role, domain }).then((r) => r.data);
