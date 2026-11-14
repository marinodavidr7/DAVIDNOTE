-- ==============================================================================
-- COLMAPP: REPARAR PERMISOS TOTALES DE DESARROLLADOR Y CRUD EN SUPABASE
-- ==============================================================================
-- Resuelve los errores 42501 ("permission denied for table clientes / movimientos")
-- y "new row violates row-level security policy for table productos".
-- Permite que modificaciones, creaciones y eliminaciones se ejecuten sin bloqueos
-- desde la App web, APK y SQL Editor de Supabase.
-- ==============================================================================
-- Instrucciones:
-- 1. Abre el panel de tu proyecto en Supabase: https://supabase.com/dashboard/project/njigifrvmpipsqbljuhx/sql
-- 2. Pega este código completo y presiona "Run" (Ejecutar).
-- ==============================================================================

-- 1. Desactivar RLS restrictivo o recrear políticas abiertas para anon y authenticated
DO $$
DECLARE
  tbl text;
  tablas text[] := ARRAY[
    'clientes',
    'movimientos',
    'autorizados',
    'cuentas',
    'identificadores_cliente',
    'datos_colmado',
    'auditoria_logs',
    'usuarios',
    'productos',
    'categorias',
    'proveedores',
    'combos',
    'ventas',
    'gastos_operativos',
    'lead_times',
    'inventario',
    'cuentas_financieras',
    'transacciones_financieras'
  ];
BEGIN
  FOREACH tbl IN ARRAY tablas
  LOOP
    BEGIN
      -- Habilitar RLS
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);

      -- Eliminar políticas previas para evitar colisiones
      EXECUTE format('DROP POLICY IF EXISTS "allow_all_anon_%s" ON public.%I', tbl, tbl);
      EXECUTE format('DROP POLICY IF EXISTS "allow_all_auth_%s" ON public.%I', tbl, tbl);
      EXECUTE format('DROP POLICY IF EXISTS "pol_anon_all_%s" ON public.%I', tbl, tbl);
      EXECUTE format('DROP POLICY IF EXISTS "pol_auth_all_%s" ON public.%I', tbl, tbl);

      -- Crear política permisiva completa para anon (App/PWA/APK)
      EXECUTE format(
        'CREATE POLICY "allow_all_anon_%s" ON public.%I FOR ALL TO anon USING (true) WITH CHECK (true)',
        tbl, tbl
      );

      -- Crear política permisiva completa para authenticated (Usuarios autenticados / Staff)
      EXECUTE format(
        'CREATE POLICY "allow_all_auth_%s" ON public.%I FOR ALL TO authenticated USING (true) WITH CHECK (true)',
        tbl, tbl
      );

      -- Conceder todos los privilegios DML al rol anónimo y al rol autenticado
      EXECUTE format('GRANT ALL ON public.%I TO anon', tbl);
      EXECUTE format('GRANT ALL ON public.%I TO authenticated', tbl);
    EXCEPTION
      WHEN undefined_table THEN
        NULL; -- Si la tabla no existe en esta versión de esquema, continuar con la siguiente
    END;
  END LOOP;
END $$;

-- 2. Conceder permisos sobre secuencias de IDs automáticos
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

-- 3. Habilitar Replica Identity FULL y agregar a supabase_realtime para sincronización instantánea
DO $$
DECLARE
  t text;
  tablas_rt text[] := ARRAY[
    'clientes',
    'movimientos',
    'autorizados',
    'cuentas',
    'identificadores_cliente',
    'datos_colmado',
    'productos',
    'ventas',
    'gastos_operativos'
  ];
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    CREATE PUBLICATION supabase_realtime;
  END IF;

  FOREACH t IN ARRAY tablas_rt
  LOOP
    BEGIN
      EXECUTE format('ALTER TABLE public.%I REPLICA IDENTITY FULL', t);
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    EXCEPTION
      WHEN undefined_table THEN NULL;
      WHEN duplicate_object THEN NULL;
    END;
  END LOOP;
END $$;

-- 4. Triggers de reversión de saldo al eliminar movimientos (AFTER DELETE)
CREATE OR REPLACE FUNCTION public.revertir_saldo_movimiento_delete()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF OLD.tipo = 'Fiado' THEN
    UPDATE clientes SET saldo = GREATEST(saldo - OLD.monto, 0) WHERE id = OLD.cliente_id;
  ELSIF OLD.tipo = 'Abono' THEN
    UPDATE clientes SET saldo = saldo + OLD.monto WHERE id = OLD.cliente_id;
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_mov_saldo_delete ON public.movimientos;
CREATE TRIGGER trg_mov_saldo_delete
  AFTER DELETE ON public.movimientos
  FOR EACH ROW EXECUTE FUNCTION public.revertir_saldo_movimiento_delete();

-- 5. RPCs para ajustar y recalcular saldo exacto sin bloqueos de permisos
CREATE OR REPLACE FUNCTION public.developer_ajustar_saldo_cliente(p_cliente_id uuid, p_nuevo_saldo numeric)
RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE clientes SET saldo = GREATEST(p_nuevo_saldo, 0) WHERE id = p_cliente_id;
  RETURN GREATEST(p_nuevo_saldo, 0);
END;
$$;
GRANT EXECUTE ON FUNCTION public.developer_ajustar_saldo_cliente(uuid, numeric) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.developer_recalcular_saldo_cliente(p_cliente_id uuid)
RETURNS numeric LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_nuevo_saldo numeric := 0;
BEGIN
  SELECT COALESCE(
    GREATEST(
      SUM(CASE WHEN tipo = 'Fiado' THEN monto ELSE -monto END),
      0
    ),
    0
  )
  INTO v_nuevo_saldo
  FROM movimientos
  WHERE cliente_id = p_cliente_id;

  UPDATE clientes SET saldo = v_nuevo_saldo WHERE id = p_cliente_id;
  RETURN v_nuevo_saldo;
END;
$$;
GRANT EXECUTE ON FUNCTION public.developer_recalcular_saldo_cliente(uuid) TO anon, authenticated;

-- 6. Notificar finalización
SELECT 'Permisos, políticas CRUD, triggers de eliminación y funciones de saldo reparadas exitosamente en Supabase para Colmapp.' as resultado;
