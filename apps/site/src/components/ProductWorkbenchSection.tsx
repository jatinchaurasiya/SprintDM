import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  Check,
  Film,
  Image as ImageIcon,
  Layers,
  Lock,
  Mail,
  MessageSquareMore,
  Repeat,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  AUTOMATION_TEMPLATE_IDS,
  AUTOMATION_TEMPLATES,
  META_PRIVATE_REPLY_HOURLY_SAFE_LIMIT,
  META_PUBLIC_REPLY_HOURLY_SAFE_LIMIT,
  PLAN_POLICIES,
  type AutomationTemplateId,
} from '@sprintdm/shared';
import { useScrollReveal } from '../lib/useScrollReveal';

type WorkbenchTab = 'triggers' | 'playbooks' | 'calendar' | 'analytics';

const WORKBENCH_TABS: Array<{
  id: WorkbenchTab;
  label: string;
  icon: typeof MessageSquareMore;
}> = [
  { id: 'triggers', label: 'Triggers & pacing', icon: MessageSquareMore },
  { id: 'playbooks', label: 'Premade playbooks', icon: Sparkles },
  { id: 'calendar', label: 'Calendar & Reels', icon: CalendarDays },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
];

const CALENDAR_SLOTS = [
  { day: 'Mon', type: 'REELS', title: '3-second hook breakdown', rule: 'GUIDE auto-bound', status: 'Published' },
  { day: 'Tue', type: 'IMAGE', title: 'Lighting setup notes', rule: 'Any-comment reply', status: 'Published' },
  { day: 'Thu', type: 'REELS', title: 'DNG preset walkthrough', rule: 'Follow-Gate active', status: 'Thu 18:00' },
  { day: 'Sat', type: 'CAROUSEL', title: 'Solo creator stack', rule: 'Email freebie attached', status: 'Sat 11:30' },
] as const;

const ANALYTICS_POINTS = [
  { day: 'Mon', dms: 340, clicks: 214, x: 40, y: 128 },
  { day: 'Tue', dms: 485, clicks: 312, x: 136, y: 98 },
  { day: 'Wed', dms: 410, clicks: 268, x: 232, y: 114 },
  { day: 'Thu', dms: 618, clicks: 418, x: 328, y: 66 },
  { day: 'Fri', dms: 560, clicks: 378, x: 424, y: 80 },
  { day: 'Sat', dms: 712, clicks: 489, x: 520, y: 40 },
  { day: 'Sun', dms: 645, clicks: 441, x: 616, y: 56 },
] as const;

const CURVE_PATH =
  'M 40 128 C 88 128, 88 98, 136 98 C 184 98, 184 114, 232 114 C 280 114, 280 66, 328 66 C 376 66, 376 80, 424 80 C 472 80, 472 40, 520 40 C 568 40, 568 56, 616 56';
const AREA_PATH = `${CURVE_PATH} L 616 168 L 40 168 Z`;

