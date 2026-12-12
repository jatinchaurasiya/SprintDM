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
import { Avatar } from '@astryxdesign/core/Avatar';
import { Field } from '@astryxdesign/core/Field';
import { Grid, GridSpan } from '@astryxdesign/core/Grid';
import { VStack } from '@astryxdesign/core/VStack';
import { HStack } from '@astryxdesign/core/HStack';
import { API_BASE, apiFetch, type AuthMeResponse } from '../lib/api';
import { BrandLogo } from '../components/BrandLogo';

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

const DEFAULT_ACCENT = '#612DF5';
const PUBLIC_THEME = {
  bgColor: '#0B0C14',
  cardColor: '#171824',
  textColor: '#F5F5F7',
} as const;

export function BioPage({
  me,
  selectedAccountId,
}: {
  me: AuthMeResponse;
  selectedAccountId: string;
}) {
  const qc = useQueryClient();
  const [slug, setSlug] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [bioText, setBioText] = useState('');
  const [links, setLinks] = useState<
    Array<{ title: string; url: string; isActive: boolean }>
  >([]);
  const [accentColor, setAccentColor] = useState(DEFAULT_ACCENT);
  const [copied, setCopied] = useState(false);
  const [savedBanner, setSavedBanner] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

  const { data, isLoading } = useQuery({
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
      setAccentColor(data.page.theme.accentColor || DEFAULT_ACCENT);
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
            ...PUBLIC_THEME,
            accentColor,
          },
          links,
        }),
      }),
    onSuccess: () => {
      setSavedBanner({ kind: 'success', text: 'Link-in-Bio changes saved.' });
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

  async function copyPublicLink() {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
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
      ) : (
        <Grid columns={{ minWidth: 300, max: 3 }} gap={6}>
          <GridSpan columns={2}>
            <Card padding={6}>
              <VStack gap={5}>
                <Grid columns={{ minWidth: 200, max: 2 }} gap={4}>
                  <TextInput
                    label="Public handle slug"
                    description={slug ? `Public URL: /u/${slug}` : 'Letters, numbers, and dashes'}
                    value={slug}
                    onChange={(val) => setSlug(val.toLowerCase())}
                    width="100%"
                  />
                  <TextInput
                    label="Display name"
                    value={displayName}
                    onChange={(val) => setDisplayName(val)}
                    width="100%"
                  />
                </Grid>

                <TextInput
                  label="Short bio"
                  value={bioText}
                  onChange={(val) => setBioText(val)}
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

                <Divider />

                <VStack gap={3}>
                  <HStack justify="between" align="center">
                    <Heading level={2}>Links</Heading>
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={<Plus size={14} strokeWidth={1.5} />}
                      label="Add link"
                      onClick={() =>
                        setLinks([
                          ...links,
                          { title: 'New link', url: 'https://', isActive: true },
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
                                next[idx] = { ...link, title: val };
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
                                  next[idx] = { ...link, url: val };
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
                              label="Remove link"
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
                    onClick={() => saveMutation.mutate()}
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
                {me.limits.allowCustomBioTheme && (
                  <Text type="code" color="secondary">
                    {accentColor}
                  </Text>
                )}
              </HStack>

              <VStack gap={4} align="center">
                <Avatar
                  name={previewName}
                  src={activeAccount?.profilePicUrl ?? undefined}
                  size="xl"
                />
                <VStack gap={1} align="center">
                  <Heading level={3}>{previewName}</Heading>
                  {bioText && (
                    <Text type="supporting" color="secondary" justify="center">
                      {bioText}
                    </Text>
                  )}
                </VStack>

                <VStack gap={2} width="100%">
                  {activeLinks.length ? (
                    activeLinks.map((link, idx) => (
                      <Button
                        key={idx}
                        variant="secondary"
                        size="md"
                        width="100%"
                        isDisabled
                        label={link.title || 'Untitled link'}
                      />
                    ))
                  ) : (
                    <Text type="supporting" color="secondary" justify="center">
                      No links are showing yet.
                    </Text>
                  )}
                </VStack>
              </VStack>

              <VStack gap={2} align="center">
                <Text type="supporting" color="secondary" justify="center">
                  {slug ? `/u/${slug}` : 'Set a handle slug to publish'}
                </Text>
                {me.user.plan === 'free' && (
                  <BrandLogo variant="speed" size={16} />
                )}
              </VStack>
            </VStack>
          </Card>
        </Grid>
      )}
    </VStack>
  );
}
