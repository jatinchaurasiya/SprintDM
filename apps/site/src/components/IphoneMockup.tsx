import type { ReactNode } from 'react';

export interface IphoneMockupProps {
  ariaLabel?: string;
  maxWidth?: number;
  height?: number;
  screenBg: string;
  screenText: string;
  statusBarTextColor?: string;
  homeIndicatorColor?: string;
  children: ReactNode;
}

/**
 * Machined titanium iPhone 16 Pro hardware frame adapted directly from
 * apps/web/src/components/IphoneMockup.tsx for SprintDM public live previews.
 */
export function IphoneMockup({
  ariaLabel = 'iPhone preview',
  maxWidth = 312,
  height = 600,
  screenBg,
  screenText,
  statusBarTextColor,
  homeIndicatorColor,
  children,
}: IphoneMockupProps) {
  const statusColor = statusBarTextColor ?? screenText;
  const indicatorColor =
    homeIndicatorColor ??
    (statusColor.toLowerCase() === '#ffffff' ||
    statusColor.toLowerCase() === '#f5f5f5' ||
    statusColor.toLowerCase() === '#eef1f8'
      ? 'var(--color-iphone-indicator-dark)'
      : 'var(--color-iphone-indicator-light)');

  return (
    <div
      role="region"
      aria-label={ariaLabel}
      className="iphone-hardware-root"
      style={{ maxWidth }}
    >
      {/* Titanium Side Buttons (Left: Action + Vol Up + Vol Down) */}
      <span aria-hidden="true" className="iphone-btn iphone-btn-action" />
      <span aria-hidden="true" className="iphone-btn iphone-btn-vol-up" />
      <span aria-hidden="true" className="iphone-btn iphone-btn-vol-down" />
      {/* Titanium Side Button (Right: Power) */}
      <span aria-hidden="true" className="iphone-btn iphone-btn-power" />

      {/* Machined Titanium Outer Shell */}
      <div className="iphone-titanium-shell">
        {/* Slim Black OLED Bezel */}
        <div className="iphone-oled-bezel">
          {/* OLED Display */}
          <div
            className="iphone-oled-screen"
            style={{
              height,
              backgroundColor: screenBg,
              color: screenText,
            }}
          >
            {/* iOS Status Bar + Dynamic Island with Camera Lens */}
            <div className="iphone-status-bar" style={{ color: statusColor }}>
              <span className="tabular-nums">9:41</span>
              <div aria-hidden="true" className="iphone-dynamic-island">
                <span className="iphone-island-lens" />
              </div>
              <svg
                width="46"
                height="11"
                viewBox="0 0 46 11"
                fill="none"
                aria-hidden="true"
              >
                <rect x="0" y="7" width="2.2" height="3" rx="0.6" fill="currentColor" />
                <rect x="3.2" y="5" width="2.2" height="5" rx="0.6" fill="currentColor" />
                <rect x="6.4" y="3" width="2.2" height="7" rx="0.6" fill="currentColor" />
                <rect x="9.6" y="1" width="2.2" height="9" rx="0.6" fill="currentColor" />
                <path
                  d="M15.2 4.2C16.7 2.8 18.8 2.8 20.3 4.2M16.4 6C17.3 5.1 18.2 5.1 19.1 6"
                  stroke="currentColor"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                />
                <circle cx="17.75" cy="8.4" r="1" fill="currentColor" />
                <rect
                  x="24"
                  y="1.2"
                  width="18"
                  height="8.6"
                  rx="2.3"
                  stroke="currentColor"
                  strokeWidth="1"
                  strokeOpacity="0.55"
                />
                <rect x="25.8" y="2.8" width="13.5" height="5.4" rx="1" fill="currentColor" />
                <rect
                  x="42.8"
                  y="3.8"
                  width="1.6"
                  height="3.4"
                  rx="0.7"
                  fill="currentColor"
                  fillOpacity="0.55"
                />
              </svg>
            </div>

            {children}

            {/* iOS Home Indicator */}
            <div aria-hidden="true" className="iphone-home-indicator-wrap">
              <span
                className="iphone-home-indicator"
                style={{ backgroundColor: indicatorColor }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
