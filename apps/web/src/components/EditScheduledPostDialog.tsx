import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Sparkles } from 'lucide-react';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { VStack } from '@astryxdesign/core/VStack';
import { HStack } from '@astryxdesign/core/HStack';
import { Grid } from '@astryxdesign/core/Grid';
import { Text } from '@astryxdesign/core/Text';
import { Button } from '@astryxdesign/core/Button';
import { Badge } from '@astryxdesign/core/Badge';
import { Banner } from '@astryxdesign/core/Banner';
import { TextArea } from '@astryxdesign/core/TextArea';
import { FileInput } from '@astryxdesign/core/FileInput';
import { DateTimeInput, type ISODateTimeString } from '@astryxdesign/core/DateTimeInput';
import { Selector } from '@astryxdesign/core/Selector';
import { Switch } from '@astryxdesign/core/Switch';
import { ProgressBar } from '@astryxdesign/core/ProgressBar';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@astryxdesign/core/SegmentedControl';
import { Link } from '@astryxdesign/core/Link';
import { useAnnounce } from '@astryxdesign/core/hooks';
import { apiFetch, type AuthMeResponse } from '../lib/api';
import {
  formatPostKindLabel,
  formatSlideCountLabel,
  getScheduledStatusBadgeVariant,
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
} from './CarouselSlideEditor';
import {
  formatAspectRatioLabel,
  formatDuration,
  formatFileSize,
  getSchedulerMediaWarning,
  InstagramPostPreview,
  type InstagramGridItem,
  type InstagramMediaMeta,
  type InstagramPostPreviewView,
} from './InstagramPostPreview';

export interface AttachableRuleOption {
  id: string;
  name: string;
  triggerType: 'comment' | 'story_reply' | 'dm_keyword';
  scheduledPostId?: string | null;
  mediaId?: string | null;
  mediaCaptionPreview?: string | null;
}

interface EditScheduledPostDialogProps {
  post: ScheduledPostItem | null;
  me: AuthMeResponse;
  selectedAccountId: string;
  rules: AttachableRuleOption[];
  gridPosts?: InstagramGridItem[];
  isGridLoading?: boolean;
  onClose: () => void;
  onSaved?: (updated: ScheduledPostItem) => void;
}

