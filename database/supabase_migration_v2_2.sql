-- ==============================================================================
-- COLMAPP v2.2 - SCRIPT DE MIGRACIÓN PARA TU BASE DE DATOS ACTUAL
-- ==============================================================================
-- NO BORRA NINGUNA TABLA EXISTENTE NI TUS DATOS ACTUALES.
-- 1. Agrega a `movimientos` las columnas del POS (ticket, items, método de pago).
-- 2. Crea las nuevas tablas ERP: proveedores, categorías, productos, combos, ventas.
-- 3. Crea las nuevas tablas de Finanzas & Logística: gastos_operativos, lead times.
-- 4. Aplica RLS estricto e inserta los proveedores clave (CND, Kola Real, etc.).
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 0. FUNCIONES HELPER (Si no existen)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.current_user_rol()
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT rol FROM public.usuarios
   WHERE auth_user_id = auth.uid()
     AND activo = true
   LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT COALESCE(public.current_user_rol() IN ('Admin','Desarrollador'), false);
$$;

CREATE OR REPLACE FUNCTION public.is_staff()
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT public.current_user_rol() IN ('Admin','Supervisor','Cajero','Desarrollador');
$$;

GRANT UPDATE ON public.movimientos TO authenticated;

-- ------------------------------------------------------------------------------
-- 1. EXTENDER TABLA EXISTENTE: `movimientos` (Para soporte de POS y Fiados con Items)
-- ------------------------------------------------------------------------------
ALTER TABLE public.movimientos
  ADD COLUMN IF NOT EXISTS ticket_numero text,
  ADD COLUMN IF NOT EXISTS metodo_pago varchar(50) DEFAULT 'Crédito',
  ADD COLUMN IF NOT EXISTS items_compra jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS subtotal numeric(12,2) DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS impuesto numeric(12,2) DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS descuento numeric(12,2) DEFAULT 0.00;

