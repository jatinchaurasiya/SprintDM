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

type WorkbenchTab = 'triggers' | 'playbooks' | 'calendar' | 'analytics';

const WORKBENCH_TABS: Array<{
  id: WorkbenchTab;
  title: string;
  summary: string;
  icon: typeof MessageSquareMore;
}> = [
  {
    id: 'triggers',
    title: 'Comment & Story triggers',
    summary: 'Target one Reel, auto-bind the next upload, or cover every post and Story.',
    icon: MessageSquareMore,
  },
  {
    id: 'playbooks',
    title: 'Three premade playbooks',
    summary: 'Email capture, 2-step Follow-Gate, and 30m click recovery ready to run.',
    icon: Sparkles,
  },
  {
    id: 'calendar',
    title: 'Calendar & Reel scheduler',
    summary: 'Schedule Posts, Reels, and Carousels with ephemeral Cloudflare R2 staging.',
    icon: CalendarDays,
  },
  {
    id: 'analytics',
    title: 'Multi-account analytics',
    summary: 'Track DMs sent, Follow-Gate conversion, emails saved, and Bio clicks.',
    icon: BarChart3,
  },
];

const CALENDAR_SLOTS = [
  { day: 'Mon', type: 'REELS', title: 'Hook teardown', rule: 'GUIDE rule auto-bound', status: 'Published' },
  { day: 'Tue', type: 'IMAGE', title: 'Workspace notes', rule: 'Any-comment reply', status: 'Published' },
  { day: 'Thu', type: 'REELS', title: 'Preset walkthrough', rule: 'Follow-Gate active', status: 'Scheduled 18:00' },
  { day: 'Sat', type: 'CAROUSEL', title: 'Creator workflow', rule: 'Email freebie attached', status: 'Scheduled 11:30' },
] as const;

const SAMPLE_SERIES = [
  { day: 'Mon', dms: 340, clicks: 214, height: '54%' },
  { day: 'Tue', dms: 485, clicks: 312, height: '72%' },
  { day: 'Wed', dms: 390, clicks: 256, height: '60%' },
  { day: 'Thu', dms: 618, clicks: 418, height: '92%' },
  { day: 'Fri', dms: 540, clicks: 364, height: '80%' },
  { day: 'Sat', dms: 672, clicks: 452, height: '100%' },
  { day: 'Sun', dms: 492, clicks: 329, height: '74%' },
] as const;

