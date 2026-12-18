import { useId } from 'react';

export function BrandLogo({
  variant = 'horizontal',
  size = 28,
}: {
  variant?: 'mark' | 'horizontal';
  size?: number;
}) {
  const idPrefix = useId().replace(/:/g, '');
  const gradTop = `${idPrefix}-gt`;
  const gradBtm = `${idPrefix}-gb`;
  const foldTop = `${idPrefix}-ft`;
  const foldBtm = `${idPrefix}-fb`;

  const mark = (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id={gradTop}
          x1="10"
          y1="38"
          x2="54"
          y2="8"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#1E25FF" />
          <stop offset="55%" stopColor="#561FFF" />
          <stop offset="100%" stopColor="#8722FF" />
        </linearGradient>
        <linearGradient
          id={gradBtm}
          x1="8"
          y1="58"
          x2="54"
          y2="24"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#1A22FF" />
          <stop offset="55%" stopColor="#581EFF" />
          <stop offset="100%" stopColor="#8F26FF" />
        </linearGradient>
        <linearGradient
          id={foldTop}
          x1="18"
          y1="30"
          x2="34"
          y2="39"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#0E1196" />
          <stop offset="100%" stopColor="#3112BA" />
        </linearGradient>
        <linearGradient
          id={foldBtm}
          x1="30"
          y1="24"
          x2="48"
          y2="32"
          gradientUnits="userSpaceOnUse"
        >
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

  if (variant === 'mark') {
    return (
      <span className="inline-flex shrink-0 items-center justify-center" role="img" aria-label="SprintDM">
        {mark}
      </span>
    );
  }

  return (
    <span className="inline-flex shrink-0 items-center gap-2" role="img" aria-label="SprintDM">
      {mark}
      <span
        className="font-semibold tracking-tight leading-none text-primary select-none"
        style={{ fontSize: `${Math.max(16, Math.round(size * 0.64))}px` }}
      >
        Sprint<span style={{ color: 'var(--color-text-accent)' }}>Dm</span>
      </span>
    </span>
  );
}
