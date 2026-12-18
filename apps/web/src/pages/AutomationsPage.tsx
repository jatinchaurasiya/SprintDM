import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Plus, Trash2, Lock, Send, Check, Mail, Clock, Download, Sparkles } from 'lucide-react';
import {
  AUTOMATION_TEMPLATES,
  AUTOMATION_TEMPLATE_IDS,
  REMINDER_DELAY_OPTIONS,
  type AutomationTemplateId,
  type RuleTargetScope,
} from '@sprintdm/shared';
import { Card } from '@astryxdesign/core/Card';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { Button } from '@astryxdesign/core/Button';
import { IconButton } from '@astryxdesign/core/IconButton';
import { TextInput } from '@astryxdesign/core/TextInput';
import { TextArea } from '@astryxdesign/core/TextArea';
import { Selector } from '@astryxdesign/core/Selector';
import { Switch } from '@astryxdesign/core/Switch';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@astryxdesign/core/SegmentedControl';
import { SelectableCardGroup } from '@astryxdesign/core/SelectableCardGroup';
import { SelectableCard } from '@astryxdesign/core/SelectableCard';
import { Banner } from '@astryxdesign/core/Banner';
import { Badge } from '@astryxdesign/core/Badge';
import { Token } from '@astryxdesign/core/Token';
import { StatusDot } from '@astryxdesign/core/StatusDot';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Skeleton } from '@astryxdesign/core/Skeleton';
import { AlertDialog } from '@astryxdesign/core/AlertDialog';
import { Divider } from '@astryxdesign/core/Divider';
import { Grid, GridSpan } from '@astryxdesign/core/Grid';
import { VStack } from '@astryxdesign/core/VStack';
import { HStack } from '@astryxdesign/core/HStack';
import { Thumbnail } from '@astryxdesign/core/Thumbnail';
import { List, ListItem } from '@astryxdesign/core/List';
import { useAnnounce } from '@astryxdesign/core/hooks';
import { API_BASE, apiFetch, type AuthMeResponse } from '../lib/api';
import { InstagramDmPreview } from '../components/InstagramDmPreview';
import { Notice } from '../components/Notice';
import { QueryError } from '../components/QueryError';

interface RuleItem {
  id: string;
  name: string;
  templateId: AutomationTemplateId | null;
  triggerType: 'comment' | 'story_reply' | 'dm_keyword';
  targetScope: RuleTargetScope;
  includeStories: boolean;
  mediaId: string | null;
  matchType: 'exact' | 'contains' | 'any';
  keywords: string[];
  publicReplies: string[];
  dmText: string;
  dmButtons: Array<{ title: string; url: string }>;
  captureEmail: boolean;
  emailPrompt: string | null;
  requireFollowGate: boolean;
  reminderEnabled: boolean;
  reminderDelayMinutes: number;
  isEnabled: boolean;
}

interface CapturedLeadItem {
  id: string;
  ruleId: string | null;
  ruleName: string;
  username: string | null;
  email: string;
  createdAt: number;
}

interface MediaItem {
  id: string;
  caption?: string;
  media_type: string;
  media_url?: string;
  thumbnail_url?: string;
}

const TRIGGER_LABELS: Record<RuleItem['triggerType'], string> = {
  comment: 'Post, Reel or All Content',
  story_reply: 'Story reaction or reply',
  dm_keyword: 'DM keyword reply',
};

const TARGET_SCOPE_OPTIONS: Array<{
  value: RuleTargetScope;
  title: string;
  description: string;
}> = [
  {
    value: 'specific_media',
    title: 'Specific post or Reel',
    description: 'Pick one existing post or Reel',
  },
  {
    value: 'next_media',
    title: 'Next post or Reel',
    description: 'Auto-attaches to your next upload',
  },
  {
    value: 'all_media',
    title: 'Every post, Story & Reel',
    description: 'All existing & future content',
  },
];

function formatRuleTargetSummary(rule: RuleItem): string {
  if (rule.triggerType !== 'comment') return 'account-wide';
  if (rule.targetScope === 'all_media') {
    return rule.includeStories
      ? 'every post, Story & Reel'
      : 'every post & Reel';
  }
  if (rule.targetScope === 'next_media') {
    return rule.mediaId
      ? 'next post or Reel (bound)'
      : 'next post or Reel (waiting)';
  }
  return 'one post or Reel';
}

const MATCH_LABELS: Record<RuleItem['matchType'], string> = {
  contains: 'Contains keyword',
  exact: 'Exact match',
  any: 'Any comment or reply',
};

const DM_ACCESS_DISMISSED_KEY = 'sprintdm_dm_access_dismissed';

