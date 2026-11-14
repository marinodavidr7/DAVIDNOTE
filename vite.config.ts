import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

function pistolaLocalBridgePlugin() {
  const rooms = new Map<string, Array<{ id: string; msg: any; time: number }>>();

  return {
    name: 'pistola-local-bridge',
    configureServer(server: any) {
      server.middlewares.use('/api/pistola/send', (req: any, res: any) => {
        if (req.method === 'POST') {
          let body = '';
          req.on('data', (chunk: any) => (body += chunk));
          req.on('end', () => {
            try {
              const data = JSON.parse(body);
              const code = data.pairingCode;
              if (code) {
                if (!rooms.has(code)) rooms.set(code, []);
                const q = rooms.get(code)!;
                q.push({ id: Math.random().toString(36), msg: data, time: Date.now() });
                if (q.length > 80) q.shift();
              }
              res.setHeader('Content-Type', 'application/json');
              res.setHeader('Access-Control-Allow-Origin', '*');
              res.end(JSON.stringify({ ok: true }));
            } catch {
              res.statusCode = 400;
              res.end('invalid');
            }
          });
          return;
        }
        res.statusCode = 405;
        res.end();
      });

      server.middlewares.use('/api/pistola/poll', (req: any, res: any) => {
        const parsed = new URL(req.url, 'http://localhost');
        const code = parsed.searchParams.get('code');
        const since = Number(parsed.searchParams.get('since') || 0);
        const q = (code && rooms.get(code)) || [];
        const messages = q.filter((m) => m.time > since).map((m) => m.msg);
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.end(JSON.stringify({ messages, now: Date.now() }));
      });

      server.middlewares.use('/api/colm-ia/chat', async (req: any, res: any) => {
        if (req.method === 'POST') {
          let body = '';
          req.on('data', (chunk: any) => (body += chunk));
          req.on('end', async () => {
            try {
              const data = JSON.parse(body || '{}');
              const apiKey = process.env.OPENROUTER_API_KEY || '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';
              const model = data.model || process.env.OPENROUTER_MODEL || 'liquid/lfm-2.5-2.6b:free';
              const messages = data.messages || [];

              const controller = new AbortController();
              const timeoutId = setTimeout(() => controller.abort(), 10000);

              const openRouterResp = await fetch('https://openrouter.ai/api/v1/chat/completions', {
                method: 'POST',
                headers: {
                  'Authorization': `Bearer ${apiKey.trim()}`,
                  'Content-Type': 'application/json',
                  'HTTP-Referer': 'https://colmapp.app',
                  'X-OpenRouter-Title': 'COLM IA - Analisis del Negocio'
                },
                body: JSON.stringify({
                  model,
                  messages,
                  temperature: 0.2,
                  max_tokens: 450,
                  ...(data.tools && Array.isArray(data.tools) ? { tools: data.tools } : {}),
                  ...(data.tool_choice ? { tool_choice: data.tool_choice } : {})
                }),
                signal: controller.signal
              });
              clearTimeout(timeoutId);

              const resultText = await openRouterResp.text();
              res.setHeader('Content-Type', 'application/json');
              res.setHeader('Access-Control-Allow-Origin', '*');
              res.statusCode = openRouterResp.status;
              res.end(resultText);
            } catch (err: any) {
              res.setHeader('Content-Type', 'application/json');
              res.setHeader('Access-Control-Allow-Origin', '*');
              res.statusCode = 500;
              res.end(JSON.stringify({ error: err?.message || 'Error al conectar con OpenRouter' }));
            }
          });
          return;
        }
        res.statusCode = 405;
        res.end();
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  // Build nativa (Capacitor/Android): se desactiva PWA/Service Worker.
  // Usa `npm run build:native` (--mode capacitor) o CAPACITOR=1.
  const isNative = mode === 'capacitor' || process.env.CAPACITOR === '1';
  return {
    plugins: [
      pistolaLocalBridgePlugin(),
      react(),
      tailwindcss(),
      ...(isNative ? [] : [VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'icon.svg', 'og-image.png'],
        manifest: {
          id: '/',
          name: 'Colmapp',
          short_name: 'Colmapp',
          description: 'Colmapp - Control de fiados, clientes y abonos.',
          theme_color: '#1e40af',
          background_color: '#0f172a',
          display: 'standalone',
          orientation: 'portrait',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
          cleanupOutdatedCaches: true,
          skipWaiting: true,
          clientsClaim: true,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          importScripts: ['/sw-push-handler.js'],
        },
        devOptions: {
          enabled: false,
        },
      })]),
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname || '.', '.'),
      },
      dedupe: ['react', 'react-dom'],
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
