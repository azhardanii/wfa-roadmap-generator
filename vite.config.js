import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { handleGeminiHttp } from './server/geminiHandler.js';

function geminiProxyPlugin(env) {
  const middleware = (req, res, next) => {
    const pathname = (req.url || '').split('?')[0];
    if (pathname === '/api/gemini') {
      handleGeminiHttp(req, res, env);
      return;
    }
    next();
  };

  return {
    name: 'jalur-gemini-proxy',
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
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [react(), geminiProxyPlugin(env)],
    server: {
      port: 5173,
      host: true
    }
  };
});
