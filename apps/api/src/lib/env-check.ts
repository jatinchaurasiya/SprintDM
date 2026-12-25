import type { AppConfig } from '../adapters/types.js';

function encryptionKeyIs32Bytes(key: string): boolean {
  try {
    const bytes =
      typeof Buffer !== 'undefined'
        ? Buffer.from(key, 'base64')
        : Uint8Array.from(atob(key), (ch) => ch.charCodeAt(0));
    return bytes.length === 32;
  } catch {
    return false;
  }
}

/**
 * Fail-fast server configuration validation. Called at startup (VPS) and on
 * config build (Workers). Throws naming the missing/invalid variable —
 * never logs secret values. Prevents the fail-open modes where empty
 * secrets silently become usable signing keys.
 */
export function assertRequiredSecrets(config: AppConfig): void {
  const missing = new Set<string>();

  if (!config.jwtSecret) {
    missing.add('JWT_SECRET');
  } else if (config.jwtSecret.length < 32) {
    console.warn(
      '[config] JWT_SECRET is shorter than 32 characters — use a long random secret.',
    );
  }

  if (!config.tokenEncryptionKey || !encryptionKeyIs32Bytes(config.tokenEncryptionKey)) {
    missing.add('TOKEN_ENCRYPTION_KEY (must be base64-encoded 32 bytes)');
  }

  // Webhook signatures and data-deletion both verify against the Meta app secret.
  if (!config.metaAppSecret) missing.add('META_APP_SECRET');
  if (!config.metaWebhookVerifyToken) missing.add('META_WEBHOOK_VERIFY_TOKEN');

  if (config.metaLoginConfigId) {
    if (!config.metaAppId) missing.add('META_APP_ID');
  } else {
    if (!config.instagramAppId) missing.add('INSTAGRAM_APP_ID');
    if (!config.instagramAppSecret) missing.add('INSTAGRAM_APP_SECRET');
  }

  if (config.devLoginEnabled && config.appUrl.startsWith('https://')) {
    throw new Error(
      'Refusing to start: DEV_LOGIN_ENABLED=true is forbidden when APP_URL uses https://',
    );
  }

  if (missing.size > 0) {
    throw new Error(
      `Missing/invalid server configuration: ${[...missing].join(', ')}`,
    );
  }
}
