import { constantTimeEqual } from './crypto.js';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function base64UrlEncode(data: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < data.byteLength; i++) {
    binary += String.fromCharCode(data[i]!);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(str: string): Uint8Array {
  const padded =
    str.replace(/-/g, '+').replace(/_/g, '/') +
    '='.repeat((4 - (str.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function getHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
}

export interface SessionPayload {
  sub: string;
  tv?: number;
  iat: number;
  exp: number;
}

export async function signJwt(
  userId: string,
  secret: string,
  ttlSeconds = 30 * 24 * 60 * 60,
  tokenVersion = 0,
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(
    encoder.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })),
  );
  const payload = base64UrlEncode(
    encoder.encode(
      JSON.stringify({
        sub: userId,
        tv: tokenVersion,
        iat: now,
        exp: now + ttlSeconds,
      }),
    ),
  );
  const signingInput = `${header}.${payload}`;
  const key = await getHmacKey(secret);
  const sig = new Uint8Array(
    await crypto.subtle.sign('HMAC', key, encoder.encode(signingInput)),
  );
  return `${signingInput}.${base64UrlEncode(sig)}`;
}

export async function verifyJwt(
  token: string,
  secret: string,
): Promise<SessionPayload | null> {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, payload, signature] = parts as [string, string, string];
    const key = await getHmacKey(secret);
    const expectedSig = new Uint8Array(
      await crypto.subtle.sign('HMAC', key, encoder.encode(`${header}.${payload}`)),
    );
    const actualSig = base64UrlDecode(signature);
    if (!constantTimeEqual(actualSig, expectedSig)) return null;

    const parsed = JSON.parse(
      decoder.decode(base64UrlDecode(payload)),
    ) as SessionPayload;
    const now = Math.floor(Date.now() / 1000);
    if (!parsed.sub || parsed.exp <= now) return null;
    return parsed;
  } catch {
    return null;
  }
}

export type OAuthStatePurpose = 'ig_oauth_state' | 'google_oauth_state';

export interface OAuthStatePayload {
  purpose: OAuthStatePurpose;
  nonce: string;
  userId: string | null;
  iat: number;
  exp: number;
}

export async function signOAuthState(
  nonce: string,
  userId: string | null,
  secret: string,
  ttlSeconds = 600,
  purpose: OAuthStatePurpose = 'ig_oauth_state',
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(
    encoder.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })),
  );
  const payload = base64UrlEncode(
    encoder.encode(
      JSON.stringify({
        purpose,
        nonce,
        userId,
        iat: now,
        exp: now + ttlSeconds,
      }),
    ),
  );
  const signingInput = `${header}.${payload}`;
  const key = await getHmacKey(secret);
  const sig = new Uint8Array(
    await crypto.subtle.sign('HMAC', key, encoder.encode(signingInput)),
  );
  return `${signingInput}.${base64UrlEncode(sig)}`;
}

export async function verifyOAuthState(
  token: string,
  secret: string,
  expectedPurpose: OAuthStatePurpose = 'ig_oauth_state',
): Promise<OAuthStatePayload | null> {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, payload, signature] = parts as [string, string, string];
    const key = await getHmacKey(secret);
    const expectedSig = new Uint8Array(
      await crypto.subtle.sign('HMAC', key, encoder.encode(`${header}.${payload}`)),
    );
    const actualSig = base64UrlDecode(signature);
    if (!constantTimeEqual(actualSig, expectedSig)) return null;

    const parsed = JSON.parse(
      decoder.decode(base64UrlDecode(payload)),
    ) as OAuthStatePayload;
    const now = Math.floor(Date.now() / 1000);
    if (
      parsed.purpose !== expectedPurpose ||
      !parsed.nonce ||
      parsed.exp <= now
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
