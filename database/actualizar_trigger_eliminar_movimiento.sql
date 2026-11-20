-- ==============================================================================
-- COLMAPP: RECALCULAR FIFO DEL SALDO DEL CLIENTE AL INSERTAR/EDITAR/ELIMINAR MOVIMIENTOS
-- ==============================================================================
-- Resuelve por qué el Portal del Cliente no mostraba la misma deuda que el Admin
-- después de borrar o editar un movimiento y un abono:
--   * El Admin recalcula el FIFO localmente (suma los saldo_pendiente vivos).
--   * El Portal lee clientes.saldo en Supabase, que quedaba desfasado porque el
--     trigger anterior solo revertía deltas en AFTER DELETE y no recalculaba
--     saldo_pendiente/monto_pagado/pagado de los demás movimientos.
--
-- Este script instala el motor FIFO completo y lo ejecuta para TODOS los clientes:
--   1. Reescribe UNA SOLA VEZ el estado FIFO de todos los clientes existentes.
--   2. Instala recalcular_fifo_cliente(p_cliente_id): rehace el reparto FIFO de
--      abonos sobre fiados de crédito, actualiza saldo_pendiente/monto_pagado/pagado
--      de cada movimiento y fija clientes.saldo = suma de fiados de crédito pendientes.
--   3. Instala triggers AFTER INSERT/UPDATE/DELETE en public.movimientos que llaman
--      al motor automáticamente. Los inserts/updates hechos dentro del motor no
--      reentran al trigger (guardia de sesión 'colmapp.fifo_ok').
--
-- Instrucciones:
-- 1. Abre el panel de tu proyecto: https://supabase.com/dashboard/project/njigifrvmpipsqbljuhx/sql
-- 2. Pega este script y haz clic en "Run".
-- ==============================================================================

-- ──────────────────────────────────────────────────────────────────────────────
-- 0. Reemplazar el trigger de delta aritmético por el motor FIFO completo.
--    (El delta revertía sumas pero no reescribía saldo_pendiente/pagado, por eso
--    los fiados seguían marcados como pagados después de borrar el abono.)
-- ──────────────────────────────────────────────────────────────────────────────
DROP TRIGGER IF EXISTS trg_mov_saldo ON public.movimientos;
DROP TRIGGER IF EXISTS trg_mov_saldo_delete ON public.movimientos;
DROP TRIGGER IF EXISTS trg_mov_fifo_recalc ON public.movimientos;

-- ──────────────────────────────────────────────────────────────────────────────
-- 1. Motor FIFO para UN cliente. Devuelve el saldo resultante.
--    (Es la misma regla que el admin local: fiados en crédito reales, abonos en
--    orden cronológico de fecha más antigua a más reciente.)
--    Excluye compras de contado (método Efectivo/Tarjeta/Transferencia u
--    observaciones "compra de contado..."): no generan deuda crediticia.
-- ──────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.recalcular_fifo_cliente(p_cliente_id uuid)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_abono record;
  v_fiado record;
  v_restante numeric(12,2);
  v_aplicar numeric(12,2);
  v_nuevo_saldo numeric(12,2) := 0;
