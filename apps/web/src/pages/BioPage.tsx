import { useEffect, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ExternalLink, Plus, Trash2 } from 'lucide-react';
import { API_BASE, apiFetch, type AuthMeResponse } from '../lib/api';

interface BioResponse {
  page: {
    slug: string;
    displayName: string;
    bioText: string;
    totalViews: number;
    theme: {
      bgColor: string;
      cardColor: string;
      accentColor: string;
      textColor: string;
    };
  } | null;
  links: Array<{ id?: string; title: string; url: string; isActive: boolean }>;
}

export function BioPage({
  me,
  selectedAccountId,
}: {
  me: AuthMeResponse;
  selectedAccountId: string;
}) {
  const [slug, setSlug] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [bioText, setBioText] = useState('');
  const [links, setLinks] = useState<
    Array<{ title: string; url: string; isActive: boolean }>
  >([]);
  const [accentColor, setAccentColor] = useState('#7c3aed');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey: ['bio', selectedAccountId],
    queryFn: () =>
      apiFetch<BioResponse>(
        `/api/bio?igAccountId=${encodeURIComponent(selectedAccountId)}`,
      ),
    enabled: Boolean(selectedAccountId),
  });

  useEffect(() => {
    if (data?.page) {
      setSlug(data.page.slug);
      setDisplayName(data.page.displayName);
      setBioText(data.page.bioText);
      setAccentColor(data.page.theme.accentColor || '#7c3aed');
      setLinks(
        data.links.map((l) => ({
          title: l.title,
          url: l.url,
          isActive: l.isActive,
        })),
      );
    }
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/bio', {
        method: 'PUT',
        body: JSON.stringify({
          igAccountId: selectedAccountId,
          slug,
          displayName,
          bioText,
          theme: {
            bgColor: '#09090b',
            cardColor: '#18181b',
            accentColor,
            textColor: '#fafafa',
          },
          links,
        }),
      }),
    onSuccess: () => setSavedMsg('Link-in-Bio saved & live!'),
    onError: (err) =>
      setSavedMsg(err instanceof Error ? err.message : 'Save failed'),
  });

  if (!selectedAccountId) {
    return (
      <div className="rounded-2xl bg-zinc-900/60 border border-zinc-800 p-8 text-center text-sm text-zinc-400">
        Connect an Instagram account to edit your Link-in-Bio page.
      </div>
    );
  }

  const publicUrl = `${API_BASE}/u/${slug || 'creator'}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Link-in-Bio</h1>
          <p className="text-sm text-zinc-400">
            Edge-served creator page with real-time click analytics.
          </p>
        </div>
        {slug && (
          <a
            href={publicUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-violet-500 text-xs font-medium"
          >
            View Live Page
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>

      <div className="rounded-2xl bg-zinc-900/70 border border-zinc-800 p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-zinc-400 mb-1">
              Public Handle Slug
            </label>
            <input
              value={slug}
              onChange={(e) => setSlug(e.target.value.toLowerCase())}
              className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1">
              Display Name
            </label>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs text-zinc-400 mb-1">Short Bio</label>
          <input
            value={bioText}
            onChange={(e) => setBioText(e.target.value)}
            className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm"
          />
        </div>

        {me.limits.allowCustomBioTheme && (
          <div>
            <label className="block text-xs text-zinc-400 mb-1">
              Accent Color
            </label>
            <input
              type="color"
              value={accentColor}
              onChange={(e) => setAccentColor(e.target.value)}
              className="h-9 w-16 rounded-lg bg-zinc-950 border border-zinc-800 cursor-pointer"
            />
          </div>
        )}

        <div className="space-y-3 pt-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">Links</span>
            <button
              type="button"
              onClick={() =>
                setLinks([...links, { title: 'New Link', url: 'https://', isActive: true }])
              }
              className="inline-flex items-center gap-1 text-xs text-violet-400 hover:underline"
            >
              <Plus className="w-3.5 h-3.5" /> Add Link
            </button>
          </div>

          {links.map((link, idx) => (
            <div key={idx} className="flex flex-col sm:flex-row gap-2">
              <input
                placeholder="Button title"
                value={link.title}
                onChange={(e) => {
                  const next = [...links];
                  next[idx] = { ...link, title: e.target.value };
                  setLinks(next);
                }}
                className="sm:w-1/3 rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm"
              />
              <input
                placeholder="https://..."
                value={link.url}
                onChange={(e) => {
                  const next = [...links];
                  next[idx] = { ...link, url: e.target.value };
                  setLinks(next);
                }}
                className="flex-1 rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm"
              />
              <button
                type="button"
                onClick={() => setLinks(links.filter((_, i) => i !== idx))}
                className="p-2 text-zinc-500 hover:text-rose-400"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        {savedMsg && (
          <div className="text-xs text-emerald-300 bg-emerald-950/40 border border-emerald-500/30 rounded-xl p-3">
            {savedMsg}
          </div>
        )}

        <button
          onClick={() => saveMutation.mutate()}
          disabled={saveMutation.isPending}
          className="px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-sm font-semibold text-white"
        >
          {saveMutation.isPending ? 'Saving...' : 'Save Link-in-Bio'}
        </button>
      </div>
    </div>
  );
}
