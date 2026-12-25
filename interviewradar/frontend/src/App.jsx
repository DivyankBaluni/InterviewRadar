import { Routes, Route, Navigate } from 'react-router-dom';
import { useStore } from './store';
import LandingView     from './views/LandingView';
import OnboardingView  from './views/OnboardingView';
import DashboardView   from './views/DashboardView';
import SessionSetup    from './views/SessionSetupView';
import InterviewView   from './views/InterviewView';
import ResultsView     from './views/ResultsView';

function PrivateRoute({ children }) {
  const token = useStore((s) => s.token);
  return token ? children : <Navigate to="/" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/"           element={<LandingView />} />
      <Route path="/onboarding" element={<PrivateRoute><OnboardingView /></PrivateRoute>} />
      <Route path="/dashboard"  element={<PrivateRoute><DashboardView /></PrivateRoute>} />
      <Route path="/session/new" element={<PrivateRoute><SessionSetup /></PrivateRoute>} />
      <Route path="/session/:id" element={<PrivateRoute><InterviewView /></PrivateRoute>} />
      <Route path="/results/:id" element={<PrivateRoute><ResultsView /></PrivateRoute>} />
      <Route path="*"            element={<Navigate to="/" replace />} />
    </Routes>
  );
}
