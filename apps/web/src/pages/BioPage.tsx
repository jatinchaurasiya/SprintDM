import { Fragment, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, Link2, Plus, Trash2 } from 'lucide-react';
import { Card } from '@astryxdesign/core/Card';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { Button } from '@astryxdesign/core/Button';
import { IconButton } from '@astryxdesign/core/IconButton';
import { TextInput } from '@astryxdesign/core/TextInput';
import { Switch } from '@astryxdesign/core/Switch';
import { Banner } from '@astryxdesign/core/Banner';
import { Divider } from '@astryxdesign/core/Divider';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Skeleton } from '@astryxdesign/core/Skeleton';
import { Field } from '@astryxdesign/core/Field';
import { Selector } from '@astryxdesign/core/Selector';
import { Grid, GridSpan } from '@astryxdesign/core/Grid';
import { VStack } from '@astryxdesign/core/VStack';
import { HStack } from '@astryxdesign/core/HStack';
import { useAnnounce } from '@astryxdesign/core/hooks';
import { API_BASE, apiFetch, type AuthMeResponse } from '../lib/api';
import { QueryError } from '../components/QueryError';
import {
  BIO_THEME_PRESETS,
  BIO_THEME_PRESET_IDS,
  type BioThemePresetId,
} from '@sprintdm/shared';

interface BioResponse {
  page: {
    slug: string;
    displayName: string;
    bioText: string;
    totalViews: number;
    theme: {
      preset?: BioThemePresetId;
      bgColor: string;
      cardColor: string;
      accentColor: string;
      textColor: string;
    };
  } | null;
  links: Array<{ id?: string; title: string; url: string; isActive: boolean }>;
}

const PREVIEW_FONT_STACKS = {
  sans: 'system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif',
  serif: 'Georgia,"Times New Roman",Times,serif',
  mono: 'ui-monospace,"SF Mono",Monaco,Consolas,"Liberation Mono",monospace',
} as const;

