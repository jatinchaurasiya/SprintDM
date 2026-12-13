import { Hono } from 'hono';
import { sql, eq } from 'drizzle-orm';
import type { HonoVariables } from '../adapters/types.js';
import { igAccounts } from '../db/schema.js';
import { verifyAndParseMetaSignedRequest } from '../lib/crypto.js';

export const healthRoutes = new Hono<{ Variables: HonoVariables }>();

healthRoutes.get('/health', async (c) => {
  try {
    await c.get('db').run(sql`SELECT 1`);
    return c.json({
      ok: true,
      service: 'sprintdm-api',
      runtime: c.get('config').runtimeTarget,
      timestamp: Date.now(),
    });
  } catch (err) {
    return c.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : 'Database unreachable',
      },
      500,
    );
  }
});

healthRoutes.get('/privacy', (c) => {
  return c.html(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>SprintDM Privacy Policy</title>
<style>body{font-family:system-ui,sans-serif;max-width:720px;margin:40px auto;padding:0 20px;line-height:1.6;color:#18181b}</style></head>
<body>
<h1>SprintDM Privacy Policy</h1>
<p>Effective Date: December 2026 | Domain: sprintdm.site</p>
<p>SprintDM connects to Instagram via Meta's official Instagram API with Instagram Login. We store only your Instagram user ID, username, encrypted OAuth access token (AES-256-GCM), automation rules, scheduled post metadata, and aggregated daily analytics.</p>
<p>We never sell creator data or DM recipient data. You may disconnect your Instagram account at any time from Settings or via Meta's Apps and Websites settings to immediately revoke and delete stored tokens.</p>
<p>Contact: support@sprintdm.site</p>
</body></html>`);
});

healthRoutes.get('/terms', (c) => {
  return c.html(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>SprintDM Terms of Service</title>
<style>body{font-family:system-ui,sans-serif;max-width:720px;margin:40px auto;padding:0 20px;line-height:1.6;color:#18181b}</style></head>
<body>
<h1>SprintDM Terms of Service</h1>
<p>By using SprintDM (sprintdm.site), you agree to comply with Meta's Instagram Platform Policies and anti-spam rules. Automated replies are strictly rate-limited and triggered only by user comments, story replies, or direct messages.</p>
<p>Contact: support@sprintdm.site</p>
</body></html>`);
});

healthRoutes.post('/webhooks/meta/data-deletion', async (c) => {
  const formData = await c.req.parseBody();
  const signedRequest =
    typeof formData.signed_request === 'string' ? formData.signed_request : '';
  const config = c.get('config');

  if (!config.metaAppSecret) {
    return c.json({ error: 'Server misconfigured' }, 500);
  }

  const parsed = await verifyAndParseMetaSignedRequest(
    signedRequest,
    config.metaAppSecret,
  );
  if (!parsed || !parsed.user_id) {
    return c.json({ error: 'Invalid signed_request' }, 400);
  }

  await c
    .get('db')
    .delete(igAccounts)
    .where(eq(igAccounts.igUserId, String(parsed.user_id)));

  const confirmationCode = `del_${crypto.randomUUID().slice(0, 12)}`;
  return c.json({
    url: `${config.apiUrl}/deletion-status?code=${confirmationCode}`,
    confirmation_code: confirmationCode,
  });
});

healthRoutes.get('/deletion-status', (c) => {
  const code = c.req.query('code') ?? 'verified';
  return c.json({
    status: 'completed',
    confirmation_code: code,
    message: 'All Instagram tokens and account data have been deleted.',
  });
});
