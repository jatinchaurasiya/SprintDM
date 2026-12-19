import { useRef, useState, type FormEvent } from 'react';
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
  Bell,
  Bookmark,
  Camera,
  Check,
  ChevronLeft,
  Heart,
  Image as ImageIcon,
  Lock,
  Mail,
  MessageCircle,
  MoreHorizontal,
  Phone,
  Send,
  Video,
} from 'lucide-react';
import {
  AUTOMATION_TEMPLATES,
  extractEmailFromText,
  matchesRuleText,
} from '@sprintdm/shared';
import { IphoneMockup } from './IphoneMockup';

type DemoScenario = 'comment' | 'follow_gate' | 'email_capture' | 'story' | 'reminder';
type PhoneView = 'reel' | 'dm';

interface ScenarioSpec {
  step: string;
  shortLabel: string;
  title: string;
  subtitle: string;
  triggerHint: string;
  sourceLabel: string;
  defaultInput: string;
  keywords: string[];
  publicReply: string;
  dmMessage: string;
  buttonLabel: string;
  caption: string;
}

const SCENARIOS: Record<DemoScenario, ScenarioSpec> = {
  comment: {
    step: '01',
    shortLabel: 'Comment',
    title: 'Comment-to-DM',
    subtitle: 'Reply publicly and deliver your link inside DMs in seconds.',
    triggerHint: 'priya.creates · Creator',
    sourceLabel: 'Commented on your Reel',
    defaultInput: 'GUIDE',
    keywords: ['guide', 'link'],
    publicReply: 'Sent! Check your DM',
    dmMessage: 'Here is the Instagram Reel hook checklist you asked for. Tap below to open it:',
    buttonLabel: 'Open checklist',
    caption: 'Comment GUIDE for my 3-second Reel hook checklist',
  },
  follow_gate: {
    step: '02',
    shortLabel: 'Follow-Gate',
    title: '2-Step Follow-Gate',
    subtitle: 'Verify follower status via Meta Graph API before unlocking links.',
    triggerHint: 'priya.creates · Creator',
    sourceLabel: 'Commented on your Reel',
    defaultInput: 'TEMPLATE',
    keywords: ['template', 'freebie', 'send'],
    publicReply: 'Sent! Check your DM',
    dmMessage: AUTOMATION_TEMPLATES.follow_freebie.dmText,
    buttonLabel: AUTOMATION_TEMPLATES.follow_freebie.buttonTitle,
    caption: 'Comment TEMPLATE and follow to grab the Notion planner',
  },
  email_capture: {
    step: '03',
    shortLabel: 'Email',
    title: 'Freebie for Email',
    subtitle: 'Collect and validate email leads right inside Instagram DMs.',
    triggerHint: 'priya.creates · Creator',
    sourceLabel: 'Commented on your Reel',
    defaultInput: 'FREEBIE',
    keywords: AUTOMATION_TEMPLATES.email_freebie.keywords,
    publicReply: 'Sent! Check your DM',
    dmMessage: AUTOMATION_TEMPLATES.email_freebie.dmText,
    buttonLabel: AUTOMATION_TEMPLATES.email_freebie.buttonTitle,
    caption: 'Comment FREEBIE to get the lighting breakdown in your inbox',
  },
  story: {
    step: '04',
    shortLabel: 'Story',
    title: 'Story reply trigger',
    subtitle: 'Answer Story replies and reactions with instant resources.',
    triggerHint: 'priya.creates · Creator',
    sourceLabel: 'Replied to your Story',
    defaultInput: 'PRESET',
    keywords: ['preset', 'pack'],
    publicReply: 'Replied in DM',
    dmMessage: 'Thanks for replying to my story! Here is your Lightroom mobile preset link:',
    buttonLabel: 'Get preset pack',
    caption: 'Reply PRESET to my story for the mobile DNG pack',
  },
  reminder: {
    step: '05',
    shortLabel: 'Reminder',
    title: '30m Link Reminder',
    subtitle: 'Follow up politely when a viewer forgets to tap your DM link.',
    triggerHint: 'priya.creates · Creator',
    sourceLabel: 'Commented on your Reel',
    defaultInput: 'DROP',
    keywords: AUTOMATION_TEMPLATES.link_reminder.keywords,
    publicReply: 'Just sent your link',
    dmMessage: AUTOMATION_TEMPLATES.link_reminder.dmText,
    buttonLabel: AUTOMATION_TEMPLATES.link_reminder.buttonTitle,
    caption: 'Comment DROP for the early access download link',
  },
};

