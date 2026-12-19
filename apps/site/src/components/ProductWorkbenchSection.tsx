import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  Check,
  LayoutDashboard,
  Repeat,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import {
  META_PRIVATE_REPLY_HOURLY_SAFE_LIMIT,
  META_PUBLIC_REPLY_HOURLY_SAFE_LIMIT,
  PLAN_POLICIES,
} from '@sprintdm/shared';

type WorkbenchTab = 'dashboard' | 'calendar' | 'scheduler' | 'analytics';

const WORKBENCH_TABS: Array<{
  id: WorkbenchTab;
  label: string;
  headline: string;
  description: string;
  image: string;
  alt: string;
  bullets: string[];
  icon: typeof LayoutDashboard;
}> = [
  {
    id: 'dashboard',
    label: 'Overview & Rules',
    headline: 'Every DM, follow check, and email lead in one view',
    description:
      'Set up Comment-to-DM, Follow-Gate, or Email Capture playbooks in under a minute—no node-builder sprawl, no guesswork.',
    image: '/images/workspace-dashboard.webp',
    alt: 'SprintDM dashboard showing monthly DM quota, Follow-Gate passes, Link-in-Bio clicks, and recent automated DM deliveries',
    bullets: [
      `Up to ${PLAN_POLICIES.free.maxPublicReplies} reply variations free (${PLAN_POLICIES.lifetime.maxPublicReplies} on Unlimited)`,
      'Target one Reel, your next upload, or every post and Story',
      'Instant activity logs for delivered DMs, verified follows & saved emails',
    ],
    icon: LayoutDashboard,
  },
  {
    id: 'calendar',
    label: 'Content Calendar',
    headline: 'Plan the whole month and tie rules directly to posts',
    description:
      'See scheduled Reels, Posts, Carousels, and live Instagram uploads on one clean calendar so every post goes out with its DM rule already armed.',
    image: '/images/workspace-calendar.webp',
    alt: 'Populated SprintDM December 2026 Content Calendar showing scheduled Reels, Carousels, and Posts with armed DM rules',
    bullets: [
      'Month and week views across Reels, Posts, and Carousels',
      'Shows which automation rule is armed before your post goes live',
      `${PLAN_POLICIES.free.monthlyPostLimit} scheduled posts/mo free, or unlimited for $29 once`,
    ],
    icon: CalendarDays,
  },
  {
    id: 'scheduler',
    label: 'Reel Scheduler',
    headline: 'Upload once, attach a DM rule, and auto-publish',
    description:
      'Schedule your Reel or image ahead of time, preview it in a realistic Instagram frame, and let temporary media clean itself up automatically right after publishing.',
    image: '/images/workspace-scheduler.webp',
    alt: 'SprintDM Scheduler displaying Reel upload, caption keywords, auto-attached Freebie for Email rule, and live iPhone Reel preview',
    bullets: [
      'Direct media upload for Reels, images, and carousels',
      'Auto-binds your chosen DM playbook the moment the post publishes',
      'Temporary files are removed automatically after publishing or cancel',
    ],
    icon: Upload,
  },
  {
    id: 'analytics',
    label: 'Analytics',
    headline: 'Know which Reel actually drove clicks and followers',
    description:
      'Track matched triggers, DMs delivered, Follow-Gate passes, and Link-in-Bio clicks by day and source across up to three Instagram accounts.',
    image: '/images/workspace-analytics.webp',
    alt: 'SprintDM Analytics view showing 4,218 matched triggers, 4,104 DMs delivered, rising daily curve, and rule-by-rule breakdown table',
    bullets: [
      `${PLAN_POLICIES.free.analyticsMaxDays}-day history free, ${PLAN_POLICIES.lifetime.analyticsMaxDays}-day history on Unlimited`,
      'Rule-by-rule breakdown of DMs sent, follow passes & clicks',
      'Monitor multiple creator accounts from one workspace',
    ],
    icon: BarChart3,
  },
];

