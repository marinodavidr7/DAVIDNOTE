-- ==============================================================================
-- HISTORIAL DE CAMBIOS DE PRECIOS Y COSTOS (MÓDULO DE INVENTARIO)
-- ==============================================================================
-- Registra quién, cuándo y los montos anteriores y nuevos de cada ajuste de precio
-- o costo en el catálogo y movimientos de almacén.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.historial_cambios_precios (
  id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  producto_id               bigint NOT NULL,
  producto_nombre           text NOT NULL,
  precio_anterior           numeric(12,2) NOT NULL DEFAULT 0.00,
  precio_nuevo              numeric(12,2) NOT NULL DEFAULT 0.00,
  costo_anterior            numeric(12,2) DEFAULT 0.00,
  costo_nuevo               numeric(12,2) DEFAULT 0.00,
  precio_mayorista_anterior numeric(12,2) DEFAULT 0.00,
  precio_mayorista_nuevo    numeric(12,2) DEFAULT 0.00,
  usuario                   text NOT NULL,
  usuario_rol               text DEFAULT 'Admin',
  motivo                    text DEFAULT 'Ajuste de precio',
  detalles                  text,
  created_at                timestamptz DEFAULT now()
);

-- Índices para búsquedas rápidas por producto y fecha
CREATE INDEX IF NOT EXISTS idx_historial_precios_producto ON public.historial_cambios_precios(producto_id);
CREATE INDEX IF NOT EXISTS idx_historial_precios_fecha ON public.historial_cambios_precios(created_at DESC);

-- Habilitar RLS
ALTER TABLE public.historial_cambios_precios ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Permitir gestión de historial a usuarios autenticados" ON public.historial_cambios_precios;
CREATE POLICY "Permitir gestión de historial a usuarios autenticados"
  ON public.historial_cambios_precios
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Permitir lectura de historial" ON public.historial_cambios_precios;
CREATE POLICY "Permitir lectura de historial"
  ON public.historial_cambios_precios
  FOR SELECT
  TO anon, authenticated
  USING (true);

GRANT ALL ON public.historial_cambios_precios TO authenticated;
GRANT SELECT ON public.historial_cambios_precios TO anon;
