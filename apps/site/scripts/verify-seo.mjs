import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const distDir = resolve(__dirname, '../dist');

const EXPECTED_ROUTES = [
  '/',
  '/pricing',
  '/features',
  '/features/comment-to-dm',
  '/features/story-replies',
  '/features/follow-gate',
  '/features/scheduler',
  '/features/link-in-bio',
  '/privacy',
  '/terms',
];

assert.ok(existsSync(distDir), 'apps/site/dist must exist (run build first)');

const titles = new Set();
const descriptions = new Set();

for (const route of EXPECTED_ROUTES) {
  const filePath =
    route === '/'
      ? join(distDir, 'index.html')
      : join(distDir, route.replace(/^\//, ''), 'index.html');
  assert.ok(existsSync(filePath), `Missing pre-rendered HTML for ${route}`);

  const html = readFileSync(filePath, 'utf8');
  assert.ok(!html.includes('<!--SEO_HEAD-->'), `${route}: unresolved SEO_HEAD`);
  assert.ok(!html.includes('<!--APP_HTML-->'), `${route}: unresolved APP_HTML`);
  assert.ok(html.includes('<h1'), `${route}: missing semantic <h1>`);
  assert.ok(html.includes('<main'), `${route}: missing <main> landmark`);

  const expectedCanonical = `https://sprintdm.site${route === '/' ? '/' : route}`;
  assert.ok(
    html.includes(`<link rel="canonical" href="${expectedCanonical}" />`),
    `${route}: missing canonical ${expectedCanonical}`,
  );
  assert.ok(
    html.includes('<meta name="robots" content="index, follow" />'),
    `${route}: missing index, follow meta`,
  );
  assert.ok(
    html.includes('<meta property="og:image" content="https://sprintdm.site/og-image.png" />'),
    `${route}: missing og:image`,
  );
  assert.ok(
    html.includes('<script type="application/ld+json">'),
    `${route}: missing JSON-LD structured data`,
  );

  const titleMatch = html.match(/<title>([^<]+)<\/title>/);
  assert.ok(titleMatch?.[1], `${route}: missing <title>`);
  assert.ok(!titles.has(titleMatch[1]), `${route}: duplicate <title> "${titleMatch[1]}"`);
  titles.add(titleMatch[1]);

  const descMatch = html.match(/<meta name="description" content="([^"]+)"/);
  assert.ok(descMatch?.[1], `${route}: missing description`);
  assert.ok(!descriptions.has(descMatch[1]), `${route}: duplicate description on ${route}`);
  descriptions.add(descMatch[1]);
}

const notFoundPath = join(distDir, '404.html');
assert.ok(existsSync(notFoundPath), 'Missing 404.html');
const notFoundHtml = readFileSync(notFoundPath, 'utf8');
assert.ok(
  notFoundHtml.includes('<meta name="robots" content="noindex, nofollow" />'),
  '404.html must include noindex, nofollow',
);

const robotsTxt = readFileSync(join(distDir, 'robots.txt'), 'utf8');
assert.ok(robotsTxt.includes('Sitemap: https://sprintdm.site/sitemap.xml'));
assert.ok(robotsTxt.includes('Disallow: /deletion-status'));

const sitemapXml = readFileSync(join(distDir, 'sitemap.xml'), 'utf8');
for (const route of EXPECTED_ROUTES) {
  const loc = `<loc>https://sprintdm.site${route === '/' ? '/' : route}</loc>`;
  assert.ok(sitemapXml.includes(loc), `sitemap.xml missing ${loc}`);
}

assert.ok(existsSync(join(distDir, 'og-image.png')), 'Missing og-image.png');
console.log(`SEO verification passed for all ${EXPECTED_ROUTES.length} routes + 404 + robots.txt + sitemap.xml.`);
