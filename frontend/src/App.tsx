import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { ThemeProvider } from './context/ThemeContext.tsx';
import { AboutPage } from './pages/AboutPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { HomePage } from './pages/HomePage.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { NotFoundPage } from './pages/NotFoundPage.tsx';
import { PrivacyPage } from './pages/PrivacyPage.tsx';
import { ProfilePage } from './pages/ProfilePage.tsx';
import { RegisterPage } from './pages/RegisterPage.tsx';

function SessionLoader() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-50 dark:bg-zinc-950">
      <div className="h-7 w-7 animate-spin rounded-full border-2 border-slate-300 border-t-slate-900 dark:border-zinc-700 dark:border-t-zinc-100" />
    </div>
  );
}

function SessionReconnectCard({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-50 px-4 dark:bg-zinc-950">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <p className="text-sm font-medium text-slate-900 dark:text-zinc-100">{message}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 min-h-11 w-full rounded-lg bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
        >
          Retry connection
        </button>
      </div>
    </div>
  );
}

/**
 * Smart root: guests see the public landing page (/), while signed-in users land directly on Today.
 */
function RootRoute() {
  const { user, loading, sessionError, retrySession } = useAuth();
  if (loading) return <SessionLoader />;
  if (!user && sessionError) {
    return <SessionReconnectCard message={sessionError} onRetry={retrySession} />;
  }
  return user ? <DashboardPage /> : <HomePage />;
}

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading, sessionError, retrySession } = useAuth();
  if (loading) return <SessionLoader />;
  if (!user && sessionError) {
    return <SessionReconnectCard message={sessionError} onRetry={retrySession} />;
  }
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function PublicOnlyRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <SessionLoader />;
  if (user) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Smart root: public landing page for guests, Today workspace for signed-in users */}
            <Route path="/" element={<RootRoute />} />

            {/* Public indexable pages */}
            <Route path="/about" element={<AboutPage />} />
            <Route path="/privacy-terms" element={<PrivacyPage />} />
            <Route path="/privacy" element={<Navigate to="/privacy-terms" replace />} />

            {/* Guest-only authentication routes (noindex) */}
            <Route
              path="/login"
              element={
                <PublicOnlyRoute>
                  <LoginPage />
                </PublicOnlyRoute>
              }
            />
            <Route
              path="/register"
              element={
                <PublicOnlyRoute>
                  <RegisterPage />
                </PublicOnlyRoute>
              }
            />

            {/* Protected private application routes (noindex) */}
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <DashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/calendar"
              element={
                <ProtectedRoute>
                  <DashboardPage forcedView="calendar" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <ProfilePage />
                </ProtectedRoute>
              }
            />

            {/* Helpful 404 fallback (noindex) */}
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
