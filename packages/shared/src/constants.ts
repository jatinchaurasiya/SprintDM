export const META_GRAPH_VERSION = 'v21.0';
export const META_OAUTH_SCOPES = [
  'instagram_business_basic',
  'instagram_business_manage_comments',
  'instagram_business_manage_messages',
  'instagram_business_content_publish',
] as const;

export const META_PRIVATE_REPLY_HOURLY_SAFE_LIMIT = 700;
export const META_PUBLIC_REPLY_HOURLY_SAFE_LIMIT = 150;
export const TOKEN_REFRESH_THRESHOLD_MS = 40 * 24 * 60 * 60 * 1000; // 40 days
export const EVENT_DEDUP_RETENTION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
export const ACTIVITY_LOG_RETENTION_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export type PlanTier = 'free' | 'lifetime';

export interface PlanPolicy {
  maxIgAccounts: number;
  monthlyDmLimit: number | null;
  monthlyPostLimit: number | null;
  maxPublicReplies: number;
  allowFollowGate: boolean;
  allowGlobalRule: boolean;
  allowCustomBioTheme: boolean;
  analyticsMaxDays: number;
  dmBrandingFooter: string;
}

export const PLAN_POLICIES: Record<PlanTier, PlanPolicy> = {
  free: {
    maxIgAccounts: 1,
    monthlyDmLimit: 2500,
    monthlyPostLimit: 15,
    maxPublicReplies: 2,
    allowFollowGate: false,
    allowGlobalRule: true,
    allowCustomBioTheme: false,
    analyticsMaxDays: 7,
    dmBrandingFooter: '\n\nSent via SprintDM',
  },
  lifetime: {
    maxIgAccounts: 3,
    monthlyDmLimit: null,
    monthlyPostLimit: null,
    maxPublicReplies: 10,
    allowFollowGate: true,
    allowGlobalRule: true,
    allowCustomBioTheme: true,
    analyticsMaxDays: 365,
    dmBrandingFooter: '',
  },
};

/**
 * Link-in-Bio page themes. Each preset is a complete surface system —
 * colours, corner radius, heading face and colour scheme — adapted from
 * Hallmark's catalog themes (Console graphite, Cobalt cool paper, Editorial
 * warm stock, Dusk slate, Forest green, sharp Mono). Colours are the four
 * stored theme colours; radius/face/scheme resolve from the preset id at
 * render time. Available on every plan; custom accent colouring stays a
 * Creator Unlimited feature (see PLAN_POLICIES.allowCustomBioTheme).
 */
