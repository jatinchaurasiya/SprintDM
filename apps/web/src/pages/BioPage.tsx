import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  Copy,
  ExternalLink,
  Link2,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { Button } from '@astryxdesign/core/Button';
import { IconButton } from '@astryxdesign/core/IconButton';
import { Card } from '@astryxdesign/core/Card';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { TextArea } from '@astryxdesign/core/TextArea';
import { InputGroup, InputGroupText } from '@astryxdesign/core/InputGroup';
import { Selector } from '@astryxdesign/core/Selector';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@astryxdesign/core/SegmentedControl';
import { SelectableCardGroup } from '@astryxdesign/core/SelectableCardGroup';
import { SelectableCard } from '@astryxdesign/core/SelectableCard';
import { Switch } from '@astryxdesign/core/Switch';
import { Banner } from '@astryxdesign/core/Banner';
import { Divider } from '@astryxdesign/core/Divider';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Skeleton } from '@astryxdesign/core/Skeleton';
import { Field } from '@astryxdesign/core/Field';
import { Stepper, Step } from '@astryxdesign/core/Stepper';
import { Grid, GridSpan } from '@astryxdesign/core/Grid';
import { VStack } from '@astryxdesign/core/VStack';
import { HStack } from '@astryxdesign/core/HStack';
import { StackItem } from '@astryxdesign/core/Stack';
import { useAnnounce } from '@astryxdesign/core/hooks';
import {
  BIO_RESERVED_SLUGS,
  BIO_SLUG_REGEX,
  BIO_SOCIAL_PLATFORM_IDS,
  BIO_SOCIAL_PLATFORMS,
  BIO_MINIMAL_PRESET_IDS,
  BIO_TEMPLATE_PRESET_IDS,
  BIO_THEME_PRESETS,
  BIO_THEME_PRESET_IDS,
  buildPublicBioUrl,
  normalizeBioSlug,
  normalizeBioSocialUrl,
  type BioSocialItem,
  type BioSocialPlatform,
  type BioThemePresetId,
} from '@sprintdm/shared';
import { API_BASE, SITE_BASE, SITE_HOST, apiFetch, type AuthMeResponse } from '../lib/api';
import { QueryError } from '../components/QueryError';
import { BioIphonePreview, BioSocialIcon } from '../components/BioIphonePreview';
import { BioThemeSwatch } from '../components/BioThemeSwatch';

interface BioResponse {
  page: {
    slug: string;
    displayName: string;
    bioText: string;
    totalViews: number;
    avatarUrl?: string | null;
    theme: {
      preset?: BioThemePresetId;
      bgColor: string;
      cardColor: string;
      accentColor: string;
      textColor: string;
    };
    socials?: BioSocialItem[];
  } | null;
  links: Array<{
    id?: string;
    title: string;
    url: string;
    isActive: boolean;
    clicks?: number;
  }>;
}

interface SlugCheckResponse {
  available: boolean;
  normalizedSlug: string;
  reason: 'invalid' | 'reserved' | 'taken' | 'owned' | 'available';
  suggestions: string[];
}

interface EditableBioLink {
  id?: string;
  title: string;
  url: string;
  isActive: boolean;
  clicks?: number;
}

