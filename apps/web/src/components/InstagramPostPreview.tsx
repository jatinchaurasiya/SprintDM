import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Bookmark,
  Camera,
  ChevronLeft,
  ChevronRight,
  Clock,
  Film,
  Grid3x3,
  Heart,
  Home,
  Image as ImageIcon,
  Layers,
  MessageCircle,
  MoreHorizontal,
  Music2,
  Play,
  PlusSquare,
  Search,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useThemeMode } from '../contexts/ThemeModeContext';
import { IphoneMockup } from './IphoneMockup';

export type InstagramPostPreviewView = 'reel' | 'feed' | 'grid';

export interface InstagramGridItem {
  id: string;
  mediaType: 'IMAGE' | 'VIDEO' | 'CAROUSEL_ALBUM';
  thumbnailUrl?: string;
}

export interface InstagramMediaMeta {
  width: number;
  height: number;
  durationSec?: number;
}

export interface InstagramPostPreviewProps {
  username: string;
  accountName?: string;
  profilePicUrl: string | null;
  mediaType: 'REELS' | 'IMAGE' | 'CAROUSEL';
  mediaUrls: string[];
  /** Optional per-slide kind aligned with `mediaUrls` (needed for local blob: video slides). */
  mediaKinds?: Array<'image' | 'video'>;
  fileName?: string;
  fileSizeBytes?: number;
  caption: string;
  scheduledAtMs?: number | null;
  status?: string;
  autoAttachRuleName?: string | null;
  view: InstagramPostPreviewView;
  onViewChange?: (next: InstagramPostPreviewView) => void;
  existingGridPosts?: InstagramGridItem[];
  isGridLoading?: boolean;
  onMediaMeta?: (meta: InstagramMediaMeta | null) => void;
}

const CAPTION_COLLAPSE_THRESHOLD = 96;
const META_MAX_IMAGE_BYTES = 8 * 1024 * 1024;

