import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Send, UserCheck, MousePointerClick, Plus, Instagram } from 'lucide-react';
import { API_BASE, apiFetch, type AuthMeResponse } from '../lib/api';

interface AnalyticsResponse {
  totals: {
    commentsMatched: number;
    dmsSent: number;
    followGatePrompts: number;
    followGatePassed: number;
    linkClicks: number;
  };
  recentLogs: Array<{
    id: string;
    eventType: string;
    commenterUsername: string | null;
    triggerText: string | null;
    status: string;
    errorDetail: string | null;
    createdAt: number;
  }>;
}

export function DashboardPage({
  me,
  selectedAccountId,
}: {
  me: AuthMeResponse;
  selectedAccountId: string;
}) {
  const { data } = useQuery({
    queryKey: ['analytics', selectedAccountId, 7],
    queryFn: () =>
      apiFetch<AnalyticsResponse>(
        `/api/analytics?igAccountId=${encodeURIComponent(selectedAccountId)}&days=7`,
      ),
    enabled: Boolean(selectedAccountId),
  });

  const [banner, setBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const connected = params.get('connected');
    const oauthErr = params.get('error');
    if (connected) {
      setBanner({
        type: 'success',
        text: `Connected Instagram account @${connected} successfully!`,
      });
      window.history.replaceState({}, '', window.location.pathname);
    } else if (oauthErr) {
      setBanner({ type: 'error', text: oauthErr });
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  const dmLimit = me.limits.monthlyDmLimit;
  const dmPct = dmLimit
    ? Math.min(100, Math.round((me.monthlyUsage.dmsSent / dmLimit) * 100))
    : 0;
  const igDmDisabledError = data?.recentLogs?.find(
    (l) =>
      l.status === 'failed' &&
      (l.errorDetail?.includes('Allow access to messages') ||
        l.errorDetail?.includes('disabled access to Instagram Direct Messaging')),
  );

  return (
    <div className="space-y-6">
      {igDmDisabledError && (
        <div className="rounded-2xl bg-amber-950/50 border border-amber-500/40 p-4 text-xs text-amber-200 space-y-1">
          <div className="font-semibold text-sm text-amber-100">
            Action Required: Turn ON "Allow access to messages" in Instagram
          </div>
          <p>
            Instagram blocked your automated DM because external message tools are disabled on your Instagram account. On your phone open Instagram →{' '}
            <strong>Settings and activity → Messages and story replies → Message controls → Connected tools</strong> → turn ON{' '}
            <strong>Allow access to messages</strong>, then test with a new comment.
          </p>
        </div>
      )}
      {banner && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between ${
            banner.type === 'success'
              ? 'bg-emerald-950/50 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-950/50 border-rose-500/30 text-rose-300'
          }`}
        >
          <span>{banner.text}</span>
          <button
            onClick={() => setBanner(null)}
            className="ml-3 opacity-70 hover:opacity-100"
          >
            ✕
          </button>
        </div>
      )}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-sm text-zinc-400">
            Real-time overview of your Instagram automation.
          </p>
        </div>
        <Link
          to="/automations"
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-sm font-semibold text-white"
        >
          <Plus className="w-4 h-4" />
          New Automation Rule
        </Link>
      </div>

      {me.igAccounts.length === 0 && (
        <div className="rounded-2xl bg-gradient-to-br from-violet-950/60 to-zinc-900 border border-violet-500/30 p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold">Connect your Instagram Creator Account</h2>
            <p className="text-sm text-zinc-300 mt-1">
              One tap via official Instagram Login. No Facebook Page required.
            </p>
          </div>
          <a
            href={`${API_BASE}/api/ig/connect`}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white text-zinc-950 font-semibold text-sm hover:bg-zinc-200 shrink-0"
          >
            <Instagram className="w-4 h-4" />
            Connect Instagram
          </a>
        </div>
      )}

      {me.user.plan === 'free' && dmLimit !== null && (
        <div className="rounded-2xl bg-zinc-900/70 border border-zinc-800 p-5">
          <div className="flex items-center justify-between text-sm mb-2">
            <span className="font-medium text-zinc-200">
              Free Monthly DM Usage ({me.monthlyUsage.monthKey})
            </span>
            <span className="text-zinc-400">
              {me.monthlyUsage.dmsSent.toLocaleString()} / {dmLimit.toLocaleString()} DMs
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-zinc-800 overflow-hidden">
            <div
              className="h-full bg-violet-500 rounded-full transition-all"
              style={{ width: `${dmPct}%` }}
            />
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-zinc-400">
            <span>Includes 15 scheduled posts/mo ({me.monthlyUsage.postsScheduled}/15 used)</span>
            <Link to="/billing" className="text-violet-400 hover:underline font-medium">
              Unlock Unlimited + Follow-Gate (\$29) →
            </Link>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-zinc-900/60 border border-zinc-800 p-5">
          <div className="flex items-center justify-between text-zinc-400 text-xs mb-2">
            <span>DMs Sent (7d)</span>
            <Send className="w-4 h-4 text-violet-400" />
          </div>
          <div className="text-3xl font-bold">
            {(data?.totals.dmsSent ?? 0).toLocaleString()}
          </div>
        </div>

        <div className="rounded-2xl bg-zinc-900/60 border border-zinc-800 p-5">
          <div className="flex items-center justify-between text-zinc-400 text-xs mb-2">
            <span>Follow-Gate Conversions (7d)</span>
            <UserCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-3xl font-bold">
            {(data?.totals.followGatePassed ?? 0).toLocaleString()}
          </div>
        </div>

        <div className="rounded-2xl bg-zinc-900/60 border border-zinc-800 p-5">
          <div className="flex items-center justify-between text-zinc-400 text-xs mb-2">
            <span>Link-in-Bio Clicks (7d)</span>
            <MousePointerClick className="w-4 h-4 text-sky-400" />
          </div>
          <div className="text-3xl font-bold">
            {(data?.totals.linkClicks ?? 0).toLocaleString()}
          </div>
        </div>
      </div>

      <div className="rounded-2xl bg-zinc-900/60 border border-zinc-800 p-5">
        <h2 className="text-base font-semibold mb-4">Recent Automation Activity</h2>
        {!data?.recentLogs?.length ? (
          <p className="text-sm text-zinc-500">
            No automation events yet. Create a Comment-to-DM rule to start catching comments!
          </p>
        ) : (
          <div className="divide-y divide-zinc-800/80">
            {data.recentLogs.slice(0, 10).map((log) => (
              <div
                key={log.id}
                className="py-3 flex items-center justify-between gap-4 text-sm"
              >
                <div className="min-w-0">
                  <div className="font-medium truncate">
                    {log.commenterUsername ? `@${log.commenterUsername}` : 'Instagram User'}{' '}
                    <span className="text-zinc-500 font-normal">• {log.eventType}</span>
                  </div>
                  {log.triggerText && (
                    <div className="text-xs text-zinc-400 truncate">
                      “{log.triggerText}”
                    </div>
                  )}
                  {log.errorDetail && (
                    <div className="text-xs text-rose-300 mt-1">
                      {log.errorDetail}
                    </div>
                  )}
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-medium shrink-0 ${
                    log.status === 'sent'
                      ? 'bg-emerald-950 text-emerald-300 border border-emerald-500/30'
                      : log.status === 'waiting_follow'
                        ? 'bg-amber-950 text-amber-300 border border-amber-500/30'
                        : 'bg-rose-950 text-rose-300 border border-rose-500/30'
                  }`}
                >
                  {log.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
