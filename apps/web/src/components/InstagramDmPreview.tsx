import {
  Bookmark,
  Camera,
  ChevronLeft,
  Film,
  Heart,
  Image as ImageIcon,
  MessageCircle,
  Mic,
  MoreHorizontal,
  Phone,
  Send,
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
  selectedMediaCaption?: string;
  view?: 'dm' | 'post';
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
  if (profilePicUrl) {
    return (
      <img
        src={profilePicUrl}
        alt=""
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
        fontSize: Math.max(9, Math.round(size * 0.36)),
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
  selectedMediaCaption,
  view = 'dm',
}: InstagramDmPreviewProps) {
  const { mode } = useThemeMode();
  const isDark = mode === 'dark';

  const screenBg = isDark ? '#000000' : '#FFFFFF';
  const screenText = isDark ? '#F5F5F5' : '#0F0F10';
  const mutedText = isDark ? '#A1A1AA' : '#71717A';
  const hairline = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.09)';
  const incomingBg = isDark ? '#262626' : '#EFEFEF';
  const surfaceBg = isDark ? '#18181B' : '#F4F4F5';
  const cardBg = isDark ? '#202024' : '#F3F4F6';
  const igActionBlue = '#0095F6';
  const igOutgoingBlue = '#3797F0';

  const cleanHandle = username || 'creator';
  const initials = cleanHandle.slice(0, 2).toUpperCase();
  const accountLabel = accountType === 'BUSINESS' ? 'Business' : 'Creator';
  const triggerText =
    matchType === 'any'
      ? sampleKeyword || 'Love this'
      : sampleKeyword || 'guide';
  const hasButton = Boolean(btnTitle.trim() && btnUrl.trim());
  const bodyText = dmText.trim() || 'Thanks for reaching out. Here is the link you requested.';
  const footerText = isFreePlan ? 'Sent via SprintDM' : '';
  const fullMessageText = footerText ? `${bodyText}\n\n${footerText}` : bodyText;
  const usesGenericCard = hasButton && fullMessageText.length <= 80;
  const showPostView = triggerType === 'comment' && view === 'post';

  return (
    <div
      role="region"
      aria-label="iPhone Instagram preview"
      style={{
        position: 'relative',
        width: '100%',
        maxWidth: 312,
        paddingLeft: 3,
        paddingRight: 3,
      }}
    >
      {/* Left hardware buttons (Action + Volume Up/Down) */}
      <span
        aria-hidden="true"
        style={{
          position: 'absolute',
          left: 0,
          top: 86,
          width: 3,
          height: 20,
          borderRadius: '2px 0 0 2px',
          backgroundColor: isDark ? '#3F3F46' : '#52525B',
        }}
      />
      <span
        aria-hidden="true"
        style={{
          position: 'absolute',
          left: 0,
          top: 122,
          width: 3,
          height: 36,
          borderRadius: '2px 0 0 2px',
          backgroundColor: isDark ? '#3F3F46' : '#52525B',
        }}
      />
      <span
        aria-hidden="true"
        style={{
          position: 'absolute',
          left: 0,
          top: 168,
          width: 3,
          height: 36,
          borderRadius: '2px 0 0 2px',
          backgroundColor: isDark ? '#3F3F46' : '#52525B',
        }}
      />
      {/* Right hardware button (Power) */}
      <span
        aria-hidden="true"
        style={{
          position: 'absolute',
          right: 0,
          top: 138,
          width: 3,
          height: 52,
          borderRadius: '0 2px 2px 0',
          backgroundColor: isDark ? '#3F3F46' : '#52525B',
        }}
      />

      {/* Titanium Chassis */}
      <div
        style={{
          width: '100%',
          borderRadius: 46,
          padding: 9,
          background: 'linear-gradient(165deg, #2B2B30 0%, #151518 100%)',
          border: '1px solid rgba(255,255,255,0.18)',
          boxShadow: isDark
            ? '0 24px 48px -14px rgba(0,0,0,0.85), inset 0 0 0 1px rgba(0,0,0,0.7)'
            : '0 22px 44px -16px rgba(20,20,24,0.32), 0 4px 12px -4px rgba(20,20,24,0.14), inset 0 0 0 1px rgba(0,0,0,0.7)',
        }}
      >
        {/* OLED Screen */}
        <div
          style={{
            borderRadius: 37,
            overflow: 'hidden',
            backgroundColor: screenBg,
            color: screenText,
            border: '1px solid rgba(0,0,0,0.9)',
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
              padding: '10px 18px 8px',
              fontSize: 11.5,
              fontWeight: 600,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            <span>9:41</span>
            <div
              aria-hidden="true"
              style={{
                width: 82,
                height: 23,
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
                  width: 8,
                  height: 8,
                  borderRadius: 999,
                  backgroundColor: '#161822',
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

          {showPostView ? (
            <>
              {/* Instagram Post Header */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '6px 12px 8px',
                  borderBottom: `1px solid ${hairline}`,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <CreatorAvatar
                    profilePicUrl={profilePicUrl}
                    initials={initials}
                    size={26}
                    bgColor={surfaceBg}
                  />
                  <span style={{ fontSize: 12.5, fontWeight: 600 }}>
                    {cleanHandle}
                  </span>
                </div>
                <MoreHorizontal size={16} strokeWidth={1.8} aria-hidden="true" />
              </div>

              {/* Post / Reel Media */}
              <div
                style={{
                  width: '100%',
                  height: 156,
                  backgroundColor: surfaceBg,
                  borderBottom: `1px solid ${hairline}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  position: 'relative',
                  overflow: 'hidden',
                }}
              >
                {selectedMediaUrl ? (
                  <img
                    src={selectedMediaUrl}
                    alt=""
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                    }}
                  />
                ) : (
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 6,
                      color: mutedText,
                      padding: 16,
                      textAlign: 'center',
                    }}
                  >
                    <Film size={22} strokeWidth={1.5} aria-hidden="true" />
                    <span style={{ fontSize: 11.5, fontWeight: 500 }}>
                      Selected post or Reel
                    </span>
                  </div>
                )}
              </div>

              {/* Instagram Post Actions */}
              <div
                aria-hidden="true"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '9px 12px 6px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <Heart size={17} strokeWidth={1.8} />
                  <MessageCircle size={17} strokeWidth={1.8} />
                  <Send size={16} strokeWidth={1.8} />
                </div>
                <Bookmark size={17} strokeWidth={1.8} />
              </div>

              {selectedMediaCaption && (
                <div
                  style={{
                    padding: '0 12px 8px',
                    fontSize: 11.5,
                    lineHeight: 1.35,
                    color: screenText,
                    overflow: 'hidden',
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    textAlign: 'left',
                  }}
                >
                  <strong>{cleanHandle}</strong> {selectedMediaCaption}
                </div>
              )}

              {/* Comments Thread */}
              <div
                style={{
                  borderTop: `1px solid ${hairline}`,
                  padding: '10px 12px 16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  minHeight: 196,
                  textAlign: 'left',
                }}
              >
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    color: mutedText,
                    textAlign: 'center',
                  }}
                >
                  Comments
                </div>

                {/* Commenter Row */}
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                  <span
                    aria-hidden="true"
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 999,
                      backgroundColor: incomingBg,
                      color: screenText,
                      fontSize: 9.5,
                      fontWeight: 600,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    AC
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12, lineHeight: 1.35 }}>
                      <strong>alex.creates</strong>{' '}
                      <span style={{ overflowWrap: 'break-word' }}>{triggerText}</span>
                    </div>
                    <div style={{ fontSize: 10, color: mutedText, marginTop: 2 }}>
                      1m · Reply
                    </div>
                  </div>
                  <Heart size={12} strokeWidth={1.6} style={{ color: mutedText, marginTop: 4 }} />
                </div>

                {/* Creator Public Reply */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 8,
                    paddingLeft: 28,
                  }}
                >
                  <CreatorAvatar
                    profilePicUrl={profilePicUrl}
                    initials={initials}
                    size={22}
                    bgColor={surfaceBg}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12, lineHeight: 1.35 }}>
                      <strong>{cleanHandle}</strong>{' '}
                      <span style={{ overflowWrap: 'break-word' }}>
                        {publicReply.trim() || 'Sent. Check your DM'}
                      </span>
                    </div>
                    <div style={{ fontSize: 10, color: mutedText, marginTop: 2 }}>
                      Just now · Creator
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <>
              {/* Instagram DM Header */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '6px 12px 9px',
                  borderBottom: `1px solid ${hairline}`,
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    minWidth: 0,
                  }}
                >
                  <ChevronLeft size={18} strokeWidth={2} aria-hidden="true" />
                  <CreatorAvatar
                    profilePicUrl={profilePicUrl}
                    initials={initials}
                    size={28}
                    bgColor={surfaceBg}
                  />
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
                      {cleanHandle}
                    </div>
                    <div style={{ fontSize: 10, color: mutedText, lineHeight: 1.2 }}>
                      @{cleanHandle}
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
                  <Phone size={15} strokeWidth={1.7} />
                  <Video size={17} strokeWidth={1.7} />
                </div>
              </div>

              {/* Conversation Body: Real IG Profile Intro + Thread */}
              <div
                style={{
                  padding: '16px 12px 14px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                  minHeight: 374,
                  justifyContent: 'space-between',
                }}
              >
                {/* Authentic Instagram Profile Intro at top of DM thread */}
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 5,
                    paddingBottom: 6,
                  }}
                >
                  <CreatorAvatar
                    profilePicUrl={profilePicUrl}
                    initials={initials}
                    size={52}
                    bgColor={surfaceBg}
                  />
                  <div
                    style={{
                      fontSize: 13.5,
                      fontWeight: 600,
                      letterSpacing: '-0.01em',
                      marginTop: 2,
                    }}
                  >
                    @{cleanHandle}
                  </div>
                  <div style={{ fontSize: 11, color: mutedText }}>
                    {accountLabel} · Instagram
                  </div>
                  <span
                    aria-hidden="true"
                    style={{
                      marginTop: 4,
                      padding: '4px 12px',
                      borderRadius: 8,
                      backgroundColor: incomingBg,
                      color: screenText,
                      fontSize: 11,
                      fontWeight: 600,
                    }}
                  >
                    View profile
                  </span>
                </div>

                {/* Messages Flow */}
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <div
                    style={{
                      fontSize: 10,
                      color: mutedText,
                      textAlign: 'center',
                    }}
                  >
                    Today 9:41 AM
                  </div>

                  {/* Follower Action (Right side) */}
                  {triggerType === 'comment' && (
                    <div
                      style={{
                        alignSelf: 'flex-end',
                        maxWidth: '84%',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'flex-end',
                        gap: 3,
                      }}
                    >
                      <div
                        style={{
                          fontSize: 10,
                          color: mutedText,
                          paddingRight: 4,
                        }}
                      >
                        Commented on your {selectedMediaUrl ? 'post' : 'Reel'}
                      </div>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          padding: '7px 10px',
                          borderRadius: 16,
                          backgroundColor: surfaceBg,
                          border: `1px solid ${hairline}`,
                          textAlign: 'left',
                        }}
                      >
                        {selectedMediaUrl ? (
                          <img
                            src={selectedMediaUrl}
                            alt=""
                            style={{
                              width: 32,
                              height: 32,
                              borderRadius: 7,
                              objectFit: 'cover',
                              flexShrink: 0,
                            }}
                          />
                        ) : (
                          <span
                            aria-hidden="true"
                            style={{
                              width: 32,
                              height: 32,
                              borderRadius: 7,
                              backgroundColor: cardBg,
                              color: mutedText,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                            }}
                          >
                            <Film size={14} strokeWidth={1.6} />
                          </span>
                        )}
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: 12,
                              color: screenText,
                              fontWeight: 500,
                              overflowWrap: 'break-word',
                            }}
                          >
                            “{triggerText}”
                          </div>
                          {publicReply.trim() && (
                            <div
                              style={{
                                fontSize: 10,
                                color: mutedText,
                                marginTop: 1,
                                overflowWrap: 'break-word',
                              }}
                            >
                              Reply: {publicReply.trim()}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {triggerType === 'story_reply' && (
                    <div
                      style={{
                        alignSelf: 'flex-end',
                        maxWidth: '80%',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'flex-end',
                        gap: 4,
                      }}
                    >
                      <div
                        style={{
                          fontSize: 10,
                          color: mutedText,
                          paddingRight: 4,
                        }}
                      >
                        Replied to your story
                      </div>
                      <div
                        aria-hidden="true"
                        style={{
                          width: 62,
                          height: 88,
                          borderRadius: 12,
                          background: isDark
                            ? 'linear-gradient(160deg, #27272A 0%, #18181B 100%)'
                            : 'linear-gradient(160deg, #E4E4E7 0%, #D4D4D8 100%)',
                          border: `1px solid ${hairline}`,
                          padding: 6,
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          <CreatorAvatar
                            profilePicUrl={profilePicUrl}
                            initials={initials}
                            size={14}
                            bgColor={surfaceBg}
                          />
                          <span
                            style={{
                              fontSize: 8.5,
                              fontWeight: 600,
                              color: screenText,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {cleanHandle}
                          </span>
                        </div>
                        <div
                          style={{
                            fontSize: 8.5,
                            color: mutedText,
                            textAlign: 'left',
                          }}
                        >
                          Story
                        </div>
                      </div>
                      <div
                        style={{
                          padding: '7px 12px',
                          borderRadius: '18px 18px 4px 18px',
                          backgroundColor: igOutgoingBlue,
                          color: '#FFFFFF',
                          fontSize: 12.5,
                          lineHeight: 1.35,
                          overflowWrap: 'break-word',
                        }}
                      >
                        {triggerText}
                      </div>
                    </div>
                  )}

                  {triggerType === 'dm_keyword' && (
                    <div style={{ alignSelf: 'flex-end', maxWidth: '78%' }}>
                      <div
                        style={{
                          padding: '7px 12px',
                          borderRadius: '18px 18px 4px 18px',
                          backgroundColor: igOutgoingBlue,
                          color: '#FFFFFF',
                          fontSize: 12.5,
                          lineHeight: 1.35,
                          overflowWrap: 'break-word',
                        }}
                      >
                        {triggerText}
                      </div>
                    </div>
                  )}

                  {/* Optional Follow-Gate Step (Left side, from Creator) */}
                  {requireFollowGate && (
                    <>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'flex-end',
                          gap: 6,
                          maxWidth: '88%',
                        }}
                      >
                        <CreatorAvatar
                          profilePicUrl={profilePicUrl}
                          initials={initials}
                          size={22}
                          bgColor={surfaceBg}
                        />
                        <div
                          style={{
                            flex: 1,
                            borderRadius: 16,
                            overflow: 'hidden',
                            backgroundColor: cardBg,
                            border: `1px solid ${hairline}`,
                            textAlign: 'left',
                          }}
                        >
                          <div
                            style={{
                              padding: '8px 11px',
                              fontSize: 11.5,
                              lineHeight: 1.35,
                              color: screenText,
                            }}
                          >
                            Tap below to verify you follow @{cleanHandle} and unlock
                            your link.
                          </div>
                          <div
                            style={{
                              borderTop: `1px solid ${hairline}`,
                              padding: '7px 11px',
                              textAlign: 'center',
                              fontSize: 11.5,
                              fontWeight: 600,
                              color: igActionBlue,
                            }}
                          >
                            Verify &amp; Unlock
                          </div>
                        </div>
                      </div>
                      <div
                        style={{
                          fontSize: 9.5,
                          color: mutedText,
                          textAlign: 'center',
                        }}
                      >
                        Follow verified
                      </div>
                    </>
                  )}

                  {/* Creator's Automated DM Reply (Left side with creator avatar) */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'flex-end',
                      gap: 6,
                      maxWidth: '88%',
                    }}
                  >
                    <CreatorAvatar
                      profilePicUrl={profilePicUrl}
                      initials={initials}
                      size={22}
                      bgColor={surfaceBg}
                    />

                    {usesGenericCard ? (
                      <div
                        style={{
                          flex: 1,
                          borderRadius: 18,
                          overflow: 'hidden',
                          backgroundColor: cardBg,
                          border: `1px solid ${hairline}`,
                          textAlign: 'left',
                        }}
                      >
                        <div
                          style={{
                            padding: '9px 12px',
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
                                marginTop: 6,
                                fontSize: 10,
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
                            padding: '8px 12px',
                            textAlign: 'center',
                            fontSize: 12.5,
                            fontWeight: 600,
                            color: igActionBlue,
                          }}
                        >
                          {btnTitle.trim()}
                        </div>
                      </div>
                    ) : (
                      <div
                        style={{
                          borderRadius: '18px 18px 18px 4px',
                          padding: '9px 12px',
                          backgroundColor: incomingBg,
                          color: dmText.trim() ? screenText : mutedText,
                          fontSize: 12.5,
                          lineHeight: 1.4,
                          textAlign: 'left',
                          whiteSpace: 'pre-wrap',
                          overflowWrap: 'break-word',
                        }}
                      >
                        <div>{bodyText}</div>
                        {isFreePlan && (
                          <div
                            style={{
                              marginTop: 6,
                              fontSize: 10,
                              color: mutedText,
                            }}
                          >
                            Sent via SprintDM
                          </div>
                        )}
                        {hasButton && (
                          <div
                            style={{
                              marginTop: 7,
                              paddingTop: 6,
                              borderTop: `1px solid ${hairline}`,
                              fontSize: 11.5,
                              fontWeight: 600,
                              color: igActionBlue,
                            }}
                          >
                            {btnTitle.trim()} &rarr;
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}

          {/* Instagram Composer Bar */}
          <div style={{ padding: '4px 10px 6px' }}>
            <div
              aria-hidden="true"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                borderRadius: 999,
                padding: '5px 12px 5px 5px',
                backgroundColor: surfaceBg,
                border: `1px solid ${hairline}`,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 999,
                    backgroundColor: igOutgoingBlue,
                    color: '#FFFFFF',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Camera size={13} strokeWidth={2} />
                </span>
                <span style={{ fontSize: 12, color: mutedText }}>
                  {showPostView ? `Comment as alex.creates...` : 'Message...'}
                </span>
              </div>
              {!showPostView && (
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
              )}
            </div>
          </div>

          {/* iOS Home Indicator */}
          <div
            aria-hidden="true"
            style={{
              display: 'flex',
              justifyContent: 'center',
              padding: '3px 0 7px',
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
    </div>
  );
}
