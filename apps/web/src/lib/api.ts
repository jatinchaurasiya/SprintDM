export const API_BASE =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ||
  'http://localhost:8787';

export interface AuthMeResponse {
  user: {
    id: string;
    email: string | null;
    name: string | null;
    plan: 'free' | 'lifetime';
    upgradedAt: number | null;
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
    isActive: boolean;
  }>;
}

export async function apiFetch<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      ...(init?.body instanceof FormData || typeof init?.body === 'undefined'
        ? {}
        : { 'Content-Type': 'application/json' }),
      ...init?.headers,
    },
  });

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}
