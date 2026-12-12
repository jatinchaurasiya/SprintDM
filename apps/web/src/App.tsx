import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { apiFetch, type AuthMeResponse } from './lib/api';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';

const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
const AutomationsPage = lazy(() =>
  import('./pages/AutomationsPage').then((m) => ({
    default: m.AutomationsPage,
  })),
);
const SchedulerPage = lazy(() =>
  import('./pages/SchedulerPage').then((m) => ({ default: m.SchedulerPage })),
);
const BioPage = lazy(() =>
  import('./pages/BioPage').then((m) => ({ default: m.BioPage })),
);
const AnalyticsPage = lazy(() =>
  import('./pages/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage })),
);
const BillingPage = lazy(() =>
  import('./pages/BillingPage').then((m) => ({ default: m.BillingPage })),
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      refetchOnWindowFocus: false,
    },
  },
});

function hasSessionHintCookie(): boolean {
  if (typeof document === 'undefined') return false;
  return document.cookie
    .split(';')
    .some((c) => c.trim().startsWith('sprintdm_logged_in=1'));
}

function PageFallback() {
  return (
    <div className="py-12 text-center text-sm text-zinc-400">Loading...</div>
  );
}

function AppRoutes() {
  const qc = useQueryClient();
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [shouldCheckAuth, setShouldCheckAuth] = useState(() =>
    hasSessionHintCookie(),
  );

  const { data: me, isLoading } = useQuery({
    queryKey: ['auth-me'],
    queryFn: () => apiFetch<AuthMeResponse>('/api/auth/me'),
    enabled: shouldCheckAuth,
    retry: false,
  });

  useEffect(() => {
    if (me?.igAccounts?.length && !selectedAccountId) {
      setSelectedAccountId(me.igAccounts[0]!.id);
    }
  }, [me, selectedAccountId]);

  if (shouldCheckAuth && isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-950 text-zinc-400 text-sm">
        Loading SprintDM...
      </div>
    );
  }

  if (!me) {
    return (
      <Routes>
        <Route
          path="/login"
          element={
            <LoginPage
              onLoggedIn={() => {
                setShouldCheckAuth(true);
                void qc.invalidateQueries({ queryKey: ['auth-me'] });
              }}
            />
          }
        />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        <Route
          element={
            <Layout
              me={me}
              selectedAccountId={selectedAccountId}
              onSelectAccount={setSelectedAccountId}
              onLogout={() => {
                setShouldCheckAuth(false);
                qc.setQueryData(['auth-me'], null);
              }}
            />
          }
        >
          <Route
            path="/dashboard"
            element={
              <DashboardPage me={me} selectedAccountId={selectedAccountId} />
            }
          />
          <Route
            path="/automations"
            element={
              <AutomationsPage me={me} selectedAccountId={selectedAccountId} />
            }
          />
          <Route
            path="/scheduler"
            element={
              <SchedulerPage me={me} selectedAccountId={selectedAccountId} />
            }
          />
          <Route
            path="/bio"
            element={<BioPage me={me} selectedAccountId={selectedAccountId} />}
          />
          <Route
            path="/analytics"
            element={
              <AnalyticsPage me={me} selectedAccountId={selectedAccountId} />
            }
          />
          <Route path="/billing" element={<BillingPage me={me} />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </QueryClientProvider>
  );
}
