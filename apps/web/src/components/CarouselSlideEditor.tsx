import { useEffect, useMemo, useRef } from 'react';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import { FileInput } from '@astryxdesign/core/FileInput';
import { VStack } from '@astryxdesign/core/VStack';
import { HStack } from '@astryxdesign/core/HStack';
import { Text } from '@astryxdesign/core/Text';
import { Badge } from '@astryxdesign/core/Badge';
import { Banner } from '@astryxdesign/core/Banner';
import { IconButton } from '@astryxdesign/core/IconButton';
import { List, ListItem } from '@astryxdesign/core/List';
import { apiFetch } from '../lib/api';
import {
  isAllowedCarouselFile,
  isVideoFile,
  MAX_CAROUSEL_SLIDES,
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  MIN_CAROUSEL_SLIDES,
} from '../lib/media';
import {
  formatAspectRatioLabel,
  formatDuration,
  formatFileSize,
  type InstagramMediaMeta,
} from './InstagramPostPreview';
import { MediaThumb } from './MediaThumb';

export type CarouselSlide =
  | {
      kind: 'existing';
      id: string;
      r2Key: string;
      url: string;
      isVideo: boolean;
      meta?: InstagramMediaMeta | null;
    }
  | {
      kind: 'new';
      id: string;
      file: File;
      previewUrl: string;
      isVideo: boolean;
      meta?: InstagramMediaMeta | null;
    };

export function createNewCarouselSlide(file: File): CarouselSlide {
  return {
    kind: 'new',
    id: `slide_${crypto.randomUUID()}`,
    file,
    previewUrl: URL.createObjectURL(file),
    isVideo: isVideoFile(file),
    meta: null,
  };
}

export function revokeCarouselSlideUrls(slides: CarouselSlide[]): void {
  for (const slide of slides) {
    if (slide.kind === 'new') {
      URL.revokeObjectURL(slide.previewUrl);
    }
  }
}

export function getCarouselSlideUrl(slide: CarouselSlide): string {
  return slide.kind === 'existing' ? slide.url : slide.previewUrl;
}

export function getCarouselValidationError(
  slides: CarouselSlide[],
): string | null {
  if (slides.length < MIN_CAROUSEL_SLIDES) {
    return `Add at least ${MIN_CAROUSEL_SLIDES} slides for a carousel post.`;
  }
  if (slides.length > MAX_CAROUSEL_SLIDES) {
    return `Instagram carousels support up to ${MAX_CAROUSEL_SLIDES} slides.`;
  }
  for (let i = 0; i < slides.length; i++) {
    const slide = slides[i]!;
    if (slide.kind === 'new') {
      if (!isAllowedCarouselFile(slide.file)) {
        return `Slide ${i + 1} (${slide.file.name}) must be JPG, PNG, WebP, MP4, or MOV.`;
      }
      if (!slide.isVideo && slide.file.size > MAX_IMAGE_BYTES) {
        return `Slide ${i + 1} exceeds Instagram's 8 MB image limit.`;
      }
      if (slide.isVideo && slide.file.size > MAX_VIDEO_BYTES) {
        return `Slide ${i + 1} exceeds the 100 MB video upload limit.`;
      }
    }
  }
  return null;
}

