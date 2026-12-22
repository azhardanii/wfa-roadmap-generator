// Applies every SQL file in supabase/migrations (in name order) to the database
// in DIRECT_URL. Usage: npm run db:migrate
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { loadEnv } from 'vite';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const env = loadEnv('development', root, '');
const url = env.DIRECT_URL;

if (!url) {
  console.error('DIRECT_URL belum diisi di .env');
  process.exit(1);
}

const dir = join(root, 'supabase', 'migrations');
const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
const sql = postgres(url, { ssl: 'require', max: 1, onnotice: () => {} });

try {
  for (const file of files) {
    process.stdout.write(`Menjalankan ${file} ... `);
    await sql.unsafe(readFileSync(join(dir, file), 'utf8'));
    console.log('ok');
  }
} catch (err) {
  console.log('gagal');
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}
