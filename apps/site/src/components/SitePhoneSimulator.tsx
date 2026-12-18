import { useState, type FormEvent } from 'react';
import { Camera, ExternalLink, Heart, MessageCircle, Send } from 'lucide-react';
import { matchesRuleText } from '@sprintdm/shared';

type DemoScenario = 'comment' | 'story' | 'follow_gate';

const SCENARIOS: Record<
  DemoScenario,
  {
    label: string;
    triggerHint: string;
    defaultInput: string;
    keywords: string[];
    publicReply: string;
    dmMessage: string;
    buttonLabel: string;
  }
> = {
  comment: {
    label: 'Comment to DM',
    triggerHint: 'Keyword: GUIDE',
    defaultInput: 'GUIDE',
    keywords: ['guide', 'link'],
    publicReply: 'Sent! Check your DM',
    dmMessage:
      'Here is the Instagram creator checklist you asked for. Tap below to open it.',
    buttonLabel: 'Open checklist',
  },
  story: {
    label: 'Story reply',
    triggerHint: 'Keyword: PRESET',
    defaultInput: 'PRESET',
    keywords: ['preset', 'pack'],
    publicReply: 'Replied to story in DM',
    dmMessage:
      'Thanks for replying to my story. Here is the Lightroom preset pack download.',
    buttonLabel: 'Get preset pack',
  },
  follow_gate: {
    label: 'Follow-Gate',
    triggerHint: 'Checks follower status first',
    defaultInput: 'TEMPLATE',
    keywords: ['template', 'notion'],
    publicReply: 'Check your DM to unlock',
    dmMessage:
      'Follow verified. Here is your Notion content planner template link.',
    buttonLabel: 'Unlock template',
  },
};

export function SitePhoneSimulator() {
  const [scenario, setScenario] = useState<DemoScenario>('comment');
  const [inputValue, setInputValue] = useState('GUIDE');
  const [testedText, setTestedText] = useState('GUIDE');
  const [followConfirmed, setFollowConfirmed] = useState(true);

  const active = SCENARIOS[scenario];
  const matched = matchesRuleText(testedText, 'contains', active.keywords);

  function selectScenario(next: DemoScenario) {
    setScenario(next);
    setInputValue(SCENARIOS[next].defaultInput);
    setTestedText(SCENARIOS[next].defaultInput);
    setFollowConfirmed(next !== 'follow_gate');
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!inputValue.trim()) return;
    setTestedText(inputValue.trim());
  }

  return (
    <div className="mx-auto flex w-full max-w-[21rem] flex-col items-center gap-3">
      <div
        role="tablist"
        aria-label="Automation scenario preview"
        className="flex w-full items-center justify-between gap-1 rounded-xl border border-border bg-card p-1"
      >
        {(['comment', 'story', 'follow_gate'] as const).map((key) => {
          const selected = scenario === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => selectScenario(key)}
              className={`flex-1 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors ${
                selected
                  ? 'bg-brand-600 text-[var(--color-on-accent)]'
                  : 'text-secondary hover:text-primary'
              }`}
            >
              {SCENARIOS[key].label}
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
          <div className="phone-shell-screen flex h-[32.5rem] flex-col">
            {/* Status bar & Dynamic Island */}
            <div className="flex items-center justify-between px-5 pt-3 pb-2 text-[11px] font-semibold">
              <span>9:41</span>
              <span
                aria-hidden="true"
                className="flex h-5 w-20 items-center justify-end rounded-full bg-black pr-1.5"
              >
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: 'var(--color-phone-island-lens)' }}
                />
              </span>
              <span>5G</span>
            </div>

            {/* Thread header */}
            <div
              className="flex items-center justify-between border-b px-4 py-2.5"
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
                  <p className="text-xs font-semibold" style={{ color: 'var(--color-phone-text)' }}>
                    priya.creates
                  </p>
                  <p className="text-[10px]" style={{ color: 'var(--color-phone-secondary)' }}>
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
                <p className="text-[10px] font-medium" style={{ color: 'var(--color-phone-secondary)' }}>
                  {scenario === 'story' ? 'Story reply from @aarav' : 'Reel comment from @aarav'}
                </p>
                <p className="mt-0.5 font-medium" style={{ color: 'var(--color-phone-text)' }}>
                  {testedText}
                </p>
                {matched && scenario === 'comment' && (
                  <p className="mt-1.5 border-t pt-1.5 text-[11px]" style={{ borderColor: 'var(--color-border)', color: 'var(--color-phone-secondary)' }}>
                    Public reply: <span style={{ color: 'var(--color-phone-text)' }}>{active.publicReply}</span>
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
                  No keyword match for "{testedText}". Try typing{' '}
                  <span className="font-semibold" style={{ color: 'var(--color-phone-text)' }}>
                    {active.defaultInput}
                  </span>
                  .
                </div>
              ) : (
                <>
                  {scenario === 'follow_gate' && (
                    <div
                      className="max-w-[88%] rounded-2xl px-3 py-2.5 text-[11.5px]"
                      style={{
                        backgroundColor: 'var(--color-phone-card)',
                        color: 'var(--color-phone-text)',
                      }}
                    >
                      <p>Follow @priya.creates so I can send your link right over.</p>
                      <button
                        type="button"
                        onClick={() => setFollowConfirmed(true)}
                        className="mt-2 flex w-full items-center justify-center rounded-lg px-2.5 py-1.5 text-[11px] font-semibold"
                        style={{
                          backgroundColor: followConfirmed
                            ? 'var(--color-success-bg)'
                            : 'var(--color-accent)',
                          color: followConfirmed
                            ? 'var(--color-success-text)'
                            : 'var(--color-on-accent)',
                        }}
                      >
                        {followConfirmed ? 'Following verified' : 'Tap to verify follow'}
                      </button>
                    </div>
                  )}

                  {(scenario !== 'follow_gate' || followConfirmed) && (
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
                </>
              )}
            </div>

            {/* Interactive composer */}
            <form
              onSubmit={handleSubmit}
              className="border-t px-3 py-2.5"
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
                  placeholder={`Try "${active.defaultInput}"`}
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
                  Test
                </button>
              </div>
              <div
                aria-hidden="true"
                className="mt-2 flex items-center justify-center gap-1 text-[10px]"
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
