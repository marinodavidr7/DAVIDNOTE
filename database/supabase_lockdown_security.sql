-- ==============================================================================
-- COLMAPP: RESTAURACIÓN DE SEGURIDAD Y REVOCACIÓN DE PERMISOS ANÓNIMOS
-- ==============================================================================
-- Este script revoca las políticas abiertas de `supabase_unlock_anon.sql`
-- y restaura la protección estricta de Row Level Security (RLS).
-- ==============================================================================

-- 1. REVOCAR PERMISOS DML DE ESCRITURA/MODIFICACIÓN AL ROL ANON
REVOKE INSERT, UPDATE, DELETE ON public.clientes FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.autorizados FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.movimientos FROM anon;
REVOKE ALL ON public.usuarios FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.datos_colmado FROM anon;
REVOKE ALL ON public.auditoria_logs FROM anon;

-- 2. ELIMINAR LAS POLÍTICAS TOTALMENTE ABIERTAS (FOR ALL TO anon USING (true))
DROP POLICY IF EXISTS pol_clientes_anon_all ON public.clientes;
DROP POLICY IF EXISTS pol_autorizados_anon_all ON public.autorizados;
DROP POLICY IF EXISTS pol_movimientos_anon_all ON public.movimientos;
DROP POLICY IF EXISTS pol_usuarios_anon_all ON public.usuarios;
DROP POLICY IF EXISTS pol_datos_colmado_anon_all ON public.datos_colmado;
DROP POLICY IF EXISTS pol_auditoria_anon_all ON public.auditoria_logs;

-- 3. PERMITIR ACCESO EXCLUSIVO AL PERSONAL AUTENTICADO (AUTHENTICATED ROLE)
-- Solo lectura pública mínima para datos del colmado (nombre, teléfono de contacto)
DROP POLICY IF EXISTS pol_datos_colmado_anon_read ON public.datos_colmado;
CREATE POLICY pol_datos_colmado_anon_read ON public.datos_colmado
  FOR SELECT TO anon USING (true);

-- 4. CONFIRMAR RLS ACTIVO EN TODAS LAS TABLAS
ALTER TABLE public.clientes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.autorizados ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.movimientos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.usuarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.datos_colmado ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auditoria_logs ENABLE ROW LEVEL SECURITY;

-- 5. PROTECCIÓN Y LIMPIEZA DE CONTRASEÑAS EN TABLA USUARIOS
-- Limpiar cualquier contraseña guardada en texto plano para proteger las credenciales
UPDATE public.usuarios
   SET password_hash = NULL
 WHERE password_hash IS NOT NULL
   AND password_hash NOT LIKE '$2%'
   AND password_hash NOT LIKE '$argon%';

-- Trigger automático para que cualquier valor asignado a password_hash sea hasheado con bcrypt
CREATE OR REPLACE FUNCTION public.hash_user_password_if_needed()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = extensions, public
AS $$
BEGIN
  IF NEW.password_hash IS NOT NULL
     AND NEW.password_hash NOT LIKE '$2%'
     AND NEW.password_hash NOT LIKE '$argon%' THEN
    NEW.password_hash := extensions.crypt(NEW.password_hash, extensions.gen_salt('bf', 10));
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_usuarios_hash_password ON public.usuarios;
CREATE TRIGGER trg_usuarios_hash_password
  BEFORE INSERT OR UPDATE OF password_hash ON public.usuarios
  FOR EACH ROW EXECUTE FUNCTION public.hash_user_password_if_needed();

-- 6. RPC PARA QUE EL ADMIN PUEDA CAMBIAR LA CONTRASEÑA DE OTRO USUARIO EN SUPABASE AUTH
CREATE OR REPLACE FUNCTION public.admin_cambiar_password_usuario(
  p_usuario_id uuid,
  p_nueva_password text
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = extensions, public, auth
AS $$
DECLARE
  v_auth_id uuid;
BEGIN
  -- Solo Administrador o Desarrollador puede cambiar contraseñas de colaboradores
  IF NOT (public.is_admin() OR public.current_user_rol() = 'Desarrollador') THEN
    RAISE EXCEPTION 'Solo un Administrador puede cambiar la contraseña de otro colaborador.';
  END IF;

  IF length(trim(p_nueva_password)) < 6 THEN
    RAISE EXCEPTION 'La contraseña debe tener al menos 6 caracteres.';
  END IF;

  SELECT auth_user_id INTO v_auth_id
    FROM public.usuarios
   WHERE id = p_usuario_id;

  IF v_auth_id IS NULL THEN
    RAISE EXCEPTION 'El colaborador no tiene una cuenta vinculada en Supabase Auth.';
  END IF;

  -- Actualizar la contraseña en auth.users con hash bcrypt
  UPDATE auth.users
     SET encrypted_password = extensions.crypt(trim(p_nueva_password), extensions.gen_salt('bf', 10)),
         updated_at = now()
   WHERE id = v_auth_id;

  RETURN true;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_cambiar_password_usuario(uuid, text) FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION public.admin_cambiar_password_usuario(uuid, text) TO authenticated;


