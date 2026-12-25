import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../store';
import { login, register } from '../api/client';
import { Spinner } from '../components';

export default function LandingView() {
  const [mode, setMode]   = useState('login'); // 'login' | 'register'
  const [email, setEmail] = useState('');
  const [pass, setPass]   = useState('');
  const [name, setName]   = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState(null);

  const setUser    = useStore((s) => s.setUser);
  const navigate   = useNavigate();

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true); setError(null);
    try {
      let data;
      if (mode === 'login') {
        data = await login(email, pass);
      } else {
        data = await register(email, pass, name);
      }
      if (data.requires_confirmation || !data.access_token) {
        setError('Account created! Please check your email to confirm your account, then sign in.');
        setMode('login');
        setLoading(false);
        return;
      }
      setUser(data.user, data.access_token);
      navigate(data.is_new ? '/onboarding' : '/dashboard');
    } catch (err) {
      setError(err.response?.data?.error ?? 'Something went wrong. Please try again.');
    }
    setLoading(false);
  };

  const loginDemo = async () => {
    setLoading(true); setError(null);
    try {
      const data = await login('demo@interviewradar.dev', 'demo1234');
      setUser(data.user, data.access_token);
      navigate('/dashboard');
    } catch (err) {
      setError(err.response?.data?.error ?? 'Demo login unavailable.');
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6 radar-bg">
      {/* Background rings */}
      <div className="fixed bottom-[-15%] right-[-8%] w-[600px] h-[600px] rounded-full border border-radar-primary/5 pointer-events-none" />
      <div className="fixed bottom-[-5%] right-[-3%] w-[420px] h-[420px] rounded-full border border-radar-primary/8 pointer-events-none animate-pulse-slow" />

      {/* Logo */}
      <div className="animate-in mb-10 text-center">
        <h1 className="font-display text-5xl font-bold tracking-tight">
          Interview<span className="text-radar-primary">Radar</span>
        </h1>
        <p className="mt-4 text-radar-muted text-base max-w-md leading-relaxed">
          Fresh interview questions scraped from Reddit, Glassdoor, and Blind — validated by AI, scored with a rubric.
        </p>
      </div>

      {/* Card */}
      <div className="animate-in-1 w-full max-w-sm card p-7">
        {/* Tabs */}
        <div className="flex gap-1 bg-radar-surface rounded-lg p-1 mb-6">
          {['login', 'register'].map((m) => (
            <button
              key={m}
              onClick={() => { setMode(m); setError(null); }}
              className={`flex-1 py-1.5 rounded-md text-sm font-semibold transition-all duration-150 ${
                mode === m
                  ? 'bg-radar-primary text-white shadow'
                  : 'text-radar-muted hover:text-white'
              }`}
            >
              {m === 'login' ? 'Sign in' : 'Create account'}
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="flex flex-col gap-4">
          {mode === 'register' && (
            <div>
              <label htmlFor="auth-name" className="block text-xs text-radar-muted mb-1.5 uppercase tracking-wider">Display Name</label>
              <input id="auth-name" name="display_name" autoComplete="name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Arjun Sharma" required />
            </div>
          )}
          <div>
            <label htmlFor="auth-email" className="block text-xs text-radar-muted mb-1.5 uppercase tracking-wider">Email</label>
            <input id="auth-email" name="email" type="email" autoComplete="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" required />
          </div>
          <div>
            <label htmlFor="auth-password" className="block text-xs text-radar-muted mb-1.5 uppercase tracking-wider">Password</label>
            <input id="auth-password" name="password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} className="input" value={pass} onChange={(e) => setPass(e.target.value)} placeholder="••••••••" required minLength={6} />
          </div>

          {error && (
            <div className="bg-red-500/10 border border-red-500/25 text-red-400 text-sm rounded-lg px-4 py-3">
              {error}
            </div>
          )}

          <button type="submit" className="btn-primary flex items-center justify-center gap-2 mt-1" disabled={loading}>
            {loading ? <Spinner size={18} /> : null}
            {mode === 'login' ? 'Sign in' : 'Create account'}
          </button>

          {mode === 'login' && (
            <button
              type="button"
              onClick={loginDemo}
              disabled={loading}
              className="btn-ghost text-xs py-2 text-radar-muted hover:text-white"
            >
              Try demo account
            </button>
          )}
        </form>
      </div>

      <p className="animate-in-2 mt-6 text-xs text-radar-muted">
        Questions powered by AI · Sessions saved securely
      </p>
    </div>
  );
}
