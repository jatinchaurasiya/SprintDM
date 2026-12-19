import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const siteSrc = resolve(__dirname, '../src');
const webSrc = resolve(__dirname, '../../web/src');

const FORBIDDEN = [
  { name: 'Cloudflare', re: /\bcloudflare\b/i },
  { name: 'R2 storage', re: /\br2\b/i },
  { name: 'D1 database', re: /\bd1\b/i },
  { name: 'Wrangler', re: /\bwrangler\b/i },
  { name: 'Presigned URL leak', re: /\bpresigned\b/i },
  { name: 'Graph API version leak', re: /\bv21\.0\b/i },
];

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) {
      if (name === 'themes') continue;
      out.push(...walk(full));
    } else if (/\.(ts|tsx|js|jsx|css|html)$/.test(name)) {
      out.push(full);
    }
  }
  return out;
}

const files = [...walk(siteSrc), ...walk(webSrc)];
const hits = [];
for (const file of files) {
  const lines = readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, idx) => {
    if (/^\s*import\s/.test(line)) return;
    for (const rule of FORBIDDEN) {
      if (rule.re.test(line)) {
        hits.push(`${file}:${idx + 1} [${rule.name}] ${line.trim()}`);
      }
    }
  });
}

if (hits.length > 0) {
  console.error('Infra/stack leak check FAILED:');
  for (const h of hits) console.error('  ', h);
  process.exit(1);
}
console.log(`Zero Cloudflare/infra leak check passed across ${files.length} source files.`);
