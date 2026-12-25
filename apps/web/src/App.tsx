import { lazy, Suspense, useEffect, useState } from 'react';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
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
import { Card } from '@astryxdesign/core/Card';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { HStack } from '@astryxdesign/core/HStack';
import { VStack } from '@astryxdesign/core/VStack';
import { Text } from '@astryxdesign/core/Text';
import { ApiError, apiFetch, type AuthMeResponse } from './lib/api';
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
const CalendarPage = lazy(() =>
  import('./pages/CalendarPage').then((m) => ({ default: m.CalendarPage })),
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
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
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

const INTENDED_PATH_KEY = 'sprintdm_intended_path';

function readIntendedPath(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage.getItem(INTENDED_PATH_KEY);
  } catch {
    return null;
  }
}

function saveIntendedPath(path: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (path && path !== '/login' && path !== '/signup' && path !== '/') {
      window.sessionStorage.setItem(INTENDED_PATH_KEY, path);
    } else {
      window.sessionStorage.removeItem(INTENDED_PATH_KEY);
    }
  } catch {
    // Ignore storage failures in restricted contexts
  }
}

function AppRoutes() {
  const qc = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [shouldCheckAuth, setShouldCheckAuth] = useState(() =>
    hasSessionHintCookie(),
  );

  const {
    data: me,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['auth-me'],
    queryFn: () => apiFetch<AuthMeResponse>('/api/auth/me'),
    enabled: shouldCheckAuth,
    retry: (failureCount, err) =>
      !(err instanceof ApiError && err.status === 401) && failureCount < 2,
    refetchOnWindowFocus: (query) => query.state.status === 'error',
  });

  // Preserve intended deep link when redirecting to /login.
  useEffect(() => {
    if (
      !shouldCheckAuth &&
      !me &&
      location.pathname !== '/login' &&
      location.pathname !== '/signup'
    ) {
      saveIntendedPath(`${location.pathname}${location.search}`);
    }
  }, [shouldCheckAuth, me, location.pathname, location.search]);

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

  // Restore saved deep link once authenticated.
  useEffect(() => {
    if (me && (location.pathname === '/login' || location.pathname === '/signup')) {
      const target = readIntendedPath();
      saveIntendedPath(null);
      navigate(target || '/dashboard', { replace: true });
    }
  }, [me, location.pathname, navigate]);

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

  if (shouldCheckAuth && isError && !me) {
    return (
      <Center minHeight="100vh" padding={6}>
        <Card width="100%" maxWidth={440} padding={6}>
          <VStack gap={4}>
            <BrandLogo variant="horizontal" size={28} />
            <Banner
              status="error"
              role="alert"
              title="Could not reach SprintDm"
              description="Your session is still saved, but the server could not be reached. Check your connection and try again."
            />
            <HStack gap={3}>
              <Button
                variant="primary"
                size="md"
                label="Retry"
                onClick={() => void refetch()}
              />
              <Button
                variant="ghost"
                size="md"
                label="Sign in again"
                onClick={() => {
                  saveIntendedPath(`${location.pathname}${location.search}`);
                  setShouldCheckAuth(false);
                  qc.setQueryData(['auth-me'], null);
                }}
              />
            </HStack>
          </VStack>
        </Card>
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
        <Route
          path="/signup"
          element={
            <LoginPage
              initialMode="register"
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
            path="/calendar"
            element={
              <CalendarPage me={me} selectedAccountId={selectedAccountId} />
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
          <Route
            path="/settings"
            element={
              <SettingsPage
                me={me}
                onLogout={() => {
                  setShouldCheckAuth(false);
                  setSelectedAccountId('');
                  qc.setQueryData(['auth-me'], null);
                }}
              />
            }
          />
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
