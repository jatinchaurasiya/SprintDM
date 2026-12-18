import { useEffect, useState, type CSSProperties } from 'react';
import { ArrowDownRight, Lock } from 'lucide-react';
import {
  BIO_SOCIAL_PLATFORMS,
  normalizeBioSocialUrl,
  resolveBioRenderTokens,
  type BioSocialItem,
  type BioSocialPlatform,
  type BioThemePresetId,
} from '@sprintdm/shared';
import { SITE_BASE } from '../lib/api';
import { IphoneMockup } from './IphoneMockup';

export function BioSocialIcon({
  platform,
  size = 16,
}: {
  platform: BioSocialPlatform;
  size?: number;
}) {
  switch (platform) {
    case 'instagram':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="2" y="2" width="20" height="20" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'youtube':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="2" y="5" width="20" height="14" rx="4" />
          <polygon points="10 9 16 12 10 15" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'tiktok':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M14 4v10.5a3.5 3.5 0 1 1-2.5-3.35" />
          <path d="M14 4c1 2.5 3 4 5.5 4.2" />
        </svg>
      );
    case 'x':
      return (
        <svg width={size - 1} height={size - 1} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 4l16 16" />
          <path d="M20 4L4 20" />
        </svg>
      );
    case 'linkedin':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="3" />
          <line x1="8" y1="11" x2="8" y2="16" />
          <circle cx="8" cy="8" r="0.8" fill="currentColor" />
          <path d="M12 16v-3a2 2 0 0 1 4 0v3" />
        </svg>
      );
    case 'threads':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M19 12a7 7 0 1 0-3.2 5.9" />
          <path d="M12 8.5c2 0 3.2 1.2 3.2 3.2 0 2.1-1.3 3.3-3 3.3s-2.7-1.1-2.7-2.4c0-1.4 1.1-2.3 2.8-2.3 1.9 0 3.3.9 3.6 2.8" />
        </svg>
      );
    case 'email':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="5" width="18" height="14" rx="2.5" />
          <path d="m3 7 9 6 9-6" />
        </svg>
      );
    case 'website':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <line x1="3" y1="12" x2="21" y2="12" />
          <path d="M12 3a13.5 13.5 0 0 1 0 18 13.5 13.5 0 0 1 0-18Z" />
        </svg>
      );
  }
}

function SpeedMarkMini() {
  return (
    <svg width="20" height="14" viewBox="0 0 54 36" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="bio-preview-speed-grad" x1="2" y1="30" x2="50" y2="6" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2625FF" />
          <stop offset="55%" stopColor="#5C1FFF" />
          <stop offset="100%" stopColor="#8924FF" />
        </linearGradient>
      </defs>
      <path
        d="M18 6 H34 C43.4 6 50 11.2 50 18 C50 24.8 43.4 30 34 30 H12.5 C11.1 30 10 28.9 10 27.5 C10 26.1 11.1 25 12.5 25 H33.5 C39.8 25 44.2 22 44.2 18 C44.2 14 39.8 11 33.5 11 H18 C16.6 11 15.5 9.9 15.5 8.5 C15.5 7.1 16.6 6 18 6 Z"
        fill="url(#bio-preview-speed-grad)"
      />
      <rect x="2" y="15.5" width="27" height="5" rx="2.5" fill="url(#bio-preview-speed-grad)" />
      <rect x="8" y="25" width="12" height="5" rx="2.5" fill="url(#bio-preview-speed-grad)" />
    </svg>
  );
}

function LinkArrowSvg() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ flexShrink: 0, opacity: 0.78 }}
    >
      <path d="M7 17L17 7M9 7h8v8" />
    </svg>
  );
}

function getSafeLinkHref(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
  } catch {
    return null;
  }
}

export interface BioIphonePreviewProps {
  slug: string;
  urlHost: string;
  displayName: string;
  username: string;
  bioText: string;
  profilePicUrl: string | null;
  presetId: BioThemePresetId;
  accentColor: string;
  allowCustomAccent: boolean;
  links: Array<{ id?: string; title: string; url: string; isActive: boolean }>;
  socials: BioSocialItem[];
}

/**
 * Exact 1:1 mobile iPhone 16 Pro preview of the creator's published Link-in-Bio page
 * served by /@:handle, sharing tokens via resolveBioRenderTokens across all 12 themes.
 */
