import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Calendar, CalendarDays, Eye, Pencil, Sparkles, Trash2 } from 'lucide-react';
import { Card } from '@astryxdesign/core/Card';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { Button } from '@astryxdesign/core/Button';
import { IconButton } from '@astryxdesign/core/IconButton';
import { TextArea } from '@astryxdesign/core/TextArea';
import { FileInput } from '@astryxdesign/core/FileInput';
import { DateTimeInput, type ISODateTimeString } from '@astryxdesign/core/DateTimeInput';
import { Selector } from '@astryxdesign/core/Selector';
import { Switch } from '@astryxdesign/core/Switch';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@astryxdesign/core/SegmentedControl';
import { Banner } from '@astryxdesign/core/Banner';
import { Badge } from '@astryxdesign/core/Badge';
import { Link } from '@astryxdesign/core/Link';
import { ProgressBar } from '@astryxdesign/core/ProgressBar';
import { StatusDot } from '@astryxdesign/core/StatusDot';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Skeleton } from '@astryxdesign/core/Skeleton';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Grid } from '@astryxdesign/core/Grid';
import { VStack } from '@astryxdesign/core/VStack';
import { HStack } from '@astryxdesign/core/HStack';
import { List, ListItem } from '@astryxdesign/core/List';
import { apiFetch, type AuthMeResponse } from '../lib/api';
import {
  canEditScheduledPost,
  formatPostKindLabel,
  formatSlideCountLabel,
  getScheduledStatusDotVariant,
  getScheduledStatusLabel,
  isVideoMediaUrl,
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  toLocalIsoDateTime,
  type ScheduledMediaType,
  type ScheduledPostItem,
} from '../lib/media';
import {
  CarouselSlideEditor,
  deleteUploadedKeysBestEffort,
  getCarouselSlideUrl,
  getCarouselValidationError,
  revokeCarouselSlideUrls,
  uploadCarouselSlides,
  type CarouselSlide,
} from '../components/CarouselSlideEditor';
import {
  EditScheduledPostDialog,
  type AttachableRuleOption,
} from '../components/EditScheduledPostDialog';
import { MediaThumb } from '../components/MediaThumb';
import { QueryError } from '../components/QueryError';
import {
  formatAspectRatioLabel,
  formatDuration,
  formatFileSize,
  getSchedulerMediaWarning,
  InstagramPostPreview,
  type InstagramGridItem,
  type InstagramMediaMeta,
  type InstagramPostPreviewView,
} from '../components/InstagramPostPreview';

interface IgMediaItem {
  id: string;
  caption?: string;
  media_type: 'IMAGE' | 'VIDEO' | 'CAROUSEL_ALBUM';
  media_url?: string;
  thumbnail_url?: string;
}

