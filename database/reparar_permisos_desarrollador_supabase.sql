-- ============================================================================
-- COLMAPP: DIAGNÓSTICO DE PERMISOS Y PLANTILLA DE REPARACIÓN SEGURA
-- Reemplaza al script anterior ("allow_all_anon/auth USING(true)") que abría
-- las tablas corporativas a anon y authenticated. NO SE EJECUTAN CAMBIOS
-- DESTRUCTIVOS NI DE POLÍTICAS DESDE ESTE FICHERO.
-- ============================================================================
-- USO (sólo lectura):
-- 1) Ejecuta las consultas de DIAGNÓSTICO para ver qué políticas tiene hoy cada tabla.
-- 2) Aplica a mano (como propietario) ÚNICAMENTE las políticas de REPARACIÓN
--    sugeridas, que restringen el acceso por rol usando public.is_staff(), como
--    hacen database/supabase_master_complete.sql y database/supabase_lockdown_security.sql.
-- 3) Con firma de sesión del sujeto propietario + verificación post-cambio.
-- NOTA: las tablas de la sección "tablas corporativas" NO DEBEN tener policy TO anon
--       con USING(true). Si el diagnóstico las muestra, elimina esas policies y
--       sustitúyelas por las de is_staff().
-- ============================================================================

-- ============================================================================
-- DIAGNÓSTICO 1 (solo lectura). ¿Qué políticas tiene cada tabla?
-- ============================================================================
SELECT n.nspname AS schema,
       c.relname AS table_name,
       p.polname,
       p.polpermissive,
       p.polcmd,
       p.polroles,
       p.polqual IS NOT NULL AS has_qual,
       p.polwithcheck IS NOT NULL AS has_withcheck
  FROM pg_policy p
  JOIN pg_class c  ON c.oid = p.polrelid
  JOIN pg_namespace n ON n.oid = c.relnamespace
 WHERE n.nspname = 'public'
 ORDER BY c.relname, p.polname;

-- ============================================================================
-- DIAGNÓSTICO 2. ¿Existe alguna política de apertura TOTAL (USING true)?
-- ============================================================================
-- Una "USING (true)" para TO es la señal de alarma: la tabla está abierta.
-- Reemplazar por las políticas de is_staff() del fichero
-- database/supabase_master_complete.sql tras confirmar el conteo.
SELECT c.relname AS tabla, p.polname, p.polroles, p.polqual, p.polwithcheck
  FROM pg_policy p
  JOIN pg_class c ON c.oid = p.polrelid
  JOIN pg_namespace n ON n.oid = c.relnamespace
 WHERE n.nspname='public' AND p.polqual::text='true';

-- ============================================================================
-- DIAGNÓSTICO 3. Políticas que restringen con is_staff()
-- ============================================================================
SELECT c.relname AS tabla, p.polname, p.polroles
  FROM pg_policy p
  JOIN pg_class c ON c.oid = p.polrelid
  JOIN pg_namespace n ON n.oid = c.relnamespace
 WHERE n.nspname='public' AND (p.polqual::text ILIKE '%is_staff%' OR p.polwithcheck::text ILIKE '%is_staff%')
 ORDER BY 1, 2;

-- ============================================================================
-- PLANTILLA DE REPARACIÓN SEGURA (ejecutar como dueño, una línea a la vez)
-- ============================================================================
-- Ejemplo de modificación sobre UNA tabla (p.ej. public.clientes)
-- Reemplaza pol_anon_all_clientes por una política is_staff() correcta.
-- 1) Asegurar que NINGÚN rol TO anon existe (revocar anon completamente):
--      REVOKE ALL ON public.clientes FROM anon;
-- 2) Crear la política correcta (si no existe):
--      DROP POLICY IF EXISTS "Staff tiene acceso total a ERP y Clientes" ON public.clientes;
--      CREATE POLICY "Staff tiene acceso total a ERP y Clientes"
--        ON public.clientes FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());
-- 3) Verificar que anon ya no tiene privilegios:
--      SELECT grantee, table_name, privilege_type FROM information_schema.role_table_grants WHERE table_schema='public' AND grantee='anon';
-- ============================================================================
-- NO ABRIR la restauración de policies USING (true) en producción.
-- Si una tabla específica parece requerirlo, documentar la razón y escoger:
--   authenticated + is_staff()  (abierta sólo a staff autorizado),
-- NUNCA anon.
-- ============================================================================
