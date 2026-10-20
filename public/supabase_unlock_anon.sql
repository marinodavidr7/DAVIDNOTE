-- ==============================================================================
-- DESBLOQUEO DE PERMISOS RLS PARA LECTURA Y ESCRITURA EN VIVO (SUPABASE)
-- ==============================================================================
-- Ejecuta este script en el SQL Editor de tu proyecto en Supabase:
-- https://supabase.com/dashboard/project/njigifrvmpipsqbljuhx/sql/new
--
-- Esto permite que la App Web y el APK lean tus datos reales existentes en Supabase
-- (clientes, movimientos, autorizados, cuentas) y sincronicen en tiempo real.
-- ==============================================================================

-- 1. Habilitar lectura y escritura para la clave anónima (usada por la App)
DROP POLICY IF EXISTS pol_clientes_anon_all ON public.clientes;
CREATE POLICY pol_clientes_anon_all ON public.clientes FOR ALL TO anon USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS pol_autorizados_anon_all ON public.autorizados;
CREATE POLICY pol_autorizados_anon_all ON public.autorizados FOR ALL TO anon USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS pol_movimientos_anon_all ON public.movimientos;
CREATE POLICY pol_movimientos_anon_all ON public.movimientos FOR ALL TO anon USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS pol_usuarios_anon_all ON public.usuarios;
CREATE POLICY pol_usuarios_anon_all ON public.usuarios FOR ALL TO anon USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS pol_datos_colmado_anon_all ON public.datos_colmado;
CREATE POLICY pol_datos_colmado_anon_all ON public.datos_colmado FOR ALL TO anon USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS pol_auditoria_anon_all ON public.auditoria_logs;
CREATE POLICY pol_auditoria_anon_all ON public.auditoria_logs FOR ALL TO anon USING (true) WITH CHECK (true);

-- 2. Conceder permisos DDL/DML a anon
GRANT ALL ON public.clientes TO anon;
GRANT ALL ON public.autorizados TO anon;
GRANT ALL ON public.movimientos TO anon;
GRANT ALL ON public.usuarios TO anon;
GRANT ALL ON public.datos_colmado TO anon;
GRANT ALL ON public.auditoria_logs TO anon;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon;

-- 3. Flexibilizar constraint de numero_cuenta para evitar rechazos por formato
ALTER TABLE public.clientes DROP CONSTRAINT IF EXISTS chk_cliente_cuenta;
ALTER TABLE public.clientes ADD CONSTRAINT chk_cliente_cuenta 
  CHECK (numero_cuenta IS NULL OR length(trim(numero_cuenta)) >= 3);

-- 4. Asignar automáticamente números de cuenta a clientes que tengan numero_cuenta nulo
UPDATE public.clientes 
SET numero_cuenta = 'CU-27001-' || (161000 + COALESCE(NULLIF(regexp_replace(codigo, '\D','','g'), '')::integer, 1))::text
WHERE numero_cuenta IS NULL OR trim(numero_cuenta) = '';