export function BioPage({
  me,
  selectedAccountId,
}: {
  me: AuthMeResponse;
  selectedAccountId: string;
}) {
  const qc = useQueryClient();
  const announce = useAnnounce();
  const [slug, setSlug] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [bioText, setBioText] = useState('');
  const [links, setLinks] = useState<
    Array<{ id?: string; title: string; url: string; isActive: boolean }>
  >([]);
  const [presetId, setPresetId] = useState<BioThemePresetId>('ink');
  const [accentColor, setAccentColor] = useState<string>(
    BIO_THEME_PRESETS.ink.accentColor,
  );
  const preset = BIO_THEME_PRESETS[presetId];
  const [copied, setCopied] = useState(false);
  const [savedBanner, setSavedBanner] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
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
      const loadedPreset: BioThemePresetId =
        data.page.theme.preset &&
        data.page.theme.preset in BIO_THEME_PRESETS
          ? data.page.theme.preset
          : 'ink';
      setPresetId(loadedPreset);
      setAccentColor(
        data.page.theme.accentColor ||
          BIO_THEME_PRESETS[loadedPreset].accentColor,
      );
      setLinks(
        data.links.map((l) => ({
          id: l.id,
          title: l.title,
          url: l.url,
          isActive: l.isActive,
        })),
      );
    } else if (data) {
      // Account without a page yet: never carry the previous account's form.
      setSlug('');
      setDisplayName('');
      setBioText('');
      setPresetId('ink');
      setAccentColor(BIO_THEME_PRESETS.ink.accentColor);
      setLinks([]);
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
            preset: presetId,
            bgColor: preset.bgColor,
            cardColor: preset.cardColor,
            accentColor: me.limits.allowCustomBioTheme
              ? accentColor
              : preset.accentColor,
            textColor: preset.textColor,
          },
          links: links.map((l) => ({
            ...(l.id ? { id: l.id } : {}),
            title: l.title,
            url: l.url,
            isActive: l.isActive,
          })),
        }),
      }),
    onSuccess: () => {
      setSavedBanner({ kind: 'success', text: 'Link-in-Bio changes saved.' });
      announce('Link-in-Bio changes saved.');
      void qc.invalidateQueries({ queryKey: ['bio', selectedAccountId] });
    },
    onError: (err) =>
      setSavedBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Save failed',
      }),
  });

  if (!selectedAccountId) {
    return (
      <Card padding={8}>
        <EmptyState
          title="No Instagram account selected"
          description="Connect an Instagram Creator or Business account to edit your Link-in-Bio page."
        />
      </Card>
    );
  }

  const activeAccount = me.igAccounts.find((a) => a.id === selectedAccountId);
  const publicUrl = `${API_BASE}/u/${slug || 'creator'}`;
  const previewName =
    displayName || (activeAccount ? `@${activeAccount.username}` : 'Creator Name');
  const activeLinks = links.filter((l) => l.isActive);
  const resolvedTheme = {
    bg: preset.bgColor,
    card: preset.cardColor,
    accent: me.limits.allowCustomBioTheme
      ? accentColor
      : preset.accentColor,
    text: preset.textColor,
  };
  const previewButtonText =
    presetId === 'mono' ? resolvedTheme.bg : resolvedTheme.text;
  const previewHeadingFont = PREVIEW_FONT_STACKS[preset.headingFont];
  const previewInitials = previewName
    .replace('@', '')
    .slice(0, 2)
    .toUpperCase();

  function handleSave() {
    if (!/^[a-z0-9._]{2,40}$/.test(slug)) {
      setSavedBanner({
        kind: 'error',
        text: 'Slug can contain only lowercase letters, numbers, dots and underscores (2-40 characters).',
      });
      return;
    }
    if (!displayName.trim()) {
      setSavedBanner({ kind: 'error', text: 'Display name is required.' });
      return;
    }
    for (const link of links) {
      let valid = false;
      try {
        const parsed = new URL(link.url);
        valid = parsed.protocol === 'https:' || parsed.protocol === 'http:';
      } catch {
        valid = false;
      }
      if (!valid) {
        setSavedBanner({
          kind: 'error',
          text: 'Every link needs a valid URL starting with https://.',
        });
        return;
      }
    }
    saveMutation.mutate();
  }

  async function copyPublicLink() {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      announce('Public Link-in-Bio URL copied to clipboard.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <VStack gap={6}>
      <HStack justify="between" align="center" wrap="wrap" gap={4}>
        <VStack gap={1}>
          <Heading level={1}>Link-in-Bio</Heading>
          <Text type="supporting" color="secondary">
            Your public page at /u/{slug || 'your-handle'}
          </Text>
        </VStack>
        {slug && (
          <HStack gap={2}>
            <Button
              variant="secondary"
              size="md"
              icon={<Link2 size={14} strokeWidth={1.5} />}
              label={copied ? 'Link copied' : 'Copy link'}
              onClick={() => void copyPublicLink()}
            />
            <Button
              variant="secondary"
              size="md"
              endContent={<ExternalLink size={14} strokeWidth={1.5} />}
              label="View live page"
              href={publicUrl}
              target="_blank"
              rel="noreferrer"
            />
          </HStack>
        )}
      </HStack>

      {isLoading ? (
        <Skeleton height={360} />
      ) : isError ? (
        <QueryError
          title="Unable to load Link-in-Bio settings"
          onRetry={() => void refetch()}
        />
      ) : (
        <Grid columns={{ minWidth: 300, max: 3 }} gap={6}>
          <GridSpan columns={2}>
            <Card padding={6}>
              <VStack gap={5}>
                <Grid columns={{ minWidth: 200, max: 2 }} gap={4}>
                  <TextInput
                    label="Public handle slug"
                    description={slug ? `Public URL: /u/${slug}` : 'Letters, numbers, dots and underscores (2-40)'}
                    value={slug}
                    onChange={(val) =>
                      setSlug(
                        val
                          .toLowerCase()
                          .replace(/[^a-z0-9._]/g, '')
                          .slice(0, 40),
                      )
                    }
                    width="100%"
                  />
                  <TextInput
                    label="Display name"
                    value={displayName}
                    onChange={(val) => setDisplayName(val.slice(0, 60))}
                    width="100%"
                  />
                </Grid>

                <TextInput
                  label="Short bio"
                  description={`${bioText.length} / 240 characters`}
                  value={bioText}
                  onChange={(val) => setBioText(val.slice(0, 240))}
                  width="100%"
                />

                <VStack gap={3}>
                  <Selector
                    label="Page theme"
                    description={
                      me.limits.allowCustomBioTheme
                        ? 'Starting point only — the accent colour stays yours to tune'
                        : 'Applies to your live page'
                    }
                    value={presetId}
                    onChange={(val) => {
                      if (val) {
                        const next = val as BioThemePresetId;
                        setPresetId(next);
                        setAccentColor(BIO_THEME_PRESETS[next].accentColor);
                      }
                    }}
                    options={BIO_THEME_PRESET_IDS.map((id) => ({
                      value: id,
                      label: BIO_THEME_PRESETS[id].label,
                      description: BIO_THEME_PRESETS[id].description,
                    }))}
                    width="100%"
                  />

                  {me.limits.allowCustomBioTheme && (
                    <Field
                      label="Accent color"
                      description={`Used for the avatar ring and link hovers. Current: ${accentColor}`}
                      inputID="bio-accent-color"
                      width="100%"
                    >
                      <input
                        id="bio-accent-color"
                        aria-label="Accent color"
                        type="color"
                        value={accentColor}
                        onChange={(e) => setAccentColor(e.target.value)}
                        className="h-9 w-16 rounded-lg border border-border bg-surface cursor-pointer"
                      />
                    </Field>
                  )}
                </VStack>

                <Divider />

                <VStack gap={3}>
                  <HStack justify="between" align="center">
                    <Heading level={2}>Links</Heading>
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={<Plus size={14} strokeWidth={1.5} />}
                      label={links.length >= 20 ? 'Max 20 links' : 'Add link'}
                      isDisabled={links.length >= 20}
                      onClick={() =>
                        setLinks([
                          ...links,
                          { title: 'New link', url: '', isActive: true },
                        ])
                      }
                    />
                  </HStack>

                  {links.length === 0 ? (
                    <EmptyState
                      isCompact
                      title="No links added"
                      description="Add a button link to appear on your public page."
                    />
                  ) : (
                    <VStack gap={3}>
                      {links.map((link, idx) => (
                        <Fragment key={idx}>
                          <Grid columns={{ minWidth: 160, max: 3 }} gap={3}>
                            <TextInput
                              label="Label"
                              size="sm"
                              placeholder="Button title"
                              value={link.title}
                              onChange={(val) => {
                                const next = [...links];
                                next[idx] = { ...link, title: val.slice(0, 80) };
                                setLinks(next);
                              }}
                              width="100%"
                            />
                            <GridSpan columns={2}>
                              <TextInput
                                label="URL"
                                type="url"
                                size="sm"
                                placeholder="https://"
                                value={link.url}
                                onChange={(val) => {
                                  const next = [...links];
                                  next[idx] = { ...link, url: val.slice(0, 500) };
                                  setLinks(next);
                                }}
                                width="100%"
                              />
                            </GridSpan>
                          </Grid>
                          <HStack gap={2} align="center">
                            <Switch
                              label={`Show ${link.title || 'link'} on public page`}
                              isLabelHidden
                              value={link.isActive}
                              onChange={(checked) => {
                                const next = [...links];
                                next[idx] = { ...link, isActive: checked };
                                setLinks(next);
                              }}
                            />
                            <VStack gap={0.5}>
                              <Text type="label" weight="medium">
                                {link.title || 'Untitled link'}
                              </Text>
                              <Text type="supporting" color="secondary">
                                {link.isActive
                                  ? 'Visible on public page'
                                  : 'Hidden from public page'}
                              </Text>
                            </VStack>
                            <IconButton
                              variant="ghost"
                              size="sm"
                              label={`Remove ${link.title.trim() || `link ${idx + 1}`}`}
                              icon={<Trash2 size={15} strokeWidth={1.5} />}
                              onClick={() =>
                                setLinks(links.filter((_, i) => i !== idx))
                              }
                            />
                          </HStack>
                          {idx < links.length - 1 && <Divider />}
                        </Fragment>
                      ))}
                    </VStack>
                  )}
                </VStack>

                {savedBanner && (
                  <Banner
                    status={savedBanner.kind}
                    role={savedBanner.kind === 'error' ? 'alert' : undefined}
                    title={
                      savedBanner.kind === 'success'
                        ? 'Changes saved'
                        : 'Save failed'
                    }
                    description={savedBanner.text}
                    isDismissable
                    onDismiss={() => setSavedBanner(null)}
                  />
                )}

                <HStack justify="between" align="center" wrap="wrap" gap={3}>
                  <Button
                    variant="primary"
                    size="md"
                    isLoading={saveMutation.isPending}
                    label="Save Link-in-Bio"
                    onClick={handleSave}
                  />
                  {data?.page && (
                    <Text type="supporting" color="secondary" hasTabularNumbers>
                      Total views: {data.page.totalViews.toLocaleString()}
                    </Text>
                  )}
                </HStack>
              </VStack>
            </Card>
          </GridSpan>

          <Card variant="muted" padding={5}>
            <VStack gap={4} height="100%" justify="between">
              <HStack justify="between" align="center">
                <Text type="label" weight="medium">
                  Public page preview
                </Text>
                <Text type="supporting" color="secondary">
                  {preset.label}
                </Text>
              </HStack>

              {/* WYSIWYG mock of the live page: colours, radius and heading
                  face come from the selected preset (data-driven styles),
                  so what is previewed is what publishes. */}
              <div
                style={{
                  backgroundColor: resolvedTheme.bg,
                  borderRadius: 16,
                  padding: '28px 20px 20px',
                  width: '100%',
                  textAlign: 'center',
                  fontFamily:
                    preset.headingFont === 'mono'
                      ? PREVIEW_FONT_STACKS.mono
                      : PREVIEW_FONT_STACKS.sans,
                }}
              >
                {activeAccount?.profilePicUrl ? (
                  <img
                    src={activeAccount.profilePicUrl}
                    alt=""
                    style={{
                      width: 80,
                      height: 80,
                      borderRadius: preset.radius <= 4 ? 10 : 9999,
                      objectFit: 'cover',
                      border: `3px solid ${resolvedTheme.accent}`,
                      outline: `1px solid ${resolvedTheme.accent}66`,
                      outlineOffset: 4,
                      display: 'block',
                      margin: '0 auto 14px',
                      backgroundColor: resolvedTheme.card,
                    }}
                  />
                ) : (
                  <span
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: 80,
                      height: 80,
                      borderRadius: preset.radius <= 4 ? 10 : 9999,
                      border: `3px solid ${resolvedTheme.accent}`,
                      outline: `1px solid ${resolvedTheme.accent}66`,
                      outlineOffset: 4,
                      margin: '0 auto 14px',
                      backgroundColor: resolvedTheme.card,
                      color: previewButtonText,
                      fontSize: 24,
                      fontWeight: 600,
                    }}
                  >
                    {previewInitials}
                  </span>
                )}

                <div
                  style={{
                    fontFamily: previewHeadingFont,
                    color: resolvedTheme.text,
                    fontSize: 22,
                    fontWeight: 600,
                    letterSpacing: '-0.01em',
                    overflowWrap: 'break-word',
                  }}
                >
                  {previewName}
                </div>

                {bioText && (
                  <div
                    style={{
                      color: resolvedTheme.text,
                      opacity: 0.78,
                      fontSize: 15,
                      lineHeight: 1.55,
                      marginTop: 6,
                      overflowWrap: 'break-word',
                    }}
                  >
                    {bioText}
                  </div>
                )}

                <div
                  style={{
                    marginTop: 22,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 12,
                  }}
                >
                  {activeLinks.length ? (
                    activeLinks.map((link, idx) => (
                      <div
                        key={idx}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 12,
                          minHeight: 56,
                          padding: '16px 20px',
                          borderRadius: preset.radius,
                          backgroundColor: resolvedTheme.card,
                          color: previewButtonText,
                          fontWeight: 600,
                          fontSize: 16,
                          textAlign: 'left',
                          border: `1px solid ${resolvedTheme.text}1F`,
                        }}
                      >
                        <span>{link.title || 'Untitled link'}</span>
                        <svg
                          width="18"
                          height="18"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                          style={{ flex: '0 0 auto', opacity: 0.5 }}
                        >
                          <path d="M7 17L17 7M9 7h8v8" />
                        </svg>
                      </div>
                    ))
                  ) : (
                    <div
                      style={{
                        color: resolvedTheme.text,
                        opacity: 0.75,
                        fontSize: 15,
                        border: `1px dashed ${resolvedTheme.text}47`,
                        borderRadius: preset.radius,
                        padding: 20,
                      }}
                    >
                      No links are showing yet.
                    </div>
                  )}
                </div>

                {me.user.plan === 'free' && (
                  <div
                    style={{
                      marginTop: 24,
                      color: resolvedTheme.text,
                      opacity: 0.75,
                      fontSize: 13,
                    }}
                  >
                    Powered by SprintDM
                  </div>
                )}
              </div>

              <Text type="supporting" color="secondary" justify="center">
                {slug ? `/u/${slug}` : 'Set a handle slug to publish'}
              </Text>
            </VStack>
          </Card>
        </Grid>
      )}
    </VStack>
  );
}