BEGIN
  -- Evitar recursión: el propio motor actualiza public.movimientos.
  PERFORM set_config('colmapp.fifo_ok', '1', true);

  -- 1. Reset: los fiados de crédito vuelven a su monto completo.
  FOR v_fiado IN
    SELECT id, monto
      FROM public.movimientos
     WHERE cliente_id = p_cliente_id
       AND tipo = 'Fiado'
       AND lower(coalesce(metodo_pago, 'Crédito')) NOT IN ('efectivo', 'tarjeta', 'transferencia')
       AND lower(coalesce(observaciones, '')) NOT LIKE 'compra de contado%'
  LOOP
    UPDATE public.movimientos
       SET saldo_pendiente = v_fiado.monto,
           monto_pagado = 0,
           pagado = false
     WHERE id = v_fiado.id;
  END LOOP;

  -- 2. FIFO: aplicar los abonos cronológicamente sobre los fiados de crédito.
  FOR v_abono IN
    SELECT id, monto
      FROM public.movimientos
     WHERE cliente_id = p_cliente_id
       AND tipo = 'Abono'
     ORDER BY fecha_hora ASC, codigo ASC NULLS LAST, id ASC
  LOOP
    v_restante := v_abono.monto;
    FOR v_fiado IN
      SELECT id, saldo_pendiente
        FROM public.movimientos
       WHERE cliente_id = p_cliente_id
         AND tipo = 'Fiado'
         AND saldo_pendiente > 0
         AND lower(coalesce(metodo_pago, 'Crédito')) NOT IN ('efectivo', 'tarjeta', 'transferencia')
         AND lower(coalesce(observaciones, '')) NOT LIKE 'compra de contado%'
       ORDER BY fecha_hora ASC, codigo ASC NULLS LAST, id ASC
    LOOP
      EXIT WHEN v_restante <= 0.009;
      v_aplicar := least(v_restante, v_fiado.saldo_pendiente);
      UPDATE public.movimientos
         SET saldo_pendiente = greatest(saldo_pendiente - v_aplicar, 0),
             monto_pagado = monto_pagado + v_aplicar,
             pagado = (saldo_pendiente - v_aplicar) <= 0.009
       WHERE id = v_fiado.id;
      v_restante := v_restante - v_aplicar;
    END LOOP;
  END LOOP;

  -- 3. Saldo del cliente = suma de pendientes de fiados de crédito.
  SELECT coalesce(sum(m.saldo_pendiente), 0)
    INTO v_nuevo_saldo
    FROM public.movimientos m
   WHERE m.cliente_id = p_cliente_id
     AND m.tipo = 'Fiado'
     AND lower(coalesce(m.metodo_pago, 'Crédito')) NOT IN ('efectivo', 'tarjeta', 'transferencia')
     AND lower(coalesce(m.observaciones, '')) NOT LIKE 'compra de contado%';

  UPDATE public.clientes
     SET saldo = greatest(v_nuevo_saldo, 0)
   WHERE id = p_cliente_id;

  RETURN greatest(v_nuevo_saldo, 0);
END;
$$;
GRANT EXECUTE ON FUNCTION public.recalcular_fifo_cliente(uuid) TO anon, authenticated;

-- ──────────────────────────────────────────────────────────────────────────────
-- 2. Trigger AFTER INSERT/UPDATE/DELETE en public.movimientos.
--    Recalcula automáticamente el cliente afectado. El motor no reentra (guardia).
-- ──────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.trg_movimiento_fifo_recalc()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cid uuid;
BEGIN
  IF current_setting('colmapp.fifo_ok', true) = '1' THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
  END IF;

  v_cid := CASE WHEN TG_OP = 'DELETE' THEN OLD.cliente_id ELSE NEW.cliente_id END;
  PERFORM public.recalcular_fifo_cliente(v_cid);

  IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END;
$$;

DROP TRIGGER IF EXISTS trg_mov_fifo_recalc ON public.movimientos;
CREATE TRIGGER trg_mov_fifo_recalc
  AFTER INSERT OR UPDATE OR DELETE ON public.movimientos
  FOR EACH ROW EXECUTE FUNCTION public.trg_movimiento_fifo_recalc();

-- ──────────────────────────────────────────────────────────────────────────────
-- 3. developer_recalcular_saldo_cliente ahora usa el motor FIFO (compatibilidad
--    con el código existente y con el SQL Editor).
-- ──────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.developer_recalcular_saldo_cliente(p_cliente_id uuid)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN public.recalcular_fifo_cliente(p_cliente_id);
END;
$$;
GRANT EXECUTE ON FUNCTION public.developer_recalcular_saldo_cliente(uuid) TO anon, authenticated;

