import { describe, it, expect, vi } from 'vitest';
import {
  decryptSecret,
  encryptSecret,
  hashPassword,
  verifyAndParseMetaSignedRequest,
  verifyMetaSignature,
  verifyPassword,
} from '../lib/crypto.js';
import { signJwt, signOAuthState, verifyJwt, verifyOAuthState } from '../lib/jwt.js';
import {
  buildInstagramAuthUrl,
  completeInstagramOAuth,
} from '../services/meta-oauth.js';
import {
  checkUserFollowsCreator,
  getContainerStatus,
  resolveGraphBaseUrl,
} from '../services/meta-graph.js';

const TEST_AES_KEY = 'MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=';

describe('crypto & jwt helpers', () => {
  it('encrypts and decrypts OAuth tokens via AES-256-GCM', async () => {
    const token = 'IGQVJ_test_long_lived_token_12345';
    const encrypted = await encryptSecret(token, TEST_AES_KEY);
    expect(encrypted).not.toContain(token);
    expect(encrypted.split(':').length).toBe(2);

    const decrypted = await decryptSecret(encrypted, TEST_AES_KEY);
    expect(decrypted).toBe(token);
  });

  it('verifies Meta X-Hub-Signature-256 accurately', async () => {
    const secret = 'meta_app_secret_test';
    const body = '{"object":"instagram","entry":[]}';
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign'],
    );
    const sigBuf = await crypto.subtle.sign(
      'HMAC',
      key,
      new TextEncoder().encode(body),
    );
    const hex = Array.from(new Uint8Array(sigBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');

    expect(await verifyMetaSignature(body, `sha256=${hex}`, secret)).toBe(true);
    expect(await verifyMetaSignature(body, `sha256=deadbeef`, secret)).toBe(false);
    expect(await verifyMetaSignature(body, undefined, secret)).toBe(false);
  });

  it('verifies and parses Meta signed_request for data deletion', async () => {
    const secret = 'meta_app_secret_test';
    const payloadObj = { user_id: '17841400001234', algorithm: 'HMAC-SHA256' };
    const toB64Url = (bytes: Uint8Array) =>
      btoa(String.fromCharCode(...bytes))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');

    const payloadB64 = toB64Url(
      new TextEncoder().encode(JSON.stringify(payloadObj)),
    );
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign'],
    );
    const sig = new Uint8Array(
      await crypto.subtle.sign(
        'HMAC',
        key,
        new TextEncoder().encode(payloadB64),
      ),
    );
    const signedRequest = `${toB64Url(sig)}.${payloadB64}`;

    const parsed = await verifyAndParseMetaSignedRequest(signedRequest, secret);
    expect(parsed?.user_id).toBe('17841400001234');
    expect(
      await verifyAndParseMetaSignedRequest(signedRequest, 'wrong_secret'),
    ).toBeNull();
  });

  it('signs and verifies HS256 session JWTs', async () => {
    const jwt = await signJwt('user_123', 'super_secret_jwt_key', 3600);
    const payload = await verifyJwt(jwt, 'super_secret_jwt_key');
    expect(payload?.sub).toBe('user_123');
    expect(await verifyJwt(jwt, 'wrong_secret')).toBeNull();
  });

  it('signs and verifies stateless OAuth state tokens and builds www.instagram.com authorize URL', async () => {
    const state = await signOAuthState('nonce_abc', 'user_123', 'jwt_sec', 600);
    const verified = await verifyOAuthState(state, 'jwt_sec');
    expect(verified?.nonce).toBe('nonce_abc');
    expect(verified?.userId).toBe('user_123');
    expect(await verifyOAuthState(state, 'wrong_sec')).toBeNull();

    const url = buildInstagramAuthUrl(
      {
        runtimeTarget: 'cloudflare',
        siteUrl: 'https://sprintdm.site',
        appUrl: 'https://app.sprintdm.site',
        apiUrl: 'https://api.sprintdm.site',
        jwtSecret: 'jwt_sec',
        tokenEncryptionKey: TEST_AES_KEY,
        instagramAppId: 'ig_client_id_999',
        instagramAppSecret: 'ig_secret_999',
        metaAppId: 'meta_id_111',
        metaAppSecret: 'meta_sec_111',
        metaLoginConfigId: '',
        metaWebhookVerifyToken: 'vt',
        metaOauthRedirectUri: 'https://api.sprintdm.site/api/ig/callback',
        metaGraphVersion: 'v21.0',
        r2AccountId: '',
        r2AccessKeyId: '',
        r2SecretAccessKey: '',
        r2BucketName: '',
        r2PublicBaseUrl: '',
        dodoApiKey: '',
        dodoWebhookSecret: '',
        dodoProductIdLifetime: '',
        dodoCheckoutUrl: '',
        googleClientId: '',
        googleClientSecret: '',
        googleRedirectUri: '',
      },
      state,
    );
    const parsed = new URL(url);
    expect(parsed.origin).toBe('https://www.instagram.com');
    expect(parsed.pathname).toBe('/oauth/authorize');
    expect(parsed.searchParams.get('client_id')).toBe('ig_client_id_999');
    expect(parsed.searchParams.get('force_reauth')).toBeNull();
    expect(parsed.searchParams.get('redirect_uri')).toBe(
      'https://api.sprintdm.site/api/ig/callback',
    );
    const forcedUrl = new URL(
      buildInstagramAuthUrl(
        {
          runtimeTarget: 'cloudflare',
          siteUrl: 'https://sprintdm.site',
          appUrl: 'https://app.sprintdm.site',
          apiUrl: 'https://api.sprintdm.site',
          jwtSecret: 'jwt_sec',
          tokenEncryptionKey: TEST_AES_KEY,
          instagramAppId: 'ig_client_id_999',
          instagramAppSecret: 'ig_sec_111',
          metaAppId: 'meta_parent_id',
          metaAppSecret: 'meta_parent_sec',
          metaLoginConfigId: '',
          metaWebhookVerifyToken: 'vt',
          metaOauthRedirectUri: 'https://api.sprintdm.site/api/ig/callback',
          metaGraphVersion: 'v21.0',
          r2AccountId: '',
          r2AccessKeyId: '',
          r2SecretAccessKey: '',
          r2BucketName: '',
          r2PublicBaseUrl: '',
          dodoApiKey: '',
          dodoWebhookSecret: '',
          dodoProductIdLifetime: '',
          dodoCheckoutUrl: '',
          googleClientId: '',
          googleClientSecret: '',
          googleRedirectUri: '',
        },
        state,
        { forceReauth: true },
      ),
    );
    expect(forcedUrl.searchParams.get('force_reauth')).toBe('true');
    expect(resolveGraphBaseUrl({ metaLoginConfigId: '' })).toBe(
      'https://graph.instagram.com',
    );
  });

  it('builds Facebook Unified Login OAuth URL when metaLoginConfigId is configured', () => {
    const url = buildInstagramAuthUrl(
      {
        runtimeTarget: 'cloudflare',
        siteUrl: 'https://sprintdm.site',
        appUrl: 'https://app.sprintdm.site',
        apiUrl: 'https://api.sprintdm.site',
        jwtSecret: 'jwt_sec',
        tokenEncryptionKey: TEST_AES_KEY,
        instagramAppId: '',
        instagramAppSecret: '',
        metaAppId: '1182390494303744',
        metaAppSecret: 'meta_sec_111',
        metaLoginConfigId: '987654321098',
        metaWebhookVerifyToken: 'vt',
        metaOauthRedirectUri: 'https://api.sprintdm.site/api/ig/callback',
        metaGraphVersion: 'v21.0',
        r2AccountId: '',
        r2AccessKeyId: '',
        r2SecretAccessKey: '',
        r2BucketName: '',
        r2PublicBaseUrl: '',
        dodoApiKey: '',
        dodoWebhookSecret: '',
        dodoProductIdLifetime: '',
        dodoCheckoutUrl: '',
        googleClientId: '',
        googleClientSecret: '',
        googleRedirectUri: '',
      },
      'signed_state_xyz',
    );
    const parsed = new URL(url);
    expect(parsed.origin).toBe('https://www.facebook.com');
    expect(parsed.pathname).toBe('/v21.0/dialog/oauth');
    expect(parsed.searchParams.get('client_id')).toBe('1182390494303744');
    expect(parsed.searchParams.get('config_id')).toBe('987654321098');
    expect(parsed.searchParams.get('response_type')).toBe('code');
    expect(parsed.searchParams.get('override_default_response_type')).toBe('true');
    expect(resolveGraphBaseUrl({ metaLoginConfigId: '987654321098' })).toBe(
      'https://graph.facebook.com',
    );
  });

  it('hashes and verifies passwords with PBKDF2-SHA256', async () => {
    const hash = await hashPassword('CreatorPass123!');
    expect(hash.startsWith('pbkdf2_sha256$100000$')).toBe(true);
    const iterations = Number(hash.split('$')[1]);
    expect(iterations).toBeLessThanOrEqual(100_000);
    expect(await verifyPassword('CreatorPass123!', hash)).toBe(true);
    expect(await verifyPassword('WrongPass', hash)).toBe(false);
  });

  it('surfaces readable errors when Instagram token endpoint returns HTML or 302', async () => {
    const baseConfig = {
      runtimeTarget: 'cloudflare' as const,
      siteUrl: 'https://sprintdm.site',
      appUrl: 'https://app.sprintdm.site',
      apiUrl: 'https://api.sprintdm.site',
      jwtSecret: 'jwt_sec',
      tokenEncryptionKey: TEST_AES_KEY,
      instagramAppId: '1590964776109557',
      instagramAppSecret: 'ig_sec_789',
      metaAppId: '',
      metaAppSecret: '',
      metaLoginConfigId: '',
      metaWebhookVerifyToken: 'vt',
      metaOauthRedirectUri: 'https://api.sprintdm.site/api/ig/callback',
      metaGraphVersion: 'v21.0',
      r2AccountId: '',
      r2AccessKeyId: '',
      r2SecretAccessKey: '',
      r2BucketName: '',
      r2PublicBaseUrl: '',
      dodoApiKey: '',
      dodoWebhookSecret: '',
      dodoProductIdLifetime: '',
      dodoCheckoutUrl: '',
      googleClientId: '',
      googleClientSecret: '',
      googleRedirectUri: '',
    };
    const noopDb = {} as never;
    const noopAdapters = {} as never;

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    try {
      fetchSpy.mockResolvedValueOnce(
        new Response('<!DOCTYPE html><html><body>Login required</body></html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        }),
      );
      await expect(
        completeInstagramOAuth(noopDb, baseConfig, noopAdapters, 'code_123#_'),
      ).rejects.toThrow(/returned an HTML page instead of JSON.*Instagram short-lived token exchange/i);

      fetchSpy.mockResolvedValueOnce(
        new Response('', {
          status: 302,
          headers: { Location: 'https://www.instagram.com/accounts/login/' },
        }),
      );
      await expect(
        completeInstagramOAuth(noopDb, baseConfig, noopAdapters, 'code_456'),
      ).rejects.toThrow(/redirected unexpectedly.*HTTP 302/i);

      // P0-3: Verify query-string secrets/tokens and raw truncated token bodies are redacted
      const errLogSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const htmlResWithSecrets = new Response(
        '{"access_token":"PARTIAL_BODY_SECRET_999',
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        },
      );
      Object.defineProperty(htmlResWithSecrets, 'url', {
        value:
          'https://graph.instagram.com/access_token?client_secret=ig_sec_789&access_token=tok_secret_abc',
      });
      fetchSpy
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ access_token: 'short_tok_1' }), {
            status: 200,
          }),
        )
        .mockResolvedValueOnce(htmlResWithSecrets);
      await expect(
        completeInstagramOAuth(noopDb, baseConfig, noopAdapters, 'code_789'),
      ).rejects.toThrow(/access_token|exchange/i);
      const loggedText = errLogSpy.mock.calls.flat().map(String).join(' ');
      expect(loggedText).toContain('https://graph.instagram.com/access_token');
      expect(loggedText).not.toContain('ig_sec_789');
      expect(loggedText).not.toContain('tok_secret_abc');
      expect(loggedText).not.toContain('PARTIAL_BODY_SECRET_999');
      errLogSpy.mockRestore();

      // P0-3: Verify Graph API helper calls pass token in Authorization header, not query string
      fetchSpy.mockResolvedValueOnce(
        new Response(JSON.stringify({ is_user_follow_business: true }), {
          status: 200,
        }),
      );
      await checkUserFollowsCreator('igsid_1', 'bearer_tok_123');
      const lastCall1 = fetchSpy.mock.calls.at(-1)!;
      expect(String(lastCall1[0])).not.toContain('access_token=');
      expect(new Headers(lastCall1[1]?.headers).get('Authorization')).toBe(
        'Bearer bearer_tok_123',
      );

      fetchSpy.mockResolvedValueOnce(
        new Response(JSON.stringify({ status_code: 'FINISHED' }), {
          status: 200,
        }),
      );
      await getContainerStatus('container_1', 'bearer_tok_456');
      const lastCall2 = fetchSpy.mock.calls.at(-1)!;
      expect(String(lastCall2[0])).not.toContain('access_token=');
      expect(new Headers(lastCall2[1]?.headers).get('Authorization')).toBe(
        'Bearer bearer_tok_456',
      );
    } finally {
      fetchSpy.mockRestore();
    }
  });
});
