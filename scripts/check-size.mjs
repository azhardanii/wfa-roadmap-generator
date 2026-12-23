import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

const INITIAL_JS_LIMIT_KB = 230;
const CHUNK_LIMIT_KB = 120;
const CSS_LIMIT_KB = 25;
const EXEMPT = [/^html2canvas/, /^supabase-/];

const dist = 'dist';
const gz = (file) => gzipSync(readFileSync(join(dist, file))).length / 1024;
const html = readFileSync(join(dist, 'index.html'), 'utf8');
const initial = [...html.matchAll(/(?:src|href)="\/(assets\/[^"]+\.js)"/g)].map((m) => m[1]);
const css = [...html.matchAll(/href="\/(assets\/[^"]+\.css)"/g)].map((m) => m[1]);

const problems = [];
const initialKb = initial.reduce((n, f) => n + gz(f), 0);
const cssKb = css.reduce((n, f) => n + gz(f), 0);
console.log(`JS awal: ${initialKb.toFixed(1)} KB gzip (batas ${INITIAL_JS_LIMIT_KB}) dari ${initial.length} file`);
console.log(`CSS: ${cssKb.toFixed(1)} KB gzip (batas ${CSS_LIMIT_KB})`);
if (initialKb > INITIAL_JS_LIMIT_KB) problems.push(`JS awal ${initialKb.toFixed(1)} KB melewati ${INITIAL_JS_LIMIT_KB} KB`);
if (cssKb > CSS_LIMIT_KB) problems.push(`CSS ${cssKb.toFixed(1)} KB melewati ${CSS_LIMIT_KB} KB`);

for (const name of readdirSync(join(dist, 'assets')).filter((f) => f.endsWith('.js'))) {
  const kb = gz(join('assets', name));
  const isInitialEntry = initial.includes(`assets/${name}`) && /^index-/.test(name);
  if (!isInitialEntry && !EXEMPT.some((re) => re.test(name)) && kb > CHUNK_LIMIT_KB) problems.push(`${name} ${kb.toFixed(1)} KB melewati ${CHUNK_LIMIT_KB} KB per chunk`);
}

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log('Ukuran bundle aman.');
