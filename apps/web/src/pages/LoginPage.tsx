import { useEffect, useState, type FormEvent } from 'react';
import {
  Instagram,
  Mail,
  Lock,
  User,
  Sun,
  Moon,
  Check,
  MessageSquare,
} from 'lucide-react';
import { Card } from '@astryxdesign/core/Card';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { Button } from '@astryxdesign/core/Button';
import { IconButton } from '@astryxdesign/core/IconButton';
import { TextInput } from '@astryxdesign/core/TextInput';
import { Banner } from '@astryxdesign/core/Banner';
import { Divider } from '@astryxdesign/core/Divider';
import { Collapsible } from '@astryxdesign/core/Collapsible';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@astryxdesign/core/SegmentedControl';
import { VStack } from '@astryxdesign/core/VStack';
import { HStack } from '@astryxdesign/core/HStack';
import { Grid } from '@astryxdesign/core/Grid';
import { Link } from '@astryxdesign/core/Link';
import { Section } from '@astryxdesign/core/Section';
import { API_BASE, SITE_BASE, apiFetch } from '../lib/api';
import { useThemeMode } from '../contexts/ThemeModeContext';
import { BrandLogo } from '../components/BrandLogo';

function GoogleGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.3 0 6.08-1.09 8.1-2.96l-3.88-3.05c-1.08.72-2.46 1.15-4.22 1.15-3.24 0-5.99-2.19-6.97-5.13H1.03v3.14C3.05 21.15 7.24 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.03 14.01A7.18 7.18 0 0 1 4.65 12c0-.7.12-1.37.38-2.01V6.85H1.03A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.03 5.15l4-3.14z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.79 0 3.4.62 4.67 1.83l3.5-3.5C18.07 1.19 15.3 0 12 0 7.24 0 3.05 2.85 1.03 6.85l4 3.14C6.01 6.94 8.76 4.75 12 4.75z"
      />
    </svg>
  );
}

const FREE_FACTS = [
  '2,500 DMs free a month',
  '15 scheduled posts free a month',
  'No Facebook Page needed',
];

