# AGENTS.md

Colmapp v2.2: PWA offline-first (Vite + React 19 + TypeScript) para gestionar *fiados*, abonos y clientes de colmados. La UI y los identificadores de código están en español. El nombre de la app es Colmapp.

## Comandos

- `npm run dev` — servidor de Vite en el puerto 3000, host `0.0.0.0`.
- `npm run build` — `vite build` (el service worker de la PWA se emite en `dist/`).
- `npm run lint` — `tsc --noEmit`. Es la verificación estática; no hay ESLint ni suite de tests.
- `npm run clean` — limpieza de artefactos generados `dist/`.
- Git está inicializado en el repositorio con ramas y tags de respaldo.

## Arquitectura

- `src/App.tsx` (~6.800 líneas) es una app SPA de cliente: no hay librería de rutas externas. La navegación es una unión de strings `AppView` + `useState`; las vistas admin/cliente cambian según `currentView`. Agrega pantallas extendiendo `AppView` y una rama de render.
- `src/services/storeService.ts` exporta el singleton `store`. Persiste el estado en `localStorage` con parseo seguro y tolerante a fallos (`safeParse`). Maneja colas de mutaciones offline idempotentes con UUIDs (`crypto.randomUUID()`).
- Seguridad y Base de datos:
  - Supabase vía `src/lib/supabaseClient.ts`, `src/services/supabaseAuthService.ts` y `src/services/supabaseSyncService.ts`.
  - La autenticación del personal es estricta con Supabase Auth (sin backdoors locales ni contraseñas fijas).
  - Los scripts de esquema y migraciones residen en `database/` (fuera de `public/` para evitar exposición pública). RLS estricta para roles authenticated.
  - Sincronización offline con cola persistente y respeto al trigger nativo de Postgres `aplicar_saldo_movimiento`.
- PWA: `vite-plugin-pwa` con `autoUpdate`; iconografía 100% offline mediante `lucide-react`.

## Convenciones y trampas

- El alias `@` apunta a la RAÍZ del repo (tanto en `vite.config.ts` como en `tsconfig.json`), no a `src/`. Usa `@/src/...`.
- Los imports incluyen extensiones `.ts`/`.tsx` (`allowImportingTsExtensions`); `noEmit` está activado.
- `DISABLE_HMR=true` desactiva el HMR/file-watching de Vite (modo agente de AI Studio). No elimines ese manejo.
- `.env` está en gitignore; `.env.example` está versionado. No hagas commit de `.env`.
