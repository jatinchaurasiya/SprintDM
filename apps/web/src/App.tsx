import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { LayerProvider } from '@astryxdesign/core/Layer';
import { LinkProvider } from '@astryxdesign/core/Link';
import { Center } from '@astryxdesign/core/Center';
import { Spinner } from '@astryxdesign/core/Spinner';
import { VStack } from '@astryxdesign/core/VStack';
import { Text } from '@astryxdesign/core/Text';
import { apiFetch, type AuthMeResponse } from './lib/api';
import { ThemeModeProvider } from './contexts/ThemeModeContext';
import { AppRouterLink } from './components/AppRouterLink';
import { BrandLogo } from './components/BrandLogo';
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
    <Center minHeight={280}>
      <VStack gap={2} align="center">
        <Spinner size="md" />
        <Text type="supporting" color="secondary">
          Loading view
        </Text>
      </VStack>
    </Center>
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

  // A cached account id from a previous user must never be reused.
  useEffect(() => {
    if (
      me &&
      selectedAccountId &&
      !me.igAccounts.some((a) => a.id === selectedAccountId)
    ) {
      setSelectedAccountId(me.igAccounts[0]?.id ?? '');
    }
  }, [me, selectedAccountId]);

  // Any non-auth 401 (expired session mid-use) returns to the login shell.
  useEffect(() => {
    const onExpired = () => {
      setShouldCheckAuth(false);
      setSelectedAccountId('');
      qc.setQueryData(['auth-me'], null);
    };
    window.addEventListener('sprintdm:session-expired', onExpired);
    return () => window.removeEventListener('sprintdm:session-expired', onExpired);
  }, [qc]);

  if (shouldCheckAuth && isLoading) {
    return (
      <Center minHeight="100vh">
        <VStack gap={4} align="center">
          <BrandLogo variant="app-icon" size={56} />
          <Spinner size="lg" />
          <Text type="supporting" color="secondary">
            Loading SprintDm workspace
          </Text>
        </VStack>
      </Center>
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
                setSelectedAccountId('');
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
    <ThemeModeProvider>
      <LayerProvider toast={{ position: 'bottomEnd', maxVisible: 3 }}>
        <QueryClientProvider client={queryClient}>
          <BrowserRouter>
            <LinkProvider component={AppRouterLink}>
              <AppRoutes />
            </LinkProvider>
          </BrowserRouter>
        </QueryClientProvider>
      </LayerProvider>
    </ThemeModeProvider>
  );
}
