import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const useStore = create(
  persist(
    (set, get) => ({
      // ─── Auth ────────────────────────────────────────────────────────────────
      user: null,
      token: null,
      setUser: (user, token) => set({ user, token }),
      logout: () => set({ user: null, token: null, sessions: [] }),

      // ─── Preferences (onboarding) ────────────────────────────────────────────
      prefs: { role: 'SDE-2', domain: 'Backend', company: 'Any company', difficulty: 'Mid' },
      setPrefs: (prefs) => set((s) => ({ prefs: { ...s.prefs, ...prefs } })),

      // ─── Active session ───────────────────────────────────────────────────────
      activeSession: null,
      setActiveSession: (session) => set({ activeSession: session }),
      updateSession: (patch) =>
        set((s) => ({ activeSession: s.activeSession ? { ...s.activeSession, ...patch } : null })),
      clearSession: () => set({ activeSession: null }),

      // ─── Session history ──────────────────────────────────────────────────────
      sessions: [],
      addSession: (session) =>
        set((s) => ({ sessions: [session, ...s.sessions].slice(0, 50) })),
    }),
    {
      name: 'ir-store',
      partialize: (s) => ({ user: s.user, token: s.token, prefs: s.prefs, sessions: s.sessions }),
    }
  )
);
