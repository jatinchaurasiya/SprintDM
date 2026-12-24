import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Calendar,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Layers,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Card } from '@astryxdesign/core/Card';
import { ClickableCard } from '@astryxdesign/core/ClickableCard';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { Button } from '@astryxdesign/core/Button';
import { IconButton } from '@astryxdesign/core/IconButton';
import { Badge } from '@astryxdesign/core/Badge';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@astryxdesign/core/SegmentedControl';
import { StatusDot } from '@astryxdesign/core/StatusDot';
import { Banner } from '@astryxdesign/core/Banner';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Skeleton } from '@astryxdesign/core/Skeleton';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Grid } from '@astryxdesign/core/Grid';
import { VStack } from '@astryxdesign/core/VStack';
import { HStack } from '@astryxdesign/core/HStack';
import { List, ListItem } from '@astryxdesign/core/List';
import { Link } from '@astryxdesign/core/Link';
import { apiFetch, type AuthMeResponse } from '../lib/api';
import {
  canEditScheduledPost,
  formatPostKindLabel,
  formatSlideCountLabel,
  getScheduledStatusDotVariant,
  type LinkedRuleSummary,
  type ScheduledPostItem,
} from '../lib/media';
import {
  EditScheduledPostDialog,
  type AttachableRuleOption,
} from '../components/EditScheduledPostDialog';
import type { InstagramGridItem } from '../components/InstagramPostPreview';
import { MediaThumb } from '../components/MediaThumb';
import { QueryError } from '../components/QueryError';

interface IgMediaItem {
  id: string;
  caption?: string;
  media_type: 'IMAGE' | 'VIDEO' | 'CAROUSEL_ALBUM';
  media_url?: string;
  thumbnail_url?: string;
  permalink?: string;
  timestamp?: string;
}

type CalendarItemStatus =
  | 'scheduled'
  | 'publishing'
  | 'published'
  | 'failed'
  | 'live';

interface CalendarContentItem {
  id: string;
  source: 'scheduled' | 'instagram';
  format: 'REELS' | 'IMAGE' | 'CAROUSEL';
  caption: string;
  timestampMs: number;
  dateKey: string;
  status: CalendarItemStatus;
  thumbnailUrl?: string;
  permalink?: string;
  errorMessage?: string | null;
  linkedRules?: LinkedRuleSummary[];
  scheduledPost?: ScheduledPostItem;
}

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function toDateKey(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y ?? 2026, (m ?? 1) - 1, d ?? 1);
}

function getMondayStart(d: Date): Date {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = copy.getDay(); // 0 = Sun, 1 = Mon ...
  const diff = day === 0 ? -6 : 1 - day;
  copy.setDate(copy.getDate() + diff);
  return copy;
}

function formatMonthDays(year: number, month: number): Date[] {
  const firstOfMonth = new Date(year, month, 1);
  const gridStart = getMondayStart(firstOfMonth);
  const days: Date[] = [];
  for (let i = 0; i < 42; i += 1) {
    const d = new Date(gridStart);
    d.setDate(gridStart.getDate() + i);
    days.push(d);
  }
  // Drop trailing 6th row if every day belongs to next month
  const lastWeek = days.slice(35);
  if (lastWeek.every((d) => d.getMonth() !== month)) {
    return days.slice(0, 35);
  }
  return days;
}

function getStatusVariant(
  status: CalendarItemStatus,
): 'success' | 'warning' | 'error' | 'accent' | 'neutral' {
  return getScheduledStatusDotVariant(status);
}

const STATUS_LABELS: Record<CalendarItemStatus, string> = {
  scheduled: 'Scheduled',
  publishing: 'Publishing',
  published: 'Published',
  live: 'Live on IG',
  failed: 'Failed',
};

function formatFormatLabel(fmt: CalendarContentItem['format']): string {
  if (fmt === 'REELS') return 'Reel';
  if (fmt === 'CAROUSEL') return 'Carousel';
  return 'Post';
}

function FormatIcon({ format }: { format: CalendarContentItem['format'] }) {
  if (format === 'REELS') return <Film size={14} strokeWidth={1.6} />;
  if (format === 'CAROUSEL') return <Layers size={14} strokeWidth={1.6} />;
  return <ImageIcon size={14} strokeWidth={1.6} />;
}

