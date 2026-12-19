import { useState, type FormEvent } from 'react';
import {
  Bell,
  Camera,
  Check,
  ExternalLink,
  Heart,
  Lock,
  Mail,
  MessageCircle,
  Send,
} from 'lucide-react';
import {
  AUTOMATION_TEMPLATES,
  extractEmailFromText,
  matchesRuleText,
} from '@sprintdm/shared';

type DemoScenario = 'comment' | 'follow_gate' | 'email_capture' | 'story' | 'reminder';

interface ScenarioSpec {
  shortLabel: string;
  triggerHint: string;
  sourceLabel: string;
  defaultInput: string;
  keywords: string[];
  publicReply: string;
  dmMessage: string;
  buttonLabel: string;
}

const SCENARIOS: Record<DemoScenario, ScenarioSpec> = {
  comment: {
    shortLabel: 'Comment',
    triggerHint: 'Reel trigger: GUIDE',
    sourceLabel: 'Reel comment from @aarav',
    defaultInput: 'GUIDE',
    keywords: ['guide', 'link'],
    publicReply: 'Sent to your DM',
    dmMessage:
      'Here is the Instagram Reel hook checklist you asked for. Tap below to open.',
    buttonLabel: 'Open checklist',
  },
  follow_gate: {
    shortLabel: 'Follow',
    triggerHint: 'Verifies follower first',
    sourceLabel: 'Reel comment from @aarav',
    defaultInput: 'TEMPLATE',
    keywords: ['template', 'freebie', 'send'],
    publicReply: 'Check your DM to unlock',
    dmMessage: AUTOMATION_TEMPLATES.follow_freebie.dmText,
    buttonLabel: AUTOMATION_TEMPLATES.follow_freebie.buttonTitle,
  },
  email_capture: {
    shortLabel: 'Email',
    triggerHint: 'Captures email in DM',
    sourceLabel: 'Reel comment from @aarav',
    defaultInput: 'FREEBIE',
    keywords: AUTOMATION_TEMPLATES.email_freebie.keywords,
    publicReply: 'Check your DM',
    dmMessage: AUTOMATION_TEMPLATES.email_freebie.dmText,
    buttonLabel: AUTOMATION_TEMPLATES.email_freebie.buttonTitle,
  },
  story: {
    shortLabel: 'Story',
    triggerHint: 'Story reply: PRESET',
    sourceLabel: 'Story reply from @aarav',
    defaultInput: 'PRESET',
    keywords: ['preset', 'pack'],
    publicReply: 'Replied in DM',
    dmMessage:
      'Thanks for replying to the story. Here is the Lightroom preset download link.',
    buttonLabel: 'Get preset pack',
  },
  reminder: {
    shortLabel: 'Reminder',
    triggerHint: '30m click recovery',
    sourceLabel: 'Reel comment from @aarav',
    defaultInput: 'DROP',
    keywords: AUTOMATION_TEMPLATES.link_reminder.keywords,
    publicReply: 'Sent your link',
    dmMessage: AUTOMATION_TEMPLATES.link_reminder.dmText,
    buttonLabel: AUTOMATION_TEMPLATES.link_reminder.buttonTitle,
  },
};

const SCENARIO_ORDER: DemoScenario[] = [
  'comment',
  'follow_gate',
  'email_capture',
  'story',
  'reminder',
];

