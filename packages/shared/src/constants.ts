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

export const DOMAIN_CONFIG = {
  root: 'sprintdm.site',
  appUrl: 'https://app.sprintdm.site',
  apiUrl: 'https://api.sprintdm.site',
  mediaUrl: 'https://media.sprintdm.site',
} as const;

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
