import { createClient } from '@supabase/supabase-js';

const sanitizeEnvValue = (val?: string): string => {
  if (!val) return '';
  const cleaned = String(val).trim().replace(/^["']+|["']+$/g, '').trim();
  if (!cleaned || cleaned === 'undefined' || cleaned === 'null') return '';
  return cleaned;
};

const env: Record<string, string | undefined> =
  (typeof import.meta !== 'undefined' && (import.meta as any).env) ||
  (typeof process !== 'undefined' && process.env) ||
  {};

export const SUPABASE_URL =
  sanitizeEnvValue(env.VITE_SUPABASE_URL) ||
  'https://njigifrvmpipsqbljuhx.supabase.co';

export const SUPABASE_KEY =
  sanitizeEnvValue(env.VITE_SUPABASE_ANON_KEY) ||
  sanitizeEnvValue(env.VITE_SUPABASE_PUBLISHABLE_KEY) ||
  'sb_publishable_HlrXOX7iW6mDN_Xa9x4weg_Ot6BgsGE';

// Indica si las credenciales de Supabase están correctamente provistas en el entorno
export const isSupabaseConfigured: boolean = Boolean(
  SUPABASE_URL &&
  SUPABASE_KEY &&
  !SUPABASE_URL.includes('placeholder') &&
  (SUPABASE_URL.startsWith('http://') || SUPABASE_URL.startsWith('https://'))
);

const FALLBACK_URL = 'https://placeholder-offline.supabase.co';
const FALLBACK_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.e30.placeholder';

export const supabase = createClient(
  isSupabaseConfigured ? SUPABASE_URL : FALLBACK_URL,
  isSupabaseConfigured ? SUPABASE_KEY : FALLBACK_KEY,
  {
    auth: {
      persistSession: isSupabaseConfigured,
      autoRefreshToken: isSupabaseConfigured
    }
  }
);

/**
 * Cliente dedicado para canales de transmisión Realtime (como la pistola remota).
 * NO persiste sesiones de usuario ni envía JWTs de autenticación, garantizando que
 * la transmisión WebSocket funcione siempre de forma instantánea sin verse bloqueada
 * por tokens de sesión expirados.
 */
export const supabaseRealtimeClient = createClient(
  isSupabaseConfigured ? SUPABASE_URL : FALLBACK_URL,
  isSupabaseConfigured ? SUPABASE_KEY : FALLBACK_KEY,
  {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: 'colmapp_realtime_isolated_storage',
    },
  }
);

// Auto-recuperación de JWT expirado en cliente principal para evitar errores PGRST303
if (typeof window !== 'undefined' && isSupabaseConfigured) {
  void supabase.auth.getSession().then(async ({ data, error }) => {
    try {
      const expiresAt = data?.session?.expires_at;
      const isExpired = expiresAt ? expiresAt < Math.floor(Date.now() / 1000) : false;
      if (error || isExpired) {
        const { error: refreshErr } = await supabase.auth.refreshSession();
        if (refreshErr) {
          console.warn('[SupabaseClient] Sesión expirada no renovable; purgando token stale:', refreshErr.message);
          await supabase.auth.signOut({ scope: 'local' });
        }
      }
    } catch {}
  });
}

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
    url: isSupabaseConfigured ? SUPABASE_URL : 'No configurada (Modo Offline)',
    tables: {
      clientes: false,
      movimientos: false,
      autorizados: false,
      usuarios: false,
      datos_colmado: false
    },
    checkedAt: new Date().toISOString()
  };

  if (!isSupabaseConfigured) {
    result.error = 'Credenciales de Supabase no configuradas en .env. La aplicación opera con base de datos local y almacenamiento offline.';
    return result;
  }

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
