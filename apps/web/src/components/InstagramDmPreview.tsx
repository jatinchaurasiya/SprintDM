import {
  Camera,
  ChevronLeft,
  Film,
  Heart,
  Image as ImageIcon,
  Mic,
  Phone,
  Video,
} from 'lucide-react';
import { useThemeMode } from '../contexts/ThemeModeContext';

export interface InstagramDmPreviewProps {
  username: string;
  accountType: 'CREATOR' | 'BUSINESS';
  profilePicUrl: string | null;
  triggerType: 'comment' | 'story_reply' | 'dm_keyword';
  matchType: 'exact' | 'contains' | 'any';
  sampleKeyword: string;
  publicReply: string;
  dmText: string;
  btnTitle: string;
  btnUrl: string;
  requireFollowGate: boolean;
  isFreePlan: boolean;
  selectedMediaUrl?: string;
}

export function InstagramDmPreview({
  username,
  accountType,
  profilePicUrl,
  triggerType,
  matchType,
  sampleKeyword,
  publicReply,
  dmText,
  btnTitle,
  btnUrl,
  requireFollowGate,
  isFreePlan,
  selectedMediaUrl,
}: InstagramDmPreviewProps) {
  const { mode } = useThemeMode();
  const isDark = mode === 'dark';

  const screenBg = isDark ? '#000000' : '#FFFFFF';
  const screenText = isDark ? '#F5F5F5' : '#0F0F10';
  const mutedText = isDark ? '#A8A8A8' : '#737373';
  const hairline = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.09)';
  const incomingBg = isDark ? '#262626' : '#EFEFEF';
  const cardBg = isDark ? '#1C1C1F' : '#F2F3F5';
  const triggerStripBg = isDark ? '#141416' : '#F6F6F7';
  const igBlue = '#0095F6';
  const igOutgoingBg = '#3797F0';

  const cleanHandle = username || 'creator';
  const initials = cleanHandle.slice(0, 2).toUpperCase();
  const triggerText =
    matchType === 'any'
      ? sampleKeyword || 'Love this!'
      : sampleKeyword || 'guide';
  const hasButton = Boolean(btnTitle.trim() && btnUrl.trim());
  const bodyText = dmText.trim() || 'Your DM text will appear here.';
  const footerText = isFreePlan ? 'Sent via SprintDM' : '';
  const fullMessageText = footerText ? `${bodyText}\n\n${footerText}` : bodyText;
  const usesGenericCard = hasButton && fullMessageText.length <= 80;

  return (
    <div
      role="region"
      aria-label="iPhone Instagram DM preview"
      style={{
        width: '100%',
        maxWidth: 312,
        borderRadius: 42,
        padding: 10,
        backgroundColor: '#18181B',
        border: '1px solid rgba(255,255,255,0.16)',
        boxShadow: isDark
          ? '0 20px 44px -18px rgba(0,0,0,0.75)'
          : '0 18px 40px -18px rgba(15,15,20,0.28)',
      }}
    >
      <div
        style={{
          borderRadius: 33,
          overflow: 'hidden',
          backgroundColor: screenBg,
          color: screenText,
          border: `1px solid ${hairline}`,
          display: 'flex',
          flexDirection: 'column',
          fontFamily:
            'system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif',
        }}
      >
        {/* iOS Status Bar + Dynamic Island */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '9px 18px 6px',
            fontSize: 11,
            fontWeight: 600,
            letterSpacing: '-0.01em',
          }}
        >
          <span>9:41</span>
          <div
            aria-hidden="true"
            style={{
              width: 78,
              height: 21,
              borderRadius: 999,
              backgroundColor: '#000000',
              border: '1px solid rgba(255,255,255,0.08)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              paddingRight: 7,
            }}
          >
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: 999,
                backgroundColor: '#1B1B22',
                border: '1px solid rgba(255,255,255,0.12)',
              }}
            />
          </div>
          <svg
            width="42"
            height="11"
            viewBox="0 0 42 11"
            fill="none"
            aria-hidden="true"
          >
            {/* Cellular bars */}
            <rect x="0" y="7" width="2.2" height="3" rx="0.6" fill="currentColor" />
            <rect x="3.2" y="5" width="2.2" height="5" rx="0.6" fill="currentColor" />
            <rect x="6.4" y="3" width="2.2" height="7" rx="0.6" fill="currentColor" />
            <rect x="9.6" y="1" width="2.2" height="9" rx="0.6" fill="currentColor" />
            {/* Battery */}
            <rect
              x="21"
              y="1.2"
              width="17"
              height="8.6"
              rx="2.2"
              stroke="currentColor"
              strokeWidth="1"
              strokeOpacity="0.6"
            />
            <rect x="22.8" y="2.8" width="12.5" height="5.4" rx="1" fill="currentColor" />
            <rect x="38.8" y="3.8" width="1.6" height="3.4" rx="0.7" fill="currentColor" fillOpacity="0.6" />
          </svg>
        </div>

        {/* Instagram DM Navigation Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '6px 12px 9px',
            borderBottom: `1px solid ${hairline}`,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <ChevronLeft size={18} strokeWidth={2} aria-hidden="true" />
            {profilePicUrl ? (
              <img
                src={profilePicUrl}
                alt=""
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 999,
                  objectFit: 'cover',
                  flexShrink: 0,
                  backgroundColor: cardBg,
                }}
              />
            ) : (
              <span
                aria-hidden="true"
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 999,
                  backgroundColor: '#521FE6',
                  color: '#FFFFFF',
                  fontSize: 11,
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {initials}
              </span>
            )}
            <div style={{ minWidth: 0, textAlign: 'left' }}>
              <div
                style={{
                  fontSize: 12.5,
                  fontWeight: 600,
                  lineHeight: 1.15,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                @{cleanHandle}
              </div>
              <div style={{ fontSize: 10, color: mutedText, lineHeight: 1.2 }}>
                {accountType === 'BUSINESS' ? 'Business' : 'Creator'} · Instagram
              </div>
            </div>
          </div>

          <div
            aria-hidden="true"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              color: screenText,
              opacity: 0.85,
              flexShrink: 0,
            }}
          >
            <Phone size={15} strokeWidth={1.8} />
            <Video size={17} strokeWidth={1.8} />
          </div>
        </div>

        {/* Instagram DM Conversation Thread */}
        <div
          style={{
            minHeight: 312,
            padding: '12px 12px 14px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'flex-end',
            gap: 10,
          }}
        >
          <div
            style={{
              fontSize: 10,
              color: mutedText,
              textAlign: 'center',
              marginBottom: 2,
            }}
          >
            Today 9:41 AM
          </div>

          {/* Trigger Context */}
          {triggerType === 'comment' && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 9,
                padding: '8px 10px',
                borderRadius: 14,
                backgroundColor: triggerStripBg,
                border: `1px solid ${hairline}`,
                textAlign: 'left',
              }}
            >
              {selectedMediaUrl ? (
                <img
                  src={selectedMediaUrl}
                  alt=""
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 8,
                    objectFit: 'cover',
                    flexShrink: 0,
                  }}
                />
              ) : (
                <span
                  aria-hidden="true"
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 8,
                    backgroundColor: cardBg,
                    color: mutedText,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Film size={15} strokeWidth={1.7} />
                </span>
              )}
              <div style={{ minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    fontSize: 11,
                    color: screenText,
                    lineHeight: 1.3,
                    overflowWrap: 'break-word',
                  }}
                >
                  <strong>@alex.creates</strong> commented “{triggerText}”
                </div>
                <div
                  style={{
                    fontSize: 10.5,
                    color: mutedText,
                    lineHeight: 1.3,
                    marginTop: 2,
                    overflowWrap: 'break-word',
                  }}
                >
                  Public reply: “{publicReply.trim() || 'Sent. Check your DM'}”
                </div>
              </div>
            </div>
          )}

          {triggerType === 'story_reply' && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-start',
                gap: 4,
              }}
            >
              <div style={{ fontSize: 10, color: mutedText, paddingLeft: 4 }}>
                @alex.creates replied to your story
              </div>
              <div
                style={{
                  maxWidth: '78%',
                  padding: '8px 12px',
                  borderRadius: '18px 18px 18px 6px',
                  backgroundColor: incomingBg,
                  color: screenText,
                  fontSize: 12.5,
                  lineHeight: 1.35,
                  textAlign: 'left',
                  overflowWrap: 'break-word',
                }}
              >
                {triggerText}
              </div>
            </div>
          )}

          {triggerType === 'dm_keyword' && (
            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-start',
              }}
            >
              <div
                style={{
                  maxWidth: '78%',
                  padding: '8px 12px',
                  borderRadius: '18px 18px 18px 6px',
                  backgroundColor: incomingBg,
                  color: screenText,
                  fontSize: 12.5,
                  lineHeight: 1.35,
                  textAlign: 'left',
                  overflowWrap: 'break-word',
                }}
              >
                {triggerText}
              </div>
            </div>
          )}

          {/* Optional Follow-Gate Step */}
          {requireFollowGate && (
            <>
              <div
                style={{
                  maxWidth: '86%',
                  alignSelf: 'flex-end',
                  borderRadius: 16,
                  overflow: 'hidden',
                  backgroundColor: cardBg,
                  border: `1px solid ${hairline}`,
                  textAlign: 'left',
                }}
              >
                <div
                  style={{
                    padding: '9px 12px',
                    fontSize: 11.5,
                    lineHeight: 1.35,
                    color: screenText,
                  }}
                >
                  Tap below to verify you follow @{cleanHandle} and unlock your link.
                </div>
                <div
                  style={{
                    borderTop: `1px solid ${hairline}`,
                    padding: '7px 12px',
                    textAlign: 'center',
                    fontSize: 11.5,
                    fontWeight: 600,
                    color: igBlue,
                  }}
                >
                  Verify &amp; Unlock
                </div>
              </div>
              <div
                style={{
                  fontSize: 9.5,
                  color: mutedText,
                  textAlign: 'center',
                }}
              >
                After follow verified
              </div>
            </>
          )}

          {/* Automated Creator DM Reply */}
          {usesGenericCard ? (
            <div
              style={{
                maxWidth: '88%',
                alignSelf: 'flex-end',
                borderRadius: 18,
                overflow: 'hidden',
                backgroundColor: cardBg,
                border: `1px solid ${hairline}`,
                textAlign: 'left',
              }}
            >
              <div
                style={{
                  padding: '10px 12px',
                  fontSize: 12.5,
                  lineHeight: 1.4,
                  color: dmText.trim() ? screenText : mutedText,
                  whiteSpace: 'pre-wrap',
                  overflowWrap: 'break-word',
                }}
              >
                {bodyText}
                {isFreePlan && (
                  <div
                    style={{
                      marginTop: 8,
                      fontSize: 10.5,
                      color: mutedText,
                    }}
                  >
                    Sent via SprintDM
                  </div>
                )}
              </div>
              <div
                style={{
                  borderTop: `1px solid ${hairline}`,
                  padding: '9px 12px',
                  textAlign: 'center',
                  fontSize: 12.5,
                  fontWeight: 600,
                  color: igBlue,
                }}
              >
                {btnTitle.trim()}
              </div>
            </div>
          ) : (
            <div
              style={{
                maxWidth: '86%',
                alignSelf: 'flex-end',
                borderRadius: '18px 18px 6px 18px',
                padding: '10px 13px',
                backgroundColor: igOutgoingBg,
                color: '#FFFFFF',
                fontSize: 12.5,
                lineHeight: 1.4,
                textAlign: 'left',
                whiteSpace: 'pre-wrap',
                overflowWrap: 'break-word',
                opacity: dmText.trim() ? 1 : 0.82,
              }}
            >
              <div>{bodyText}</div>
              {isFreePlan && (
                <div style={{ marginTop: 8, fontSize: 10.5, opacity: 0.85 }}>
                  Sent via SprintDM
                </div>
              )}
              {hasButton && (
                <div
                  style={{
                    marginTop: 8,
                    paddingTop: 6,
                    borderTop: '1px solid rgba(255,255,255,0.22)',
                    fontSize: 11.5,
                    fontWeight: 600,
                  }}
                >
                  {btnTitle.trim()} &rarr;
                </div>
              )}
            </div>
          )}
        </div>

        {/* Instagram DM Composer Bar */}
        <div style={{ padding: '6px 10px 8px' }}>
          <div
            aria-hidden="true"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              borderRadius: 999,
              padding: '5px 12px 5px 6px',
              backgroundColor: cardBg,
              border: `1px solid ${hairline}`,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 999,
                  backgroundColor: igOutgoingBg,
                  color: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Camera size={13} strokeWidth={2} />
              </span>
              <span style={{ fontSize: 12, color: mutedText }}>Message...</span>
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 9,
                color: screenText,
                opacity: 0.78,
              }}
            >
              <Mic size={14} strokeWidth={1.8} />
              <ImageIcon size={14} strokeWidth={1.8} />
              <Heart size={14} strokeWidth={1.8} />
            </div>
          </div>
        </div>

        {/* iPhone Home Indicator */}
        <div
          aria-hidden="true"
          style={{
            display: 'flex',
            justifyContent: 'center',
            padding: '2px 0 7px',
          }}
        >
          <span
            style={{
              width: 108,
              height: 4,
              borderRadius: 999,
              backgroundColor: isDark
                ? 'rgba(255,255,255,0.34)'
                : 'rgba(0,0,0,0.26)',
            }}
          />
        </div>
      </div>
    </div>
  );
}
