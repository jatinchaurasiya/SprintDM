import type { ISODateTimeString } from '@astryxdesign/core/DateTimeInput';

export type ScheduledPostStatus =
  | 'draft'
  | 'scheduled'
  | 'publishing'
  | 'published'
  | 'failed';

export type ScheduledMediaType = 'IMAGE' | 'REELS' | 'CAROUSEL';

export interface LinkedRuleSummary {
  id: string;
  name: string;
  isEnabled: boolean;
}

export const MIN_CAROUSEL_SLIDES = 2;
export const MAX_CAROUSEL_SLIDES = 10;
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

export interface ScheduledPostSummary {
  id: string;
  mediaType: ScheduledMediaType;
  mediaUrls: string[];
  hasMedia: boolean;
  slideCount?: number;
  caption: string;
  scheduledAt: number;
  status: ScheduledPostStatus;
  igMediaId: string | null;
  errorMessage: string | null;
}

export interface ScheduledPostItem extends ScheduledPostSummary {
  igAccountId: string;
  r2Keys?: string[];
  autoAttachRuleId: string | null;
  linkedRules: LinkedRuleSummary[];
  retryCount: number;
  createdAt: number;
  updatedAt: number;
}

export function isVideoMediaUrl(
  url: string | undefined,
  mediaType?: ScheduledMediaType,
): boolean {
  if (!url) return false;
  if (/\.(mp4|mov|webm)(\?|#|$)/i.test(url)) return true;
  if (mediaType === 'REELS' && !/\.(jpg|jpeg|png|webp)(\?|#|$)/i.test(url)) {
    return true;
  }
  return false;
}

export function isVideoFile(file: File): boolean {
  if (file.type.startsWith('video/')) return true;
  return /\.(mp4|mov)$/i.test(file.name);
}

export function isAllowedCarouselFile(file: File): boolean {
  return (
    file.type === 'image/jpeg' ||
    file.type === 'image/png' ||
    file.type === 'image/webp' ||
    file.type === 'video/mp4' ||
    file.type === 'video/quicktime'
  );
}

export function formatSlideCountLabel(count?: number | null): string {
  if (!count || count <= 0) return '';
  return count === 1 ? '1 slide' : `${count} slides`;
}

export function isSafeDisplayUrl(url: string | undefined): url is string {
  if (!url) return false;
  if (url.startsWith('blob:')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function toLocalIsoDateTime(ms: number): ISODateTimeString {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}` as ISODateTimeString;
}

export function formatShortDateTime(ms: number): string {
  return new Date(ms).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatPostKindLabel(mediaType: ScheduledMediaType): string {
  if (mediaType === 'REELS') return 'Instagram Reel';
  if (mediaType === 'CAROUSEL') return 'Carousel';
  return 'Feed Image';
}

export function getScheduledStatusLabel(status: ScheduledPostStatus | string): string {
  if (status === 'draft') return 'Draft';
  if (status === 'scheduled') return 'Scheduled';
  if (status === 'publishing') return 'Publishing';
  if (status === 'published') return 'Published';
  if (status === 'failed') return 'Failed';
  return status;
}

export function getScheduledStatusDotVariant(
  status: ScheduledPostStatus | string,
): 'success' | 'warning' | 'error' | 'accent' | 'neutral' {
  if (status === 'published' || status === 'live') return 'success';
  if (status === 'publishing') return 'accent';
  if (status === 'scheduled') return 'warning';
  if (status === 'failed') return 'error';
  return 'neutral';
}

export function getScheduledStatusBadgeVariant(
  status: ScheduledPostStatus | string,
): 'success' | 'warning' | 'error' | 'info' | 'neutral' {
  if (status === 'published' || status === 'live') return 'success';
  if (status === 'publishing') return 'info';
  if (status === 'scheduled') return 'warning';
  if (status === 'failed') return 'error';
  return 'neutral';
}

export function canEditScheduledPost(status: ScheduledPostStatus | string): boolean {
  return status === 'draft' || status === 'scheduled' || status === 'failed';
}

export function canDeleteScheduledPost(status: ScheduledPostStatus | string): boolean {
  return status !== 'publishing';
}
