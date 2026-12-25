import { Hono, type Context } from 'hono';
import { sql, eq, or } from 'drizzle-orm';
import type { HonoVariables } from '../adapters/types.js';
import { dataDeletionRequests, igAccounts } from '../db/schema.js';
import { verifyAndParseMetaSignedRequest } from '../lib/crypto.js';
import { deleteInstagramAccountData } from '../services/account-cleanup.js';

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
    console.error('[health] DB check failed:', err);
    return c.json(
      {
        ok: false,
        error: 'Database unreachable',
      },
      500,
    );
  }
});

const LEGAL_SHELL_STYLE = `body{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;max-width:760px;margin:48px auto;padding:0 20px 64px;line-height:1.65;color:#18181b;background:#fafafa}h1{font-size:1.75rem;margin-bottom:4px}h2{font-size:1.15rem;margin-top:28px;margin-bottom:8px}.meta{color:#52525b;font-size:.9rem;margin-bottom:24px}ul{padding-left:20px}li{margin-bottom:6px}a{color:#5c1fff}.nav{display:flex;gap:16px;font-size:.9rem;margin-bottom:28px}.box{background:#ffffff;border:1px solid #e4e4e7;border-radius:12px;padding:20px;margin-top:16px}code{background:#f4f4f5;padding:2px 6px;border-radius:4px;font-size:.9em}`;

function escapeLegalHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

