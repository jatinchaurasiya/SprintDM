import { useId } from 'react';
import { HStack } from '@astryxdesign/core/HStack';
import { VStack } from '@astryxdesign/core/VStack';

/**
 * SprintDm logo, in the four variations supplied by the brand artwork:
 *
 * - `mark`: standalone folded ribbon S emblem (nav, previews, loading)
 * - `horizontal`: ribbon S emblem beside the SprintDm wordmark (login header)
 * - `app-icon`: dark squircle tile with the ribbon S (sign-in card, PWA icon),
 *   optionally with the wordmark stacked below
 * - `speed`: speed-streaked D emblem, rule, wordmark (public page badge)
 *
 * The blue-to-violet gradient exists only inside this artwork, sampled from
 * the supplied logo files. Every other colour comes from theme tokens
 * through Tailwind token utilities (`bg-card`, `border-border`).
 */
export type BrandLogoVariant = 'mark' | 'horizontal' | 'app-icon' | 'speed';

export interface BrandLogoProps {
  variant?: BrandLogoVariant;
  /** Pixel height of the emblem, or square tile size for `app-icon`. */
  size?: number;
  /** Stacks the SprintDm wordmark under the tile for `app-icon`. */
  showWordmark?: boolean;
}

function RibbonSMark({ size, idPrefix }: { size: number; idPrefix: string }) {
  const gradTop = `${idPrefix}-gt`;
  const gradBtm = `${idPrefix}-gb`;
  const foldTop = `${idPrefix}-ft`;
  const foldBtm = `${idPrefix}-fb`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradTop} x1="10" y1="38" x2="54" y2="8" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1E25FF" />
          <stop offset="55%" stopColor="#561FFF" />
          <stop offset="100%" stopColor="#8722FF" />
        </linearGradient>
        <linearGradient id={gradBtm} x1="8" y1="58" x2="54" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1A22FF" />
          <stop offset="55%" stopColor="#581EFF" />
          <stop offset="100%" stopColor="#8F26FF" />
        </linearGradient>
        <linearGradient id={foldTop} x1="18" y1="30" x2="34" y2="39" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0E1196" />
          <stop offset="100%" stopColor="#3112BA" />
        </linearGradient>
        <linearGradient id={foldBtm} x1="30" y1="24" x2="48" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3514C4" />
          <stop offset="100%" stopColor="#6019DF" />
        </linearGradient>
      </defs>
      <path
        d="M17 38 L26 38 C28.2 38 30 36.6 31.2 34.5 L35.2 27.5 L22.5 27.5 Z"
        fill={`url(#${foldTop})`}
      />
      <path
        d="M14.2 32.5 C14.2 28.2 16.8 24.4 21 22.3 L49.5 8.5 C52.6 7 55.4 9.8 53.8 13.2 L49.4 23 C48.2 25.7 45.8 27.5 42.8 28.4 L28.8 32.3 C25.8 33.2 23.7 35.6 22.5 38 L17 38 C14.8 38 14.2 35.2 14.2 32.5 Z"
        fill={`url(#${gradTop})`}
      />
      <path
        d="M35.8 34.4 L40.6 27.5 C41.8 25.8 43.8 24.8 46.2 24.8 L50 24.8 C52.2 24.8 53 27.2 51.2 29 L40.5 35.4 Z"
        fill={`url(#${foldBtm})`}
      />
      <path
        d="M10.8 54.4 L16.2 45.1 C17.7 42.6 20.1 41.1 23.1 39.9 L45 30.8 C48 29.6 50.6 27.8 52.4 25.6 C54.6 27.8 54.6 34.1 51 38 C48.8 40.4 45.8 41.9 42.5 42.8 L16.8 53.7 C13.8 55 9.9 56.5 10.8 54.4 Z"
        fill={`url(#${gradBtm})`}
      />
    </svg>
  );
}

function SpeedDMark({ height, idPrefix }: { height: number; idPrefix: string }) {
  const grad = `${idPrefix}-speed`;
  const width = Math.round((height * 54) / 36);

  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 54 36"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={grad} x1="2" y1="30" x2="50" y2="6" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2625FF" />
          <stop offset="55%" stopColor="#5C1FFF" />
          <stop offset="100%" stopColor="#8924FF" />
        </linearGradient>
      </defs>
      <path
        d="M18 6 H34 C43.4 6 50 11.2 50 18 C50 24.8 43.4 30 34 30 H12.5 C11.1 30 10 28.9 10 27.5 C10 26.1 11.1 25 12.5 25 H33.5 C39.8 25 44.2 22 44.2 18 C44.2 14 39.8 11 33.5 11 H18 C16.6 11 15.5 9.9 15.5 8.5 C15.5 7.1 16.6 6 18 6 Z"
        fill={`url(#${grad})`}
      />
      <rect x="2" y="15.5" width="27" height="5" rx="2.5" fill={`url(#${grad})`} />
      <rect x="8" y="25" width="12" height="5" rx="2.5" fill={`url(#${grad})`} />
    </svg>
  );
}

function Wordmark({ sizePx }: { sizePx: number }) {
  return (
    <span
      className="inline-flex items-baseline font-semibold tracking-tight leading-none text-primary select-none"
      style={{ fontSize: `${sizePx}px` }}
    >
      Sprint
      <span style={{ color: 'var(--color-text-accent)' }}>Dm</span>
    </span>
  );
}

export function BrandLogo({
  variant = 'horizontal',
  size = 28,
  showWordmark = false,
}: BrandLogoProps) {
  const idPrefix = useId().replace(/:/g, '');

  if (variant === 'mark') {
    return (
      <span
        className="inline-flex items-center justify-center shrink-0"
        role="img"
        aria-label="SprintDm"
      >
        <RibbonSMark size={size} idPrefix={idPrefix} />
      </span>
    );
  }

  if (variant === 'app-icon') {
    const innerSize = Math.round(size * 0.68);
    const tile = (
      <span
        className="inline-flex items-center justify-center shrink-0 bg-card border border-border"
        style={{
          width: size,
          height: size,
          borderRadius: Math.max(8, Math.round(size * 0.24)),
        }}
      >
        <RibbonSMark size={innerSize} idPrefix={idPrefix} />
      </span>
    );

    if (!showWordmark) {
      return (
        <span role="img" aria-label="SprintDm" className="inline-flex shrink-0">
          {tile}
        </span>
      );
    }

    return (
      <span role="img" aria-label="SprintDm" className="inline-flex">
        <VStack gap={2} align="center" aria-hidden="true">
          {tile}
          <Wordmark sizePx={Math.max(14, Math.round(size * 0.32))} />
        </VStack>
      </span>
    );
  }

  if (variant === 'speed') {
    return (
      <span role="img" aria-label="SprintDm" className="inline-flex">
        <HStack gap={2} align="center" aria-hidden="true">
          <SpeedDMark height={size} idPrefix={idPrefix} />
          <span
            className="shrink-0 bg-border"
            style={{ width: 1.5, height: Math.round(size * 0.85), opacity: 0.7 }}
          />
          <Wordmark sizePx={Math.max(13, Math.round(size * 0.72))} />
        </HStack>
      </span>
    );
  }

  return (
    <span role="img" aria-label="SprintDm" className="inline-flex">
      <HStack gap={2} align="center" aria-hidden="true">
        <RibbonSMark size={size} idPrefix={idPrefix} />
        <Wordmark sizePx={Math.max(15, Math.round(size * 0.62))} />
      </HStack>
    </span>
  );
}
