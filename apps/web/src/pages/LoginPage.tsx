import { useEffect, useState, type FormEvent } from 'react';
import { Instagram, Mail, Lock, User } from 'lucide-react';
import { API_BASE, apiFetch } from '../lib/api';

export function LoginPage({ onLoggedIn }: { onLoggedIn: () => void }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isLocal = window.location.hostname === 'localhost';

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const oauthErr = params.get('error');
    if (oauthErr) {
      setError(oauthErr);
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  async function handleEmailSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      if (mode === 'register') {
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
    <div className="min-h-screen flex items-center justify-center p-4 bg-zinc-950">
      <div className="w-full max-w-md rounded-2xl bg-zinc-900/70 border border-zinc-800 p-6 md:p-8 shadow-2xl">
        <div className="flex items-center gap-3 mb-5">
          <div className="h-11 w-11 rounded-2xl bg-violet-600 flex items-center justify-center text-xl shadow-lg shadow-violet-600/30">
            ⚡
          </div>
          <div>
            <h1 className="text-xl font-bold">SprintDM</h1>
            <p className="text-xs text-zinc-400">
              Instagram Automation for Creators
            </p>
          </div>
        </div>

        <h2 className="text-xl font-bold tracking-tight mb-1">
          {mode === 'login' ? 'Sign in to your workspace' : 'Create your free account'}
        </h2>
        <p className="text-xs text-zinc-400 mb-5">
          Free 2,500 DMs/month & 15 scheduled posts. No monthly SaaS tax.
        </p>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-rose-950/50 border border-rose-500/30 text-xs text-rose-300">
            {error}
          </div>
        )}

        {/* OAuth Quick Buttons */}
        <div className="space-y-2.5 mb-5">
          <a
            href={`${API_BASE}/api/auth/google`}
            className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-zinc-200 text-zinc-950 font-semibold text-sm flex items-center justify-center gap-2 transition"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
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
            Continue with Google
          </a>

          <a
            href={`${API_BASE}/api/ig/connect`}
            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-violet-600 to-pink-600 hover:opacity-95 font-semibold text-sm flex items-center justify-center gap-2 text-white shadow-lg shadow-violet-600/20"
          >
            <Instagram className="w-4 h-4" />
            Continue with Instagram
          </a>
        </div>

        <div className="relative my-5">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-zinc-800" />
          </div>
          <div className="relative flex justify-center text-[11px] uppercase tracking-wider">
            <span className="bg-zinc-900 px-2.5 text-zinc-500">
              Or with Email & Password
            </span>
          </div>
        </div>

        <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-3">
          {mode === 'register' && (
            <div className="relative">
              <User className="w-4 h-4 text-zinc-500 absolute left-3 top-3" />
              <input
                type="text"
                required
                placeholder="Your name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl bg-zinc-950 border border-zinc-800 pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:border-violet-500"
              />
            </div>
          )}

          <div className="relative">
            <Mail className="w-4 h-4 text-zinc-500 absolute left-3 top-3" />
            <input
              type="email"
              required
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl bg-zinc-950 border border-zinc-800 pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:border-violet-500"
            />
          </div>

          <div className="relative">
            <Lock className="w-4 h-4 text-zinc-500 absolute left-3 top-3" />
            <input
              type="password"
              required
              minLength={mode === 'register' ? 8 : 1}
              placeholder={
                mode === 'register'
                  ? 'Password (min 8 characters)'
                  : 'Password'
              }
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl bg-zinc-950 border border-zinc-800 pl-9 pr-3 py-2.5 text-sm focus:outline-none focus:border-violet-500"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-xl bg-violet-600 hover:bg-violet-500 text-sm font-semibold text-white transition"
          >
            {loading
              ? 'Please wait...'
              : mode === 'login'
                ? 'Sign In'
                : 'Create Free Account'}
          </button>
        </form>

        <div className="mt-4 text-center text-xs text-zinc-400">
          {mode === 'login' ? (
            <>
              New to SprintDM?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className="text-violet-400 hover:underline font-medium"
              >
                Create free account
              </button>
            </>
          ) : (
            <>
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className="text-violet-400 hover:underline font-medium"
              >
                Sign in
              </button>
            </>
          )}
        </div>

        {isLocal && (
          <button
            onClick={() => void handleDevLogin()}
            disabled={loading}
            className="mt-3 w-full py-2 px-4 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-200"
          >
            Local Dev Sign-In (Demo Creator)
          </button>
        )}

        <details className="mt-5 text-xs text-zinc-400 bg-zinc-950/60 border border-zinc-800/80 rounded-xl p-3">
          <summary className="cursor-pointer font-medium text-zinc-300">
            Using a Personal Instagram account? (10-sec switch)
          </summary>
          <p className="mt-2 leading-relaxed">
            Meta requires a free <strong>Creator</strong> or{' '}
            <strong>Business</strong> account. In Instagram go to{' '}
            <em>Settings → Account type and tools → Switch to professional account → Creator</em>.
          </p>
        </details>
      </div>
    </div>
  );
}