export function AutomationsPage({
  me,
  selectedAccountId,
}: {
  me: AuthMeResponse;
  selectedAccountId: string;
}) {
  const qc = useQueryClient();
  const announce = useAnnounce();
  const [searchParams, setSearchParams] = useSearchParams();
  const [showBuilder, setShowBuilder] = useState(
    () => searchParams.get('new') === '1',
  );
  const [deleteTarget, setDeleteTarget] = useState<RuleItem | null>(null);
  const [notice, setNotice] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);
  const [showDmAccessBanner, setShowDmAccessBanner] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.localStorage.getItem(DM_ACCESS_DISMISSED_KEY) !== '1',
  );

  const [name, setName] = useState('');
  const [templateId, setTemplateId] = useState<AutomationTemplateId | null>(null);
  const [triggerType, setTriggerType] = useState<
    'comment' | 'story_reply' | 'dm_keyword'
  >('comment');
  const [targetScope, setTargetScope] =
    useState<RuleTargetScope>('specific_media');
  const [mediaId, setMediaId] = useState<string>('');
  const [matchType, setMatchType] = useState<'exact' | 'contains' | 'any'>(
    'contains',
  );
  const [keywordsText, setKeywordsText] = useState('');
  const [publicRepliesText, setPublicRepliesText] = useState('');
  const [dmText, setDmText] = useState('');
  const [btnTitle, setBtnTitle] = useState('');
  const [btnUrl, setBtnUrl] = useState('');
  const [captureEmail, setCaptureEmail] = useState(false);
  const [emailPrompt, setEmailPrompt] = useState('');
  const [requireFollowGate, setRequireFollowGate] = useState(false);
  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderDelayMinutes, setReminderDelayMinutes] = useState(30);
  const [reminderText, setReminderText] = useState('');
  const [sectionTab, setSectionTab] = useState<'rules' | 'leads'>('rules');
  const [previewTab, setPreviewTab] = useState<'dm' | 'post'>('dm');
  const [error, setError] = useState<string | null>(null);

  function applyTemplatePreset(id: AutomationTemplateId) {
    const tpl = AUTOMATION_TEMPLATES[id];
    setTemplateId(tpl.id);
    setName(tpl.name);
    setTriggerType(tpl.triggerType);
    setTargetScope(tpl.targetScope);
    setMatchType(tpl.matchType);
    setKeywordsText(tpl.keywords.join(', '));
    setPublicRepliesText(tpl.publicReplies.join('\n'));
    setCaptureEmail(tpl.captureEmail);
    setEmailPrompt(tpl.emailPrompt);
    setRequireFollowGate(tpl.requireFollowGate && me.limits.allowFollowGate);
    setDmText(tpl.dmText);
    setBtnTitle(tpl.buttonTitle);
    setBtnUrl(tpl.defaultButtonUrl);
    setReminderEnabled(tpl.reminderEnabled);
    setReminderDelayMinutes(tpl.reminderDelayMinutes);
    setReminderText(tpl.reminderText);
    setShowBuilder(true);
    setSectionTab('rules');
    setError(null);
    announce(`${tpl.title} template loaded.`);
  }

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      setShowBuilder(true);
      searchParams.delete('new');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const {
    data: rulesData,
    isLoading: rulesLoading,
    isError: rulesError,
    refetch: refetchRules,
  } = useQuery({
    queryKey: ['rules', selectedAccountId],
    queryFn: () =>
      apiFetch<{ rules: RuleItem[] }>(
        `/api/rules?igAccountId=${encodeURIComponent(selectedAccountId)}`,
      ),
    enabled: Boolean(selectedAccountId),
  });

  const { data: leadsData, isLoading: leadsLoading } = useQuery({
    queryKey: ['rule-leads', selectedAccountId],
    queryFn: () =>
      apiFetch<{ leads: CapturedLeadItem[] }>(
        `/api/rules/leads?igAccountId=${encodeURIComponent(selectedAccountId)}`,
      ),
    enabled: Boolean(selectedAccountId),
  });

  const { data: mediaData, isError: mediaError } = useQuery({
    queryKey: ['ig-media', selectedAccountId],
    queryFn: () =>
      apiFetch<{ media: MediaItem[] }>(
        `/api/ig/accounts/${encodeURIComponent(selectedAccountId)}/media`,
      ),
    enabled: Boolean(selectedAccountId) && showBuilder,
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/rules', {
        method: 'POST',
        body: JSON.stringify({
          igAccountId: selectedAccountId,
          name,
          templateId,
          triggerType,
          targetScope:
            triggerType === 'comment' ? targetScope : 'specific_media',
          includeStories:
            triggerType === 'comment' && targetScope === 'all_media',
          mediaId:
            triggerType === 'comment' && targetScope === 'specific_media'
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
          captureEmail,
          emailPrompt: captureEmail ? emailPrompt.trim() : undefined,
          requireFollowGate,
          reminderEnabled,
          reminderDelayMinutes,
          reminderText: reminderEnabled ? reminderText.trim() : undefined,
          isEnabled: true,
        }),
      }),
    onSuccess: () => {
      setError(null);
      setShowBuilder(false);
      setNotice({ kind: 'success', text: `Rule "${name}" is live.` });
      announce(`Rule ${name} created and activated.`);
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
    onSuccess: (_res, vars) => {
      const msg = vars.isEnabled
        ? 'Automation rule enabled.'
        : 'Automation rule paused.';
      setNotice({
        kind: 'success',
        text: msg,
      });
      announce(msg);
      void qc.invalidateQueries({ queryKey: ['rules', selectedAccountId] });
    },
    onError: (err) => {
      setNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Could not update the rule.',
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/rules/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setDeleteTarget(null);
      setNotice({ kind: 'success', text: 'Automation rule deleted.' });
      announce('Automation rule deleted.');
      void qc.invalidateQueries({ queryKey: ['rules', selectedAccountId] });
    },
    onError: (err) => {
      setNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Could not delete the rule.',
      });
    },
  });

  if (!selectedAccountId) {
    return (
      <Card padding={8}>
        <EmptyState
          title="No Instagram account selected"
          description="Connect an Instagram Creator or Business account to create DM automation rules."
        />
      </Card>
    );
  }

  const parsedKeywords = keywordsText
    .split(',')
    .map((kw) => kw.trim())
    .filter(Boolean);
  const parsedReplies = publicRepliesText
    .split('\n')
    .map((r) => r.trim())
    .filter(Boolean);
  const missingKeywords = matchType !== 'any' && parsedKeywords.length === 0;
  const tooManyKeywords = parsedKeywords.length > 25;
  const keywordTooLong = parsedKeywords.some((kw) => kw.length > 60);
  const tooManyReplies =
    triggerType === 'comment' && parsedReplies.length > me.limits.maxPublicReplies;
  const replyTooLong =
    triggerType === 'comment' && parsedReplies.some((r) => r.length > 200);
  const buttonIncomplete =
    Boolean(btnTitle.trim()) !== Boolean(btnUrl.trim());
  const buttonUrlInvalid = (() => {
    if (!btnUrl.trim()) return false;
    try {
      const u = new URL(btnUrl.trim());
      return u.protocol !== 'https:' && u.protocol !== 'http:';
    } catch {
      return true;
    }
  })();
  const missingMediaTarget =
    triggerType === 'comment' &&
    targetScope === 'specific_media' &&
    mediaId.trim().length === 0;
  const missingEmailPrompt = captureEmail && emailPrompt.trim().length === 0;
  const missingReminderButton =
    reminderEnabled && (!btnTitle.trim() || !btnUrl.trim() || buttonUrlInvalid);
  const canSave =
    name.trim().length > 0 &&
    dmText.trim().length > 0 &&
    !missingMediaTarget &&
    !missingKeywords &&
    !tooManyKeywords &&
    !keywordTooLong &&
    !tooManyReplies &&
    !replyTooLong &&
    !buttonIncomplete &&
    !buttonUrlInvalid &&
    !missingEmailPrompt &&
    !missingReminderButton;
  const saveHint = missingMediaTarget
    ? 'Pick a post or Reel below or paste a Media ID.'
    : missingEmailPrompt
      ? 'Enter the DM prompt asking for their email address.'
      : missingReminderButton
        ? 'Add a valid button label and destination URL to track clicks for reminders.'
        : missingKeywords
    ? 'Add at least one keyword for this match mode.'
    : tooManyKeywords
      ? 'Maximum 25 keywords per rule.'
      : keywordTooLong
        ? 'Each keyword can be at most 60 characters.'
        : tooManyReplies
          ? `Your plan allows up to ${me.limits.maxPublicReplies} public reply templates.`
          : replyTooLong
            ? 'Each public reply can be at most 200 characters.'
            : buttonIncomplete
              ? 'Button label and URL must both be set.'
              : buttonUrlInvalid
                ? 'Button URL must start with https:// or http://.'
                : 'Add a rule name and DM text to save.';
  const mediaWithImages = (mediaData?.media ?? []).filter(
    (m) => m.thumbnail_url || m.media_url,
  );
  const activeAccount = me.igAccounts.find((a) => a.id === selectedAccountId);
  const selectedMedia = (mediaData?.media ?? []).find((m) => m.id === mediaId);
  const selectedMediaUrl =
    selectedMedia?.thumbnail_url || selectedMedia?.media_url;

  function dismissDmAccessBanner() {
    setShowDmAccessBanner(false);
    window.localStorage.setItem(DM_ACCESS_DISMISSED_KEY, '1');
  }

  async function handleExportLeadsCsv() {
    try {
      const res = await fetch(
        `${API_BASE}/api/rules/leads/export?igAccountId=${encodeURIComponent(selectedAccountId)}`,
        { credentials: 'include' },
      );
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'sprintdm-leads.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setNotice({ kind: 'error', text: 'Could not export CSV right now.' });
    }
  }

  return (
    <VStack gap={6}>
      <HStack justify="between" align="center" wrap="wrap" gap={4}>
        <VStack gap={1}>
          <Heading level={1}>Automations</Heading>
          <Text type="supporting" color="secondary">
            Premade growth templates and custom rules for posts, Reels, Stories, and DMs
          </Text>
        </VStack>
        <HStack gap={3} align="center" wrap="wrap">
          <SegmentedControl
            label="Automations section"
            size="md"
            value={sectionTab}
            onChange={(val) => setSectionTab(val as 'rules' | 'leads')}
          >
            <SegmentedControlItem
              value="rules"
              label={`Rules (${rulesData?.rules.length ?? 0})`}
            />
            <SegmentedControlItem
              value="leads"
              label={`Email leads (${leadsData?.leads.length ?? 0})`}
            />
          </SegmentedControl>
          <Button
            variant={showBuilder ? 'secondary' : 'primary'}
            size="md"
            icon={<Plus size={16} strokeWidth={1.5} />}
            label={showBuilder ? 'Close builder' : 'New rule'}
            onClick={() => {
              setSectionTab('rules');
              setShowBuilder(!showBuilder);
            }}
          />
        </HStack>
      </HStack>

      {notice && (
        <Banner
          status={notice.kind}
          role={notice.kind === 'error' ? 'alert' : undefined}
          title={notice.kind === 'success' ? 'Done' : 'Something went wrong'}
          description={notice.text}
          isDismissable
          onDismiss={() => setNotice(null)}
        />
      )}

      {showDmAccessBanner && (
        <Notice
          tone="info"
          title="Instagram message access"
          description="Automated DMs need one Instagram setting on. In the Instagram app, open Settings and activity, then Messages and story replies, then Message controls, then Connected tools, then Allow access to messages."
          onDismiss={dismissDmAccessBanner}
        />
      )}

      {sectionTab === 'rules' && (
        <VStack gap={3}>
          <HStack gap={2} align="center">
            <Sparkles size={16} strokeWidth={1.5} />
            <Heading level={2}>Premade templates — Select &amp; Go</Heading>
          </HStack>
          <Grid columns={{ minWidth: 240, max: 3 }} gap={4}>
            {AUTOMATION_TEMPLATE_IDS.map((id) => {
              const tpl = AUTOMATION_TEMPLATES[id];
              const isSelected = showBuilder && templateId === tpl.id;
              return (
                <Card key={tpl.id} padding={5}>
                  <VStack gap={3} height="100%" justify="between">
                    <VStack gap={2}>
                      <HStack justify="between" align="center" gap={2}>
                        <Badge
                          variant={
                            tpl.id === 'follow_freebie'
                              ? 'purple'
                              : tpl.id === 'link_reminder'
                                ? 'info'
                                : 'neutral'
                          }
                          label={tpl.badge}
                        />
                        {tpl.id === 'follow_freebie' && !me.limits.allowFollowGate && (
                          <Badge variant="neutral" label="Unlimited ($29)" />
                        )}
                      </HStack>
                      <Heading level={3}>{tpl.title}</Heading>
                      <Text type="supporting" color="secondary">
                        {tpl.subtitle}
                      </Text>
                    </VStack>
                    <Button
                      variant={isSelected ? 'secondary' : 'primary'}
                      size="sm"
                      width="100%"
                      label={isSelected ? 'Loaded in builder' : 'Use this template'}
                      onClick={() => applyTemplatePreset(tpl.id)}
                    />
                  </VStack>
                </Card>
              );
            })}
          </Grid>
        </VStack>
      )}

      {showBuilder && sectionTab === 'rules' && (
        <Card padding={6}>
          <Grid columns={{ minWidth: 280, max: 3 }} gap={6}>
            <GridSpan columns={2}>
              <VStack gap={5}>
                <Heading level={2}>Create automation rule</Heading>

                {error && (
                  <Banner
                    status="error"
                    role="alert"
                    title="Could not save rule"
                    description={error}
                  />
                )}

                <VStack gap={3}>
                  <Heading level={3}>Trigger</Heading>
                  <Grid columns={{ minWidth: 220, max: 2 }} gap={4}>
                    <TextInput
                      label="Rule name"
                      placeholder="Reel guide DM"
                      value={name}
                      onChange={(val) => setName(val.slice(0, 80))}
                      width="100%"
                    />
                    <Selector
                      label="Trigger event"
                      value={triggerType}
                      onChange={(val) => {
                        if (val) {
                          setTriggerType(
                            val as 'comment' | 'story_reply' | 'dm_keyword',
                          );
                        }
                      }}
                      options={[
                        { value: 'comment', label: 'Post, Reel or All Content' },
                        { value: 'story_reply', label: 'Story reaction or reply' },
                        { value: 'dm_keyword', label: 'DM keyword reply' },
                      ]}
                      width="100%"
                    />
                  </Grid>

                  {triggerType === 'comment' && (
                    <VStack gap={3}>
                      <SelectableCardGroup
                        label="Target content"
                        type="single"
                        value={targetScope}
                        onChange={(val) => {
                          if (
                            val === 'specific_media' ||
                            val === 'next_media' ||
                            val === 'all_media'
                          ) {
                            setTargetScope(val);
                          }
                        }}
                        controlClassName="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full"
                      >
                        {TARGET_SCOPE_OPTIONS.map((opt) => {
                          const selected = targetScope === opt.value;
                          return (
                            <SelectableCard
                              key={opt.value}
                              value={opt.value}
                              label={`${opt.title} — ${opt.description}`}
                              padding={3}
                              width="100%"
                            >
                              <VStack gap={1} width="100%">
                                <HStack justify="between" align="center" gap={2}>
                                  <Text type="label" weight="medium">
                                    {opt.title}
                                  </Text>
                                  {selected && <Check size={14} strokeWidth={2} />}
                                </HStack>
                                <Text type="supporting" color="secondary">
                                  {opt.description}
                                </Text>
                              </VStack>
                            </SelectableCard>
                          );
                        })}
                      </SelectableCardGroup>

                      {targetScope === 'specific_media' && (
                        <VStack gap={2}>
                          <TextInput
                            label="Target post or Reel"
                            description="Pick a recent post or Reel below, or paste its Media ID"
                            placeholder="Paste a Media ID or pick a post below"
                            value={mediaId}
                            onChange={(val) => setMediaId(val)}
                            width="100%"
                          />
                          {mediaError && (
                            <Banner
                              status="warning"
                              title="Could not load recent posts"
                              description="You can still paste a Media ID manually or switch to Next / Every content."
                            />
                          )}
                          {mediaWithImages.length > 0 && (
                            <HStack gap={2} isScrollable>
                              {mediaWithImages.slice(0, 8).map((m) => {
                                const selected = mediaId === m.id;
                                const caption = m.caption?.slice(0, 32) || m.id;
                                return (
                                  <Thumbnail
                                    key={m.id}
                                    src={m.thumbnail_url || m.media_url}
                                    alt={m.caption || 'Instagram media'}
                                    label={
                                      selected
                                        ? `Selected post: ${caption}`
                                        : `Select post: ${caption}`
                                    }
                                    onClick={() => setMediaId(m.id)}
                                    style={{
                                      outline: selected
                                        ? '2px solid var(--color-accent)'
                                        : '2px solid transparent',
                                      outlineOffset: 2,
                                    }}
                                  />
                                );
                              })}
                            </HStack>
                          )}
                        </VStack>
                      )}

                      {targetScope === 'next_media' && (
                        <Text type="supporting" color="secondary">
                          Armed for your next upload. The moment you publish a new Reel or post on Instagram or from SprintDM Scheduler, this automation automatically binds to that post and ignores older posts.
                        </Text>
                      )}

                      {targetScope === 'all_media' && (
                        <Text type="supporting" color="secondary">
                          Runs automatically across comments on every existing and future Post and Reel, plus reactions and replies on your Stories.
                        </Text>
                      )}
                    </VStack>
                  )}

                  <Grid columns={{ minWidth: 180, max: 3 }} gap={4}>
                    <Selector
                      label="Match mode"
                      value={matchType}
                      onChange={(val) => {
                        if (val) {
                          setMatchType(val as 'exact' | 'contains' | 'any');
                        }
                      }}
                      options={[
                        { value: 'contains', label: 'Contains keyword' },
                        { value: 'exact', label: 'Exact match' },
                        { value: 'any', label: 'Any comment or reply' },
                      ]}
                      width="100%"
                    />
                    <GridSpan columns={2}>
                      <TextInput
                        label="Keywords"
                        description="Comma separated"
                        isDisabled={matchType === 'any'}
                        value={keywordsText}
                        onChange={(val) => setKeywordsText(val)}
                        placeholder="guide, link, price"
                        width="100%"
                      />
                    </GridSpan>
                  </Grid>
                </VStack>

                <Divider />

                <VStack gap={3}>
                  <Heading level={3}>Message</Heading>

                  {triggerType === 'comment' && (
                    <TextArea
                      label="Public comment replies"
                      description="One per line, rotated automatically"
                      rows={2}
                      placeholder={'Sent. Check your DM\nJust messaged you'}
                      value={publicRepliesText}
                      onChange={(val) => setPublicRepliesText(val)}
                      width="100%"
                    />
                  )}

                  <TextArea
                    label="Direct message text"
                    rows={3}
                    placeholder="Thanks for commenting. Here is the link you requested."
                    value={dmText}
                    onChange={(val) => setDmText(val.slice(0, 950))}
                    width="100%"
                  />

                  <Grid columns={{ minWidth: 200, max: 2 }} gap={4}>
                    <TextInput
                      label="Button label"
                      description="Maximum 20 characters"
                      placeholder="Open guide"
                      value={btnTitle}
                      onChange={(val) => setBtnTitle(val.slice(0, 20))}
                      width="100%"
                    />
                    <TextInput
                      label="Destination URL"
                      type="url"
                      placeholder="https://your-link.example"
                      value={btnUrl}
                      onChange={(val) => setBtnUrl(val.slice(0, 500))}
                      width="100%"
                    />
                  </Grid>
                </VStack>

                <Divider />

                <VStack gap={3}>
                  <Heading level={3}>Email capture</Heading>
                  <Switch
                    label="Ask for email before sending link (Freebie for Email)"
                    description="Save each verified email lead to SprintDM and deliver your freebie DM automatically"
                    value={captureEmail}
                    onChange={(checked) => {
                      setCaptureEmail(checked);
                      if (checked) {
                        setRequireFollowGate(false);
                        if (!emailPrompt.trim()) {
                          setEmailPrompt(AUTOMATION_TEMPLATES.email_freebie.emailPrompt);
                        }
                      }
                    }}
                    labelPosition="start"
                    labelSpacing="spread"
                    width="100%"
                  />
                  {captureEmail && (
                    <TextArea
                      label="Email prompt DM"
                      rows={2}
                      placeholder={AUTOMATION_TEMPLATES.email_freebie.emailPrompt}
                      value={emailPrompt}
                      onChange={(val) => setEmailPrompt(val.slice(0, 400))}
                      width="100%"
                    />
                  )}
                </VStack>

                <Divider />

                <VStack gap={3}>
                  <Heading level={3}>Follow-Gate</Heading>
                  <Switch
                    label="Require Follow-Gate"
                    description="Check that the person follows you before sending the link"
                    value={requireFollowGate}
                    isDisabled={!me.limits.allowFollowGate}
                    disabledMessage="Available on Creator Unlimited ($29 one-time)"
                    onChange={(checked) => {
                      setRequireFollowGate(checked);
                      if (checked) setCaptureEmail(false);
                    }}
                    labelPosition="start"
                    labelSpacing="spread"
                    width="100%"
                  />
                  {templateId === 'follow_freebie' && !me.limits.allowFollowGate && (
                    <Text type="supporting" color="secondary">
                      Creator Unlimited ($29) unlocks live follower verification. You can save as an Instant DM now or upgrade in Plans &amp; Billing.
                    </Text>
                  )}
                </VStack>

                <Divider />

                <VStack gap={3}>
                  <Heading level={3}>Click reminder</Heading>
                  <Switch
                    label="Send follow-up reminder if they don't click"
                    description="Tracks link taps automatically and sends a gentle reminder if unclicked"
                    value={reminderEnabled}
                    onChange={(checked) => {
                      setReminderEnabled(checked);
                      if (checked && !reminderText.trim()) {
                        setReminderText(AUTOMATION_TEMPLATES.link_reminder.reminderText);
                      }
                    }}
                    labelPosition="start"
                    labelSpacing="spread"
                    width="100%"
                  />
                  {reminderEnabled && (
                    <Grid columns={{ minWidth: 180, max: 3 }} gap={4}>
                      <Selector
                        label="Reminder delay"
                        value={String(reminderDelayMinutes)}
                        onChange={(val) => {
                          const parsed = Number(val);
                          if (Number.isFinite(parsed) && parsed > 0) {
                            setReminderDelayMinutes(parsed);
                          }
                        }}
                        options={REMINDER_DELAY_OPTIONS.map((opt) => ({
                          value: String(opt.value),
                          label: opt.label,
                        }))}
                        width="100%"
                      />
                      <GridSpan columns={2}>
                        <TextArea
                          label="Reminder DM message"
                          rows={2}
                          placeholder={AUTOMATION_TEMPLATES.link_reminder.reminderText}
                          value={reminderText}
                          onChange={(val) => setReminderText(val.slice(0, 500))}
                          width="100%"
                        />
                      </GridSpan>
                    </Grid>
                  )}
                </VStack>

                <VStack gap={2}>
                  <HStack gap={3}>
                    <Button
                      variant="primary"
                      size="md"
                      isLoading={createMutation.isPending}
                      isDisabled={!canSave}
                      label="Save and activate rule"
                      onClick={() => createMutation.mutate()}
                    />
                    <Button
                      variant="ghost"
                      size="md"
                      label="Cancel"
                      onClick={() => setShowBuilder(false)}
                    />
                  </HStack>
                  {!canSave && (
                    <Text type="supporting" color="secondary">
                      {saveHint}
                    </Text>
                  )}
                </VStack>
              </VStack>
            </GridSpan>

            <VStack gap={4} align="center" className="self-start lg:sticky lg:top-6">
              <HStack justify="between" align="center" width="100%" maxWidth={312}>
                <VStack gap={0.5}>
                  <Text type="label" weight="medium">
                    Instagram preview
                  </Text>
                  <Text type="supporting" color="secondary">
                    Type in the phone to test this rule
                  </Text>
                </VStack>
                {triggerType === 'comment' && (
                  <SegmentedControl
                    label="Preview view"
                    size="sm"
                    value={previewTab}
                    onChange={(val) => setPreviewTab(val as 'dm' | 'post')}
                  >
                    <SegmentedControlItem value="dm" label="DM" />
                    <SegmentedControlItem value="post" label="Post" />
                  </SegmentedControl>
                )}
              </HStack>

              <InstagramDmPreview
                accountName={me.user.name || activeAccount?.username || ''}
                username={activeAccount?.username ?? ''}
                accountType={activeAccount?.accountType ?? 'CREATOR'}
                profilePicUrl={activeAccount?.profilePicUrl ?? null}
                triggerType={triggerType}
                matchType={matchType}
                keywords={parsedKeywords}
                publicReplies={parsedReplies}
                dmText={dmText}
                btnTitle={btnTitle}
                btnUrl={btnUrl}
                requireFollowGate={requireFollowGate}
                isFreePlan={me.user.plan === 'free'}
                targetScope={targetScope}
                captureEmail={captureEmail}
                emailPrompt={emailPrompt}
                reminderEnabled={reminderEnabled}
                reminderDelayMinutes={reminderDelayMinutes}
                reminderText={reminderText}
                selectedMediaUrl={selectedMediaUrl}
                selectedMediaCaption={selectedMedia?.caption}
                view={previewTab}
                onViewChange={setPreviewTab}
              />

              <HStack gap={2} align="center" justify="center">
                {requireFollowGate ? (
                  <Lock size={14} strokeWidth={1.5} />
                ) : (
                  <Send size={14} strokeWidth={1.5} />
                )}
                <Text type="supporting" color="secondary">
                  {requireFollowGate
                    ? 'Tap Verify & Unlock inside the phone to test Follow-Gate'
                    : 'Replies automatically when matched'}
                </Text>
              </HStack>
            </VStack>
          </Grid>
        </Card>
      )}

      {sectionTab === 'leads' ? (
        <Card padding={6}>
          <VStack gap={4}>
            <HStack justify="between" align="center" wrap="wrap" gap={3}>
              <VStack gap={0.5}>
                <Heading level={2}>Captured Email Leads</Heading>
                <Text type="supporting" color="secondary" hasTabularNumbers>
                  {leadsData?.leads.length ?? 0} verified email{' '}
                  {(leadsData?.leads.length ?? 0) === 1 ? 'lead' : 'leads'} collected
                </Text>
              </VStack>
              <Button
                variant="secondary"
                size="sm"
                icon={<Download size={14} strokeWidth={1.5} />}
                label="Export CSV"
                isDisabled={!(leadsData?.leads.length ?? 0)}
                onClick={() => void handleExportLeadsCsv()}
              />
            </HStack>
            {leadsLoading ? (
              <Skeleton height={120} />
            ) : !(leadsData?.leads ?? []).length ? (
              <EmptyState
                title="No captured email leads yet"
                description='Select the "Freebie for Email" template above to collect fan emails automatically in DM.'
                actions={
                  <Button
                    variant="primary"
                    size="sm"
                    label="Use Freebie for Email"
                    onClick={() => applyTemplatePreset('email_freebie')}
                  />
                }
              />
            ) : (
              <List hasDividers density="balanced">
                {(leadsData?.leads ?? []).map((lead) => (
                  <ListItem
                    key={lead.id}
                    startContent={<Mail size={16} strokeWidth={1.5} />}
                    label={lead.email}
                    description={`${lead.username ? `@${lead.username} · ` : ''}${lead.ruleName} · ${new Date(lead.createdAt).toLocaleString()}`}
                  />
                ))}
              </List>
            )}
          </VStack>
        </Card>
      ) : rulesLoading ? (
        <Grid columns={{ minWidth: 320, max: 2 }} gap={4}>
          <Skeleton height={160} />
          <Skeleton height={160} index={1} />
        </Grid>
      ) : rulesError ? (
        <QueryError
          title="Unable to load automation rules"
          onRetry={() => void refetchRules()}
        />
      ) : !(rulesData?.rules ?? []).length ? (
        <Card padding={8}>
          <EmptyState
            title="No automation rules yet"
            description="Create a rule to reply to post comments, story reactions, or DM keywords."
            actions={
              <Button
                variant="primary"
                size="md"
                icon={<Plus size={16} strokeWidth={1.5} />}
                label="Create first rule"
                onClick={() => setShowBuilder(true)}
              />
            }
          />
        </Card>
      ) : (
        <Grid columns={{ minWidth: 320, max: 2 }} gap={4}>
          {(rulesData?.rules ?? []).map((rule) => (
            <Card key={rule.id} padding={5}>
              <VStack gap={4} height="100%" justify="between">
                <VStack gap={3}>
                  <HStack justify="between" align="start" gap={3}>
                    <VStack gap={1}>
                      <HStack gap={2} align="center">
                        <StatusDot
                          variant={rule.isEnabled ? 'success' : 'neutral'}
                          label={rule.isEnabled ? 'Enabled' : 'Paused'}
                        />
                        <Heading level={3}>{rule.name}</Heading>
                      </HStack>
                      <Text type="supporting" color="secondary">
                        {TRIGGER_LABELS[rule.triggerType]}
                      </Text>
                      <Text type="supporting" color="secondary">
                        {MATCH_LABELS[rule.matchType]}, {formatRuleTargetSummary(rule)}
                      </Text>
                    </VStack>
                    <Switch
                      label={`Toggle ${rule.name}`}
                      isLabelHidden
                      value={rule.isEnabled}
                      onChange={(checked) =>
                        toggleMutation.mutate({
                          id: rule.id,
                          isEnabled: checked,
                        })
                      }
                    />
                  </HStack>

                  {rule.keywords.length > 0 && (
                    <HStack gap={1.5} wrap="wrap">
                      {rule.keywords.map((kw) => (
                        <Token key={kw} label={kw} />
                      ))}
                    </HStack>
                  )}

                  <Text type="supporting" color="secondary" maxLines={2}>
                    {rule.dmText}
                  </Text>
                </VStack>

                <VStack gap={3}>
                  <Divider />
                  <HStack justify="between" align="center" gap={2} wrap="wrap">
                    <HStack gap={1.5} wrap="wrap">
                      {rule.captureEmail && (
                        <Badge
                          variant="info"
                          icon={<Mail size={12} strokeWidth={1.5} />}
                          label="Email capture"
                        />
                      )}
                      {rule.requireFollowGate && (
                        <Badge
                          variant="purple"
                          icon={<Lock size={12} strokeWidth={1.5} />}
                          label="Follow-Gate"
                        />
                      )}
                      {rule.reminderEnabled && (
                        <Badge
                          variant="neutral"
                          icon={<Clock size={12} strokeWidth={1.5} />}
                          label={`Reminder +${rule.reminderDelayMinutes}m`}
                        />
                      )}
                      {!rule.captureEmail && !rule.requireFollowGate && !rule.reminderEnabled && (
                        <Badge
                          variant="neutral"
                          icon={<Send size={12} strokeWidth={1.5} />}
                          label="Instant DM"
                        />
                      )}
                    </HStack>
                    <IconButton
                      variant="ghost"
                      size="sm"
                      label={`Delete ${rule.name}`}
                      icon={<Trash2 size={15} strokeWidth={1.5} />}
                      onClick={() => setDeleteTarget(rule)}
                    />
                  </HStack>
                </VStack>
              </VStack>
            </Card>
          ))}
        </Grid>
      )}

      <AlertDialog
        isOpen={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete automation rule"
        description={
          deleteTarget
            ? `Delete "${deleteTarget.name}"? Comments and story replies will stop triggering this message.`
            : ''
        }
        actionLabel="Delete rule"
        isActionLoading={deleteMutation.isPending}
        onAction={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
      />
    </VStack>
  );
}
