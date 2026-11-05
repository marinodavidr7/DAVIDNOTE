-- ==============================================================================
-- CORRECCIÓN DE POLÍTICAS RLS PARA TABLA PRODUCTOS EN SUPABASE
-- ==============================================================================
-- Resuelve el error 42501 (new row violates row-level security policy for table "productos")
-- Permite que los usuarios autenticados (personal del colmado) puedan crear,
-- actualizar y eliminar productos sin bloqueos, y que la consulta esté habilitada.
-- ==============================================================================

-- 1. Habilitar RLS en productos
ALTER TABLE public.productos ENABLE ROW LEVEL SECURITY;

-- 2. Eliminar políticas restrictivas previas
DROP POLICY IF EXISTS "Staff tiene acceso a Productos" ON public.productos;
DROP POLICY IF EXISTS "Lectura de productos" ON public.productos;
DROP POLICY IF EXISTS "Permitir gestión de productos a usuarios autenticados" ON public.productos;
DROP POLICY IF EXISTS "Permitir lectura de productos" ON public.productos;

-- 3. Permitir a todo usuario autenticado operar sobre productos
CREATE POLICY "Permitir gestión de productos a usuarios autenticados"
  ON public.productos
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- 4. Permitir lectura pública (anon y authenticated) del catálogo de productos
CREATE POLICY "Permitir lectura de productos"
  ON public.productos
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- 5. Asegurar privilegios en la tabla y secuencias
GRANT ALL ON public.productos TO authenticated;
GRANT SELECT ON public.productos TO anon;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
