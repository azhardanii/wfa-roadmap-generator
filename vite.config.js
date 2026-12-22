import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { handleNodeApi } from './server/nodeAdapter.js';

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
      server.middlewares.use(middleware);
    }
  };
}

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  // '' prefix = every variable from .env and the process environment (server use only).
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [react(), apiPlugin(env)],
    // Only these public values are baked into the browser bundle. Never add a secret here.
    define: {
      __ARA_SUPABASE_URL__: JSON.stringify(env.SUPABASE_URL || ''),
      __ARA_SUPABASE_PUBLISHABLE_KEY__: JSON.stringify(env.SUPABASE_PUBLISHABLE_KEY || ''),
      __ARA_UPGRADE_URL__: JSON.stringify(env.LYNK_STORE_URL || '')
    },
    server: {
      port: 5173,
      host: true
    }
  };
});