export const BIO_THEME_PRESETS = {
  portrait: {
    label: 'Portrait',
    description: 'Editorial portrait header, warm mocha pills',
    category: 'template',
    layoutStyle: 'portrait',
    bgColor: '#F8F6F3',
    cardColor: '#FFFFFF',
    accentColor: '#875A3E',
    textColor: '#2A211C',
    radius: 999,
    headingFont: 'serif',
    colorScheme: 'light',
  },
  signature: {
    label: 'Signature',
    description: 'Linen paper grain, italic serif and outline pills',
    category: 'template',
    layoutStyle: 'signature',
    bgColor: '#F3EFE9',
    cardColor: '#F8F5F0',
    accentColor: '#52473E',
    textColor: '#2A2420',
    radius: 999,
    headingFont: 'serif',
    colorScheme: 'light',
  },
  vinyl: {
    label: 'Vinyl',
    description: 'Warm cream canvas, obsidian numbered pills',
    category: 'template',
    layoutStyle: 'vinyl',
    bgColor: '#F3F0E1',
    cardColor: '#111111',
    accentColor: '#8B5E34',
    textColor: '#241C16',
    radius: 999,
    headingFont: 'sans',
    colorScheme: 'light',
  },
  window: {
    label: 'Window',
    description: 'Overcast sky gradient, classic desktop frame',
    category: 'template',
    layoutStyle: 'window',
    bgColor: '#AFC0D4',
    cardColor: '#E6E9EE',
    accentColor: '#D9468F',
    textColor: '#14161A',
    radius: 4,
    headingFont: 'mono',
    colorScheme: 'light',
  },
  lilac: {
    label: 'Lilac',
    description: 'Lavender backdrop, cream inset frame and plum pills',
    category: 'template',
    layoutStyle: 'lilac',
    bgColor: '#D8CEEC',
    cardColor: '#FCF9F1',
    accentColor: '#382040',
    textColor: '#382040',
    radius: 999,
    headingFont: 'serif',
    colorScheme: 'light',
  },
  zine: {
    label: 'Zine',
    description: 'Textured paper, olive-lime poster stage and cobalt links',
    category: 'template',
    layoutStyle: 'zine',
    bgColor: '#EFEADF',
    cardColor: '#2F6AB0',
    accentColor: '#B7C441',
    textColor: '#141414',
    radius: 10,
    headingFont: 'sans',
    colorScheme: 'light',
  },
  ink: {
    label: 'Ink',
    description: 'Graphite black, violet accent',
    category: 'minimal',
    layoutStyle: 'minimal',
    bgColor: '#0A0A0C',
    cardColor: '#17171B',
    accentColor: '#612DF5',
    textColor: '#F4F4F6',
    radius: 16,
    headingFont: 'sans',
    colorScheme: 'dark',
  },
  paper: {
    label: 'Paper',
    description: 'Cool white paper, cobalt accent',
    category: 'minimal',
    layoutStyle: 'minimal',
    bgColor: '#F4F5F7',
    cardColor: '#FFFFFF',
    accentColor: '#2B4BD8',
    textColor: '#1B2430',
    radius: 12,
    headingFont: 'sans',
    colorScheme: 'light',
  },
  editorial: {
    label: 'Editorial',
    description: 'Warm stock, serif headlines, green accent',
    category: 'minimal',
    layoutStyle: 'minimal',
    bgColor: '#FAF8F3',
    cardColor: '#FFFFFF',
    accentColor: '#1E7A55',
    textColor: '#141412',
    radius: 6,
    headingFont: 'serif',
    colorScheme: 'light',
  },
  dusk: {
    label: 'Dusk',
    description: 'Slate navy, violet-blue accent',
    category: 'minimal',
    layoutStyle: 'minimal',
    bgColor: '#101623',
    cardColor: '#1A2338',
    accentColor: '#8B7CF6',
    textColor: '#EEF1F8',
    radius: 14,
    headingFont: 'sans',
    colorScheme: 'dark',
  },
  forest: {
    label: 'Forest',
    description: 'Deep green, soft leaf accent',
    category: 'minimal',
    layoutStyle: 'minimal',
    bgColor: '#0D140F',
    cardColor: '#17221B',
    accentColor: '#8FB573',
    textColor: '#EDF3EA',
    radius: 16,
    headingFont: 'sans',
    colorScheme: 'dark',
  },
  mono: {
    label: 'Mono',
    description: 'Black on white, sharp corners, monospace',
    category: 'minimal',
    layoutStyle: 'minimal',
    bgColor: '#FFFFFF',
    cardColor: '#111111',
    accentColor: '#111111',
    textColor: '#111111',
    radius: 2,
    headingFont: 'mono',
    colorScheme: 'light',
  },
} as const;

export type BioThemePresetId = keyof typeof BIO_THEME_PRESETS;
export type BioThemeCategory = (typeof BIO_THEME_PRESETS)[BioThemePresetId]['category'];
export type BioThemeLayoutStyle =
  (typeof BIO_THEME_PRESETS)[BioThemePresetId]['layoutStyle'];

export const BIO_THEME_PRESET_IDS = Object.keys(
  BIO_THEME_PRESETS,
) as BioThemePresetId[];

export const BIO_TEMPLATE_PRESET_IDS = BIO_THEME_PRESET_IDS.filter(
  (id) => BIO_THEME_PRESETS[id].category === 'template',
) as BioThemePresetId[];

export const BIO_MINIMAL_PRESET_IDS = BIO_THEME_PRESET_IDS.filter(
  (id) => BIO_THEME_PRESETS[id].category === 'minimal',
) as BioThemePresetId[];

export const BIO_SLUG_REGEX = /^[a-z0-9._]{2,40}$/;