healthRoutes.get('/privacy', (c) => {
  const siteUrl = c.get('config').siteUrl.replace(/\/$/, '');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('Cache-Control', 'public, max-age=3600');
  return c.html(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SprintDM Privacy Policy</title>
<link rel="canonical" href="${escapeLegalHtml(siteUrl)}/privacy" />
<style>${LEGAL_SHELL_STYLE}</style></head>
<body>
<nav class="nav"><a href="${escapeLegalHtml(siteUrl)}">SprintDM Home</a><a href="${escapeLegalHtml(siteUrl)}/terms">Terms of Service</a></nav>
<h1>SprintDM Privacy Policy</h1>
<p class="meta">Effective Date: December 2026 &middot; Domain: sprintdm.site &middot; Contact: <a href="mailto:support@sprintdm.site">support@sprintdm.site</a></p>

<h2>1. Information We Collect</h2>
<ul>
  <li><strong>Account &amp; Sign-In Data:</strong> When you create an account via email or Google Sign-In, we store your name, email address, Google subject ID (if used), and PBKDF2-SHA256 password hash (if email sign-up is used).</li>
  <li><strong>Instagram Account Data:</strong> When you connect a Creator or Business Instagram account via Meta's official Instagram Login OAuth, we store your Instagram scoped user ID, username, account type, profile picture URL, and your OAuth access token encrypted at rest with AES-256-GCM.</li>
  <li><strong>Creator Content &amp; Rules:</strong> Automation rules you configure (keywords, public reply templates, DM messages, link buttons), Link-in-Bio page configuration and links, and media uploaded temporarily for scheduled posts.</li>
  <li><strong>Operational &amp; Analytics Data:</strong> Aggregated daily event counts (comments matched, DMs sent, Follow-Gate outcomes, Link-in-Bio clicks), recent automation activity logs (commenter username and matched trigger text), webhook deduplication keys, and hashed IP/email sign-in rate-limit records.</li>
</ul>

<h2>2. How We Use Meta Permissions</h2>
<ul>
  <li><code>instagram_business_basic</code> — Read your Instagram username, profile picture, account type, and media list for rule targeting.</li>
  <li><code>instagram_business_manage_comments</code> — Receive comment webhooks and post public replies when a comment matches your rule.</li>
  <li><code>instagram_business_manage_messages</code> — Receive story-reply / DM webhooks, verify follow status when Follow-Gate is enabled, and send automated DMs you configured.</li>
  <li><code>instagram_business_content_publish</code> — Publish your scheduled image, Reel, or carousel posts at the time you choose.</li>
</ul>
<p>We never sell, rent, or use creator data or Instagram recipient data for advertising or third-party data brokerage.</p>

<h2>3. Data Retention &amp; Deletion</h2>
<ul>
  <li><strong>Scheduled Media:</strong> Uploaded images and videos are stored temporarily in Cloudflare R2 and automatically deleted once published or cancelled.</li>
  <li><strong>Activity &amp; Dedup Logs:</strong> Automation activity logs are pruned after 30 days, webhook deduplication records after 7 days, and sign-in attempt logs after 30 days.</li>
  <li><strong>Account Disconnect &amp; Deletion:</strong> Disconnecting an Instagram account in SprintDM immediately deletes its encrypted token, automation rules, scheduled posts and media, Link-in-Bio page, analytics, and activity logs. Removing SprintDM in Instagram &rarr; Apps and Websites triggers our Meta Deauthorize and Data Deletion callbacks to remove your Instagram data. You may also request full account deletion at <a href="mailto:support@sprintdm.site">support@sprintdm.site</a>.</li>
</ul>

<h2>4. Sub-Processors</h2>
<p>SprintDM runs on Cloudflare (Workers, D1, R2, Pages) for application hosting and storage, integrates with Meta Platforms for Instagram API delivery, uses Google OAuth when you choose Google Sign-In, and processes optional Creator Unlimited payments via Dodo Payments.</p>
</body></html>`);
});

healthRoutes.get('/terms', (c) => {
  const siteUrl = c.get('config').siteUrl.replace(/\/$/, '');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('Cache-Control', 'public, max-age=3600');
  return c.html(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SprintDM Terms of Service</title>
<link rel="canonical" href="${escapeLegalHtml(siteUrl)}/terms" />
<style>${LEGAL_SHELL_STYLE}</style></head>
<body>
<nav class="nav"><a href="${escapeLegalHtml(siteUrl)}">SprintDM Home</a><a href="${escapeLegalHtml(siteUrl)}/privacy">Privacy Policy</a></nav>
<h1>SprintDM Terms of Service</h1>
<p class="meta">Effective Date: December 2026 &middot; Domain: sprintdm.site &middot; Contact: <a href="mailto:support@sprintdm.site">support@sprintdm.site</a></p>

<h2>1. Eligibility &amp; Instagram Compliance</h2>
<p>SprintDM provides comment-to-DM automation, story-reply automation, content scheduling, and Link-in-Bio pages for Instagram Professional (Creator and Business) accounts. By using SprintDM, you agree to comply with Meta's Platform Terms, Instagram Community Guidelines, and anti-spam rules. Automated DMs may only be triggered by genuine user actions (comments, story replies, or direct messages) and are rate-limited to protect account standing.</p>

<h2>2. Plans &amp; Billing</h2>
<p>The Free Starter plan includes 1 Instagram account, 2,500 automated DMs per month, and 15 scheduled posts per month. The optional Creator Unlimited plan is a one-time $29 payment processed by Dodo Payments, raising workspace limits to 3 Instagram accounts, unlimited DMs and scheduled posts, Follow-Gate verification, Any-Post triggers, custom bio accent colours, and extended analytics. Refunds or payment disputes revert the account to the Free Starter tier.</p>

<h2>3. Acceptable Use</h2>
<p>You are responsible for the messages, links, and media you configure or schedule through SprintDM. You may not use the service for unsolicited bulk messaging, phishing, malware distribution, harassment, or circumventing Meta platform limits.</p>

<h2>4. Availability &amp; Liability</h2>
<p>SprintDM depends on third-party platform APIs (including Meta Graph API and Cloudflare infrastructure) and is provided "as is" without warranty of uninterrupted availability. To the maximum extent permitted by law, SprintDM's total liability is limited to the fees you paid in the 12 months preceding a claim.</p>
</body></html>`);
});

async function handleMetaSignedDeletion(
  c: Context<{ Variables: HonoVariables }>,
) {
  const formData = await c.req.parseBody();
  const signedRequest =
    typeof formData.signed_request === 'string' ? formData.signed_request : '';
  const config = c.get('config');

  const secrets = [config.metaAppSecret, config.instagramAppSecret].filter(
    (s) => s.length > 0,
  );
  if (secrets.length === 0) {
    return { error: 'Server misconfigured' as const, status: 500 as const };
  }

  let parsed: { user_id?: string } | null = null;
  for (const secret of secrets) {
    parsed = await verifyAndParseMetaSignedRequest(signedRequest, secret);
    if (parsed?.user_id) break;
  }
  if (!parsed || !parsed.user_id) {
    return { error: 'Invalid signed_request' as const, status: 400 as const };
  }

  const db = c.get('db');
  const adapters = c.get('adapters');
  const igUserId = String(parsed.user_id);

  const matchingAccounts = await db
    .select()
    .from(igAccounts)
    .where(
      or(
        eq(igAccounts.igUserId, igUserId),
        eq(igAccounts.igAppScopedId, igUserId),
      ),
    );

  for (const acct of matchingAccounts) {
    await deleteInstagramAccountData(db, config, adapters, acct, {
      purgeOrphanedIgUsers: true,
    });
  }

  return { ok: true as const, igUserId, accountsDeleted: matchingAccounts.length };
}

