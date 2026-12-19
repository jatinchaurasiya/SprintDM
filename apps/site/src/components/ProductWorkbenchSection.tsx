import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';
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
  step: string;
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
    step: '01',
    label: 'Overview & Rules',
    headline: 'Every DM, follow check, and email lead in one view',
    description:
      'Set up Comment-to-DM, Follow-Gate, or Email Capture playbooks in under a minute—no node-builder sprawl, no guesswork.',
    image: '/images/workspace-dashboard-light.webp',
    alt: 'SprintDM light dashboard showing monthly DM quota, Follow-Gate passes, Link-in-Bio clicks, and recent automated DM deliveries',
    bullets: [
      `Up to ${PLAN_POLICIES.free.maxPublicReplies} reply variations free (${PLAN_POLICIES.lifetime.maxPublicReplies} on Unlimited)`,
      'Target one Reel, your next upload, or every post and Story',
      'Instant activity logs for delivered DMs, verified follows & saved emails',
    ],
    icon: LayoutDashboard,
  },
  {
    id: 'calendar',
    step: '02',
    label: 'Content Calendar',
    headline: 'Plan the whole month and tie rules directly to posts',
    description:
      'See scheduled Reels, Posts, Carousels, and live Instagram uploads on one clean calendar so every post goes out with its DM rule already armed.',
    image: '/images/workspace-calendar-light.webp',
    alt: 'Populated SprintDM light December 2026 Content Calendar showing scheduled Reels, Carousels, and Posts with armed DM rules',
    bullets: [
      'Month and week views across Reels, Posts, and Carousels',
      'Shows which automation rule is armed before your post goes live',
      `${PLAN_POLICIES.free.monthlyPostLimit} scheduled posts/mo free, or unlimited for $29 once`,
    ],
    icon: CalendarDays,
  },
  {
    id: 'scheduler',
    step: '03',
    label: 'Reel Scheduler',
    headline: 'Upload once, attach a DM rule, and auto-publish',
    description:
      'Schedule your Reel or image ahead of time, preview it inside an authentic iPhone Instagram frame, and let temporary media clean itself up right after publishing.',
    image: '/images/workspace-scheduler-light.webp',
    alt: 'SprintDM light Reel Scheduler displaying upload, caption keywords, auto-attached Freebie for Email rule, and authentic iPhone Reel preview',
    bullets: [
      'Direct media upload for Reels, images, and carousels',
      'Auto-binds your chosen DM playbook the moment the post publishes',
      'Temporary files are removed automatically after publishing or cancel',
    ],
    icon: Upload,
  },
  {
    id: 'analytics',
    step: '04',
    label: 'Analytics',
    headline: 'Know which Reel actually drove clicks and followers',
    description:
      'Track matched triggers, DMs delivered, Follow-Gate passes, and Link-in-Bio clicks by day and source across up to three Instagram accounts.',
    image: '/images/workspace-analytics-light.webp',
    alt: 'SprintDM light Analytics view showing 4,218 matched triggers, 4,104 DMs delivered, rising daily curve, and rule-by-rule breakdown table',
    bullets: [
      `${PLAN_POLICIES.free.analyticsMaxDays}-day history free, ${PLAN_POLICIES.lifetime.analyticsMaxDays}-day history on Unlimited`,
      'Rule-by-rule breakdown of DMs sent, follow passes & clicks',
      'Monitor multiple creator accounts from one workspace',
    ],
    icon: BarChart3,
  },
];

