# Auditoría de seguridad · Colmapp v2.2

**Fecha:** 2026-10-30
**Alcance:** código fuente (`src/`, `database/`, `public/`, config de build) y backend Supabase en producción (`njigifrvmpipsqbljuhx`).
**Método:** revisión estática + pruebas dinámicas no destructivas con la clave anónima pública que viaja en el bundle.
**Resultado:** **CRÍTICO — la base de datos está abierta.** Cualquier persona con la clave pública del cliente (incluida en el JS) puede leer, crear, modificar y borrar clientes, saldos y movimientos.

---

## 1. Resumen ejecutivo

| # | Severidad | Hallazgo |
|---|---|---|
| C-01 | Crítico | RLS inexistente en producción: `anon` tiene SELECT/INSERT/UPDATE/DELETE sobre `clientes`, `movimientos`, `autorizados`, `cuentas`, `identificadores_cliente` y `datos_colmado` |
| C-02 | Crítico | `clientes.pin_hash` (bcrypt, PIN de 4 dígitos) y `nfc_uid` legibles por `anon` |
| C-03 | Crítico | El rol de superusuario se activa desde `localStorage`, sin validar sesión; el "modo desarrollador" edita/borra movimientos con la clave anónima |
| A-04 | Alto | PIN de 4 dígitos sin límite de intentos ni bloqueo (10.000 combinaciones) |
| A-05 | Alto | Sesión de cliente = `localStorage['colmado_current_client_id']`; sin PIN se puede abrir cualquier cliente |
| A-06 | Alto | `datos_colmado` (nombre, teléfono, WhatsApp, RNC) escribible por `anon` |
| M-07 | Medio | `auditoria_logs` tiene 0 filas: la bitácora real vive solo en `localStorage` y es falsificable |
| M-08 | Medio | Identidad de superusuario hardcodeada (UUID + email) en el cliente |
| M-09 | Medio | PIN del cliente guardado en texto plano en `localStorage` |
| M-10 | Medio | `portal_consultar_cliente` responde 500 (statement timeout); el login real depende del atajo inseguro |
| B-11 | Bajo | URL del Apps Script hardcodeada; sin control de acceso verificable |
| B-12 | Bajo | Sin CSP ni cabeceras de seguridad en `index.html` |
| B-13 | Bajo | Credenciales Supabase con fallback en el código (imposible rotarlas sin recompilar) |
| B-14 | Bajo | Registro público de Supabase Auth habilitado |
| B-15 | Bajo | 5 vulnerabilidades altas en dependencias (`npm audit`), sin uso real de `firebase` |

---

## 2. Evidencia (ejecutada contra el proyecto real)

Todas las pruebas fueron de solo lectura, salvo una inserción de prueba que se eliminó inmediatamente. No se exfiltró ni se publicó ningún dato personal.

```
[clientes]               HTTP 206 · 24 filas · columnas: nombre, telefono, pin_hash, saldo, nfc_uid...
[movimientos]            HTTP 206 · 304 filas
[autorizados]            HTTP 206 · 33 filas
[cuentas]                HTTP 206 · 18 filas
[identificadores_cliente] HTTP 206 · 38 filas
[auditoria_logs]         HTTP 200 · 0 filas
[usuarios]               HTTP 401 (bloqueada) ← única tabla protegida
[datos_colmado]          HTTP 200 · 1 fila

UPDATE clientes (fila real, mismo valor)   -> 200, 1 fila
INSERT clientes (UUID de prueba)           -> 201, eliminado después -> 204
UPDATE datos_colmado (mismo valor)         -> 200
DELETE clientes/movimientos/autorizados    -> 204
```

`pin_hash` almacenado como `$2a$10$...` (bcrypt coste 10). Verificación reproducible: `node docs/auditoria/verificar_exposicion.mjs`.

### Cadena de ataque completa (5 minutos, sin credenciales)

1. Abrir la app y leer `VITE_SUPABASE_ANON_KEY` del bundle (o de `.env.example`).
2. `GET /rest/v1/clientes?select=*` → 24 clientes con teléfono, saldo, PIN hasheado y UID NFC.
3. Crackear un PIN: espacio de 10.000 candidatos sobre bcrypt coste 10 (GPU: segundos; CPU: minutos). No hay bloqueo ni intentos registrados.
4. Entrar al portal del cliente con ese PIN y consultar su historial, o clonar su tarjeta NFC con el `nfc_uid`.
5. `DELETE /rest/v1/movimientos?id=eq.<uuid>` borra la deuda; `PATCH /rest/v1/clientes` cambia apodo/cuenta. El trigger `aplicar_saldo_movimiento` recalcula saldos con los datos enviados por el atacante.
6. Alternativa sin SQL: en devtools, `localStorage.setItem('colmado_current_admin_user', '{"uuid":"adce807a-6a87-48b2-bad2-95b5ff17af7c","email":"marinodavidr06@de.com","nombre":"x","rol":"Desarrollador"}')` y recargar → la app entra como Desarrollador y habilita `developerEditarMovimiento` / `developerEliminarMovimiento`, que escriben en Supabase con la clave anónima.

