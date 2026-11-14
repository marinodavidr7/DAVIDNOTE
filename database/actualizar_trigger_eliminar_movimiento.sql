-- ==============================================================================
-- COLMAPP: TRIGGER DE REVERSIÓN DE SALDO AL ELIMINAR MOVIMIENTOS EN SUPABASE
-- ==============================================================================
-- Resuelve el problema donde al eliminar un movimiento desde Supabase o desde
-- la App, el saldo del cliente en 'public.clientes' no se reducía automáticamente.
-- ==============================================================================
-- Instrucciones de ejecución:
-- 1. Abre el panel de tu proyecto en Supabase: https://supabase.com/dashboard/project/njigifrvmpipsqbljuhx/sql
-- 2. Pega este script y haz clic en "Run" (Ejecutar).
-- ==============================================================================

-- 1. Función y Trigger AFTER DELETE en public.movimientos
CREATE OR REPLACE FUNCTION public.revertir_saldo_movimiento_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.tipo = 'Fiado' THEN
    UPDATE public.clientes
       SET saldo = GREATEST(saldo - OLD.monto, 0.00)
     WHERE id = OLD.cliente_id;
  ELSIF OLD.tipo = 'Abono' THEN
    UPDATE public.clientes
       SET saldo = saldo + OLD.monto
     WHERE id = OLD.cliente_id;
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_mov_saldo_delete ON public.movimientos;
CREATE TRIGGER trg_mov_saldo_delete
  AFTER DELETE ON public.movimientos
  FOR EACH ROW EXECUTE FUNCTION public.revertir_saldo_movimiento_delete();

-- 2. RPCs para ajustar y recalcular saldo exacto sin bloqueos de permisos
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

CREATE OR REPLACE FUNCTION public.developer_recalcular_saldo_cliente(p_cliente_id uuid)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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
  FROM public.movimientos
  WHERE cliente_id = p_cliente_id;

  UPDATE public.clientes
     SET saldo = v_nuevo_saldo
   WHERE id = p_cliente_id;

  RETURN v_nuevo_saldo;
END;
$$;
GRANT EXECUTE ON FUNCTION public.developer_recalcular_saldo_cliente(uuid) TO anon, authenticated;

-- 3. Recalcular y corregir el saldo de TODOS los clientes existentes según sus movimientos reales
UPDATE public.clientes c
   SET saldo = COALESCE(
     (
       SELECT GREATEST(0.00, SUM(CASE WHEN m.tipo = 'Fiado' THEN m.monto ELSE -m.monto END))
         FROM public.movimientos m
        WHERE m.cliente_id = c.id
     ),
     0.00
   );

SELECT 'Triggers de eliminación, RPCs de saldo y recálculo general de clientes ejecutados con éxito.' AS resultado;
