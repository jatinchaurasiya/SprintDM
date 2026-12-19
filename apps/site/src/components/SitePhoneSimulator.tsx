import { useState, type FormEvent } from 'react';
import {
  Bell,
  Bookmark,
  Camera,
  Check,
  ChevronLeft,
  ExternalLink,
  Heart,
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
    shortLabel: 'Comment-to-DM',
    title: 'Comment-to-DM',
    subtitle: 'Reply publicly and deliver your link inside DMs in seconds.',
    triggerHint: 'Keyword: GUIDE',
    sourceLabel: 'Comment on your Reel',
    defaultInput: 'GUIDE',
    keywords: ['guide', 'link'],
    publicReply: 'Sent to your DM',
    dmMessage: 'Here is the Instagram Reel hook checklist you asked for. Tap below to open.',
    buttonLabel: 'Open checklist',
    caption: 'Comment GUIDE for my 3-second Reel hook checklist',
  },
  follow_gate: {
    shortLabel: 'Follow-Gate',
    title: '2-Step Follow-Gate',
    subtitle: 'Verify follower status through Meta Graph API before unlocking links.',
    triggerHint: 'Verifies follower first',
    sourceLabel: 'Comment on your Reel',
    defaultInput: 'TEMPLATE',
    keywords: ['template', 'freebie', 'send'],
    publicReply: 'Check your DM',
    dmMessage: AUTOMATION_TEMPLATES.follow_freebie.dmText,
    buttonLabel: AUTOMATION_TEMPLATES.follow_freebie.buttonTitle,
    caption: 'Comment TEMPLATE and follow to grab the Notion planner',
  },
  email_capture: {
    shortLabel: 'Email capture',
    title: 'Freebie for Email',
    subtitle: 'Collect and validate email leads right inside Instagram DMs.',
    triggerHint: 'Lead capture in DM',
    sourceLabel: 'Comment on your Reel',
    defaultInput: 'FREEBIE',
    keywords: AUTOMATION_TEMPLATES.email_freebie.keywords,
    publicReply: 'Check your DM',
    dmMessage: AUTOMATION_TEMPLATES.email_freebie.dmText,
    buttonLabel: AUTOMATION_TEMPLATES.email_freebie.buttonTitle,
    caption: 'Comment FREEBIE to get the lighting breakdown in your inbox',
  },
  story: {
    shortLabel: 'Story reply',
    title: 'Story reply trigger',
    subtitle: 'Answer Story replies and reactions with instant resources.',
    triggerHint: 'Story reply: PRESET',
    sourceLabel: 'Replied to your Story',
    defaultInput: 'PRESET',
    keywords: ['preset', 'pack'],
    publicReply: 'Replied in DM',
    dmMessage: 'Thanks for replying to the story. Here is the Lightroom preset download link.',
    buttonLabel: 'Get preset pack',
    caption: 'Reply PRESET to my story for the mobile DNG pack',
  },
  reminder: {
    shortLabel: 'Click reminder',
    title: '30m Link Reminder',
    subtitle: 'Follow up politely when a viewer forgets to tap your DM link.',
    triggerHint: '30m click recovery',
    sourceLabel: 'Comment on your Reel',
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
  const [scenario, setScenario] = useState<DemoScenario>('comment');
  const [view, setView] = useState<PhoneView>('dm');
  const [animKey, setAnimKey] = useState(0);
  const [inputValue, setInputValue] = useState('GUIDE');
  const [testedText, setTestedText] = useState('GUIDE');
  const [followConfirmed, setFollowConfirmed] = useState(false);
  const [capturedEmail, setCapturedEmail] = useState<string | null>('aarav@studio.co');
  const [emailInput, setEmailInput] = useState('aarav@studio.co');
  const [showReminderPing, setShowReminderPing] = useState(true);

  const active = SCENARIOS[scenario];
  const matched = matchesRuleText(testedText, 'contains', active.keywords);

  function selectScenario(next: DemoScenario) {
    setScenario(next);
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
    <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
      {/* Left rail: calm editorial scenario list + view switch */}
      <div className="flex flex-col gap-6 lg:col-span-6">
        <div className="max-w-lg">
          <h2 className="site-section-h2">Try the real DM flow right here</h2>
          <p className="mt-3 text-base leading-relaxed text-secondary">
            Pick a playbook below or type a keyword inside the phone. See how comments, Follow-Gate checks, and Story replies look to your audience.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Automation scenario preview"
          className="flex flex-col gap-2"
        >
          {SCENARIO_ORDER.map((key) => {
            const spec = SCENARIOS[key];
            const selected = scenario === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => selectScenario(key)}
                className="scenario-rail-btn"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-primary">{spec.title}</p>
                  <p className="mt-0.5 text-xs leading-snug text-secondary">
                    {spec.subtitle}
                  </p>
                </div>
                <span className="font-mono-meta shrink-0 text-[11px] text-[var(--color-text-accent)]">
                  {spec.defaultInput}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3">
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
              className="site-pill-tab"
            >
              DM thread
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === 'reel'}
              onClick={() => setView('reel')}
              className="site-pill-tab"
            >
              Reel post
            </button>
          </div>
        </div>
      </div>

      {/* Right stage: Authentic Machined Titanium iPhone 16 Pro hardware frame */}
      <div className="flex justify-center lg:col-span-6 lg:justify-end">
        <IphoneMockup
          ariaLabel="Interactive Instagram Reel and DM automation preview"
          maxWidth={318}
          height={560}
          screenBg={view === 'reel' ? 'var(--color-iphone-bezel)' : 'var(--color-ig-screen)'}
          screenText={view === 'reel' ? 'var(--color-ig-reel-text)' : 'var(--color-ig-text)'}
          statusBarTextColor={view === 'reel' ? '#ffffff' : undefined}
        >
          {view === 'reel' ? (
            <div className="relative flex flex-1 flex-col overflow-hidden">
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
                    <CreatorAvatar size={26} />
                    <span className="truncate text-xs font-semibold">priya.creates</span>
                  </div>
                  <p className="mt-2 text-[11.5px] leading-snug opacity-95">
                    {active.caption}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setView('dm');
                      setAnimKey((k) => k + 1);
                    }}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold"
                    style={{
                      backgroundColor: 'var(--color-accent)',
                      color: 'var(--color-on-accent)',
                    }}
                  >
                    <MessageCircle size={12} aria-hidden="true" />
                    <span>Comment &ldquo;{active.defaultInput}&rdquo;</span>
                  </button>
                </div>
                <div className="flex flex-col items-center gap-3 pb-1 opacity-95" aria-hidden="true">
                  <Heart size={19} />
                  <MessageCircle size={19} />
                  <Send size={18} />
                  <Bookmark size={18} />
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-1 flex-col overflow-hidden">
              <div
                className="flex items-center justify-between border-b px-3 py-2.5"
                style={{ borderColor: 'var(--color-ig-border)' }}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <ChevronLeft
                    size={18}
                    aria-hidden="true"
                    style={{ color: 'var(--color-ig-text)' }}
                  />
                  <CreatorAvatar size={28} />
                  <div className="min-w-0 leading-tight">
                    <p
                      className="truncate text-xs font-semibold"
                      style={{ color: 'var(--color-ig-text)' }}
                    >
                      priya.creates
                    </p>
                    <p
                      className="truncate text-[10px]"
                      style={{ color: 'var(--color-ig-secondary)' }}
                    >
                      {active.triggerHint}
                    </p>
                  </div>
                </div>
                <div
                  className="flex items-center gap-2.5"
                  style={{ color: 'var(--color-ig-secondary)' }}
                  aria-hidden="true"
                >
                  <Phone size={15} />
                  <Video size={16} />
                </div>
              </div>

              <div
                key={`${scenario}-${animKey}`}
                className="flex flex-1 flex-col gap-2.5 overflow-y-auto px-3.5 py-3 text-xs"
              >
                <div className="dm-bubble-enter ml-auto max-w-[82%]">
                  <p
                    className="mb-1 text-right text-[10px]"
                    style={{ color: 'var(--color-ig-secondary)' }}
                  >
                    {active.sourceLabel}
                  </p>
                  <div
                    className="rounded-2xl rounded-tr-sm px-3.5 py-2 text-[12px] font-medium"
                    style={{
                      backgroundColor: 'var(--color-accent)',
                      color: 'var(--color-on-accent)',
                    }}
                  >
                    {testedText}
                  </div>
                </div>

                {!matched ? (
                  <div
                    className="dm-bubble-enter dm-bubble-delay-1 max-w-[88%] rounded-2xl px-3 py-2.5 text-[11.5px]"
                    style={{
                      backgroundColor: 'var(--color-ig-card)',
                      color: 'var(--color-ig-secondary)',
                    }}
                  >
                    No keyword match for &ldquo;{testedText}&rdquo;. Try typing{' '}
                    <span
                      className="font-semibold"
                      style={{ color: 'var(--color-ig-text)' }}
                    >
                      {active.defaultInput}
                    </span>
                  </div>
                ) : (
                  <>
                    {scenario !== 'story' && (
                      <div
                        className="dm-bubble-enter dm-bubble-delay-1 max-w-[86%] rounded-xl border px-2.5 py-1.5 text-[10.5px]"
                        style={{
                          borderColor: 'var(--color-ig-border)',
                          color: 'var(--color-ig-secondary)',
                        }}
                      >
                        Public reply sent:{' '}
                        <span style={{ color: 'var(--color-ig-text)' }}>
                          {active.publicReply}
                        </span>
                      </div>
                    )}

                    {scenario === 'follow_gate' && (
                      <div className="dm-bubble-enter dm-bubble-delay-1 flex max-w-[92%] items-end gap-1.5">
                        <CreatorAvatar size={20} />
                        <div
                          className="rounded-2xl rounded-bl-sm px-3 py-2.5 text-[11.5px]"
                          style={{
                            backgroundColor: 'var(--color-ig-card)',
                            color: 'var(--color-ig-text)',
                          }}
                        >
                          <div
                            className="mb-1 flex items-center gap-1 text-[10px]"
                            style={{ color: 'var(--color-ig-secondary)' }}
                          >
                            <Lock size={10} aria-hidden="true" />
                            <span>Follow verification</span>
                          </div>
                          <p>Follow @priya.creates first, then tap below to verify.</p>
                          <button
                            type="button"
                            onClick={() => setFollowConfirmed((prev) => !prev)}
                            className="mt-2 flex w-full items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold"
                            style={{
                              backgroundColor: followConfirmed
                                ? 'var(--color-success-bg)'
                                : 'var(--color-accent)',
                              color: followConfirmed
                                ? 'var(--color-success-text)'
                                : 'var(--color-on-accent)',
                            }}
                          >
                            {followConfirmed && <Check size={11} aria-hidden="true" />}
                            <span>
                              {followConfirmed ? 'Follow verified' : 'Tap to verify'}
                            </span>
                          </button>
                        </div>
                      </div>
                    )}

                    {scenario === 'email_capture' && (
                      <div className="dm-bubble-enter dm-bubble-delay-1 flex max-w-[92%] items-end gap-1.5">
                        <CreatorAvatar size={20} />
                        <div
                          className="w-full rounded-2xl rounded-bl-sm px-3 py-2.5 text-[11.5px]"
                          style={{
                            backgroundColor: 'var(--color-ig-card)',
                            color: 'var(--color-ig-text)',
                          }}
                        >
                          <div
                            className="mb-1 flex items-center gap-1 text-[10px]"
                            style={{ color: 'var(--color-ig-secondary)' }}
                          >
                            <Mail size={10} aria-hidden="true" />
                            <span>Email lead capture</span>
                          </div>
                          <p>Drop your best email below for the download link.</p>
                          {capturedEmail ? (
                            <div
                              className="mt-2 flex items-center justify-between rounded-lg px-2 py-1 text-[10.5px]"
                              style={{
                                backgroundColor: 'var(--color-success-bg)',
                                color: 'var(--color-success-text)',
                              }}
                            >
                              <span className="truncate font-medium">Saved {capturedEmail}</span>
                              <button
                                type="button"
                                onClick={() => setCapturedEmail(null)}
                                className="ml-2 underline"
                              >
                                Edit
                              </button>
                            </div>
                          ) : (
                            <form onSubmit={handleSaveEmail} className="mt-2 flex gap-1">
                              <input
                                type="email"
                                aria-label="Enter email to continue"
                                value={emailInput}
                                onChange={(e) => setEmailInput(e.target.value)}
                                className="min-w-0 flex-1 rounded-lg border px-2 py-1 text-[11px]"
                                style={{
                                  borderColor: 'var(--color-ig-border)',
                                  backgroundColor: 'var(--color-ig-screen)',
                                  color: 'var(--color-ig-text)',
                                }}
                              />
                              <button
                                type="submit"
                                className="rounded-lg px-2 py-1 text-[11px] font-semibold"
                                style={{
                                  backgroundColor: 'var(--color-accent)',
                                  color: 'var(--color-on-accent)',
                                }}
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
                          <CreatorAvatar size={20} />
                          <div
                            className="rounded-2xl rounded-bl-sm p-3"
                            style={{
                              backgroundColor: 'var(--color-ig-bubble)',
                              color: 'var(--color-ig-text)',
                            }}
                          >
                            <p className="text-[11.5px] leading-relaxed">{active.dmMessage}</p>
                            <span
                              className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold"
                              style={{
                                backgroundColor: 'var(--color-ig-screen)',
                                color: 'var(--color-ig-text)',
                                border: '1px solid var(--color-ig-border)',
                              }}
                            >
                              <span>{active.buttonLabel}</span>
                              <ExternalLink size={11} aria-hidden="true" />
                            </span>
                          </div>
                        </div>
                      )}

                    {scenario === 'reminder' && (
                      <div
                        className="dm-bubble-enter dm-bubble-delay-2 ml-6 rounded-xl border px-2.5 py-2 text-[10.5px]"
                        style={{
                          borderColor: 'var(--color-ig-border)',
                          color: 'var(--color-ig-secondary)',
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 font-medium">
                            <Bell size={10} aria-hidden="true" />
                            <span>30m click-recovery nudge</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowReminderPing((v) => !v)}
                            className="font-medium underline"
                            style={{ color: 'var(--color-ig-blue)' }}
                          >
                            {showReminderPing ? 'Hide' : 'Show'}
                          </button>
                        </div>
                        {showReminderPing && (
                          <p className="mt-1 leading-relaxed">
                            {AUTOMATION_TEMPLATES.link_reminder.reminderText}
                          </p>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>

              <form
                onSubmit={handleSubmit}
                className="border-t px-3 py-2.5"
                style={{ borderColor: 'var(--color-ig-border)' }}
              >
                <div
                  className="flex items-center gap-2 rounded-full border px-2 py-1"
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
                    placeholder={`Type ${active.defaultInput}`}
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    className="min-w-0 flex-1 bg-transparent text-xs outline-none"
                    style={{ color: 'var(--color-ig-text)' }}
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold"
                    style={{ color: 'var(--color-ig-blue)' }}
                  >
                    <Send size={11} aria-hidden="true" />
                    <span>Send</span>
                  </button>
                </div>
              </form>
            </div>
          )}
        </IphoneMockup>
      </div>
    </div>
  );
}