export function LoginPage({
  onLoggedIn,
  initialMode,
}: {
  onLoggedIn: () => void;
  initialMode?: 'login' | 'register';
}) {
  const { mode: themeMode, toggleMode } = useThemeMode();
  const [authMode, setAuthMode] = useState<'login' | 'register'>(() => {
    if (initialMode) return initialMode;
    if (typeof window !== 'undefined') {
      const modeParam = new URLSearchParams(window.location.search).get('mode');
      if (modeParam === 'register' || modeParam === 'signup') return 'register';
    }
    return 'login';
  });
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isLocal =
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1';

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const oauthErr = params.get('error');
    if (oauthErr) {
      const errorMessages: Record<string, string> = {
        google_email_conflict_unverified:
          'An unverified account already exists for this email. For your security, Google Sign-In cannot auto-link to it — sign in with your password or Instagram, or contact support@sprintdm.site.',
        google_email_not_verified:
          'Your Google account email must be verified before signing in.',
        google_login_failed:
          'Google Sign-In failed. Please try again.',
        invalid_google_state:
          'Your Google Sign-In session expired. Please try again.',
        invalid_state:
          'Your Instagram sign-in session expired. Please try again.',
      };
      setError(errorMessages[oauthErr] ?? oauthErr);
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  async function handleEmailSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (authMode === 'register' && !name.trim()) {
      setError('Please enter your name.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setLoading(true);
    try {
      if (authMode === 'register') {
        await apiFetch('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ name, email, password }),
        });
      } else {
        await apiFetch('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
      }
      onLoggedIn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  }

  async function handleDevLogin() {
    setLoading(true);
    setError(null);
    try {
      await apiFetch('/api/auth/dev-login', { method: 'POST' });
      onLoggedIn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <Section
      variant="transparent"
      maxWidth={1240}
      padding={6}
      className="mx-auto flex min-h-screen w-full flex-col justify-center"
    >
      <VStack gap={8}>
        <HStack as="header" justify="between" align="center">
          <Link href={SITE_BASE} aria-label="SprintDM home">
            <BrandLogo variant="horizontal" size={30} />
          </Link>
          <IconButton
            variant="ghost"
            size="md"
            label={
              themeMode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
            }
            icon={
              themeMode === 'dark' ? (
                <Sun size={16} strokeWidth={1.5} />
              ) : (
                <Moon size={16} strokeWidth={1.5} />
              )
            }
            onClick={toggleMode}
          />
        </HStack>

        <VStack as="main" gap={8}>
          <Grid columns={{ minWidth: 340, max: 2 }} gap={8}>
            <VStack gap={6} justify="center" className="order-2 lg:order-1">
              <BrandLogo variant="mark" size={112} />

              <VStack gap={3}>
                <Heading level={1} type="display-1">
                  Turn comments into DMs
                </Heading>
                <Text type="large" color="secondary">
                  Keyword rules reply on posts, Reels and stories with your link
                </Text>
              </VStack>

              <VStack gap={2}>
                {FREE_FACTS.map((fact) => (
                  <HStack key={fact} gap={2} align="center">
                    <Check
                      size={16}
                      strokeWidth={1.5}
                      className="shrink-0 text-secondary opacity-75"
                    />
                    <Text type="body" color="secondary">
                      {fact}
                    </Text>
                  </HStack>
                ))}
              </VStack>

              <VStack className="hidden w-full lg:flex">
                <Card padding={5}>
                  <VStack gap={3}>
                    <HStack justify="between" align="center">
                      <HStack gap={2} align="center">
                        <BrandLogo variant="mark" size={20} />
                        <Text type="label" weight="medium">
                          Example rule
                        </Text>
                      </HStack>
                      <Text type="supporting" color="secondary">
                        Keyword: guide
                      </Text>
                    </HStack>

                    <Divider />

                    <HStack gap={2} align="center">
                      <MessageSquare
                        size={16}
                        strokeWidth={1.5}
                        className="shrink-0 text-secondary opacity-75"
                      />
                      <Text type="supporting" color="secondary">
                        @priya.creates commented GUIDE
                      </Text>
                    </HStack>

                    <VStack gap={1}>
                      <Text type="supporting" color="secondary">
                        Public reply
                      </Text>
                      <Text type="body">Sent. Check your DM</Text>
                    </VStack>

                    <Divider />

                    <VStack gap={2}>
                      <Text type="supporting" color="secondary">
                        Direct message
                      </Text>
                      <Text type="body">
                        Here is the guide you asked for. Open the link below and tell
                        me what you build first.
                      </Text>
                      <Button
                        variant="secondary"
                        size="md"
                        width="100%"
                        isDisabled
                        label="Open guide"
                      />
                      <Text type="supporting" color="secondary">
                        Sent via SprintDM
                      </Text>
                    </VStack>
                  </VStack>
                </Card>
              </VStack>
            </VStack>

            <HStack justify="end" align="center" className="order-1 lg:order-2">
              <Card width="100%" maxWidth={440} padding={8}>
                <VStack gap={5}>
                  <VStack gap={4} align="center">
                    <BrandLogo variant="app-icon" size={64} showWordmark />
                    <VStack gap={1} align="center">
                      <Heading level={2} justify="center">
                        {authMode === 'login' ? 'Sign in' : 'Create account'}
                      </Heading>
                      {authMode === 'register' && (
                        <Text type="supporting" color="secondary" justify="center">
                          Free plan, no card required
                        </Text>
                      )}
                    </VStack>
                  </VStack>

                  <SegmentedControl
                    label="Authentication mode"
                    layout="fill"
                    value={authMode}
                    onChange={(val) => {
                      setAuthMode(val as 'login' | 'register');
                      setError(null);
                    }}
                  >
                    <SegmentedControlItem value="login" label="Sign in" />
                    <SegmentedControlItem value="register" label="Sign up" />
                  </SegmentedControl>

                  {error && (
                    <Banner
                      status="error"
                      role="alert"
                      title={
                        authMode === 'login' ? 'Sign in failed' : 'Could not create account'
                      }
                      description={error}
                    />
                  )}

                  <VStack gap={2}>
                    <Button
                      variant="primary"
                      size="lg"
                      width="100%"
                      icon={<Instagram size={16} strokeWidth={1.5} />}
                      label="Continue with Instagram"
                      href={`${API_BASE}/api/ig/connect`}
                    />
                    <Button
                      variant="secondary"
                      size="lg"
                      width="100%"
                      icon={<GoogleGlyph />}
                      label="Continue with Google"
                      href={`${API_BASE}/api/auth/google`}
                    />
                  </VStack>

                  <Divider label="or with email" />

                  <form onSubmit={(e) => void handleEmailSubmit(e)}>
                    <VStack gap={3}>
                      {authMode === 'register' && (
                        <TextInput
                          label="Full name"
                          type="text"
                          isRequired
                          autoComplete="name"
                          placeholder="Your name"
                          value={name}
                          onChange={(val) => setName(val.slice(0, 60))}
                          startIcon={<User size={16} strokeWidth={1.5} />}
                          width="100%"
                        />
                      )}

                      <TextInput
                        label="Email address"
                        type="email"
                        isRequired
                        autoComplete="email"
                        placeholder="you@example.com"
                        value={email}
                        onChange={(val) => setEmail(val.slice(0, 160))}
                        startIcon={<Mail size={16} strokeWidth={1.5} />}
                        width="100%"
                      />

                      <TextInput
                        label="Password"
                        type="password"
                        isRequired
                        autoComplete={
                          authMode === 'register' ? 'new-password' : 'current-password'
                        }
                        placeholder={
                          authMode === 'register' ? 'Minimum 8 characters' : 'Enter password'
                        }
                        value={password}
                        onChange={(val) => setPassword(val.slice(0, 128))}
                        startIcon={<Lock size={16} strokeWidth={1.5} />}
                        width="100%"
                      />

                      <Button
                        type="submit"
                        variant="secondary"
                        size="lg"
                        width="100%"
                        isLoading={loading}
                        label={authMode === 'login' ? 'Sign in with email' : 'Create free account'}
                      />
                    </VStack>
                  </form>

                  {isLocal && (
                    <Button
                      variant="ghost"
                      size="md"
                      width="100%"
                      isDisabled={loading}
                      label="Local dev sign-in (demo account)"
                      onClick={() => void handleDevLogin()}
                    />
                  )}

                  <Collapsible
                    defaultIsOpen={false}
                    trigger={
                      <Text type="label" weight="medium">
                        Switching from a Personal Instagram account
                      </Text>
                    }
                  >
                    <Text type="supporting" color="secondary">
                      Automated messaging needs a professional account. In the Instagram
                      app, open Settings and activity, choose Account type and tools,
                      and switch to a Creator account.
                    </Text>
                  </Collapsible>
                </VStack>
              </Card>
            </HStack>
          </Grid>
        </VStack>

        <HStack as="footer" justify="between" align="center" wrap="wrap" gap={4}>
          <Link href={SITE_BASE}>
            <Text type="supporting" color="secondary">
              sprintdm.site
            </Text>
          </Link>
          <HStack gap={4} align="center" wrap="wrap">
            <Link href={`${SITE_BASE}/pricing`}>
              <Text type="supporting" color="secondary">
                Pricing
              </Text>
            </Link>
            <Link href={`${SITE_BASE}/privacy`}>
              <Text type="supporting" color="secondary">
                Privacy Policy
              </Text>
            </Link>
            <Link href={`${SITE_BASE}/terms`}>
              <Text type="supporting" color="secondary">
                Terms of Service
              </Text>
            </Link>
          </HStack>
        </HStack>
      </VStack>
    </Section>
  );
}