export function ProductWorkbenchSection() {
  const [activeTab, setActiveTab] = useState<WorkbenchTab>('triggers');
  const [selectedPlaybook, setSelectedPlaybook] =
    useState<AutomationTemplateId>('email_freebie');

  const playbook = AUTOMATION_TEMPLATES[selectedPlaybook];

  return (
    <section className="border-t border-border py-16 md:py-24">
      <div className="site-container flex flex-col gap-10">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <h2 className="site-section-h2">
              One workspace for DMs, leads, scheduling, and analytics
            </h2>
            <p className="mt-3 text-secondary">
              Built for creators who want direct Instagram Login OAuth and predictable workflows without bloated node trees.
            </p>
          </div>
          <Link to="/features" className="site-btn-secondary w-fit shrink-0">
            Explore all features
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>

        <div className="site-grid-split">
          <div className="flex flex-col gap-3">
            <div
              role="tablist"
              aria-label="SprintDM workspace capabilities"
              className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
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
                    className="site-tab-btn"
                  >
                    <span className="mt-0.5 shrink-0 text-[var(--color-text-accent)]">
                      <Icon size={18} strokeWidth={1.6} aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-primary">
                        {tab.title}
                      </span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-secondary">
                        {tab.summary}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="site-card flex-1 p-6" role="tabpanel">
              {activeTab === 'triggers' && (
                <div className="flex flex-col gap-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-lg font-semibold">
                      Precision scope and rate-limit protection
                    </h3>
                    <span className="font-mono-meta rounded-md bg-muted px-2.5 py-1 text-xs text-secondary">
                      Meta Graph API v21.0
                    </span>
                  </div>

                  <div className="grid grid-cols-1 divide-y divide-border border-t border-border pt-4 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                    <div className="pb-3 sm:pr-4 sm:pb-0">
                      <p className="text-sm font-medium text-primary">Specific post or Reel</p>
                      <p className="mt-1 text-xs text-secondary">
                        Select any media item directly from your connected feed.
                      </p>
                    </div>
                    <div className="py-3 sm:px-4 sm:py-0">
                      <p className="text-sm font-medium text-primary">Next upload auto-bind</p>
                      <p className="mt-1 text-xs text-secondary">
                        Configure once before posting and bind automatically on publish.
                      </p>
                    </div>
                    <div className="pt-3 sm:pl-4 sm:pt-0">
                      <p className="text-sm font-medium text-primary">Every post, Story &amp; Reel</p>
                      <p className="mt-1 text-xs text-secondary">
                        Catch keywords account-wide with per-sender cooldown protection.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 border-t border-border pt-4 sm:grid-cols-2">
                    <div className="flex items-start gap-2.5 text-sm text-secondary">
                      <Repeat size={16} className="mt-0.5 shrink-0 text-[var(--color-text-accent)]" aria-hidden="true" />
                      <span>
                        Rotate up to <strong className="font-medium text-primary">{PLAN_POLICIES.free.maxPublicReplies} public reply variations free</strong> or {PLAN_POLICIES.lifetime.maxPublicReplies} on Creator Unlimited
                      </span>
                    </div>
                    <div className="flex items-start gap-2.5 text-sm text-secondary">
                      <ShieldCheck size={16} className="mt-0.5 shrink-0 text-[var(--color-text-accent)]" aria-hidden="true" />
                      <span>
                        Built-in pacing caps at <strong className="font-medium text-primary tabular-nums">{META_PRIVATE_REPLY_HOURLY_SAFE_LIMIT} DMs/hr</strong> and {META_PUBLIC_REPLY_HOURLY_SAFE_LIMIT} public replies/hr
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'playbooks' && (
                <div className="flex flex-col gap-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-lg font-semibold">Launch proven DM playbooks</h3>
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

                  <div className="border-t border-border pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-base font-semibold text-primary">{playbook.title}</p>
                      <span className="rounded-md bg-[var(--color-accent-muted)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-text-accent)]">
                        {playbook.badge}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-secondary">{playbook.subtitle}</p>

                    <div className="mt-4 grid grid-cols-1 gap-3 border-t border-border pt-4 sm:grid-cols-3">
                      <div>
                        <p className="text-xs font-medium text-secondary">Trigger keywords</p>
                        <p className="font-mono-meta mt-1 text-sm text-primary">
                          {playbook.keywords.join(', ')}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs font-medium text-secondary">Verification step</p>
                        <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-primary">
                          {playbook.captureEmail && (
                            <>
                              <Mail size={14} className="text-[var(--color-text-accent)]" aria-hidden="true" />
                              <span>Extracts &amp; exports email</span>
                            </>
                          )}
                          {playbook.requireFollowGate && (
                            <>
                              <Lock size={14} className="text-[var(--color-text-accent)]" aria-hidden="true" />
                              <span>Checks follower status</span>
                            </>
                          )}
                          {playbook.reminderEnabled && (
                            <span>Sends {playbook.reminderDelayMinutes}m non-click nudge</span>
                          )}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs font-medium text-secondary">Final DM action</p>
                        <p className="mt-1 text-sm font-medium text-[var(--color-text-accent)]">
                          {playbook.buttonTitle}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'calendar' && (
                <div className="flex flex-col gap-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-lg font-semibold">
                      Post, Reel &amp; Carousel calendar
                    </h3>
                    <span className="font-mono-meta rounded-md bg-muted px-2.5 py-1 text-xs text-secondary">
                      15 free/mo or unlimited
                    </span>
                  </div>

                  <div className="grid grid-cols-1 divide-y divide-border border-t border-border sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                    {CALENDAR_SLOTS.map((slot) => (
                      <div
                        key={slot.day}
                        className="flex flex-col justify-between gap-2 p-3.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs text-secondary">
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
                        <p className="text-sm font-semibold text-primary">{slot.title}</p>
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-[var(--color-text-accent)]">{slot.rule}</span>
                          <span className="text-secondary">{slot.status}</span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <p className="text-xs text-secondary">
                    Videos stage via presigned Cloudflare R2 URLs and auto-delete cleanly once Instagram publishes the container.
                  </p>
                </div>
              )}

              {activeTab === 'analytics' && (
                <div className="flex flex-col gap-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-lg font-semibold">
                      DM funnel &amp; Link-in-Bio telemetry
                    </h3>
                    <span className="font-mono-meta rounded-md bg-muted px-2.5 py-1 text-xs text-secondary">
                      7d free / 365d Unlimited
                    </span>
                  </div>

                  <div className="grid grid-cols-3 divide-x divide-border border-t border-border pt-4">
                    <div className="pr-3">
                      <p className="text-xs text-secondary">DMs delivered</p>
                      <p className="mt-1 text-xl font-semibold tabular-nums text-primary">3,537</p>
                    </div>
                    <div className="px-3">
                      <p className="text-xs text-secondary">Link clicks</p>
                      <p className="mt-1 text-xl font-semibold tabular-nums text-primary">2,345</p>
                    </div>
                    <div className="pl-3">
                      <p className="text-xs text-secondary">Click rate</p>
                      <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--color-text-accent)]">
                        66.3%
                      </p>
                    </div>
                  </div>

                  <div className="flex h-28 items-end gap-2 border-t border-border pt-4" aria-label="Sample weekly DM activity preview">
                    {SAMPLE_SERIES.map((bar) => (
                      <div key={bar.day} className="flex flex-1 flex-col items-center gap-1.5 h-full justify-end">
                        <div className="flex w-full flex-1 items-end">
                          <div
                            className="w-full rounded-t-sm bg-[var(--color-accent)]"
                            style={{ height: bar.height }}
                            title={`${bar.day}: ${bar.dms} DMs, ${bar.clicks} clicks`}
                          />
                        </div>
                        <span className="font-mono-meta text-[11px] text-secondary">{bar.day}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="site-studio-panel flex flex-col justify-between">
            <div className="site-studio-photo aspect-[4/3] w-full">
              <img
                src="/images/creator-studio-still.webp"
                alt="Matte black titanium smartphone beside a brushed graphite stand on dark basalt stone"
                width={1152}
                height={864}
                loading="lazy"
              />
              <div className="site-studio-photo-mask" aria-hidden="true" />
            </div>

            <div className="flex flex-col gap-3 p-6 pt-2">
              <h3 className="text-lg font-semibold">
                Direct Instagram Login OAuth
              </h3>
              <p className="text-sm leading-relaxed text-[var(--color-studio-secondary)]">
                Creator and Business accounts connect straight through Instagram in under 60 seconds with four scoped permissions and zero Facebook Page setup.
              </p>
              <ul className="flex flex-col gap-2 pt-1 text-sm text-[var(--color-studio-secondary)]">
                <li className="flex items-center gap-2">
                  <Check size={15} className="shrink-0 text-[var(--color-text-accent)]" aria-hidden="true" />
                  <span>AES-256-GCM encrypted token storage with auto-refresh</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check size={15} className="shrink-0 text-[var(--color-text-accent)]" aria-hidden="true" />
                  <span>Switch up to {PLAN_POLICIES.lifetime.maxIgAccounts} Instagram accounts in one workspace</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
