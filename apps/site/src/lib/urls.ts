import { DOMAIN_CONFIG } from '@sprintdm/shared';

function readEnv(key: string): string | undefined {
  try {
    return (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.[key];
  } catch {
    return undefined;
  }
}

export const SITE_BASE = (
  readEnv('VITE_SITE_URL') ?? DOMAIN_CONFIG.siteUrl
).replace(/\/$/, '');

export const APP_BASE = (
  readEnv('VITE_APP_URL') ?? DOMAIN_CONFIG.appUrl
).replace(/\/$/, '');

export const LOGIN_URL = `${APP_BASE}/login`;
export const SIGNUP_URL = `${APP_BASE}/signup`;
export const DASHBOARD_URL = `${APP_BASE}/dashboard`;

export function hasLoggedInHint(): boolean {
  if (typeof document === 'undefined') return false;
  return document.cookie
    .split(';')
    .some((cookie) => cookie.trim().startsWith('sprintdm_logged_in=1'));
}