function isSafeMediaUrl(url: string | undefined): url is string {
  if (!url) return false;
  if (url.startsWith('blob:')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isVideoMediaUrl(
  url: string,
  mediaType: 'REELS' | 'IMAGE' | 'CAROUSEL',
): boolean {
  if (mediaType === 'REELS') return true;
  if (mediaType === 'IMAGE') return false;
  return /\.(mp4|mov|webm)(\?|#|$)/i.test(url);
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '';
  const total = Math.round(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatAspectRatioLabel(width: number, height: number): string {
  if (!width || !height) return '';
  const ratio = width / height;
  if (Math.abs(ratio - 9 / 16) < 0.04) return '9:16';
  if (Math.abs(ratio - 4 / 5) < 0.04) return '4:5';
  if (Math.abs(ratio - 1) < 0.04) return '1:1';
  if (Math.abs(ratio - 16 / 9) < 0.04) return '16:9';
  if (Math.abs(ratio - 1.91) < 0.06) return '1.91:1';
  return `${ratio.toFixed(2)}:1`;
}

export function getSchedulerMediaWarning(
  mediaType: 'REELS' | 'IMAGE' | 'CAROUSEL',
  meta: InstagramMediaMeta | null,
  fileSizeBytes?: number,
): string | null {
  if (
    mediaType === 'IMAGE' &&
    typeof fileSizeBytes === 'number' &&
    fileSizeBytes > META_MAX_IMAGE_BYTES
  ) {
    return `Image is ${formatFileSize(fileSizeBytes)}. Meta Instagram publishing rejects feed images over 8 MB.`;
  }

  if (meta && meta.width > 0 && meta.height > 0) {
    const ratio = meta.width / meta.height;
    if (mediaType === 'IMAGE') {
      if (ratio < 0.79) {
        return `Aspect ratio is ${formatAspectRatioLabel(meta.width, meta.height)} (taller than 4:5). Instagram may reject or crop this feed image.`;
      }
      if (ratio > 1.92) {
        return `Aspect ratio is ${formatAspectRatioLabel(meta.width, meta.height)} (wider than 1.91:1). Instagram may reject or crop this feed image.`;
      }
    }
    if (mediaType === 'CAROUSEL') {
      if (ratio < 0.79) {
        return `Cover slide ratio is ${formatAspectRatioLabel(meta.width, meta.height)} (taller than 4:5). Instagram crops carousel posts to between 4:5 and 1.91:1.`;
      }
      if (ratio > 1.92) {
        return `Cover slide ratio is ${formatAspectRatioLabel(meta.width, meta.height)} (wider than 1.91:1). Instagram crops carousel posts to between 4:5 and 1.91:1.`;
      }
      if (typeof meta.durationSec === 'number' && meta.durationSec > 60) {
        return `Carousel video is ${formatDuration(meta.durationSec)}. Meta Instagram carousel video slides allow up to 60 seconds.`;
      }
    }
    if (mediaType === 'REELS') {
      if (ratio > 1.05) {
        return `Video is landscape (${formatAspectRatioLabel(meta.width, meta.height)}). Instagram Reels perform best in 9:16 vertical and will crop horizontally.`;
      }
      if (typeof meta.durationSec === 'number' && meta.durationSec > 900) {
        return `Video is ${formatDuration(meta.durationSec)}. Meta Instagram Reels allow up to 15 minutes.`;
      }
      if (typeof meta.durationSec === 'number' && meta.durationSec > 90) {
        return `Video is ${formatDuration(meta.durationSec)}. Reels under 90 seconds typically reach wider non-follower audiences.`;
      }
    }
  }

  return null;
}

function renderCaptionTokens(caption: string, accentColor: string): ReactNode[] {
  const parts = caption.split(/(#[\w\u00C0-\u024F]+|@[\w.]+)/g);
  return parts.map((part, idx) => {
    if (
      (part.startsWith('#') && part.length > 1) ||
      (part.startsWith('@') && part.length > 1)
    ) {
      return (
        <span key={idx} style={{ color: accentColor }}>
          {part}
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function formatSubtitle(
  scheduledAtMs: number | null | undefined,
  status: string | undefined,
): string {
  if (status === 'published') return 'Published';
  if (status === 'publishing') return 'Publishing now';
  if (status === 'failed') return 'Publish failed';
  if (scheduledAtMs && Number.isFinite(scheduledAtMs)) {
    const formatted = new Date(scheduledAtMs).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
    return `Scheduled · ${formatted}`;
  }
  return 'Draft preview';
}

function CreatorAvatar({
  profilePicUrl,
  initials,
  size,
  bgColor,
}: {
  profilePicUrl: string | null;
  initials: string;
  size: number;
  bgColor: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [profilePicUrl]);

  if (profilePicUrl && isSafeMediaUrl(profilePicUrl) && !imgFailed) {
    return (
      <img
        src={profilePicUrl}
        alt=""
        onError={() => setImgFailed(true)}
        style={{
          width: size,
          height: size,
          borderRadius: 999,
          objectFit: 'cover',
          flexShrink: 0,
          backgroundColor: bgColor,
        }}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        borderRadius: 999,
        backgroundColor: '#521FE6',
        color: '#FFFFFF',
        fontSize: Math.max(8, Math.round(size * 0.36)),
        fontWeight: 600,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        letterSpacing: '-0.02em',
      }}
    >
      {initials}
    </span>
  );
}

function GridTileImage({
  item,
  surfaceBg,
  mutedText,
}: {
  item: InstagramGridItem;
  surfaceBg: string;
  mutedText: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [item.thumbnailUrl]);

  const hasValidUrl = isSafeMediaUrl(item.thumbnailUrl) && !failed;

  return (
    <div
      style={{
        position: 'relative',
        aspectRatio: '3 / 4',
        backgroundColor: surfaceBg,
        overflow: 'hidden',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {hasValidUrl ? (
        <img
          src={item.thumbnailUrl}
          alt=""
          loading="lazy"
          onError={() => setFailed(true)}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            display: 'block',
          }}
        />
      ) : item.mediaType === 'VIDEO' ? (
        <Film size={16} strokeWidth={1.5} color={mutedText} aria-hidden="true" />
      ) : (
        <ImageIcon size={16} strokeWidth={1.5} color={mutedText} aria-hidden="true" />
      )}
      {item.mediaType === 'VIDEO' && (
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: 5,
            right: 5,
            color: '#FFFFFF',
            filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.65))',
          }}
        >
          <Film size={11} strokeWidth={2} />
        </span>
      )}
      {item.mediaType === 'CAROUSEL_ALBUM' && (
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: 5,
            right: 5,
            color: '#FFFFFF',
            filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.65))',
          }}
        >
          <Layers size={11} strokeWidth={2} />
        </span>
      )}
    </div>
  );
}

/**
 * Titanium iPhone 16 Pro Instagram Post Preview for the Scheduler.
 * Supports Reel player (9:16), Feed post (clamped crop + caption fold),
 * and 3-column Profile Grid preview alongside real live Instagram posts.
 */
export function InstagramPostPreview({
  username,
  accountName,
  profilePicUrl,
  mediaType,
  mediaUrls,
  mediaKinds,
  fileName,
  fileSizeBytes,
  caption,
  scheduledAtMs,
  status,
  autoAttachRuleName,
  view,
  onViewChange,
  existingGridPosts = [],
  isGridLoading = false,
  onMediaMeta,
}: InstagramPostPreviewProps) {
  const { mode } = useThemeMode();
  const isDark = mode === 'dark';

  const mediaPairs = useMemo(
    () =>
      mediaUrls
        .map((url, idx) => ({ url, kind: mediaKinds?.[idx] }))
        .filter((entry): entry is { url: string; kind: 'image' | 'video' | undefined } =>
          isSafeMediaUrl(entry.url),
        ),
    [mediaUrls, mediaKinds],
  );
  const safeUrls = useMemo(() => mediaPairs.map((p) => p.url), [mediaPairs]);
  const [carouselIdx, setCarouselIdx] = useState(0);
  const [liked, setLiked] = useState(false);
  const [saved, setSaved] = useState(false);
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const [mediaFailed, setMediaFailed] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(true);
  const [videoProgress, setVideoProgress] = useState(0);
  const [aspectRatio, setAspectRatio] = useState<number | null>(null);
  const [slideOneAspectRatio, setSlideOneAspectRatio] = useState<number | null>(
    null,
  );
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastTapRef = useRef<number>(0);

  const clampedIdx =
    safeUrls.length > 0 ? Math.min(carouselIdx, safeUrls.length - 1) : 0;
  const activePair = mediaPairs[clampedIdx];
  const activeUrl = activePair?.url;
  const activeIsVideo = Boolean(
    activeUrl &&
      (activePair?.kind
        ? activePair.kind === 'video'
        : isVideoMediaUrl(activeUrl, mediaType)),
  );

  useEffect(() => {
    setCarouselIdx((curr) =>
      mediaPairs.length > 0 ? Math.min(curr, mediaPairs.length - 1) : 0,
    );
  }, [mediaPairs.length, mediaType]);

  useEffect(() => {
    setSlideOneAspectRatio(null);
  }, [mediaPairs[0]?.url, mediaType]);

  useEffect(() => {
    setMediaFailed(false);
    setVideoProgress(0);
    setIsPlaying(true);
    setAspectRatio(null);
  }, [activeUrl, mediaType]);

  useEffect(() => {
    setCaptionExpanded(false);
  }, [caption === '']);

  const effectiveView: InstagramPostPreviewView =
    view === 'reel' && mediaType !== 'REELS' ? 'feed' : view;
  const isReelMode = effectiveView === 'reel';

  const screenBg = isReelMode ? '#000000' : isDark ? '#000000' : '#FFFFFF';
  const screenText = isReelMode ? '#FFFFFF' : isDark ? '#F5F5F5' : '#0F0F10';
  const mutedText = isReelMode
    ? 'rgba(255,255,255,0.72)'
    : isDark
      ? '#A1A1AA'
      : '#71717A';
  const hairline = isReelMode
    ? 'rgba(255,255,255,0.16)'
    : isDark
      ? 'rgba(255,255,255,0.12)'
      : 'rgba(0,0,0,0.09)';
  const surfaceBg = isDark ? '#161618' : '#F4F4F5';
  const captionAccent = isReelMode
    ? '#E0F1FF'
    : isDark
      ? '#7AB8FF'
      : '#00376B';

  const cleanHandle = username.replace(/^@/, '').trim() || 'your_account';
  const displayName = (accountName || cleanHandle).trim();
  const initials = cleanHandle.slice(0, 2).toUpperCase();
  const subtitleText = formatSubtitle(scheduledAtMs, status);
  const trimmedCaption = caption.trim();
  const hasLongCaption =
    trimmedCaption.length > CAPTION_COLLAPSE_THRESHOLD ||
    trimmedCaption.split('\n').length > 2;
  const shouldTruncateCaption = hasLongCaption && !captionExpanded;
  const displayedCaption = shouldTruncateCaption
    ? trimmedCaption
        .split('\n')
        .slice(0, 2)
        .join('\n')
        .slice(0, CAPTION_COLLAPSE_THRESHOLD)
        .trimEnd()
    : trimmedCaption;

  function handleVideoTogglePlay() {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play().catch(() => {});
      setIsPlaying(true);
    } else {
      el.pause();
      setIsPlaying(false);
    }
  }

  function handleVideoToggleMute() {
    const el = videoRef.current;
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (el) el.muted = nextMuted;
  }

  function handleDoubleTapLike() {
    const now = Date.now();
    if (now - lastTapRef.current < 280) {
      setLiked(true);
    }
    lastTapRef.current = now;
  }

  function handleImgLoad(e: React.SyntheticEvent<HTMLImageElement>) {
    const { naturalWidth, naturalHeight } = e.currentTarget;
    if (naturalWidth > 0 && naturalHeight > 0) {
      const ratio = naturalWidth / naturalHeight;
      setAspectRatio(ratio);
      if (clampedIdx === 0) setSlideOneAspectRatio(ratio);
      onMediaMeta?.({ width: naturalWidth, height: naturalHeight });
    }
  }

  function handleVideoMetadata(e: React.SyntheticEvent<HTMLVideoElement>) {
    const { videoWidth, videoHeight, duration } = e.currentTarget;
    if (videoWidth > 0 && videoHeight > 0) {
      const ratio = videoWidth / videoHeight;
      setAspectRatio(ratio);
      if (clampedIdx === 0) setSlideOneAspectRatio(ratio);
      onMediaMeta?.({
        width: videoWidth,
        height: videoHeight,
        durationSec: Number.isFinite(duration) ? duration : undefined,
      });
    }
  }

  function handleMediaError() {
    setMediaFailed(true);
    onMediaMeta?.(null);
  }

  const effectiveFeedRatio =
    mediaType === 'CAROUSEL' ? (slideOneAspectRatio ?? aspectRatio) : aspectRatio;
  const clampedFeedAspect =
    mediaType === 'REELS'
      ? '4 / 5'
      : effectiveFeedRatio
        ? String(Math.min(1.91, Math.max(0.8, effectiveFeedRatio)))
        : '4 / 5';

  const placeholderText =
    mediaType === 'REELS'
      ? 'Upload an MP4 or MOV Reel'
      : mediaType === 'CAROUSEL'
        ? 'No carousel media available'
        : 'Upload a JPG, PNG, or WebP image';

  const unavailableState = (darkOverlay: boolean) => (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        padding: 20,
        textAlign: 'center',
        color: darkOverlay ? 'rgba(255,255,255,0.78)' : mutedText,
        width: '100%',
        height: '100%',
      }}
    >
      {mediaType === 'REELS' ? (
        <Film size={26} strokeWidth={1.5} aria-hidden="true" />
      ) : (
        <ImageIcon size={26} strokeWidth={1.5} aria-hidden="true" />
      )}
      <span style={{ fontSize: 11.5, fontWeight: 600 }}>
        {mediaFailed ? 'Preview unavailable in this browser' : placeholderText}
      </span>
      {(fileName || fileSizeBytes) && (
        <span style={{ fontSize: 10.5, opacity: 0.78, overflowWrap: 'anywhere' }}>
          {[fileName, fileSizeBytes ? formatFileSize(fileSizeBytes) : '']
            .filter(Boolean)
            .join(' · ')}
        </span>
      )}
      {mediaFailed && (
        <span style={{ fontSize: 10, opacity: 0.72, maxWidth: 210, lineHeight: 1.35 }}>
          {mediaType === 'REELS'
            ? 'Some MOV/HEVC codecs cannot play on desktop browsers, or media was already removed.'
            : 'The image file could not be loaded for preview.'}
        </span>
      )}
    </div>
  );

  const visibleGridSlots = Math.max(9, existingGridPosts.length + 1);
  const fillerCount = Math.max(0, visibleGridSlots - 1 - existingGridPosts.length);

  return (
    <IphoneMockup
      ariaLabel={`iPhone Instagram ${effectiveView} preview`}
      screenBg={screenBg}
      screenText={screenText}
      statusBarTextColor={isReelMode ? '#FFFFFF' : screenText}
      homeIndicatorColor={
        isReelMode
          ? 'rgba(255,255,255,0.45)'
          : isDark
            ? 'rgba(255,255,255,0.36)'
            : 'rgba(0,0,0,0.28)'
      }
    >
      {/* 1. Full-bleed Instagram Reels View */}
      {effectiveView === 'reel' && (
        <div
          style={{
            flex: 1,
            minHeight: 0,
            position: 'relative',
            overflow: 'hidden',
            backgroundColor: '#000000',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {activeUrl && !mediaFailed ? (
            <video
              ref={videoRef}
              key={activeUrl}
              src={activeUrl}
              autoPlay
              loop
              muted={isMuted}
              playsInline
              onLoadedMetadata={handleVideoMetadata}
              onError={handleMediaError}
              onTimeUpdate={(e) => {
                const { currentTime, duration } = e.currentTarget;
                if (duration > 0) setVideoProgress((currentTime / duration) * 100);
              }}
              onClick={handleVideoTogglePlay}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                display: 'block',
                cursor: 'pointer',
              }}
            />
          ) : (
            unavailableState(true)
          )}

          {/* Top Reels Chrome */}
          <div
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              padding: '8px 14px 20px',
              background:
                'linear-gradient(180deg, rgba(0,0,0,0.58) 0%, rgba(0,0,0,0) 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              pointerEvents: 'none',
            }}
          >
            <span
              style={{
                fontSize: 15,
                fontWeight: 700,
                color: '#FFFFFF',
                letterSpacing: '-0.02em',
              }}
            >
              Reels
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, pointerEvents: 'auto' }}>
              {activeUrl && !mediaFailed && (
                <button
                  type="button"
                  aria-label={isMuted ? 'Unmute Reel preview' : 'Mute Reel preview'}
                  onClick={handleVideoToggleMute}
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 999,
                    border: 0,
                    backgroundColor: 'rgba(0,0,0,0.45)',
                    color: '#FFFFFF',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  {isMuted ? (
                    <VolumeX size={14} strokeWidth={2} />
                  ) : (
                    <Volume2 size={14} strokeWidth={2} />
                  )}
                </button>
              )}
              <Camera size={18} strokeWidth={1.9} color="#FFFFFF" aria-hidden="true" />
            </div>
          </div>

          {/* Center Paused Indicator */}
          {activeUrl && !mediaFailed && !isPlaying && (
            <button
              type="button"
              aria-label="Play Reel preview"
              onClick={handleVideoTogglePlay}
              style={{
                position: 'absolute',
                width: 48,
                height: 48,
                borderRadius: 999,
                border: '1px solid rgba(255,255,255,0.28)',
                backgroundColor: 'rgba(0,0,0,0.46)',
                color: '#FFFFFF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <Play size={20} strokeWidth={2} fill="#FFFFFF" style={{ marginLeft: 2 }} />
            </button>
          )}

          {/* Bottom Gradient Scrim */}
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              height: 190,
              background:
                'linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.52) 48%, rgba(0,0,0,0.86) 100%)',
              pointerEvents: 'none',
            }}
          />

          {/* Right Action Rail */}
          <div
            style={{
              position: 'absolute',
              right: 10,
              bottom: 16,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 15,
              color: '#FFFFFF',
            }}
          >
            <button
              type="button"
              aria-label={liked ? 'Unlike Reel' : 'Like Reel'}
              onClick={() => setLiked((v) => !v)}
              style={{
                background: 'transparent',
                border: 0,
                padding: 0,
                color: liked ? '#FF3040' : '#FFFFFF',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 2,
                cursor: 'pointer',
              }}
            >
              <Heart
                size={21}
                strokeWidth={1.9}
                fill={liked ? '#FF3040' : 'none'}
              />
              {liked && (
                <span style={{ fontSize: 9.5, fontWeight: 600, color: '#FFFFFF' }}>
                  1
                </span>
              )}
            </button>
            <MessageCircle size={20} strokeWidth={1.9} aria-hidden="true" />
            <Send size={19} strokeWidth={1.9} aria-hidden="true" />
            <MoreHorizontal size={19} strokeWidth={1.9} aria-hidden="true" />
            <div
              aria-hidden="true"
              style={{
                width: 24,
                height: 24,
                borderRadius: 6,
                border: '1.5px solid #FFFFFF',
                overflow: 'hidden',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: '#18181B',
              }}
            >
              <CreatorAvatar
                profilePicUrl={profilePicUrl}
                initials={initials}
                size={24}
                bgColor="#18181B"
              />
            </div>
          </div>

          {/* Bottom Author, Caption & Audio */}
          <div
            style={{
              position: 'absolute',
              left: 12,
              right: 52,
              bottom: 14,
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
              textAlign: 'left',
              color: '#FFFFFF',
            }}
          >
            {autoAttachRuleName && (
              <div
                style={{
                  alignSelf: 'flex-start',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: '2px 7px',
                  borderRadius: 999,
                  backgroundColor: 'rgba(82,31,230,0.88)',
                  border: '1px solid rgba(255,255,255,0.22)',
                  fontSize: 9.5,
                  fontWeight: 600,
                  maxWidth: '100%',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                <Sparkles size={9} strokeWidth={2} aria-hidden="true" />
                <span>Auto-DM: {autoAttachRuleName}</span>
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
              <CreatorAvatar
                profilePicUrl={profilePicUrl}
                initials={initials}
                size={26}
                bgColor="#18181B"
              />
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {cleanHandle}
              </span>
              <span
                aria-hidden="true"
                style={{
                  fontSize: 10,
                  fontWeight: 600,
                  padding: '2px 7px',
                  borderRadius: 6,
                  border: '1px solid rgba(255,255,255,0.65)',
                  flexShrink: 0,
                }}
              >
                Follow
              </span>
            </div>

            {trimmedCaption ? (
              <div
                style={{
                  fontSize: 11.5,
                  lineHeight: 1.35,
                  maxHeight: captionExpanded ? 140 : 48,
                  overflowY: captionExpanded ? 'auto' : 'hidden',
                  whiteSpace: 'pre-wrap',
                  overflowWrap: 'break-word',
                }}
              >
                {renderCaptionTokens(displayedCaption, captionAccent)}
                {shouldTruncateCaption && (
                  <>
                    {'… '}
                    <button
                      type="button"
                      onClick={() => setCaptionExpanded(true)}
                      style={{
                        border: 0,
                        background: 'transparent',
                        padding: 0,
                        color: 'rgba(255,255,255,0.82)',
                        fontSize: 11.5,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      more
                    </button>
                  </>
                )}
                {hasLongCaption && captionExpanded && (
                  <>
                    {' '}
                    <button
                      type="button"
                      onClick={() => setCaptionExpanded(false)}
                      style={{
                        border: 0,
                        background: 'transparent',
                        padding: 0,
                        color: 'rgba(255,255,255,0.82)',
                        fontSize: 11.5,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      less
                    </button>
                  </>
                )}
              </div>
            ) : (
              <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.62)' }}>
                Your caption and hashtags appear here
              </div>
            )}

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 5,
                fontSize: 10,
                color: 'rgba(255,255,255,0.86)',
                overflow: 'hidden',
                whiteSpace: 'nowrap',
                textOverflow: 'ellipsis',
              }}
            >
              <Music2 size={10} strokeWidth={2} aria-hidden="true" />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                Original audio · {cleanHandle}
              </span>
            </div>
          </div>

          {/* Live Playback Progress Track */}
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              height: 2,
              backgroundColor: 'rgba(255,255,255,0.22)',
            }}
          >
            <div
              style={{
                height: '100%',
                width: `${Math.min(100, Math.max(0, videoProgress))}%`,
                backgroundColor: '#FFFFFF',
                transition: 'width 120ms linear',
              }}
            />
          </div>
        </div>
      )}

      {/* 2. Instagram Feed Post View */}
      {effectiveView === 'feed' && (
        <>
          {/* Instagram App Top Bar */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '4px 14px 7px',
              borderBottom: `1px solid ${hairline}`,
              flexShrink: 0,
            }}
          >
            <span
              style={{
                fontSize: 14,
                fontWeight: 700,
                letterSpacing: '-0.025em',
              }}
            >
              Instagram
            </span>
            <div
              aria-hidden="true"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                opacity: 0.85,
              }}
            >
              <Heart size={16} strokeWidth={1.8} />
              <Send size={15} strokeWidth={1.8} />
            </div>
          </div>

          {/* Scrollable Feed Content */}
          <div
            style={{
              flex: 1,
              minHeight: 0,
              overflowY: 'auto',
              scrollbarWidth: 'thin',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            {/* Author Row */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 12px',
                flexShrink: 0,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                <CreatorAvatar
                  profilePicUrl={profilePicUrl}
                  initials={initials}
                  size={28}
                  bgColor={surfaceBg}
                />
                <div style={{ minWidth: 0, textAlign: 'left' }}>
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 600,
                      lineHeight: 1.2,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {cleanHandle}
                  </div>
                  <div
                    style={{
                      fontSize: 9.5,
                      color: mutedText,
                      lineHeight: 1.25,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {subtitleText}
                  </div>
                </div>
              </div>
              <MoreHorizontal size={16} strokeWidth={1.8} aria-hidden="true" />
            </div>

            {/* Post Media Frame */}
            <div
              onClick={activeIsVideo ? undefined : handleDoubleTapLike}
              style={{
                position: 'relative',
                width: '100%',
                aspectRatio: clampedFeedAspect,
                maxHeight: 356,
                backgroundColor: activeUrl && !mediaFailed ? '#000000' : surfaceBg,
                borderTop: `1px solid ${hairline}`,
                borderBottom: `1px solid ${hairline}`,
                overflow: 'hidden',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {activeUrl && !mediaFailed ? (
                activeIsVideo ? (
                  <>
                    <video
                      ref={videoRef}
                      key={activeUrl}
                      src={activeUrl}
                      autoPlay
                      loop
                      muted={isMuted}
                      playsInline
                      onLoadedMetadata={handleVideoMetadata}
                      onError={handleMediaError}
                      onClick={handleVideoTogglePlay}
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                        display: 'block',
                        cursor: 'pointer',
                      }}
                    />
                    <button
                      type="button"
                      aria-label={isMuted ? 'Unmute video preview' : 'Mute video preview'}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleVideoToggleMute();
                      }}
                      style={{
                        position: 'absolute',
                        right: 8,
                        bottom: 8,
                        width: 24,
                        height: 24,
                        borderRadius: 999,
                        border: 0,
                        backgroundColor: 'rgba(0,0,0,0.6)',
                        color: '#FFFFFF',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                      }}
                    >
                      {isMuted ? (
                        <VolumeX size={12} strokeWidth={2} />
                      ) : (
                        <Volume2 size={12} strokeWidth={2} />
                      )}
                    </button>
                  </>
                ) : (
                  <img
                    key={activeUrl}
                    src={activeUrl}
                    alt=""
                    onLoad={handleImgLoad}
                    onError={handleMediaError}
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      display: 'block',
                    }}
                  />
                )
              ) : (
                unavailableState(false)
              )}

              {/* Reel Corner Badge */}
              {mediaType === 'REELS' && activeUrl && !mediaFailed && (
                <span
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    top: 8,
                    right: 8,
                    color: '#FFFFFF',
                    filter: 'drop-shadow(0 1px 3px rgba(0,0,0,0.65))',
                  }}
                >
                  <Film size={15} strokeWidth={2} />
                </span>
              )}

              {/* Carousel Counter & Arrows */}
              {safeUrls.length > 1 && (
                <>
                  <span
                    style={{
                      position: 'absolute',
                      top: 8,
                      right: 8,
                      padding: '2px 7px',
                      borderRadius: 999,
                      backgroundColor: 'rgba(0,0,0,0.65)',
                      color: '#FFFFFF',
                      fontSize: 10,
                      fontWeight: 600,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {clampedIdx + 1}/{safeUrls.length}
                  </span>
                  {clampedIdx > 0 && (
                    <button
                      type="button"
                      aria-label="Previous slide"
                      onClick={(e) => {
                        e.stopPropagation();
                        setCarouselIdx((i) => Math.max(0, i - 1));
                      }}
                      style={{
                        position: 'absolute',
                        left: 6,
                        width: 24,
                        height: 24,
                        borderRadius: 999,
                        border: 0,
                        backgroundColor: 'rgba(0,0,0,0.55)',
                        color: '#FFFFFF',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                      }}
                    >
                      <ChevronLeft size={14} strokeWidth={2} />
                    </button>
                  )}
                  {clampedIdx < safeUrls.length - 1 && (
                    <button
                      type="button"
                      aria-label="Next slide"
                      onClick={(e) => {
                        e.stopPropagation();
                        setCarouselIdx((i) => Math.min(safeUrls.length - 1, i + 1));
                      }}
                      style={{
                        position: 'absolute',
                        right: 6,
                        width: 24,
                        height: 24,
                        borderRadius: 999,
                        border: 0,
                        backgroundColor: 'rgba(0,0,0,0.55)',
                        color: '#FFFFFF',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                      }}
                    >
                      <ChevronRight size={14} strokeWidth={2} />
                    </button>
                  )}
                </>
              )}
            </div>

            {/* Action Row */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 12px 5px',
                flexShrink: 0,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <button
                  type="button"
                  aria-label={liked ? 'Unlike post' : 'Like post'}
                  onClick={() => setLiked((v) => !v)}
                  style={{
                    background: 'transparent',
                    border: 0,
                    padding: 0,
                    color: liked ? '#FF3040' : screenText,
                    cursor: 'pointer',
                    display: 'flex',
                  }}
                >
                  <Heart
                    size={19}
                    strokeWidth={1.8}
                    fill={liked ? '#FF3040' : 'none'}
                  />
                </button>
                <MessageCircle size={19} strokeWidth={1.8} aria-hidden="true" />
                <Send size={17} strokeWidth={1.8} aria-hidden="true" />
              </div>

              {safeUrls.length > 1 && (
                <div aria-hidden="true" style={{ display: 'flex', gap: 3 }}>
                  {safeUrls.slice(0, 10).map((_, idx) => (
                    <span
                      key={idx}
                      style={{
                        width: 4.5,
                        height: 4.5,
                        borderRadius: 999,
                        backgroundColor:
                          idx === clampedIdx ? '#0095F6' : mutedText,
                        opacity: idx === clampedIdx ? 1 : 0.4,
                      }}
                    />
                  ))}
                </div>
              )}

              <button
                type="button"
                aria-label={saved ? 'Unsave post' : 'Save post'}
                onClick={() => setSaved((v) => !v)}
                style={{
                  background: 'transparent',
                  border: 0,
                  padding: 0,
                  color: screenText,
                  cursor: 'pointer',
                  display: 'flex',
                }}
              >
                <Bookmark
                  size={19}
                  strokeWidth={1.8}
                  fill={saved ? screenText : 'none'}
                />
              </button>
            </div>

            {/* Caption & Metadata */}
            <div
              style={{
                padding: '0 12px 12px',
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
                textAlign: 'left',
                fontSize: 11.5,
                lineHeight: 1.38,
              }}
            >
              {liked && (
                <div style={{ fontSize: 11, fontWeight: 600 }}>1 like</div>
              )}

              <div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'break-word' }}>
                <strong style={{ fontWeight: 600 }}>{cleanHandle}</strong>{' '}
                {trimmedCaption ? (
                  <>
                    {renderCaptionTokens(displayedCaption, captionAccent)}
                    {shouldTruncateCaption && (
                      <>
                        {'… '}
                        <button
                          type="button"
                          onClick={() => setCaptionExpanded(true)}
                          style={{
                            border: 0,
                            background: 'transparent',
                            padding: 0,
                            color: mutedText,
                            fontSize: 11.5,
                            cursor: 'pointer',
                          }}
                        >
                          more
                        </button>
                      </>
                    )}
                    {hasLongCaption && captionExpanded && (
                      <>
                        {' '}
                        <button
                          type="button"
                          onClick={() => setCaptionExpanded(false)}
                          style={{
                            border: 0,
                            background: 'transparent',
                            padding: 0,
                            color: mutedText,
                            fontSize: 11.5,
                            cursor: 'pointer',
                          }}
                        >
                          less
                        </button>
                      </>
                    )}
                  </>
                ) : (
                  <span style={{ color: mutedText }}>
                    Your caption and hashtags appear here
                  </span>
                )}
              </div>

              {autoAttachRuleName && (
                <div
                  style={{
                    marginTop: 2,
                    alignSelf: 'flex-start',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '2px 7px',
                    borderRadius: 999,
                    backgroundColor: isDark
                      ? 'rgba(82,31,230,0.28)'
                      : 'rgba(82,31,230,0.1)',
                    color: isDark ? '#C4B5FD' : '#521FE6',
                    fontSize: 10,
                    fontWeight: 600,
                    maxWidth: '100%',
                  }}
                >
                  <Sparkles size={10} strokeWidth={2} aria-hidden="true" />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    Auto-DM: {autoAttachRuleName}
                  </span>
                </div>
              )}

              <div style={{ fontSize: 9.5, color: mutedText, marginTop: 1 }}>
                {subtitleText}
              </div>
            </div>
          </div>

          {/* Instagram Bottom Tab Bar */}
          <div
            aria-hidden="true"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-around',
              padding: '7px 8px 4px',
              borderTop: `1px solid ${hairline}`,
              flexShrink: 0,
            }}
          >
            <Home size={18} strokeWidth={2.2} />
            <Search size={18} strokeWidth={1.7} opacity={0.78} />
            <PlusSquare size={18} strokeWidth={1.7} opacity={0.78} />
            <Film size={18} strokeWidth={1.7} opacity={0.78} />
            <CreatorAvatar
              profilePicUrl={profilePicUrl}
              initials={initials}
              size={20}
              bgColor={surfaceBg}
            />
          </div>
        </>
      )}

      {/* 3. Instagram Profile Grid View */}
      {effectiveView === 'grid' && (
        <>
          {/* Profile Header Bar */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '4px 14px 7px',
              borderBottom: `1px solid ${hairline}`,
              flexShrink: 0,
            }}
          >
            <span
              style={{
                fontSize: 13.5,
                fontWeight: 700,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {cleanHandle}
            </span>
            <MoreHorizontal size={16} strokeWidth={1.8} aria-hidden="true" />
          </div>

          <div
            style={{
              flex: 1,
              minHeight: 0,
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            {/* Compact Profile Identity Strip */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '12px 14px 10px',
              }}
            >
              <CreatorAvatar
                profilePicUrl={profilePicUrl}
                initials={initials}
                size={50}
                bgColor={surfaceBg}
              />
              <div style={{ minWidth: 0, textAlign: 'left', flex: 1 }}>
                <div
                  style={{
                    fontSize: 12.5,
                    fontWeight: 600,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {displayName}
                </div>
                <div style={{ fontSize: 10.5, color: mutedText, marginTop: 1 }}>
                  @{cleanHandle}
                </div>
                <div style={{ fontSize: 10, color: mutedText, marginTop: 2 }}>
                  Preview shows this post first
                </div>
              </div>
            </div>

            {/* Grid Tab Bar */}
            <div
              aria-hidden="true"
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                borderTop: `1px solid ${hairline}`,
                borderBottom: `1px solid ${hairline}`,
                flexShrink: 0,
              }}
            >
              <div
                style={{
                  padding: '7px 0',
                  display: 'flex',
                  justifyContent: 'center',
                  borderBottom: `1.5px solid ${screenText}`,
                }}
              >
                <Grid3x3 size={15} strokeWidth={2} />
              </div>
              <div
                style={{
                  padding: '7px 0',
                  display: 'flex',
                  justifyContent: 'center',
                  color: mutedText,
                }}
              >
                <Film size={15} strokeWidth={1.7} />
              </div>
            </div>

            {/* 3-Column Instagram 3:4 Grid */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                gap: 1.5,
                backgroundColor: screenBg,
                flex: 1,
              }}
            >
              {/* New / Scheduled Post Slot (Top-Left) */}
              <button
                type="button"
                aria-label="Open scheduled post preview"
                onClick={() =>
                  onViewChange?.(mediaType === 'REELS' ? 'reel' : 'feed')
                }
                style={{
                  position: 'relative',
                  aspectRatio: '3 / 4',
                  padding: 0,
                  border: 0,
                  backgroundColor: surfaceBg,
                  overflow: 'hidden',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: onViewChange ? 'pointer' : 'default',
                }}
              >
                {activeUrl && !mediaFailed ? (
                  activeIsVideo ? (
                    <video
                      key={activeUrl}
                      src={activeUrl}
                      muted
                      playsInline
                      preload="metadata"
                      onLoadedMetadata={handleVideoMetadata}
                      onError={handleMediaError}
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                        display: 'block',
                      }}
                    />
                  ) : (
                    <img
                      key={activeUrl}
                      src={activeUrl}
                      alt=""
                      onLoad={handleImgLoad}
                      onError={handleMediaError}
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                        display: 'block',
                      }}
                    />
                  )
                ) : (
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 3,
                      color: mutedText,
                      padding: 6,
                    }}
                  >
                    {mediaType === 'REELS' ? (
                      <Film size={16} strokeWidth={1.6} />
                    ) : (
                      <ImageIcon size={16} strokeWidth={1.6} />
                    )}
                    <span style={{ fontSize: 9, fontWeight: 600 }}>New</span>
                  </div>
                )}

              {/* Carousel Corner Badge in Grid */}
              {mediaType === 'CAROUSEL' && (
                <span
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    top: 5,
                    right: 5,
                    color: '#FFFFFF',
                    filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.65))',
                  }}
                >
                  <Layers size={11} strokeWidth={2} />
                </span>
              )}

              <span
                style={{
                  position: 'absolute',
                  left: 4,
                  bottom: 4,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 2.5,
                  padding: '2px 5px',
                  borderRadius: 4,
                  backgroundColor: 'rgba(82,31,230,0.92)',
                  color: '#FFFFFF',
                  fontSize: 8.5,
                  fontWeight: 600,
                  letterSpacing: '0.01em',
                }}
              >
                <Clock size={8} strokeWidth={2.2} aria-hidden="true" />
                <span>{status === 'published' ? 'Live' : 'Next'}</span>
                </span>

                {mediaType === 'REELS' && (
                  <span
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      top: 5,
                      right: 5,
                      color: '#FFFFFF',
                      filter: 'drop-shadow(0 1px 2px rgba(0,0,0,0.65))',
                    }}
                  >
                    <Film size={11} strokeWidth={2} />
                  </span>
                )}
              </button>

              {/* Existing Live Instagram Posts */}
              {existingGridPosts.slice(0, 11).map((item) => (
                <GridTileImage
                  key={item.id}
                  item={item}
                  surfaceBg={surfaceBg}
                  mutedText={mutedText}
                />
              ))}

              {/* Subtle Empty / Loading Slots */}
              {Array.from({ length: Math.min(8, fillerCount) }).map((_, idx) => (
                <div
                  key={`slot-${idx}`}
                  aria-hidden="true"
                  style={{
                    aspectRatio: '3 / 4',
                    backgroundColor: surfaceBg,
                    opacity: isGridLoading ? 0.65 : 0.35,
                  }}
                />
              ))}
            </div>
          </div>

          {/* Instagram Bottom Tab Bar */}
          <div
            aria-hidden="true"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-around',
              padding: '7px 8px 4px',
              borderTop: `1px solid ${hairline}`,
              flexShrink: 0,
            }}
          >
            <Home size={18} strokeWidth={1.7} opacity={0.78} />
            <Search size={18} strokeWidth={1.7} opacity={0.78} />
            <PlusSquare size={18} strokeWidth={1.7} opacity={0.78} />
            <Film size={18} strokeWidth={1.7} opacity={0.78} />
            <CreatorAvatar
              profilePicUrl={profilePicUrl}
              initials={initials}
              size={20}
              bgColor={surfaceBg}
            />
          </div>
        </>
      )}
    </IphoneMockup>
  );
}
