import { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import {
  BIO_SOCIAL_PLATFORMS,
  DOMAIN_CONFIG,
  normalizeBioSocialUrl,
  resolveBioRenderTokens,
  type BioSocialItem,
  type BioSocialPlatform,
  type BioThemePresetId,
} from '@sprintdm/shared';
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
 * served at sprintdm.site/@slug, sharing tokens via resolveBioRenderTokens.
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

  const cleanHandle = username.replace(/^@/, '').trim();
  const titleText =
    displayName.trim() || (cleanHandle ? `@${cleanHandle}` : 'Creator Name');
  const initials =
    titleText.replace(/^@/, '').slice(0, 2).toUpperCase() || 'SD';
  const showHandleSubtitle =
    Boolean(cleanHandle) &&
    titleText.toLowerCase() !== `@${cleanHandle.toLowerCase()}`;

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
    : `${DOMAIN_CONFIG.root}/@${cleanSlug}`;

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
          <Lock size={10} strokeWidth={2} style={{ opacity: 0.65, flexShrink: 0 }} aria-hidden="true" />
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
      <div
        style={{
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
          padding: '22px 16px 14px',
          fontFamily: tokens.bodyFont,
          color: tokens.text,
        }}
      >
        <div style={{ flex: '1 0 auto', textAlign: 'center' }}>
          {profilePicUrl && !avatarFailed ? (
            <img
              src={profilePicUrl}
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
              @{cleanHandle}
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

          {activeSocials.length > 0 && (
            <div
              style={{
                marginTop: 14,
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'center',
                gap: 8,
              }}
            >
              {activeSocials.map((s, idx) => {
                const label = BIO_SOCIAL_PLATFORMS[s.platform].label;
                const sharedStyle = {
                  width: 34,
                  height: 34,
                  borderRadius: tokens.socialRadius,
                  backgroundColor: tokens.footerBg,
                  color: tokens.footerText,
                  border: `1px solid ${hairline}`,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  textDecoration: 'none',
                } as const;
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
          )}

          <div
            style={{
              marginTop: 18,
              display: 'flex',
              flexDirection: 'column',
              gap: 9,
            }}
          >
            {activeLinks.length > 0 ? (
              activeLinks.map((link, idx) => {
                let validHref: string | null = null;
                try {
                  const u = new URL(link.url);
                  if (u.protocol === 'https:' || u.protocol === 'http:') {
                    validHref = u.toString();
                  }
                } catch {
                  validHref = null;
                }
                const linkStyle = {
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  minHeight: 46,
                  padding: '11px 14px',
                  borderRadius: tokens.radius,
                  backgroundColor: tokens.card,
                  color: tokens.buttonText,
                  fontWeight: 600,
                  fontSize: 13,
                  textAlign: 'left' as const,
                  textDecoration: 'none',
                  border: `1px solid ${hairline}`,
                  overflowWrap: 'break-word' as const,
                };
                const inner = (
                  <>
                    <span style={{ minWidth: 0, overflowWrap: 'break-word' }}>
                      {link.title.trim() || 'Untitled link'}
                    </span>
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
                  </>
                );
                return validHref ? (
                  <a
                    key={link.id ?? idx}
                    href={validHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={linkStyle}
                  >
                    {inner}
                  </a>
                ) : (
                  <div key={link.id ?? idx} style={linkStyle}>
                    {inner}
                  </div>
                );
              })
            ) : (
              <div
                style={{
                  color: tokens.text,
                  opacity: 0.65,
                  fontSize: 12.5,
                  border: `1px dashed ${hairline}`,
                  borderRadius: tokens.radius,
                  padding: 16,
                }}
              >
                Your action links appear here
              </div>
            )}
          </div>
        </div>

        {/* SprintDM branding footer (rendered across every theme) */}
        <footer
          style={{
            marginTop: 22,
            paddingTop: 6,
            display: 'flex',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <a
            href={DOMAIN_CONFIG.siteUrl}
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
              border: `1px solid ${hairline}`,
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