export const BIO_RESERVED_SLUGS: ReadonlySet<string> = new Set([
  '.well-known',
  'about',
  'admin',
  'analytics',
  'api',
  'app',
  'assets',
  'automations',
  'billing',
  'bio',
  'blog',
  'changelog',
  'click',
  'comment-to-dm',
  'compare',
  'contact',
  'creators',
  'dashboard',
  'deletion-status',
  'dm-automation',
  'docs',
  'faq',
  'features',
  'follow-gate',
  'guide',
  'guides',
  'health',
  'help',
  'ig',
  'instagram-scheduler',
  'legal',
  'link-in-bio',
  'login',
  'logout',
  'manifest.webmanifest',
  'oauth',
  'pricing',
  'privacy',
  'register',
  'robots.txt',
  'rules',
  'scheduler',
  'settings',
  'signup',
  'sitemap-creators.xml',
  'sitemap.xml',
  'sprintdm',
  'story-replies',
  'story-reply',
  'support',
  'sw.js',
  'terms',
  'u',
  'vs',
  'webhooks',
]);

export function normalizeBioSlug(raw: string): string {
  return raw
    .trim()
    .replace(/^@+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9._]/g, '')
    .slice(0, 40);
}

export const BIO_SOCIAL_PLATFORM_IDS = [
  'instagram',
  'facebook',
  'x',
  'linkedin',
  'youtube',
  'tiktok',
  'threads',
  'whatsapp',
  'pinterest',
  'snapchat',
  'vimeo',
  'email',
  'website',
] as const;

export type BioSocialPlatform = (typeof BIO_SOCIAL_PLATFORM_IDS)[number];

export const BIO_SOCIAL_PLATFORMS: Record<
  BioSocialPlatform,
  {
    label: string;
    placeholder: string;
    prefixUrl: string;
    hostHint: string;
  }
> = {
  instagram: {
    label: 'Instagram',
    placeholder: '@username or URL',
    prefixUrl: 'https://instagram.com/',
    hostHint: 'instagram.com/',
  },
  facebook: {
    label: 'Facebook',
    placeholder: 'username or URL',
    prefixUrl: 'https://facebook.com/',
    hostHint: 'facebook.com/',
  },
  x: {
    label: 'X',
    placeholder: '@handle or URL',
    prefixUrl: 'https://x.com/',
    hostHint: 'x.com/',
  },
  linkedin: {
    label: 'LinkedIn',
    placeholder: 'username or URL',
    prefixUrl: 'https://linkedin.com/in/',
    hostHint: 'linkedin.com/in/',
  },
  youtube: {
    label: 'YouTube',
    placeholder: '@channel or URL',
    prefixUrl: 'https://youtube.com/@',
    hostHint: 'youtube.com/',
  },
  tiktok: {
    label: 'TikTok',
    placeholder: '@username or URL',
    prefixUrl: 'https://tiktok.com/@',
    hostHint: 'tiktok.com/@',
  },
  threads: {
    label: 'Threads',
    placeholder: '@username or URL',
    prefixUrl: 'https://threads.net/@',
    hostHint: 'threads.net/@',
  },
  whatsapp: {
    label: 'WhatsApp',
    placeholder: '+15551234567 or wa.me/ link',
    prefixUrl: 'https://wa.me/',
    hostHint: 'wa.me/',
  },
  pinterest: {
    label: 'Pinterest',
    placeholder: '@username or URL',
    prefixUrl: 'https://pinterest.com/',
    hostHint: 'pinterest.com/',
  },
  snapchat: {
    label: 'Snapchat',
    placeholder: 'username or URL',
    prefixUrl: 'https://snapchat.com/add/',
    hostHint: 'snapchat.com/add/',
  },
  vimeo: {
    label: 'Vimeo',
    placeholder: 'username or URL',
    prefixUrl: 'https://vimeo.com/',
    hostHint: 'vimeo.com/',
  },
  email: {
    label: 'Email',
    placeholder: 'hello@yourdomain.com',
    prefixUrl: 'mailto:',
    hostHint: 'mailto:',
  },
  website: {
    label: 'Website',
    placeholder: 'https://yoursite.com',
    prefixUrl: 'https://',
    hostHint: 'https://',
  },
};

const SIMPLE_EMAIL_REGEX = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/;
const SOCIAL_DOMAIN_HINT_REGEX =
  /^(www\.)?(instagram\.com|facebook\.com|fb\.com|youtube\.com|youtu\.be|tiktok\.com|x\.com|twitter\.com|linkedin\.com|threads\.net|wa\.me|whatsapp\.com|api\.whatsapp\.com|pinterest\.com|pin\.it|snapchat\.com|vimeo\.com)\//i;

