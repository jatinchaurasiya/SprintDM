import type { MiddlewareHandler } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { AppConfig, HonoVariables } from '../adapters/types.js';
import { signJwt, verifyJwt } from './jwt.js';

export const SESSION_COOKIE_NAME = 'sprintdm_session';
export const SESSION_HINT_COOKIE_NAME = 'sprintdm_logged_in';

function resolveSharedCookieDomain(config: AppConfig): string | undefined {
  if (!config.appUrl.startsWith('https://')) return undefined;
  try {
    const appHost = new URL(config.appUrl).hostname;
    const apiHost = new URL(config.apiUrl).hostname;
    const appParts = appHost.split('.');
    const apiParts = apiHost.split('.');
    if (appParts.length >= 2 && apiParts.length >= 2) {
      const appApex = appParts.slice(-2).join('.');
      const apiApex = apiParts.slice(-2).join('.');
      if (appApex === apiApex && appApex !== 'pages.dev' && appApex !== 'workers.dev') {
        return `.${appApex}`;
      }
    }
  } catch {
    // ignore invalid URLs
  }
  return undefined;
}

export const requireAuth: MiddlewareHandler<{ Variables: HonoVariables }> = async (
  c,
  next,
) => {
  const token = getCookie(c, SESSION_COOKIE_NAME);
  if (!token) {
    return c.json({ error: 'Unauthorized' }, 401);
  }
  const payload = await verifyJwt(token, c.get('config').jwtSecret);
  if (!payload) {
    return c.json({ error: 'Invalid or expired session' }, 401);
  }
  c.set('userId', payload.sub);
  await next();
};

export async function setSessionCookie(
  c: Parameters<MiddlewareHandler<{ Variables: HonoVariables }>>[0],
  userId: string,
): Promise<void> {
  const config = c.get('config');
  const jwt = await signJwt(userId, config.jwtSecret);
  const isProd = config.appUrl.startsWith('https://');
  const domain = resolveSharedCookieDomain(config);
  const maxAge = 30 * 24 * 60 * 60;

  // Remove any legacy domain-wide session cookie, then set a host-only
  // session cookie: the credential must only ever go to the API host.
  // (The hint cookie below keeps domain scope so the PWA shell on the app
  // subdomain can see it.)
  if (domain) {
    deleteCookie(c, SESSION_COOKIE_NAME, { path: '/', domain });
  }
  setCookie(c, SESSION_COOKIE_NAME, jwt, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'Lax',
    path: '/',
    maxAge,
  });

  // Non-HttpOnly hint cookie on shared domain so the PWA skips cold /me blocking when signed out
  setCookie(c, SESSION_HINT_COOKIE_NAME, '1', {
    httpOnly: false,
    secure: isProd,
    sameSite: 'Lax',
    path: '/',
    maxAge,
    ...(domain ? { domain } : {}),
  });
}

export function clearSessionCookie(
  c: Parameters<MiddlewareHandler<{ Variables: HonoVariables }>>[0],
): void {
  const config = c.get('config');
  const domain = resolveSharedCookieDomain(config);

  deleteCookie(c, SESSION_COOKIE_NAME, { path: '/' });
  if (domain) {
    // Also clear the legacy domain-scoped variant from older sessions.
    deleteCookie(c, SESSION_COOKIE_NAME, { path: '/', domain });
  }
  deleteCookie(c, SESSION_HINT_COOKIE_NAME, {
    path: '/',
    ...(domain ? { domain } : {}),
  });
}
