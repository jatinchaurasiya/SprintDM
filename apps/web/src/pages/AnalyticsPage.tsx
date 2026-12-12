import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch, type AuthMeResponse } from '../lib/api';

interface AnalyticsPayload {
  days: number;
  maxDays: number;
  totals: {
    commentsMatched: number;
    dmsSent: number;
    followGatePrompts: number;
    followGatePassed: number;
    linkClicks: number;
  };
  daily: Array<{
    date: string;
    ruleId: string;
    commentsMatched: number;
    dmsSent: number;
    followGatePassed: number;
    linkClicks: number;
  }>;
}

export function AnalyticsPage({
  me,
  selectedAccountId,
}: {
  me: AuthMeResponse;
  selectedAccountId: string;
}) {
  const [days, setDays] = useState(7);

  const { data } = useQuery({
    queryKey: ['analytics-full', selectedAccountId, days],
    queryFn: () =>
      apiFetch<AnalyticsPayload>(
        `/api/analytics?igAccountId=${encodeURIComponent(selectedAccountId)}&days=${days}`,
      ),
    enabled: Boolean(selectedAccountId),
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Analytics</h1>
          <p className="text-sm text-zinc-400">
            Performance rollups across comments, Follow-Gate, and Link-in-Bio.
          </p>
        </div>
        <select
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
          className="rounded-xl bg-zinc-900 border border-zinc-800 px-3 py-2 text-sm"
        >
          <option value={7}>Last 7 Days</option>
          {me.limits.analyticsMaxDays >= 30 && (
            <option value={30}>Last 30 Days</option>
          )}
          {me.limits.analyticsMaxDays >= 90 && (
            <option value={90}>Last 90 Days</option>
          )}
        </select>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-zinc-900/60 border border-zinc-800 p-4">
          <div className="text-xs text-zinc-400">Matched Triggers</div>
          <div className="text-2xl font-bold mt-1">
            {data?.totals.commentsMatched ?? 0}
          </div>
        </div>
        <div className="rounded-2xl bg-zinc-900/60 border border-zinc-800 p-4">
          <div className="text-xs text-zinc-400">DMs Delivered</div>
          <div className="text-2xl font-bold mt-1">
            {data?.totals.dmsSent ?? 0}
          </div>
        </div>
        <div className="rounded-2xl bg-zinc-900/60 border border-zinc-800 p-4">
          <div className="text-xs text-zinc-400">Follow-Gate Unlocked</div>
          <div className="text-2xl font-bold mt-1">
            {data?.totals.followGatePassed ?? 0}
          </div>
        </div>
        <div className="rounded-2xl bg-zinc-900/60 border border-zinc-800 p-4">
          <div className="text-xs text-zinc-400">Bio Link Clicks</div>
          <div className="text-2xl font-bold mt-1">
            {data?.totals.linkClicks ?? 0}
          </div>
        </div>
      </div>

      <div className="rounded-2xl bg-zinc-900/60 border border-zinc-800 overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-zinc-900 text-xs text-zinc-400">
            <tr>
              <th className="p-3">Date</th>
              <th className="p-3">Rule / Source</th>
              <th className="p-3">DMs Sent</th>
              <th className="p-3">Follow Passes</th>
              <th className="p-3">Bio Clicks</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-800/80">
            {(data?.daily ?? []).map((row, i) => (
              <tr key={i}>
                <td className="p-3">{row.date}</td>
                <td className="p-3 text-zinc-400">
                  {row.ruleId === '__bio__' ? 'Link-in-Bio' : row.ruleId.slice(0, 8)}
                </td>
                <td className="p-3">{row.dmsSent}</td>
                <td className="p-3">{row.followGatePassed}</td>
                <td className="p-3">{row.linkClicks}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
