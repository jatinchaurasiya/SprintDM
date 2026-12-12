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
    dmBrandingFooter: '\n\n⚡ Sent via SprintDM',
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

export const DOMAIN_CONFIG = {
  root: 'sprintdm.site',
  appUrl: 'https://app.sprintdm.site',
  apiUrl: 'https://api.sprintdm.site',
  mediaUrl: 'https://media.sprintdm.site',
} as const;
