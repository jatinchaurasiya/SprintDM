import { and, eq, gte } from 'drizzle-orm';
import type { AppDb } from '../db/index.js';
import { authAttempts } from '../db/schema.js';

type HeaderReader = { req: { header: (name: string) => string | undefined } };

export function getClientIp(c: HeaderReader): string {
  return (
    c.req.header('cf-connecting-ip') ??
    c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ??
    'unknown'
  );
}

export async function hashIp(ip: string): Promise<string> {
  const buf = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(ip),
  );
  return [...new Uint8Array(buf)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 32);
}

export async function countFailedLogins(
  db: AppDb,
  email: string,
  ipHash: string,
  windowMs: number,
): Promise<number> {
  const since = Date.now() - windowMs;
  const rows = await db
    .select({ id: authAttempts.id })
    .from(authAttempts)
    .where(
      and(
        eq(authAttempts.email, email),
        eq(authAttempts.ipHash, ipHash),
        eq(authAttempts.success, 0),
        gte(authAttempts.createdAt, since),
      ),
    )
    .limit(11);
  return rows.length;
}

export async function countFailedLoginsByEmail(
  db: AppDb,
  email: string,
  windowMs: number,
): Promise<number> {
  const since = Date.now() - windowMs;
  const rows = await db
    .select({ id: authAttempts.id })
    .from(authAttempts)
    .where(
      and(
        eq(authAttempts.email, email),
        eq(authAttempts.success, 0),
        gte(authAttempts.createdAt, since),
      ),
    )
    .limit(31);
  return rows.length;
}

export async function countIpAttempts(
  db: AppDb,
  ipHash: string,
  windowMs: number,
): Promise<number> {
  const since = Date.now() - windowMs;
  const rows = await db
    .select({ id: authAttempts.id })
    .from(authAttempts)
    .where(and(eq(authAttempts.ipHash, ipHash), gte(authAttempts.createdAt, since)))
    .limit(21);
  return rows.length;
}

export async function recordAuthAttempt(
  db: AppDb,
  attempt: { email: string; ipHash: string; success: boolean },
): Promise<void> {
  await db.insert(authAttempts).values({
    id: crypto.randomUUID(),
    email: attempt.email,
    ipHash: attempt.ipHash,
    success: attempt.success ? 1 : 0,
    createdAt: Date.now(),
  });
}