function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function BioPage({
  me,
  selectedAccountId,
}: {
  me: AuthMeResponse;
  selectedAccountId: string;
}) {
  const qc = useQueryClient();
  const announce = useAnnounce();

  const [activeStep, setActiveStep] = useState<0 | 1 | 2>(0);
  const [attemptedSteps, setAttemptedSteps] = useState<number[]>([]);
  const hydratedAccountRef = useRef<string | null>(null);

  const [slug, setSlug] = useState('');
  const [debouncedSlug, setDebouncedSlug] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [bioText, setBioText] = useState('');
  const [presetId, setPresetId] = useState<BioThemePresetId>('ink');
  const [themeFilter, setThemeFilter] = useState<'all' | 'template' | 'minimal'>('all');
  const [accentColor, setAccentColor] = useState<string>(
    BIO_THEME_PRESETS.ink.accentColor,
  );
  const [links, setLinks] = useState<EditableBioLink[]>([]);
  const [socials, setSocials] = useState<BioSocialItem[]>([]);

  const [newSocialPlatform, setNewSocialPlatform] =
    useState<BioSocialPlatform>('instagram');
  const [newSocialValue, setNewSocialValue] = useState('');
  const [newSocialError, setNewSocialError] = useState<string | null>(null);

  const [copied, setCopied] = useState(false);
  const [savedBanner, setSavedBanner] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

  const activeAccount = me.igAccounts.find((a) => a.id === selectedAccountId);
  const preset = BIO_THEME_PRESETS[presetId];
  const isLocalDev = SITE_HOST.startsWith('localhost');
  const displayHost = isLocalDev
    ? API_BASE.replace(/^https?:\/\//, '').replace(/\/$/, '')
    : SITE_HOST;

  useEffect(() => {
    hydratedAccountRef.current = null;
    setActiveStep(0);
    setAttemptedSteps([]);
    setSavedBanner(null);
    setNewSocialValue('');
    setNewSocialError(null);
  }, [selectedAccountId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSlug(slug);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [slug]);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['bio', selectedAccountId],
    queryFn: () =>
      apiFetch<BioResponse>(
        `/api/bio?igAccountId=${encodeURIComponent(selectedAccountId)}`,
      ),
    enabled: Boolean(selectedAccountId),
  });

  useEffect(() => {
    if (!data || !selectedAccountId) return;
    if (hydratedAccountRef.current === selectedAccountId) return;
    hydratedAccountRef.current = selectedAccountId;

    if (data.page) {
      const loadedPreset: BioThemePresetId =
        data.page.theme.preset && data.page.theme.preset in BIO_THEME_PRESETS
          ? data.page.theme.preset
          : 'ink';
      const loadedLinks = data.links.map((l) => ({
        id: l.id,
        title: l.title,
        url: l.url,
        isActive: l.isActive,
        clicks: l.clicks,
      }));
      const loadedSocials = Array.isArray(data.page.socials)
        ? data.page.socials
        : [];

      setSlug(data.page.slug);
      setDebouncedSlug(data.page.slug);
      setDisplayName(data.page.displayName);
      setBioText(data.page.bioText);
      setPresetId(loadedPreset);
      setAccentColor(
        data.page.theme.accentColor ||
          BIO_THEME_PRESETS[loadedPreset].accentColor,
      );
      setLinks(loadedLinks);
      setSocials(loadedSocials);

      // Start on Links & Socials for configured pages; start on Step 1 when unconfigured.
      const isConfigured = loadedLinks.length > 0 || loadedSocials.length > 0;
      setActiveStep(isConfigured ? 2 : 0);
    } else {
      const suggestedSlug = normalizeBioSlug(activeAccount?.username ?? '');
      const initialName =
        me.user.name?.trim() ||
        (activeAccount ? `@${activeAccount.username}` : '');
      setSlug(suggestedSlug);
      setDebouncedSlug(suggestedSlug);
      setDisplayName(initialName.slice(0, 60));
      setBioText('');
      setPresetId('ink');
      setAccentColor(BIO_THEME_PRESETS.ink.accentColor);
      setLinks([]);
      setSocials([]);
      setActiveStep(0);
    }
  }, [data, selectedAccountId, activeAccount, me.user.name]);

  const canQuerySlug =
    Boolean(selectedAccountId) &&
    BIO_SLUG_REGEX.test(debouncedSlug) &&
    !BIO_RESERVED_SLUGS.has(debouncedSlug);

  const slugCheckQuery = useQuery({
    queryKey: ['bio-slug-check', selectedAccountId, debouncedSlug],
    queryFn: () =>
      apiFetch<SlugCheckResponse>(
        `/api/bio/check-slug?slug=${encodeURIComponent(debouncedSlug)}&igAccountId=${encodeURIComponent(selectedAccountId)}`,
      ),
    enabled: canQuerySlug,
    staleTime: 10_000,
  });

  const slugValidation = useMemo(() => {
    if (!slug) {
      return {
        validFormat: false,
        error: 'Choose a username handle (2-40 characters).',
        checking: false,
        confirmedTaken: false,
        suggestions: [] as string[],
      };
    }
    if (!BIO_SLUG_REGEX.test(slug)) {
      return {
        validFormat: false,
        error:
          'Use 2-40 characters: lowercase letters, numbers, dots or underscores.',
        checking: false,
        confirmedTaken: false,
        suggestions: [] as string[],
      };
    }
    if (BIO_RESERVED_SLUGS.has(slug)) {
      return {
        validFormat: false,
        error: 'This username is reserved by SprintDM.',
        checking: false,
        confirmedTaken: false,
        suggestions: [] as string[],
      };
    }

    const isPendingDebounce = slug !== debouncedSlug || slugCheckQuery.isFetching;
    if (isPendingDebounce) {
      return {
        validFormat: true,
        error: null,
        checking: true,
        confirmedTaken: false,
        suggestions: [] as string[],
      };
    }

    if (slugCheckQuery.data && !slugCheckQuery.data.available) {
      return {
        validFormat: true,
        error: 'This username is already taken. Pick another or use a suggestion.',
        checking: false,
        confirmedTaken: true,
        suggestions: slugCheckQuery.data.suggestions,
      };
    }

    return {
      validFormat: true,
      error: null,
      checking: false,
      confirmedTaken: false,
      suggestions: [] as string[],
    };
  }, [slug, debouncedSlug, slugCheckQuery.isFetching, slugCheckQuery.data]);

  const step1Valid =
    slugValidation.validFormat &&
    !slugValidation.confirmedTaken &&
    displayName.trim().length > 0;

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ ok: boolean; slug: string }>('/api/bio', {
        method: 'PUT',
        body: JSON.stringify({
          igAccountId: selectedAccountId,
          slug,
          displayName: displayName.trim(),
          bioText: bioText.trim(),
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
            title: l.title.trim(),
            url: l.url.trim(),
            isActive: l.isActive,
          })),
          socials: socials.map((s) => ({
            ...(s.id ? { id: s.id } : {}),
            platform: s.platform,
            url: normalizeBioSocialUrl(s.platform, s.url) ?? s.url.trim(),
            isActive: s.isActive,
          })),
        }),
      }),
    onSuccess: (res) => {
      setSavedBanner({
        kind: 'success',
        text: `Live at ${displayHost}/@${res.slug}`,
      });
      announce('Link-in-Bio changes published.');
      hydratedAccountRef.current = null;
      void qc.invalidateQueries({ queryKey: ['bio', selectedAccountId] });
      void qc.invalidateQueries({ queryKey: ['bio-slug-check', selectedAccountId] });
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
          description="Connect an Instagram Creator or Business account to build your Link-in-Bio page."
        />
      </Card>
    );
  }

  const canonicalPublicUrl = buildPublicBioUrl(slug || 'creator', SITE_BASE);
  const livePageUrl = isLocalDev
    ? `${API_BASE.replace(/\/$/, '')}/@${slug || 'creator'}`
    : canonicalPublicUrl;
  const hasSavedPage = Boolean(data?.page);

  function markAttempted(stepIndex: number) {
    setAttemptedSteps((prev) =>
      prev.includes(stepIndex) ? prev : [...prev, stepIndex],
    );
  }

  function handleNextFromUsername() {
    markAttempted(0);
    setSavedBanner(null);
    if (!step1Valid) {
      announce('Complete the required username and display name fields.');
      return;
    }
    setActiveStep(1);
    announce('Step 2: Choose theme.');
  }

  function handleStepClick(index: number) {
    if (index === activeStep) return;
    setSavedBanner(null);
    if (index < activeStep) {
      setActiveStep(index as 0 | 1 | 2);
      return;
    }
    if (activeStep === 0 && !step1Valid) {
      markAttempted(0);
      announce('Choose an available username and display name before moving forward.');
      return;
    }
    if (index === 2 && !step1Valid) {
      markAttempted(0);
      setActiveStep(0);
      return;
    }
    setActiveStep(index as 0 | 1 | 2);
  }

  function handleAddSocial() {
    if (socials.length >= 8) return;
    const normalized = normalizeBioSocialUrl(newSocialPlatform, newSocialValue);
    if (!normalized) {
      setNewSocialError(
        newSocialPlatform === 'email'
          ? 'Enter a valid email address.'
          : newSocialPlatform === 'whatsapp'
            ? 'Enter a phone number, username, or wa.me/ link.'
            : 'Enter a valid @handle or https:// URL.',
      );
      return;
    }
    setNewSocialError(null);
    setSocials((prev) => [
      ...prev,
      {
        platform: newSocialPlatform,
        url: normalized,
        isActive: true,
      },
    ]);
    setNewSocialValue('');
    announce(`${BIO_SOCIAL_PLATFORMS[newSocialPlatform].label} added.`);
  }

  function handleQuickAddInstagram() {
    if (!activeAccount?.username || socials.length >= 8) return;
    const normalized = normalizeBioSocialUrl(
      'instagram',
      activeAccount.username,
    );
    if (!normalized) return;
    setSocials((prev) => [
      ...prev,
      {
        platform: 'instagram',
        url: normalized,
        isActive: true,
      },
    ]);
    announce(`@${activeAccount.username} added to socials.`);
  }

  function moveSocial(index: number, delta: -1 | 1) {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= socials.length) return;
    const next = [...socials];
    const [item] = next.splice(index, 1);
    next.splice(nextIdx, 0, item!);
    setSocials(next);
  }

  function moveLink(index: number, delta: -1 | 1) {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= links.length) return;
    const next = [...links];
    const [item] = next.splice(index, 1);
    next.splice(nextIdx, 0, item!);
    setLinks(next);
  }

  function handleSave() {
    markAttempted(0);
    markAttempted(2);
    setSavedBanner(null);

    if (!BIO_SLUG_REGEX.test(slug) || BIO_RESERVED_SLUGS.has(slug)) {
      setActiveStep(0);
      setSavedBanner({
        kind: 'error',
        text: slugValidation.error || 'Enter a valid username handle.',
      });
      return;
    }
    if (slugValidation.confirmedTaken) {
      setActiveStep(0);
      setSavedBanner({
        kind: 'error',
        text: 'That username is already taken. Choose another handle.',
      });
      return;
    }
    if (!displayName.trim()) {
      setActiveStep(0);
      setSavedBanner({
        kind: 'error',
        text: 'Display name is required.',
      });
      return;
    }

    for (let i = 0; i < socials.length; i += 1) {
      const s = socials[i]!;
      if (!normalizeBioSocialUrl(s.platform, s.url)) {
        setActiveStep(2);
        setSavedBanner({
          kind: 'error',
          text: `${BIO_SOCIAL_PLATFORMS[s.platform].label} needs a valid ${
            s.platform === 'email'
              ? 'email address'
              : s.platform === 'whatsapp'
                ? 'phone number, username, or wa.me/ link'
                : 'handle or https:// URL'
          }.`,
        });
        return;
      }
    }

    for (let i = 0; i < links.length; i += 1) {
      const link = links[i]!;
      if (!link.title.trim()) {
        setActiveStep(2);
        setSavedBanner({
          kind: 'error',
          text: `Link ${i + 1} needs a title.`,
        });
        return;
      }
      if (!isValidHttpUrl(link.url)) {
        setActiveStep(2);
        setSavedBanner({
          kind: 'error',
          text: `"${link.title.trim()}" needs a valid URL starting with https:// or http://.`,
        });
        return;
      }
    }

    saveMutation.mutate();
  }

  async function copyPublicLink() {
    try {
      await navigator.clipboard.writeText(livePageUrl);
      setCopied(true);
      announce('Public Link-in-Bio URL copied to clipboard.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const showStep1Errors = attemptedSteps.includes(0);
  const slugStatus = (() => {
    if (slugValidation.error && (showStep1Errors || slug.length > 0)) {
      return { type: 'error' as const, message: slugValidation.error };
    }
    if (
      slugValidation.validFormat &&
      !slugValidation.checking &&
      slugCheckQuery.data?.available
    ) {
      return {
        type: 'success' as const,
        message: `${displayHost}/@${slug} is available`,
      };
    }
    return undefined;
  })();

  const step1Status =
    showStep1Errors && !step1Valid ? ('error' as const) : undefined;
  const activeLinksCount = links.filter((l) => l.isActive).length;
  const activeSocialsCount = socials.filter((s) => s.isActive).length;
  const hasInstagramSocial = socials.some((s) => s.platform === 'instagram');

  return (
    <VStack gap={6}>
      <HStack justify="between" align="center" wrap="wrap" gap={4}>
        <VStack gap={1}>
          <Heading level={1}>Link-in-Bio</Heading>
          <Text type="supporting" color="secondary">
            {data?.page
              ? `${displayHost}/@${data.page.slug}`
              : 'Claim a username, choose a theme, and publish your creator page'}
          </Text>
        </VStack>
        <HStack gap={3} align="center" wrap="wrap">
          {data?.page && (
            <Text type="supporting" color="secondary" hasTabularNumbers>
              {data.page.totalViews.toLocaleString()} views
            </Text>
          )}
          {hasSavedPage && slug && (
            <HStack gap={2}>
              <Button
                variant="secondary"
                size="md"
                icon={<Link2 size={14} strokeWidth={1.5} />}
                label={copied ? 'Copied' : 'Copy link'}
                onClick={() => void copyPublicLink()}
              />
              <Button
                variant="secondary"
                size="md"
                endContent={<ExternalLink size={14} strokeWidth={1.5} />}
                label="View live page"
                href={
                  isLocalDev
                    ? `${API_BASE.replace(/\/$/, '')}/@${data!.page!.slug}`
                    : buildPublicBioUrl(data!.page!.slug, SITE_BASE)
                }
                target="_blank"
                rel="noreferrer"
              />
            </HStack>
          )}
        </HStack>
      </HStack>

      {isLoading ? (
        <Skeleton height={420} />
      ) : isError ? (
        <QueryError
          title="Unable to load Link-in-Bio settings"
          onRetry={() => void refetch()}
        />
      ) : (
        <Grid columns={{ minWidth: 320, max: 3 }} gap={6}>
          <GridSpan columns={2}>
            <VStack gap={6}>
              <Stepper
                activeStep={activeStep}
                orientation="horizontal"
                label="Link-in-Bio setup steps"
                onStepClick={handleStepClick}
              >
                <Step
                  step={0}
                  label="Username"
                  description={slug ? `@${slug}` : 'Claim handle'}
                  status={step1Status}
                />
                <Step
                  step={1}
                  label="Theme"
                  description={preset.label}
                />
                <Step
                  step={2}
                  label="Links & Socials"
                  description={`${activeLinksCount} links, ${activeSocialsCount} socials`}
                />
              </Stepper>

              <Divider />

              {savedBanner && (
                <Banner
                  status={savedBanner.kind}
                  role={savedBanner.kind === 'error' ? 'alert' : undefined}
                  title={
                    savedBanner.kind === 'success'
                      ? 'Link-in-Bio published'
                      : 'Could not save Link-in-Bio'
                  }
                  description={savedBanner.text}
                  isDismissable
                  onDismiss={() => setSavedBanner(null)}
                  endContent={
                    savedBanner.kind === 'success' && slug ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        endContent={<ExternalLink size={13} strokeWidth={1.5} />}
                        label="Open page"
                        href={livePageUrl}
                        target="_blank"
                        rel="noreferrer"
                      />
                    ) : undefined
                  }
                />
              )}

              {activeStep === 0 && (
                <VStack gap={5}>
                  <VStack gap={1}>
                    <Heading level={2}>1. Select your username</Heading>
                    <Text type="supporting" color="secondary">
                      This handle becomes your public Link-in-Bio address and updates live in the phone preview.
                    </Text>
                  </VStack>

                  <VStack gap={3}>
                    <InputGroup
                      label="Public username"
                      description="Lowercase letters, numbers, dots and underscores (2-40 characters)"
                      isRequired
                      status={slugStatus}
                    >
                      <InputGroupText>{`${displayHost}/@`}</InputGroupText>
                      <TextInput
                        label="Username slug"
                        isLabelHidden
                        placeholder="your_name"
                        value={slug}
                        isLoading={slugValidation.checking}
                        autoCapitalize="none"
                        hasAutoCorrect={false}
                        onChange={(val) => setSlug(normalizeBioSlug(val))}
                        width="100%"
                      />
                    </InputGroup>

                    {slugValidation.suggestions.length > 0 && (
                      <HStack gap={2} align="center" wrap="wrap">
                        <Text type="supporting" color="secondary">
                          Available alternatives:
                        </Text>
                        {slugValidation.suggestions.map((suggestion) => (
                          <Button
                            key={suggestion}
                            variant="secondary"
                            size="sm"
                            label={suggestion}
                            onClick={() => setSlug(suggestion)}
                          />
                        ))}
                      </HStack>
                    )}

                    <TextInput
                      label="Display name"
                      isRequired
                      placeholder="Your name or creator handle"
                      value={displayName}
                      status={
                        showStep1Errors && !displayName.trim()
                          ? { type: 'error', message: 'Display name is required' }
                          : undefined
                      }
                      onChange={(val) => setDisplayName(val.slice(0, 60))}
                      width="100%"
                    />

                    <TextArea
                      label="Short bio"
                      isOptional
                      rows={3}
                      maxLength={240}
                      placeholder="What visitors find on this page"
                      value={bioText}
                      onChange={(val) => setBioText(val.slice(0, 240))}
                      width="100%"
                    />
                  </VStack>

                  <HStack justify="between" align="center" wrap="wrap" gap={3}>
                    <Button
                      variant="primary"
                      size="md"
                      endContent={<ArrowRight size={15} strokeWidth={1.6} />}
                      label="Next: Choose theme"
                      onClick={handleNextFromUsername}
                    />
                    {hasSavedPage && (
                      <Button
                        variant="secondary"
                        size="md"
                        isLoading={saveMutation.isPending}
                        label="Save changes"
                        onClick={handleSave}
                      />
                    )}
                  </HStack>
                </VStack>
              )}

              {activeStep === 1 && (
                <VStack gap={5}>
                  <HStack justify="between" align="end" wrap="wrap" gap={3}>
                    <VStack gap={1}>
                      <Heading level={2}>2. Select your theme</Heading>
                      <Text type="supporting" color="secondary">
                        Every theme includes the SprintDM footer branding for sprintdm.site and syncs with the iPhone preview.
                      </Text>
                    </VStack>
                    <SegmentedControl
                      label="Filter bio themes"
                      size="sm"
                      value={themeFilter}
                      onChange={(val) =>
                        setThemeFilter(val as 'all' | 'template' | 'minimal')
                      }
                    >
                      <SegmentedControlItem value="all" label="All (12)" />
                      <SegmentedControlItem value="template" label="Templates (6)" />
                      <SegmentedControlItem value="minimal" label="Minimal (6)" />
                    </SegmentedControl>
                  </HStack>

                  <SelectableCardGroup
                    label="Bio page theme"
                    isLabelHidden
                    type="single"
                    value={presetId}
                    onChange={(val) => {
                      if (val && val in BIO_THEME_PRESETS) {
                        const next = val as BioThemePresetId;
                        setPresetId(next);
                        setAccentColor(BIO_THEME_PRESETS[next].accentColor);
                      }
                    }}
                    controlClassName="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 w-full"
                  >
                    {(themeFilter === 'template'
                      ? BIO_TEMPLATE_PRESET_IDS
                      : themeFilter === 'minimal'
                        ? BIO_MINIMAL_PRESET_IDS
                        : BIO_THEME_PRESET_IDS
                    ).map((id) => {
                      const item = BIO_THEME_PRESETS[id];
                      const selected = presetId === id;
                      return (
                        <SelectableCard
                          key={id}
                          value={id}
                          label={`${item.label} — ${item.description}`}
                          padding={3}
                          width="100%"
                        >
                          <VStack gap={3} width="100%">
                            <BioThemeSwatch
                              presetId={id}
                              customAccent={
                                selected && me.limits.allowCustomBioTheme
                                  ? accentColor
                                  : undefined
                              }
                            />
                            <VStack gap={0.5}>
                              <HStack justify="between" align="center" gap={2}>
                                <Text type="label" weight="medium">
                                  {item.label}
                                </Text>
                                {selected && <Check size={14} strokeWidth={2} />}
                              </HStack>
                              <Text type="supporting" color="secondary">
                                {item.description}
                              </Text>
                            </VStack>
                          </VStack>
                        </SelectableCard>
                      );
                    })}
                  </SelectableCardGroup>

                  {me.limits.allowCustomBioTheme ? (
                    <HStack align="end" justify="between" wrap="wrap" gap={4}>
                      <Field
                        label="Custom accent color"
                        description={`Applies to your avatar ring and hover highlights (${accentColor})`}
                        inputID="bio-accent-color"
                      >
                        <input
                          id="bio-accent-color"
                          aria-label="Custom accent color"
                          type="color"
                          value={accentColor}
                          onChange={(e) => setAccentColor(e.target.value)}
                          className="h-9 w-16 rounded-lg border border-border bg-surface cursor-pointer"
                        />
                      </Field>
                      {accentColor.toLowerCase() !==
                        preset.accentColor.toLowerCase() && (
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={<RotateCcw size={14} strokeWidth={1.5} />}
                          label="Reset preset accent"
                          onClick={() => setAccentColor(preset.accentColor)}
                        />
                      )}
                    </HStack>
                  ) : (
                    <Text type="supporting" color="secondary">
                      All creator templates and minimal themes are included. Custom accent color picking unlocks on Creator Unlimited.
                    </Text>
                  )}

                  <HStack justify="between" align="center" wrap="wrap" gap={3}>
                    <HStack gap={2}>
                      <Button
                        variant="secondary"
                        size="md"
                        label="Back"
                        onClick={() => setActiveStep(0)}
                      />
                      <Button
                        variant="primary"
                        size="md"
                        endContent={<ArrowRight size={15} strokeWidth={1.6} />}
                        label="Next: Links & Socials"
                        onClick={() => {
                          setActiveStep(2);
                          announce('Step 3: Add links and socials.');
                        }}
                      />
                    </HStack>
                    {hasSavedPage && (
                      <Button
                        variant="secondary"
                        size="md"
                        isLoading={saveMutation.isPending}
                        label="Save changes"
                        onClick={handleSave}
                      />
                    )}
                  </HStack>
                </VStack>
              )}

              {activeStep === 2 && (
                <VStack gap={5}>
                  <VStack gap={1}>
                    <Heading level={2}>3. Add links & socials</Heading>
                    <Text type="supporting" color="secondary">
                      Connect your social icons and action buttons. Everything updates inside the iPhone mockup on the right.
                    </Text>
                  </VStack>

                  {/* Social Profiles */}
                  <VStack gap={3}>
                    <HStack justify="between" align="center" wrap="wrap" gap={2}>
                      <VStack gap={0.5}>
                        <Heading level={3}>Socials</Heading>
                        <Text type="supporting" color="secondary" hasTabularNumbers>
                          {socials.length} / 8 connected
                        </Text>
                      </VStack>
                      {!hasInstagramSocial &&
                        activeAccount?.username &&
                        socials.length < 8 && (
                          <Button
                            variant="secondary"
                            size="sm"
                            icon={<BioSocialIcon platform="instagram" size={14} />}
                            label={`Add @${activeAccount.username}`}
                            onClick={handleQuickAddInstagram}
                          />
                        )}
                    </HStack>

                    <Grid columns={{ minWidth: 160, max: 3 }} gap={3}>
                      <Selector
                        label="Social platform"
                        size="sm"
                        value={newSocialPlatform}
                        onChange={(val) => {
                          if (val && val in BIO_SOCIAL_PLATFORMS) {
                            setNewSocialPlatform(val as BioSocialPlatform);
                            setNewSocialError(null);
                          }
                        }}
                        options={BIO_SOCIAL_PLATFORM_IDS.map((id) => ({
                          value: id,
                          label: BIO_SOCIAL_PLATFORMS[id].label,
                        }))}
                        width="100%"
                      />
                      <GridSpan columns={2}>
                        <HStack gap={2} align="end" width="100%">
                          <StackItem size="fill">
                            <TextInput
                              label="Handle or URL"
                              size="sm"
                              placeholder={BIO_SOCIAL_PLATFORMS[newSocialPlatform].placeholder}
                              value={newSocialValue}
                              status={
                                newSocialError
                                  ? { type: 'error', message: newSocialError }
                                  : undefined
                              }
                              onEnter={handleAddSocial}
                              onChange={(val) => {
                                setNewSocialValue(val.slice(0, 500));
                                if (newSocialError) setNewSocialError(null);
                              }}
                              width="100%"
                            />
                          </StackItem>
                          <StackItem size="static">
                            <Button
                              variant="secondary"
                              size="sm"
                              icon={<Plus size={14} strokeWidth={1.5} />}
                              label="Add"
                              isDisabled={socials.length >= 8}
                              onClick={handleAddSocial}
                            />
                          </StackItem>
                        </HStack>
                      </GridSpan>
                    </Grid>

                    {socials.length > 0 && (
                      <VStack gap={3}>
                        {socials.map((item, idx) => {
                          const meta = BIO_SOCIAL_PLATFORMS[item.platform];
                          const isValidItem = Boolean(
                            normalizeBioSocialUrl(item.platform, item.url),
                          );
                          return (
                            <Fragment key={item.id ?? `${item.platform}-${idx}`}>
                              <VStack gap={2}>
                                <HStack justify="between" align="center" gap={2} wrap="wrap">
                                  <HStack gap={2} align="center">
                                    <BioSocialIcon platform={item.platform} size={15} />
                                    <Text type="label" weight="medium">
                                      {meta.label}
                                    </Text>
                                  </HStack>
                                  <HStack gap={1} align="center">
                                    <Switch
                                      label={`Show ${meta.label} on bio page`}
                                      isLabelHidden
                                      value={item.isActive}
                                      onChange={(checked) => {
                                        const next = [...socials];
                                        next[idx] = { ...item, isActive: checked };
                                        setSocials(next);
                                      }}
                                    />
                                    <IconButton
                                      variant="ghost"
                                      size="sm"
                                      label={`Move ${meta.label} up`}
                                      isDisabled={idx === 0}
                                      icon={<ArrowUp size={14} strokeWidth={1.5} />}
                                      onClick={() => moveSocial(idx, -1)}
                                    />
                                    <IconButton
                                      variant="ghost"
                                      size="sm"
                                      label={`Move ${meta.label} down`}
                                      isDisabled={idx === socials.length - 1}
                                      icon={<ArrowDown size={14} strokeWidth={1.5} />}
                                      onClick={() => moveSocial(idx, 1)}
                                    />
                                    <IconButton
                                      variant="ghost"
                                      size="sm"
                                      label={`Remove ${meta.label}`}
                                      icon={<Trash2 size={14} strokeWidth={1.5} />}
                                      onClick={() =>
                                        setSocials(socials.filter((_, i) => i !== idx))
                                      }
                                    />
                                  </HStack>
                                </HStack>
                                <TextInput
                                  label={`${meta.label} handle or URL`}
                                  isLabelHidden
                                  size="sm"
                                  placeholder={meta.placeholder}
                                  value={item.url}
                                  status={
                                    !isValidItem
                                      ? {
                                          type: 'error',
                                          message:
                                            item.platform === 'email'
                                              ? 'Enter a valid email address'
                                              : 'Enter a valid handle or https:// URL',
                                        }
                                      : undefined
                                  }
                                  onChange={(val) => {
                                    const next = [...socials];
                                    next[idx] = {
                                      ...item,
                                      url: val.slice(0, 500),
                                    };
                                    setSocials(next);
                                  }}
                                  width="100%"
                                />
                              </VStack>
                              {idx < socials.length - 1 && <Divider />}
                            </Fragment>
                          );
                        })}
                      </VStack>
                    )}
                  </VStack>

                  <Divider />

                  {/* Action Links */}
                  <VStack gap={3}>
                    <HStack justify="between" align="center" wrap="wrap" gap={2}>
                      <VStack gap={0.5}>
                        <Heading level={3}>Action links</Heading>
                        <Text type="supporting" color="secondary" hasTabularNumbers>
                          {links.length} / 20 links
                        </Text>
                      </VStack>
                      <Button
                        variant="secondary"
                        size="sm"
                        icon={<Plus size={14} strokeWidth={1.5} />}
                        label={links.length >= 20 ? 'Max 20 links' : 'Add link'}
                        isDisabled={links.length >= 20}
                        onClick={() =>
                          setLinks([
                            ...links,
                            { title: '', url: '', isActive: true },
                          ])
                        }
                      />
                    </HStack>

                    {links.length === 0 ? (
                      <EmptyState
                        isCompact
                        title="No action links yet"
                        description="Add a button link to appear on your public page."
                      />
                    ) : (
                      <VStack gap={3}>
                        {links.map((link, idx) => {
                          const showUrlError =
                            attemptedSteps.includes(2) &&
                            Boolean(link.url.trim()) &&
                            !isValidHttpUrl(link.url);
                          const showMissingUrlError =
                            attemptedSteps.includes(2) && !link.url.trim();
                          return (
                            <Fragment key={link.id ?? idx}>
                              <Grid columns={{ minWidth: 160, max: 3 }} gap={3}>
                                <TextInput
                                  label="Label"
                                  size="sm"
                                  placeholder="Guide, shop, newsletter"
                                  value={link.title}
                                  status={
                                    attemptedSteps.includes(2) && !link.title.trim()
                                      ? { type: 'error', message: 'Title required' }
                                      : undefined
                                  }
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
                                    placeholder="https://example.com"
                                    value={link.url}
                                    status={
                                      showUrlError || showMissingUrlError
                                        ? {
                                            type: 'error',
                                            message: 'Valid https:// URL required',
                                          }
                                        : undefined
                                    }
                                    onChange={(val) => {
                                      const next = [...links];
                                      next[idx] = { ...link, url: val.slice(0, 500) };
                                      setLinks(next);
                                    }}
                                    width="100%"
                                  />
                                </GridSpan>
                              </Grid>
                              <HStack justify="between" align="center" gap={2} wrap="wrap">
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
                                  <Text type="supporting" color="secondary">
                                    {link.isActive ? 'Visible' : 'Hidden'}
                                  </Text>
                                  {typeof link.clicks === 'number' && link.clicks > 0 && (
                                    <Text
                                      type="supporting"
                                      color="secondary"
                                      hasTabularNumbers
                                    >
                                      {`${link.clicks.toLocaleString()} clicks`}
                                    </Text>
                                  )}
                                </HStack>
                                <HStack gap={1} align="center">
                                  <IconButton
                                    variant="ghost"
                                    size="sm"
                                    label={`Move ${link.title.trim() || `link ${idx + 1}`} up`}
                                    isDisabled={idx === 0}
                                    icon={<ArrowUp size={14} strokeWidth={1.5} />}
                                    onClick={() => moveLink(idx, -1)}
                                  />
                                  <IconButton
                                    variant="ghost"
                                    size="sm"
                                    label={`Move ${link.title.trim() || `link ${idx + 1}`} down`}
                                    isDisabled={idx === links.length - 1}
                                    icon={<ArrowDown size={14} strokeWidth={1.5} />}
                                    onClick={() => moveLink(idx, 1)}
                                  />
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
                              </HStack>
                              {idx < links.length - 1 && <Divider />}
                            </Fragment>
                          );
                        })}
                      </VStack>
                    )}
                  </VStack>

                  <HStack justify="between" align="center" wrap="wrap" gap={3}>
                    <HStack gap={2}>
                      <Button
                        variant="secondary"
                        size="md"
                        label="Back"
                        onClick={() => setActiveStep(1)}
                      />
                      <Button
                        variant="primary"
                        size="md"
                        isLoading={saveMutation.isPending}
                        label={hasSavedPage ? 'Save changes' : 'Publish Link-in-Bio'}
                        onClick={handleSave}
                      />
                    </HStack>
                    {hasSavedPage && slug && (
                      <Button
                        variant="ghost"
                        size="md"
                        icon={<Copy size={14} strokeWidth={1.5} />}
                        label={copied ? 'Link copied' : 'Copy link'}
                        onClick={() => void copyPublicLink()}
                      />
                    )}
                  </HStack>
                </VStack>
              )}
            </VStack>
          </GridSpan>

          {/* Persistent Right Side Panel: Live iPhone 16 Pro Mockup */}
          <VStack gap={4} align="center" className="self-start lg:sticky lg:top-6">
            <HStack justify="between" align="center" width="100%" maxWidth={312}>
              <VStack gap={0.5}>
                <Text type="label" weight="medium">
                  iPhone preview
                </Text>
                <Text type="supporting" color="secondary">
                  Exact live view for {preset.label} theme
                </Text>
              </VStack>
              <Text type="supporting" color="secondary">
                sprintdm.site
              </Text>
            </HStack>

            <BioIphonePreview
              slug={slug}
              urlHost={displayHost}
              displayName={displayName}
              username={activeAccount?.username ?? ''}
              bioText={bioText}
              profilePicUrl={activeAccount?.profilePicUrl ?? null}
              presetId={presetId}
              accentColor={accentColor}
              allowCustomAccent={me.limits.allowCustomBioTheme}
              links={links}
              socials={socials}
            />

            <Text type="supporting" color="secondary" justify="center">
              {slug
                ? `${displayHost}/@${slug}`
                : 'Claim a username handle in step 1'}
            </Text>
          </VStack>
        </Grid>
      )}
    </VStack>
  );
}