export function normalizeBioSocialUrl(
  platform: BioSocialPlatform,
  raw: string,
): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (platform === 'whatsapp' && /^[+\d][\d\s().-]{6,22}$/.test(trimmed)) {
    const digits = trimmed.replace(/\D/g, '');
    if (digits.length >= 7 && digits.length <= 15) {
      return `https://wa.me/${digits}`;
    }
    return null;
  }

  if (/\s/.test(trimmed)) return null;

  if (platform === 'email') {
    const cleanEmail = trimmed.replace(/^mailto:/i, '').toLowerCase();
    return SIMPLE_EMAIL_REGEX.test(cleanEmail) ? `mailto:${cleanEmail}` : null;
  }

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (
        (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
        parsed.hostname.includes('.')
      ) {
        return parsed.toString();
      }
    } catch {
      return null;
    }
    return null;
  }

  // Reject non-http schemes such as javascript: or data:
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) return null;

  if (platform === 'website') {
    const candidate = trimmed.replace(/^\/+/, '');
    if (!candidate.includes('.')) return null;
    try {
      const parsed = new URL(`https://${candidate}`);
      return parsed.hostname.includes('.') ? parsed.toString() : null;
    } catch {
      return null;
    }
  }

  if (SOCIAL_DOMAIN_HINT_REGEX.test(trimmed)) {
    try {
      const parsed = new URL(`https://${trimmed}`);
      return parsed.toString();
    } catch {
      return null;
    }
  }

  const handle = trimmed.replace(/^[@/]+/, '');
  if (!handle || !/^[a-zA-Z0-9._/-]{1,120}$/.test(handle)) return null;

  const target = `${BIO_SOCIAL_PLATFORMS[platform].prefixUrl}${handle}`;
  try {
    return new URL(target).toString();
  } catch {
    return null;
  }
}

export const BIO_FONT_STACKS = {
  sans: 'system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif',
  serif: 'Georgia,"Times New Roman",Times,serif',
  mono: 'ui-monospace,"SF Mono",Monaco,Consolas,"Liberation Mono",monospace',
} as const;

function sanitizeBioHex(value: string | undefined, fallback: string): string {
  return value && /^#[0-9a-fA-F]{6}$/.test(value) ? value : fallback;
}

export function getContrastTextColor(hex: string): '#FFFFFF' | '#111111' {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#111111';
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lin = (c: number) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  const luminance = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return luminance > 0.36 ? '#111111' : '#FFFFFF';
}

export interface BioRenderTokens {
  presetId: BioThemePresetId;
  presetLabel: string;
  category: BioThemeCategory;
  layoutStyle: BioThemeLayoutStyle;
  bg: string;
  card: string;
  accent: string;
  text: string;
  buttonText: string;
  accentText: string;
  footerBg: string;
  footerText: string;
  radius: number;
  avatarRadius: string;
  socialRadius: string;
  headingFontKey: 'sans' | 'serif' | 'mono';
  bodyFontKey: 'sans' | 'mono';
  headingFont: string;
  bodyFont: string;
  colorScheme: 'dark' | 'light';
}