export function EditScheduledPostDialog({
  post,
  me,
  selectedAccountId,
  rules,
  gridPosts = [],
  isGridLoading = false,
  onClose,
  onSaved,
}: EditScheduledPostDialogProps) {
  const qc = useQueryClient();
  const announce = useAnnounce();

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
  const [statusState, setStatusState] = useState<{
    kind: 'info' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    return () => {
      revokeCarouselSlideUrls(carouselSlidesRef.current);
    };
  }, []);

  useEffect(() => {
    if (!post) {
      revokeCarouselSlideUrls(carouselSlidesRef.current);
      setCarouselSlides([]);
      return;
    }
    revokeCarouselSlideUrls(carouselSlidesRef.current);
    setMediaType(post.mediaType);
    setCaption(post.caption);
    const shouldSuggestFuture =
      post.status === 'failed' && post.scheduledAt <= Date.now();
    setDateTime(
      toLocalIsoDateTime(
        shouldSuggestFuture ? Date.now() + 3600_000 : post.scheduledAt,
      ),
    );
    setAutoAttachRuleId(post.autoAttachRuleId ?? 'none');
    setConfirmRetargetRule(false);
    setFile(null);
    if (
      post.mediaType === 'CAROUSEL' &&
      post.r2Keys?.length &&
      post.mediaUrls?.length
    ) {
      setCarouselSlides(
        post.r2Keys
          .map((r2Key, idx) => {
            const url = post.mediaUrls?.[idx];
            if (!url) return null;
            return {
              kind: 'existing' as const,
              id: `existing_${r2Key}`,
              r2Key,
              url,
              isVideo: isVideoMediaUrl(url, 'CAROUSEL'),
              meta: null,
            };
          })
          .filter((s): s is NonNullable<typeof s> => Boolean(s)),
      );
    } else {
      setCarouselSlides([]);
    }
    setMediaMeta(null);
    setPreviewView(post.mediaType === 'REELS' ? 'reel' : 'feed');
    setStatusState(null);
  }, [post?.id, post?.updatedAt]);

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

  const activeAccount = useMemo(
    () => me.igAccounts.find((a) => a.id === selectedAccountId) ?? null,
    [me.igAccounts, selectedAccountId],
  );

  const commentRules = useMemo(
    () => rules.filter((r) => r.triggerType === 'comment'),
    [rules],
  );

  const ruleNameById = useMemo(
    () => new Map(rules.map((r) => [r.id, r.name])),
    [rules],
  );

  const formatChanged = Boolean(post && mediaType !== post.mediaType);
  const carouselValidationError =
    mediaType === 'CAROUSEL'
      ? getCarouselValidationError(carouselSlides)
      : null;
  const needsReplacementFile = Boolean(
    post && mediaType !== 'CAROUSEL' && (!post.hasMedia || formatChanged),
  );
  const missingRequiredFile = Boolean(
    post &&
      (mediaType === 'CAROUSEL'
        ? Boolean(carouselValidationError)
        : (!post.hasMedia && !file) || (formatChanged && !file)),
  );

  const parsedScheduledMs = useMemo(() => {
    if (!dateTime) return null;
    const parsed = new Date(dateTime).getTime();
    return Number.isFinite(parsed) ? parsed : null;
  }, [dateTime]);

  const dateTimeChanged = Boolean(
    post &&
      parsedScheduledMs !== null &&
      parsedScheduledMs !== post.scheduledAt,
  );

  const scheduledMustBeFuture = Boolean(
    post &&
      (post.status === 'failed' ||
        post.status === 'draft' ||
        dateTimeChanged),
  );

  const isScheduledInPast = Boolean(
    scheduledMustBeFuture &&
      (parsedScheduledMs === null || parsedScheduledMs <= Date.now()),
  );

  const previewMediaUrls = useMemo(() => {
    if (mediaType === 'CAROUSEL') {
      return carouselSlides.map(getCarouselSlideUrl);
    }
    if (filePreviewUrl) return [filePreviewUrl];
    if (formatChanged) return [];
    return post?.mediaUrls ?? [];
  }, [mediaType, carouselSlides, filePreviewUrl, formatChanged, post?.mediaUrls]);

  const previewMediaKinds = useMemo<Array<'image' | 'video'>>(() => {
    if (mediaType === 'CAROUSEL') {
      return carouselSlides.map((s) => (s.isVideo ? 'video' : 'image'));
    }
    if (filePreviewUrl) {
      return [mediaType === 'REELS' ? 'video' : 'image'];
    }
    return (post?.mediaUrls ?? []).map((u) =>
      isVideoMediaUrl(u, mediaType) ? 'video' : 'image',
    );
  }, [mediaType, carouselSlides, filePreviewUrl, post?.mediaUrls]);

  const composerWarning = useMemo(
    () =>
      mediaType !== 'CAROUSEL' && file
        ? getSchedulerMediaWarning(mediaType, mediaMeta, file.size)
        : null,
    [file, mediaType, mediaMeta],
  );

  const composerSpecs = useMemo(() => {
    if (mediaType === 'CAROUSEL') {
      return carouselSlides.length > 0
        ? formatSlideCountLabel(carouselSlides.length)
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
  }, [file, mediaMeta]);

  const isDetachingPrimaryRule = Boolean(
    post?.autoAttachRuleId &&
      autoAttachRuleId !== post.autoAttachRuleId,
  );
  const selectedRuleForAttach = useMemo(
    () => commentRules.find((r) => r.id === autoAttachRuleId) ?? null,
    [commentRules, autoAttachRuleId],
  );
  const needsRetargetConfirm = Boolean(
    post &&
      autoAttachRuleId !== (post.autoAttachRuleId ?? 'none') &&
      selectedRuleForAttach?.mediaId,
  );

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!post) throw new Error('No post selected');
      if (!parsedScheduledMs) {
        throw new Error('Choose a valid publish date and time');
      }
      if (scheduledMustBeFuture && parsedScheduledMs <= Date.now()) {
        throw new Error('Choose a future publish date and time');
      }
      if (missingRequiredFile) {
        throw new Error(
          mediaType === 'CAROUSEL'
            ? carouselValidationError ?? 'Add 2–10 carousel slides.'
            : !post.hasMedia
              ? 'Upload a media file before rescheduling this post.'
              : 'Upload a matching file for the new media format.',
        );
      }

      let nextR2Keys: string[] | undefined;
      let uploadedKeys: string[] = [];

      if (mediaType === 'CAROUSEL') {
        const uploaded = await uploadCarouselSlides({
          igAccountId: selectedAccountId,
          slides: carouselSlides,
          onProgress: (text) => setStatusState({ kind: 'info', text }),
        });
        uploadedKeys = uploaded.newlyUploadedKeys;
        const existingKeys = post.r2Keys ?? [];
        const orderChanged =
          uploaded.r2Keys.length !== existingKeys.length ||
          uploaded.r2Keys.some((k, idx) => k !== existingKeys[idx]);
        if (orderChanged || formatChanged) {
          nextR2Keys = uploaded.r2Keys;
        }
      } else if (file) {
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

        setStatusState({ kind: 'info', text: 'Uploading replacement media' });
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 600_000);
        let putRes: Response;
        try {
          putRes = await fetch(uploadUrl, {
            method: 'PUT',
            headers: { 'Content-Type': file.type },
            body: file,
            signal: controller.signal,
          });
        } finally {
          clearTimeout(timer);
        }
        if (!putRes.ok) throw new Error('Media upload failed');
        nextR2Keys = [r2Key];
        uploadedKeys = [r2Key];
      }

      const nextRuleId =
        autoAttachRuleId === 'none' ? null : autoAttachRuleId;
      const body: Record<string, unknown> = {
        mediaType,
        caption,
        ...(nextR2Keys ? { r2Keys: nextR2Keys } : {}),
        ...(post.status === 'failed' || parsedScheduledMs !== post.scheduledAt
          ? { scheduledAt: parsedScheduledMs }
          : {}),
        ...(post.status === 'failed' ? { status: 'scheduled' } : {}),
        ...(nextRuleId !== (post.autoAttachRuleId ?? null)
          ? {
              autoAttachRuleId: nextRuleId,
              ...(needsRetargetConfirm && confirmRetargetRule
                ? { confirmRetargetRule: true }
                : {}),
            }
          : {}),
      };

      setStatusState({
        kind: 'info',
        text:
          post.status === 'failed'
            ? 'Rescheduling post'
            : 'Saving changes',
      });

      try {
        const res = await apiFetch<{ post: ScheduledPostItem }>(
          `/api/scheduler/${post.id}`,
          {
            method: 'PATCH',
            body: JSON.stringify(body),
          },
        );
        return res.post;
      } catch (err) {
        await deleteUploadedKeysBestEffort(uploadedKeys);
        throw err;
      }
    },
    onSuccess: (updated) => {
      setStatusState(null);
      announce(
        post?.status === 'failed'
          ? 'Post rescheduled and queued.'
          : 'Scheduled post updated.',
      );
      void qc.invalidateQueries({ queryKey: ['scheduler', selectedAccountId] });
      void qc.invalidateQueries({ queryKey: ['rules', selectedAccountId] });
      void qc.invalidateQueries({ queryKey: ['auth-me'] });
      onSaved?.(updated);
      onClose();
    },
    onError: (err) => {
      setStatusState({
        kind: 'error',
        text:
          err instanceof Error ? err.message : 'Could not update scheduled post',
      });
    },
  });

  const acceptTypes =
    mediaType === 'REELS'
      ? 'video/mp4,video/quicktime'
      : 'image/jpeg,image/png,image/webp';

  const ruleOptions = useMemo(
    () => [
      { value: 'none', label: 'None' },
      ...commentRules.map((r) => {
        let label = r.name;
        if (post && r.scheduledPostId === post.id) {
          label = `${r.name} (linked here)`;
        } else if (r.scheduledPostId) {
          label = `${r.name} (linked to another scheduled post)`;
        } else if (r.mediaId) {
          label = `${r.name} (linked to live post)`;
        }
        return { value: r.id, label };
      }),
    ],
    [commentRules, post],
  );

  return (
    <Dialog
      isOpen={Boolean(post)}
      onOpenChange={(open) => {
        if (!open && !saveMutation.isPending) onClose();
      }}
      purpose="info"
      width={880}
      maxHeight="92dvh"
      padding={6}
    >
      {post && (
        <VStack gap={5}>
          <DialogHeader
            title={
              post.status === 'failed'
                ? 'Edit & reschedule post'
                : 'Edit scheduled post'
            }
            subtitle={`${formatPostKindLabel(post.mediaType)} · ${getScheduledStatusLabel(post.status)}`}
            onOpenChange={(open) => {
              if (!open && !saveMutation.isPending) onClose();
            }}
          />

          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-6 items-start">
            <VStack gap={4}>
              {post.status === 'failed' && (
                <Banner
                  status="warning"
                  title="Previous publish failed"
                  description={
                    post.errorMessage
                      ? `${post.errorMessage} Fix any details below and choose a future time to retry (does not use extra monthly quota).`
                      : 'Choose a future publish time below to retry without using extra monthly quota.'
                  }
                />
              )}

              {!post.hasMedia && (
                <Banner
                  status="warning"
                  title="Media file expired"
                  description="Upload a replacement video or image file before rescheduling this post."
                />
              )}

              <Grid columns={{ minWidth: 220, max: 2 }} gap={4}>
                <VStack gap={2}>
                  <Text type="label" weight="medium">
                    Media format
                  </Text>
                  <SegmentedControl
                    label="Edit media format"
                    layout="fill"
                    value={mediaType}
                    onChange={(val) => {
                      const next = val as ScheduledMediaType;
                      setMediaType(next);
                      setFile(null);
                      setMediaMeta(null);
                      setStatusState(null);
                      if (next === 'CAROUSEL') {
                        if (carouselSlides.length === 0 && post) {
                          if (
                            post.r2Keys?.length &&
                            post.mediaUrls?.length &&
                            post.hasMedia
                          ) {
                            setCarouselSlides(
                              post.r2Keys
                                .map((r2Key, idx) => {
                                  const url = post.mediaUrls?.[idx];
                                  if (!url) return null;
                                  return {
                                    kind: 'existing' as const,
                                    id: `existing_${r2Key}`,
                                    r2Key,
                                    url,
                                    isVideo: isVideoMediaUrl(url, post.mediaType),
                                    meta: null,
                                  };
                                })
                                .filter((s): s is NonNullable<typeof s> => Boolean(s)),
                            );
                          }
                        }
                      } else {
                        revokeCarouselSlideUrls(carouselSlides);
                        setCarouselSlides([]);
                      }
                      setPreviewView((curr) =>
                        curr === 'grid'
                          ? 'grid'
                          : next === 'REELS'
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
                  description="Local timezone — must be in the future when changed or retrying"
                  isRequired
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
                  isDisabled={saveMutation.isPending}
                  onError={(msg) =>
                    setStatusState(msg ? { kind: 'error', text: msg } : null)
                  }
                />
              ) : (
                <FileInput
                  label={
                    needsReplacementFile
                      ? 'Upload replacement media (required)'
                      : 'Replace media file (optional)'
                  }
                  description={
                    needsReplacementFile
                      ? mediaType === 'REELS'
                        ? 'Upload an MP4 or MOV video for this Reel (up to 100 MB).'
                        : 'Upload a JPG, PNG, or WebP image for this post (up to 8 MB).'
                      : 'Leave empty to keep your currently uploaded media.'
                  }
                  mode="dropzone"
                  accept={acceptTypes}
                  maxSize={mediaType === 'REELS' ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES}
                  value={file}
                  onChange={(nextFile) => {
                    const selected = Array.isArray(nextFile)
                      ? nextFile[0] ?? null
                      : nextFile;
                    setFile(selected);
                  }}
                  width="100%"
                />
              )}

              <TextArea
                label="Caption and hashtags"
                description={`${caption.length} / 2,200 characters`}
                placeholder="Write your caption and trigger keyword for comments"
                rows={4}
                value={caption}
                onChange={(val) => setCaption(val.slice(0, 2200))}
                width="100%"
              />

              <VStack gap={2}>
                <Selector
                  label="Primary auto-attach DM rule (optional)"
                  description="Binds automatically when this post publishes"
                  value={autoAttachRuleId}
                  onChange={(val) => {
                    setAutoAttachRuleId(val || 'none');
                    setConfirmRetargetRule(false);
                  }}
                  options={ruleOptions}
                  width="100%"
                />

                {needsRetargetConfirm && (
                  <Switch
                    label="Confirm moving this live rule from its published Instagram post to this scheduled post"
                    value={confirmRetargetRule}
                    onChange={setConfirmRetargetRule}
                  />
                )}

                {isDetachingPrimaryRule && (
                  <Text type="supporting" color="secondary">
                    Changing this away from “
                    {ruleNameById.get(post.autoAttachRuleId!) ?? 'current rule'}”
                    will unlink and pause that rule until you choose a new target.
                  </Text>
                )}

                {post.linkedRules.length > 0 && (
                  <HStack gap={1.5} align="center" wrap="wrap">
                    <Text type="supporting" color="secondary">
                      Linked automations:
                    </Text>
                    {post.linkedRules.map((lr) => (
                      <Link
                        key={lr.id}
                        href={`/automations?edit=${encodeURIComponent(lr.id)}`}
                        onClick={onClose}
                      >
                        <Badge
                          variant={lr.isEnabled ? 'purple' : 'neutral'}
                          icon={<Sparkles size={11} strokeWidth={1.5} />}
                          label={lr.isEnabled ? lr.name : `${lr.name} (paused)`}
                        />
                      </Link>
                    ))}
                  </HStack>
                )}
              </VStack>

              {statusState && (
                <Banner
                  status={statusState.kind}
                  role={statusState.kind === 'error' ? 'alert' : undefined}
                  title={
                    statusState.kind === 'error'
                      ? 'Could not save changes'
                      : 'Updating post'
                  }
                  description={statusState.text}
                />
              )}

              {saveMutation.isPending && (
                <ProgressBar
                  label="Saving post changes"
                  isLabelHidden
                  isIndeterminate
                  variant="accent"
                />
              )}

              <HStack gap={3} justify="end" align="center" wrap="wrap">
                {(isScheduledInPast || missingRequiredFile) && (
                  <Text type="supporting" color="secondary">
                    {missingRequiredFile
                      ? mediaType === 'CAROUSEL'
                        ? carouselValidationError ?? 'Add 2–10 carousel slides.'
                        : !post.hasMedia
                          ? 'Upload a media file to continue.'
                          : 'Upload a matching file for the new format.'
                      : 'Choose a future publish date and time.'}
                  </Text>
                )}
                <Button
                  variant="ghost"
                  size="md"
                  label="Cancel"
                  isDisabled={saveMutation.isPending}
                  onClick={onClose}
                />
                <Button
                  variant="primary"
                  size="md"
                  isLoading={saveMutation.isPending}
                  isDisabled={
                    missingRequiredFile ||
                    isScheduledInPast ||
                    (needsRetargetConfirm && !confirmRetargetRule)
                  }
                  label={
                    post.status === 'failed'
                      ? 'Save & reschedule'
                      : 'Save changes'
                  }
                  onClick={() => saveMutation.mutate()}
                />
              </HStack>
            </VStack>

            <VStack gap={3} align="center">
              <HStack justify="between" align="center" width="100%">
                <Text type="label" weight="medium">
                  Preview
                </Text>
                <Badge
                  variant={getScheduledStatusBadgeVariant(post.status)}
                  label={getScheduledStatusLabel(post.status)}
                />
              </HStack>

              <SegmentedControl
                label="Edit preview mode"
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

              <InstagramPostPreview
                username={activeAccount?.username ?? ''}
                accountName={me.user.name || activeAccount?.username || ''}
                profilePicUrl={activeAccount?.profilePicUrl ?? null}
                mediaType={mediaType}
                mediaUrls={previewMediaUrls}
                mediaKinds={previewMediaKinds}
                fileName={mediaType === 'CAROUSEL' ? undefined : file?.name}
                fileSizeBytes={mediaType === 'CAROUSEL' ? undefined : file?.size}
                caption={caption}
                scheduledAtMs={parsedScheduledMs}
                status={post.status === 'failed' ? 'scheduled' : post.status}
                autoAttachRuleName={
                  autoAttachRuleId !== 'none'
                    ? ruleNameById.get(autoAttachRuleId) ?? null
                    : null
                }
                view={previewView}
                onViewChange={setPreviewView}
                existingGridPosts={gridPosts}
                isGridLoading={isGridLoading}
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
                <Banner
                  status="warning"
                  title="Media check"
                  description={composerWarning}
                />
              )}
            </VStack>
          </div>
        </VStack>
      )}
    </Dialog>
  );
}