export function SitePhoneSimulator() {
  const [scenario, setScenario] = useState<DemoScenario>('comment');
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
        return;
      }
    }
    setTestedText(trimmed);
  }

  function handleSaveEmail(e: FormEvent) {
    e.preventDefault();
    const parsed = extractEmailFromText(emailInput);
    if (parsed) {
      setCapturedEmail(parsed);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-[24rem] flex-col items-center gap-3">
      <div
        role="tablist"
        aria-label="Automation workflow preview"
        className="site-pill-segment w-full justify-between"
      >
        {SCENARIO_ORDER.map((key) => {
          const selected = scenario === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => selectScenario(key)}
              className="site-pill-tab flex-1"
            >
              {SCENARIOS[key].shortLabel}
            </button>
          );
        })}
      </div>

      <div
        className="phone-shell-frame w-full"
        role="region"
        aria-label="Interactive Instagram DM automation preview"
      >
        <div className="phone-shell-bezel">
          <div className="phone-shell-screen flex h-[30rem] flex-col">
            {/* Status bar and Dynamic Island */}
            <div className="flex items-center justify-between px-5 pt-2.5 pb-1.5 text-[11px] font-semibold">
              <span className="tabular-nums">9:41</span>
              <span
                aria-hidden="true"
                className="flex h-5 w-20 items-center justify-end rounded-full bg-black pr-1.5"
              >
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: 'var(--color-phone-island-lens)' }}
                />
              </span>
              <span className="font-mono-meta text-[10px]">5G</span>
            </div>

            {/* Thread header */}
            <div
              className="flex items-center justify-between border-b px-4 py-2"
              style={{ borderColor: 'var(--color-border)' }}
            >
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-semibold"
                  style={{
                    backgroundColor: 'var(--color-accent)',
                    color: 'var(--color-on-accent)',
                  }}
                >
                  PC
                </span>
                <div className="leading-tight">
                  <p
                    className="text-xs font-semibold"
                    style={{ color: 'var(--color-phone-text)' }}
                  >
                    priya.creates
                  </p>
                  <p
                    className="text-[10px]"
                    style={{ color: 'var(--color-phone-secondary)' }}
                  >
                    {active.triggerHint}
                  </p>
                </div>
              </div>
              <MessageCircle
                size={15}
                aria-hidden="true"
                style={{ color: 'var(--color-phone-secondary)' }}
              />
            </div>

            {/* Conversation timeline */}
            <div className="flex flex-1 flex-col gap-2.5 overflow-y-auto px-3.5 py-3 text-xs">
              <div
                className="rounded-xl border px-3 py-2"
                style={{
                  backgroundColor: 'var(--color-phone-card)',
                  borderColor: 'var(--color-border)',
                }}
              >
                <p
                  className="text-[10px] font-medium"
                  style={{ color: 'var(--color-phone-secondary)' }}
                >
                  {active.sourceLabel}
                </p>
                <p
                  className="mt-0.5 font-medium"
                  style={{ color: 'var(--color-phone-text)' }}
                >
                  {testedText}
                </p>
                {matched && scenario !== 'story' && (
                  <p
                    className="mt-1.5 border-t pt-1.5 text-[11px]"
                    style={{
                      borderColor: 'var(--color-border)',
                      color: 'var(--color-phone-secondary)',
                    }}
                  >
                    Public reply:{' '}
                    <span style={{ color: 'var(--color-phone-text)' }}>
                      {active.publicReply}
                    </span>
                  </p>
                )}
              </div>

              {!matched ? (
                <div
                  className="rounded-xl border px-3 py-2.5 text-[11px]"
                  style={{
                    backgroundColor: 'var(--color-phone-card)',
                    borderColor: 'var(--color-border)',
                    color: 'var(--color-phone-secondary)',
                  }}
                >
                  No keyword match for &ldquo;{testedText}&rdquo;. Try typing{' '}
                  <span
                    className="font-semibold"
                    style={{ color: 'var(--color-phone-text)' }}
                  >
                    {active.defaultInput}
                  </span>
                </div>
              ) : (
                <>
                  {scenario === 'follow_gate' && (
                    <div
                      className="max-w-[90%] rounded-2xl border px-3 py-2.5 text-[11.5px]"
                      style={{
                        backgroundColor: 'var(--color-phone-card)',
                        borderColor: 'var(--color-border)',
                        color: 'var(--color-phone-text)',
                      }}
                    >
                      <div
                        className="mb-1 flex items-center gap-1.5 text-[10px] font-medium"
                        style={{ color: 'var(--color-phone-secondary)' }}
                      >
                        <Lock size={11} aria-hidden="true" />
                        <span>is_user_follow_business check</span>
                      </div>
                      <p>
                        Follow @priya.creates first, then tap below to verify and get the link.
                      </p>
                      <button
                        type="button"
                        onClick={() => setFollowConfirmed((prev) => !prev)}
                        className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold"
                        style={{
                          backgroundColor: followConfirmed
                            ? 'var(--color-success-bg)'
                            : 'var(--color-accent)',
                          color: followConfirmed
                            ? 'var(--color-success-text)'
                            : 'var(--color-on-accent)',
                        }}
                      >
                        {followConfirmed && <Check size={12} aria-hidden="true" />}
                        <span>
                          {followConfirmed ? 'Follow verified' : 'Tap to verify follow'}
                        </span>
                      </button>
                    </div>
                  )}

                  {scenario === 'email_capture' && (
                    <div
                      className="max-w-[92%] rounded-2xl border px-3 py-2.5 text-[11.5px]"
                      style={{
                        backgroundColor: 'var(--color-phone-card)',
                        borderColor: 'var(--color-border)',
                        color: 'var(--color-phone-text)',
                      }}
                    >
                      <div
                        className="mb-1 flex items-center gap-1.5 text-[10px] font-medium"
                        style={{ color: 'var(--color-phone-secondary)' }}
                      >
                        <Mail size={11} aria-hidden="true" />
                        <span>Lead capture prompt</span>
                      </div>
                      <p>Drop your best email address and the download link sends right here.</p>
                      {capturedEmail ? (
                        <div
                          className="mt-2 flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[11px]"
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
                            Reset
                          </button>
                        </div>
                      ) : (
                        <form onSubmit={handleSaveEmail} className="mt-2 flex gap-1.5">
                          <input
                            type="email"
                            aria-label="Enter email to unlock download"
                            value={emailInput}
                            onChange={(e) => setEmailInput(e.target.value)}
                            className="min-w-0 flex-1 rounded-lg border px-2 py-1 text-[11px]"
                            style={{
                              borderColor: 'var(--color-border-emphasized)',
                              backgroundColor: 'var(--color-phone-screen)',
                              color: 'var(--color-phone-text)',
                            }}
                          />
                          <button
                            type="submit"
                            className="rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                            style={{
                              backgroundColor: 'var(--color-accent)',
                              color: 'var(--color-on-accent)',
                            }}
                          >
                            Send
                          </button>
                        </form>
                      )}
                    </div>
                  )}

                  {(scenario !== 'follow_gate' || followConfirmed) &&
                    (scenario !== 'email_capture' || Boolean(capturedEmail)) && (
                      <div
                        className="max-w-[90%] rounded-2xl border p-3"
                        style={{
                          backgroundColor: 'var(--color-phone-card)',
                          borderColor: 'var(--color-border)',
                          color: 'var(--color-phone-text)',
                        }}
                      >
                        <p className="leading-relaxed">{active.dmMessage}</p>
                        <span
                          className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[11px] font-semibold"
                          style={{
                            backgroundColor: 'var(--color-accent)',
                            color: 'var(--color-on-accent)',
                          }}
                        >
                          <span>{active.buttonLabel}</span>
                          <ExternalLink size={11} aria-hidden="true" />
                        </span>
                      </div>
                    )}

                  {scenario === 'reminder' && (
                    <div
                      className="max-w-[92%] rounded-2xl border px-3 py-2 text-[11px]"
                      style={{
                        backgroundColor: 'var(--color-phone-card)',
                        borderColor: 'var(--color-border)',
                        color: 'var(--color-phone-text)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="inline-flex items-center gap-1 text-[10px] font-medium"
                          style={{ color: 'var(--color-phone-secondary)' }}
                        >
                          <Bell size={11} aria-hidden="true" />
                          <span>30m click-recovery nudge</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowReminderPing((v) => !v)}
                          className="text-[10px] font-medium underline"
                          style={{ color: 'var(--color-phone-action)' }}
                        >
                          {showReminderPing ? 'Hide' : 'Simulate'}
                        </button>
                      </div>
                      {showReminderPing && (
                        <p
                          className="mt-1.5 leading-relaxed"
                          style={{ color: 'var(--color-phone-secondary)' }}
                        >
                          {AUTOMATION_TEMPLATES.link_reminder.reminderText}
                        </p>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Interactive composer */}
            <form
              onSubmit={handleSubmit}
              className="border-t px-3 py-2"
              style={{ borderColor: 'var(--color-border)' }}
            >
              <div
                className="flex items-center gap-2 rounded-full border px-2 py-1"
                style={{
                  backgroundColor: 'var(--color-phone-card)',
                  borderColor: 'var(--color-border)',
                }}
              >
                <span
                  aria-hidden="true"
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
                  style={{
                    backgroundColor: 'var(--color-phone-blue)',
                    color: 'var(--color-on-accent)',
                  }}
                >
                  <Camera size={12} />
                </span>
                <input
                  type="text"
                  aria-label="Test keyword comment"
                  placeholder={`Type ${active.defaultInput}`}
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  className="min-w-0 flex-1 bg-transparent text-xs outline-none"
                  style={{ color: 'var(--color-phone-text)' }}
                />
                <button
                  type="submit"
                  aria-label="Simulate trigger"
                  className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold"
                  style={{ color: 'var(--color-phone-action)' }}
                >
                  <Send size={12} aria-hidden="true" />
                  <span>Test</span>
                </button>
              </div>
              <div
                aria-hidden="true"
                className="mt-1.5 flex items-center justify-center gap-1 text-[10px]"
                style={{ color: 'var(--color-phone-secondary)' }}
              >
                <Heart size={10} />
                <span>Interactive rule preview</span>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