export function resolveBioRenderTokens(theme: {
  preset?: string;
  bgColor?: string;
  cardColor?: string;
  accentColor?: string;
  textColor?: string;
}): BioRenderTokens {
  const presetId: BioThemePresetId =
    theme.preset && theme.preset in BIO_THEME_PRESETS
      ? (theme.preset as BioThemePresetId)
      : 'ink';
  const preset = BIO_THEME_PRESETS[presetId];
  const bg = sanitizeBioHex(theme.bgColor, preset.bgColor);
  const card = sanitizeBioHex(theme.cardColor, preset.cardColor);
  const accent = sanitizeBioHex(theme.accentColor, preset.accentColor);
  const text = sanitizeBioHex(theme.textColor, preset.textColor);
  const layoutStyle = preset.layoutStyle;

  let buttonText = text;
  if (presetId === 'mono') buttonText = bg;
  else if (layoutStyle === 'vinyl') buttonText = '#F7F5EE';
  else if (layoutStyle === 'zine') buttonText = '#FFFFFF';

  let footerBg = card;
  if (presetId === 'mono') footerBg = '#F4F4F5';
  else if (layoutStyle === 'signature') footerBg = '#EAE4DC';
  else if (layoutStyle === 'vinyl') footerBg = '#E9E5D1';
  else if (layoutStyle === 'window') footerBg = '#DEDAD4';
  else if (layoutStyle === 'zine') footerBg = '#FFFFFF';

  const headingFontKey = preset.headingFont;
  const bodyFontKey = headingFontKey === 'mono' ? 'mono' : 'sans';

  return {
    presetId,
    presetLabel: preset.label,
    category: preset.category,
    layoutStyle,
    bg,
    card,
    accent,
    text,
    buttonText,
    accentText: getContrastTextColor(accent),
    footerBg,
    footerText: text,
    radius: preset.radius,
    avatarRadius:
      layoutStyle === 'window'
        ? '6px'
        : layoutStyle === 'zine'
          ? '10px'
          : preset.radius <= 4
            ? '10px'
            : '9999px',
    socialRadius:
      layoutStyle === 'window'
        ? '4px'
        : layoutStyle === 'zine'
          ? '8px'
          : preset.radius <= 4
            ? '4px'
            : '9999px',
    headingFontKey,
    bodyFontKey,
    headingFont: BIO_FONT_STACKS[headingFontKey],
    bodyFont: BIO_FONT_STACKS[bodyFontKey],
    colorScheme: preset.colorScheme,
  };
}

export const DOMAIN_CONFIG = {
  root: 'sprintdm.site',
  siteUrl: 'https://sprintdm.site',
  appUrl: 'https://app.sprintdm.site',
  apiUrl: 'https://api.sprintdm.site',
  mediaUrl: 'https://media.sprintdm.site',
} as const;

/** Build the canonical public Link-in-Bio URL (`https://sprintdm.site/@username`). */
export function buildPublicBioUrl(
  slug: string,
  siteUrl: string = DOMAIN_CONFIG.siteUrl,
): string {
  const base = siteUrl.replace(/\/$/, '');
  const clean = normalizeBioSlug(slug) || 'creator';
  return `${base}/@${clean}`;
}

export function matchesRuleText(
  text: string,
  matchType: 'exact' | 'contains' | 'any',
  keywords: string[],
): boolean {
  const normalized = text.trim().toLowerCase();
  if (!normalized && matchType !== 'any') return false;
  if (matchType === 'any') return true;
  const cleanedKeywords = keywords
    .map((kw) => kw.trim().toLowerCase())
    .filter(Boolean);
  if (cleanedKeywords.length === 0) return false;

  if (matchType === 'exact') {
    return cleanedKeywords.some((kw) => normalized === kw);
  }
  return cleanedKeywords.some((kw) => normalized.includes(kw));
}

const LEAD_EMAIL_EXTRACT_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;

/** Extract and normalize the first valid email address from a DM reply. */
export function extractEmailFromText(raw: string): string | null {
  const match = raw.trim().match(LEAD_EMAIL_EXTRACT_REGEX);
  if (!match) return null;
  const normalized = match[0].toLowerCase();
  return normalized.length <= 160 ? normalized : null;
}

export const AUTOMATION_TEMPLATE_IDS = [
  'dm_auto_reply',
  'email_freebie',
  'follow_freebie',
  'link_reminder',
] as const;

export type AutomationTemplateId = (typeof AUTOMATION_TEMPLATE_IDS)[number];

export interface AutomationTemplatePreset {
  id: AutomationTemplateId;
  title: string;
  subtitle: string;
  badge: string;
  name: string;
  triggerType: 'comment' | 'story_reply' | 'dm_keyword';
  targetScope: 'specific_media' | 'next_media' | 'all_media';
  matchType: 'contains' | 'exact' | 'any';
  keywords: string[];
  publicReplies: string[];
  captureEmail: boolean;
  emailPrompt: string;
  requireFollowGate: boolean;
  followGatePrompt: string;
  notFollowingMessage: string;
  dmText: string;
  buttonTitle: string;
  defaultButtonUrl: string;
  reminderEnabled: boolean;
  reminderDelayMinutes: number;
  reminderText: string;
}

