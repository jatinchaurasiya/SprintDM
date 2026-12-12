import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, Upload, Trash2 } from 'lucide-react';
import { apiFetch, type AuthMeResponse } from '../lib/api';

interface ScheduledPost {
  id: string;
  mediaType: 'IMAGE' | 'REELS' | 'CAROUSEL';
  caption: string;
  scheduledAt: number;
  status: string;
  errorMessage: string | null;
}

export function SchedulerPage({
  me,
  selectedAccountId,
}: {
  me: AuthMeResponse;
  selectedAccountId: string;
}) {
  const qc = useQueryClient();
  const [mediaType, setMediaType] = useState<'REELS' | 'IMAGE'>('REELS');
  const [caption, setCaption] = useState('');
  const [dateTime, setDateTime] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey: ['scheduler', selectedAccountId],
    queryFn: () =>
      apiFetch<{ posts: ScheduledPost[] }>(
        `/api/scheduler?igAccountId=${encodeURIComponent(selectedAccountId)}`,
      ),
    enabled: Boolean(selectedAccountId),
    refetchInterval: (query) => {
      const posts = query.state.data?.posts ?? [];
      return posts.some((p) => p.status === 'scheduled' || p.status === 'publishing')
        ? 10_000
        : false;
    },
  });

  const scheduleMutation = useMutation({
    mutationFn: async () => {
      if (!file) throw new Error('Select an image or MP4 Reel file first');
      if (!dateTime) throw new Error('Pick a date & time');

      setStatusMsg('Requesting secure upload URL...');
      const { uploadUrl, r2Key } = await apiFetch<{
        uploadUrl: string;
        r2Key: string;
      }>('/api/scheduler/upload-url', {
        method: 'POST',
        body: JSON.stringify({
          igAccountId: selectedAccountId,
          mediaType,
          contentType: file.type,
          fileSizeBytes: file.size,
        }),
      });

      setStatusMsg('Uploading media to Cloudflare R2...');
      const putRes = await fetch(uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type },
        body: file,
      });
      if (!putRes.ok) throw new Error('Media upload failed');

      setStatusMsg('Scheduling post...');
      await apiFetch('/api/scheduler', {
        method: 'POST',
        body: JSON.stringify({
          igAccountId: selectedAccountId,
          mediaType,
          r2Keys: [r2Key],
          caption,
          scheduledAt: new Date(dateTime).getTime(),
        }),
      });
    },
    onSuccess: () => {
      setStatusMsg('Post scheduled! Media will auto-delete after publishing.');
      setFile(null);
      setCaption('');
      void qc.invalidateQueries({ queryKey: ['scheduler', selectedAccountId] });
    },
    onError: (err) => {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to schedule');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/scheduler/${id}`, { method: 'DELETE' }),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ['scheduler', selectedAccountId] }),
  });

  if (!selectedAccountId) {
    return (
      <div className="rounded-2xl bg-zinc-900/60 border border-zinc-800 p-8 text-center text-sm text-zinc-400">
        Connect an Instagram account first to schedule Posts & Reels.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Content Scheduler</h1>
        <p className="text-sm text-zinc-400">
          Schedule Reels & Posts in advance ({me.user.plan === 'free' ? `${me.monthlyUsage.postsScheduled}/15 Free used this month` : 'Unlimited'}).
        </p>
      </div>

      <div className="rounded-2xl bg-zinc-900/70 border border-zinc-800 p-6 space-y-4">
        <h2 className="font-semibold flex items-center gap-2">
          <Calendar className="w-4 h-4 text-violet-400" />
          Schedule New Post / Reel
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">Format</label>
            <select
              value={mediaType}
              onChange={(e) => setMediaType(e.target.value as 'REELS' | 'IMAGE')}
              className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm"
            >
              <option value="REELS">Instagram Reel (MP4)</option>
              <option value="IMAGE">Feed Image (JPG/PNG)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">
              Publish Date & Time
            </label>
            <input
              type="datetime-local"
              value={dateTime}
              onChange={(e) => setDateTime(e.target.value)}
              className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">
              Media File
            </label>
            <label className="flex items-center justify-center gap-2 w-full rounded-xl bg-zinc-950 border border-dashed border-zinc-700 px-3 py-2 text-xs cursor-pointer hover:border-violet-500">
              <Upload className="w-3.5 h-3.5" />
              {file ? file.name.slice(0, 22) : 'Choose video or image'}
              <input
                type="file"
                accept={mediaType === 'REELS' ? 'video/mp4,video/quicktime' : 'image/jpeg,image/png,image/webp'}
                className="hidden"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>
        </div>

        <textarea
          rows={3}
          placeholder="Write your caption & hashtags... (e.g. Comment GUIDE below 👇)"
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm"
        />

        {statusMsg && (
          <div className="text-xs text-violet-300 bg-violet-950/40 border border-violet-500/30 rounded-xl p-3">
            {statusMsg}
          </div>
        )}

        <button
          onClick={() => scheduleMutation.mutate()}
          disabled={scheduleMutation.isPending}
          className="px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-sm font-semibold text-white"
        >
          {scheduleMutation.isPending ? 'Uploading...' : 'Schedule Now'}
        </button>
      </div>

      <div className="space-y-3">
        {(data?.posts ?? []).map((p) => (
          <div
            key={p.id}
            className="rounded-2xl bg-zinc-900/60 border border-zinc-800 p-4 flex items-center justify-between gap-4"
          >
            <div className="min-w-0">
              <div className="text-sm font-semibold flex items-center gap-2">
                <span>{p.mediaType}</span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-300">
                  {p.status}
                </span>
              </div>
              <div className="text-xs text-zinc-400 mt-0.5">
                {new Date(p.scheduledAt).toLocaleString()}
              </div>
              {p.caption && (
                <div className="text-xs text-zinc-300 truncate mt-1">
                  {p.caption}
                </div>
              )}
              {p.errorMessage && (
                <div className="text-xs text-rose-400 mt-1">{p.errorMessage}</div>
              )}
            </div>
            {p.status === 'scheduled' && (
              <button
                onClick={() => deleteMutation.mutate(p.id)}
                className="text-zinc-500 hover:text-rose-400 p-2"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
