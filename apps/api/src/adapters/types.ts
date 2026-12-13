import type { AppDb } from '../db/index.js';

export interface AppConfig {
  runtimeTarget: 'cloudflare' | 'vps';
  appUrl: string;
  apiUrl: string;
  publicBioBaseUrl: string;
  jwtSecret: string;
  tokenEncryptionKey: string;
  instagramAppId: string;
  instagramAppSecret: string;
  metaAppId: string;
  metaAppSecret: string;
  metaLoginConfigId: string;
  metaWebhookVerifyToken: string;
  metaOauthRedirectUri: string;
  metaGraphVersion: string;
  r2AccountId: string;
  r2AccessKeyId: string;
  r2SecretAccessKey: string;
  r2BucketName: string;
  r2PublicBaseUrl: string;
  dodoApiKey: string;
  dodoWebhookSecret: string;
  dodoProductIdLifetime: string;
  dodoCheckoutUrl: string;
  googleClientId: string;
  googleClientSecret: string;
  googleRedirectUri: string;
  /** Local-dev only: enables the demo-account dev-login endpoint. Never true in production. */
  devLoginEnabled?: boolean;
}

export interface QueueJob {
  type:
    | 'PROCESS_COMMENT'
    | 'PROCESS_POSTBACK'
    | 'PROCESS_STORY_EVENT'
    | 'PROCESS_DM_KEYWORD';
  payload: Record<string, unknown>;
  delayMs?: number;
}

export interface RuntimeAdapters {
  enqueue(job: QueueJob): Promise<void>;
  cacheGet<T>(key: string): Promise<T | null>;
  cacheSet<T>(key: string, value: T, ttlSeconds: number): Promise<void>;
  cacheDelete(key: string): Promise<void>;
  incrementCounter(key: string, windowSeconds: number): Promise<number>;
}

export interface HonoVariables {
  db: AppDb;
  config: AppConfig;
  adapters: RuntimeAdapters;
  userId?: string;
}