healthRoutes.post('/webhooks/meta/data-deletion', async (c) => {
  const result = await handleMetaSignedDeletion(c);
  if ('error' in result) {
    return c.json({ error: result.error }, result.status);
  }
  const confirmationCode = `del_${crypto.randomUUID().slice(0, 12)}`;
  const now = Date.now();
  await c.get('db').insert(dataDeletionRequests).values({
    code: confirmationCode,
    status: 'completed',
    accountsDeleted: result.accountsDeleted,
    createdAt: now,
    completedAt: now,
  });
  const apiUrl = c.get('config').apiUrl.replace(/\/$/, '');
  return c.json({
    url: `${apiUrl}/deletion-status?code=${confirmationCode}`,
    confirmation_code: confirmationCode,
  });
});

healthRoutes.post('/webhooks/meta/deauthorize', async (c) => {
  const result = await handleMetaSignedDeletion(c);
  if ('error' in result) {
    return c.json({ error: result.error }, result.status);
  }
  return c.json({ ok: true });
});

healthRoutes.get('/deletion-status', async (c) => {
  const code = (c.req.query('code') ?? c.req.query('id') ?? '').trim();
  const siteUrl = c.get('config').siteUrl.replace(/\/$/, '');
  c.header('X-Robots-Tag', 'noindex, nofollow');
  c.header('Cache-Control', 'no-store');

  const accept = c.req.header('accept') ?? '';
  const wantsJson =
    c.req.query('format') === 'json' ||
    (accept.includes('application/json') && !accept.includes('text/html'));
  if (wantsJson) {
    c.header('Access-Control-Allow-Origin', c.get('config').siteUrl);
  }

  const [record] = code
    ? await c
        .get('db')
        .select()
        .from(dataDeletionRequests)
        .where(eq(dataDeletionRequests.code, code))
        .limit(1)
    : [];

  if (!record) {
    if (wantsJson) {
      return c.json(
        {
          status: 'not_found',
          confirmation_code: code || null,
          message: 'No data deletion request was found for this confirmation code.',
        },
        404,
      );
    }
    return c.html(
      `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Data Deletion Status | SprintDM</title>
<style>${LEGAL_SHELL_STYLE}</style></head>
<body>
<nav class="nav"><a href="${escapeLegalHtml(siteUrl)}">SprintDM Home</a><a href="${escapeLegalHtml(siteUrl)}/privacy">Privacy Policy</a></nav>
<h1>Deletion Request Not Found</h1>
<div class="box">
  <p><strong>Status:</strong> Not found</p>
  <p>No Instagram data deletion request matches the confirmation code provided. If you disconnected your account directly inside SprintDM or need help verifying deletion, contact <a href="mailto:support@sprintdm.site">support@sprintdm.site</a>.</p>
</div>
</body></html>`,
      404,
    );
  }

  const completedLabel = record.completedAt
    ? new Date(record.completedAt).toISOString()
    : null;
  if (wantsJson) {
    return c.json({
      status: record.status,
      confirmation_code: record.code,
      accounts_deleted: record.accountsDeleted,
      completed_at: completedLabel,
      message:
        record.status === 'completed'
          ? 'All Instagram tokens and account data have been deleted.'
          : 'Your data deletion request is being processed.',
    });
  }

  return c.html(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Data Deletion Status | SprintDM</title>
<style>${LEGAL_SHELL_STYLE}</style></head>
<body>
<nav class="nav"><a href="${escapeLegalHtml(siteUrl)}">SprintDM Home</a><a href="${escapeLegalHtml(siteUrl)}/privacy">Privacy Policy</a></nav>
<h1>Instagram Data Deletion ${record.status === 'completed' ? 'Completed' : 'In Progress'}</h1>
<div class="box">
  <p><strong>Status:</strong> ${record.status === 'completed' ? 'Completed' : 'Pending'}</p>
  <p><strong>Confirmation code:</strong> <code>${escapeLegalHtml(record.code)}</code></p>
  ${completedLabel ? `<p><strong>Completed at:</strong> <code>${escapeLegalHtml(completedLabel)}</code></p>` : ''}
  <p>All Instagram access tokens, automation rules, scheduled posts and media, Link-in-Bio settings, analytics, and activity logs associated with the request have been removed.</p>
  <p>Questions? Contact <a href="mailto:support@sprintdm.site">support@sprintdm.site</a>.</p>
</div>
</body></html>`);
});
