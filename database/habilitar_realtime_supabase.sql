-- ==============================================================================
-- COLMAPP: Habilitar Supabase Realtime (WebSockets) para Sincronización en Vivo
-- ==============================================================================
-- Instrucciones:
-- 1. Ve a tu panel de Supabase: https://supabase.com/dashboard/project/_/sql
-- 2. Abre el SQL Editor, pega este script completo y haz clic en "Run".
-- 3. Una vez ejecutado, Supabase transmitirá los cambios de movimientos, clientes,
--    abonos y datos instantáneamente sin necesidad de sondeo.
-- ==============================================================================

-- 1. Configurar Replica Identity FULL en las tablas para que envíen el payload completo
ALTER TABLE IF EXISTS public.clientes REPLICA IDENTITY FULL;
ALTER TABLE IF EXISTS public.movimientos REPLICA IDENTITY FULL;
ALTER TABLE IF EXISTS public.autorizados REPLICA IDENTITY FULL;
ALTER TABLE IF EXISTS public.cuentas REPLICA IDENTITY FULL;
ALTER TABLE IF EXISTS public.identificadores_cliente REPLICA IDENTITY FULL;
ALTER TABLE IF EXISTS public.datos_colmado REPLICA IDENTITY FULL;

-- 2. Asegurar que la publicación 'supabase_realtime' contenga todas las tablas del colmado
DO $$
DECLARE
  t text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    EXECUTE 'CREATE PUBLICATION supabase_realtime';
  END IF;

  FOREACH t IN ARRAY ARRAY[
    'clientes',
    'movimientos',
    'autorizados',
    'cuentas',
    'identificadores_cliente',
    'datos_colmado'
  ]
  LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    EXCEPTION
      WHEN duplicate_object THEN NULL;
      WHEN undefined_table THEN NULL;
    END;
  END LOOP;
END $$;