export function BioIphonePreview({
  slug,
  urlHost,
  displayName,
  username,
  bioText,
  profilePicUrl,
  presetId,
  accentColor,
  allowCustomAccent,
  links,
  socials,
}: BioIphonePreviewProps) {
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setAvatarFailed(false);
  }, [profilePicUrl]);

  const tokens = resolveBioRenderTokens({
    preset: presetId,
    ...(allowCustomAccent ? { accentColor } : {}),
  });
  const layout = tokens.layoutStyle;

  const cleanHandle = username.replace(/^@/, '').trim();
  const displaySlugHandle = slug.replace(/^@/, '').trim() || cleanHandle;
  const titleText =
    displayName.trim() ||
    (displaySlugHandle ? `@${displaySlugHandle}` : 'Creator Name');
  const initials =
    titleText.replace(/^@/, '').slice(0, 2).toUpperCase() || 'SD';
  const showHandleSubtitle =
    Boolean(displaySlugHandle) &&
    titleText.toLowerCase() !== `@${displaySlugHandle.toLowerCase()}`;
  const hasAvatar = Boolean(profilePicUrl && !avatarFailed);

  const activeSocials = socials
    .filter((s) => s.isActive)
    .map((s) => ({
      ...s,
      resolvedUrl: normalizeBioSocialUrl(s.platform, s.url),
    }));

  const activeLinks = links.filter((l) => l.isActive);
  const hairline =
    tokens.colorScheme === 'dark'
      ? 'rgba(255,255,255,0.14)'
      : 'rgba(0,0,0,0.12)';
  const statusColor = tokens.colorScheme === 'dark' ? '#F5F5F5' : '#111111';
  const homeIndicatorColor =
    tokens.colorScheme === 'dark'
      ? 'rgba(255,255,255,0.36)'
      : 'rgba(0,0,0,0.28)';
  const safariBarBg =
    tokens.colorScheme === 'dark'
      ? 'rgba(255,255,255,0.08)'
      : 'rgba(0,0,0,0.055)';

  const cleanSlug = slug.trim() || 'username';
  const displayPath = urlHost.startsWith('localhost')
    ? `${urlHost}/@${cleanSlug}`
    : `${SITE_BASE.replace(/^https?:\/\//, '')}/@${cleanSlug}`;

  const canvasStyle: CSSProperties = (() => {
    const base: CSSProperties = {
      flex: 1,
      minHeight: 0,
      overflowY: 'auto',
      colorScheme: tokens.colorScheme,
      scrollbarWidth: 'thin',
      scrollbarColor:
        tokens.colorScheme === 'dark'
          ? 'rgba(255,255,255,0.22) transparent'
          : 'rgba(0,0,0,0.22) transparent',
      display: 'flex',
      flexDirection: 'column',
      padding: layout === 'portrait' || layout === 'vinyl' ? '0 0 14px' : '20px 16px 14px',
      fontFamily: tokens.bodyFont,
      color: tokens.text,
      backgroundColor: tokens.bg,
    };

    if (layout === 'signature') {
      return {
        ...base,
        backgroundImage:
          'radial-gradient(rgba(42,36,32,0.055) 1px, transparent 0)',
        backgroundSize: '8px 8px',
      };
    }
    if (layout === 'window') {
      return {
        ...base,
        backgroundImage:
          'linear-gradient(180deg, #91A8C3 0%, #C6D3E1 46%, #839AB4 100%)',
      };
    }
    if (layout === 'zine') {
      return {
        ...base,
        backgroundImage:
          'repeating-linear-gradient(0deg, rgba(20,20,20,0.03) 0px, rgba(20,20,20,0.03) 1px, transparent 1px, transparent 4px)',
      };
    }
    return base;
  })();

  function renderSocialsRow(extraStyle?: CSSProperties) {
    if (activeSocials.length === 0) return null;
    const isWindow = layout === 'window';
    const isZine = layout === 'zine';
    return (
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'center',
          gap: 8,
          ...extraStyle,
        }}
      >
        {activeSocials.map((s, idx) => {
          const label = BIO_SOCIAL_PLATFORMS[s.platform].label;
          const sharedStyle: CSSProperties = {
            width: 34,
            height: 34,
            borderRadius: tokens.socialRadius,
            backgroundColor: isZine ? 'transparent' : tokens.footerBg,
            color: isZine ? '#141414' : tokens.footerText,
            border: isWindow || isZine
              ? '1.5px solid #14161A'
              : layout === 'signature'
                ? `1px solid ${tokens.text}55`
                : `1px solid ${hairline}`,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            textDecoration: 'none',
          };
          if (s.resolvedUrl) {
            return (
              <a
                key={s.id ?? `${s.platform}-${idx}`}
                href={s.resolvedUrl}
                target={s.platform === 'email' ? undefined : '_blank'}
                rel={s.platform === 'email' ? undefined : 'noopener noreferrer'}
                aria-label={label}
                style={sharedStyle}
              >
                <BioSocialIcon platform={s.platform} size={15} />
              </a>
            );
          }
          return (
            <span
              key={s.id ?? `${s.platform}-${idx}`}
              aria-label={label}
              style={{ ...sharedStyle, opacity: 0.55 }}
            >
              <BioSocialIcon platform={s.platform} size={15} />
            </span>
          );
        })}
      </div>
    );
  }

  function renderActionLink(
    link: { id?: string; title: string; url: string },
    idx: number,
  ) {
    const validHref = getSafeLinkHref(link.url);
    const titleLabel = link.title.trim() || 'Untitled link';

    const linkStyle: CSSProperties = (() => {
      const common: CSSProperties = {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        minHeight: 44,
        padding: '10px 14px',
        textDecoration: 'none',
        overflowWrap: 'break-word',
        fontSize: 13,
        fontWeight: 600,
        textAlign: 'left',
      };

      if (layout === 'portrait') {
        const isLead = idx === 0;
        return {
          ...common,
          borderRadius: 999,
          justifyContent: 'center',
          textAlign: 'center',
          backgroundColor: isLead ? tokens.accent : tokens.card,
          color: isLead ? tokens.accentText : tokens.text,
          border: `1.5px solid ${tokens.accent}`,
        };
      }
      if (layout === 'signature') {
        return {
          ...common,
          borderRadius: 999,
          justifyContent: 'center',
          textAlign: 'center',
          backgroundColor: tokens.card,
          color: tokens.text,
          border: `1px solid ${tokens.text}88`,
          fontSize: 12,
          letterSpacing: '0.06em',
          textTransform: 'uppercase',
          fontWeight: 500,
        };
      }
      if (layout === 'vinyl') {
        return {
          ...common,
          borderRadius: 999,
          padding: '7px 14px 7px 7px',
          backgroundColor: tokens.card,
          color: tokens.buttonText,
          border: '1px solid rgba(255,255,255,0.08)',
        };
      }
      if (layout === 'window') {
        return {
          ...common,
          borderRadius: 4,
          justifyContent: 'center',
          textAlign: 'center',
          backgroundColor: 'rgba(255,255,255,0.82)',
          color: '#14161A',
          border: '1.5px solid #14161A',
          boxShadow: '2px 2px 0 #14161A',
          fontWeight: 500,
        };
      }
      if (layout === 'lilac') {
        const isLead = idx === 0;
        return {
          ...common,
          borderRadius: 999,
          justifyContent: 'center',
          textAlign: 'center',
          backgroundColor: isLead ? tokens.accent : tokens.card,
          color: isLead ? tokens.accentText : tokens.text,
          border: `1px solid ${tokens.text}1F`,
        };
      }
      if (layout === 'zine') {
        return {
          ...common,
          borderRadius: 10,
          justifyContent: 'center',
          textAlign: 'center',
          backgroundColor: tokens.card,
          color: tokens.buttonText,
          border: '1.5px solid #141414',
          boxShadow: '3px 3px 0 #141414',
          fontWeight: 700,
        };
      }
      return {
        ...common,
        minHeight: 46,
        padding: '11px 14px',
        borderRadius: tokens.radius,
        backgroundColor: tokens.card,
        color: tokens.buttonText,
        border: `1px solid ${hairline}`,
      };
    })();

    const content =
      layout === 'vinyl' ? (
        <>
          <span
            aria-hidden="true"
            style={{
              width: 28,
              height: 28,
              borderRadius: 999,
              backgroundColor: tokens.accent,
              color: tokens.accentText,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <LinkArrowSvg />
          </span>
          <span
            style={{
              flex: 1,
              minWidth: 0,
              textAlign: 'center',
              overflowWrap: 'break-word',
            }}
          >
            {titleLabel}
          </span>
          <span
            style={{
              fontVariantNumeric: 'tabular-nums',
              fontSize: 12.5,
              fontWeight: 600,
              opacity: 0.82,
              flexShrink: 0,
            }}
          >
            {String(idx + 1).padStart(2, '0')}
          </span>
        </>
      ) : layout === 'minimal' ? (
        <>
          <span style={{ minWidth: 0, overflowWrap: 'break-word' }}>
            {titleLabel}
          </span>
          <LinkArrowSvg />
        </>
      ) : (
        <span style={{ minWidth: 0, overflowWrap: 'break-word' }}>
          {titleLabel}
        </span>
      );

    return validHref ? (
      <a
        key={link.id ?? idx}
        href={validHref}
        target="_blank"
        rel="noopener noreferrer"
        style={linkStyle}
      >
        {content}
      </a>
    ) : (
      <div key={link.id ?? idx} style={linkStyle}>
        {content}
      </div>
    );
  }

  function renderLinksStack(extraTopMargin = 16) {
    return (
      <div
        style={{
          marginTop: extraTopMargin,
          display: 'flex',
          flexDirection: 'column',
          gap: 9,
        }}
      >
        {activeLinks.length > 0 ? (
          activeLinks.map((link, idx) => renderActionLink(link, idx))
        ) : (
          <div
            style={{
              color: tokens.text,
              opacity: 0.72,
              fontSize: 12.5,
              border:
                layout === 'window' || layout === 'zine'
                  ? '1.5px dashed #14161A'
                  : `1px dashed ${hairline}`,
              borderRadius: layout === 'window' ? 4 : layout === 'zine' ? 8 : tokens.radius,
              backgroundColor:
                layout === 'zine' ? 'rgba(255,255,255,0.65)' : undefined,
              padding: 14,
            }}
          >
            Your action links appear here
          </div>
        )}
      </div>
    );
  }

  const nameParts = titleText.split(/\s+/).filter(Boolean);
  const firstWord = nameParts[0] ?? titleText;
  const restWords = nameParts.slice(1).join(' ');

  return (
    <IphoneMockup
      ariaLabel="Link-in-Bio iPhone preview"
      screenBg={tokens.bg}
      screenText={tokens.text}
      statusBarTextColor={statusColor}
      homeIndicatorColor={homeIndicatorColor}
    >
      {/* iOS Safari Address Bar reflecting claimed username */}
      <div
        style={{
          padding: '4px 14px 8px',
          borderBottom: `1px solid ${hairline}`,
          flexShrink: 0,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 5,
            padding: '5px 10px',
            borderRadius: 10,
            backgroundColor: safariBarBg,
            color: tokens.text,
            fontSize: 11,
            fontWeight: 500,
            overflow: 'hidden',
          }}
        >
          <Lock
            size={10}
            strokeWidth={2}
            style={{ opacity: 0.65, flexShrink: 0 }}
            aria-hidden="true"
          />
          <span
            style={{
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {displayPath}
          </span>
        </div>
      </div>

      {/* Public Bio Canvas */}
      <div style={canvasStyle}>
        {/* 1. Editorial Portrait Layout */}
        {layout === 'portrait' && (
          <div style={{ flex: '1 0 auto', textAlign: 'center' }}>
            <div
              style={{
                position: 'relative',
                minHeight: 196,
                borderRadius: '0 0 22px 22px',
                overflow: 'hidden',
                background: 'linear-gradient(155deg, #4B382D 0%, #1E1612 100%)',
                padding: '18px 16px 16px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                textAlign: 'left',
              }}
            >
              {hasAvatar && (
                <img
                  src={profilePicUrl!}
                  alt=""
                  onError={() => setAvatarFailed(true)}
                  style={{
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                  }}
                />
              )}
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  inset: 0,
                  background:
                    'linear-gradient(180deg, rgba(20,16,13,0.52) 0%, rgba(20,16,13,0.18) 46%, rgba(20,16,13,0.72) 100%)',
                }}
              />
              <div style={{ position: 'relative', zIndex: 1 }}>
                <div
                  style={{
                    fontFamily: tokens.headingFont,
                    fontSize: 28,
                    fontWeight: 600,
                    lineHeight: 0.98,
                    letterSpacing: '-0.02em',
                    color: '#FFFFFF',
                    overflowWrap: 'break-word',
                  }}
                >
                  {firstWord}
                </div>
                <ArrowDownRight
                  size={18}
                  strokeWidth={2}
                  color="#FFFFFF"
                  style={{ marginTop: 6 }}
                  aria-hidden="true"
                />
                {(bioText.trim() || showHandleSubtitle) && (
                  <div
                    style={{
                      marginTop: 6,
                      maxWidth: '64%',
                      fontSize: 11.5,
                      lineHeight: 1.35,
                      color: '#F5EFEA',
                      overflowWrap: 'break-word',
                    }}
                  >
                    {bioText.trim() || (displaySlugHandle ? `@${displaySlugHandle}` : '')}
                  </div>
                )}
              </div>
              <div
                style={{
                  position: 'relative',
                  zIndex: 1,
                  display: 'flex',
                  alignItems: 'flex-end',
                  justifyContent: 'space-between',
                  gap: 8,
                  marginTop: 14,
                }}
              >
                {displaySlugHandle && (
                  <span
                    style={{
                      padding: '4px 9px',
                      borderRadius: 999,
                      backgroundColor: 'rgba(255,255,255,0.9)',
                      color: '#2A211C',
                      fontSize: 10.5,
                      fontWeight: 600,
                    }}
                  >
                    @{displaySlugHandle}
                  </span>
                )}
                {restWords && (
                  <div
                    style={{
                      fontFamily: tokens.headingFont,
                      fontSize: 24,
                      fontWeight: 600,
                      lineHeight: 1,
                      color: '#FFFFFF',
                      textAlign: 'right',
                    }}
                  >
                    {restWords}
                  </div>
                )}
              </div>
            </div>

            <div style={{ padding: '16px 16px 0' }}>
              {renderLinksStack(0)}
              {renderSocialsRow({ marginTop: 16 })}
            </div>
          </div>
        )}

        {/* 2. Signature Paper Layout */}
        {layout === 'signature' && (
          <div style={{ flex: '1 0 auto', textAlign: 'center' }}>
            {hasAvatar ? (
              <img
                src={profilePicUrl!}
                alt=""
                onError={() => setAvatarFailed(true)}
                style={{
                  width: 76,
                  height: 76,
                  borderRadius: 999,
                  objectFit: 'cover',
                  border: `1.5px solid ${tokens.accent}`,
                  display: 'block',
                  margin: '0 auto 12px',
                  backgroundColor: tokens.card,
                }}
              />
            ) : (
              <span
                aria-hidden="true"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 76,
                  height: 76,
                  borderRadius: 999,
                  border: `1.5px solid ${tokens.accent}`,
                  margin: '0 auto 12px',
                  backgroundColor: tokens.card,
                  color: tokens.text,
                  fontFamily: tokens.headingFont,
                  fontStyle: 'italic',
                  fontSize: 22,
                }}
              >
                {initials}
              </span>
            )}
            <div
              style={{
                fontFamily: tokens.headingFont,
                fontStyle: 'italic',
                fontSize: 24,
                fontWeight: 400,
                color: tokens.text,
                lineHeight: 1.15,
                overflowWrap: 'break-word',
              }}
            >
              {titleText}
            </div>
            {(bioText.trim() || showHandleSubtitle) && (
              <div
                style={{
                  fontSize: 10.5,
                  letterSpacing: '0.14em',
                  textTransform: 'uppercase',
                  color: tokens.text,
                  opacity: 0.78,
                  marginTop: 6,
                  lineHeight: 1.45,
                  overflowWrap: 'break-word',
                }}
              >
                {bioText.trim() || (displaySlugHandle ? `@${displaySlugHandle}` : '')}
              </div>
            )}
            {renderLinksStack(18)}
            {renderSocialsRow({ marginTop: 18 })}
          </div>
        )}

        {/* 3. Vinyl Ledger Layout */}
        {layout === 'vinyl' && (
          <div style={{ flex: '1 0 auto', textAlign: 'center' }}>
            <div
              style={{
                height: 82,
                position: 'relative',
                overflow: 'hidden',
                background: `linear-gradient(135deg, ${tokens.accent} 0%, #2B1B10 62%, #140E0A 100%)`,
              }}
            >
              {hasAvatar && (
                <img
                  src={profilePicUrl!}
                  alt=""
                  onError={() => setAvatarFailed(true)}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    opacity: 0.35,
                    filter: 'blur(4px)',
                    transform: 'scale(1.1)',
                  }}
                />
              )}
            </div>
            <div style={{ padding: '0 16px' }}>
              {hasAvatar ? (
                <img
                  src={profilePicUrl!}
                  alt=""
                  onError={() => setAvatarFailed(true)}
                  style={{
                    position: 'relative',
                    width: 74,
                    height: 74,
                    borderRadius: 999,
                    objectFit: 'cover',
                    border: `4px solid ${tokens.bg}`,
                    display: 'block',
                    margin: '-38px auto 10px',
                    backgroundColor: tokens.card,
                  }}
                />
              ) : (
                <span
                  aria-hidden="true"
                  style={{
                    position: 'relative',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: 74,
                    height: 74,
                    borderRadius: 999,
                    border: `4px solid ${tokens.bg}`,
                    margin: '-38px auto 10px',
                    backgroundColor: tokens.card,
                    color: tokens.buttonText,
                    fontSize: 20,
                    fontWeight: 600,
                  }}
                >
                  {initials}
                </span>
              )}
              <div
                style={{
                  fontFamily: tokens.headingFont,
                  color: tokens.text,
                  fontSize: 19,
                  fontWeight: 600,
                  overflowWrap: 'break-word',
                }}
              >
                {titleText}
              </div>
              {bioText.trim() && (
                <div
                  style={{
                    color: tokens.text,
                    opacity: 0.78,
                    fontSize: 12,
                    lineHeight: 1.45,
                    marginTop: 4,
                    overflowWrap: 'break-word',
                  }}
                >
                  {bioText.trim()}
                </div>
              )}
              {renderSocialsRow({ marginTop: 12 })}
              {renderLinksStack(16)}
            </div>
          </div>
        )}

        {/* 4. Cloud Window Layout */}
        {layout === 'window' && (
          <div style={{ flex: '1 0 auto', textAlign: 'center' }}>
            <div
              style={{
                backgroundColor: '#DEDAD4',
                border: '1.5px solid #14161A',
                boxShadow: '4px 4px 0 #14161A',
                borderRadius: 2,
                overflow: 'hidden',
                textAlign: 'left',
              }}
            >
              <div
                style={{
                  backgroundColor: tokens.accent,
                  color: tokens.accentText,
                  borderBottom: '1.5px solid #14161A',
                  padding: '4px 8px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  fontSize: 10.5,
                  fontWeight: 700,
                }}
              >
                <span>{displaySlugHandle ? `@${displaySlugHandle}` : 'Creator.exe'}</span>
                <span
                  aria-hidden="true"
                  style={{
                    width: 14,
                    height: 14,
                    backgroundColor: '#DEDAD4',
                    color: '#14161A',
                    border: '1px solid #14161A',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 10,
                    lineHeight: 1,
                  }}
                >
                  ×
                </span>
              </div>
              <div
                style={{
                  padding: 12,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                }}
              >
                {hasAvatar ? (
                  <img
                    src={profilePicUrl!}
                    alt=""
                    onError={() => setAvatarFailed(true)}
                    style={{
                      width: 58,
                      height: 58,
                      borderRadius: 4,
                      objectFit: 'cover',
                      border: '1.5px solid #14161A',
                      flexShrink: 0,
                      backgroundColor: '#FFFFFF',
                    }}
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    style={{
                      width: 58,
                      height: 58,
                      borderRadius: 4,
                      border: '1.5px solid #14161A',
                      backgroundColor: '#FFFFFF',
                      color: '#14161A',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontFamily: tokens.headingFont,
                      fontSize: 18,
                      fontWeight: 700,
                      flexShrink: 0,
                    }}
                  >
                    {initials}
                  </span>
                )}
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontFamily: tokens.headingFont,
                      fontSize: 16,
                      fontWeight: 700,
                      color: '#14161A',
                      lineHeight: 1.15,
                      overflowWrap: 'break-word',
                    }}
                  >
                    {titleText}
                  </div>
                  {showHandleSubtitle && (
                    <div
                      style={{
                        fontSize: 10.5,
                        color: '#2E3238',
                        marginTop: 3,
                      }}
                    >
                      @{displaySlugHandle}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {bioText.trim() && (
              <div
                style={{
                  color: '#14161A',
                  fontSize: 12,
                  lineHeight: 1.45,
                  fontWeight: 500,
                  marginTop: 14,
                  overflowWrap: 'break-word',
                }}
              >
                {bioText.trim()}
              </div>
            )}

            {renderLinksStack(14)}
            {renderSocialsRow({ marginTop: 16 })}
          </div>
        )}

        {/* 5. Lilac Atrium Layout */}
        {layout === 'lilac' && (
          <div style={{ flex: '1 0 auto', textAlign: 'center' }}>
            <div
              style={{
                backgroundColor: tokens.card,
                borderRadius: 18,
                padding: '14px 14px 44px',
              }}
            >
              {displaySlugHandle && (
                <div
                  style={{
                    fontSize: 10.5,
                    color: tokens.text,
                    opacity: 0.72,
                    marginBottom: 4,
                  }}
                >
                  @{displaySlugHandle}
                </div>
              )}
              <div
                style={{
                  fontFamily: tokens.headingFont,
                  color: tokens.text,
                  fontSize: 25,
                  fontWeight: 600,
                  lineHeight: 1.05,
                  letterSpacing: '-0.02em',
                  overflowWrap: 'break-word',
                }}
              >
                {titleText}
              </div>
            </div>

            {hasAvatar ? (
              <img
                src={profilePicUrl!}
                alt=""
                onError={() => setAvatarFailed(true)}
                style={{
                  width: 72,
                  height: 72,
                  borderRadius: 999,
                  objectFit: 'cover',
                  border: `4px solid ${tokens.bg}`,
                  outline: `2px solid ${tokens.card}`,
                  display: 'block',
                  margin: '-36px auto 10px',
                  backgroundColor: tokens.card,
                }}
              />
            ) : (
              <span
                aria-hidden="true"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 72,
                  height: 72,
                  borderRadius: 999,
                  border: `4px solid ${tokens.bg}`,
                  outline: `2px solid ${tokens.card}`,
                  margin: '-36px auto 10px',
                  backgroundColor: tokens.accent,
                  color: tokens.accentText,
                  fontFamily: tokens.headingFont,
                  fontSize: 20,
                  fontWeight: 600,
                }}
              >
                {initials}
              </span>
            )}

            {bioText.trim() && (
              <div
                style={{
                  color: tokens.text,
                  opacity: 0.9,
                  fontSize: 12.5,
                  lineHeight: 1.45,
                  overflowWrap: 'break-word',
                }}
              >
                {bioText.trim()}
              </div>
            )}
            {renderSocialsRow({ marginTop: 12 })}
            {renderLinksStack(14)}
          </div>
        )}

        {/* 6. Poster Zine Layout */}
        {layout === 'zine' && (
          <div style={{ flex: '1 0 auto', textAlign: 'center' }}>
            <div
              style={{
                width: 124,
                margin: '0 auto 12px',
                backgroundColor: tokens.accent,
                border: '2px solid #141414',
                boxShadow: '4px 4px 0 #141414',
                borderRadius: 4,
                padding: 7,
              }}
            >
              {hasAvatar ? (
                <img
                  src={profilePicUrl!}
                  alt=""
                  onError={() => setAvatarFailed(true)}
                  style={{
                    width: '100%',
                    height: 92,
                    borderRadius: 2,
                    objectFit: 'cover',
                    border: '1.5px solid #141414',
                    display: 'block',
                  }}
                />
              ) : (
                <div
                  aria-hidden="true"
                  style={{
                    width: '100%',
                    height: 92,
                    borderRadius: 2,
                    border: '1.5px solid #141414',
                    backgroundColor: tokens.card,
                    color: tokens.buttonText,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 24,
                    fontWeight: 800,
                  }}
                >
                  {initials}
                </div>
              )}
              <div
                style={{
                  marginTop: 6,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 9.5,
                  fontWeight: 700,
                  color: tokens.accentText,
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    flex: 1,
                    height: 2,
                    backgroundColor: tokens.accentText,
                    opacity: 0.7,
                  }}
                />
                <span>@{displaySlugHandle || 'creator'}</span>
              </div>
            </div>

            <div
              style={{
                fontFamily: tokens.headingFont,
                color: tokens.card,
                fontSize: 22,
                fontWeight: 800,
                letterSpacing: '-0.02em',
                lineHeight: 1.05,
                overflowWrap: 'break-word',
              }}
            >
              {titleText}
            </div>
            {bioText.trim() && (
              <div
                style={{
                  color: '#141414',
                  fontSize: 11.5,
                  fontWeight: 600,
                  lineHeight: 1.4,
                  marginTop: 5,
                  overflowWrap: 'break-word',
                }}
              >
                {bioText.trim()}
              </div>
            )}

            <div
              style={{
                marginTop: 14,
                backgroundColor: tokens.accent,
                border: '2px solid #141414',
                boxShadow: '5px 5px 0 #141414',
                borderRadius: 4,
                padding: '12px 11px',
              }}
            >
              {renderLinksStack(0)}
              {renderSocialsRow({ marginTop: 12 })}
            </div>
          </div>
        )}

        {/* 7. Minimal Solid Themes */}
        {layout === 'minimal' && (
          <div style={{ flex: '1 0 auto', textAlign: 'center' }}>
            {hasAvatar ? (
              <img
                src={profilePicUrl!}
                alt=""
                onError={() => setAvatarFailed(true)}
                style={{
                  width: 72,
                  height: 72,
                  borderRadius: tokens.avatarRadius,
                  objectFit: 'cover',
                  border: `3px solid ${tokens.accent}`,
                  outline: `1px solid ${tokens.accent}66`,
                  outlineOffset: 4,
                  display: 'block',
                  margin: '0 auto 14px',
                  backgroundColor: tokens.card,
                }}
              />
            ) : (
              <span
                aria-hidden="true"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 72,
                  height: 72,
                  borderRadius: tokens.avatarRadius,
                  border: `3px solid ${tokens.accent}`,
                  outline: `1px solid ${tokens.accent}66`,
                  outlineOffset: 4,
                  margin: '0 auto 14px',
                  backgroundColor: tokens.card,
                  color: tokens.buttonText,
                  fontFamily: tokens.headingFont,
                  fontSize: 21,
                  fontWeight: 600,
                }}
              >
                {initials}
              </span>
            )}

            <div
              style={{
                fontFamily: tokens.headingFont,
                color: tokens.text,
                fontSize: 19,
                fontWeight: 600,
                letterSpacing: '-0.01em',
                overflowWrap: 'break-word',
              }}
            >
              {titleText}
            </div>

            {showHandleSubtitle && (
              <div
                style={{
                  color: tokens.text,
                  opacity: 0.65,
                  fontSize: 11.5,
                  marginTop: 2,
                }}
              >
                @{displaySlugHandle}
              </div>
            )}

            {bioText.trim() && (
              <div
                style={{
                  color: tokens.text,
                  opacity: 0.78,
                  fontSize: 12.5,
                  lineHeight: 1.5,
                  marginTop: 6,
                  overflowWrap: 'break-word',
                }}
              >
                {bioText.trim()}
              </div>
            )}

            {renderSocialsRow({ marginTop: 14 })}
            {renderLinksStack(18)}
          </div>
        )}

        {/* SprintDM branding footer (rendered across every theme) */}
        <footer
          style={{
            marginTop: 22,
            padding: '6px 12px 0',
            display: 'flex',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <a
            href={SITE_BASE}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 7,
              padding: '6px 11px',
              borderRadius: tokens.socialRadius,
              backgroundColor: tokens.footerBg,
              color: tokens.footerText,
              border:
                layout === 'window' || layout === 'zine'
                  ? '1.5px solid #14161A'
                  : `1px solid ${hairline}`,
              textDecoration: 'none',
              fontSize: 10.5,
              fontWeight: 500,
            }}
          >
            <SpeedMarkMini />
            <span>Powered by SprintDM</span>
            <span
              aria-hidden="true"
              style={{
                width: 1,
                height: 10,
                backgroundColor: 'currentColor',
                opacity: 0.25,
              }}
            />
            <span style={{ fontWeight: 600, opacity: 0.85 }}>sprintdm.site</span>
          </a>
        </footer>
      </div>
    </IphoneMockup>
  );
}