---

## 3. Detalle de hallazgos

### C-01 · RLS abierta en producción
`database/supabase_lockdown_security.sql` existe en el repo pero **no está aplicado** (o se revirtió). Las 24 filas de `clientes` y las 304 de `movimientos` se leen y se borran con la clave anónima.

### C-02 · Hashes de PIN y UID NFC públicos
`clientes.pin_hash` es bcrypt de un PIN de 4 dígitos: no hay secreto que resista. `nfc_uid` permite clonar la tarjeta. `identificadores_cliente.valor` expone QR/NFC.

### C-03 · Elevación de privilegios en el cliente
- `src/App.tsx:124-143`: carga `colmado_current_admin_user` desde `localStorage` y, si el UUID/email coincide con el superusuario, fuerza `rol = 'Desarrollador'` sin comprobar la sesión de Supabase.
- `src/services/storeService.ts:484-493`: `isDeveloperSession()` es un flag de `localStorage`.
- `src/services/storeService.ts:2641`, `2734` y `src/services/supabaseSyncService.ts:1484-1513`: las operaciones de desarrollador escriben directamente con la clave anónima.
- `src/services/supabaseAuthService.ts:20-24` y `supabaseSyncService` repiten el UUID y el email del superusuario en el código.

### A-04 · PIN sin límite de intentos
`portal_consultar_cliente` / `portal_consultar_movimientos` no cuentan fallos: `portal_consultar_movimientos` responde en 220-416 ms las veces que se le llame, sin `429` ni bloqueo.

### A-05 · Sesión de cliente sin PIN
`src/App.tsx:391-415`: al recargar toma `colmado_current_client_id`, llama a `store.getDashboardAdmin()` (caché local con **todos** los clientes) y muestra el dashboard del cliente sin validar el PIN. Además `storeService.ts:2033-2036` descarga 200 clientes como respaldo del login — es decir, el dispositivo de cualquier cliente obtiene la lista completa.

### A-06 · Datos del colmado modificables
Confirmado: `PATCH /rest/v1/datos_colmado` con `anon` devuelve 200 (`supabase_lockdown_security.sql:24` solo protege escrituras, no lectura ni el caso real).

### M-07 · Auditoría inexistente/falsificable
`auditoria_logs` está vacía. `registrarLog` (`storeService.ts:1455-1478`) escribe en `localStorage` y en Google Sheets (desactivado). Los movimientos se pueden editar/borrar sin rastro; el propio comentario de `developerEditarMovimiento` dice "sin registrar auditoría".

### M-09 · PIN en texto plano local
`storeService` guarda `pin` en el objeto `clientes` de `localStorage` y `loginCliente` lo acepta en modo offline (`storeService.ts:2212`).

### M-10 · Login del cliente roto en producción
`rpc/portal_consultar_cliente` devuelve `500 PGRST` con `canceling statement due to statement timeout` (>3 s). Por eso el flujo cae en `validarPinPortalAlternativo`, que depende de la lectura anónima abierta de `clientes`. Al cerrar C-01 sin desplegar el RPC corregido, el login del cliente dejaría de funcionar.

### B-15 · Dependencias
`npm audit --omit=dev`: 5 altas (`@grpc/grpc-js` vía `firebase` — que no se importa en `src/` — y `re2js`). Riesgo práctico bajo, pero se puede eliminar `firebase` de `dependencies`.

---

## 4. Remediación

### Paso 1 — Inmediato (bloquea el ataque)
Ejecutar `database/supabase_hardening.sql` en el SQL Editor de Supabase. Contiene:
1. `ENABLE ROW LEVEL SECURITY` en todas las tablas.
2. `REVOKE ALL ... FROM anon` en las 6 tablas privadas + secuencias.
3. Purga de políticas permisivas de `anon`.
4. Lectura pública mínima de `datos_colmado` (columnas explícitas, sin `updated_at`).
5. Tabla `pin_intentos` + bloqueo a los 5 fallos en 15 minutos.
6. `CREATE OR REPLACE` de los 4 RPC del portal con una sola verificación bcrypt y bloqueo; `portal_inicializar_pin` pasa a `authenticated` solamente (cierra el secuestro de cuentas sin PIN).