export function getCarouselWarnings(slides: CarouselSlide[]): string[] {
  const warnings: string[] = [];
  if (slides.length === 0) return warnings;

  const cover = slides[0]!;
  if (
    cover.meta &&
    cover.meta.width > 0 &&
    cover.meta.height > 0
  ) {
    const coverRatio = cover.meta.width / cover.meta.height;
    if (coverRatio < 0.79) {
      warnings.push(
        `Slide 1 (cover) is ${formatAspectRatioLabel(cover.meta.width, cover.meta.height)}, taller than 4:5. Instagram will crop the carousel to 4:5.`,
      );
    } else if (coverRatio > 1.92) {
      warnings.push(
        `Slide 1 (cover) is ${formatAspectRatioLabel(cover.meta.width, cover.meta.height)}, wider than 1.91:1. Instagram will crop the carousel to 1.91:1.`,
      );
    }

    const mismatchedSlides: number[] = [];
    for (let i = 1; i < slides.length; i++) {
      const m = slides[i]!.meta;
      if (m && m.width > 0 && m.height > 0) {
        const ratio = m.width / m.height;
        if (Math.abs(ratio - coverRatio) > 0.14) {
          mismatchedSlides.push(i + 1);
        }
      }
    }
    if (mismatchedSlides.length > 0) {
      warnings.push(
        `Slide${mismatchedSlides.length === 1 ? '' : 's'} ${mismatchedSlides.join(', ')} will be cropped to match Slide 1's aspect ratio on Instagram.`,
      );
    }
  }

  for (let i = 0; i < slides.length; i++) {
    const slide = slides[i]!;
    if (
      slide.isVideo &&
      typeof slide.meta?.durationSec === 'number' &&
      slide.meta.durationSec > 60
    ) {
      warnings.push(
        `Slide ${i + 1} video is ${formatDuration(slide.meta.durationSec)}. Meta carousel videos allow up to 60 seconds.`,
      );
    }
    if (slide.kind === 'new' && slide.file.type === 'image/webp') {
      warnings.push(
        `Slide ${i + 1} is WebP. Meta Instagram publishing works most reliably with JPEG images.`,
      );
    }
  }

  return warnings;
}

/**
 * Upload only newly added carousel slides to cloud storage in order, reporting progress.
 * If any upload fails, cleans up all objects uploaded during this batch so no
 * orphaned files remain in storage.
 */
