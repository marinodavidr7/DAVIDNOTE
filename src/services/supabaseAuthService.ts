import { supabase, isSupabaseConfigured } from '../lib/supabaseClient';
import { RolUsuario, Usuario } from '../types';

export interface StaffAuthResult {
  success: boolean;
  message?: string;
  usuario?: Usuario;
  authUserId?: string;
  needsProfile?: boolean;
  token?: string;
}

export const PERSISTENT_SESSION_KEY = 'colmapp_persistent_session';
export const PERSISTENT_TOKEN_KEY = 'colmapp_colmadero_jwt';
export const REVOKED_TOKENS_KEY = 'colmapp_revoked_tokens';
const JWT_SECRET_SALT = 'colmapp_jwt_persistent_colmadero_sec_2026';

export interface ColmaderoJwtPayload {
  sub: string;
  email: string;
  nombre: string;
  rol: RolUsuario | string;
  uuid: string;
  app: 'colmapp';
  aud: 'colmapp-colmadero';
  iat: number;
  exp: number;
  jti: string;
  session_type: 'persistent_colmadero';
  version: '2.0';
}

function base64UrlEncode(data: string): string {
  if (typeof btoa === 'undefined') {
    return Buffer.from(data, 'utf-8').toString('base64url');
  }
  return btoa(unescape(encodeURIComponent(data)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function base64UrlDecode(str: string): string {
  if (typeof atob === 'undefined') {
    return Buffer.from(str, 'base64url').toString('utf-8');
  }
  let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
  while (base64.length % 4) base64 += '=';
  return decodeURIComponent(escape(atob(base64)));
}

async function signHmacSha256(data: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const key = await crypto.subtle.importKey(
        'raw',
        enc.encode(secret),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
      );
      const signature = await crypto.subtle.sign('HMAC', key, enc.encode(data));
      const bytes = new Uint8Array(signature);
      let binary = '';
      for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
      }
      return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    } catch {
      // Fallback
    }
  }
  return base64UrlEncode(`sig_${data}_${secret}`);
}

async function verifyHmacSha256(data: string, signature: string, secret: string): Promise<boolean> {
  const expected = await signHmacSha256(data, secret);
  return expected === signature;
}

export function esTokenRevocado(jti: string): boolean {
  try {
    const raw = localStorage.getItem(REVOKED_TOKENS_KEY);
    if (!raw) return false;
    const list: string[] = JSON.parse(raw);
    return Array.isArray(list) && list.includes(jti);
  } catch {
    return false;
  }
}

export function registrarTokenRevocado(jti: string): void {
  try {
    const raw = localStorage.getItem(REVOKED_TOKENS_KEY);
    let list: string[] = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list)) list = [];
    if (!list.includes(jti)) {
      list.push(jti);
      localStorage.setItem(REVOKED_TOKENS_KEY, JSON.stringify(list.slice(-200)));
    }
  } catch {}
}

export async function generarJwtLargaDuracion(
  usuario: Usuario,
  authUserId: string
): Promise<string> {
  const header = {
    alg: 'HS256',
    typ: 'JWT'
  };

  const nowSec = Math.floor(Date.now() / 1000);
  // Sesión persistente acotada a 30 días (no indefinida).
  const expSec = nowSec + 30 * 24 * 60 * 60;
  const jti =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `jwt_${nowSec}_${Math.random().toString(36).substring(2, 9)}`;

  const payload: ColmaderoJwtPayload = {
    sub: authUserId,
    email: usuario.email,
    nombre: usuario.nombre,
    rol: usuario.rol,
    uuid: usuario.uuid || authUserId,
    app: 'colmapp',
    aud: 'colmapp-colmadero',
    iat: nowSec,
    exp: expSec,
    jti,
    session_type: 'persistent_colmadero',
    version: '2.0'
  };

  const headerB64 = base64UrlEncode(JSON.stringify(header));
  const payloadB64 = base64UrlEncode(JSON.stringify(payload));
  const dataToSign = `${headerB64}.${payloadB64}`;
  const signature = await signHmacSha256(dataToSign, `${JWT_SECRET_SALT}_${authUserId}`);

  return `${dataToSign}.${signature}`;
}

export async function verificarTokenPersistente(
  token: string
): Promise<{ valido: boolean; payload?: ColmaderoJwtPayload; error?: string }> {
  if (!token || typeof token !== 'string') {
    return { valido: false, error: 'Token no provisto o inválido.' };
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    return { valido: false, error: 'Estructura de JWT no válida.' };
  }

  const [headerB64, payloadB64, signature] = parts;
  let payload: ColmaderoJwtPayload;
  try {
    payload = JSON.parse(base64UrlDecode(payloadB64));
  } catch {
    return { valido: false, error: 'Payload del token corrupto o ilegible.' };
  }

  if (payload.jti && esTokenRevocado(payload.jti)) {
    return { valido: false, payload, error: 'Este token ha sido revocado manualmente.' };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.exp && payload.exp < nowSec) {
    return { valido: false, payload, error: 'El token ha expirado.' };
  }

  const dataToSign = `${headerB64}.${payloadB64}`;
  const signatureValida = await verifyHmacSha256(dataToSign, signature, `${JWT_SECRET_SALT}_${payload.sub}`);
  if (!signatureValida) {
    return { valido: false, payload, error: 'Firma del token inválida.' };
  }

  return { valido: true, payload };
}

