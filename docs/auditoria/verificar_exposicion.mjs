/**
 * Verificador de exposición anónima de Supabase para Colmapp.
 * Solo lectura: no inserta, actualiza ni borra nada.
 *
 * Uso (PowerShell):
 *   $env:SUPABASE_URL="https://xxx.supabase.co"
 *   $env:SUPABASE_ANON_KEY="sb_publishable_..."
 *   node docs/auditoria/verificar_exposicion.mjs
 *
 * Salida esperada tras aplicar database/supabase_hardening.sql:
 *   clientes/movimientos/autorizados/cuentas/identificadores -> 401/403 o 0 filas
 *   datos_colmado -> 200 (lectura pública mínima permitida)
 *   usuarios -> 401
 */

const BASE = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const KEY = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';

if (!BASE || !KEY) {
  console.error('Faltan SUPABASE_URL y SUPABASE_ANON_KEY en el entorno.');
  process.exit(2);
}

const HEADERS = { apikey: KEY, Authorization: `Bearer ${KEY}` };
const TABLES = [
  'clientes',
  'movimientos',
  'autorizados',
  'cuentas',
  'identificadores_cliente',
  'auditoria_logs',
  'usuarios',
  'datos_colmado'
];

let criticos = 0;

async function revisarTabla(tabla) {
  const url = `${BASE}/rest/v1/${tabla}?select=id&limit=1`;
  try {
    const res = await fetch(url, { headers: { ...HEADERS, Prefer: 'count=exact', Range: '0-0' } });
    const total = (res.headers.get('content-range') || '').split('/')[1];
    if (res.status === 200 || res.status === 206) {
      const esPublica = tabla === 'datos_colmado';
      const marca = esPublica ? 'OK (lectura pública declarada)' : 'EXPUESTA';
      if (!esPublica) criticos++;
      console.log(`[${marca}] ${tabla}: HTTP ${res.status}, filas=${total ?? '?'}`);
    } else {
      console.log(`[OK] ${tabla}: HTTP ${res.status} (bloqueada para anon)`);
    }
  } catch (e) {
    console.log(`[ERROR] ${tabla}: ${e.message}`);
  }
}

async function revisarEscritura(tabla) {
  const ghost = '00000000-0000-4000-8000-00000000beef';
  const columnas = { clientes: 'apodo', autorizados: 'nombre' }[tabla];
  if (!columnas) return;
  try {
    const res = await fetch(`${BASE}/rest/v1/${tabla}?id=eq.${ghost}`, {
      method: 'PATCH',
      headers: { ...HEADERS, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ [columnas]: 'x' })
    });
    if (res.status === 401 || res.status === 403) {
      console.log(`[OK] ${tabla}: escritura denegada a anon (HTTP ${res.status})`);
    } else if (res.status === 404 || res.status === 400) {
      console.log(`[?] ${tabla}: HTTP ${res.status} (tabla/columna no disponible)`);
    } else {
      criticos++;
      console.log(`[EXPUESTA] ${tabla}: anon puede ejecutar UPDATE (HTTP ${res.status})`);
    }
  } catch (e) {
    console.log(`[ERROR] ${tabla}: ${e.message}`);
  }
}

console.log(`Proyecto: ${BASE}\n`);

for (const tabla of TABLES) await revisarTabla(tabla);
console.log('');
await revisarEscritura('clientes');
await revisarEscritura('autorizados');

console.log('');
if (criticos > 0) {
  console.log(`RESULTADO: ${criticos} hallazgo(s) crítico(s). La clave anónima da acceso a datos privados.`);
  process.exit(1);
}
console.log('RESULTADO: sin exposición anónima detectada.');