-- ──────────────────────────────────────────────────────────────────────────────
-- 4. developer_ajustar_saldo_cliente se conserva tal cual (utilidad puntual del
--    desarrollador); no afecta al motor FIFO: las correcciones se hacen desde
--    movimientos y se reflejan con el recálculo automático.
-- ──────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.developer_ajustar_saldo_cliente(p_cliente_id uuid, p_nuevo_saldo numeric)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.clientes
     SET saldo = GREATEST(p_nuevo_saldo, 0.00)
   WHERE id = p_cliente_id;
  RETURN GREATEST(p_nuevo_saldo, 0.00);
END;
$$;
GRANT EXECUTE ON FUNCTION public.developer_ajustar_saldo_cliente(uuid, numeric) TO anon, authenticated;

-- ──────────────────────────────────────────────────────────────────────────────
-- 5. Recalcular FIFO para TODOS los clientes existentes (corregir datos guardados).
-- ──────────────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN SELECT DISTINCT cliente_id FROM public.movimientos LOOP
    PERFORM public.recalcular_fifo_cliente(r.cliente_id);
  END LOOP;
END $$;

SELECT 'recalcular_fifo_cliente instalado y ejecutado para todos los clientes. El Portal y el Admin muestran ahora el mismo saldo.' AS resultado;

-- ──────────────────────────────────────────────────────────────────────────────
-- 6. Auditoría y recálculo masivo de saldos (atómico en base de datos).
--    Devuelve jsonb con: revisados, corregidos[] (cliente_id, total_fiados,
--    total_abonos, saldo_anterior, saldo_nuevo, diferencia) y detalle por cliente
--    auditado. Recalcula TODOS los clientes, o solo p_cliente_id si se pasa uno.
-- ──────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.auditar_y_recalcular_saldos_masivo(p_cliente_id uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r record;
  v_reporte jsonb := '[]'::jsonb;
  v_revisados int := 0;
  v_anterior numeric(12,2);
  v_nuevo numeric(12,2);
  v_fiados numeric(12,2);
  v_abonos numeric(12,2);
BEGIN
  FOR r IN
    SELECT id
      FROM public.clientes
     WHERE (p_cliente_id IS NULL OR id = p_cliente_id)
     ORDER BY id
  LOOP
    v_fiados := (
      SELECT coalesce(sum(m.monto), 0)
        FROM public.movimientos m
       WHERE m.cliente_id = r.id
         AND m.tipo = 'Fiado'
         AND lower(coalesce(m.metodo_pago, 'Crédito')) NOT IN ('efectivo', 'tarjeta', 'transferencia')
         AND lower(coalesce(m.observaciones, '')) NOT LIKE 'compra de contado%'
    );

    v_abonos := (
      SELECT coalesce(sum(m.monto), 0)
        FROM public.movimientos m
       WHERE m.cliente_id = r.id
         AND m.tipo = 'Abono'
    );

    v_anterior := (SELECT saldo FROM public.clientes WHERE id = r.id);
    v_nuevo := public.recalcular_fifo_cliente(r.id);
    v_revisados := v_revisados + 1;

    IF abs(v_nuevo - coalesce(v_anterior, 0)) >= 0.005 THEN
      v_reporte := v_reporte || jsonb_build_object(
        'cliente_id', r.id,
        'total_fiados', v_fiados,
        'total_abonos', v_abonos,
        'saldo_anterior', coalesce(v_anterior, 0),
        'saldo_nuevo', v_nuevo,
        'diferencia', v_nuevo - coalesce(v_anterior, 0)
      );
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'revisados', v_revisados,
    'corregidos', v_reporte
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.auditar_y_recalcular_saldos_masivo(uuid) TO anon, authenticated;

SELECT 'auditar_y_recalcular_saldos_masivo instalado. Puedes ejecutar: select public.auditar_y_recalcular_saldos_masivo();' AS resultado;