export function SchedulerPage({
  me,
  selectedAccountId,
}: {
  me: AuthMeResponse;
  selectedAccountId: string;
}) {
  const qc = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [mediaType, setMediaType] = useState<ScheduledMediaType>('REELS');
  const [caption, setCaption] = useState('');
  const [dateTime, setDateTime] = useState('');
  const [autoAttachRuleId, setAutoAttachRuleId] = useState('none');
  const [confirmRetargetRule, setConfirmRetargetRule] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState<string | null>(null);
  const [carouselSlides, setCarouselSlides] = useState<CarouselSlide[]>([]);
  const carouselSlidesRef = useRef<CarouselSlide[]>([]);
  carouselSlidesRef.current = carouselSlides;
  const [mediaMeta, setMediaMeta] = useState<InstagramMediaMeta | null>(null);
  const [previewView, setPreviewView] = useState<InstagramPostPreviewView>('reel');
  const [previewTarget, setPreviewTarget] = useState<ScheduledPostItem | null>(null);
  const [editTarget, setEditTarget] = useState<ScheduledPostItem | null>(null);
  const [queuePreviewView, setQueuePreviewView] =
    useState<InstagramPostPreviewView>('reel');

  useEffect(() => {
    return () => {
      revokeCarouselSlideUrls(carouselSlidesRef.current);
    };
  }, []);

  useEffect(() => {
    if (!file) {
      setFilePreviewUrl(null);
      setMediaMeta(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setFilePreviewUrl(url);
    setMediaMeta(null);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);

  useEffect(() => {
    setPreviewTarget(null);
    setEditTarget(null);
  }, [selectedAccountId]);

  useEffect(() => {
    const requestedDate = searchParams.get('date');
    if (requestedDate && /^\d{4}-\d{2}-\d{2}$/.test(requestedDate)) {
      const todayStr = toLocalIsoDateTime(Date.now()).slice(0, 10);
      if (requestedDate === todayStr) {
        setDateTime(toLocalIsoDateTime(Date.now() + 3600_000));
      } else {
        setDateTime(`${requestedDate}T12:00`);
      }
      searchParams.delete('date');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);
  const [statusState, setStatusState] = useState<{
    kind: 'info' | 'success' | 'error';
    text: string;
  } | null>(null);
  const [cancelTarget, setCancelTarget] = useState<ScheduledPostItem | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const { data: rulesData } = useQuery({
    queryKey: ['rules', selectedAccountId],
    queryFn: () =>
      apiFetch<{ rules: AttachableRuleOption[] }>(
        `/api/rules?igAccountId=${encodeURIComponent(selectedAccountId)}`,
      ),
    enabled: Boolean(selectedAccountId),
  });

  const { data: igMediaData, isLoading: igMediaLoading } = useQuery({
    queryKey: ['ig-media', selectedAccountId],
    queryFn: () =>
      apiFetch<{ media: IgMediaItem[] }>(
        `/api/ig/accounts/${encodeURIComponent(selectedAccountId)}/media`,
      ),
    enabled: Boolean(selectedAccountId),
    retry: 1,
  });

  const activeAccount = useMemo(
    () => me.igAccounts.find((a) => a.id === selectedAccountId) ?? null,
    [me.igAccounts, selectedAccountId],
  );

  const ruleNameById = useMemo(
    () => new Map((rulesData?.rules ?? []).map((r) => [r.id, r.name])),
    [rulesData?.rules],
  );
  const needsRetargetConfirm = useMemo(
    () =>
      Boolean(
        autoAttachRuleId !== 'none' &&
          (rulesData?.rules ?? []).find((r) => r.id === autoAttachRuleId)?.mediaId,
      ),
    [autoAttachRuleId, rulesData?.rules],
  );

  const igMediaById = useMemo(
    () => new Map((igMediaData?.media ?? []).map((m) => [m.id, m])),
    [igMediaData?.media],
  );

  const gridPosts = useMemo<InstagramGridItem[]>(
    () =>
      (igMediaData?.media ?? []).map((m) => ({
        id: m.id,
        mediaType: m.media_type,
        thumbnailUrl: m.thumbnail_url || m.media_url,
      })),
    [igMediaData?.media],
  );

  const composerScheduledMs = useMemo(() => {
    if (!dateTime) return null;
    const parsed = new Date(dateTime).getTime();
    return Number.isFinite(parsed) ? parsed : null;
  }, [dateTime]);

  const composerWarning = useMemo(
    () =>
      mediaType !== 'CAROUSEL' && file
        ? getSchedulerMediaWarning(mediaType, mediaMeta, file.size)
        : null,
    [file, mediaType, mediaMeta],
  );

  const composerMediaUrls = useMemo(
    () =>
      mediaType === 'CAROUSEL'
        ? carouselSlides.map(getCarouselSlideUrl)
        : filePreviewUrl
          ? [filePreviewUrl]
          : [],
    [mediaType, carouselSlides, filePreviewUrl],
  );

  const composerMediaKinds = useMemo<Array<'image' | 'video'>>(
    () =>
      mediaType === 'CAROUSEL'
        ? carouselSlides.map((s) => (s.isVideo ? 'video' : 'image'))
        : filePreviewUrl
          ? [mediaType === 'REELS' ? 'video' : 'image']
          : [],
    [mediaType, carouselSlides, filePreviewUrl],
  );

  const composerSpecs = useMemo(() => {
    if (mediaType === 'CAROUSEL') {
      return carouselSlides.length > 0
        ? `${formatSlideCountLabel(carouselSlides.length)} selected`
        : '';
    }
    if (!file) return '';
    const parts: string[] = [];
    if (mediaMeta && mediaMeta.width > 0 && mediaMeta.height > 0) {
      parts.push(`${mediaMeta.width} × ${mediaMeta.height}`);
      const ratioLabel = formatAspectRatioLabel(
        mediaMeta.width,
        mediaMeta.height,
      );
      if (ratioLabel) parts.push(ratioLabel);
      if (typeof mediaMeta.durationSec === 'number') {
        parts.push(formatDuration(mediaMeta.durationSec));
      }
    }
    const sizeLabel = formatFileSize(file.size);
    if (sizeLabel) parts.push(sizeLabel);
    return parts.join(' · ');
  }, [mediaType, carouselSlides.length, file, mediaMeta]);

  const previewSubtitle =
    previewView === 'grid'
      ? 'Profile grid placement'
      : previewView === 'reel'
        ? 'Live Instagram Reel view'
        : mediaType === 'CAROUSEL'
          ? 'Live Instagram Carousel view'
          : 'Live Instagram Feed view';

  const queuePreviewMediaUrls = useMemo(() => {
    if (!previewTarget) return [];
    const liveIg = previewTarget.igMediaId
      ? igMediaById.get(previewTarget.igMediaId)
      : undefined;
    if (previewTarget.status === 'published' && liveIg) {
      const liveUrl = liveIg.media_url || liveIg.thumbnail_url;
      return liveUrl ? [liveUrl] : [];
    }
    if (previewTarget.mediaUrls?.length) return previewTarget.mediaUrls;
    if (liveIg) {
      const liveUrl = liveIg.media_url || liveIg.thumbnail_url;
      return liveUrl ? [liveUrl] : [];
    }
    return [];
  }, [previewTarget, igMediaById]);

  const queuePreviewMediaKinds = useMemo<Array<'image' | 'video'> | undefined>(() => {
    if (!previewTarget || previewTarget.status === 'published') return undefined;
    if (!previewTarget.mediaUrls?.length) return undefined;
    return previewTarget.mediaUrls.map((u) =>
      isVideoMediaUrl(u, previewTarget.mediaType) ? 'video' : 'image',
    );
  }, [previewTarget]);

  const queuePreviewGridPosts = useMemo(
    () =>
      previewTarget?.igMediaId
        ? gridPosts.filter((item) => item.id !== previewTarget.igMediaId)
        : gridPosts,
    [gridPosts, previewTarget?.igMediaId],
  );

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['scheduler', selectedAccountId],
    queryFn: () =>
      apiFetch<{ posts: ScheduledPostItem[] }>(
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
      if (!dateTime) throw new Error('Choose a publish date and time');
      if (new Date(dateTime).getTime() <= Date.now()) {
        throw new Error('Choose a future publish date and time');
      }

      let r2Keys: string[] = [];
      let uploadedKeys: string[] = [];

      if (mediaType === 'CAROUSEL') {
        const validationErr = getCarouselValidationError(carouselSlides);
        if (validationErr) throw new Error(validationErr);
        const uploaded = await uploadCarouselSlides({
          igAccountId: selectedAccountId,
          slides: carouselSlides,
          onProgress: (text) => setStatusState({ kind: 'info', text }),
        });
        r2Keys = uploaded.r2Keys;
        uploadedKeys = uploaded.newlyUploadedKeys;
      } else {
        if (!file) throw new Error('Select an image or MP4 Reel file first');
        if (mediaType === 'IMAGE' && file.size > MAX_IMAGE_BYTES) {
          throw new Error("Image exceeds Instagram's 8 MB limit.");
        }

        setStatusState({ kind: 'info', text: 'Requesting upload URL' });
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

        setStatusState({ kind: 'info', text: 'Uploading media to storage' });
        const uploadController = new AbortController();
        const uploadTimer = setTimeout(() => uploadController.abort(), 600_000);
        let putRes: Response;
        try {
          putRes = await fetch(uploadUrl, {
            method: 'PUT',
            headers: { 'Content-Type': file.type },
            body: file,
            signal: uploadController.signal,
          });
        } finally {
          clearTimeout(uploadTimer);
        }
        if (!putRes.ok) throw new Error('Media upload failed');
        r2Keys = [r2Key];
        uploadedKeys = [r2Key];
      }

      setStatusState({ kind: 'info', text: 'Scheduling post' });
      try {
        await apiFetch('/api/scheduler', {
          method: 'POST',
          body: JSON.stringify({
            igAccountId: selectedAccountId,
            mediaType,
            r2Keys,
            caption,
            scheduledAt: new Date(dateTime).getTime(),
            ...(autoAttachRuleId && autoAttachRuleId !== 'none'
              ? {
                  autoAttachRuleId,
                  ...(needsRetargetConfirm && confirmRetargetRule
                    ? { confirmRetargetRule: true }
                    : {}),
                }
              : {}),
          }),
        });
      } catch (err) {
        // Clean up orphaned temporary upload objects if creating the post fails.
        await deleteUploadedKeysBestEffort(uploadedKeys);
        throw err;
      }
    },
    onSuccess: () => {
      setStatusState({
        kind: 'success',
        text: 'Post scheduled. Uploaded media is deleted after publishing.',
      });
      setFile(null);
      revokeCarouselSlideUrls(carouselSlides);
      setCarouselSlides([]);
      setCaption('');
      setAutoAttachRuleId('none');
      setConfirmRetargetRule(false);
      void qc.invalidateQueries({ queryKey: ['scheduler', selectedAccountId] });
      void qc.invalidateQueries({ queryKey: ['rules', selectedAccountId] });
      void qc.invalidateQueries({ queryKey: ['auth-me'] });
    },
    onError: (err) => {
      setStatusState({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Failed to schedule post',
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/scheduler/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setDeleteError(null);
      setCancelTarget(null);
      void qc.invalidateQueries({ queryKey: ['scheduler', selectedAccountId] });
      void qc.invalidateQueries({ queryKey: ['rules', selectedAccountId] });
    },
    onError: (err) => {
      setDeleteError(
        err instanceof Error ? err.message : 'Could not cancel scheduled post',
      );
    },
  });

  if (!selectedAccountId) {
    return (
      <Card padding={8}>
        <EmptyState
          title="No Instagram account selected"
          description="Connect an Instagram Creator or Business account to schedule Reels and feed posts."
        />
      </Card>
    );
  }

  return (
    <VStack gap={6}>
      <HStack justify="between" align="center" wrap="wrap" gap={4}>
        <VStack gap={1}>
          <Heading level={1}>Scheduler</Heading>
          <Text type="supporting" color="secondary" hasTabularNumbers>
            {me.user.plan === 'free'
              ? `${me.monthlyUsage.postsScheduled} of 15 free scheduled posts used this month`
              : 'Unlimited scheduled Reels and feed posts'}
          </Text>
        </VStack>
        <Button
          variant="secondary"
          size="md"
          icon={<CalendarDays size={16} strokeWidth={1.5} />}
          label="Content Calendar"
          href="/calendar"
        />
      </HStack>

      <Card padding={6}>
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_324px] gap-6 items-start">
          <VStack gap={5}>
            <HStack gap={2} align="center">
              <Calendar size={18} strokeWidth={1.5} />
              <Heading level={2}>New scheduled post</Heading>
            </HStack>

            <Grid columns={{ minWidth: 280, max: 2 }} gap={4}>
              <VStack gap={2}>
                <Text type="label" weight="medium">
                  Media format
                </Text>
                <SegmentedControl
                  label="Media format"
                  layout="fill"
                  value={mediaType}
                  onChange={(val) => {
                    const nextType = val as ScheduledMediaType;
                    setMediaType(nextType);
                    setFile(null);
                    setMediaMeta(null);
                    if (nextType !== 'CAROUSEL') {
                      revokeCarouselSlideUrls(carouselSlides);
                      setCarouselSlides([]);
                    }
                    setStatusState(null);
                    setPreviewView((curr) =>
                      curr === 'grid'
                        ? 'grid'
                        : nextType === 'REELS'
                          ? 'reel'
                          : 'feed',
                    );
                  }}
                >
                  <SegmentedControlItem value="REELS" label="Reel" />
                  <SegmentedControlItem value="IMAGE" label="Image" />
                  <SegmentedControlItem value="CAROUSEL" label="Carousel" />
                </SegmentedControl>
              </VStack>

              <DateTimeInput
                label="Publish date and time"
                description="Local timezone — pick a date and choose or type a time"
                isRequired
                hasClear
                presentation="adaptive-bottom-sheet"
                timeOptionInterval={15}
                placeholder="Pick date"
                timePlaceholder="Pick time"
                min={toLocalIsoDateTime(Date.now() - 60_000)}
                value={(dateTime || undefined) as ISODateTimeString | undefined}
                onChange={(val) => setDateTime(val ?? '')}
                width="100%"
              />
            </Grid>

            {mediaType === 'CAROUSEL' ? (
              <CarouselSlideEditor
                slides={carouselSlides}
                onChange={setCarouselSlides}
                isDisabled={scheduleMutation.isPending}
                onError={(msg) =>
                  setStatusState(msg ? { kind: 'error', text: msg } : null)
                }
              />
            ) : (
              <FileInput
                label="Media file"
                description={
                  mediaType === 'REELS'
                    ? 'MP4 or MOV video file for Instagram Reels (up to 100 MB)'
                    : 'JPG, PNG, or WebP image for feed post (up to 8 MB)'
                }
                mode="dropzone"
                accept={
                  mediaType === 'REELS'
                    ? 'video/mp4,video/quicktime'
                    : 'image/jpeg,image/png,image/webp'
                }
                maxSize={mediaType === 'REELS' ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES}
                value={file}
                onChange={(nextFile) => {
                  const selected = Array.isArray(nextFile) ? nextFile[0] ?? null : nextFile;
                  setFile(selected);
                }}
                width="100%"
              />
            )}

            <TextArea
              label="Caption and hashtags"
              description={`${caption.length} / 2,200 characters`}
              placeholder="Write your caption and the trigger keyword for comments"
              rows={4}
              value={caption}
              onChange={(val) => setCaption(val.slice(0, 2200))}
              width="100%"
            />

            <Selector
              label="Auto-attach DM rule (optional)"
              description="Automatically binds this comment automation rule the moment the post publishes"
              value={autoAttachRuleId}
              onChange={(val) => {
                setAutoAttachRuleId(val || 'none');
                setConfirmRetargetRule(false);
              }}
              options={[
                { value: 'none', label: 'None' },
                ...(rulesData?.rules ?? [])
                  .filter((r) => r.triggerType === 'comment')
                  .map((r) => ({
                    value: r.id,
                    label: r.scheduledPostId
                      ? `${r.name} (linked to scheduled post)`
                      : r.mediaId
                        ? `${r.name} (linked to live post)`
                        : r.name,
                  })),
              ]}
              width="100%"
            />

            {needsRetargetConfirm && (
              <Switch
                label="Confirm moving this live rule from its published Instagram post to this scheduled post"
                value={confirmRetargetRule}
                onChange={setConfirmRetargetRule}
              />
            )}

            {statusState && (
              <Banner
                status={statusState.kind}
                role={statusState.kind === 'error' ? 'alert' : undefined}
                title={
                  statusState.kind === 'error'
                    ? 'Scheduling failed'
                    : statusState.kind === 'success'
                      ? 'Post scheduled'
                      : 'Uploading media'
                }
                description={statusState.text}
              />
            )}

            {scheduleMutation.isPending && (
              <ProgressBar
                label="Uploading media"
                isLabelHidden
                isIndeterminate
                variant="accent"
              />
            )}

            <HStack>
              <Button
                variant="primary"
                size="md"
                isLoading={scheduleMutation.isPending}
                isDisabled={needsRetargetConfirm && !confirmRetargetRule}
                label="Schedule post"
                onClick={() => scheduleMutation.mutate()}
              />
            </HStack>
          </VStack>

          <VStack gap={3} align="center" className="self-start xl:sticky xl:top-6">
            <VStack gap={2} width="100%" maxWidth={312}>
              <HStack justify="between" align="center" width="100%">
                <VStack gap={0.5}>
                  <Text type="label" weight="medium">
                    iPhone preview
                  </Text>
                  <Text type="supporting" color="secondary">
                    {previewSubtitle}
                  </Text>
                </VStack>
              </HStack>

              <SegmentedControl
                label="Instagram preview mode"
                size="sm"
                layout="fill"
                value={
                  previewView === 'reel' && mediaType !== 'REELS'
                    ? 'feed'
                    : previewView
                }
                onChange={(val) =>
                  setPreviewView(val as InstagramPostPreviewView)
                }
              >
                {mediaType === 'REELS' && (
                  <SegmentedControlItem value="reel" label="Reel" />
                )}
                <SegmentedControlItem value="feed" label="Feed" />
                <SegmentedControlItem value="grid" label="Grid" />
              </SegmentedControl>
            </VStack>

            <InstagramPostPreview
              username={activeAccount?.username ?? ''}
              accountName={me.user.name || activeAccount?.username || ''}
              profilePicUrl={activeAccount?.profilePicUrl ?? null}
              mediaType={mediaType}
              mediaUrls={composerMediaUrls}
              mediaKinds={composerMediaKinds}
              fileName={mediaType === 'CAROUSEL' ? undefined : file?.name}
              fileSizeBytes={mediaType === 'CAROUSEL' ? undefined : file?.size}
              caption={caption}
              scheduledAtMs={composerScheduledMs}
              autoAttachRuleName={
                autoAttachRuleId !== 'none'
                  ? ruleNameById.get(autoAttachRuleId) ?? null
                  : null
              }
              view={previewView}
              onViewChange={setPreviewView}
              existingGridPosts={gridPosts}
              isGridLoading={igMediaLoading}
              onMediaMeta={setMediaMeta}
            />

            {composerSpecs && (
              <Text
                type="supporting"
                color="secondary"
                hasTabularNumbers
                justify="center"
              >
                {composerSpecs}
              </Text>
            )}

            {composerWarning && (
              <div className="w-full max-w-[312px]">
                <Banner
                  status="warning"
                  title="Media check"
                  description={composerWarning}
                />
              </div>
            )}
          </VStack>
        </div>
      </Card>

      <Card padding={5}>
        <VStack gap={4}>
          <Heading level={2}>Publishing queue</Heading>

          {isLoading ? (
            <VStack gap={3}>
              <Skeleton height={56} />
              <Skeleton height={56} index={1} />
            </VStack>
          ) : isError ? (
            <QueryError
              title="Unable to load scheduled posts"
              onRetry={() => void refetch()}
            />
          ) : !(data?.posts ?? []).length ? (
            <EmptyState
              isCompact
              title="No scheduled posts"
              description="Upload a Reel or feed image above to queue it for publishing."
            />
          ) : (
            <List hasDividers density="balanced">
              {(data?.posts ?? []).map((post) => {
                const formattedWhen = new Date(post.scheduledAt).toLocaleString(
                  undefined,
                  { dateStyle: 'medium', timeStyle: 'short' },
                );
                const postKindLabel = formatPostKindLabel(post.mediaType);
                const statusLabel = getScheduledStatusLabel(post.status);
                const previewLabel = `Preview ${postKindLabel} scheduled for ${formattedWhen}`;
                const editLabel =
                  post.status === 'failed'
                    ? `Edit and reschedule ${postKindLabel} from ${formattedWhen}`
                    : `Edit ${postKindLabel} scheduled for ${formattedWhen}`;
                const cancelLabel = post.caption
                  ? `Cancel ${postKindLabel} scheduled for ${formattedWhen}: ${post.caption.slice(0, 30)}`
                  : `Cancel ${postKindLabel} scheduled for ${formattedWhen}`;
                const liveIg = post.igMediaId
                  ? igMediaById.get(post.igMediaId)
                  : undefined;
                const thumbUrl =
                  post.status === 'published'
                    ? liveIg?.thumbnail_url || liveIg?.media_url
                    : post.mediaUrls?.[0];
                return (
                  <ListItem
                    key={post.id}
                    startContent={
                      <HStack gap={2} align="center">
                        <StatusDot
                          variant={getScheduledStatusDotVariant(post.status)}
                          label={statusLabel}
                        />
                        <MediaThumb
                          src={thumbUrl}
                          mediaType={post.mediaType}
                          sizeClassName="h-10 w-10"
                        />
                      </HStack>
                    }
                    label={
                      <HStack gap={2} align="center" wrap="wrap">
                        <Text weight="medium">{postKindLabel}</Text>
                        {post.mediaType === 'CAROUSEL' &&
                          (post.slideCount ?? post.mediaUrls?.length ?? 0) > 0 && (
                            <Badge
                              variant="neutral"
                              label={formatSlideCountLabel(
                                post.slideCount ?? post.mediaUrls?.length,
                              )}
                            />
                          )}
                        <Text type="supporting" color="secondary">
                          {statusLabel}
                        </Text>
                        {post.linkedRules.map((lr) => (
                          <Link
                            key={lr.id}
                            href={`/automations?edit=${encodeURIComponent(lr.id)}`}
                          >
                            <Badge
                              variant={lr.isEnabled ? 'purple' : 'neutral'}
                              icon={<Sparkles size={11} strokeWidth={1.5} />}
                              label={
                                lr.isEnabled
                                  ? `Auto-DM: ${lr.name}`
                                  : `Auto-DM: ${lr.name} (paused)`
                              }
                            />
                          </Link>
                        ))}
                      </HStack>
                    }
                    description={
                      <VStack gap={0.5}>
                        <Text type="supporting" color="secondary" hasTabularNumbers>
                          {formattedWhen}
                        </Text>
                        {post.caption && (
                          <Text type="supporting" color="secondary" maxLines={1}>
                            {post.caption}
                          </Text>
                        )}
                        {post.errorMessage && (
                          <Text type="supporting" color="secondary" maxLines={2}>
                            {post.errorMessage}
                          </Text>
                        )}
                      </VStack>
                    }
                    endContent={
                      <HStack gap={1} align="center">
                        <IconButton
                          variant="ghost"
                          size="sm"
                          label={previewLabel}
                          icon={<Eye size={15} strokeWidth={1.5} />}
                          onClick={() => {
                            setQueuePreviewView(
                              post.mediaType === 'REELS' ? 'reel' : 'feed',
                            );
                            setPreviewTarget(post);
                          }}
                        />
                        {(post.status === 'scheduled' ||
                          post.status === 'publishing' ||
                          post.status === 'draft') &&
                          post.linkedRules.length === 0 && (
                            <IconButton
                              variant="ghost"
                              size="sm"
                              label={`Create automation for ${postKindLabel} scheduled for ${formattedWhen}`}
                              icon={<Sparkles size={15} strokeWidth={1.5} />}
                              href={`/automations?new=1&scheduledPostId=${encodeURIComponent(post.id)}`}
                            />
                          )}
                        {canEditScheduledPost(post.status) && (
                          <IconButton
                            variant="ghost"
                            size="sm"
                            label={editLabel}
                            icon={<Pencil size={15} strokeWidth={1.5} />}
                            onClick={() => setEditTarget(post)}
                          />
                        )}
                        {canEditScheduledPost(post.status) && (
                          <IconButton
                            variant="ghost"
                            size="sm"
                            label={cancelLabel}
                            icon={<Trash2 size={15} strokeWidth={1.5} />}
                            onClick={() => {
                              setDeleteError(null);
                              setCancelTarget(post);
                            }}
                          />
                        )}
                      </HStack>
                    }
                  />
                );
              })}
            </List>
          )}
        </VStack>
      </Card>

      <Dialog
        isOpen={Boolean(previewTarget)}
        onOpenChange={(open) => {
          if (!open) setPreviewTarget(null);
        }}
        purpose="info"
        width={420}
        maxHeight="92dvh"
        padding={5}
      >
        {previewTarget && (
          <VStack gap={4} align="center">
            <DialogHeader
              title="Instagram preview"
              subtitle={`${formatPostKindLabel(previewTarget.mediaType)} · ${getScheduledStatusLabel(previewTarget.status)} · ${new Date(
                previewTarget.scheduledAt,
              ).toLocaleString(undefined, {
                dateStyle: 'medium',
                timeStyle: 'short',
              })}`}
              onOpenChange={(open) => {
                if (!open) setPreviewTarget(null);
              }}
            />

            <VStack gap={3} align="center" width="100%">
              <SegmentedControl
                label="Queued post preview mode"
                size="sm"
                layout="fill"
                value={
                  queuePreviewView === 'reel' &&
                  previewTarget.mediaType !== 'REELS'
                    ? 'feed'
                    : queuePreviewView
                }
                onChange={(val) =>
                  setQueuePreviewView(val as InstagramPostPreviewView)
                }
              >
                {previewTarget.mediaType === 'REELS' && (
                  <SegmentedControlItem value="reel" label="Reel" />
                )}
                <SegmentedControlItem value="feed" label="Feed" />
                <SegmentedControlItem value="grid" label="Grid" />
              </SegmentedControl>

              <InstagramPostPreview
                username={activeAccount?.username ?? ''}
                accountName={me.user.name || activeAccount?.username || ''}
                profilePicUrl={activeAccount?.profilePicUrl ?? null}
                mediaType={previewTarget.mediaType}
                mediaUrls={queuePreviewMediaUrls}
                mediaKinds={queuePreviewMediaKinds}
                caption={previewTarget.caption}
                scheduledAtMs={previewTarget.scheduledAt}
                status={previewTarget.status}
                autoAttachRuleName={
                  previewTarget.autoAttachRuleId
                    ? ruleNameById.get(previewTarget.autoAttachRuleId) ?? null
                    : null
                }
                view={queuePreviewView}
                onViewChange={setQueuePreviewView}
                existingGridPosts={queuePreviewGridPosts}
                isGridLoading={igMediaLoading}
              />

              {previewTarget.status === 'failed' && previewTarget.errorMessage && (
                <Text type="supporting" color="secondary" justify="center">
                  {previewTarget.errorMessage}
                </Text>
              )}
            </VStack>
          </VStack>
        )}
      </Dialog>

      <Dialog
        isOpen={Boolean(cancelTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteError(null);
            setCancelTarget(null);
          }
        }}
        purpose="info"
        padding={6}
      >
        <VStack gap={4}>
          <DialogHeader
            title="Cancel scheduled post"
            subtitle={
              cancelTarget
                ? `${cancelTarget.mediaType === 'REELS' ? 'Instagram Reel' : 'Feed Image'} · ${new Date(
                    cancelTarget.scheduledAt,
                  ).toLocaleString(undefined, {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}`
                : undefined
            }
            onOpenChange={(open) => {
              if (!open) {
                setDeleteError(null);
                setCancelTarget(null);
              }
            }}
          />
          <VStack gap={3}>
            {cancelTarget?.caption && (
              <Text type="supporting" color="secondary" maxLines={2}>
                “{cancelTarget.caption}”
              </Text>
            )}
            <Text type="body">
              Remove this post from your publishing queue? Uploaded media will be
              deleted and will no longer publish.
            </Text>
            {cancelTarget && cancelTarget.linkedRules.length > 0 && (
              <Banner
                status="warning"
                title="Linked automations will be paused"
                description={`${cancelTarget.linkedRules.map((lr) => lr.name).join(', ')} will be unlinked from this post and paused until you choose a new target.`}
              />
            )}
            {deleteError && (
              <Banner
                status="error"
                role="alert"
                title="Could not cancel post"
                description={deleteError}
              />
            )}
          </VStack>
          <HStack gap={3} justify="end">
            <Button
              variant="ghost"
              size="md"
              label="Keep post"
              isDisabled={deleteMutation.isPending}
              onClick={() => {
                setDeleteError(null);
                setCancelTarget(null);
              }}
            />
            <Button
              variant="destructive"
              size="md"
              label="Cancel post"
              isLoading={deleteMutation.isPending}
              onClick={() => {
                if (cancelTarget) deleteMutation.mutate(cancelTarget.id);
              }}
            />
          </HStack>
        </VStack>
      </Dialog>

      <EditScheduledPostDialog
        post={editTarget}
        me={me}
        selectedAccountId={selectedAccountId}
        rules={rulesData?.rules ?? []}
        gridPosts={gridPosts}
        isGridLoading={igMediaLoading}
        onClose={() => setEditTarget(null)}
        onSaved={(updated) => {
          setStatusState({
            kind: 'success',
            text:
              updated.status === 'scheduled' && editTarget?.status === 'failed'
                ? 'Post updated and rescheduled in your queue.'
                : 'Scheduled post updated.',
          });
        }}
      />
    </VStack>
  );
}
