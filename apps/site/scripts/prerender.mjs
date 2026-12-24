import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(__dirname, '..');
const clientDir = join(rootDir, 'dist-client');
const serverDir = join(rootDir, 'dist-server');
const outDir = join(rootDir, 'dist');

const SITE_URL = 'https://sprintdm.site';

async function main() {
  const templatePath = join(clientDir, 'index.html');
  if (!existsSync(templatePath)) {
    throw new Error(`Missing client build template at ${templatePath}`);
  }
  const template = readFileSync(templatePath, 'utf8');

  const serverEntryUrl = pathToFileURL(join(serverDir, 'entry-server.js')).href;
  const { PUBLIC_ROUTES, renderRoute } = await import(serverEntryUrl);

  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });

  // Copy compiled client assets and static files into final dist/
  cpSync(clientDir, outDir, { recursive: true });

  for (const route of PUBLIC_ROUTES) {
    const { appHtml, headHtml } = renderRoute(route.path);
    const pageHtml = template
      .replace('<!--SEO_HEAD-->', headHtml)
      .replace('<!--APP_HTML-->', appHtml);

    const targetPath =
      route.path === '/'
        ? join(outDir, 'index.html')
        : join(outDir, route.path.replace(/^\//, ''), 'index.html');
    mkdirSync(dirname(targetPath), { recursive: true });
    writeFileSync(targetPath, pageHtml, 'utf8');
  }

  // Generate branded 404.html for Cloudflare Pages
  const notFound = renderRoute('/404');
  const notFoundHtml = template
    .replace('<!--SEO_HEAD-->', notFound.headHtml)
    .replace('<!--APP_HTML-->', notFound.appHtml);
  writeFileSync(join(outDir, '404.html'), notFoundHtml, 'utf8');

  // Generate noindex /deletion-status page (excluded from sitemap.xml)
  const deletion = renderRoute('/deletion-status');
  const deletionHtml = template
    .replace('<!--SEO_HEAD-->', deletion.headHtml)
    .replace('<!--APP_HTML-->', deletion.appHtml);
  mkdirSync(join(outDir, 'deletion-status'), { recursive: true });
  writeFileSync(join(outDir, 'deletion-status', 'index.html'), deletionHtml, 'utf8');

  // Generate robots.txt
  const robotsTxt = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /deletion-status',
    'Disallow: /u/*/click/',
    'Disallow: /@*/click/',
    '',
    `Sitemap: ${SITE_URL}/sitemap.xml`,
    '',
  ].join('\n');
  writeFileSync(join(outDir, 'robots.txt'), robotsTxt, 'utf8');

  // Generate sitemap.xml for all canonical public pages
  const today = new Date().toISOString().slice(0, 10);
  const urlEntries = PUBLIC_ROUTES.map((route) => {
    const loc = `${SITE_URL}${route.path === '/' ? '/' : route.path}`;
    return [
      '  <url>',
      `    <loc>${loc}</loc>`,
      `    <lastmod>${today}</lastmod>`,
      `    <changefreq>${route.changefreq}</changefreq>`,
      `    <priority>${route.priority}</priority>`,
      '  </url>',
    ].join('\n');
  }).join('\n');

  const sitemapXml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    urlEntries,
    '</urlset>',
    '',
  ].join('\n');
  writeFileSync(join(outDir, 'sitemap.xml'), sitemapXml, 'utf8');

  rmSync(clientDir, { recursive: true, force: true });
  rmSync(serverDir, { recursive: true, force: true });

  console.log(
    `Pre-rendered ${PUBLIC_ROUTES.length} SEO routes + 404.html + robots.txt + sitemap.xml to ${outDir}`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