export function ProductWorkbenchSection() {
  const [activeTab, setActiveTab] = useState<WorkbenchTab>('calendar');
  const current = WORKBENCH_TABS.find((t) => t.id === activeTab) ?? WORKBENCH_TABS[0]!;

  return (
    <motion.section
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.14 }}
      transition={{ duration: 0.52, ease: [0.22, 1, 0.36, 1] }}
      className="border-t border-border py-20 md:py-28"
    >
      <div className="site-container flex flex-col gap-12">
        {/* Full-width Dusk blue-hour studio editorial banner */}
        <div className="dusk-banner-frame flex items-end">
          <img
            src="/images/creator-studio-banner.webp"
            alt="Minimalist creator desk beside tall windows at blue-hour dusk"
            width={1344}
            height={756}
            loading="lazy"
            className="dusk-banner-img"
          />
          <div className="dusk-banner-scrim" aria-hidden="true" />
          <div className="relative z-10 flex w-full flex-col justify-between gap-6 p-7 md:flex-row md:items-end md:p-12">
            <div className="max-w-xl">
              <h2 className="site-section-h2 text-[var(--color-studio-text)]">
                Built for creators, not flow-builder engineers
              </h2>
              <p className="mt-3 text-base leading-relaxed text-[var(--color-studio-secondary)]">
                Replace bloated automation trees with clear rules, a real Content Calendar, Reel scheduling, and built-in analytics—all backed by official Meta Instagram login.
              </p>
            </div>
            <Link to="/features" className="site-btn-primary w-fit shrink-0">
              Explore all features
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* MailCheap-style real product screenshot walkthrough with Framer Motion layoutId tabs */}
        <div className="flex flex-col gap-6">
          <div
            role="tablist"
            aria-label="Inside the SprintDM workspace"
            className="flex flex-wrap gap-2 border-b border-border pb-3"
          >
            {WORKBENCH_TABS.map((tab) => {
              const Icon = tab.icon;
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium transition-colors ${
                    selected
                      ? 'text-primary'
                      : 'text-secondary hover:text-primary'
                  }`}
                >
                  {selected && (
                    <motion.span
                      layoutId="workbench-active-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute inset-0 rounded-lg border border-[var(--color-accent)] bg-elevated"
                      aria-hidden="true"
                    />
                  )}
                  <Icon size={16} strokeWidth={1.6} className="relative z-10" aria-hidden="true" />
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={current.id}
              role="tabpanel"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center"
            >
              <div className="flex flex-col gap-5 lg:col-span-4">
                <h3 className="text-2xl font-medium leading-snug text-primary">
                  {current.headline}
                </h3>
                <p className="text-sm leading-relaxed text-secondary">
                  {current.description}
                </p>
                <ul className="flex flex-col gap-3 border-t border-border pt-4 text-sm text-secondary">
                  {current.bullets.map((b) => (
                    <li key={b} className="flex items-start gap-2.5">
                      <Check
                        size={15}
                        className="mt-0.5 shrink-0 text-[var(--color-text-accent)]"
                        aria-hidden="true"
                      />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs text-secondary">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck size={14} className="text-[var(--color-text-accent)]" aria-hidden="true" />
                    <span className="tabular-nums">
                      {META_PRIVATE_REPLY_HOURLY_SAFE_LIMIT} DMs/hr safe pacing
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Repeat size={14} className="text-[var(--color-text-accent)]" aria-hidden="true" />
                    <span className="tabular-nums">
                      {META_PUBLIC_REPLY_HOURLY_SAFE_LIMIT} public replies/hr
                    </span>
                  </span>
                </div>
              </div>

              <div className="lg:col-span-8">
                <div className="overflow-hidden rounded-2xl border border-[var(--color-studio-border)] bg-[var(--color-studio-bg)] shadow-[var(--color-card-shadow)]">
                  <img
                    src={current.image}
                    alt={current.alt}
                    width={1440}
                    height={820}
                    loading="lazy"
                    className="block h-auto w-full"
                  />
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </motion.section>
  );
}