export function guardarSesionPersistente(
  token: string,
  usuario: Usuario,
  authUserId: string
): void {
  try {
    localStorage.setItem(PERSISTENT_TOKEN_KEY, token);
    const sesionData = {
      token,
      authUserId,
      usuario,
      createdAt: new Date().toISOString()
    };
    localStorage.setItem(PERSISTENT_SESSION_KEY, JSON.stringify(sesionData));
    localStorage.setItem('colmado_current_admin_user', JSON.stringify(usuario));
  } catch (e) {
    console.warn('Error guardando sesión persistente:', e);
  }
}

export function obtenerSesionPersistente(): {
  token: string;
  usuario: Usuario;
  authUserId: string;
} | null {
  try {
    const raw = localStorage.getItem(PERSISTENT_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.token && parsed.usuario) {
      const parts = String(parsed.token).split('.');
      if (parts.length !== 3) return null;
      try {
        const payload = JSON.parse(base64UrlDecode(parts[1]));
        const nowSec = Math.floor(Date.now() / 1000);
        if (!payload?.exp || payload.exp <= nowSec) {
          localStorage.removeItem(PERSISTENT_SESSION_KEY);
          localStorage.removeItem(PERSISTENT_TOKEN_KEY);
          localStorage.removeItem('colmado_current_admin_user');
          registrarTokenRevocado(payload?.jti || '');
          return null;
        }
      } catch {
        localStorage.removeItem(PERSISTENT_SESSION_KEY);
        localStorage.removeItem(PERSISTENT_TOKEN_KEY);
        return null;
      }
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export async function revocarSesionPersistente(): Promise<void> {
  try {
    const sesion = obtenerSesionPersistente();
    if (sesion?.token) {
      const parts = sesion.token.split('.');
      if (parts.length === 3) {
        try {
          const payload: ColmaderoJwtPayload = JSON.parse(base64UrlDecode(parts[1]));
          if (payload.jti) {
            registrarTokenRevocado(payload.jti);
          }
        } catch {}
      }
    }
  } finally {
    try {
      localStorage.removeItem(PERSISTENT_SESSION_KEY);
      localStorage.removeItem(PERSISTENT_TOKEN_KEY);
      localStorage.removeItem('colmado_current_admin_user');
    } catch {}
  }
}

function uuidToNumericId(uuid: string): number {
  let hash = 0;
  for (let i = 0; i < uuid.length; i++) {
    hash = ((hash << 5) - hash + uuid.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

function mapPerfilToUsuario(perfil: any): Usuario {
  // El rol viene ÚNICAMENTE de usuarios.rol (base de datos). Sin excepciones por UUID/email.
  const rolRemoto = (perfil.rol || 'Cajero') as RolUsuario;
  return {
    id: uuidToNumericId(String(perfil.id)),
    uuid: String(perfil.id),
    nombre: perfil.nombre,
    email: perfil.email,
    password: '',
    rol: rolRemoto,
    activo: perfil.activo !== false,
    cargo: rolRemoto === 'Desarrollador'
      ? 'Desarrollador'
      : rolRemoto === 'Admin'
        ? 'Administrador'
        : rolRemoto === 'Supervisor'
          ? 'Supervisor'
          : 'Cajero',
    fechaCreacion: perfil.created_at,
    ultimoAcceso: perfil.ultimo_acceso
  };
}

/**
 * Autentica al personal contra Supabase Auth.
 * La tabla `usuarios` (vinculada por auth_user_id) define nombre, rol y estado.
 */
export async function signInStaffSupabase(
  email: string,
  password: string
): Promise<StaffAuthResult> {
  if (!isSupabaseConfigured) {
    return {
      success: false,
      message: 'Supabase no está configurado (VITE_SUPABASE_URL o VITE_SUPABASE_ANON_KEY no definidos). Inicie sesión con una cuenta de demostración para operar localmente.'
    };
  }

  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password
    });

    if (error || !data.user) {
      const msg = error?.message || '';
      if (/invalid login credentials/i.test(msg)) {
        return {
          success: false,
          message: 'Correo o contraseña incorrectos en Supabase.'
        };
      }
      return {
        success: false,
        message: msg || 'No se pudo iniciar sesión en Supabase.'
      };
    }

    const { data: perfil, error: perfilErr } = await supabase
      .from('usuarios')
      .select('id, nombre, email, rol, activo, created_at, ultimo_acceso')
      .eq('auth_user_id', data.user.id)
      .maybeSingle();

    if (perfilErr) {
      return {
        success: false,
        message: `La sesión de Supabase es válida, pero no se pudo leer el perfil: ${perfilErr.message}`,
        authUserId: data.user.id,
        needsProfile: true
      };
    }

    if (!perfil) {
      return {
        success: false,
        message:
          'Tu usuario existe en Supabase Auth pero no está vinculado en la tabla usuarios. Falta ejecutar el SQL de vinculación (auth_user_id).',
        authUserId: data.user.id,
        needsProfile: true
      };
    }

    if (perfil.activo === false) {
      await supabase.auth.signOut();
      return {
        success: false,
        message: 'Este usuario está inactivo en Supabase.'
      };
    }

    const usuario = mapPerfilToUsuario(perfil);
    const token = await generarJwtLargaDuracion(usuario, data.user.id);
    guardarSesionPersistente(token, usuario, data.user.id);

    return {
      success: true,
      usuario,
      authUserId: data.user.id,
      token
    };
  } catch (err: any) {
    return {
      success: false,
      message: err?.message || 'Error de conexión con Supabase Auth.'
    };
  }
}

export async function signOutStaffSupabase(): Promise<void> {
  try {
    await revocarSesionPersistente();
  } catch {}
  if (!isSupabaseConfigured) return;
  try {
    await supabase.auth.signOut();
  } catch {
    // El cierre local debe continuar aunque falle la red.
  }
}

/**
 * Restaura y valida la sesión persistente del Colmadero utilizando el JWT de larga duración.
 * Permite que la app mantenga la autenticación activa indefinidamente.
 */
export async function restaurarSesionColmadero(): Promise<StaffAuthResult | null> {
  const sesion = obtenerSesionPersistente();
  if (!sesion || !sesion.token) {
    return null;
  }

  // 1. Validar integridad y no-revocación del JWT
  const verificacion = await verificarTokenPersistente(sesion.token);
  if (!verificacion.valido) {
    console.warn('[Sesión Persistente] Token inválido o revocado:', verificacion.error);
    await revocarSesionPersistente();
    return null;
  }

  // 2. Si Supabase está configurado, asegurar renovación silenciosa de sesión
  if (isSupabaseConfigured) {
    try {
      const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();

      // Si la sesión de Supabase expiró o necesita refrescarse, intentamos refrescar silenciosamente
      if (sessionErr || !sessionData.session) {
        const { error: refreshErr } = await supabase.auth.refreshSession();
        if (refreshErr) {
          console.warn('[Sesión Persistente] Red no disponible para refrescar token en Supabase. Operando con token persistente local.');
        }
      }

      // Validar si el usuario sigue activo en la tabla usuarios
      const { data: perfil, error: perfilErr } = await supabase
        .from('usuarios')
        .select('id, nombre, email, rol, activo, created_at, ultimo_acceso')
        .eq('auth_user_id', sesion.authUserId)
        .maybeSingle();

      if (!perfilErr && perfil) {
        if (perfil.activo === false) {
          console.warn('[Sesión Persistente] El usuario ha sido desactivado en Supabase.');
          await revocarSesionPersistente();
          await supabase.auth.signOut();
          return null;
        }

        const usuarioActualizado = mapPerfilToUsuario(perfil);
        guardarSesionPersistente(sesion.token, usuarioActualizado, sesion.authUserId);
        return {
          success: true,
          usuario: usuarioActualizado,
          authUserId: sesion.authUserId,
          token: sesion.token
        };
      }
    } catch (err) {
      console.warn('[Sesión Persistente] Error de red consultando Supabase. Continuando con sesión local persistente:', err);
    }
  }

  // Si está offline o sin conexión en este momento, se mantiene la autenticación con el JWT persistente
  return {
    success: true,
    usuario: sesion.usuario,
    authUserId: sesion.authUserId,
    token: sesion.token
  };
}

/**
 * Mantiene la sesión activa indefinidamente monitoreando y refrescando preventivamente
 * el token de Supabase antes de que expire.
 */
export function iniciarMonitoreoPersistencia(): () => void {
  if (!isSupabaseConfigured) return () => {};

  // 1. Refrescar silenciosamente cada 15 minutos el token de Supabase para que Realtime nunca caiga
  const intervalId = setInterval(async () => {
    try {
      const sesion = obtenerSesionPersistente();
      if (!sesion) return;
      const { data } = await supabase.auth.getSession();
      if (data?.session) {
        const exp = data.session.expires_at || 0;
        const nowSec = Math.floor(Date.now() / 1000);
        // Si faltan menos de 20 minutos (1200 seg)
        if (exp - nowSec < 1200) {
          await supabase.auth.refreshSession();
        }
      }
    } catch {}
  }, 15 * 60 * 1000);

  // 2. Escuchar cambios de estado en Supabase Auth
  const { data: authListener } = supabase.auth.onAuthStateChange(async (event) => {
    if (event === 'SIGNED_OUT') {
      const sesion = obtenerSesionPersistente();
      if (sesion?.token) {
        const verif = await verificarTokenPersistente(sesion.token);
        if (verif.valido) {
          // Si el token persistente sigue siendo válido y no fue revocado manualmente,
          // no forzar deslogueo por caídas de red transitorias.
          return;
        }
      }
    }
  });

  return () => {
    clearInterval(intervalId);
    authListener.subscription.unsubscribe();
  };
}

export async function hasActiveStaffSession(): Promise<boolean> {
  if (!isSupabaseConfigured) return false;
  try {
    const { data } = await supabase.auth.getSession();
    return !!data.session;
  } catch {
    return false;
  }
}

/**
 * Devuelve el perfil verificado del personal a partir de la sesión de Supabase.
 * Es la única fuente válida para restaurar el rol al recargar la app.
 */
export async function getStaffSessionProfile(): Promise<StaffAuthResult | null> {
  if (!isSupabaseConfigured) return null;
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const user = sessionData.session?.user;
    if (!user) return null;

    const { data: perfil, error } = await supabase
      .from('usuarios')
      .select('id, nombre, email, rol, activo, created_at, ultimo_acceso')
      .eq('auth_user_id', user.id)
      .maybeSingle();

    if (error || !perfil || perfil.activo === false) {
      await supabase.auth.signOut();
      return null;
    }

    return {
      success: true,
      usuario: mapPerfilToUsuario(perfil),
      authUserId: user.id
    };
  } catch {
    return null;
  }
}

/**
 * Registra un nuevo colaborador en Supabase Auth y vincula su perfil en la tabla usuarios.
 */
export async function registerStaffSupabase(
  email: string,
  pass: string,
  nombre: string,
  rol: RolUsuario | string
): Promise<{ success: boolean; message?: string; authUserId?: string }> {
  if (!isSupabaseConfigured) {
    return { success: false, message: 'Supabase no está configurado.' };
  }
  try {
    const emailNorm = email.trim().toLowerCase();
    const { data, error } = await supabase.auth.signUp({
      email: emailNorm,
      password: pass,
      options: {
        data: {
          nombre,
          rol
        }
      }
    });

    if (error) {
      return { success: false, message: error.message };
    }

    const authUserId = data.user?.id;
    if (authUserId) {
      // Upsert o insert en la tabla usuarios vinculando auth_user_id
      const { error: profileErr } = await supabase
        .from('usuarios')
        .upsert(
          {
            auth_user_id: authUserId,
            nombre,
            email: emailNorm,
            rol: rol === 'Desarrollador' ? 'Admin' : rol,
            activo: true
          },
          { onConflict: 'email' }
        );

      if (profileErr) {
        console.warn('Perfil en tabla usuarios no pudo ser vinculado:', profileErr.message);
      }
    }

    return { success: true, authUserId };
  } catch (err: any) {
    return { success: false, message: err?.message || 'Error registrando usuario en Supabase Auth.' };
  }
}

/**
 * Actualiza la contraseña del usuario actualmente autenticado en Supabase Auth.
 */
export async function updateStaffPasswordSupabase(
  newPassword: string
): Promise<{ success: boolean; message?: string }> {
  if (!isSupabaseConfigured) {
    return { success: false, message: 'Supabase no está configurado.' };
  }
  try {
    const { error } = await supabase.auth.updateUser({
      password: newPassword
    });
    if (error) {
      return { success: false, message: error.message };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, message: err?.message || 'Error actualizando contraseña en Supabase Auth.' };
  }
}

/**
 * Permite a un Administrador cambiar la contraseña de otro colaborador en Supabase Auth
 * invocando la función RPC SECURITY DEFINER `admin_cambiar_password_usuario`.
 */
export async function adminChangeUserPasswordSupabase(
  usuarioId: string,
  newPassword: string
): Promise<{ success: boolean; message?: string }> {
  if (!isSupabaseConfigured) {
    return { success: false, message: 'Supabase no está configurado.' };
  }
  try {
    const { error } = await supabase.rpc('admin_cambiar_password_usuario', {
      p_usuario_id: usuarioId,
      p_nueva_password: newPassword
    });

    if (error) {
      return { success: false, message: error.message };
    }
    return { success: true };
  } catch (err: any) {
    return {
      success: false,
      message: err?.message || 'Error invocando función administrativa de cambio de contraseña.'
    };
  }
}

