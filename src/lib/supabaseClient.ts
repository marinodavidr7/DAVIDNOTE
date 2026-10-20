import { createClient } from '@supabase/supabase-js';

const env: Record<string, string | undefined> =
  (typeof import.meta !== 'undefined' && (import.meta as any).env) ||
  (typeof process !== 'undefined' && process.env) ||
  {};

const SUPABASE_URL =
  env.VITE_SUPABASE_URL ||
  'https://njigifrvmpipsqbljuhx.supabase.co';

const SUPABASE_KEY =
  env.VITE_SUPABASE_ANON_KEY ||
  env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  'sb_publishable_HlrXOX7iW6mDN_Xa9x4weg_Ot6BgsGE';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true
  }
});

export interface SupabaseConnectionStatus {
  connected: boolean;
  url: string;
  tables: {
    clientes: boolean;
    movimientos: boolean;
    autorizados: boolean;
    usuarios: boolean;
    datos_colmado: boolean;
  };
  error?: string;
  checkedAt: string;
}

/**
 * Prueba la conectividad en vivo con el proyecto de Supabase
 * y comprueba la existencia de las tablas del esquema.
 */
export async function testSupabaseConnection(): Promise<SupabaseConnectionStatus> {
  const result: SupabaseConnectionStatus = {
    connected: false,
    url: SUPABASE_URL,
    tables: {
      clientes: false,
      movimientos: false,
      autorizados: false,
      usuarios: false,
      datos_colmado: false
    },
    checkedAt: new Date().toISOString()
  };

  try {
    // 1. Probar consulta a datos_colmado
    const { error: colmadoErr } = await supabase
      .from('datos_colmado')
      .select('id, nombre')
      .limit(1);

    if (!colmadoErr) {
      result.tables.datos_colmado = true;
    }

    // 2. Probar clientes
    const { error: clientesErr } = await supabase
      .from('clientes')
      .select('id, nombre')
      .limit(1);

    if (!clientesErr) {
      result.tables.clientes = true;
    }

    // 3. Probar autorizados
    const { error: autErr } = await supabase
      .from('autorizados')
      .select('id, nombre')
      .limit(1);

    if (!autErr) {
      result.tables.autorizados = true;
    }

    // 4. Probar movimientos
    const { error: movErr } = await supabase
      .from('movimientos')
      .select('id, monto')
      .limit(1);

    if (!movErr) {
      result.tables.movimientos = true;
    }

    // 5. Probar usuarios
    const { error: usrErr } = await supabase
      .from('usuarios')
      .select('id, nombre')
      .limit(1);

    if (!usrErr) {
      result.tables.usuarios = true;
    }

    // Si al menos una tabla responde o la API está accesible
    const anyTableAccessible = Object.values(result.tables).some(v => v);
    result.connected = anyTableAccessible;

    if (!anyTableAccessible) {
      // Si la URL respondió pero no existen las tablas todavía
      result.error =
        colmadoErr?.message ||
        clientesErr?.message ||
        'Conexión alcanzada pero las tablas aún no están creadas en el SQL Editor de Supabase.';
    }

    return result;
  } catch (err: any) {
    result.connected = false;
    result.error = err?.message || 'No se pudo conectar con el servidor de Supabase';
    return result;
  }
}
