import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, Moon, Sun, X } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useSiteTheme } from '../contexts/ThemeContext';
import {
  DASHBOARD_URL,
  LOGIN_URL,
  SIGNUP_URL,
  hasLoggedInHint,
} from '../lib/urls';

const NAV_LINKS = [
  { to: '/features', label: 'Features' },
  { to: '/features/link-in-bio', label: 'Link-in-Bio' },
  { to: '/pricing', label: 'Pricing' },
];

export function PublicLayout({
  breadcrumbs,
  children,
}: {
  breadcrumbs?: Array<{ name: string; path: string }>;
  children: ReactNode;
}) {
  const { mode, toggleMode } = useSiteTheme();
  const location = useLocation();
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    setIsSignedIn(hasLoggedInHint());
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="site-header">
        <div className="site-container flex h-16 items-center justify-between gap-4">
          <div className="flex items-center gap-8">
            <Link
              to="/"
              aria-label="SprintDM home"
              className="inline-flex items-center rounded-lg focus-visible:outline-none"
            >
              <BrandLogo variant="horizontal" size={28} />
            </Link>

            <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
              {NAV_LINKS.map((item) => {
                const active =
                  location.pathname === item.to ||
                  (item.to === '/features' &&
                    location.pathname.startsWith('/features') &&
                    location.pathname !== '/features/link-in-bio');
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`site-btn-ghost ${
                      active ? 'text-primary font-medium' : 'text-secondary'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleMode}
              aria-label={
                mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
              }
              className="site-btn-ghost px-2.5"
            >
              {mode === 'dark' ? (
                <Sun size={16} strokeWidth={1.6} aria-hidden="true" />
              ) : (
                <Moon size={16} strokeWidth={1.6} aria-hidden="true" />
              )}
            </button>

            <div className="hidden items-center gap-2 sm:flex">
              {isSignedIn ? (
                <a href={DASHBOARD_URL} className="site-btn-primary">
                  Open dashboard
                </a>
              ) : (
                <>
                  <a href={LOGIN_URL} className="site-btn-ghost">
                    Sign in
                  </a>
                  <a href={SIGNUP_URL} className="site-btn-primary">
                    Start free
                  </a>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-expanded={mobileMenuOpen}
              aria-label={
                mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'
              }
              className="site-btn-ghost px-2.5 md:hidden"
            >
              {mobileMenuOpen ? (
                <X size={18} strokeWidth={1.6} aria-hidden="true" />
              ) : (
                <Menu size={18} strokeWidth={1.6} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-border bg-surface py-4 md:hidden">
            <div className="site-container flex flex-col gap-2">
              <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
                {NAV_LINKS.map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    className="site-btn-ghost justify-start"
                  >
                    {item.label}
                  </Link>
                ))}
              </nav>
              <div className="mt-2 flex flex-col gap-2 border-t border-border pt-3">
                {isSignedIn ? (
                  <a href={DASHBOARD_URL} className="site-btn-primary w-full">
                    Open dashboard
                  </a>
                ) : (
                  <>
                    <a href={LOGIN_URL} className="site-btn-secondary w-full">
                      Sign in
                    </a>
                    <a href={SIGNUP_URL} className="site-btn-primary w-full">
                      Start free
                    </a>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </header>

      {breadcrumbs && breadcrumbs.length > 1 && (
        <nav
          aria-label="Breadcrumb"
          className="border-b border-border bg-body py-3 text-sm text-secondary"
        >
          <ol className="site-container flex flex-wrap items-center gap-2">
            {breadcrumbs.map((crumb, idx) => {
              const isLast = idx === breadcrumbs.length - 1;
              return (
                <li key={crumb.path} className="inline-flex items-center gap-2">
                  {idx > 0 && <span aria-hidden="true">/</span>}
                  {isLast ? (
                    <span aria-current="page" className="font-medium text-primary">
                      {crumb.name}
                    </span>
                  ) : (
                    <Link
                      to={crumb.path}
                      className="text-secondary no-underline hover:text-primary"
                    >
                      {crumb.name}
                    </Link>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>
      )}

      <main className="flex-1">{children}</main>

      <footer className="border-t border-border bg-surface py-12">
        <div className="site-container grid grid-cols-1 gap-10 md:grid-cols-4">
          <div className="flex flex-col gap-3">
            <Link to="/" className="inline-flex w-fit items-center no-underline">
              <BrandLogo variant="horizontal" size={26} />
            </Link>
            <p className="text-sm text-secondary">
              Instagram comment-to-DM automation, Follow-Gate, Reel calendar scheduler, and 12-theme Link-in-Bio on sprintdm.site.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 text-sm">
            <h2 className="text-sm font-semibold text-primary">Workflows</h2>
            <Link
              to="/features/comment-to-dm"
              className="text-secondary no-underline hover:text-primary"
            >
              Comment-to-DM
            </Link>
            <Link
              to="/features/story-replies"
              className="text-secondary no-underline hover:text-primary"
            >
              Story Replies &amp; DM Keywords
            </Link>
            <Link
              to="/features/follow-gate"
              className="text-secondary no-underline hover:text-primary"
            >
              2-Step Follow-Gate
            </Link>
            <Link
              to="/features/scheduler"
              className="text-secondary no-underline hover:text-primary"
            >
              Calendar &amp; Reel Scheduler
            </Link>
            <Link
              to="/features/link-in-bio"
              className="text-secondary no-underline hover:text-primary"
            >
              Link-in-Bio Studio
            </Link>
          </div>

          <div className="flex flex-col gap-2.5 text-sm">
            <h2 className="text-sm font-semibold text-primary">Product</h2>
            <Link
              to="/pricing"
              className="text-secondary no-underline hover:text-primary"
            >
              Pricing ($0 and $29)
            </Link>
            <Link
              to="/features"
              className="text-secondary no-underline hover:text-primary"
            >
              All features
            </Link>
            <a
              href={SIGNUP_URL}
              className="text-secondary no-underline hover:text-primary"
            >
              Create free account
            </a>
            <a
              href={LOGIN_URL}
              className="text-secondary no-underline hover:text-primary"
            >
              Creator sign in
            </a>
          </div>

          <div className="flex flex-col gap-2.5 text-sm">
            <h2 className="text-sm font-semibold text-primary">Compliance</h2>
            <Link
              to="/privacy"
              className="text-secondary no-underline hover:text-primary"
            >
              Privacy policy
            </Link>
            <Link
              to="/terms"
              className="text-secondary no-underline hover:text-primary"
            >
              Terms of service
            </Link>
            <a
              href="mailto:support@sprintdm.site"
              className="text-secondary no-underline hover:text-primary"
            >
              support@sprintdm.site
            </a>
          </div>
        </div>

        <div className="site-container mt-10 flex flex-col items-start justify-between gap-3 border-t border-border pt-6 text-xs text-secondary sm:flex-row sm:items-center">
          <p>SprintDM on sprintdm.site</p>
          <p>Official Instagram Login OAuth and Meta Graph API webhooks</p>
        </div>
      </footer>
    </div>
  );
}
