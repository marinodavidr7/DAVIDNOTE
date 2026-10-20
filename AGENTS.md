# AGENTS.md

Súper Colmado DAVID: PWA offline-first (Vite + React 19 + TypeScript) para gestionar *fiados*, abonos y clientes de un colmado dominicano. La UI y los identificadores de código están en español.

## Comandos

- `npm run dev` — servidor de Vite en el puerto 3000, host `0.0.0.0`.
- `npm run build` — `vite build` (el service worker de la PWA se emite en `dist/`).
- `npm run lint` — `tsc --noEmit`. Es la ÚNICA verificación estática; no hay ESLint ni suite de tests.
- `npm run clean` usa `rm -rf` y falla en PowerShell; borra `dist/` y `server.js` manualmente.
- `bun.lock` está versionado (el README dice npm). Ambas toolchains funcionan; no cambies de lockfile a la ligera.

## Arquitectura

- `src/App.tsx` (~5.900 líneas) es una app monolítica de cliente: no hay librería de rutas. La navegación es una única unión de strings `AppView` + `useState`; las vistas admin/cliente cambian según `currentView`. Agrega pantallas extendiendo `AppView` y una rama de render.
- `src/services/storeService.ts` exporta el singleton `store`. Persiste todo en `localStorage` bajo `colmado_david_*` y mantiene tres espacios aislados: real, demo (`admin@demo.com` / clientes `admin@demo.com`) y una sesión oculta de desarrollador. Los datos semilla y las claves de migración (`..._migration_v5_claribel_demo`) están embebidos aquí — ten cuidado al editarlo.
- Dos backends independientes, ambos opcionales:
  - Supabase vía `src/lib/supabaseClient.ts` + `src/services/supabaseSyncService.ts`. La URL y la anon key tienen fallbacks hardcodeados; el esquema es `supabase_schema.sql` (duplicado idéntico en `public/` — manténlos sincronizados).
  - Web App de Google Apps Script vía `store.callRemoteApi(...)` más una cola offline (`queueOfflineAction`/`syncOfflineQueue`) que se vacía en `online` y cada 30s.
- PWA: `vite-plugin-pwa` con `autoUpdate`; `public/sw-push-handler.js` se importa en el SW. `src/main.tsx` desregistra los service workers en dev; `devOptions` de la PWA está desactivado.

## Convenciones y trampas

- El alias `@` apunta a la RAÍZ del repo (tanto en `vite.config.ts` como en `tsconfig.json`), no a `src/`. Usa `@/src/...`.
- Los imports incluyen extensiones `.ts`/`.tsx` (`allowImportingTsExtensions`); `noEmit` está activado.
- `DISABLE_HMR=true` desactiva el HMR/file-watching de Vite (modo agente de AI Studio). No elimines ese manejo.
- `package.json` lista `@google/genai`, `express` y `firebase`, y `metadata.json` afirma Gemini del lado servidor, pero `src/` no contiene código de servidor ni llamadas a Gemini — la app es totalmente de cliente. Ignora las referencias a `server.js`.
- `.env` está en gitignore; `.env.example` está versionado con las claves de Supabase del proyecto. No hagas commit de `.env`.
- El árbol de trabajo suele cargar mucho WIP sin commitear (muchos `src/components/*` sin trackear/modificados). Revisa `git status` antes de asumir que un archivo es la versión commiteada.
