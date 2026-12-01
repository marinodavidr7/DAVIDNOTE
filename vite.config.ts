import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

function pistolaLocalBridgePlugin() {
  const rooms = new Map<string, Array<{ id: string; msg: any; time: number }>>();

  const attachMiddlewares = (middlewares: any) => {
    middlewares.use('/api/pistola/send', (req: any, res: any) => {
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

    middlewares.use('/api/pistola/poll', (req: any, res: any) => {
      const parsed = new URL(req.url, 'http://localhost');
      const code = parsed.searchParams.get('code');
      const since = Number(parsed.searchParams.get('since') || 0);
      const q = (code && rooms.get(code)) || [];
      const messages = q.filter((m) => m.time > since).map((m) => m.msg);
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.end(JSON.stringify({ messages, now: Date.now() }));
    });

    middlewares.use('/api/colm-ia/chat', async (req: any, res: any) => {
      if (req.method === 'OPTIONS') {
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
        res.statusCode = 204;
        res.end();
        return;
      }

      if (req.method === 'POST') {
        let body = '';
        req.on('data', (chunk: any) => (body += chunk));
        req.on('end', async () => {
          try {
            const data = JSON.parse(body || '{}');
            const rawEnvKey = (process.env.OPENROUTER_API_KEY || '')
              .replace(/^["'\s]+|["'\s]+$/g, '')
              .trim();
            const apiKey = rawEnvKey;
            const messages = Array.isArray(data.messages) ? data.messages : [];
            const requestedModel =
              typeof data.model === 'string' &&
              data.model.trim() &&
              !data.model.includes('liquid/lfm-2.5-2.6b')
                ? data.model.trim()
                : null;

            const candidateModels = Array.from(
              new Set(
                [
                  requestedModel,
                  process.env.OPENROUTER_MODEL,
                  'baidu/ernie-5.5-flash-preview:free',
                  'cohere/north-mini-code:free',
                  'google/gemma-4-26b-a4b-it:free',
                  'google/gemma-4-31b-it:free',
                ].filter((m): m is string => Boolean(m && m.trim()))
              )
            );

            let lastStatus = 502;
            let lastBody = JSON.stringify({ error: 'No hubo respuesta de modelos IA' });

            for (const model of candidateModels) {
              const controller = new AbortController();
              const timeoutId = setTimeout(() => controller.abort(), 14000);
              try {
                const payload: Record<string, any> = {
                  model,
                  messages,
                  temperature: typeof data.temperature === 'number' ? data.temperature : 0.35,
                  max_tokens: typeof data.max_tokens === 'number' ? data.max_tokens : 900,
                };
                if (data.tools && Array.isArray(data.tools) && data.tools.length > 0) {
                  payload.tools = data.tools;
                  if (data.tool_choice) payload.tool_choice = data.tool_choice;
                }

                const openRouterResp = await fetch('https://openrouter.ai/api/v1/chat/completions', {
                  method: 'POST',
                  headers: {
                    Authorization: `Bearer ${apiKey}`,
                    'Content-Type': 'application/json',
                    'HTTP-Referer': 'https://colmapp.app',
                    'X-OpenRouter-Title': 'COLM IA - Analisis del Negocio',
                  },
                  body: JSON.stringify(payload),
                  signal: controller.signal,
                });
                clearTimeout(timeoutId);

                const resultText = await openRouterResp.text();
                lastStatus = openRouterResp.status;
                lastBody = resultText;

                if (openRouterResp.ok) {
                  try {
                    const parsed = JSON.parse(resultText);
                    const msg = parsed?.choices?.[0]?.message;
                    const hasContent = typeof msg?.content === 'string' && msg.content.trim().length > 0;
                    const hasTools = Array.isArray(msg?.tool_calls) && msg.tool_calls.length > 0;
                    if (hasContent || hasTools) {
                      res.setHeader('Content-Type', 'application/json');
                      res.setHeader('Access-Control-Allow-Origin', '*');
                      res.statusCode = 200;
                      res.end(resultText);
                      return;
                    }
                  } catch {}
                }
              } catch (err: any) {
                clearTimeout(timeoutId);
                lastBody = JSON.stringify({ error: err?.message || 'Timeout conectando a OpenRouter' });
              }
            }

            res.setHeader('Content-Type', 'application/json');
            res.setHeader('Access-Control-Allow-Origin', '*');
            res.statusCode = lastStatus;
            res.end(lastBody);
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
  };

  return {
    name: 'pistola-local-bridge',
    configureServer(server: any) {
      attachMiddlewares(server.middlewares);
    },
    configurePreviewServer(server: any) {
      attachMiddlewares(server.middlewares);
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
        injectRegister: false,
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
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          cleanupOutdatedCaches: true,
          skipWaiting: true,
          clientsClaim: true,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2,wasm}'],
          globIgnores: [
            'assets/aistudio/**',
            'assets/products/**',
            'assets/pdf-vendor-*.js',
            'assets/excel-vendor-*.js',
            'assets/firebase-vendor-*.js',
            'assets/html2canvas-*.js',
          ],
          runtimeCaching: [
            {
              urlPattern: /\/assets\/products\/.*\.(?:png|jpg|jpeg|webp|svg)$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'colmapp-product-images',
                expiration: {
                  maxEntries: 120,
                  maxAgeSeconds: 30 * 24 * 60 * 60,
                },
              },
            },
            {
              urlPattern: /\/assets\/.*\.js$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'colmapp-lazy-chunks',
                expiration: {
                  maxEntries: 80,
                  maxAgeSeconds: 30 * 24 * 60 * 60,
                },
              },
            },
          ],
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
      dedupe: ['react', 'react-dom', 'react-is'],
    },
    build: {
      rolldownOptions: {
        output: {
          manualChunks(id: string) {
            if (!id.includes('node_modules')) return undefined;
            if (
              id.includes('/node_modules/react/') ||
              id.includes('/node_modules/react-dom/') ||
              id.includes('/node_modules/react-is/') ||
              id.includes('/node_modules/scheduler/')
            ) {
              return 'react-vendor';
            }
            if (id.includes('/node_modules/@supabase/')) {
              return 'supabase-vendor';
            }
            if (id.includes('/node_modules/recharts/') || id.includes('/node_modules/d3-')) {
              return 'charts-vendor';
            }
            if (id.includes('/node_modules/jspdf')) {
              return 'pdf-vendor';
            }
            if (id.includes('/node_modules/xlsx/')) {
              return 'excel-vendor';
            }
            if (id.includes('/node_modules/firebase/') || id.includes('/node_modules/@firebase/')) {
              return 'firebase-vendor';
            }
            return undefined;
          },
        },
      },
    },
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'react-is',
        'lucide-react',
        'boopface',
        '@supabase/supabase-js',
        '@capacitor/core',
        '@capacitor/app',
      ],
    },
    server: {
      allowedHosts: true,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    preview: {
      allowedHosts: true,
    },
  };
});
