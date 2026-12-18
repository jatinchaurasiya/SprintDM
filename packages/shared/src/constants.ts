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
    allowGlobalRule: false,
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
  ink: {
    label: 'Ink',
    description: 'Graphite black, violet accent',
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

export const BIO_THEME_PRESET_IDS = Object.keys(
  BIO_THEME_PRESETS,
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
  'youtube',
  'tiktok',
  'x',
  'linkedin',
  'threads',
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
  threads: {
    label: 'Threads',
    placeholder: '@username or URL',
    prefixUrl: 'https://threads.net/@',
    hostHint: 'threads.net/@',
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
  /^(www\.)?(instagram\.com|youtube\.com|youtu\.be|tiktok\.com|x\.com|twitter\.com|linkedin\.com|threads\.net)\//i;

export function normalizeBioSocialUrl(
  platform: BioSocialPlatform,
  raw: string,
): string | null {
  const trimmed = raw.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;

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

export interface BioRenderTokens {
  presetId: BioThemePresetId;
  presetLabel: string;
  bg: string;
  card: string;
  accent: string;
  text: string;
  buttonText: string;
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
  const buttonText = presetId === 'mono' ? bg : text;
  const headingFontKey = preset.headingFont;
  const bodyFontKey = headingFontKey === 'mono' ? 'mono' : 'sans';

  return {
    presetId,
    presetLabel: preset.label,
    bg,
    card,
    accent,
    text,
    buttonText,
    footerBg: presetId === 'mono' ? '#F4F4F5' : card,
    footerText: text,
    radius: preset.radius,
    avatarRadius: preset.radius <= 4 ? '10px' : '9999px',
    socialRadius: preset.radius <= 4 ? '4px' : '9999px',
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
  if (keywords.length === 0) return false;

  if (matchType === 'exact') {
    return keywords.some((kw) => normalized === kw.trim().toLowerCase());
  }
  return keywords.some((kw) => normalized.includes(kw.trim().toLowerCase()));
}