export async function uploadCarouselSlides(params: {
  igAccountId: string;
  slides: CarouselSlide[];
  onProgress?: (text: string) => void;
}): Promise<{ r2Keys: string[]; newlyUploadedKeys: string[] }> {
  const newSlides = params.slides.filter(
    (s): s is Extract<CarouselSlide, { kind: 'new' }> => s.kind === 'new',
  );
  const uploadedById = new Map<string, string>();
  const newlyUploadedKeys: string[] = [];

  try {
    for (let i = 0; i < newSlides.length; i++) {
      const slide = newSlides[i]!;
      params.onProgress?.(
        `Uploading slide ${i + 1} of ${newSlides.length} (${slide.file.name})`,
      );
      const { uploadUrl, r2Key } = await apiFetch<{
        uploadUrl: string;
        r2Key: string;
      }>('/api/scheduler/upload-url', {
        method: 'POST',
        body: JSON.stringify({
          igAccountId: params.igAccountId,
          mediaType: 'CAROUSEL',
          contentType: slide.file.type,
          fileSizeBytes: slide.file.size,
        }),
      });

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 600_000);
      let putRes: Response;
      try {
        putRes = await fetch(uploadUrl, {
          method: 'PUT',
          headers: { 'Content-Type': slide.file.type },
          body: slide.file,
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }
      if (!putRes.ok) {
        throw new Error(`Upload failed for ${slide.file.name}`);
      }
      uploadedById.set(slide.id, r2Key);
      newlyUploadedKeys.push(r2Key);
    }
  } catch (err) {
    await deleteUploadedKeysBestEffort(newlyUploadedKeys);
    throw err;
  }

  const r2Keys = params.slides.map((s) =>
    s.kind === 'existing' ? s.r2Key : uploadedById.get(s.id)!,
  );
  return { r2Keys, newlyUploadedKeys };
}

export async function deleteUploadedKeysBestEffort(
  keys: string[],
): Promise<void> {
  await Promise.allSettled(
    keys.map((key) =>
      apiFetch(`/api/scheduler/uploads?key=${encodeURIComponent(key)}`, {
        method: 'DELETE',
      }),
    ),
  );
}

function probeSlideMeta(
  url: string,
  isVideo: boolean,
): Promise<InstagramMediaMeta | null> {
  return new Promise((resolve) => {
    if (isVideo) {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.muted = true;
      const done = (meta: InstagramMediaMeta | null) => {
        video.removeAttribute('src');
        video.load();
        resolve(meta);
      };
      video.onloadedmetadata = () => {
        if (video.videoWidth > 0 && video.videoHeight > 0) {
          done({
            width: video.videoWidth,
            height: video.videoHeight,
            durationSec: Number.isFinite(video.duration)
              ? video.duration
              : undefined,
          });
        } else {
          done(null);
        }
      };
      video.onerror = () => done(null);
      video.src = url;
      return;
    }

    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        resolve({ width: img.naturalWidth, height: img.naturalHeight });
      } else {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

interface CarouselSlideEditorProps {
  slides: CarouselSlide[];
  onChange: (next: CarouselSlide[]) => void;
  onError?: (message: string | null) => void;
  isDisabled?: boolean;
}

export function CarouselSlideEditor({
  slides,
  onChange,
  onError,
  isDisabled = false,
}: CarouselSlideEditorProps) {
  const probedIdsRef = useRef<Set<string>>(new Set());
  const slidesRef = useRef(slides);
  const mountedRef = useRef(true);
  slidesRef.current = slides;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Probe dimensions/duration for newly added slides in the background
  useEffect(() => {
    const unprobed = slides.filter(
      (s) => s.meta === null && !probedIdsRef.current.has(s.id),
    );
    if (unprobed.length === 0) return;

    for (const slide of unprobed) {
      probedIdsRef.current.add(slide.id);
      const url = getCarouselSlideUrl(slide);
      void probeSlideMeta(url, slide.isVideo).then((meta) => {
        if (!mountedRef.current || !meta) return;
        const current = slidesRef.current;
        if (!current.some((item) => item.id === slide.id)) return;
        onChange(
          current.map((item) =>
            item.id === slide.id ? { ...item, meta } : item,
          ),
        );
      });
    }
  }, [slides, onChange]);

  const remainingSlots = Math.max(0, MAX_CAROUSEL_SLIDES - slides.length);
  const warnings = useMemo(() => getCarouselWarnings(slides), [slides]);

  function handleAppendFiles(incoming: File | File[] | null) {
    if (!incoming) return;
    const files = Array.isArray(incoming) ? incoming : [incoming];
    if (files.length === 0) return;

    const accepted: CarouselSlide[] = [];
    let rejectedMsg: string | null = null;

    for (const file of files) {
      if (slides.length + accepted.length >= MAX_CAROUSEL_SLIDES) {
        rejectedMsg = `Carousels support up to ${MAX_CAROUSEL_SLIDES} slides. Extra files were skipped.`;
        break;
      }
      if (!isAllowedCarouselFile(file)) {
        rejectedMsg = `${file.name} is not supported. Use JPG, PNG, WebP, MP4, or MOV.`;
        continue;
      }
      const isVid = isVideoFile(file);
      if (!isVid && file.size > MAX_IMAGE_BYTES) {
        rejectedMsg = `${file.name} exceeds Instagram's 8 MB image limit.`;
        continue;
      }
      if (isVid && file.size > MAX_VIDEO_BYTES) {
        rejectedMsg = `${file.name} exceeds the 100 MB video upload limit.`;
        continue;
      }
      accepted.push(createNewCarouselSlide(file));
    }

    onError?.(rejectedMsg);
    if (accepted.length > 0) {
      onChange([...slides, ...accepted]);
    }
  }

  function handleMove(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= slides.length) return;
    const next = [...slides];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved!);
    onChange(next);
  }

  function handleRemove(index: number) {
    const target = slides[index];
    if (target && target.kind === 'new') {
      URL.revokeObjectURL(target.previewUrl);
    }
    const next = slides.filter((_, idx) => idx !== index);
    onChange(next);
    onError?.(null);
  }

  return (
    <VStack gap={3}>
      <FileInput
        label="Carousel slides (2–10 photos or videos)"
        description={
          remainingSlots === 0
            ? `Maximum ${MAX_CAROUSEL_SLIDES} slides added. Remove a slide to replace it.`
            : `${slides.length} / ${MAX_CAROUSEL_SLIDES} slides · JPG, PNG, MP4, or MOV (images ≤ 8 MB, videos ≤ 60s)`
        }
        mode="dropzone"
        isMultiple
        maxFiles={Math.max(1, remainingSlots)}
        isDisabled={isDisabled || remainingSlots === 0}
        disabledMessage="Maximum 10 slides reached"
        accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime"
        maxSize={MAX_VIDEO_BYTES}
        value={null}
        onChange={handleAppendFiles}
        width="100%"
      />

      {slides.length > 0 && (
        <VStack gap={2}>
          <HStack justify="between" align="center" wrap="wrap" gap={2}>
            <Text type="label" weight="medium">
              Slide order
            </Text>
            <Text type="supporting" color="secondary" hasTabularNumbers>
              {slides.length} / {MAX_CAROUSEL_SLIDES} slides · Slide 1 sets the cover crop
            </Text>
          </HStack>

          <List hasDividers density="balanced">
            {slides.map((slide, idx) => {
              const url = getCarouselSlideUrl(slide);
              const detailParts: string[] = [
                slide.isVideo ? 'Video' : 'Photo',
              ];
              if (slide.meta && slide.meta.width > 0 && slide.meta.height > 0) {
                detailParts.push(
                  formatAspectRatioLabel(slide.meta.width, slide.meta.height),
                );
                if (typeof slide.meta.durationSec === 'number') {
                  detailParts.push(formatDuration(slide.meta.durationSec));
                }
              }
              if (slide.kind === 'new') {
                detailParts.push(formatFileSize(slide.file.size));
              } else {
                detailParts.push('Uploaded');
              }

              return (
                <ListItem
                  key={slide.id}
                  startContent={
                    <MediaThumb
                      src={url}
                      mediaType={slide.isVideo ? 'REELS' : 'IMAGE'}
                      isVideo={slide.isVideo}
                      sizeClassName="h-12 w-12"
                    />
                  }
                  label={
                    <HStack gap={2} align="center" wrap="wrap">
                      <Text weight="medium" maxLines={1}>
                        {slide.kind === 'new'
                          ? slide.file.name
                          : `Slide ${idx + 1}`}
                      </Text>
                      <Badge
                        variant={idx === 0 ? 'purple' : 'neutral'}
                        label={idx === 0 ? '1 · Cover' : String(idx + 1)}
                      />
                    </HStack>
                  }
                  description={
                    <Text type="supporting" color="secondary" hasTabularNumbers>
                      {detailParts.filter(Boolean).join(' · ')}
                    </Text>
                  }
                  endContent={
                    <HStack gap={1} align="center">
                      <IconButton
                        variant="ghost"
                        size="sm"
                        label={`Move slide ${idx + 1} earlier`}
                        isDisabled={isDisabled || idx === 0}
                        icon={<ArrowUp size={15} strokeWidth={1.6} />}
                        onClick={() => handleMove(idx, -1)}
                      />
                      <IconButton
                        variant="ghost"
                        size="sm"
                        label={`Move slide ${idx + 1} later`}
                        isDisabled={isDisabled || idx === slides.length - 1}
                        icon={<ArrowDown size={15} strokeWidth={1.6} />}
                        onClick={() => handleMove(idx, 1)}
                      />
                      <IconButton
                        variant="ghost"
                        size="sm"
                        label={`Remove slide ${idx + 1}`}
                        isDisabled={isDisabled}
                        icon={<Trash2 size={15} strokeWidth={1.5} />}
                        onClick={() => handleRemove(idx)}
                      />
                    </HStack>
                  }
                />
              );
            })}
          </List>
        </VStack>
      )}

      {warnings.map((w, idx) => (
        <Banner key={idx} status="warning" title="Carousel check" description={w} />
      ))}
    </VStack>
  );
}
