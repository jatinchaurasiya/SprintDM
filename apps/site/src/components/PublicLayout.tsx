import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  ArrowRight,
  CalendarDays,
  ChevronDown,
  Link2,
  Lock,
  Mail,
  Menu,
  MessageSquareMore,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useSiteTheme } from '../contexts/ThemeContext';
import {
  DASHBOARD_URL,
  LOGIN_URL,
  SIGNUP_URL,
  hasLoggedInHint,
} from '../lib/urls';

const PRODUCT_AUTOMATE = [
  {
    to: '/features/comment-to-dm',
    label: 'Comment-to-DM',
    desc: 'Instant DMs from Reels, posts & next upload',
    icon: MessageSquareMore,
  },
  {
    to: '/features/follow-gate',
    label: 'Follow-Gate',
    desc: 'Verify follower status via Meta Graph API',
    icon: Lock,
  },
  {
    to: '/features/story-replies',
    label: 'Story & Email DMs',
    desc: 'Collect leads & answer story replies automatically',
    icon: Mail,
  },
] as const;

const PRODUCT_GROW = [
  {
    to: '/features/scheduler',
    label: 'Calendar & Scheduler',
    desc: 'Plan Reels, Posts & Carousels ahead of time',
    icon: CalendarDays,
  },
  {
    to: '/features/link-in-bio',
    label: 'Link-in-Bio',
    desc: 'Fast mobile profile page with 12 themes & clicks',
    icon: Link2,
  },
  {
    to: '/features',
    label: 'All Features',
    desc: 'Full overview of every creator workflow',
    icon: Sparkles,
  },
] as const;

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
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setIsSignedIn(hasLoggedInHint());
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
    setMenuOpen(false);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    if (!menuOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setMenuOpen(false);
    }
    function onClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, [menuOpen]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex min-h-screen flex-col">
        {/* Zorcha + Manychat style sticky mega-menu header */}
        <header className="site-header">
          <div className="site-container flex h-[4.25rem] items-center justify-between gap-4">
            <div className="flex items-center gap-8">
              <Link
                to="/"
                aria-label="SprintDM home"
                className="inline-flex items-center rounded-lg focus-visible:outline-none"
              >
                <BrandLogo variant="horizontal" size={26} />
              </Link>

              <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
                <div
                  ref={menuRef}
                  className="relative"
                  onMouseEnter={() => setMenuOpen(true)}
                  onMouseLeave={() => setMenuOpen(false)}
                >
                  <button
                    type="button"
                    aria-expanded={menuOpen}
                    aria-haspopup="true"
                    onClick={() => setMenuOpen((v) => !v)}
                    className={`site-btn-ghost gap-1.5 ${
                      menuOpen || location.pathname.startsWith('/features')
                        ? 'font-medium text-primary'
                        : 'text-secondary'
                    }`}
                  >
                    <span>Product</span>
                    <ChevronDown
                      size={14}
                      aria-hidden="true"
                      className={`transition-transform duration-150 ${
                        menuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  <AnimatePresence>
                    {menuOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 6 }}
                        transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                        className="absolute left-0 top-full z-50 pt-2"
                      >
                        <div className="mega-menu-panel grid w-[40rem] grid-cols-12 gap-4 p-4">
                          <div className="col-span-4 flex flex-col gap-1">
                            <p className="px-2.5 pb-1 text-xs font-medium text-secondary">
                              Automate
                            </p>
                            {PRODUCT_AUTOMATE.map((item) => {
                              const Icon = item.icon;
                              return (
                                <Link
                                  key={item.to}
                                  to={item.to}
                                  className="mega-menu-link"
                                >
                                  <Icon
                                    size={16}
                                    strokeWidth={1.6}
                                    className="mt-0.5 shrink-0 text-[var(--color-text-accent)]"
                                    aria-hidden="true"
                                  />
                                  <span className="min-w-0">
                                    <span className="block text-sm font-medium text-primary">
                                      {item.label}
                                    </span>
                                    <span className="block text-xs leading-snug text-secondary">
                                      {item.desc}
                                    </span>
                                  </span>
                                </Link>
                              );
                            })}
                          </div>

                          <div className="col-span-4 flex flex-col gap-1">
                            <p className="px-2.5 pb-1 text-xs font-medium text-secondary">
                              Schedule &amp; Grow
                            </p>
                            {PRODUCT_GROW.map((item) => {
                              const Icon = item.icon;
                              return (
                                <Link
                                  key={item.to}
                                  to={item.to}
                                  className="mega-menu-link"
                                >
                                  <Icon
                                    size={16}
                                    strokeWidth={1.6}
                                    className="mt-0.5 shrink-0 text-[var(--color-text-accent)]"
                                    aria-hidden="true"
                                  />
                                  <span className="min-w-0">
                                    <span className="block text-sm font-medium text-primary">
                                      {item.label}
                                    </span>
                                    <span className="block text-xs leading-snug text-secondary">
                                      {item.desc}
                                    </span>
                                  </span>
                                </Link>
                              );
                            })}
                          </div>

                          <Link
                            to="/pricing"
                            className="col-span-4 flex flex-col justify-between rounded-xl border border-border bg-elevated p-4 no-underline transition-colors hover:border-[var(--color-accent)]"
                          >
                            <div>
                              <span className="font-mono-meta text-xs text-[var(--color-text-accent)]">
                                $0 free or $29 once
                              </span>
                              <p className="mt-2 text-sm font-semibold text-primary">
                                Skip monthly contact taxes
                              </p>
                              <p className="mt-1 text-xs leading-relaxed text-secondary">
                                DMs, Reel Calendar, and Link-in-Bio in one flat workspace.
                              </p>
                            </div>
                            <span className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-primary">
                              <span>Compare plans</span>
                              <ArrowRight size={13} aria-hidden="true" />
                            </span>
                          </Link>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <Link
                  to="/#how-it-works"
                  className="site-btn-ghost text-secondary"
                >
                  How it works
                </Link>
                <Link
                  to="/features/link-in-bio"
                  className={`site-btn-ghost ${
                    location.pathname === '/features/link-in-bio'
                      ? 'font-medium text-primary'
                      : 'text-secondary'
                  }`}
                >
                  Link-in-Bio
                </Link>
                <Link
                  to="/pricing"
                  className={`site-btn-ghost ${
                    location.pathname === '/pricing'
                      ? 'font-medium text-primary'
                      : 'text-secondary'
                  }`}
                >
                  Pricing
                </Link>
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
                  <a href={DASHBOARD_URL} className="site-btn-primary site-btn-compact">
                    Open dashboard
                  </a>
                ) : (
                  <>
                    <a href={LOGIN_URL} className="site-btn-ghost">
                      Log in
                    </a>
                    <a href={SIGNUP_URL} className="site-btn-primary site-btn-compact">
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

          <AnimatePresence>
            {mobileMenuOpen && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="border-t border-border bg-surface py-4 md:hidden"
              >
                <div className="site-container flex flex-col gap-3">
                  <nav aria-label="Mobile navigation" className="grid grid-cols-1 gap-1">
                    {[...PRODUCT_AUTOMATE, ...PRODUCT_GROW].map((item) => (
                      <Link
                        key={item.to}
                        to={item.to}
                        className="site-btn-ghost justify-start"
                      >
                        {item.label}
                      </Link>
                    ))}
                    <Link to="/pricing" className="site-btn-ghost justify-start">
                      Pricing ($0 &amp; $29)
                    </Link>
                  </nav>
                  <div className="flex flex-col gap-2 border-t border-border pt-3">
                    {isSignedIn ? (
                      <a href={DASHBOARD_URL} className="site-btn-primary w-full">
                        Open dashboard
                      </a>
                    ) : (
                      <>
                        <a href={LOGIN_URL} className="site-btn-secondary w-full">
                          Log in
                        </a>
                        <a href={SIGNUP_URL} className="site-btn-primary w-full">
                          Start free
                        </a>
                      </>
                    )}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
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

        {/* Zorcha-inspired monumental closing footer */}
        <footer className="site-footer pt-16 md:pt-24">
          <div className="site-container flex flex-col gap-16">
            <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
              <div className="flex flex-col gap-5 lg:col-span-5">
                <Link to="/" className="inline-flex w-fit items-center no-underline">
                  <BrandLogo variant="horizontal" size={30} />
                </Link>
                <p className="max-w-sm text-sm leading-relaxed text-[var(--color-studio-secondary)]">
                  Instagram comment-to-DM automation, Follow-Gate, email capture, Reel calendar scheduling, and built-in Link-in-Bio—paid once, not every month.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <a href={SIGNUP_URL} className="site-btn-accent site-btn-compact">
                    Start free
                    <ArrowRight size={14} aria-hidden="true" />
                  </a>
                  <a
                    href="mailto:support@sprintdm.site"
                    className="text-sm text-[var(--color-studio-secondary)] no-underline hover:text-[var(--color-studio-text)]"
                  >
                    support@sprintdm.site
                  </a>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-7">
                <div className="flex flex-col gap-3 text-sm">
                  <h2 className="text-sm font-medium text-[var(--color-studio-text)]">
                    Workflows
                  </h2>
                  <Link
                    to="/features/comment-to-dm"
                    className="text-[var(--color-studio-secondary)] no-underline hover:text-[var(--color-studio-text)]"
                  >
                    Comment-to-DM
                  </Link>
                  <Link
                    to="/features/story-replies"
                    className="text-[var(--color-studio-secondary)] no-underline hover:text-[var(--color-studio-text)]"
                  >
                    Story &amp; Email DMs
                  </Link>
                  <Link
                    to="/features/follow-gate"
                    className="text-[var(--color-studio-secondary)] no-underline hover:text-[var(--color-studio-text)]"
                  >
                    2-Step Follow-Gate
                  </Link>
                  <Link
                    to="/features/scheduler"
                    className="text-[var(--color-studio-secondary)] no-underline hover:text-[var(--color-studio-text)]"
                  >
                    Calendar &amp; Scheduler
                  </Link>
                  <Link
                    to="/features/link-in-bio"
                    className="text-[var(--color-studio-secondary)] no-underline hover:text-[var(--color-studio-text)]"
                  >
                    Link-in-Bio
                  </Link>
                </div>

                <div className="flex flex-col gap-3 text-sm">
                  <h2 className="text-sm font-medium text-[var(--color-studio-text)]">
                    Product
                  </h2>
                  <Link
                    to="/pricing"
                    className="text-[var(--color-studio-secondary)] no-underline hover:text-[var(--color-studio-text)]"
                  >
                    Pricing ($0 &amp; $29)
                  </Link>
                  <Link
                    to="/features"
                    className="text-[var(--color-studio-secondary)] no-underline hover:text-[var(--color-studio-text)]"
                  >
                    All features
                  </Link>
                  <a
                    href={SIGNUP_URL}
                    className="text-[var(--color-studio-secondary)] no-underline hover:text-[var(--color-studio-text)]"
                  >
                    Create free account
                  </a>
                  <a
                    href={LOGIN_URL}
                    className="text-[var(--color-studio-secondary)] no-underline hover:text-[var(--color-studio-text)]"
                  >
                    Creator sign in
                  </a>
                </div>

                <div className="flex flex-col gap-3 text-sm">
                  <h2 className="text-sm font-medium text-[var(--color-studio-text)]">
                    Trust &amp; Legal
                  </h2>
                  <Link
                    to="/privacy"
                    className="text-[var(--color-studio-secondary)] no-underline hover:text-[var(--color-studio-text)]"
                  >
                    Privacy policy
                  </Link>
                  <Link
                    to="/terms"
                    className="text-[var(--color-studio-secondary)] no-underline hover:text-[var(--color-studio-text)]"
                  >
                    Terms of service
                  </Link>
                  <span className="inline-flex items-start gap-1.5 text-xs leading-relaxed text-[var(--color-studio-secondary)]">
                    <ShieldCheck size={14} className="mt-0.5 shrink-0 text-[var(--color-text-accent)]" aria-hidden="true" />
                    <span>Built with official Meta Instagram Login &amp; Graph API</span>
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-col items-start justify-between gap-2 border-t border-[var(--color-studio-border)] pt-6 text-xs text-[var(--color-studio-secondary)] sm:flex-row sm:items-center">
              <p>SprintDM</p>
              <p>Official Meta Instagram connection for Creator &amp; Business accounts</p>
            </div>
          </div>

          <div className="site-container mt-6 pb-2" aria-hidden="true">
            <p className="footer-giant-wordmark">sprintdm</p>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}
