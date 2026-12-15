/**
 * Detect SQLite / Cloudflare D1 unique constraint violations across wrapped
 * Drizzle error chains.
 */
export function isUniqueConstraintError(err: unknown): boolean {
  let curr: unknown = err;
  for (let depth = 0; depth < 5 && curr && typeof curr === 'object'; depth++) {
    const msg =
      'message' in curr && typeof (curr as { message?: unknown }).message === 'string'
        ? (curr as { message: string }).message
        : '';
    const code =
      'code' in curr && typeof (curr as { code?: unknown }).code === 'string'
        ? (curr as { code: string }).code
        : '';
    if (
      code === 'SQLITE_CONSTRAINT_UNIQUE' ||
      code === 'SQLITE_CONSTRAINT' ||
      msg.includes('UNIQUE constraint failed') ||
      msg.includes('SQLITE_CONSTRAINT')
    ) {
      return true;
    }
    curr = 'cause' in curr ? (curr as { cause?: unknown }).cause : null;
  }
  return false;
}

/**
 * Parse JSON defensively, returning `fallback` and logging a warning on
 * malformed payloads so one corrupt row never poisons a batch.
 */
export function safeJsonParse<T>(
  raw: string,
  fallback: T,
  contextLabel: string,
): T {
  try {
    return JSON.parse(raw) as T;
  } catch (err) {
    console.warn(`[db] Failed to parse JSON (${contextLabel}):`, err);
    return fallback;
  }
}
