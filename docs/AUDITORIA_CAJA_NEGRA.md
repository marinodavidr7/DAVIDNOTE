# Auditoría de caja negra — colmapp.cloud.run

Fecha: 31/10/2026 · Alcance: solo lectura (ningún intento de acceso autenticado, ninguna escritura en datos).
Método: descarga de HTML/assets públicos, cabeceras HTTP, pruebas anónimas contra la API de Supabase y el endpoint de Google Apps Script.

## Resumen

La capa de datos (Supabase + RLS) está bien cerrada. El riesgo real que queda está en el **build desplegado**, que es anterior a los parches locales y aún lleva credenciales del superusuario dentro del JavaScript público, y en la superficie de Google Apps Script.

## Hallazgos

### CN-01 · Credenciales del superusuario en el bundle (Alto)
`assets/storeService-C4TTAj0q.js` y `assets/index-C7-lQvuz.js` contienen en texto plano:
- email `marinodavidr06@de.com`, `password` `4021`, UUID `adce807a-6a87-48b2-bad2-95b5ff17af7c`, rol `Desarrollador`.
- `index-C7-lQvuz.js` eleva a `Desarrollador` cualquier sesión guardada en `localStorage.colmado_current_admin_user` cuyo `email` coincida con ese valor.

Cualquier visitante puede extraerlo con «Ver código fuente» y entrar como Desarrollador. Impacto: acceso total a clientes, movimientos y ajustes.

### CN-02 · El deploy está desactualizado (Alto)
El sitio sirve `index-C7-lQvuz.js`; el build local actual es `index-Bwi6njc2.js`. El bundle desplegado todavía incluye `validarPinPortalAlternativo` (lectura anónima de `clientes`), el guardado del PIN en `localStorage` y el fallback de credenciales de Supabase. Los parches de esta sesión **no están publicados**.

### CN-03 · Google Apps Script expuesto sin autenticación (Medio-Alto)
`script.google.com/macros/s/AKfycbwpFNZz5oxhwUHrrckxQl-ytnUFmr3FK6ABq_QiZ1JQr48LkaiBr-pLVi_PJj0a8Hu9/exec`
responde `200` y sirve la app «Super Colmado David» a cualquiera. No muestra datos sin pasar su login propio, pero es superficie de fuerza bruta contra la hoja y expone el endpoint en el bundle junto al ID de la hoja (`1Jj7sEsDccarKgC55yMHFrF7ilsO33z2-3asxzRZTiJE`). La hoja **no** es pública (export y gviz → `401`).

### CN-04 · Registro público abierto en Supabase Auth (Medio)
`GET /auth/v1/settings` devuelve `disable_signup: false` con proveedor `email` y confirmación obligatoria. Cualquiera puede crearse una cuenta. Solo es explotable si alguna política RLS concede lectura a `authenticated` en general en vez de al rol admin; hoy `anon` recibe `401` en todas las tablas privadas.

### CN-05 · `package.json` servido públicamente (Medio)
`/package.json` → `200 application/json` (1.750 bytes) con el árbol de dependencias y versiones exactas. Facilita atacar vulnerabilidades conocidas.

### CN-06 · Sin cabeceras de seguridad (Medio)
La respuesta no incluye `Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` ni `X-Frame-Options`/`frame-ancestors`. La app es embebible en un iframe (clickjacking) y el navegador no limita orígenes de scripts.

### CN-07 · Menores
- `manifest.webmanifest` se sirve como `application/octet-stream` (puede impedir la instalación de la PWA en algunos navegadores).
- `content-type: text/html` sin `charset=utf-8`; los acentos de las `meta` se ven corruptos en clientes que ignoran el `<meta charset>`.
- Cookie `GAESA` (Google Frontend) sin `Secure`, `HttpOnly` ni `SameSite`.
- `robots.txt` y `/.well-known/security.txt` → `404`.
- Cualquier ruta inexistente devuelve `200` con el `index.html` (soft-404).
- `http://` redirige a `https://` con `302` (correcto).
- No hay `source maps` publicados (correcto).

## Controles verificados que están bien

| Prueba | Resultado |
|---|---|
| `clientes`, `movimientos`, `autorizados`, `usuarios`, `cuentas`, `auditoria_logs`, `pin_intentos` con anon key | `401` (42501) |
| `datos_colmado` (público por diseño) | `200` |
| Hoja de Google Sheets por export/gviz | `401` |
| RPC `portal_consultar_cliente` con datos falsos | `200 []` |
| RPC `portal_dashboard` (pendiente de desplegar el SQL) | `404` PGRST202 |
| Service worker | solo precache de assets, no cachea `/rest/v1` ni `/auth/v1` |
| Source maps | `404` |

## Prioridad de corrección

1. Publicar el build actual (resuelve CN-01 y CN-02 de raíz).
2. Quitar la contraseña y el email hardcodeados del código; rotar el PIN/acceso del superusuario.
3. Desactivar el registro público en Supabase Auth (CN-04).
4. Restringir el Apps Script a usuarios autorizados o añadir token compartido (CN-03).
5. Servir `package.json` fuera del hosting y añadir CSP + HSTS + cabeceras (CN-05, CN-06).
6. Corregir content-type del manifest, charset y `robots.txt` (CN-07).