-- ------------------------------------------------------------------------------
-- 2. NUEVA TABLA: `proveedores` (Distribuidores y Camiones de Reparto)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.proveedores (
  id             bigserial PRIMARY KEY,
  nombre         varchar(150) NOT NULL,
  rnc            varchar(30),
  telefono       varchar(30),
  email          varchar(100),
  direccion      text,
  estado         varchar(20) NOT NULL DEFAULT 'Activo',
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_proveedores_updated_at ON public.proveedores;
CREATE TRIGGER trg_proveedores_updated_at
  BEFORE UPDATE ON public.proveedores
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 3. NUEVA TABLA: `categorias` (Departamentos y Marcas del POS)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.categorias (
  id             bigserial PRIMARY KEY,
  nombre         varchar(100) NOT NULL UNIQUE,
  departamento   varchar(100) NOT NULL DEFAULT 'General',
  subcategorias  text[] DEFAULT '{}',
  marcas         text[] DEFAULT '{}',
  activa         boolean NOT NULL DEFAULT true,
  created_at     timestamptz NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------------------------
-- 4. NUEVA TABLA: `productos` (Almacén, Stock, Costos, Precios y Fotos)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.productos (
  id                  bigserial PRIMARY KEY,
  codigo_barras       varchar(100) UNIQUE,
  nombre              varchar(200) NOT NULL,
  descripcion         text,
  departamento        varchar(100) DEFAULT 'General',
  categoria           varchar(100) DEFAULT 'General',
  subcategoria        varchar(100),
  marca               varchar(100),
  precio              numeric(12,2) NOT NULL DEFAULT 0.00,
  precio_mayorista    numeric(12,2) DEFAULT 0.00,
  costo               numeric(12,2) NOT NULL DEFAULT 0.00,
  stock               numeric(12,2) NOT NULL DEFAULT 0.00,
  stock_minimo        numeric(12,2) NOT NULL DEFAULT 5.00,
  stock_maximo        numeric(12,2) NOT NULL DEFAULT 50.00,
  ubicacion           varchar(100),
  proveedor_default   bigint REFERENCES public.proveedores(id) ON DELETE SET NULL,
  unidad_medida       varchar(50) DEFAULT 'Unidad',
  usa_envase          boolean DEFAULT false,
  imagen              text,
  estado              varchar(20) NOT NULL DEFAULT 'Activo',
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_productos_updated_at ON public.productos;
CREATE TRIGGER trg_productos_updated_at
  BEFORE UPDATE ON public.productos
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_productos_codigo_barras ON public.productos(codigo_barras);
CREATE INDEX IF NOT EXISTS idx_productos_categoria     ON public.productos(categoria);

-- ------------------------------------------------------------------------------
-- 5. NUEVA TABLA: `combos` (Kits y Promociones con Descuento)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.combos (
  id                  varchar(100) PRIMARY KEY,
  nombre              varchar(200) NOT NULL,
  descripcion         text,
  categoria           varchar(100) DEFAULT 'Combos',
  precio_combo        numeric(12,2) NOT NULL DEFAULT 0.00,
  precio_regular      numeric(12,2) NOT NULL DEFAULT 0.00,
  descuento_pct       numeric(5,2) DEFAULT 0.00,
  stock_disponible    integer DEFAULT 20,
  imagen              text,
  activo              boolean NOT NULL DEFAULT true,
  componentes         jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------------------------
-- 6. NUEVA TABLA: `ventas` (Historial de Tickets y Facturación del POS)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ventas (
  id                  bigint PRIMARY KEY,
  numero_ticket       varchar(50) NOT NULL UNIQUE,
  fecha               timestamptz NOT NULL DEFAULT now(),
  cliente_id          uuid REFERENCES public.clientes(id) ON DELETE SET NULL,
  cliente_nombre      varchar(150) DEFAULT 'Consumidor Final',
  metodo_pago         varchar(50) NOT NULL DEFAULT 'Efectivo',
  subtotal            numeric(12,2) NOT NULL DEFAULT 0.00,
  impuesto            numeric(12,2) NOT NULL DEFAULT 0.00,
  descuento           numeric(12,2) NOT NULL DEFAULT 0.00,
  total               numeric(12,2) NOT NULL DEFAULT 0.00,
  monto_recibido      numeric(12,2) DEFAULT 0.00,
  cambio              numeric(12,2) DEFAULT 0.00,
  items               jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ventas_fecha ON public.ventas(fecha DESC);

-- ------------------------------------------------------------------------------
-- 7. NUEVA TABLA: `gastos_operativos` (Módulo Finanzas: Luz, Alquiler, Hielo, etc.)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.gastos_operativos (
  id             varchar(100) PRIMARY KEY,
  fecha          date NOT NULL DEFAULT CURRENT_DATE,
  categoria      varchar(50) NOT NULL CHECK (categoria IN ('luz','alquiler','empleados','hielo_gas','transporte','mantenimiento','otro')),
  concepto       varchar(255) NOT NULL,
  monto          numeric(12,2) NOT NULL CHECK (monto > 0),
  metodo_pago    varchar(50) NOT NULL DEFAULT 'Efectivo',
  created_at     timestamptz NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------------------------
-- 8. NUEVA TABLA: `configuracion_lead_times` (Logística ROP: CND 7d, Kola Real 3.5d)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.configuracion_lead_times (
  id                 varchar(50) PRIMARY KEY,
  proveedor          varchar(150) NOT NULL,
  lead_time_dias     numeric(4,1) NOT NULL DEFAULT 4.0,
  frecuencia_visitas varchar(100) NOT NULL,
  dias_entrega       varchar(100),
  telefono_whatsapp  varchar(30),
  updated_at         timestamptz NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------------------------
-- 9. SEGURIDAD: ACTIVAR RLS Y POLÍTICAS EN LAS NUEVAS TABLAS
-- ------------------------------------------------------------------------------
ALTER TABLE public.proveedores              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categorias               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.productos                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.combos                   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ventas                   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gastos_operativos        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.configuracion_lead_times ENABLE ROW LEVEL SECURITY;

-- Políticas para personal autenticado (Admin, Cajero, Supervisor)
DROP POLICY IF EXISTS "Staff tiene acceso a Proveedores" ON public.proveedores;
CREATE POLICY "Staff tiene acceso a Proveedores"
  ON public.proveedores FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "Staff tiene acceso a Categorias" ON public.categorias;
CREATE POLICY "Staff tiene acceso a Categorias"
  ON public.categorias FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "Staff tiene acceso a Productos" ON public.productos;
CREATE POLICY "Staff tiene acceso a Productos"
  ON public.productos FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "Staff tiene acceso a Combos" ON public.combos;
CREATE POLICY "Staff tiene acceso a Combos"
  ON public.combos FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "Staff tiene acceso a Ventas" ON public.ventas;
CREATE POLICY "Staff tiene acceso a Ventas"
  ON public.ventas FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "Staff tiene acceso a Gastos" ON public.gastos_operativos;
CREATE POLICY "Staff tiene acceso a Gastos"
  ON public.gastos_operativos FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

DROP POLICY IF EXISTS "Staff tiene acceso a LeadTimes" ON public.configuracion_lead_times;
CREATE POLICY "Staff tiene acceso a LeadTimes"
  ON public.configuracion_lead_times FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

-- ------------------------------------------------------------------------------
-- 10. DATOS INICIALES (SEED DATA: Proveedores dominicanos y Frecuencias)
-- ------------------------------------------------------------------------------
INSERT INTO public.proveedores (id, nombre, rnc, telefono, estado)
VALUES
  (1, 'Cervecería Nacional Dominicana', '101-00000-3', '809-555-0103', 'Activo'),
  (2, 'Kola Real / Industrias San Miguel', '101-00000-4', '809-555-0104', 'Activo'),
  (3, 'Mercasid / Induveca', '101-00000-2', '809-555-0102', 'Activo'),
  (4, 'Pasteurizadora Rica', '101-00000-5', '809-555-0105', 'Activo'),
  (5, 'Distribuidora Principal / General', '101-00000-1', '809-555-0101', 'Activo')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.configuracion_lead_times (id, proveedor, lead_time_dias, frecuencia_visitas, dias_entrega)
VALUES
  ('cerveceria', 'Cervecería Nacional Dominicana', 7.0, '1 vez por semana', 'Lunes o Jueves (Camión CND)'),
  ('kolareal', 'Kola Real / San Miguel', 3.5, '2 veces por semana', 'Martes y Viernes (Camión ISM)'),
  ('mercasid', 'Mercasid / Induveca', 4.0, '1-2 veces por semana', 'Miércoles'),
  ('rica', 'Pasteurizadora Rica', 3.0, '2 veces por semana', 'Lunes y Jueves'),
  ('general', 'Distribuidor General / Otros', 4.0, '1 vez por semana', 'Semanal')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.categorias (id, nombre, departamento, subcategorias, marcas)
VALUES
  (1, 'Bebidas y Cervezas', 'Alimentos y Bebidas', ARRAY['Cervezas','Refrescos','Jugos','Agua'], ARRAY['Presidente','Bohemia','Kola Real','Frutop']),
  (2, 'Abarrotes y Granos', 'Abarrotes y Colmado', ARRAY['Arroz','Habichuelas','Aceite','Harina'], ARRAY['La Garza','Crisol']),
  (3, 'Lácteos y Embutidos', 'Lácteos y Embutidos', ARRAY['Queso','Salami','Leche'], ARRAY['Induveca','Rica']),
  (4, 'Cuidado Personal y Limpieza', 'General', ARRAY['Jabón','Detergente','Papel'], ARRAY['Ariel','Protex'])
ON CONFLICT (id) DO NOTHING;
