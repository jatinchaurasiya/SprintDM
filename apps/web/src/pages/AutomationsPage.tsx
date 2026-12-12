import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, Lock, Sparkles } from 'lucide-react';
import { apiFetch, type AuthMeResponse } from '../lib/api';

interface RuleItem {
  id: string;
  name: string;
  triggerType: 'comment' | 'story_reply' | 'dm_keyword';
  mediaId: string | null;
  matchType: 'exact' | 'contains' | 'any';
  keywords: string[];
  publicReplies: string[];
  dmText: string;
  dmButtons: Array<{ title: string; url: string }>;
  requireFollowGate: boolean;
  isEnabled: boolean;
}

interface MediaItem {
  id: string;
  caption?: string;
  media_type: string;
  media_url?: string;
  thumbnail_url?: string;
}

export function AutomationsPage({
  me,
  selectedAccountId,
}: {
  me: AuthMeResponse;
  selectedAccountId: string;
}) {
  const qc = useQueryClient();
  const [showBuilder, setShowBuilder] = useState(false);

  const [name, setName] = useState('Reel Guide DM');
  const [triggerType, setTriggerType] = useState<
    'comment' | 'story_reply' | 'dm_keyword'
  >('comment');
  const [mediaId, setMediaId] = useState<string>('');
  const [matchType, setMatchType] = useState<'exact' | 'contains' | 'any'>(
    'contains',
  );
  const [keywordsText, setKeywordsText] = useState('guide, link, price');
  const [publicRepliesText, setPublicRepliesText] = useState(
    'Sent! Check your DM 👇\nJust messaged you!',
  );
  const [dmText, setDmText] = useState(
    'Hey! Thanks for commenting. Here is your link 👇',
  );
  const [btnTitle, setBtnTitle] = useState('Get Instant Access');
  const [btnUrl, setBtnUrl] = useState('https://sprintdm.site');
  const [requireFollowGate, setRequireFollowGate] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: rulesData } = useQuery({
    queryKey: ['rules', selectedAccountId],
    queryFn: () =>
      apiFetch<{ rules: RuleItem[] }>(
        `/api/rules?igAccountId=${encodeURIComponent(selectedAccountId)}`,
      ),
    enabled: Boolean(selectedAccountId),
  });

  const { data: mediaData } = useQuery({
    queryKey: ['ig-media', selectedAccountId],
    queryFn: () =>
      apiFetch<{ media: MediaItem[] }>(
        `/api/ig/accounts/${encodeURIComponent(selectedAccountId)}/media`,
      ),
    enabled: Boolean(selectedAccountId) && showBuilder && triggerType === 'comment',
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/rules', {
        method: 'POST',
        body: JSON.stringify({
          igAccountId: selectedAccountId,
          name,
          triggerType,
          mediaId:
            triggerType === 'comment'
              ? mediaId.trim() || null
              : null,
          matchType,
          keywords: keywordsText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          publicReplies:
            triggerType === 'comment'
              ? publicRepliesText
                  .split('\n')
                  .map((s) => s.trim())
                  .filter(Boolean)
              : [],
          dmText,
          dmButtons:
            btnTitle.trim() && btnUrl.trim()
              ? [{ title: btnTitle.trim(), url: btnUrl.trim() }]
              : [],
          requireFollowGate,
          isEnabled: true,
        }),
      }),
    onSuccess: () => {
      setError(null);
      setShowBuilder(false);
      void qc.invalidateQueries({ queryKey: ['rules', selectedAccountId] });
    },
    onError: (err) => {
      setError(err instanceof Error ? err.message : 'Failed to create rule');
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, isEnabled }: { id: string; isEnabled: boolean }) =>
      apiFetch(`/api/rules/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isEnabled }),
      }),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ['rules', selectedAccountId] }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/rules/${id}`, { method: 'DELETE' }),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ['rules', selectedAccountId] }),
  });

  if (!selectedAccountId) {
    return (
      <div className="rounded-2xl bg-zinc-900/60 border border-zinc-800 p-8 text-center text-sm text-zinc-400">
        Connect an Instagram Creator account first to create automation rules.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Automations</h1>
          <p className="text-sm text-zinc-400">
            Comment-to-DM, Story Reaction replies, and DM keyword flows.
          </p>
        </div>
        <button
          onClick={() => setShowBuilder(!showBuilder)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-sm font-semibold text-white"
        >
          <Plus className="w-4 h-4" />
          {showBuilder ? 'Close Builder' : 'New Rule'}
        </button>
      </div>

      <div className="rounded-xl bg-zinc-900/70 border border-zinc-800 px-4 py-3 text-xs text-zinc-300">
        <strong>Required Instagram setting:</strong> In the Instagram app on your phone, go to{' '}
        <em>Settings and activity → Messages and story replies → Message controls → Connected tools</em> and turn{' '}
        <strong>ON “Allow access to messages”</strong> so Meta allows SprintDM to send your automated DMs.
      </div>

      {showBuilder && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 rounded-2xl bg-zinc-900/70 border border-zinc-800 p-6">
          <div className="lg:col-span-2 space-y-4">
            <h2 className="text-lg font-semibold">Create Automation Rule</h2>

            {error && (
              <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/30 text-xs text-rose-300">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Rule Name
                </label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Trigger Event
                </label>
                <select
                  value={triggerType}
                  onChange={(e) =>
                    setTriggerType(
                      e.target.value as 'comment' | 'story_reply' | 'dm_keyword',
                    )
                  }
                  className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm"
                >
                  <option value="comment">Comment on Post / Reel</option>
                  <option value="story_reply">Every Story Reaction / Reply</option>
                  <option value="dm_keyword">DM Keyword Reply</option>
                </select>
              </div>
            </div>

            {triggerType === 'comment' && (
              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Target Post / Reel (leave blank for Any Post — Unlimited plan)
                </label>
                <input
                  placeholder="Paste Media ID or pick below"
                  value={mediaId}
                  onChange={(e) => setMediaId(e.target.value)}
                  className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm mb-2"
                />
                {mediaData?.media && mediaData.media.length > 0 && (
                  <div className="flex gap-2 overflow-x-auto pb-2">
                    {mediaData.media.slice(0, 8).map((m) => (
                      <button
                        type="button"
                        key={m.id}
                        onClick={() => setMediaId(m.id)}
                        className={`shrink-0 w-16 h-16 rounded-lg overflow-hidden border-2 ${
                          mediaId === m.id
                            ? 'border-violet-500'
                            : 'border-zinc-800'
                        }`}
                      >
                        <img
                          src={m.thumbnail_url || m.media_url}
                          alt={m.caption || 'IG Media'}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Match Mode
                </label>
                <select
                  value={matchType}
                  onChange={(e) =>
                    setMatchType(e.target.value as 'exact' | 'contains' | 'any')
                  }
                  className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm"
                >
                  <option value="contains">Contains Keyword</option>
                  <option value="exact">Exact Match</option>
                  <option value="any">Any Comment / Reply</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-zinc-400 mb-1">
                  Keywords (comma separated)
                </label>
                <input
                  disabled={matchType === 'any'}
                  value={keywordsText}
                  onChange={(e) => setKeywordsText(e.target.value)}
                  placeholder="guide, link, price"
                  className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm disabled:opacity-50"
                />
              </div>
            </div>

            {triggerType === 'comment' && (
              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Public Comment Replies (one per line — auto-rotated)
                </label>
                <textarea
                  rows={2}
                  value={publicRepliesText}
                  onChange={(e) => setPublicRepliesText(e.target.value)}
                  className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm"
                />
              </div>
            )}

            <div>
              <label className="block text-xs text-zinc-400 mb-1">
                Private DM Message
              </label>
              <textarea
                rows={3}
                value={dmText}
                onChange={(e) => setDmText(e.target.value)}
                className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Button Label (max 20 chars)
                </label>
                <input
                  maxLength={20}
                  value={btnTitle}
                  onChange={(e) => setBtnTitle(e.target.value)}
                  className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">
                  Destination URL
                </label>
                <input
                  value={btnUrl}
                  onChange={(e) => setBtnUrl(e.target.value)}
                  className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <label className="flex items-center justify-between p-3 rounded-xl bg-zinc-950 border border-zinc-800 cursor-pointer">
              <div>
                <div className="text-sm font-medium flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-violet-400" />
                  Require Follow-Gate (Only followers get the link)
                  {!me.limits.allowFollowGate && (
                    <Lock className="w-3.5 h-3.5 text-amber-400" />
                  )}
                </div>
                <div className="text-xs text-zinc-400">
                  Verifies follower status via Instagram API before unlocking link.
                </div>
              </div>
              <input
                type="checkbox"
                checked={requireFollowGate}
                disabled={!me.limits.allowFollowGate}
                onChange={(e) => setRequireFollowGate(e.target.checked)}
                className="h-4 w-4 accent-violet-600"
              />
            </label>

            <button
              onClick={() => createMutation.mutate()}
              disabled={createMutation.isPending}
              className="px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 font-semibold text-sm text-white"
            >
              {createMutation.isPending ? 'Saving...' : 'Save & Activate Rule'}
            </button>
          </div>

          {/* Live iPhone DM Preview */}
          <div className="rounded-3xl bg-zinc-950 border border-zinc-800 p-4 flex flex-col justify-between">
            <div className="text-[11px] uppercase tracking-wider text-zinc-500 text-center mb-3">
              Live Instagram DM Preview
            </div>
            <div className="space-y-3 my-auto">
              {triggerType === 'comment' && (
                <div className="text-xs bg-zinc-900 rounded-xl p-3 border border-zinc-800">
                  <div className="text-zinc-400 mb-1">Public Comment Reply:</div>
                  <div className="text-zinc-100">
                    {publicRepliesText.split('\n')[0] || 'Sent! Check DM 👇'}
                  </div>
                </div>
              )}
              <div className="bg-zinc-900 rounded-2xl p-3.5 border border-zinc-800 space-y-2.5">
                <div className="text-xs text-zinc-100 whitespace-pre-wrap">
                  {dmText}
                  {me.user.plan === 'free' && (
                    <span className="block mt-2 text-zinc-400">
                      ⚡ Sent via SprintDM
                    </span>
                  )}
                </div>
                {btnTitle && (
                  <div className="w-full py-2 text-center rounded-xl bg-violet-600/20 border border-violet-500/40 text-violet-300 text-xs font-semibold">
                    {btnTitle}
                  </div>
                )}
              </div>
            </div>
            <div className="text-[11px] text-zinc-500 text-center mt-3">
              {requireFollowGate
                ? 'Follow-Gate active: verifies follower before link'
                : 'Instant delivery (<2s)'}
            </div>
          </div>
        </div>
      )}

      {/* Existing Rules */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {(rulesData?.rules ?? []).map((rule) => (
          <div
            key={rule.id}
            className="rounded-2xl bg-zinc-900/60 border border-zinc-800 p-5 flex flex-col justify-between gap-4"
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-semibold">{rule.name}</h3>
                  <div className="text-xs text-zinc-400 mt-0.5">
                    {rule.triggerType} • {rule.matchType} •{' '}
                    {rule.mediaId ? `Post ${rule.mediaId.slice(0, 8)}…` : 'Any Post'}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={rule.isEnabled}
                  onChange={(e) =>
                    toggleMutation.mutate({
                      id: rule.id,
                      isEnabled: e.target.checked,
                    })
                  }
                  className="h-4 w-4 accent-violet-600 cursor-pointer"
                />
              </div>

              {rule.keywords.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {rule.keywords.map((kw) => (
                    <span
                      key={kw}
                      className="px-2 py-0.5 rounded-md bg-zinc-800 text-xs text-zinc-300"
                    >
                      {kw}
                    </span>
                  ))}
                </div>
              )}
              <p className="text-xs text-zinc-400 mt-3 line-clamp-2">
                {rule.dmText}
              </p>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-zinc-800/80 text-xs">
              <span className="text-zinc-400">
                {rule.requireFollowGate ? '🔒 Follow-Gate ON' : '⚡ Instant DM'}
              </span>
              <button
                onClick={() => deleteMutation.mutate(rule.id)}
                className="text-zinc-500 hover:text-rose-400 inline-flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