export function ProductWorkbenchSection() {
  const trackRef = useRef<HTMLElement | null>(null);
  const reducedMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);

  const current = WORKBENCH_TABS[activeIndex] ?? WORKBENCH_TABS[0]!;

  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: ['start start', 'end end'],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 32,
    mass: 0.4,
  });

  const frameY = useTransform(smoothProgress, [0, 0.5, 1], reducedMotion ? [0, 0, 0] : [12, 0, -10]);
  const frameScale = useTransform(
    smoothProgress,
    [0, 0.14, 0.86, 1],
    reducedMotion ? [1, 1, 1, 1] : [0.985, 1, 1, 0.99]
  );

  useMotionValueEvent(scrollYProgress, 'change', (latest) => {
    if (typeof window === 'undefined' || window.innerWidth < 1024) return;
    const count = WORKBENCH_TABS.length;
    const nextIdx = Math.min(count - 1, Math.max(0, Math.floor(latest * count)));
    if (nextIdx !== activeIndex) {
      setActiveIndex(nextIdx);
    }
  });

  function scrollToTab(index: number) {
    setActiveIndex(index);
    if (typeof window === 'undefined' || window.innerWidth < 1024) return;
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const docTop = rect.top + window.scrollY;
    const scrollable = Math.max(0, el.offsetHeight - window.innerHeight);
    const targetFrac = (index + 0.5) / WORKBENCH_TABS.length;
    const targetY = docTop + targetFrac * scrollable;
    window.scrollTo({
      top: targetY,
      behavior: reducedMotion ? 'auto' : 'smooth',
    });
  }

  return (
    <section
      id="workspace"
      ref={trackRef}
      aria-label="Inside the SprintDM workspace"
      className="scroll-story-track-4 border-t border-border bg-body"
    >
      <div className="scroll-story-sticky">
        <div className="site-container flex flex-col gap-6 py-16 lg:gap-7 lg:py-0">
          {/* Compact header aligned with floating pill nav clearance */}
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <h2 className="site-section-h2">
                Built for creators, not flow-builder engineers
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-secondary md:text-base">
                Scroll to tour the whole workspace—clear rules, a real Content Calendar, Reel scheduling, and built-in analytics backed by official Meta Instagram Login.
              </p>
            </div>
            <Link to="/features" className="site-btn-secondary site-btn-compact w-fit shrink-0">
              Explore all features
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>

          {/* Clickable chapter rail with live scroll-synced fill bar */}
          <div className="flex flex-col gap-2">
            <div
              role="tablist"
              aria-label="Inside the SprintDM workspace"
              className="flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-full border border-border bg-elevated p-1"
            >
              {WORKBENCH_TABS.map((tab, idx) => {
                const Icon = tab.icon;
                const selected = activeIndex === idx;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => scrollToTab(idx)}
                    className="site-pill-tab relative inline-flex shrink-0 items-center gap-2 px-3.5 py-2 md:px-4"
                  >
                    {selected && (
                      <motion.span
                        layoutId="workbench-active-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                        className="absolute inset-0 rounded-full bg-surface shadow-sm"
                        aria-hidden="true"
                      />
                    )}
                    <Icon
                      size={15}
                      strokeWidth={1.7}
                      className="relative z-10"
                      aria-hidden="true"
                    />
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Main split stage: narrative left + pinned layered screenshot stack right */}
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-4">
              <AnimatePresence mode="wait">
                <motion.div
                  key={current.id}
                  role="tabpanel"
                  initial={{ opacity: 0, y: reducedMotion ? 0 : 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: reducedMotion ? 0 : -10 }}
                  transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                  className="flex flex-col gap-4"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono-meta text-xs font-semibold text-[var(--color-text-accent)]">
                      {current.step} / 0{WORKBENCH_TABS.length}
                    </span>
                    <span className="h-px flex-1 bg-border" aria-hidden="true" />
                  </div>
                  <h3 className="text-2xl font-semibold leading-snug text-primary">
                    {current.headline}
                  </h3>
                  <p className="text-sm leading-relaxed text-secondary">
                    {current.description}
                  </p>
                  <ul className="flex flex-col gap-2.5 border-t border-border pt-4 text-sm text-secondary">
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
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs text-secondary">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck
                        size={14}
                        className="text-[var(--color-text-accent)]"
                        aria-hidden="true"
                      />
                      <span className="tabular-nums">
                        {META_PRIVATE_REPLY_HOURLY_SAFE_LIMIT} DMs/hr safe pacing
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Repeat
                        size={14}
                        className="text-[var(--color-text-accent)]"
                        aria-hidden="true"
                      />
                      <span className="tabular-nums">
                        {META_PUBLIC_REPLY_HOURLY_SAFE_LIMIT} public replies/hr
                      </span>
                    </span>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>

            <motion.div
              style={{ y: frameY, scale: frameScale }}
              className="lg:col-span-8"
            >
              <div className="workbench-screen-frame relative aspect-[1440/820]">
                {WORKBENCH_TABS.map((tab, idx) => {
                  const isActive = activeIndex === idx;
                  return (
                    <motion.img
                      key={tab.id}
                      src={tab.image}
                      alt={tab.alt}
                      width={1440}
                      height={820}
                      loading={idx === 0 ? 'eager' : 'lazy'}
                      initial={false}
                      animate={{
                        opacity: isActive ? 1 : 0,
                        y: reducedMotion ? 0 : isActive ? 0 : idx < activeIndex ? -14 : 16,
                        scale: reducedMotion ? 1 : isActive ? 1 : 0.985,
                      }}
                      transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
                      aria-hidden={!isActive}
                      className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                    />
                  );
                })}

                {/* Continuous scroll-scrubbed hairline progress bar on desktop */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-[3px] bg-black/5 lg:block"
                >
                  <motion.span
                    className="block h-full origin-left bg-[var(--color-accent)]"
                    style={{ scaleX: smoothProgress }}
                  />
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
}