export const AUTOMATION_TEMPLATES: Record<
  AutomationTemplateId,
  AutomationTemplatePreset
> = {
  dm_auto_reply: {
    id: 'dm_auto_reply',
    title: 'DM Keyword Auto-Reply',
    subtitle: 'Reply instantly whenever someone messages you a keyword in Instagram DMs',
    badge: 'DM inbox',
    name: 'DM Keyword Auto-Reply',
    triggerType: 'dm_keyword',
    targetScope: 'specific_media',
    matchType: 'contains',
    keywords: ['hello', 'hi', 'info'],
    publicReplies: [],
    captureEmail: false,
    emailPrompt: '',
    requireFollowGate: false,
    followGatePrompt: '',
    notFollowingMessage: '',
    dmText: 'Hey! Thanks for messaging me — here is what you requested.',
    buttonTitle: '',
    defaultButtonUrl: '',
    reminderEnabled: false,
    reminderDelayMinutes: 30,
    reminderText: '',
  },
  email_freebie: {
    id: 'email_freebie',
    title: 'Freebie for Email',
    subtitle: 'Ask for their email in DM, save the lead, then send your freebie',
    badge: 'Lead capture',
    name: 'Freebie for Email',
    triggerType: 'comment',
    targetScope: 'next_media',
    matchType: 'contains',
    keywords: ['freebie', 'email', 'guide'],
    publicReplies: ['Sent! Check your DM 📩', 'Just messaged you the next step!'],
    captureEmail: true,
    emailPrompt:
      "Hey! Drop your best email address below and I'll send the freebie straight to your inbox + right here.",
    requireFollowGate: false,
    followGatePrompt: '',
    notFollowingMessage: '',
    dmText: 'Got your email — thank you! Here is your freebie:',
    buttonTitle: 'Get Freebie',
    defaultButtonUrl: 'https://sprintdm.site',
    reminderEnabled: false,
    reminderDelayMinutes: 30,
    reminderText: '',
  },
  follow_freebie: {
    id: 'follow_freebie',
    title: 'Follow then Freebie',
    subtitle: 'Verify they follow your profile before unlocking your freebie link',
    badge: 'Follower growth',
    name: 'Follow then Freebie',
    triggerType: 'comment',
    targetScope: 'next_media',
    matchType: 'contains',
    keywords: ['freebie', 'link', 'send'],
    publicReplies: ['Sent! Check your DM to unlock', 'Messaged you the steps!'],
    captureEmail: false,
    emailPrompt: '',
    requireFollowGate: true,
    followGatePrompt:
      'Hey! Follow my profile first, then tap Verify & Unlock below to grab your freebie.',
    notFollowingMessage:
      "Looks like you haven't followed yet — tap Follow on my profile and hit Verify & Unlock again!",
    dmText: 'Thanks for following! Here is your freebie:',
    buttonTitle: 'Open Freebie',
    defaultButtonUrl: 'https://sprintdm.site',
    reminderEnabled: false,
    reminderDelayMinutes: 30,
    reminderText: '',
  },
  link_reminder: {
    id: 'link_reminder',
    title: 'Link + Reminder',
    subtitle: 'Send your tracked link now and nudge automatically if they do not click',
    badge: 'Click recovery',
    name: 'Link + Reminder',
    triggerType: 'comment',
    targetScope: 'next_media',
    matchType: 'contains',
    keywords: ['link', 'guide', 'drop'],
    publicReplies: ['Just sent your link!', 'Check your DMs 👇'],
    captureEmail: false,
    emailPrompt: '',
    requireFollowGate: false,
    followGatePrompt: '',
    notFollowingMessage: '',
    dmText: "Here is the link you asked for — tap below to open it:",
    buttonTitle: 'Open Link',
    defaultButtonUrl: 'https://sprintdm.site',
    reminderEnabled: true,
    reminderDelayMinutes: 30,
    reminderText:
      'Hey! Saw you had not tapped your link yet — sending it again here before you miss it:',
  },
};

export const REMINDER_DELAY_OPTIONS = [
  { value: 15, label: '15 minutes' },
  { value: 30, label: '30 minutes' },
  { value: 60, label: '1 hour' },
  { value: 360, label: '6 hours' },
  { value: 720, label: '12 hours' },
] as const;
