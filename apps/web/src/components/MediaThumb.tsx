import { useEffect, useState } from 'react';
import { Film, Image as ImageIcon, Layers } from 'lucide-react';
import {
  isSafeDisplayUrl,
  isVideoMediaUrl,
  type ScheduledMediaType,
} from '../lib/media';

interface MediaThumbProps {
  src?: string;
  mediaType?: ScheduledMediaType;
  alt?: string;
  sizeClassName?: string;
  isVideo?: boolean;
}

/**
 * Compact media preview tile that handles both image URLs and hosted video URLs
 * (.mp4 / .mov) with a graceful icon fallback when preview decoding fails.
 */
export function MediaThumb({
  src,
  mediaType = 'IMAGE',
  alt = '',
  sizeClassName = 'h-12 w-12',
  isVideo,
}: MediaThumbProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const validUrl = isSafeDisplayUrl(src) && !failed;
  const renderAsVideo = Boolean(
    validUrl && (isVideo ?? isVideoMediaUrl(src, mediaType)),
  );

  return (
    <span
      className={`${sizeClassName} relative flex shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-muted text-secondary`}
      aria-hidden={alt === '' ? true : undefined}
    >
      {validUrl ? (
        renderAsVideo ? (
          <video
            src={src}
            muted
            playsInline
            preload="metadata"
            onError={() => setFailed(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <img
            src={src}
            alt={alt}
            loading="lazy"
            onError={() => setFailed(true)}
            className="h-full w-full object-cover"
          />
        )
      ) : mediaType === 'REELS' ? (
        <Film size={16} strokeWidth={1.6} aria-hidden="true" />
      ) : mediaType === 'CAROUSEL' ? (
        <Layers size={16} strokeWidth={1.6} aria-hidden="true" />
      ) : (
        <ImageIcon size={16} strokeWidth={1.6} aria-hidden="true" />
      )}
      {validUrl && renderAsVideo && (
        <span
          aria-hidden="true"
          className="absolute bottom-1 right-1 flex h-4 w-4 items-center justify-center rounded-sm bg-black/65 text-white"
        >
          <Film size={10} strokeWidth={2} />
        </span>
      )}
    </span>
  );
}
