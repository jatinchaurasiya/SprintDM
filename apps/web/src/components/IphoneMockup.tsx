import type { ReactNode } from 'react';
import { useThemeMode } from '../contexts/ThemeModeContext';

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
 * Machined titanium iPhone 16 Pro hardware frame used across SprintDM live previews
 * (Automations DM simulator and Link-in-Bio studio).
 */
export function IphoneMockup({
  ariaLabel = 'iPhone preview',
  maxWidth = 312,
  height = 616,
  screenBg,
  screenText,
  statusBarTextColor,
  homeIndicatorColor,
  children,
}: IphoneMockupProps) {
  const { mode } = useThemeMode();
  const isDarkAppChrome = mode === 'dark';
  const statusColor = statusBarTextColor ?? screenText;
  const indicatorColor =
    homeIndicatorColor ??
    (statusColor.toLowerCase() === '#ffffff' || statusColor.toLowerCase() === '#f5f5f5'
      ? 'rgba(255,255,255,0.36)'
      : 'rgba(0,0,0,0.28)');

  return (
    <div
      role="region"
      aria-label={ariaLabel}
      style={{
        position: 'relative',
        width: '100%',
        maxWidth,
        paddingLeft: 3,
        paddingRight: 3,
      }}
    >
      {/* Titanium Side Buttons (Left: Action + Vol Up + Vol Down) */}
      <span
        aria-hidden="true"
        style={{
          position: 'absolute',
          left: 0,
          top: 96,
          width: 3,
          height: 22,
          borderRadius: '2px 0 0 2px',
          background: 'linear-gradient(180deg, #52525B 0%, #27272A 100%)',
        }}
      />
      <span
        aria-hidden="true"
        style={{
          position: 'absolute',
          left: 0,
          top: 134,
          width: 3,
          height: 40,
          borderRadius: '2px 0 0 2px',
          background: 'linear-gradient(180deg, #52525B 0%, #27272A 100%)',
        }}
      />
      <span
        aria-hidden="true"
        style={{
          position: 'absolute',
          left: 0,
          top: 184,
          width: 3,
          height: 40,
          borderRadius: '2px 0 0 2px',
          background: 'linear-gradient(180deg, #52525B 0%, #27272A 100%)',
        }}
      />
      {/* Titanium Side Button (Right: Power) */}
      <span
        aria-hidden="true"
        style={{
          position: 'absolute',
          right: 0,
          top: 152,
          width: 3,
          height: 58,
          borderRadius: '0 2px 2px 0',
          background: 'linear-gradient(180deg, #52525B 0%, #27272A 100%)',
        }}
      />

      {/* Machined Titanium Outer Shell */}
      <div
        style={{
          width: '100%',
          borderRadius: 50,
          padding: 2.5,
          background:
            'linear-gradient(145deg, #52525B 0%, #27272A 32%, #18181B 68%, #3F3F46 100%)',
          boxShadow: isDarkAppChrome
            ? '0 28px 54px -16px rgba(0,0,0,0.88), 0 0 0 1px rgba(255,255,255,0.08)'
            : '0 26px 52px -18px rgba(15,15,20,0.34), 0 6px 16px -4px rgba(15,15,20,0.14)',
        }}
      >
        {/* Slim Black OLED Bezel */}
        <div
          style={{
            width: '100%',
            borderRadius: 47.5,
            padding: 5.5,
            backgroundColor: '#050507',
            boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.06)',
          }}
        >
          {/* OLED Display */}
          <div
            style={{
              borderRadius: 42,
              height,
              overflow: 'hidden',
              backgroundColor: screenBg,
              color: screenText,
              display: 'flex',
              flexDirection: 'column',
              fontFamily:
                'system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif',
            }}
          >
            {/* iOS Status Bar + Dynamic Island with Camera Lens */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 20px 8px',
                fontSize: 11.5,
                fontWeight: 600,
                fontVariantNumeric: 'tabular-nums',
                color: statusColor,
                flexShrink: 0,
              }}
            >
              <span>9:41</span>
              <div
                aria-hidden="true"
                style={{
                  width: 86,
                  height: 24,
                  borderRadius: 999,
                  backgroundColor: '#000000',
                  boxShadow: '0 0 0 1px rgba(255,255,255,0.07)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  paddingRight: 7,
                }}
              >
                <span
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: 999,
                    background:
                      'radial-gradient(circle at 38% 35%, rgba(96,165,250,0.65) 0%, rgba(30,58,138,0.5) 45%, #070912 78%)',
                    border: '1px solid rgba(255,255,255,0.12)',
                  }}
                />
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
            <div
              aria-hidden="true"
              style={{
                display: 'flex',
                justifyContent: 'center',
                padding: '4px 0 8px',
                flexShrink: 0,
              }}
            >
              <span
                style={{
                  width: 108,
                  height: 4,
                  borderRadius: 999,
                  backgroundColor: indicatorColor,
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