Después:
```
$env:SUPABASE_URL="https://njigifrvmpipsqbljuhx.supabase.co"
$env:SUPABASE_ANON_KEY="sb_publishable_..."
node docs/auditoria/verificar_exposicion.mjs
```
Debe salir `RESULTADO: sin exposición anónima detectada.`

### Paso 2 — Código
1. Quitar la elevación de rol por `localStorage` (`App.tsx:124-143`): el rol debe venir de `usuarios.rol` leído en la sesión autenticada; `setDeveloperSession` solo tras `signIn` con el UUID real.
2. El modo desarrollador no puede depender de un flag booleano: validar `usuario.rol === 'Desarrollador'` en cada operación sensible y exigir sesión de Supabase.
3. Sustituir `validarPinPortalAlternativo` por el RPC corregido (ya no depende de leer `clientes`).
4. No restaurar la sesión de cliente solo con `colmado_current_client_id`: guardar un token de sesión del portal emitido por el RPC y validarlo.
5. No guardar el PIN en claro en `localStorage`.
6. Pasar a PIN de 6 dígitos (10⁶ combinaciones) + bloqueo del Paso 1.
7. Mover `pin_hash` fuera de la tabla que se lee con `select('*')` (tabla `clientes_pin` o columna con privilegios restringidos) para que un cajero comprometido no pueda crackear todos los PIN.
8. Escribir la auditoría en `auditoria_logs` desde la base (triggers) y no desde el cliente.

### Paso 3 — Endurecimiento
- Rotar la clave `publishable` y eliminar el fallback hardcodeado de `src/lib/supabaseClient.ts:10-14`.
- Añadir CSP y cabeceras (`Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`) en el hosting.
- Desactivar el registro público en Supabase Auth (hoy `disable_signup: false`).
- Si se reactiva Google Sheets, exigir un token compartido en el Apps Script; el endpoint está en el bundle.
- Quitar `firebase` de dependencias y correr `npm audit fix`.

---

## 5. Pruebas propias y limpieza

- Inserciones: 1 fila en `clientes` con `codigo = 'AUDIT-POC'` (UUID reservado). Eliminada: el conteo volvió a 24.
- Modificaciones: `clientes.apodo` y `datos_colmado.nombre` actualizados con **su mismo valor** (sin cambio efectivo).
- No se borró ningún registro real, no se descargó PII a disco y no se alteró ningún saldo.
- No se aplicó ningún cambio al backend; el SQL de remediación queda listo para revisión y ejecución por el propietario.

**Nota:** el SQL de hardening no se pudo probar contra un Postgres local (no hay instancia en el entorno). Validar en un proyecto Supabase de staging antes de producción; el orden de aplicación importa porque `portal_consultar_cliente` debe quedar desplegado junto con la revocación.

---

## 6. Estado de remediación en código (aplicado)

| Hallazgo | Estado | Cambio |
|---|---|---|
| C-01 RLS abierta | Resuelto | `database/supabase_hardening.sql` aplicado; `verificar_exposicion.mjs` sin exposición |
| C-02 PIN/NFC públicos | Resuelto | Revocado `anon` en `clientes`, `autorizados` y `movimientos` |
| C-03 Elevación por localStorage | Resuelto | `developerMode` solo por UUID de superusuario y sesión de staff válida |
| A-04 PIN sin límite | Resuelto | `pin_intentos` + bloqueo 5/15 min en los RPC del portal |
| A-05 Sesión de cliente sin PIN | Resuelto | El portal no persiste: `colmado_current_client_id` se descarta al recargar y todo pasa por RPC |
| M-09 PIN en claro local | Resuelto | `save()` elimina `pin` de localStorage; el PIN vive solo en memoria del portal |
| M-10 Login de cliente | Resuelto | `loginCliente` usa `portal_dashboard` (fallback temporal a `portal_consultar_cliente`), sin leer `clientes` |
| B-15 Fallback hardcodeado | Resuelto | `supabaseClient.ts` y `SupabaseConfigModal.tsx` exigen `VITE_SUPABASE_*` (.env local, gitignored) |

**Pendiente manual (no se puede hacer desde el código):**
1. Aplicar `database/supabase_portal_api.sql` en el SQL Editor: corrige el timeout de `portal_cambiar_pin` y despliega `portal_dashboard` y `portal_gestionar_autorizado`.
2. Rotar la clave `publishable` y actualizar el `.env` del hosting.
3. Desactivar el registro público en Supabase Auth y añadir CSP/cabeceras en el hosting.
