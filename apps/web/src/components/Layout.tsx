import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Zap,
  Calendar,
  Link2,
  BarChart3,
  Crown,
  LogOut,
  Download,
  Instagram,
} from 'lucide-react';
import { API_BASE, apiFetch, type AuthMeResponse } from '../lib/api';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const navItems = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/automations', label: 'Automations', icon: Zap },
  { to: '/scheduler', label: 'Scheduler', icon: Calendar },
  { to: '/bio', label: 'Link-in-Bio', icon: Link2 },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/billing', label: 'Upgrade', icon: Crown },
];

export function Layout({
  me,
  selectedAccountId,
  onSelectAccount,
  onLogout,
}: {
  me: AuthMeResponse;
  selectedAccountId: string;
  onSelectAccount: (id: string) => void;
  onLogout: () => void;
}) {
  const navigate = useNavigate();
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [showIosTip, setShowIosTip] = useState(false);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);

    const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent);
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches;
    if (isIos && !isStandalone) setShowIosTip(true);

    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  async function handleLogout() {
    await apiFetch('/api/auth/logout', { method: 'POST' });
    onLogout();
    navigate('/login');
  }

  return (
    <div className="min-h-screen flex bg-zinc-950 text-zinc-50">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 flex-col border-r border-zinc-800/80 bg-zinc-950 p-4">
        <div className="flex items-center gap-2.5 px-2 py-3 mb-4">
          <div className="h-9 w-9 rounded-xl bg-violet-600 flex items-center justify-center font-bold text-white shadow-lg shadow-violet-600/25">
            ⚡
          </div>
          <div>
            <div className="font-bold tracking-tight text-lg leading-none">
              SprintDM
            </div>
            <div className="text-[11px] text-zinc-400 mt-0.5">
              {me.user.plan === 'lifetime' ? 'Creator Unlimited' : 'Free Starter'}
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                    isActive
                      ? 'bg-violet-600/15 text-violet-300 border border-violet-500/30'
                      : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900'
                  }`
                }
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </NavLink>
            );
          })}
        </nav>

        {installPrompt && (
          <button
            onClick={() => void installPrompt.prompt()}
            className="mb-3 flex items-center justify-center gap-2 w-full py-2.5 px-3 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-violet-500/40 text-xs font-medium text-zinc-200"
          >
            <Download className="w-3.5 h-3.5 text-violet-400" />
            Install SprintDM App
          </button>
        )}

        <button
          onClick={() => void handleLogout()}
          className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-zinc-400 hover:text-rose-400 hover:bg-zinc-900"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 md:pb-0">
        <header className="h-16 border-b border-zinc-800/80 px-4 md:px-8 flex items-center justify-between gap-3 bg-zinc-950/80 backdrop-blur sticky top-0 z-20">
          <div className="flex items-center gap-2 md:hidden">
            <span className="h-8 w-8 rounded-lg bg-violet-600 flex items-center justify-center text-sm font-bold">
              ⚡
            </span>
            <span className="font-bold">SprintDM</span>
          </div>

          <div className="flex items-center gap-3 ml-auto">
            {me.igAccounts.length > 0 ? (
              <select
                value={selectedAccountId}
                onChange={(e) => onSelectAccount(e.target.value)}
                className="bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-1.5 text-sm text-zinc-100 focus:outline-none focus:border-violet-500"
              >
                {me.igAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    @{a.username} ({a.accountType})
                  </option>
                ))}
              </select>
            ) : null}

            <a
              href={`${API_BASE}/api/ig/connect`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-violet-500/50 text-xs font-medium text-zinc-200"
            >
              <Instagram className="w-3.5 h-3.5 text-pink-400" />
              {me.igAccounts.length === 0 ? 'Connect Instagram' : '+ Account'}
            </a>
          </div>
        </header>

        {showIosTip && (
          <div className="mx-4 mt-3 md:mx-8 p-3 rounded-xl bg-violet-950/40 border border-violet-500/30 text-xs text-violet-200 flex items-center justify-between">
            <span>
              Install SprintDM on iPhone: tap <strong>Share</strong> →{' '}
              <strong>Add to Home Screen</strong> (no App Store needed).
            </span>
            <button
              onClick={() => setShowIosTip(false)}
              className="ml-3 text-zinc-400 hover:text-white"
            >
              ✕
            </button>
          </div>
        )}

        <main className="flex-1 p-4 md:p-8 max-w-6xl w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-zinc-950/95 backdrop-blur border-t border-zinc-800 flex justify-around py-2 z-30">
        {navItems.slice(0, 5).map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex flex-col items-center gap-1 px-2 py-1 text-[10px] font-medium ${
                  isActive ? 'text-violet-400' : 'text-zinc-500'
                }`
              }
            >
              <Icon className="w-5 h-5" />
              {item.label}
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
