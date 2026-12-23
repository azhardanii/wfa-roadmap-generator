import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { sentryVitePlugin } from '@sentry/vite-plugin';
import { handleNodeApi } from './server/nodeAdapter.js';
import { securityHeaders } from './server/security.js';

function apiPlugin(env) {
  const middleware = (req, res, next) => {
    handleNodeApi(req, res, env)
      .then((handled) => {
        if (!handled) next();
      })
      .catch((err) => {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ error: err?.message || 'Server error' }));
      });
  };

  return {
    name: 'ara-api',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        for (const [k, v] of Object.entries(securityHeaders(env))) {
          if (k !== 'Strict-Transport-Security') res.setHeader(k, v);
        }
        next();
      });
      server.middlewares.use(middleware);
    }
  };
}

function staticHeadersPlugin(env) {
  return {
    name: 'ara-static-headers',
    apply: 'build',
    closeBundle() {
      const lines = Object.entries(securityHeaders(env)).map(([k, v]) => `  ${k}: ${v}`);
      const body = ['/*', ...lines, '', '/assets/*', '  Cache-Control: public, max-age=31536000, immutable', '', '/sw.js', '  Cache-Control: no-cache', ''].join(String.fromCharCode(10));
      writeFileSync(resolve('dist/_headers'), body);
    }
  };
}

function appVersion(env) {
  const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
  let sha = env.WORKERS_CI_COMMIT_SHA || env.CF_PAGES_COMMIT_SHA || env.GITHUB_SHA || '';
  if (!sha) {
    try {
      sha = execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    } catch {
      sha = '';
    }
  }
  return sha ? `${pkg.version}+${sha.slice(0, 7)}` : pkg.version;
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const version = appVersion(env);
  const uploadMaps = Boolean(env.SENTRY_AUTH_TOKEN && env.SENTRY_ORG && env.SENTRY_PROJECT);

  return {
    plugins: [
      react(),
      apiPlugin(env),
      staticHeadersPlugin(env),
      ...(uploadMaps
        ? [
            sentryVitePlugin({
              org: env.SENTRY_ORG,
              project: env.SENTRY_PROJECT,
              authToken: env.SENTRY_AUTH_TOKEN,
              release: { name: version },
              sourcemaps: { filesToDeleteAfterUpload: ['./dist/**/*.map'] },
              telemetry: false
            })
          ]
        : [])
    ],
    define: {
      __ARA_SUPABASE_URL__: JSON.stringify(env.SUPABASE_URL || ''),
      __ARA_SUPABASE_PUBLISHABLE_KEY__: JSON.stringify(env.SUPABASE_PUBLISHABLE_KEY || ''),
      __ARA_VERSION__: JSON.stringify(version),
      __ARA_E2E__: JSON.stringify(env.VITE_E2E === '1')
    },
    build: {
      sourcemap: uploadMaps ? 'hidden' : false,
      rollupOptions: {
        output: {
          manualChunks: {
            react: ['react', 'react-dom'],
            supabase: ['@supabase/supabase-js']
          }
        }
      }
    },
    server: {
      port: 5173,
      host: true
    }
  };
});
