const PRODUCTION_API_URL = 'https://api.sprintdm.site';
const LOCAL_API_URL = 'http://localhost:8787';
const PRODUCTION_SITE_URL = 'https://sprintdm.site';
const LOCAL_SITE_URL = 'http://localhost:4321';

/**
 * Resolve the API origin for this build.
 *
 * `VITE_API_URL` wins when set at build time. Without it, a deployed build
 * must never fall back to localhost: any non-local hostname uses the
 * production API, and only an actual local dev host uses the local API.
 * (A production bundle once shipped with the localhost fallback because the
 * Pages deploy was built without the env var, sending every API call —
 * including Instagram connect — to the visitor's own machine.)
 */
function resolveApiBase(): string {
  const fromEnv = (
    import.meta.env.VITE_API_URL as string | undefined
  )?.replace(/\/$/, '');
  if (fromEnv) return fromEnv;

  if (typeof window !== 'undefined') {
    const hostname = window.location.hostname;
    if (hostname !== 'localhost' && hostname !== '127.0.0.1') {
      return PRODUCTION_API_URL;
    }
  }
  return LOCAL_API_URL;
}

/** Resolve the public marketing & Link-in-Bio origin (`sprintdm.site`). */
function resolveSiteBase(): string {
  const fromEnv = (
    import.meta.env.VITE_SITE_URL as string | undefined
  )?.replace(/\/$/, '');
  if (fromEnv) return fromEnv;

  if (typeof window !== 'undefined') {
    const hostname = window.location.hostname;
    if (hostname !== 'localhost' && hostname !== '127.0.0.1') {
      return PRODUCTION_SITE_URL;
    }
  }
  return LOCAL_SITE_URL;
}

export const API_BASE = resolveApiBase();
export const SITE_BASE = resolveSiteBase();
export const SITE_HOST = SITE_BASE.replace(/^https?:\/\//, '').replace(/\/$/, '');

export interface AuthMeResponse {
  user: {
    id: string;
    email: string | null;
    emailVerified?: boolean;
    hasGoogle?: boolean;
    name: string | null;
    authProvider: 'instagram' | 'email' | 'google';
    hasPassword: boolean;
    plan: 'free' | 'lifetime';
    upgradedAt: number | null;
    createdAt: number;
  };
  limits: {
    maxIgAccounts: number;
    monthlyDmLimit: number | null;
    monthlyPostLimit: number | null;
    maxPublicReplies: number;
    allowFollowGate: boolean;
    allowGlobalRule: boolean;
    allowCustomBioTheme: boolean;
    analyticsMaxDays: number;
  };
  monthlyUsage: {
    monthKey: string;
    dmsSent: number;
    postsScheduled: number;
  };
  igAccounts: Array<{
    id: string;
    igUserId: string;
    username: string;
    profilePicUrl: string | null;
    accountType: 'CREATOR' | 'BUSINESS';
    tokenExpiresAt: number;
    lastRefreshedAt: number;
    isActive: boolean;
  }>;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

/** Zod validators return `{ error: { issues: [...] } }`; surface readable text. */
function formatApiError(data: unknown, status: number): string {
  const err = (data as { error?: unknown } | null)?.error;
  if (typeof err === 'string' && err.trim()) return err;
  if (err && typeof err === 'object') {
    const issues = (err as { issues?: Array<{ message?: string }> }).issues;
    if (Array.isArray(issues) && issues.length > 0) {
      const joined = issues
        .slice(0, 3)
        .map((i) => i.message)
        .filter(Boolean)
        .join('; ');
      if (joined) return joined;
    }
  }
  return `Request failed (${status})`;
}

export async function apiFetch<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const timeoutController = init?.signal ? null : new AbortController();
  const timer = timeoutController
    ? setTimeout(() => timeoutController.abort(), 30_000)
    : null;
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...init,
      signal: init?.signal ?? timeoutController!.signal,
      credentials: 'include',
      headers: {
        ...(init?.body instanceof FormData || typeof init?.body === 'undefined'
          ? {}
          : { 'Content-Type': 'application/json' }),
        ...init?.headers,
      },
    });
  } finally {
    if (timer) clearTimeout(timer);
  }

  const data = (await res.json().catch(() => ({}))) as { error?: unknown } & T;
  if (!res.ok) {
    const message = formatApiError(data, res.status);
    const pathOnly = path.split('?')[0] ?? path;
    const isCredentialEndpoint =
      pathOnly.startsWith('/api/auth/login') ||
      pathOnly.startsWith('/api/auth/register') ||
      pathOnly.startsWith('/api/auth/password');
    if (res.status === 401 && !isCredentialEndpoint && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('sprintdm:session-expired'));
    }
    throw new ApiError(res.status, message);
  }
  return data;
}