export function ProductWorkbenchSection() {
  const [activeTab, setActiveTab] = useState<WorkbenchTab>('triggers');
  const [selectedPlaybook, setSelectedPlaybook] =
    useState<AutomationTemplateId>('email_freebie');
  const { ref, revealed } = useScrollReveal<HTMLElement>();

  const playbook = AUTOMATION_TEMPLATES[selectedPlaybook];

  return (
    <section
      ref={ref}
      className={`reveal-block border-t border-border py-20 md:py-28 ${
        revealed ? 'is-revealed' : ''
      }`}
    >
      <div className="site-container flex flex-col gap-10">
        {/* Full-width Dusk studio editorial banner */}
        <div className="dusk-banner-frame flex items-end">
          <img
            src="/images/creator-studio-still.webp"
            alt="Minimalist matte black smartphone and brushed graphite stand on dark architectural stone"
            width={1152}
            height={864}
            loading="lazy"
            className="dusk-banner-img"
            style={{ objectPosition: '75% 50%', opacity: 0.72 }}
          />
          <div className="dusk-banner-scrim" aria-hidden="true" />
          <div className="relative z-10 flex w-full flex-col justify-between gap-6 p-7 md:flex-row md:items-end md:p-12">
            <div className="max-w-xl">
              <h2 className="site-section-h2 text-[var(--color-studio-text)]">
                Built for creators, not flow-builder engineers
              </h2>
              <p className="mt-3 text-base leading-relaxed text-[var(--color-studio-secondary)]">
                Replace bloated drag-and-drop node trees with focused Instagram rules, three ready playbooks, a Reel calendar, and clean conversion analytics.
              </p>
            </div>
            <Link to="/features" className="site-btn-primary w-fit shrink-0">
              Explore all features
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* Clean horizontal tab rail */}
        <div className="flex flex-col gap-6">
          <div
            role="tablist"
            aria-label="SprintDM workspace capabilities"
            className="flex flex-wrap gap-2 border-b border-border pb-4"
          >
            {WORKBENCH_TABS.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className="site-tab-btn"
                >
                  <Icon size={16} strokeWidth={1.6} aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="site-card p-6 md:p-10" role="tabpanel">
            {activeTab === 'triggers' && (
              <div className="flex flex-col gap-8">
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <div>
                    <h3 className="text-xl font-medium">
                      Target any post, your next upload, or every Reel and Story
                    </h3>
                    <p className="mt-1 text-sm text-secondary">
                      Direct Instagram Login OAuth with built-in Meta Graph API v21.0 safety pacing.
                    </p>
                  </div>
                  <span className="font-mono-meta text-xs text-[var(--color-text-accent)]">
                    4 scoped permissions
                  </span>
                </div>

                <div className="grid grid-cols-1 divide-y divide-border border-t border-border pt-6 md:grid-cols-3 md:divide-x md:divide-y-0">
                  <div className="pb-5 md:pr-7 md:pb-0">
                    <p className="font-mono-meta text-xs text-secondary">01</p>
                    <p className="mt-2 text-base font-medium text-primary">
                      Specific post or Reel
                    </p>
                    <p className="mt-1.5 text-sm leading-relaxed text-secondary">
                      Pick directly from your recent Instagram media without copying post IDs.
                    </p>
                  </div>
                  <div className="py-5 md:px-7 md:py-0">
                    <p className="font-mono-meta text-xs text-secondary">02</p>
                    <p className="mt-2 text-base font-medium text-primary">
                      Next upload auto-bind
                    </p>
                    <p className="mt-1.5 text-sm leading-relaxed text-secondary">
                      Write your rule before you publish and bind it automatically the second your Reel drops.
                    </p>
                  </div>
                  <div className="pt-5 md:pl-7 md:pt-0">
                    <p className="font-mono-meta text-xs text-secondary">03</p>
                    <p className="mt-2 text-base font-medium text-primary">
                      Every post, Story &amp; Reel
                    </p>
                    <p className="mt-1.5 text-sm leading-relaxed text-secondary">
                      Catch high-intent keywords account-wide with per-sender cooldown protection.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-8 gap-y-3 border-t border-border pt-6 text-sm text-secondary">
                  <span className="inline-flex items-center gap-2">
                    <Repeat size={15} className="text-[var(--color-text-accent)]" aria-hidden="true" />
                    <span>
                      Up to <strong className="font-medium text-primary">{PLAN_POLICIES.free.maxPublicReplies} reply variations free</strong> ({PLAN_POLICIES.lifetime.maxPublicReplies} on Unlimited)
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <ShieldCheck size={15} className="text-[var(--color-text-accent)]" aria-hidden="true" />
                    <span className="tabular-nums">
                      {META_PRIVATE_REPLY_HOURLY_SAFE_LIMIT} private / {META_PUBLIC_REPLY_HOURLY_SAFE_LIMIT} public replies per hr
                    </span>
                  </span>
                </div>
              </div>
            )}

            {activeTab === 'playbooks' && (
              <div className="flex flex-col gap-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-xl font-medium">
                    Three ready-to-run creator playbooks
                  </h3>
                  <div className="site-pill-segment">
                    {AUTOMATION_TEMPLATE_IDS.map((id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setSelectedPlaybook(id)}
                        aria-selected={selectedPlaybook === id}
                        className="site-pill-tab"
                      >
                        {AUTOMATION_TEMPLATES[id].title}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-6 border-t border-border pt-6 md:grid-cols-12 md:items-start">
                  <div className="md:col-span-5">
                    <p className="text-lg font-medium text-primary">{playbook.title}</p>
                    <p className="mt-1.5 text-sm leading-relaxed text-secondary">
                      {playbook.subtitle}
                    </p>
                    <p className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-accent)]">
                      <Check size={14} aria-hidden="true" />
                      <span>{playbook.badge}</span>
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-3 md:col-span-7">
                    <div>
                      <p className="text-xs font-medium text-secondary">Keywords</p>
                      <p className="font-mono-meta mt-1.5 text-sm text-primary">
                        {playbook.keywords.join(', ')}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-secondary">Step before link</p>
                      <p className="mt-1.5 inline-flex items-center gap-1.5 text-sm text-primary">
                        {playbook.captureEmail && (
                          <>
                            <Mail size={14} className="text-[var(--color-text-accent)]" aria-hidden="true" />
                            <span>Collect &amp; export email</span>
                          </>
                        )}
                        {playbook.requireFollowGate && (
                          <>
                            <Lock size={14} className="text-[var(--color-text-accent)]" aria-hidden="true" />
                            <span>Verify follow status</span>
                          </>
                        )}
                        {playbook.reminderEnabled && (
                          <span>{playbook.reminderDelayMinutes}m non-click nudge</span>
                        )}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-secondary">Button action</p>
                      <p className="mt-1.5 text-sm font-medium text-[var(--color-text-accent)]">
                        {playbook.buttonTitle}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'calendar' && (
              <div className="flex flex-col gap-6">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h3 className="text-xl font-medium">
                      Schedule Posts, Reels, and Carousels ahead of time
                    </h3>
                    <p className="mt-1 text-sm text-secondary">
                      Media stages straight to Cloudflare R2 and deletes cleanly the moment Instagram publishes.
                    </p>
                  </div>
                  <span className="font-mono-meta text-xs text-secondary">
                    15 free/mo or unlimited
                  </span>
                </div>

                <div className="grid grid-cols-1 divide-y divide-border border-t border-border sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
                  {CALENDAR_SLOTS.map((slot) => (
                    <div key={slot.day} className="flex flex-col gap-2 py-5 lg:px-5 lg:first:pl-0 lg:last:pr-0">
                      <div className="flex items-center justify-between text-xs text-secondary">
                        <span className="font-mono-meta font-medium text-primary">
                          {slot.day}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          {slot.type === 'REELS' && <Film size={12} aria-hidden="true" />}
                          {slot.type === 'IMAGE' && <ImageIcon size={12} aria-hidden="true" />}
                          {slot.type === 'CAROUSEL' && <Layers size={12} aria-hidden="true" />}
                          <span>{slot.type === 'REELS' ? 'Reel' : slot.type === 'IMAGE' ? 'Post' : 'Carousel'}</span>
                        </span>
                      </div>
                      <p className="text-sm font-medium text-primary">{slot.title}</p>
                      <p className="text-xs text-[var(--color-text-accent)]">{slot.rule}</p>
                      <p className="mt-auto pt-2 text-xs text-secondary">{slot.status}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'analytics' && (
              <div className="flex flex-col gap-6">
                <div className="flex flex-wrap items-baseline justify-between gap-4">
                  <div className="flex flex-wrap gap-8">
                    <div>
                      <p className="text-xs text-secondary">Sample weekly DMs</p>
                      <p className="mt-1 text-2xl font-medium tabular-nums text-primary">3,770</p>
                    </div>
                    <div>
                      <p className="text-xs text-secondary">Link clicks</p>
                      <p className="mt-1 text-2xl font-medium tabular-nums text-primary">2,520</p>
                    </div>
                    <div>
                      <p className="text-xs text-secondary">Click rate</p>
                      <p className="mt-1 text-2xl font-medium tabular-nums text-[var(--color-text-accent)]">
                        66.8%
                      </p>
                    </div>
                  </div>
                  <span className="font-mono-meta text-xs text-secondary">
                    7d free / 365d Unlimited
                  </span>
                </div>

                {/* Refined Dusk SVG Area/Line Chart (replaces boxy solid bars) */}
                <div className="w-full overflow-x-auto border-t border-border pt-4">
                  <svg
                    viewBox="0 0 656 196"
                    className="h-52 w-full"
                    role="img"
                    aria-label="Sample weekly DM delivery curve showing rising engagement through Saturday"
                  >
                    <defs>
                      <linearGradient id="duskAreaGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--color-chart-fill-top)" />
                        <stop offset="100%" stopColor="var(--color-chart-fill-btm)" />
                      </linearGradient>
                    </defs>
                    {[40, 82, 124, 168].map((y) => (
                      <line
                        key={y}
                        x1="28"
                        y1={y}
                        x2="628"
                        y2={y}
                        stroke="var(--color-chart-grid)"
                        strokeWidth="1"
                      />
                    ))}
                    <path d={AREA_PATH} fill="url(#duskAreaGrad)" />
                    <path
                      d={CURVE_PATH}
                      fill="none"
                      stroke="var(--color-chart-line)"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                    {ANALYTICS_POINTS.map((pt) => (
                      <g key={pt.day}>
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r="4"
                          fill="var(--color-background-card)"
                          stroke="var(--color-chart-line)"
                          strokeWidth="2"
                        />
                        <text
                          x={pt.x}
                          y="188"
                          textAnchor="middle"
                          fontSize="11"
                          fill="var(--color-text-secondary)"
                          fontFamily="var(--font-mono)"
                        >
                          {pt.day}
                        </text>
                      </g>
                    ))}
                  </svg>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
