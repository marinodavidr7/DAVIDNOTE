import { supabase } from '../lib/supabaseClient';
import { RolUsuario, Usuario } from '../types';

export interface StaffAuthResult {
  success: boolean;
  message?: string;
  usuario?: Usuario;
  authUserId?: string;
  needsProfile?: boolean;
}

function uuidToNumericId(uuid: string): number {
  let hash = 0;
  for (let i = 0; i < uuid.length; i++) {
    hash = ((hash << 5) - hash + uuid.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

function mapPerfilToUsuario(perfil: any): Usuario {
  const isSuperDev =
    String(perfil.id) === 'adce807a-6a87-48b2-bad2-95b5ff17af7c' ||
    (perfil.email && String(perfil.email).toLowerCase() === 'marinodavidr06@de.com');
  return {
    id: uuidToNumericId(String(perfil.id)),
    uuid: String(perfil.id),
    nombre: perfil.nombre,
    email: perfil.email,
    password: perfil.password_hash || undefined,
    rol: isSuperDev ? ('Desarrollador' as RolUsuario) : ((perfil.rol || 'Cajero') as RolUsuario),
    activo: perfil.activo !== false,
    cargo: isSuperDev
      ? 'Desarrollador Principal & Arquitectura'
      : perfil.rol === 'Admin'
        ? 'Administrador'
        : perfil.rol === 'Supervisor'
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

    return {
      success: true,
      usuario: mapPerfilToUsuario(perfil),
      authUserId: data.user.id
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
    await supabase.auth.signOut();
  } catch {
    // El cierre local debe continuar aunque falle la red.
  }
}

export async function hasActiveStaffSession(): Promise<boolean> {
  try {
    const { data } = await supabase.auth.getSession();
    return !!data.session;
  } catch {
    return false;
  }
}
