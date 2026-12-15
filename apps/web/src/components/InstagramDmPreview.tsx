import { useEffect, useState, type FormEvent } from 'react';
import {
  Bookmark,
  Camera,
  ChevronLeft,
  Film,
  Heart,
  Image as ImageIcon,
  MessageCircle,
  MoreHorizontal,
  Phone,
  RotateCcw,
  Send,
  Video,
} from 'lucide-react';
import { matchesRuleText } from '@sprintdm/shared';
import { Button } from '@astryxdesign/core/Button';
import { useThemeMode } from '../contexts/ThemeModeContext';

export interface InstagramDmPreviewProps {
  accountName: string;
  username: string;
  accountType: 'CREATOR' | 'BUSINESS';
  profilePicUrl: string | null;
  triggerType: 'comment' | 'story_reply' | 'dm_keyword';
  matchType: 'exact' | 'contains' | 'any';
  keywords: string[];
  publicReplies: string[];
  dmText: string;
  btnTitle: string;
  btnUrl: string;
  requireFollowGate: boolean;
  isFreePlan: boolean;
  selectedMediaUrl?: string;
  selectedMediaCaption?: string;
  view?: 'dm' | 'post';
  onViewChange?: (next: 'dm' | 'post') => void;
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
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [profilePicUrl]);

  if (profilePicUrl && !imgFailed) {
    return (
      <img
        src={profilePicUrl}
        alt=""
        onError={() => setImgFailed(true)}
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

function safePreviewHref(url: string): string | null {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
      ? parsed.toString()
      : null;
  } catch {
    return null;
  }
}

export function InstagramDmPreview({
  accountName,
  username,
  accountType,
  profilePicUrl,
  triggerType,
  matchType,
  keywords,
  publicReplies,
  dmText,
  btnTitle,
  btnUrl,
  requireFollowGate,
  isFreePlan,
  selectedMediaUrl,
  selectedMediaCaption,
  view = 'dm',
  onViewChange,
}: InstagramDmPreviewProps) {
  const { mode } = useThemeMode();
  const isDark = mode === 'dark';

  const [testInput, setTestInput] = useState('');
  const [submittedText, setSubmittedText] = useState<string | null>(null);
  const [replyRotation, setReplyRotation] = useState(0);
  const [gateStep, setGateStep] = useState<'prompt' | 'not_following' | 'unlocked'>('prompt');
  const [likedPost, setLikedPost] = useState(false);
  const [likedComment, setLikedComment] = useState(false);

  // Reset interactive test state when core rule mode changes.
  useEffect(() => {
    setGateStep('prompt');
  }, [requireFollowGate, triggerType]);

  useEffect(() => {
    setSubmittedText(null);
    setTestInput('');
  }, [triggerType]);

  const screenBg = isDark ? '#000000' : '#FFFFFF';
  const screenText = isDark ? '#F5F5F5' : '#0F0F10';
  const mutedText = isDark ? '#A1A1AA' : '#71717A';
  const hairline = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.09)';
  const incomingBg = isDark ? '#262626' : '#EFEFEF';
  const surfaceBg = isDark ? '#161618' : '#F4F4F5';
  const cardBg = isDark ? '#1E1E22' : '#F3F4F6';
  const igActionBlue = '#0095F6';
  const igOutgoingBlue = '#3797F0';

  const cleanHandle = username.trim() || 'your_account';
  const displayAccountName = accountName.trim() || cleanHandle;
  const initials = cleanHandle.slice(0, 2).toUpperCase();
  const accountLabel = accountType === 'BUSINESS' ? 'Business' : 'Creator';

  const defaultSample =
    matchType === 'any' ? 'Looks great' : keywords[0] || 'guide';
  const activeTriggerText = submittedText ?? defaultSample;
  const didMatch =
    submittedText === null
      ? matchType === 'any' || keywords.length > 0
      : matchesRuleText(submittedText, matchType, keywords);

  const rotatedPublicReply =
    publicReplies.length > 0
      ? publicReplies[replyRotation % publicReplies.length]
      : '';

  const safeHref = safePreviewHref(btnUrl);
  const hasButton = Boolean(btnTitle.trim() && safeHref);
  const bodyText =
    dmText.trim() || 'Thanks for reaching out. Here is the link you requested.';
  const footerText = isFreePlan ? 'Sent via SprintDM' : '';
  const fullMessageText = footerText ? `${bodyText}\n\n${footerText}` : bodyText;
  const usesGenericCard = hasButton && fullMessageText.length <= 80;
  const showPostView = triggerType === 'comment' && view === 'post';

  function handleSimulateSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = testInput.trim();
    if (!trimmed) return;
    setSubmittedText(trimmed);
    setReplyRotation((prev) => prev + 1);
    setGateStep('prompt');
    setTestInput('');
  }

  function handleResetSimulation() {
    setSubmittedText(null);
    setTestInput('');
    setGateStep('prompt');
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 10,
        width: '100%',
      }}
    >
      {/* iPhone 16 Pro Titanium Mockup */}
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

        {/* Machined Titanium Outer Shell (matches reference iPhone Pro silhouette) */}
        <div
          style={{
            width: '100%',
            borderRadius: 50,
            padding: 2.5,
            background:
              'linear-gradient(145deg, #52525B 0%, #27272A 32%, #18181B 68%, #3F3F46 100%)',
            boxShadow: isDark
              ? '0 28px 54px -16px rgba(0,0,0,0.88), 0 0 0 1px rgba(255,255,255,0.08)'
              : '0 26px 52px -18px rgba(15,15,20,0.34), 0 6px 16px -4px rgba(15,15,20,0.14)',
          }}
        >
          {/* Slim Black Glass Bezel */}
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
                height: 616,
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

              {showPostView ? (
                <>
                  {/* Instagram Post Header */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '6px 14px 8px',
                      borderBottom: `1px solid ${hairline}`,
                      flexShrink: 0,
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
                      height: 182,
                      backgroundColor: surfaceBg,
                      borderBottom: `1px solid ${hairline}`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'hidden',
                      flexShrink: 0,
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
                        <Film size={24} strokeWidth={1.5} aria-hidden="true" />
                        <span style={{ fontSize: 11.5, fontWeight: 500 }}>
                          Any post or Reel on @{cleanHandle}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Post Actions */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '8px 14px 4px',
                      flexShrink: 0,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <button
                        type="button"
                        aria-label={likedPost ? 'Unlike post' : 'Like post'}
                        onClick={() => setLikedPost((v) => !v)}
                        style={{
                          background: 'transparent',
                          border: 0,
                          padding: 0,
                          color: likedPost ? '#EF4444' : screenText,
                          cursor: 'pointer',
                          display: 'flex',
                        }}
                      >
                        <Heart
                          size={17}
                          strokeWidth={1.8}
                          fill={likedPost ? '#EF4444' : 'none'}
                        />
                      </button>
                      <MessageCircle size={17} strokeWidth={1.8} aria-hidden="true" />
                      <Send size={16} strokeWidth={1.8} aria-hidden="true" />
                    </div>
                    <Bookmark size={17} strokeWidth={1.8} aria-hidden="true" />
                  </div>

                  {selectedMediaCaption && (
                    <div
                      style={{
                        padding: '0 14px 8px',
                        fontSize: 11.5,
                        lineHeight: 1.35,
                        color: screenText,
                        overflow: 'hidden',
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        textAlign: 'left',
                        flexShrink: 0,
                      }}
                    >
                      <strong>{cleanHandle}</strong> {selectedMediaCaption}
                    </div>
                  )}

                  {/* Comments Thread */}
                  <div
                    style={{
                      borderTop: `1px solid ${hairline}`,
                      padding: '10px 14px 12px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                      flex: 1,
                      overflowY: 'auto',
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

                    {/* Simulated Follower Comment */}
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
                        F
                      </span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 12, lineHeight: 1.35 }}>
                          <strong>follower</strong>{' '}
                          <span style={{ overflowWrap: 'break-word' }}>
                            {activeTriggerText}
                          </span>
                        </div>
                        <div style={{ fontSize: 10, color: mutedText, marginTop: 2 }}>
                          Just now · Reply
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-label={likedComment ? 'Unlike comment' : 'Like comment'}
                        onClick={() => setLikedComment((v) => !v)}
                        style={{
                          background: 'transparent',
                          border: 0,
                          padding: 2,
                          color: likedComment ? '#EF4444' : mutedText,
                          cursor: 'pointer',
                          display: 'flex',
                        }}
                      >
                        <Heart
                          size={12}
                          strokeWidth={1.6}
                          fill={likedComment ? '#EF4444' : 'none'}
                        />
                      </button>
                    </div>

                    {didMatch ? (
                      <>
                        {rotatedPublicReply && (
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
                                  {rotatedPublicReply}
                                </span>
                              </div>
                              <div style={{ fontSize: 10, color: mutedText, marginTop: 2 }}>
                                Just now · Author
                              </div>
                            </div>
                          </div>
                        )}

                        {onViewChange && (
                          <button
                            type="button"
                            onClick={() => onViewChange('dm')}
                            style={{
                              alignSelf: 'flex-start',
                              marginLeft: 28,
                              padding: '5px 10px',
                              borderRadius: 999,
                              border: `1px solid ${hairline}`,
                              backgroundColor: cardBg,
                              color: igActionBlue,
                              fontSize: 11,
                              fontWeight: 600,
                              cursor: 'pointer',
                            }}
                          >
                            DM triggered · Open inbox preview
                          </button>
                        )}
                      </>
                    ) : (
                      <div
                        style={{
                          marginLeft: 28,
                          fontSize: 11,
                          color: mutedText,
                          fontStyle: 'normal',
                        }}
                      >
                        No keyword match ({matchType}) — no reply or DM sent
                      </div>
                    )}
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
                      padding: '6px 14px 9px',
                      borderBottom: `1px solid ${hairline}`,
                      flexShrink: 0,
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
                      {triggerType === 'comment' && onViewChange ? (
                        <button
                          type="button"
                          aria-label="Switch to Post comment preview"
                          onClick={() => onViewChange('post')}
                          style={{
                            background: 'transparent',
                            border: 0,
                            padding: 0,
                            color: screenText,
                            cursor: 'pointer',
                            display: 'flex',
                          }}
                        >
                          <ChevronLeft size={19} strokeWidth={2} />
                        </button>
                      ) : (
                        <ChevronLeft size={19} strokeWidth={2} aria-hidden="true" />
                      )}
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
                          {displayAccountName}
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

                  {/* DM Thread Body */}
                  <div
                    style={{
                      padding: '14px 12px 12px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                      flex: 1,
                      overflowY: 'auto',
                      justifyContent: 'space-between',
                    }}
                  >
                    {/* Instagram Profile Intro Header */}
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 4,
                        paddingTop: 2,
                        paddingBottom: 4,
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
                        {displayAccountName}
                      </div>
                      <div style={{ fontSize: 11, color: mutedText }}>
                        @{cleanHandle} · {accountLabel}
                      </div>
                    </div>

                    {/* Conversation Timeline */}
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 9,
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

                      {/* Follower Trigger (Right-aligned) */}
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
                          <div style={{ fontSize: 10, color: mutedText, paddingRight: 4 }}>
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
                                “{activeTriggerText}”
                              </div>
                              {didMatch && rotatedPublicReply && (
                                <div
                                  style={{
                                    fontSize: 10,
                                    color: mutedText,
                                    marginTop: 1,
                                    overflowWrap: 'break-word',
                                  }}
                                >
                                  Reply: {rotatedPublicReply}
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
                            maxWidth: '82%',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'flex-end',
                            gap: 4,
                          }}
                        >
                          <div style={{ fontSize: 10, color: mutedText, paddingRight: 4 }}>
                            Replied to your story
                          </div>
                          <div
                            aria-hidden="true"
                            style={{
                              width: 60,
                              height: 86,
                              borderRadius: 12,
                              overflow: 'hidden',
                              position: 'relative',
                              background: selectedMediaUrl
                                ? undefined
                                : isDark
                                  ? 'linear-gradient(160deg, #27272A 0%, #18181B 100%)'
                                  : 'linear-gradient(160deg, #E4E4E7 0%, #D4D4D8 100%)',
                              border: `1px solid ${hairline}`,
                              padding: 6,
                              display: 'flex',
                              flexDirection: 'column',
                              justifyContent: 'space-between',
                            }}
                          >
                            {selectedMediaUrl && (
                              <img
                                src={selectedMediaUrl}
                                alt=""
                                style={{
                                  position: 'absolute',
                                  inset: 0,
                                  width: '100%',
                                  height: '100%',
                                  objectFit: 'cover',
                                  opacity: 0.75,
                                }}
                              />
                            )}
                            <div
                              style={{
                                position: 'relative',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 4,
                              }}
                            >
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
                                  color: selectedMediaUrl ? '#FFFFFF' : screenText,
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
                                position: 'relative',
                                fontSize: 8.5,
                                color: selectedMediaUrl ? '#FFFFFF' : mutedText,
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
                            {activeTriggerText}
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
                            {activeTriggerText}
                          </div>
                        </div>
                      )}

                      {!didMatch ? (
                        <div
                          style={{
                            alignSelf: 'center',
                            padding: '6px 12px',
                            borderRadius: 12,
                            backgroundColor: surfaceBg,
                            border: `1px solid ${hairline}`,
                            fontSize: 11,
                            color: mutedText,
                          }}
                        >
                          No keyword match ({matchType}) — no automated DM sent
                        </div>
                      ) : (
                        <>
                          {/* Interactive Follow-Gate Flow when Enabled */}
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
                                    {gateStep === 'not_following'
                                      ? `Looks like you haven't followed @${cleanHandle} yet. Follow first and tap below to try again.`
                                      : `Tap below to verify you follow @${cleanHandle} and unlock your link.`}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setGateStep((curr) =>
                                        curr === 'prompt'
                                          ? 'not_following'
                                          : curr === 'not_following'
                                            ? 'unlocked'
                                            : 'prompt',
                                      )
                                    }
                                    style={{
                                      width: '100%',
                                      border: 0,
                                      borderTop: `1px solid ${hairline}`,
                                      backgroundColor: 'transparent',
                                      padding: '7px 11px',
                                      textAlign: 'center',
                                      fontSize: 11.5,
                                      fontWeight: 600,
                                      color: igActionBlue,
                                      cursor: 'pointer',
                                    }}
                                  >
                                    {gateStep === 'not_following'
                                      ? "I'm Following — Retry"
                                      : gateStep === 'unlocked'
                                        ? 'Follow verified (tap to reset)'
                                        : 'Verify & Unlock'}
                                  </button>
                                </div>
                              </div>
                            </>
                          )}

                          {/* Final Automated DM (shown directly unless Follow-Gate is awaiting tap, or unlocked) */}
                          {(!requireFollowGate || gateStep === 'unlocked') && (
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
                                  <a
                                    href={safeHref!}
                                    target="_blank"
                                    rel="noreferrer"
                                    style={{
                                      display: 'block',
                                      borderTop: `1px solid ${hairline}`,
                                      padding: '8px 12px',
                                      textAlign: 'center',
                                      fontSize: 12.5,
                                      fontWeight: 600,
                                      color: igActionBlue,
                                      textDecoration: 'none',
                                    }}
                                  >
                                    {btnTitle.trim()}
                                  </a>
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
                                    <a
                                      href={safeHref!}
                                      target="_blank"
                                      rel="noreferrer"
                                      style={{
                                        display: 'block',
                                        marginTop: 7,
                                        paddingTop: 6,
                                        borderTop: `1px solid ${hairline}`,
                                        fontSize: 11.5,
                                        fontWeight: 600,
                                        color: igActionBlue,
                                        textDecoration: 'none',
                                      }}
                                    >
                                      {btnTitle.trim()}
                                    </a>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </>
              )}

              {/* Live Functional Test Composer Bar inside Instagram */}
              <form
                onSubmit={handleSimulateSubmit}
                style={{ padding: '4px 10px 6px', flexShrink: 0 }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    borderRadius: 999,
                    padding: '4px 8px 4px 5px',
                    backgroundColor: surfaceBg,
                    border: `1px solid ${hairline}`,
                  }}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 999,
                      backgroundColor: igOutgoingBlue,
                      color: '#FFFFFF',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Camera size={13} strokeWidth={2} />
                  </span>
                  <input
                    type="text"
                    aria-label={
                      showPostView
                        ? 'Test comment to simulate rule'
                        : 'Test message to simulate rule'
                    }
                    placeholder={
                      showPostView ? 'Test a comment...' : 'Test a message...'
                    }
                    value={testInput}
                    onChange={(e) => setTestInput(e.target.value)}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      border: 0,
                      outline: 'none',
                      backgroundColor: 'transparent',
                      color: screenText,
                      fontSize: 12,
                    }}
                  />
                  {testInput.trim() ? (
                    <button
                      type="submit"
                      style={{
                        border: 0,
                        background: 'transparent',
                        color: igActionBlue,
                        fontSize: 11.5,
                        fontWeight: 600,
                        padding: '2px 6px',
                        cursor: 'pointer',
                      }}
                    >
                      Send
                    </button>
                  ) : (
                    <div
                      aria-hidden="true"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        color: screenText,
                        opacity: 0.72,
                        paddingRight: 2,
                      }}
                    >
                      <ImageIcon size={14} strokeWidth={1.8} />
                      <Heart size={14} strokeWidth={1.8} />
                    </div>
                  )}
                </div>
              </form>

              {/* iOS Home Indicator */}
              <div
                aria-hidden="true"
                style={{
                  display: 'flex',
                  justifyContent: 'center',
                  padding: '3px 0 7px',
                  flexShrink: 0,
                }}
              >
                <span
                  style={{
                    width: 108,
                    height: 4,
                    borderRadius: 999,
                    backgroundColor: isDark
                      ? 'rgba(255,255,255,0.36)'
                      : 'rgba(0,0,0,0.28)',
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Live simulation reset control when user tested custom text */}
      {submittedText !== null && (
        <Button
          variant="ghost"
          size="sm"
          icon={<RotateCcw size={13} strokeWidth={1.5} />}
          label="Reset test"
          onClick={handleResetSimulation}
        />
      )}
    </div>
  );
}
