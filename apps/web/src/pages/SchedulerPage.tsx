import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Calendar, CalendarDays, Trash2 } from 'lucide-react';
import { Card } from '@astryxdesign/core/Card';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { Button } from '@astryxdesign/core/Button';
import { IconButton } from '@astryxdesign/core/IconButton';
import { TextArea } from '@astryxdesign/core/TextArea';
import { FileInput } from '@astryxdesign/core/FileInput';
import { DateTimeInput, type ISODateTimeString } from '@astryxdesign/core/DateTimeInput';
import { Selector } from '@astryxdesign/core/Selector';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@astryxdesign/core/SegmentedControl';
import { Banner } from '@astryxdesign/core/Banner';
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
import { QueryError } from '../components/QueryError';

interface ScheduledPost {
  id: string;
  mediaType: 'IMAGE' | 'REELS' | 'CAROUSEL';
  caption: string;
  scheduledAt: number;
  status: string;
  autoAttachRuleId?: string | null;
  errorMessage: string | null;
}

interface AttachableRule {
  id: string;
  name: string;
  triggerType: 'comment' | 'story_reply' | 'dm_keyword';
}

function getStatusVariant(
  status: string,
): 'success' | 'warning' | 'error' | 'accent' | 'neutral' {
  if (status === 'published') return 'success';
  if (status === 'publishing') return 'accent';
  if (status === 'scheduled') return 'warning';
  if (status === 'failed') return 'error';
  return 'neutral';
}

const STATUS_LABELS: Record<string, string> = {
  scheduled: 'Scheduled',
  publishing: 'Publishing',
  published: 'Published',
  failed: 'Failed',
};

function toLocalIsoDateTime(ms: number): ISODateTimeString {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}` as ISODateTimeString;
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
  const [mediaType, setMediaType] = useState<'REELS' | 'IMAGE'>('REELS');
  const [caption, setCaption] = useState('');
  const [dateTime, setDateTime] = useState('');
  const [autoAttachRuleId, setAutoAttachRuleId] = useState('none');
  const [file, setFile] = useState<File | null>(null);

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
  const [cancelTarget, setCancelTarget] = useState<ScheduledPost | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const { data: rulesData } = useQuery({
    queryKey: ['rules', selectedAccountId],
    queryFn: () =>
      apiFetch<{ rules: AttachableRule[] }>(
        `/api/rules?igAccountId=${encodeURIComponent(selectedAccountId)}`,
      ),
    enabled: Boolean(selectedAccountId),
  });

  const { data, isLoading, isError, refetch } = useQuery({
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
      if (!dateTime) throw new Error('Choose a publish date and time');
      if (new Date(dateTime).getTime() <= Date.now()) {
        throw new Error('Choose a future publish date and time');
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

      setStatusState({ kind: 'info', text: 'Scheduling post' });
      try {
        await apiFetch('/api/scheduler', {
          method: 'POST',
          body: JSON.stringify({
            igAccountId: selectedAccountId,
            mediaType,
            r2Keys: [r2Key],
            caption,
            scheduledAt: new Date(dateTime).getTime(),
            ...(autoAttachRuleId && autoAttachRuleId !== 'none'
              ? { autoAttachRuleId }
              : {}),
          }),
        });
      } catch (err) {
        // Clean up the orphaned R2 object if creating the post fails.
        await apiFetch(
          `/api/scheduler/uploads?key=${encodeURIComponent(r2Key)}`,
          { method: 'DELETE' },
        ).catch(() => {});
        throw err;
      }
    },
    onSuccess: () => {
      setStatusState({
        kind: 'success',
        text: 'Post scheduled. Uploaded media is deleted after publishing.',
      });
      setFile(null);
      setCaption('');
      void qc.invalidateQueries({ queryKey: ['scheduler', selectedAccountId] });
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
        <VStack gap={5}>
          <HStack gap={2} align="center">
            <Calendar size={18} strokeWidth={1.5} />
            <Heading level={2}>New scheduled post</Heading>
          </HStack>

          <Grid columns={{ minWidth: 300, max: 2 }} gap={4}>
            <VStack gap={2}>
              <Text type="label" weight="medium">
                Media format
              </Text>
              <SegmentedControl
                label="Media format"
                layout="fill"
                value={mediaType}
                onChange={(val) => {
                  setMediaType(val as 'REELS' | 'IMAGE');
                  setFile(null);
                }}
              >
                <SegmentedControlItem value="REELS" label="Instagram Reel (MP4)" />
                <SegmentedControlItem value="IMAGE" label="Feed image (JPG / PNG)" />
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

          <FileInput
            label="Media file"
            description={
              mediaType === 'REELS'
                ? 'MP4 or MOV video file for Instagram Reels'
                : 'JPG, PNG, or WebP image for feed post'
            }
            mode="dropzone"
            accept={
              mediaType === 'REELS'
                ? 'video/mp4,video/quicktime'
                : 'image/jpeg,image/png,image/webp'
            }
            maxSize={100 * 1024 * 1024}
            value={file}
            onChange={(nextFile) => {
              const selected = Array.isArray(nextFile) ? nextFile[0] ?? null : nextFile;
              setFile(selected);
            }}
            width="100%"
          />

          <TextArea
            label="Caption and hashtags"
            description={`${caption.length} / 2,200 characters`}
            placeholder="Write your caption and the trigger keyword for comments"
            rows={3}
            value={caption}
            onChange={(val) => setCaption(val.slice(0, 2200))}
            width="100%"
          />

          <Selector
            label="Auto-attach DM rule (optional)"
            description="Automatically binds this comment automation rule the moment the post publishes"
            value={autoAttachRuleId}
            onChange={(val) => setAutoAttachRuleId(val || 'none')}
            options={[
              { value: 'none', label: 'None' },
              ...(rulesData?.rules ?? [])
                .filter((r) => r.triggerType === 'comment')
                .map((r) => ({ value: r.id, label: r.name })),
            ]}
            width="100%"
          />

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
              label="Schedule post"
              onClick={() => scheduleMutation.mutate()}
            />
          </HStack>
        </VStack>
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
                const postKindLabel =
                  post.mediaType === 'REELS' ? 'Instagram Reel' : 'Feed Image';
                const cancelLabel = post.caption
                  ? `Cancel ${postKindLabel} scheduled for ${formattedWhen}: ${post.caption.slice(0, 30)}`
                  : `Cancel ${postKindLabel} scheduled for ${formattedWhen}`;
                return (
                  <ListItem
                    key={post.id}
                    startContent={
                      <StatusDot
                        variant={getStatusVariant(post.status)}
                        label={STATUS_LABELS[post.status] ?? post.status}
                      />
                    }
                    label={
                      <HStack gap={2} align="center">
                        <Text weight="medium">{postKindLabel}</Text>
                        <Text type="supporting" color="secondary">
                          {STATUS_LABELS[post.status] ?? post.status}
                        </Text>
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
                      post.status === 'scheduled' ? (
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
                      ) : undefined
                    }
                  />
                );
              })}
            </List>
          )}
        </VStack>
      </Card>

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
    </VStack>
  );
}