export function CalendarPage({
  me,
  selectedAccountId,
}: {
  me: AuthMeResponse;
  selectedAccountId: string;
}) {
  const qc = useQueryClient();
  const todayKey = toDateKey(Date.now());
  const [cursorDate, setCursorDate] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);
  const [viewMode, setViewMode] = useState<'month' | 'week'>('month');
  const [formatFilter, setFormatFilter] = useState<
    'all' | 'REELS' | 'IMAGE' | 'CAROUSEL' | 'scheduled' | 'failed'
  >('all');
  const [editTarget, setEditTarget] = useState<ScheduledPostItem | null>(null);
  const [cancelTarget, setCancelTarget] = useState<ScheduledPostItem | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const {
    data: schedData,
    isLoading: schedLoading,
    isError: schedError,
    refetch: refetchSched,
  } = useQuery({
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

  const { data: igMediaData, isLoading: igMediaLoading } = useQuery({
    queryKey: ['ig-media', selectedAccountId],
    queryFn: () =>
      apiFetch<{ media: IgMediaItem[] }>(
        `/api/ig/accounts/${encodeURIComponent(selectedAccountId)}/media`,
      ),
    enabled: Boolean(selectedAccountId),
  });

  const { data: rulesData } = useQuery({
    queryKey: ['rules', selectedAccountId],
    queryFn: () =>
      apiFetch<{ rules: AttachableRuleOption[] }>(
        `/api/rules?igAccountId=${encodeURIComponent(selectedAccountId)}`,
      ),
    enabled: Boolean(selectedAccountId),
  });

  const gridPosts = useMemo<InstagramGridItem[]>(
    () =>
      (igMediaData?.media ?? []).map((m) => ({
        id: m.id,
        mediaType: m.media_type,
        thumbnailUrl: m.thumbnail_url || m.media_url,
      })),
    [igMediaData?.media],
  );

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

  const allItems = useMemo<CalendarContentItem[]>(() => {
    const igMediaById = new Map(
      (igMediaData?.media ?? []).map((m) => [m.id, m]),
    );
    const claimedIgIds = new Set<string>();
    const items: CalendarContentItem[] = [];

    for (const post of schedData?.posts ?? []) {
      const matchedIg = post.igMediaId ? igMediaById.get(post.igMediaId) : undefined;
      if (post.igMediaId) claimedIgIds.add(post.igMediaId);
      const thumbUrl =
        post.status === 'published'
          ? matchedIg?.thumbnail_url || matchedIg?.media_url
          : post.mediaUrls?.[0] || matchedIg?.thumbnail_url || matchedIg?.media_url;
      items.push({
        id: `sched_${post.id}`,
        source: 'scheduled',
        format: post.mediaType,
        caption: post.caption || matchedIg?.caption || '',
        timestampMs: post.scheduledAt,
        dateKey: toDateKey(post.scheduledAt),
        status:
          post.status === 'draft' ? 'scheduled' : post.status,
        thumbnailUrl: thumbUrl,
        permalink: matchedIg?.permalink,
        errorMessage: post.errorMessage,
        linkedRules: post.linkedRules,
        scheduledPost: post,
      });
    }

    for (const m of igMediaData?.media ?? []) {
      if (claimedIgIds.has(m.id)) continue;
      const ts = m.timestamp ? Date.parse(m.timestamp) : NaN;
      if (!Number.isFinite(ts)) continue;
      const fmt: CalendarContentItem['format'] =
        m.media_type === 'VIDEO'
          ? 'REELS'
          : m.media_type === 'CAROUSEL_ALBUM'
            ? 'CAROUSEL'
            : 'IMAGE';
      items.push({
        id: `ig_${m.id}`,
        source: 'instagram',
        format: fmt,
        caption: m.caption ?? '',
        timestampMs: ts,
        dateKey: toDateKey(ts),
        status: 'live',
        thumbnailUrl: m.thumbnail_url || m.media_url,
        permalink: m.permalink,
      });
    }

    items.sort((a, b) => a.timestampMs - b.timestampMs);
    return items;
  }, [schedData?.posts, igMediaData?.media]);

  const filteredItems = useMemo(() => {
    return allItems.filter((item) => {
      if (formatFilter === 'all') return true;
      if (formatFilter === 'REELS') return item.format === 'REELS';
      if (formatFilter === 'IMAGE') return item.format === 'IMAGE';
      if (formatFilter === 'CAROUSEL') return item.format === 'CAROUSEL';
      if (formatFilter === 'scheduled')
        return item.status === 'scheduled' || item.status === 'publishing';
      if (formatFilter === 'failed') return item.status === 'failed';
      return true;
    });
  }, [allItems, formatFilter]);

  const itemsByDate = useMemo(() => {
    const map = new Map<string, CalendarContentItem[]>();
    for (const item of filteredItems) {
      const list = map.get(item.dateKey) ?? [];
      list.push(item);
      map.set(item.dateKey, list);
    }
    return map;
  }, [filteredItems]);

  const visibleYear = cursorDate.getFullYear();
  const visibleMonth = cursorDate.getMonth();

  const stats = useMemo(() => {
    const now = Date.now();
    const upcomingScheduled = allItems.filter(
      (i) =>
        (i.status === 'scheduled' || i.status === 'publishing') &&
        i.timestampMs >= now - 60_000,
    );
    const upcomingReels = upcomingScheduled.filter(
      (i) => i.format === 'REELS',
    ).length;
    const upcomingCarousels = upcomingScheduled.filter(
      (i) => i.format === 'CAROUSEL',
    ).length;
    const upcomingImages =
      upcomingScheduled.length - upcomingReels - upcomingCarousels;

    const monthScheduled = allItems.filter((i) => {
      const d = new Date(i.timestampMs);
      return (
        d.getFullYear() === visibleYear &&
        d.getMonth() === visibleMonth &&
        (i.status === 'scheduled' || i.status === 'publishing')
      );
    }).length;

    const monthPublished = allItems.filter((i) => {
      const d = new Date(i.timestampMs);
      return (
        d.getFullYear() === visibleYear &&
        d.getMonth() === visibleMonth &&
        (i.status === 'published' || i.status === 'live')
      );
    }).length;

    return {
      upcomingTotal: upcomingScheduled.length,
      upcomingReels,
      upcomingImages,
      upcomingCarousels,
      monthScheduled,
      monthPublished,
    };
  }, [allItems, visibleYear, visibleMonth]);

  if (!selectedAccountId) {
    return (
      <Card padding={8}>
        <EmptyState
          title="No Instagram account selected"
          description="Connect an Instagram Creator or Business account to plan your Content Calendar."
        />
      </Card>
    );
  }

  const monthDays = formatMonthDays(visibleYear, visibleMonth);
  const weekDays = (() => {
    const anchor = parseDateKey(selectedDateKey);
    const monday = getMondayStart(anchor);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);
      return d;
    });
  })();

  const displayedPeriodLabel =
    viewMode === 'month'
      ? cursorDate.toLocaleDateString(undefined, {
          month: 'long',
          year: 'numeric',
        })
      : `${weekDays[0]!.toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric',
        })} – ${weekDays[6]!.toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        })}`;

  function handlePrev() {
    if (viewMode === 'month') {
      setCursorDate(new Date(visibleYear, visibleMonth - 1, 1));
    } else {
      const anchor = parseDateKey(selectedDateKey);
      anchor.setDate(anchor.getDate() - 7);
      setSelectedDateKey(toDateKey(anchor.getTime()));
      setCursorDate(new Date(anchor.getFullYear(), anchor.getMonth(), 1));
    }
  }

  function handleNext() {
    if (viewMode === 'month') {
      setCursorDate(new Date(visibleYear, visibleMonth + 1, 1));
    } else {
      const anchor = parseDateKey(selectedDateKey);
      anchor.setDate(anchor.getDate() + 7);
      setSelectedDateKey(toDateKey(anchor.getTime()));
      setCursorDate(new Date(anchor.getFullYear(), anchor.getMonth(), 1));
    }
  }

  function handleToday() {
    const now = new Date();
    setCursorDate(new Date(now.getFullYear(), now.getMonth(), 1));
    setSelectedDateKey(toDateKey(now.getTime()));
  }

  const selectedDayItems = itemsByDate.get(selectedDateKey) ?? [];
  const selectedDateFormatted = parseDateKey(selectedDateKey).toLocaleDateString(
    undefined,
    { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' },
  );
  const canScheduleOnSelectedDay = selectedDateKey >= todayKey;

  return (
    <VStack gap={6}>
      <HStack justify="between" align="center" wrap="wrap" gap={4}>
        <VStack gap={1}>
          <Heading level={1}>Content Calendar</Heading>
          <Text type="supporting" color="secondary">
            Plan upcoming Reels and posts alongside published Instagram content
          </Text>
        </VStack>
        <Button
          variant="primary"
          size="md"
          icon={<Plus size={16} strokeWidth={1.5} />}
          label="Schedule post"
          href={`/scheduler?date=${encodeURIComponent(
            canScheduleOnSelectedDay ? selectedDateKey : todayKey,
          )}`}
        />
      </HStack>

      {/* Real-world scheduling counts strip */}
      <Grid columns={{ minWidth: 180, max: 4 }} gap={4}>
        <Card padding={4}>
          <VStack gap={1}>
            <Text type="supporting" color="secondary">
              Upcoming scheduled
            </Text>
            <Text type="display-2" weight="semibold" hasTabularNumbers>
              {stats.upcomingTotal}
            </Text>
            <Text type="supporting" color="secondary" hasTabularNumbers>
              {stats.upcomingReels} Reels · {stats.upcomingImages} Images · {stats.upcomingCarousels} Carousels
            </Text>
          </VStack>
        </Card>
        <Card padding={4}>
          <VStack gap={1}>
            <Text type="supporting" color="secondary">
              Scheduled this month
            </Text>
            <Text type="display-2" weight="semibold" hasTabularNumbers>
              {stats.monthScheduled}
            </Text>
            <Text type="supporting" color="secondary">
              {cursorDate.toLocaleDateString(undefined, { month: 'long' })} queue
            </Text>
          </VStack>
        </Card>
        <Card padding={4}>
          <VStack gap={1}>
            <Text type="supporting" color="secondary">
              Published this month
            </Text>
            <Text type="display-2" weight="semibold" hasTabularNumbers>
              {stats.monthPublished}
            </Text>
            <Text type="supporting" color="secondary">
              SprintDM + live Instagram
            </Text>
          </VStack>
        </Card>
        <Card padding={4}>
          <VStack gap={1}>
            <Text type="supporting" color="secondary">
              Monthly plan quota
            </Text>
            <Text type="display-2" weight="semibold" hasTabularNumbers>
              {me.user.plan === 'free'
                ? `${me.monthlyUsage.postsScheduled} / 15`
                : 'Unlimited'}
            </Text>
            <Text type="supporting" color="secondary">
              {me.user.plan === 'free' ? 'Free Starter allowance' : 'Creator Unlimited'}
            </Text>
          </VStack>
        </Card>
      </Grid>

      {schedError ? (
        <QueryError
          title="Unable to load content calendar"
          onRetry={() => void refetchSched()}
        />
      ) : schedLoading ? (
        <Skeleton height={360} />
      ) : (
        <>
          <Card padding={5}>
            <VStack gap={4}>
              {/* Calendar Controls */}
              <HStack justify="between" align="center" wrap="wrap" gap={3}>
                <HStack gap={2} align="center">
                  <IconButton
                    variant="ghost"
                    size="sm"
                    label="Previous period"
                    icon={<ChevronLeft size={16} strokeWidth={1.6} />}
                    onClick={handlePrev}
                  />
                  <Heading level={2}>{displayedPeriodLabel}</Heading>
                  <IconButton
                    variant="ghost"
                    size="sm"
                    label="Next period"
                    icon={<ChevronRight size={16} strokeWidth={1.6} />}
                    onClick={handleNext}
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    label="Today"
                    onClick={handleToday}
                  />
                </HStack>

                <HStack gap={3} align="center" wrap="wrap">
                  <SegmentedControl
                    label="Filter calendar content"
                    size="sm"
                    value={formatFilter}
                    onChange={(val) =>
                      setFormatFilter(
                        val as
                          | 'all'
                          | 'REELS'
                          | 'IMAGE'
                          | 'CAROUSEL'
                          | 'scheduled'
                          | 'failed',
                      )
                    }
                  >
                    <SegmentedControlItem value="all" label="All" />
                    <SegmentedControlItem value="REELS" label="Reels" />
                    <SegmentedControlItem value="IMAGE" label="Images" />
                    <SegmentedControlItem value="CAROUSEL" label="Carousels" />
                    <SegmentedControlItem value="scheduled" label="Scheduled" />
                    <SegmentedControlItem value="failed" label="Failed" />
                  </SegmentedControl>

                  <SegmentedControl
                    label="Calendar view"
                    size="sm"
                    value={viewMode}
                    onChange={(val) => setViewMode(val as 'month' | 'week')}
                  >
                    <SegmentedControlItem value="month" label="Month" />
                    <SegmentedControlItem value="week" label="Week" />
                  </SegmentedControl>
                </HStack>
              </HStack>

              {/* Desktop Weekday Headers */}
              <div className="hidden md:grid grid-cols-7 gap-2 px-1">
                {WEEKDAY_LABELS.map((dayName) => (
                  <div key={dayName} className="text-xs font-medium text-secondary">
                    {dayName}
                  </div>
                ))}
              </div>

              {viewMode === 'month' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-7 gap-2">
                  {monthDays.map((day) => {
                    const key = toDateKey(day.getTime());
                    const dayItems = itemsByDate.get(key) ?? [];
                    const isCurrentMonth = day.getMonth() === visibleMonth;
                    const isToday = key === todayKey;
                    const isSelected = key === selectedDateKey;
                    const dayLabel = day.toLocaleDateString(undefined, {
                      weekday: 'short',
                      month: 'short',
                      day: 'numeric',
                    });

                    return (
                      <ClickableCard
                        key={key}
                        padding={2}
                        width="100%"
                        label={`${dayLabel} (${dayItems.length} items)`}
                        onClick={() => setSelectedDateKey(key)}
                        style={{
                          minHeight: 102,
                          opacity: isCurrentMonth ? 1 : 0.48,
                          outline: isSelected
                            ? '2px solid var(--color-accent)'
                            : isToday
                              ? '1px solid var(--color-accent)'
                              : undefined,
                          outlineOffset: isSelected ? -2 : -1,
                        }}
                      >
                        <VStack gap={1.5} width="100%" height="100%">
                          <HStack justify="between" align="center" width="100%">
                            <Text
                              type="label"
                              weight={isToday || isSelected ? 'semibold' : 'medium'}
                              hasTabularNumbers
                            >
                              {day.getDate()}
                            </Text>
                            {dayItems.length > 0 && (
                              <Badge
                                variant={isSelected ? 'purple' : 'neutral'}
                                label={String(dayItems.length)}
                              />
                            )}
                          </HStack>

                          <VStack gap={1} width="100%">
                            {dayItems.slice(0, 3).map((item) => {
                              const timeLabel = new Date(
                                item.timestampMs,
                              ).toLocaleTimeString(undefined, {
                                hour: 'numeric',
                                minute: '2-digit',
                              });
                              return (
                                <HStack
                                  key={item.id}
                                  gap={1.5}
                                  align="center"
                                  wrap="nowrap"
                                >
                                  <StatusDot
                                    variant={getStatusVariant(item.status)}
                                    label={STATUS_LABELS[item.status]}
                                  />
                                  <Text
                                    type="supporting"
                                    color="secondary"
                                    maxLines={1}
                                    hasTabularNumbers
                                  >
                                    {timeLabel} {formatFormatLabel(item.format)}
                                  </Text>
                                </HStack>
                              );
                            })}
                            {dayItems.length > 3 && (
                              <Text type="supporting" color="secondary">
                                +{dayItems.length - 3} more
                              </Text>
                            )}
                          </VStack>
                        </VStack>
                      </ClickableCard>
                    );
                  })}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-7 gap-3">
                  {weekDays.map((day) => {
                    const key = toDateKey(day.getTime());
                    const dayItems = itemsByDate.get(key) ?? [];
                    const isSelected = key === selectedDateKey;
                    const isToday = key === todayKey;

                    return (
                      <ClickableCard
                        key={key}
                        padding={3}
                        width="100%"
                        label={`${day.toDateString()} (${dayItems.length} items)`}
                        onClick={() => setSelectedDateKey(key)}
                        style={{
                          minHeight: 190,
                          outline: isSelected
                            ? '2px solid var(--color-accent)'
                            : isToday
                              ? '1px solid var(--color-accent)'
                              : undefined,
                          outlineOffset: isSelected ? -2 : -1,
                        }}
                      >
                        <VStack gap={2} width="100%">
                          <HStack justify="between" align="center" width="100%">
                            <VStack gap={0}>
                              <Text type="supporting" color="secondary">
                                {day.toLocaleDateString(undefined, { weekday: 'short' })}
                              </Text>
                              <Text type="label" weight="semibold" hasTabularNumbers>
                                {day.getDate()}
                              </Text>
                            </VStack>
                            {dayItems.length > 0 && (
                              <Badge
                                variant={isSelected ? 'purple' : 'neutral'}
                                label={String(dayItems.length)}
                              />
                            )}
                          </HStack>

                          {dayItems.length === 0 ? (
                            <Text type="supporting" color="secondary">
                              Open slot
                            </Text>
                          ) : (
                            <VStack gap={2} width="100%">
                              {dayItems.map((item) => (
                                <VStack key={item.id} gap={0.5}>
                                  <HStack gap={1.5} align="center">
                                    <StatusDot
                                      variant={getStatusVariant(item.status)}
                                      label={STATUS_LABELS[item.status]}
                                    />
                                    <Text type="label" weight="medium" maxLines={1}>
                                      {formatFormatLabel(item.format)}
                                    </Text>
                                  </HStack>
                                  <Text
                                    type="supporting"
                                    color="secondary"
                                    hasTabularNumbers
                                  >
                                    {new Date(item.timestampMs).toLocaleTimeString(
                                      undefined,
                                      { hour: 'numeric', minute: '2-digit' },
                                    )}
                                  </Text>
                                  {item.caption && (
                                    <Text
                                      type="supporting"
                                      color="secondary"
                                      maxLines={1}
                                    >
                                      {item.caption}
                                    </Text>
                                  )}
                                </VStack>
                              ))}
                            </VStack>
                          )}
                        </VStack>
                      </ClickableCard>
                    );
                  })}
                </div>
              )}
            </VStack>
          </Card>

          {/* Selected Day Agenda Inspector */}
          <Card padding={5}>
            <VStack gap={4}>
              <HStack justify="between" align="center" wrap="wrap" gap={3}>
                <HStack gap={2} align="center">
                  <CalendarDays size={18} strokeWidth={1.5} />
                  <Heading level={2}>{selectedDateFormatted}</Heading>
                  <Badge
                    variant="neutral"
                    label={`${selectedDayItems.length} ${
                      selectedDayItems.length === 1 ? 'post' : 'posts'
                    }`}
                  />
                </HStack>
                {canScheduleOnSelectedDay && (
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<Plus size={14} strokeWidth={1.5} />}
                    label="Schedule on this date"
                    href={`/scheduler?date=${encodeURIComponent(selectedDateKey)}`}
                  />
                )}
              </HStack>

              {selectedDayItems.length === 0 ? (
                <EmptyState
                  isCompact
                  title="Nothing planned for this day"
                  description={
                    canScheduleOnSelectedDay
                      ? 'Keep your Reel streak consistent by scheduling a post for this open day.'
                      : 'No posts were published on this date.'
                  }
                  actions={
                    canScheduleOnSelectedDay ? (
                      <Button
                        variant="primary"
                        size="sm"
                        icon={<Calendar size={14} strokeWidth={1.5} />}
                        label="Schedule post"
                        href={`/scheduler?date=${encodeURIComponent(selectedDateKey)}`}
                      />
                    ) : undefined
                  }
                />
              ) : (
                <List hasDividers density="balanced">
                  {selectedDayItems.map((item) => {
                    const timeStr = new Date(item.timestampMs).toLocaleTimeString(
                      undefined,
                      { hour: 'numeric', minute: '2-digit' },
                    );
                    return (
                      <ListItem
                        key={item.id}
                        startContent={
                          item.thumbnailUrl ? (
                            <MediaThumb
                              src={item.thumbnailUrl}
                              mediaType={item.format}
                              sizeClassName="h-10 w-10"
                            />
                          ) : (
                            <StatusDot
                              variant={getStatusVariant(item.status)}
                              label={STATUS_LABELS[item.status]}
                            />
                          )
                        }
                        label={
                          <HStack gap={2} align="center" wrap="wrap">
                            <FormatIcon format={item.format} />
                            <Text weight="medium">
                              {formatFormatLabel(item.format)} · {timeStr}
                            </Text>
                            {item.format === 'CAROUSEL' &&
                              (item.scheduledPost?.slideCount ?? 0) > 0 && (
                                <Badge
                                  variant="neutral"
                                  label={formatSlideCountLabel(
                                    item.scheduledPost?.slideCount,
                                  )}
                                />
                              )}
                            <Badge
                              variant={
                                item.status === 'failed'
                                  ? 'error'
                                  : item.status === 'published' || item.status === 'live'
                                    ? 'success'
                                    : item.status === 'scheduled'
                                      ? 'warning'
                                      : 'neutral'
                              }
                              label={STATUS_LABELS[item.status]}
                            />
                            {(item.linkedRules ?? []).map((lr) => (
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
                            <Text type="supporting" color="secondary" maxLines={2}>
                              {item.caption || 'No caption added'}
                            </Text>
                            {item.errorMessage && (
                              <Text type="supporting" color="secondary">
                                Error: {item.errorMessage}
                              </Text>
                            )}
                          </VStack>
                        }
                        endContent={
                          <HStack gap={1} align="center">
                            {item.permalink && (
                              <IconButton
                                variant="ghost"
                                size="sm"
                                label="View post on Instagram"
                                icon={<ExternalLink size={15} strokeWidth={1.5} />}
                                href={item.permalink}
                                target="_blank"
                                rel="noreferrer"
                              />
                            )}
                            {item.scheduledPost &&
                              (item.scheduledPost.status === 'scheduled' ||
                                item.scheduledPost.status === 'publishing' ||
                                item.scheduledPost.status === 'draft') &&
                              item.scheduledPost.linkedRules.length === 0 && (
                                <IconButton
                                  variant="ghost"
                                  size="sm"
                                  label={`Create automation for ${formatFormatLabel(item.format)}`}
                                  icon={<Sparkles size={15} strokeWidth={1.5} />}
                                  href={`/automations?new=1&scheduledPostId=${encodeURIComponent(item.scheduledPost.id)}`}
                                />
                              )}
                            {item.scheduledPost &&
                              canEditScheduledPost(item.scheduledPost.status) && (
                                <IconButton
                                  variant="ghost"
                                  size="sm"
                                  label={
                                    item.scheduledPost.status === 'failed'
                                      ? 'Edit and reschedule post'
                                      : 'Edit scheduled post'
                                  }
                                  icon={<Pencil size={15} strokeWidth={1.5} />}
                                  onClick={() => setEditTarget(item.scheduledPost!)}
                                />
                              )}
                            {item.scheduledPost &&
                              canEditScheduledPost(item.scheduledPost.status) && (
                                <IconButton
                                  variant="ghost"
                                  size="sm"
                                  label="Cancel scheduled post"
                                  icon={<Trash2 size={15} strokeWidth={1.5} />}
                                  onClick={() => {
                                    setDeleteError(null);
                                    setCancelTarget(item.scheduledPost!);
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
        </>
      )}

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
                ? `${formatPostKindLabel(cancelTarget.mediaType)} · ${new Date(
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
              Remove this post from your content calendar? Uploaded media will be
              deleted and will not publish.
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
      />
    </VStack>
  );
}