const SCENARIO_ORDER: DemoScenario[] = [
  'comment',
  'follow_gate',
  'email_capture',
  'story',
  'reminder',
];

function CreatorAvatar({ size = 28 }: { size?: number }) {
  const [failed, setFailed] = useState(false);
  if (!failed) {
    return (
      <img
        src="/images/creator-avatar.webp"
        alt="Priya Kapoor"
        width={size}
        height={size}
        onError={() => setFailed(true)}
        className="shrink-0 rounded-full object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center rounded-full text-[10px] font-semibold"
      style={{
        width: size,
        height: size,
        backgroundColor: 'var(--color-accent)',
        color: 'var(--color-on-accent)',
      }}
    >
      PC
    </span>
  );
}

export function SitePhoneSimulator() {
  const trackRef = useRef<HTMLElement | null>(null);
  const reducedMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [view, setView] = useState<PhoneView>('dm');
  const [animKey, setAnimKey] = useState(0);
  const [inputValue, setInputValue] = useState('GUIDE');
  const [testedText, setTestedText] = useState('GUIDE');
  const [followConfirmed, setFollowConfirmed] = useState(false);
  const [capturedEmail, setCapturedEmail] = useState<string | null>('aarav@studio.co');
  const [emailInput, setEmailInput] = useState('aarav@studio.co');
  const [showReminderPing, setShowReminderPing] = useState(true);

  const scenario = SCENARIO_ORDER[activeIndex] ?? 'comment';
  const active = SCENARIOS[scenario];
  const matched = matchesRuleText(testedText, 'contains', active.keywords);

  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: ['start start', 'end end'],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 32,
    mass: 0.4,
  });

  const phoneDriftY = useTransform(
    smoothProgress,
    [0, 0.5, 1],
    reducedMotion ? [0, 0, 0] : [8, 0, -8]
  );

  function activateScenario(index: number) {
    const safeIdx = Math.max(0, Math.min(SCENARIO_ORDER.length - 1, index));
    const next = SCENARIO_ORDER[safeIdx] ?? 'comment';
    setActiveIndex(safeIdx);
    setInputValue(SCENARIOS[next].defaultInput);
    setTestedText(SCENARIOS[next].defaultInput);
    setFollowConfirmed(next !== 'follow_gate');
    setAnimKey((k) => k + 1);
    if (next === 'email_capture') {
      setCapturedEmail('aarav@studio.co');
      setEmailInput('aarav@studio.co');
    }
    if (next === 'reminder') {
      setShowReminderPing(true);
    }
  }

  useMotionValueEvent(scrollYProgress, 'change', (latest) => {
    if (typeof window === 'undefined' || window.innerWidth < 1024) return;
    const count = SCENARIO_ORDER.length;
    const nextIdx = Math.min(count - 1, Math.max(0, Math.floor(latest * count)));
    if (nextIdx !== activeIndex) {
      activateScenario(nextIdx);
    }
  });

  function scrollToStep(index: number) {
    activateScenario(index);
    if (typeof window === 'undefined' || window.innerWidth < 1024) return;
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const docTop = rect.top + window.scrollY;
    const scrollable = Math.max(0, el.offsetHeight - window.innerHeight);
    const targetFrac = (index + 0.5) / SCENARIO_ORDER.length;
    window.scrollTo({
      top: docTop + targetFrac * scrollable,
      behavior: reducedMotion ? 'auto' : 'smooth',
    });
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = inputValue.trim();
    if (!trimmed) return;
    if (scenario === 'email_capture') {
      const maybeEmail = extractEmailFromText(trimmed);
      if (maybeEmail) {
        setCapturedEmail(maybeEmail);
        setEmailInput(maybeEmail);
        setView('dm');
        setAnimKey((k) => k + 1);
        return;
      }
    }
    setTestedText(trimmed);
    setView('dm');
    setAnimKey((k) => k + 1);
  }

  function handleSaveEmail(e: FormEvent) {
    e.preventDefault();
    const parsed = extractEmailFromText(emailInput);
    if (parsed) {
      setCapturedEmail(parsed);
      setAnimKey((k) => k + 1);
    }
  }

  return (
    <section
      id="demo-flow"
      ref={trackRef}
      aria-label="Interactive Instagram DM flow walkthrough"
      className="scroll-story-track-5 border-b border-border bg-body"
    >
      <div className="scroll-story-sticky">
        <div className="site-container py-14 lg:py-0">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
            {/* Left column: pinned heading + continuous vertical scroll rail */}
            <div className="flex flex-col gap-4 lg:col-span-6 lg:max-w-[34rem]">
              <div>
                <h2 className="site-section-h2">Try the real DM flow right here</h2>
                <p className="mt-2 text-sm leading-relaxed text-secondary md:text-[15px]">
                  Scroll to step through every playbook inside the iPhone—or click any flow and type a keyword to test it live.
                </p>
              </div>

              {/* Mobile / tablet compact single-row pill switcher */}
              <div
                role="tablist"
                aria-label="Choose automation playbook"
                className="flex w-full items-center gap-1 overflow-x-auto rounded-full border border-border bg-elevated p-1 lg:hidden"
              >
                {SCENARIO_ORDER.map((key, idx) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={activeIndex === idx}
                    onClick={() => activateScenario(idx)}
                    className="site-pill-tab shrink-0 px-3 py-1.5 text-xs"
                  >
                    {SCENARIOS[key].shortLabel}
                  </button>
                ))}
              </div>

              {/* Desktop scroll-coupled vertical stepper */}
              <div className="relative hidden pl-6 lg:block">
                <div aria-hidden="true" className="scroll-vertical-track">
                  <motion.span
                    className="scroll-vertical-fill"
                    style={{ scaleY: smoothProgress }}
                  />
                </div>

                <div
                  role="tablist"
                  aria-label="Automation scenario preview"
                  className="flex flex-col gap-1.5"
                >
                  {SCENARIO_ORDER.map((key, idx) => {
                    const spec = SCENARIOS[key];
                    const selected = activeIndex === idx;
                    return (
                      <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => scrollToStep(idx)}
                        className={`scenario-step-card ${selected ? 'is-active' : ''}`}
                      >
                        {selected && (
                          <motion.span
                            layoutId="phone-active-step-bg"
                            transition={{ type: 'spring', stiffness: 420, damping: 36 }}
                            className="scenario-step-active-bg"
                            aria-hidden="true"
                          />
                        )}
                        <div className="relative z-10 flex items-center justify-between gap-4">
                          <div className="flex min-w-0 items-start gap-3">
                            <span
                              className={`font-mono-meta mt-0.5 text-[11px] font-semibold ${
                                selected
                                  ? 'text-[var(--color-text-accent)]'
                                  : 'text-secondary'
                              }`}
                            >
                              {spec.step}
                            </span>
                            <div className="min-w-0">
                              <p className="text-[13.5px] font-semibold leading-tight text-primary">
                                {spec.title}
                              </p>
                              <p className="mt-0.5 text-[12px] leading-snug text-secondary">
                                {spec.subtitle}
                              </p>
                            </div>
                          </div>
                          <span className="font-mono-meta shrink-0 rounded-md bg-[var(--color-accent-muted)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--color-text-accent)]">
                            {spec.defaultInput}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mobile active description card */}
              <div className="site-card p-4 lg:hidden">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-primary">{active.title}</p>
                  <span className="font-mono-meta rounded-md bg-[var(--color-accent-muted)] px-2 py-0.5 text-[11px] font-semibold text-[var(--color-text-accent)]">
                    {active.defaultInput}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-secondary">
                  {active.subtitle}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-medium text-secondary">Preview view:</span>
                  <div
                    role="tablist"
                    aria-label="Switch Instagram view"
                    className="site-pill-segment"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={view === 'dm'}
                      onClick={() => setView('dm')}
                      className="site-pill-tab px-3 py-1 text-xs"
                    >
                      DM thread
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={view === 'reel'}
                      onClick={() => setView('reel')}
                      className="site-pill-tab px-3 py-1 text-xs"
                    >
                      Reel post
                    </button>
                  </div>
                </div>

                <span className="font-mono-meta hidden text-xs font-medium text-secondary lg:inline">
                  {active.step} / 0{SCENARIO_ORDER.length}
                </span>
              </div>
            </div>

            {/* Right column: Authentic Machined Titanium iPhone 16 Pro (exact apps/web 1:1.97 ratio) */}
            <motion.div style={{ y: phoneDriftY }} className="lg:col-span-6">
              <div className="phone-stage-scale">
                <IphoneMockup
                  ariaLabel="Interactive Instagram Reel and DM automation preview"
                  maxWidth={278}
                  height={546}
                  screenBg={
                    view === 'reel'
                      ? 'var(--color-iphone-bezel)'
                      : 'var(--color-ig-screen)'
                  }
                  screenText={
                    view === 'reel'
                      ? 'var(--color-ig-reel-text)'
                      : 'var(--color-ig-text)'
                  }
                  statusBarTextColor={view === 'reel' ? '#ffffff' : undefined}
                >
                  <AnimatePresence mode="wait">
                    {view === 'reel' ? (
                      <motion.div
                        key={`reel-${scenario}`}
                        initial={{ opacity: 0.25 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0.25 }}
                        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                        className="relative flex flex-1 flex-col overflow-hidden"
                      >
                        <img
                          src="/images/creator-reel-photo.webp"
                          alt="Creator filming a sunlit desk setup for an Instagram Reel"
                          width={640}
                          height={853}
                          className="absolute inset-0 h-full w-full object-cover"
                        />
                        <div
                          aria-hidden="true"
                          className="absolute inset-0"
                          style={{
                            background:
                              'linear-gradient(180deg, var(--color-ig-reel-scrim-top) 0%, transparent 28%, transparent 52%, var(--color-ig-reel-overlay) 100%)',
                          }}
                        />
                        <div className="relative z-10 flex items-center justify-between px-4 py-2 text-xs font-semibold text-white">
                          <span>Reels</span>
                          <MoreHorizontal size={16} aria-hidden="true" />
                        </div>

                        <div className="relative z-10 mt-auto flex items-end justify-between gap-3 px-4 pb-4 text-white">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <CreatorAvatar size={24} />
                              <span className="truncate text-xs font-semibold">
                                priya.creates
                              </span>
                            </div>
                            <p className="mt-2 text-[11px] leading-snug opacity-95">
                              {active.caption}
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                setView('dm');
                                setAnimKey((k) => k + 1);
                              }}
                              className="mt-2.5 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[10.5px] font-semibold"
                              style={{
                                backgroundColor: 'var(--color-accent)',
                                color: '#ffffff',
                              }}
                            >
                              <MessageCircle size={11} aria-hidden="true" />
                              <span>Comment &ldquo;{active.defaultInput}&rdquo;</span>
                            </button>
                          </div>
                          <div
                            className="flex flex-col items-center gap-3 pb-1 opacity-95"
                            aria-hidden="true"
                          >
                            <Heart size={18} />
                            <MessageCircle size={18} />
                            <Send size={17} />
                            <Bookmark size={17} />
                          </div>
                        </div>
                      </motion.div>
                    ) : (
                      <motion.div
                        key={`dm-${scenario}-${animKey}`}
                        initial={{ opacity: 0.3, y: reducedMotion ? 0 : 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0.25, y: reducedMotion ? 0 : -6 }}
                        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                        className="flex flex-1 flex-col overflow-hidden"
                      >
                        {/* Authentic Instagram Direct Header */}
                        <div
                          className="flex items-center justify-between border-b px-3 py-2"
                          style={{ borderColor: 'var(--color-ig-border)' }}
                        >
                          <div className="flex min-w-0 items-center gap-1.5">
                            <ChevronLeft
                              size={19}
                              strokeWidth={2}
                              aria-hidden="true"
                              style={{ color: 'var(--color-ig-text)' }}
                            />
                            <CreatorAvatar size={26} />
                            <div className="min-w-0 leading-tight">
                              <p
                                className="truncate text-[11.5px] font-semibold"
                                style={{ color: 'var(--color-ig-text)' }}
                              >
                                priya.creates
                              </p>
                              <p
                                className="truncate text-[9.5px]"
                                style={{ color: 'var(--color-ig-secondary)' }}
                              >
                                {active.triggerHint}
                              </p>
                            </div>
                          </div>
                          <div
                            className="flex items-center gap-2.5 pr-0.5"
                            style={{ color: 'var(--color-ig-text)' }}
                            aria-hidden="true"
                          >
                            <Phone size={14} strokeWidth={1.8} />
                            <Video size={16} strokeWidth={1.8} />
                          </div>
                        </div>

                        {/* Authentic Centered Instagram Profile Header + Thread */}
                        <div className="flex flex-1 flex-col gap-2 overflow-y-auto px-3 py-2.5 text-[11px]">
                          <div className="flex flex-col items-center py-1 text-center">
                            <CreatorAvatar size={38} />
                            <p
                              className="mt-1.5 text-[11.5px] font-semibold leading-tight"
                              style={{ color: 'var(--color-ig-text)' }}
                            >
                              priya.creates
                            </p>
                            <p
                              className="text-[9.5px]"
                              style={{ color: 'var(--color-ig-secondary)' }}
                            >
                              Creator · Today 9:41 AM
                            </p>
                          </div>

                          {/* Authentic quoted Reel/Story comment card matching apps/web */}
                          <div className="dm-bubble-enter ml-auto max-w-[88%]">
                            <p
                              className="mb-1 text-right text-[9px] font-medium"
                              style={{ color: 'var(--color-ig-secondary)' }}
                            >
                              {active.sourceLabel}
                            </p>
                            <div
                              className="flex items-center gap-2 rounded-2xl border px-2.5 py-2"
                              style={{
                                borderColor: 'var(--color-ig-border)',
                                backgroundColor: 'var(--color-ig-card)',
                              }}
                            >
                              <img
                                src="/images/creator-reel-photo.webp"
                                alt=""
                                width={24}
                                height={32}
                                className="h-8 w-6 shrink-0 rounded object-cover"
                              />
                              <div className="min-w-0 leading-snug">
                                <p
                                  className="text-[11px] font-semibold"
                                  style={{ color: 'var(--color-ig-text)' }}
                                >
                                  &ldquo;{testedText}&rdquo;
                                </p>
                                {scenario !== 'story' && (
                                  <p
                                    className="truncate text-[9px]"
                                    style={{ color: 'var(--color-ig-secondary)' }}
                                  >
                                    Reply: {active.publicReply}
                                  </p>
                                )}
                              </div>
                            </div>
                          </div>

                          {!matched ? (
                            <div
                              className="dm-bubble-enter dm-bubble-delay-1 max-w-[86%] rounded-[18px] rounded-bl-[4px] px-3 py-2 text-[10.5px]"
                              style={{
                                backgroundColor: 'var(--color-ig-bubble)',
                                color: 'var(--color-ig-secondary)',
                              }}
                            >
                              No keyword match for &ldquo;{testedText}&rdquo;. Try{' '}
                              <span
                                className="font-semibold"
                                style={{ color: 'var(--color-ig-text)' }}
                              >
                                {active.defaultInput}
                              </span>
                            </div>
                          ) : (
                            <>
                              {scenario === 'follow_gate' && (
                                <div className="dm-bubble-enter dm-bubble-delay-1 flex max-w-[92%] items-end gap-1.5">
                                  <CreatorAvatar size={18} />
                                  <div
                                    className="rounded-[18px] rounded-bl-[4px] px-3 py-2 text-[10.5px]"
                                    style={{
                                      backgroundColor: 'var(--color-ig-bubble)',
                                      color: 'var(--color-ig-text)',
                                    }}
                                  >
                                    <div
                                      className="mb-0.5 flex items-center gap-1 text-[9.5px] font-medium"
                                      style={{ color: 'var(--color-ig-secondary)' }}
                                    >
                                      <Lock size={9} aria-hidden="true" />
                                      <span>Follow verification</span>
                                    </div>
                                    <p className="leading-snug">
                                      Follow @priya.creates first, then tap below.
                                    </p>
                                    <button
                                      type="button"
                                      onClick={() => setFollowConfirmed((prev) => !prev)}
                                      className="mt-2 flex w-full items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[10.5px] font-semibold"
                                      style={{
                                        backgroundColor: followConfirmed
                                          ? 'var(--color-success-bg)'
                                          : '#ffffff',
                                        color: followConfirmed
                                          ? 'var(--color-success-text)'
                                          : 'var(--color-ig-blue)',
                                        border: '1px solid var(--color-ig-border)',
                                      }}
                                    >
                                      {followConfirmed && (
                                        <Check size={10} aria-hidden="true" />
                                      )}
                                      <span>
                                        {followConfirmed
                                          ? 'Follow verified'
                                          : 'Tap to verify'}
                                      </span>
                                    </button>
                                  </div>
                                </div>
                              )}

                              {scenario === 'email_capture' && (
                                <div className="dm-bubble-enter dm-bubble-delay-1 flex max-w-[92%] items-end gap-1.5">
                                  <CreatorAvatar size={18} />
                                  <div
                                    className="w-full rounded-[18px] rounded-bl-[4px] px-3 py-2 text-[10.5px]"
                                    style={{
                                      backgroundColor: 'var(--color-ig-bubble)',
                                      color: 'var(--color-ig-text)',
                                    }}
                                  >
                                    <div
                                      className="mb-0.5 flex items-center gap-1 text-[9.5px] font-medium"
                                      style={{ color: 'var(--color-ig-secondary)' }}
                                    >
                                      <Mail size={9} aria-hidden="true" />
                                      <span>Email lead capture</span>
                                    </div>
                                    <p className="leading-snug">
                                      Drop your best email for the freebie.
                                    </p>
                                    {capturedEmail ? (
                                      <div
                                        className="mt-1.5 flex items-center justify-between rounded-lg px-2 py-1 text-[9.5px]"
                                        style={{
                                          backgroundColor: 'var(--color-success-bg)',
                                          color: 'var(--color-success-text)',
                                        }}
                                      >
                                        <span className="truncate font-medium">
                                          Saved {capturedEmail}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => setCapturedEmail(null)}
                                          className="ml-1.5 underline"
                                        >
                                          Edit
                                        </button>
                                      </div>
                                    ) : (
                                      <form onSubmit={handleSaveEmail} className="mt-1.5 flex gap-1">
                                        <input
                                          type="email"
                                          aria-label="Enter email to continue"
                                          value={emailInput}
                                          onChange={(e) => setEmailInput(e.target.value)}
                                          className="min-w-0 flex-1 rounded-lg border px-2 py-1 text-[10px]"
                                          style={{
                                            borderColor: 'var(--color-ig-border)',
                                            backgroundColor: 'var(--color-ig-screen)',
                                            color: 'var(--color-ig-text)',
                                          }}
                                        />
                                        <button
                                          type="submit"
                                          className="rounded-lg px-2 py-1 text-[10px] font-semibold text-white"
                                          style={{ backgroundColor: 'var(--color-ig-blue)' }}
                                        >
                                          Save
                                        </button>
                                      </form>
                                    )}
                                  </div>
                                </div>
                              )}

                              {(scenario !== 'follow_gate' || followConfirmed) &&
                                (scenario !== 'email_capture' || Boolean(capturedEmail)) && (
                                  <div className="dm-bubble-enter dm-bubble-delay-2 flex max-w-[92%] items-end gap-1.5">
                                    <CreatorAvatar size={18} />
                                    <div
                                      className="rounded-[18px] rounded-bl-[4px] px-3 py-2.5"
                                      style={{
                                        backgroundColor: 'var(--color-ig-bubble)',
                                        color: 'var(--color-ig-text)',
                                      }}
                                    >
                                      <p className="text-[10.5px] leading-relaxed">
                                        {active.dmMessage}
                                      </p>
                                      <p
                                        className="mt-1 text-[9px]"
                                        style={{ color: 'var(--color-ig-secondary)' }}
                                      >
                                        Sent via SprintDM
                                      </p>
                                      <span
                                        className="mt-1.5 flex w-full items-center justify-center rounded-lg px-2.5 py-1.5 text-[10.5px] font-semibold"
                                        style={{
                                          backgroundColor: '#ffffff',
                                          color: 'var(--color-ig-blue)',
                                          border: '1px solid var(--color-ig-border)',
                                        }}
                                      >
                                        {active.buttonLabel}
                                      </span>
                                    </div>
                                  </div>
                                )}

                              {scenario === 'reminder' && (
                                <div
                                  className="dm-bubble-enter dm-bubble-delay-2 ml-6 rounded-[14px] border px-2.5 py-1.5 text-[9.5px]"
                                  style={{
                                    borderColor: 'var(--color-ig-border)',
                                    backgroundColor: 'var(--color-ig-card)',
                                    color: 'var(--color-ig-secondary)',
                                  }}
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="inline-flex items-center gap-1 font-medium">
                                      <Bell size={9} aria-hidden="true" />
                                      <span>30m reminder nudge</span>
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => setShowReminderPing((v) => !v)}
                                      className="font-semibold"
                                      style={{ color: 'var(--color-ig-blue)' }}
                                    >
                                      {showReminderPing ? 'Hide' : 'Show'}
                                    </button>
                                  </div>
                                  {showReminderPing && (
                                    <p className="mt-0.5 leading-snug">
                                      {AUTOMATION_TEMPLATES.link_reminder.reminderText}
                                    </p>
                                  )}
                                </div>
                              )}
                            </>
                          )}
                        </div>

                        {/* Authentic Instagram bottom Message pill */}
                        <form onSubmit={handleSubmit} className="px-2.5 pb-1 pt-1.5">
                          <div
                            className="flex items-center gap-2 rounded-full border py-1 pl-1 pr-2.5"
                            style={{
                              backgroundColor: 'var(--color-ig-card)',
                              borderColor: 'var(--color-ig-border)',
                            }}
                          >
                            <span
                              aria-hidden="true"
                              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
                              style={{
                                backgroundColor: 'var(--color-ig-blue)',
                                color: '#ffffff',
                              }}
                            >
                              <Camera size={12} />
                            </span>
                            <input
                              type="text"
                              aria-label="Test keyword trigger"
                              placeholder="Message..."
                              value={inputValue}
                              onChange={(e) => setInputValue(e.target.value)}
                              className="min-w-0 flex-1 bg-transparent text-[11px] outline-none"
                              style={{ color: 'var(--color-ig-text)' }}
                            />
                            <ImageIcon
                              size={13}
                              aria-hidden="true"
                              style={{ color: 'var(--color-ig-secondary)' }}
                            />
                            <button
                              type="submit"
                              aria-label="Send test message"
                              className="inline-flex items-center font-semibold"
                              style={{ color: 'var(--color-ig-blue)' }}
                            >
                              <Send size={13} aria-hidden="true" />
                            </button>
                          </div>
                        </form>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </IphoneMockup>
              </div>
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
}
