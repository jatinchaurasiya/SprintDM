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
import {
  extractEmailFromText,
  matchesRuleText,
  type RuleTargetScope,
} from '@sprintdm/shared';
import { Button } from '@astryxdesign/core/Button';
import { useThemeMode } from '../contexts/ThemeModeContext';
import {
  formatSlideCountLabel,
  formatShortDateTime,
  isVideoMediaUrl,
} from '../lib/media';
import { IphoneMockup } from './IphoneMockup';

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
  targetScope?: RuleTargetScope;
  captureEmail?: boolean;
  emailPrompt?: string;
  reminderEnabled?: boolean;
  reminderDelayMinutes?: number;
  reminderText?: string;
  selectedMediaUrl?: string;
  selectedMediaCaption?: string;
  selectedMediaIsVideo?: boolean;
  selectedMediaScheduledAt?: number | null;
  selectedMediaSlideCount?: number | null;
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
  targetScope = 'specific_media',
  captureEmail = false,
  emailPrompt = '',
  reminderEnabled = false,
  reminderDelayMinutes = 30,
  reminderText = '',
  selectedMediaUrl,
  selectedMediaCaption,
  selectedMediaIsVideo,
  selectedMediaScheduledAt,
  selectedMediaSlideCount,
  view = 'dm',
  onViewChange,
}: InstagramDmPreviewProps) {
  const { mode } = useThemeMode();
  const isDark = mode === 'dark';

  const [testInput, setTestInput] = useState('');
  const [submittedText, setSubmittedText] = useState<string | null>(null);
  const [simulatedEmail, setSimulatedEmail] = useState<string | null>(null);
  const [replyRotation, setReplyRotation] = useState(0);
  const [gateStep, setGateStep] = useState<'prompt' | 'not_following' | 'unlocked'>('prompt');
  const [likedPost, setLikedPost] = useState(false);
  const [likedComment, setLikedComment] = useState(false);

  // Reset interactive test state when core rule mode changes.
  useEffect(() => {
    setGateStep('prompt');
    setSimulatedEmail(null);
  }, [requireFollowGate, captureEmail, triggerType]);

  useEffect(() => {
    setSubmittedText(null);
    setSimulatedEmail(null);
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
  const [selectedMediaFailed, setSelectedMediaFailed] = useState(false);

  useEffect(() => {
    setSelectedMediaFailed(false);
  }, [selectedMediaUrl]);

  const mediaIsVideo = Boolean(
    selectedMediaUrl &&
      (selectedMediaIsVideo ?? isVideoMediaUrl(selectedMediaUrl)),
  );
  const hasRenderableMedia = Boolean(selectedMediaUrl && !selectedMediaFailed);
  const scheduledLabel =
    selectedMediaScheduledAt && Number.isFinite(selectedMediaScheduledAt)
      ? formatShortDateTime(selectedMediaScheduledAt)
      : null;
  const slideCountText =
    selectedMediaSlideCount && selectedMediaSlideCount > 1
      ? formatSlideCountLabel(selectedMediaSlideCount)
      : null;
  const scheduledBadgeText = scheduledLabel
    ? slideCountText
      ? `Scheduled Carousel (${slideCountText}) · ${scheduledLabel}`
      : `Scheduled · ${scheduledLabel}`
    : null;

  function handleSimulateSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = testInput.trim();
    if (!trimmed) return;
    const maybeEmail = captureEmail ? extractEmailFromText(trimmed) : null;
    if (captureEmail && maybeEmail) {
      setSimulatedEmail(maybeEmail);
    } else {
      setSubmittedText(trimmed);
      setReplyRotation((prev) => prev + 1);
      setGateStep('prompt');
    }
    setTestInput('');
  }

  function handleResetSimulation() {
    setSubmittedText(null);
    setSimulatedEmail(null);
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
      <IphoneMockup
        ariaLabel="iPhone Instagram preview"
        screenBg={screenBg}
        screenText={screenText}
      >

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
                    {targetScope === 'specific_media' && hasRenderableMedia ? (
                      <div
                        style={{
                          position: 'relative',
                          width: '100%',
                          height: '100%',
                        }}
                      >
                        {mediaIsVideo ? (
                          <video
                            src={selectedMediaUrl}
                            muted
                            playsInline
                            preload="metadata"
                            onError={() => setSelectedMediaFailed(true)}
                            style={{
                              width: '100%',
                              height: '100%',
                              objectFit: 'cover',
                              display: 'block',
                            }}
                          />
                        ) : (
                          <img
                            src={selectedMediaUrl}
                            alt=""
                            onError={() => setSelectedMediaFailed(true)}
                            style={{
                              width: '100%',
                              height: '100%',
                              objectFit: 'cover',
                              display: 'block',
                            }}
                          />
                        )}
                        {scheduledBadgeText && (
                          <span
                            style={{
                              position: 'absolute',
                              top: 8,
                              left: 8,
                              padding: '2px 7px',
                              borderRadius: 999,
                              backgroundColor: 'rgba(0,0,0,0.68)',
                              color: '#FFFFFF',
                              fontSize: 9.5,
                              fontWeight: 600,
                            }}
                          >
                            {scheduledBadgeText}
                          </span>
                        )}
                      </div>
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
                          {targetScope === 'next_media'
                            ? `Next post or Reel on @${cleanHandle}`
                            : targetScope === 'all_media'
                              ? `Every post, Story & Reel on @${cleanHandle}`
                              : scheduledLabel
                                ? `Scheduled Reel · ${scheduledLabel}`
                                : `Pick a post or Reel for @${cleanHandle}`}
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
                            {scheduledBadgeText ??
                              `Commented on your ${selectedMediaUrl ? 'post' : 'Reel'}`}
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
                            {hasRenderableMedia ? (
                              mediaIsVideo ? (
                                <video
                                  src={selectedMediaUrl}
                                  muted
                                  playsInline
                                  preload="metadata"
                                  onError={() => setSelectedMediaFailed(true)}
                                  style={{
                                    width: 32,
                                    height: 32,
                                    borderRadius: 7,
                                    objectFit: 'cover',
                                    flexShrink: 0,
                                  }}
                                />
                              ) : (
                                <img
                                  src={selectedMediaUrl}
                                  alt=""
                                  onError={() => setSelectedMediaFailed(true)}
                                  style={{
                                    width: 32,
                                    height: 32,
                                    borderRadius: 7,
                                    objectFit: 'cover',
                                    flexShrink: 0,
                                  }}
                                />
                              )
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
                              background: hasRenderableMedia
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
                            {hasRenderableMedia && !mediaIsVideo && (
                              <img
                                src={selectedMediaUrl}
                                alt=""
                                onError={() => setSelectedMediaFailed(true)}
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
                            {hasRenderableMedia && mediaIsVideo && (
                              <video
                                src={selectedMediaUrl}
                                muted
                                playsInline
                                preload="metadata"
                                onError={() => setSelectedMediaFailed(true)}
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
                                  color: hasRenderableMedia ? '#FFFFFF' : screenText,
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
                                color: hasRenderableMedia ? '#FFFFFF' : mutedText,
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
                          {/* Interactive Email Capture Flow when Enabled */}
                          {captureEmail && (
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
                                    {emailPrompt.trim() ||
                                      "Drop your best email below and I'll unlock your freebie!"}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSimulatedEmail((curr) =>
                                        curr ? null : 'creator@example.com',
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
                                    {simulatedEmail
                                      ? `Lead saved: ${simulatedEmail} (reset)`
                                      : 'Simulate email reply'}
                                  </button>
                                </div>
                              </div>
                              {simulatedEmail && (
                                <div
                                  style={{
                                    alignSelf: 'flex-end',
                                    padding: '7px 12px',
                                    borderRadius: '18px 18px 4px 18px',
                                    backgroundColor: igOutgoingBlue,
                                    color: '#FFFFFF',
                                    fontSize: 12,
                                  }}
                                >
                                  {simulatedEmail}
                                </div>
                              )}
                            </>
                          )}

                          {/* Interactive Follow-Gate Flow when Enabled */}
                          {!captureEmail && requireFollowGate && (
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

                          {/* Final Automated DM (shown when Follow-Gate/Email capture unlocked or direct) */}
                          {(!captureEmail || Boolean(simulatedEmail)) &&
                            (!requireFollowGate || gateStep === 'unlocked') && (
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

                            {reminderEnabled && hasButton && (
                              <>
                                <div
                                  style={{
                                    fontSize: 9.5,
                                    color: mutedText,
                                    textAlign: 'center',
                                    marginTop: 2,
                                  }}
                                >
                                  After {reminderDelayMinutes} min if link unclicked
                                </div>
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
                                      {reminderText.trim() ||
                                        'Hey! Saw you had not tapped your link yet — here it is again:'}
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
                                      {btnTitle.trim()}
                                    </div>
                                  </div>
                                </div>
                              </>
                            )}
                            </>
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

      </IphoneMockup>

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
