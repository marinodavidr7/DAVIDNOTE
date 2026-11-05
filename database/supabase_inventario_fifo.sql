-- ==============================================================================
-- COLMAPP: MIGRACIÓN DE INVENTARIO FIFO (PEPS) E INTEGRACIÓN FINANCIERA
-- ==============================================================================
-- Implementa:
-- 1. Tablas de sucursales e inventario por sucursal
-- 2. Secuencia y tabla de lotes de inventario FIFO con cantidad_restante
-- 3. Cuentas y transacciones financieras (Caja General / Compra de Inventario)
-- 4. Función atómica transaccional: public.registrar_entrada_inventario
-- ==============================================================================

-- 1. SUCURSALES
CREATE TABLE IF NOT EXISTS public.sucursales (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre              varchar(150) NOT NULL,
  direccion           text,
  telefono            varchar(50),
  activa              boolean NOT NULL DEFAULT true,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

-- Insertar sucursal principal por defecto si no existe ninguna
INSERT INTO public.sucursales (nombre, activa)
SELECT 'Sucursal Principal', true
WHERE NOT EXISTS (SELECT 1 FROM public.sucursales);

-- 2. EXTENSIONES EN PRODUCTOS (si no existen)
ALTER TABLE public.productos ADD COLUMN IF NOT EXISTS factor_compra numeric(10,2) DEFAULT 1.00;
ALTER TABLE public.productos ADD COLUMN IF NOT EXISTS unidad_compra varchar(50) DEFAULT 'Caja';
ALTER TABLE public.productos ADD COLUMN IF NOT EXISTS factor_venta numeric(10,2) DEFAULT 1.00;
ALTER TABLE public.productos ADD COLUMN IF NOT EXISTS unidad_venta varchar(50) DEFAULT 'Unidad';
ALTER TABLE public.productos ADD COLUMN IF NOT EXISTS costo_bruto numeric(12,2) DEFAULT 0.00;

-- 3. INVENTARIO POR SUCURSAL
CREATE TABLE IF NOT EXISTS public.inventario_sucursal (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  producto_id         bigint NOT NULL REFERENCES public.productos(id) ON DELETE CASCADE,
  sucursal_id         uuid NOT NULL REFERENCES public.sucursales(id) ON DELETE CASCADE,
  stock_actual        numeric(12,2) NOT NULL DEFAULT 0.00,
  stock_minimo        numeric(12,2) NOT NULL DEFAULT 5.00,
  stock_maximo        numeric(12,2) NOT NULL DEFAULT 50.00,
  updated_at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (producto_id, sucursal_id)
);

-- 4. SECUENCIA CORRELATIVA PARA LOTES FIFO (Formato: I-00001, I-00045, etc.)
CREATE SEQUENCE IF NOT EXISTS public.seq_inventario_lote START WITH 1 INCREMENT BY 1;

-- 5. TABLA INVENTARIO (LOTES FIFO / PEPS)
CREATE TABLE IF NOT EXISTS public.inventario (
  id                  bigserial PRIMARY KEY,
  lote_codigo         varchar(50) NOT NULL UNIQUE,
  producto_id         bigint NOT NULL REFERENCES public.productos(id) ON DELETE RESTRICT,
  sucursal_id         uuid REFERENCES public.sucursales(id) ON DELETE SET NULL,
  tipo                varchar(30) NOT NULL, -- 'entrada', 'salida', 'ajuste', 'merma', 'devolucion'
  cantidad            numeric(12,2) NOT NULL,
  cantidad_restante   numeric(12,2) NOT NULL DEFAULT 0.00, -- Base del FIFO para salidas/ventas
  costo               numeric(12,2) NOT NULL DEFAULT 0.00, -- Costo unitario calculado
  stock_anterior      numeric(12,2) NOT NULL DEFAULT 0.00,
  stock_nuevo         numeric(12,2) NOT NULL DEFAULT 0.00,
  proveedor_id        bigint REFERENCES public.proveedores(id) ON DELETE SET NULL,
  factura_referencia  varchar(100),
  notas               text,
  created_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_inventario_prod_fifo ON public.inventario (producto_id, cantidad_restante, created_at)
  WHERE cantidad_restante > 0;
CREATE INDEX IF NOT EXISTS idx_inventario_lote_codigo ON public.inventario (lote_codigo);

-- 6. CUENTAS FINANCIERAS
CREATE TABLE IF NOT EXISTS public.cuentas_financieras (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre              varchar(100) NOT NULL UNIQUE,
  tipo                varchar(50) NOT NULL DEFAULT 'Caja',
  saldo               numeric(14,2) NOT NULL DEFAULT 0.00,
  activa              boolean NOT NULL DEFAULT true,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

-- Crear Caja General por defecto si no existe
INSERT INTO public.cuentas_financieras (nombre, tipo, saldo, activa)
VALUES ('Caja General', 'Caja', 0.00, true)
ON CONFLICT (nombre) DO NOTHING;

-- 7. TRANSACCIONES FINANCIERAS
CREATE TABLE IF NOT EXISTS public.transacciones_financieras (
  id                  bigserial PRIMARY KEY,
  cuenta_id           uuid NOT NULL REFERENCES public.cuentas_financieras(id) ON DELETE RESTRICT,
  categoria           varchar(100) NOT NULL DEFAULT 'Compra de Inventario',
  tipo                varchar(30) NOT NULL, -- 'Gasto', 'Ingreso', 'Transferencia'
  monto               numeric(14,2) NOT NULL,
  referencia          varchar(100), -- Referencia del lote (ej: I-00045) o factura
  descripcion         text,
  fecha               timestamptz NOT NULL DEFAULT now(),
  created_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_transacciones_cuenta ON public.transacciones_financieras (cuenta_id, fecha DESC);
CREATE INDEX IF NOT EXISTS idx_transacciones_ref ON public.transacciones_financieras (referencia);

-- ==============================================================================
-- FUNCIÓN: OBTENER SIGUIENTE CÓDIGO CORRELATIVO DE LOTE (PREVIEW)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.obtener_siguiente_codigo_lote()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_nextval bigint;
BEGIN
  -- Tomamos el último valor de la secuencia sin consumirlo o leemos el contador actual
  SELECT COALESCE(last_value, 1) INTO v_nextval FROM public.seq_inventario_lote;
  IF v_nextval IS NULL THEN
    v_nextval := 1;
  END IF;
  RETURN 'I-' || lpad(v_nextval::text, 5, '0');
END;
$$;

-- ==============================================================================
-- FUNCIÓN TRANSACCIONAL ATÓMICA: REGISTRAR ENTRADA DE INVENTARIO (FIFO + CAJA)
-- ==============================================================================
-- Reglas de Negocio implementadas:
-- A. Conversión y Costo Unitario:
--    costoUnitario = costo / factor_compra
--    stockNuevo = stockActual + cantidad
-- B. Generación de Lote FIFO en 'inventario':
--    tipo = 'entrada', cantidad, cantidad_restante = cantidad (lote abierto FIFO),
--    costo = costoUnitario, stock_anterior, stock_nuevo, sucursal_id.
-- C. Actualización de Stock y Costo del Producto:
--    Actualiza inventario_sucursal y productos (stock y costo si costo > 0).
-- D. Integración Financiera Automática:
--    totalGasto = costoUnitario * cantidad.
--    Inserta en transacciones_financieras (tipo 'Gasto', referencia I-00045).
--    UPDATE cuentas_financieras SET saldo = saldo - totalGasto.
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.registrar_entrada_inventario(
  p_producto_id        bigint,
  p_cantidad           numeric,
  p_costo              numeric,
  p_factor_compra      numeric DEFAULT NULL,
  p_sucursal_id        uuid    DEFAULT NULL,
  p_factura_referencia text    DEFAULT NULL,
  p_proveedor_id       bigint  DEFAULT NULL,
  p_notas              text    DEFAULT NULL,
  p_cuenta_nombre      text    DEFAULT 'Caja General',
  p_categoria_gasto    text    DEFAULT 'Compra de Inventario'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_prod record;
  v_sucursal_id uuid;
  v_factor numeric(12,4);
  v_unidades_entrantes numeric(12,2);
  v_costo_unitario numeric(12,2);
  v_stock_actual numeric(12,2);
  v_stock_nuevo numeric(12,2);
  v_lote_codigo text;
  v_inventario_id bigint;
  v_total_gasto numeric(14,2);
  v_cuenta record;
  v_transaccion_id bigint := NULL;
  v_nuevo_saldo numeric(14,2) := NULL;
BEGIN
  -- Validaciones básicas de entrada
  IF p_producto_id IS NULL THEN
    RAISE EXCEPTION 'El ID de producto es obligatorio';
  END IF;

  IF p_cantidad IS NULL OR p_cantidad <= 0 THEN
    RAISE EXCEPTION 'La cantidad de entrada debe ser mayor a 0';
  END IF;

  -- 1. Bloqueo de fila del producto (evita race conditions en stock y catálogo)
  SELECT * INTO v_prod
  FROM public.productos
  WHERE id = p_producto_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Producto con ID % no encontrado', p_producto_id;
  END IF;

  -- Resolver sucursal activa
  IF p_sucursal_id IS NOT NULL THEN
    v_sucursal_id := p_sucursal_id;
  ELSE
    SELECT id INTO v_sucursal_id
    FROM public.sucursales
    WHERE activa = true
    ORDER BY created_at ASC
    LIMIT 1;

    IF v_sucursal_id IS NULL THEN
      INSERT INTO public.sucursales (nombre, activa)
      VALUES ('Sucursal Principal', true)
      RETURNING id INTO v_sucursal_id;
    END IF;
  END IF;

  -- ==========================================================================
  -- A. CONVERSIÓN Y COSTO UNITARIO
  -- ==========================================================================
  -- Se consulta factor_compra (cant_por_presentacion). Si compras por caja de 12:
  -- costoUnitario = costo / factor_compra
  v_factor := COALESCE(
    NULLIF(p_factor_compra, 0),
    NULLIF(v_prod.factor_compra, 0),
    1.00
  );

  -- Unidades que entran al inventario base = paquetes/cajas * factor de compra
  v_unidades_entrantes := p_cantidad * v_factor;

  IF p_costo IS NOT NULL AND p_costo > 0 THEN
    v_costo_unitario := ROUND((p_costo / v_factor)::numeric, 2);
  ELSE
    v_costo_unitario := 0.00;
  END IF;

  -- Consultar stock actual por sucursal
  SELECT stock_actual INTO v_stock_actual
  FROM public.inventario_sucursal
  WHERE producto_id = p_producto_id AND sucursal_id = v_sucursal_id
  FOR UPDATE;

  IF v_stock_actual IS NULL THEN
    v_stock_actual := COALESCE(v_prod.stock, 0.00);
    INSERT INTO public.inventario_sucursal (
      producto_id,
      sucursal_id,
      stock_actual,
      stock_minimo,
      stock_maximo
    ) VALUES (
      p_producto_id,
      v_sucursal_id,
      v_stock_actual,
      COALESCE(v_prod.stock_minimo, 5.00),
      COALESCE(v_prod.stock_maximo, 50.00)
    )
    ON CONFLICT (producto_id, sucursal_id) DO NOTHING;
  END IF;

  -- stockNuevo = stockActual + unidades_entrantes (ej: 36 + 1*36 = 72)
  v_stock_nuevo := v_stock_actual + v_unidades_entrantes;

  -- ==========================================================================
  -- B. GENERACIÓN DEL LOTE FIFO EN LA TABLA inventario
  -- ==========================================================================
  -- Correlativo de lote tipo I-00045
  v_lote_codigo := 'I-' || lpad(nextval('public.seq_inventario_lote')::text, 5, '0');

  INSERT INTO public.inventario (
    lote_codigo,
    producto_id,
    sucursal_id,
    tipo,
    cantidad,
    cantidad_restante,
    costo,
    stock_anterior,
    stock_nuevo,
    proveedor_id,
    factura_referencia,
    notas,
    created_at
  ) VALUES (
    v_lote_codigo,
    p_producto_id,
    v_sucursal_id,
    'entrada',
    v_unidades_entrantes,
    v_unidades_entrantes, -- Base FIFO: unidades disponibles para consumo futuro a este costo unitario
    v_costo_unitario,
    v_stock_actual,
    v_stock_nuevo,
    p_proveedor_id,
    p_factura_referencia,
    p_notas,
    now()
  )
  RETURNING id INTO v_inventario_id;

  -- ==========================================================================
  -- C. ACTUALIZACIÓN DE STOCK Y COSTO DEL PRODUCTO
  -- ==========================================================================
  -- 1. Stock por sucursal
  UPDATE public.inventario_sucursal
  SET stock_actual = v_stock_nuevo,
      updated_at = now()
  WHERE producto_id = p_producto_id AND sucursal_id = v_sucursal_id;

  -- 2. Costo y stock en catálogo general de productos (suma unidades_entrantes)
  IF p_costo > 0 THEN
    UPDATE public.productos
    SET stock = stock + v_unidades_entrantes,
        costo = v_costo_unitario,
        costo_bruto = p_costo,
        factor_compra = v_factor,
        updated_at = now()
    WHERE id = p_producto_id;
  ELSE
    UPDATE public.productos
    SET stock = stock + v_unidades_entrantes,
        factor_compra = v_factor,
        updated_at = now()
    WHERE id = p_producto_id;
  END IF;

  -- ==========================================================================
  -- D. INTEGRACIÓN FINANCIERA AUTOMÁTICA (Caja General)
  -- ==========================================================================
  IF p_costo > 0 THEN
    -- totalGasto = costoUnitario * unidades_entrantes (o costo * p_cantidad)
    v_total_gasto := ROUND((v_costo_unitario * v_unidades_entrantes)::numeric, 2);

    -- Busca la cuenta financiera "Caja General" con bloqueo de fila
    SELECT * INTO v_cuenta
    FROM public.cuentas_financieras
    WHERE nombre = p_cuenta_nombre
    FOR UPDATE;

    IF NOT FOUND THEN
      INSERT INTO public.cuentas_financieras (nombre, tipo, saldo, activa)
      VALUES (p_cuenta_nombre, 'Caja', 0.00, true)
      RETURNING * INTO v_cuenta;
    END IF;

    -- Registra el movimiento en transacciones_financieras como tipo Gasto
    INSERT INTO public.transacciones_financieras (
      cuenta_id,
      categoria,
      tipo,
      monto,
      referencia,
      descripcion,
      fecha
    ) VALUES (
      v_cuenta.id,
      COALESCE(p_categoria_gasto, 'Compra de Inventario'),
      'Gasto',
      v_total_gasto,
      v_lote_codigo,
      'Entrada Lote ' || v_lote_codigo || ': ' || v_prod.nombre || ' (' || v_unidades_entrantes || ' unds @ RD$ ' || v_costo_unitario || ')',
      now()
    )
    RETURNING id INTO v_transaccion_id;

    -- Descuenta automáticamente el saldo de la cuenta: UPDATE cuentas_financieras SET saldo = saldo - totalGasto
    UPDATE public.cuentas_financieras
    SET saldo = saldo - v_total_gasto,
        updated_at = now()
    WHERE id = v_cuenta.id
    RETURNING saldo INTO v_nuevo_saldo;
  ELSE
    v_total_gasto := 0.00;
  END IF;

  -- Auditoría en auditoria_logs si la tabla existe
  BEGIN
    INSERT INTO public.auditoria_logs (usuario_id, rol, accion, detalle)
    VALUES (
      auth.uid(),
      public.current_user_rol(),
      'ENTRADA_INVENTARIO_FIFO',
      jsonb_build_object(
        'lote_codigo', v_lote_codigo,
        'producto_id', p_producto_id,
        'cantidad_empaque', p_cantidad,
        'unidades_entrantes', v_unidades_entrantes,
        'costo_unitario', v_costo_unitario,
        'total_gasto', v_total_gasto,
        'sucursal_id', v_sucursal_id
      )
    );
  EXCEPTION WHEN OTHERS THEN
    -- No interrumpir la transacción principal si la tabla de auditoría tuviera esquemas diferentes
    NULL;
  END;

  RETURN jsonb_build_object(
    'success', true,
    'lote_codigo', v_lote_codigo,
    'inventario_id', v_inventario_id,
    'producto_id', p_producto_id,
    'producto_nombre', v_prod.nombre,
    'cantidad_empaque', p_cantidad,
    'unidades_entrantes', v_unidades_entrantes,
    'cantidad', v_unidades_entrantes,
    'factor_compra', v_factor,
    'costo_unitario', v_costo_unitario,
    'stock_anterior', v_stock_actual,
    'stock_nuevo', v_stock_nuevo,
    'sucursal_id', v_sucursal_id,
    'total_gasto', v_total_gasto,
    'transaccion_id', v_transaccion_id,
    'nuevo_saldo_cuenta', v_nuevo_saldo
  );
END;
$$;

-- ==============================================================================
-- POLÍTICAS ROW LEVEL SECURITY (RLS)
-- ==============================================================================
ALTER TABLE public.sucursales                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventario_sucursal        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventario                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cuentas_financieras        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transacciones_financieras  ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Staff total en sucursales" ON public.sucursales;
CREATE POLICY "Staff total en sucursales"
  ON public.sucursales FOR ALL TO authenticated
  USING (public.is_staff()) WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "Staff total en inventario_sucursal" ON public.inventario_sucursal;
CREATE POLICY "Staff total en inventario_sucursal"
  ON public.inventario_sucursal FOR ALL TO authenticated
  USING (public.is_staff()) WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "Staff total en inventario" ON public.inventario;
CREATE POLICY "Staff total en inventario"
  ON public.inventario FOR ALL TO authenticated
  USING (public.is_staff()) WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "Staff total en cuentas_financieras" ON public.cuentas_financieras;
CREATE POLICY "Staff total en cuentas_financieras"
  ON public.cuentas_financieras FOR ALL TO authenticated
  USING (public.is_staff()) WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "Staff total en transacciones_financieras" ON public.transacciones_financieras;
CREATE POLICY "Staff total en transacciones_financieras"
  ON public.transacciones_financieras FOR ALL TO authenticated
  USING (public.is_staff()) WITH CHECK (public.is_staff());
