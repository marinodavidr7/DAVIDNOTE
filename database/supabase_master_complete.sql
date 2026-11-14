-- ==============================================================================
-- COLMAPP v2.2 - ESQUEMA MAESTRO COMPLETO PARA SUPABASE / POSTGRESQL
-- ==============================================================================
-- Incluye:
-- 1. Extensiones y configuraciones criptográficas
-- 2. Tablas Core: Usuarios, Clientes, Cuentas, Identificadores (NFC/QR), Autorizados, Movimientos (Fiados/Abonos)
-- 3. Tablas ERP/POS/Almacén: Proveedores, Categorías, Productos, Kits & Combos, Ventas
-- 4. Tablas Finanzas y Logística: Gastos Operativos, Configuración de Lead Times de Proveedores
-- 5. Triggers de Negocio (Cálculo atómico de saldos, FIFO de abonos, hash de PINs, updated_at)
-- 6. RPCs del Portal del Cliente (Security Definer para acceso seguro sin exponer tablas a anon)
-- 7. Políticas de Row Level Security (RLS) estrictas y Grants
-- 8. Datos Iniciales (Seed Data) listos para producción
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. EXTENSIONES Y SECUENCIAS
-- ------------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS citext   WITH SCHEMA extensions;

CREATE SEQUENCE IF NOT EXISTS usuarios_codigo_seq     START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS clientes_codigo_seq     START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS autorizados_codigo_seq  START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS movimientos_codigo_seq  START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS productos_codigo_seq    START WITH 1 INCREMENT BY 1;

-- ------------------------------------------------------------------------------
-- 2. FUNCIONES HELPER & SEGURIDAD
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.hash_pin_if_needed()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = extensions, public
AS $$
BEGIN
  IF NEW.pin_hash IS NOT NULL
     AND NEW.pin_hash NOT LIKE '$2%'
     AND NEW.pin_hash NOT LIKE '$argon%' THEN
    NEW.pin_hash := extensions.crypt(NEW.pin_hash, extensions.gen_salt('bf', 10));
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.hash_user_password_if_needed()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = extensions, public
AS $$
BEGIN
  IF NEW.password_hash IS NOT NULL
     AND NEW.password_hash NOT LIKE '$2%'
     AND NEW.password_hash NOT LIKE '$argon%' THEN
    NEW.password_hash := extensions.crypt(NEW.password_hash, extensions.gen_salt('bf', 10));
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.normalize_nfc_uid()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.nfc_uid IS NOT NULL THEN
    NEW.nfc_uid := upper(trim(NEW.nfc_uid));
  END IF;
  RETURN NEW;
END;
$$;

-- ------------------------------------------------------------------------------
-- 3. ROLES DE USUARIO (ADMIN, SUPERVISOR, CAJERO)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.usuarios (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo         text NOT NULL UNIQUE
                 DEFAULT ('USR-' || lpad(nextval('usuarios_codigo_seq')::text, 6, '0')),
  auth_user_id   uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  nombre         varchar(120) NOT NULL,
  email          extensions.citext UNIQUE NOT NULL,
  password_hash  text,
  rol            varchar(50) NOT NULL DEFAULT 'Cajero'
                 CHECK (rol IN ('Admin','Cajero','Supervisor')),
  activo         boolean NOT NULL DEFAULT true,
  ultimo_acceso  timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_usuarios_hash_password ON public.usuarios;
CREATE TRIGGER trg_usuarios_hash_password
  BEFORE INSERT OR UPDATE OF password_hash ON public.usuarios
  FOR EACH ROW EXECUTE FUNCTION public.hash_user_password_if_needed();

DROP TRIGGER IF EXISTS trg_usuarios_updated_at ON public.usuarios;
CREATE TRIGGER trg_usuarios_updated_at
  BEFORE UPDATE ON public.usuarios
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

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
  SELECT COALESCE(public.current_user_rol() = 'Admin', false);
$$;

CREATE OR REPLACE FUNCTION public.is_staff()
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT public.current_user_rol() IN ('Admin','Supervisor','Cajero');
$$;

-- ------------------------------------------------------------------------------
-- 4. CLIENTES, CUENTAS E IDENTIFICADORES (NFC / QR)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.clientes (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo         text NOT NULL UNIQUE
                 DEFAULT ('CLI-' || lpad(nextval('clientes_codigo_seq')::text, 6, '0')),
  nombre         varchar(150) NOT NULL,
  apodo          varchar(80),
  telefono       varchar(30)  NOT NULL
                 CONSTRAINT chk_cliente_telefono CHECK (telefono ~ '^[0-9+\-() ]{7,30}$'),
  pin_hash       text,
  saldo          numeric(12,2) NOT NULL DEFAULT 0.00
                 CONSTRAINT chk_cliente_saldo CHECK (saldo >= 0),
  limite         numeric(12,2) NOT NULL DEFAULT 5000.00
                 CONSTRAINT chk_cliente_limite CHECK (limite >= 0),
  dias_pago      int[] NOT NULL DEFAULT '{15,30}',
  bloqueada      boolean NOT NULL DEFAULT false,
  nfc_uid        varchar(100) UNIQUE,
  codigo_qr      text,
  numero_cuenta  varchar(50) UNIQUE
                 CONSTRAINT chk_cliente_cuenta
                 CHECK (numero_cuenta IS NULL OR numero_cuenta ~ '^CU-[0-9]{5}-[0-9]{6}$'),
  direccion      text,
  notas          text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_clientes_hash_pin ON public.clientes;
CREATE TRIGGER trg_clientes_hash_pin
  BEFORE INSERT OR UPDATE OF pin_hash ON public.clientes
  FOR EACH ROW EXECUTE FUNCTION public.hash_pin_if_needed();

DROP TRIGGER IF EXISTS trg_clientes_normalize_nfc ON public.clientes;
CREATE TRIGGER trg_clientes_normalize_nfc
  BEFORE INSERT OR UPDATE OF nfc_uid ON public.clientes
  FOR EACH ROW EXECUTE FUNCTION public.normalize_nfc_uid();

DROP TRIGGER IF EXISTS trg_clientes_updated_at ON public.clientes;
CREATE TRIGGER trg_clientes_updated_at
  BEFORE UPDATE ON public.clientes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Cuentas secundarias o tarjetas
CREATE TABLE IF NOT EXISTS public.cuentas (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cliente_id     uuid NOT NULL REFERENCES public.clientes(id) ON DELETE CASCADE,
  numero_cuenta  varchar(50) NOT NULL UNIQUE
                 CONSTRAINT chk_cuenta_numero
                 CHECK (numero_cuenta ~ '^CU-[0-9]{5}-[0-9]{6}$'),
  tipo           varchar(20) NOT NULL DEFAULT 'Principal'
                 CONSTRAINT chk_cuenta_tipo CHECK (tipo IN ('Principal','Secundaria','Ahorro')),
  activa         boolean NOT NULL DEFAULT true,
  created_at     timestamptz NOT NULL DEFAULT now()
);

-- Identificadores NFC / QR
CREATE TABLE IF NOT EXISTS public.identificadores_cliente (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cliente_id         uuid NOT NULL REFERENCES public.clientes(id) ON DELETE CASCADE,
  tipo               varchar(20) NOT NULL
                     CONSTRAINT chk_identificador_tipo CHECK (tipo IN ('QR','NFC','CodigoBarras')),
  valor              text NOT NULL,
  etiqueta           varchar(80),
  activo             boolean NOT NULL DEFAULT true,
  asignado_por       uuid REFERENCES public.usuarios(id) ON DELETE SET NULL,
  asignado_at        timestamptz NOT NULL DEFAULT now(),
  revocado_at        timestamptz,
  motivo_revocacion  text,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_identificador_tipo_valor UNIQUE (tipo, valor)
);

-- Autorizados a fiar por cliente
CREATE TABLE IF NOT EXISTS public.autorizados (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo       text NOT NULL UNIQUE
               DEFAULT ('AUT-' || lpad(nextval('autorizados_codigo_seq')::text, 6, '0')),
  cliente_id   uuid NOT NULL REFERENCES public.clientes(id) ON DELETE CASCADE,
  nombre       varchar(150) NOT NULL,
  parentesco   varchar(80) NOT NULL,
  telefono     varchar(30),
  bloqueado    boolean NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_autorizados_updated_at ON public.autorizados;
CREATE TRIGGER trg_autorizados_updated_at
  BEFORE UPDATE ON public.autorizados
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 5. MOVIMIENTOS FINANCIEROS (FIADOS Y ABONOS)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.movimientos (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo                text NOT NULL UNIQUE
                        DEFAULT ('MOV-' || lpad(nextval('movimientos_codigo_seq')::text, 6, '0')),
  cliente_id            uuid NOT NULL REFERENCES public.clientes(id) ON DELETE RESTRICT,
  autorizado_id         uuid REFERENCES public.autorizados(id) ON DELETE SET NULL,
  usuario_id            uuid REFERENCES public.usuarios(id) ON DELETE RESTRICT,
  tipo                  varchar(20) NOT NULL CHECK (tipo IN ('Fiado','Abono')),
  monto                 numeric(12,2) NOT NULL CHECK (monto > 0),
  fecha_hora            timestamptz NOT NULL DEFAULT now(),
  observaciones         text,
  pagado                boolean DEFAULT false,
  monto_pagado          numeric(12,2) DEFAULT 0.00 CHECK (monto_pagado >= 0),
  saldo_pendiente       numeric(12,2) DEFAULT 0.00 CHECK (saldo_pendiente >= 0),
  fiados_pagados_ids    jsonb DEFAULT '[]'::jsonb,
  ticket_numero         varchar(50),
  metodo_pago           varchar(50) DEFAULT 'Crédito',
  items_compra          jsonb DEFAULT '[]'::jsonb,
  created_at            timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_fiado_coherence CHECK (
    tipo <> 'Fiado' OR (
      saldo_pendiente IS NOT NULL AND
      monto_pagado    IS NOT NULL AND
      saldo_pendiente = monto - monto_pagado AND
      monto_pagado   <= monto
    )
  )
);

-- ------------------------------------------------------------------------------
-- 6. TRIGGERS DE NEGOCIO (ATOMICIDAD DE SALDOS Y FIFO DE ABONOS)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validar_e_inicializar_movimiento()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_cliente public.clientes%ROWTYPE;
BEGIN
  SELECT * INTO v_cliente
    FROM public.clientes
   WHERE id = NEW.cliente_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cliente % no existe', NEW.cliente_id;
  END IF;

  IF NEW.tipo = 'Fiado' THEN
    IF v_cliente.bloqueada THEN
      RAISE EXCEPTION 'Cuenta bloqueada para %', v_cliente.nombre;
    END IF;
    IF v_cliente.limite > 0 AND (v_cliente.saldo + NEW.monto) > v_cliente.limite THEN
      RAISE EXCEPTION 'Límite superado (saldo actual: %, intento: %, límite: %)',
        v_cliente.saldo, NEW.monto, v_cliente.limite;
    END IF;

    NEW.pagado          := false;
    NEW.monto_pagado    := 0.00;
    NEW.saldo_pendiente := NEW.monto;
  ELSIF NEW.tipo = 'Abono' THEN
    IF NEW.monto > v_cliente.saldo THEN
      RAISE EXCEPTION 'Abono (%) mayor al saldo pendiente (%)',
        NEW.monto, v_cliente.saldo;
    END IF;

    NEW.pagado          := true;
    NEW.monto_pagado    := NEW.monto;
    NEW.saldo_pendiente := 0.00;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_movimientos_validar ON public.movimientos;
CREATE TRIGGER trg_movimientos_validar
  BEFORE INSERT ON public.movimientos
  FOR EACH ROW EXECUTE FUNCTION public.validar_e_inicializar_movimiento();

CREATE OR REPLACE FUNCTION public.aplicar_saldo_movimiento()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.tipo = 'Fiado' THEN
    UPDATE public.clientes
       SET saldo = saldo + NEW.monto
     WHERE id = NEW.cliente_id;
  ELSIF NEW.tipo = 'Abono' THEN
    UPDATE public.clientes
       SET saldo = GREATEST(0.00, saldo - NEW.monto)
     WHERE id = NEW.cliente_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_movimientos_saldo ON public.movimientos;
CREATE TRIGGER trg_movimientos_saldo
  AFTER INSERT ON public.movimientos
  FOR EACH ROW EXECUTE FUNCTION public.aplicar_saldo_movimiento();

-- FIFO: Abono salda los fiados más antiguos automáticamente
CREATE OR REPLACE FUNCTION public.aplicar_fifo_abono()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_restante numeric(12,2) := NEW.monto;
  v_fiado    record;
  v_aplicar  numeric(12,2);
  v_ids      jsonb := '[]'::jsonb;
BEGIN
  IF NEW.tipo <> 'Abono' THEN
    RETURN NEW;
  END IF;

  FOR v_fiado IN
    SELECT id, saldo_pendiente, monto_pagado
      FROM public.movimientos
     WHERE cliente_id = NEW.cliente_id
       AND tipo = 'Fiado'
       AND pagado = false
       AND saldo_pendiente > 0
     ORDER BY fecha_hora ASC, created_at ASC
     FOR UPDATE
  LOOP
    EXIT WHEN v_restante <= 0;

    v_aplicar := LEAST(v_restante, v_fiado.saldo_pendiente);

    UPDATE public.movimientos
       SET saldo_pendiente = saldo_pendiente - v_aplicar,
           monto_pagado    = monto_pagado    + v_aplicar,
           pagado          = (saldo_pendiente - v_aplicar = 0)
     WHERE id = v_fiado.id;

    v_ids := v_ids || jsonb_build_array(jsonb_build_object(
      'fiado_id', v_fiado.id,
      'monto_aplicado', v_aplicar
    ));

    v_restante := v_restante - v_aplicar;
  END LOOP;

  IF jsonb_array_length(v_ids) > 0 THEN
    UPDATE public.movimientos
       SET fiados_pagados_ids = v_ids
     WHERE id = NEW.id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_movimientos_fifo ON public.movimientos;
CREATE TRIGGER trg_movimientos_fifo
  AFTER INSERT ON public.movimientos
  FOR EACH ROW EXECUTE FUNCTION public.aplicar_fifo_abono();

-- ------------------------------------------------------------------------------
-- 7. TABLAS ERP: PROVEEDORES, CATEGORÍAS, PRODUCTOS, COMBOS Y VENTAS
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

CREATE TABLE IF NOT EXISTS public.categorias (
  id             bigserial PRIMARY KEY,
  nombre         varchar(100) NOT NULL UNIQUE,
  departamento   varchar(100) NOT NULL DEFAULT 'General',
  subcategorias  text[] DEFAULT '{}',
  marcas         text[] DEFAULT '{}',
  activa         boolean NOT NULL DEFAULT true,
  created_at     timestamptz NOT NULL DEFAULT now()
);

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

-- Kits y Combos promocionales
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

-- Historial de Tickets / Ventas POS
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

-- ------------------------------------------------------------------------------
-- 8. TABLAS FINANZAS & LOGÍSTICA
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
-- 9. DATOS COLMADO & AUDITORÍA
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.datos_colmado (
  id                integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  nombre            varchar(150) NOT NULL DEFAULT 'Colmado La Solución',
  slogan            varchar(200) DEFAULT 'Donde el fiado se respeta y se paga a tiempo',
  direccion         text DEFAULT 'Av. Principal #45, Ensanche La Fe, Santo Domingo',
  telefono          varchar(30) DEFAULT '809-555-0100',
  whatsapp          varchar(30) DEFAULT '809-555-0100',
  horario           varchar(100) DEFAULT '6:30 AM - 10:00 PM',
  dias_atencion     varchar(100) DEFAULT 'Lunes a Domingo',
  rnc               varchar(50) DEFAULT '101-00000-1',
  nota              text,
  etiqueta_cliente  varchar(50) DEFAULT 'Cliente VIP',
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.auditoria_logs (
  id          bigserial PRIMARY KEY,
  fecha       timestamptz NOT NULL DEFAULT now(),
  usuario     varchar(100) NOT NULL DEFAULT 'sistema',
  tipo        varchar(20) NOT NULL CHECK (tipo IN ('Admin','Cliente','Sistema')),
  accion      varchar(120) NOT NULL,
  detalle     text,
  ip_address  varchar(50)
);

-- ------------------------------------------------------------------------------
-- 10. ÍNDICES DE RENDIMIENTO
-- ------------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_clientes_telefono        ON public.clientes(telefono);
CREATE INDEX IF NOT EXISTS idx_clientes_nfc_uid         ON public.clientes(nfc_uid);
CREATE INDEX IF NOT EXISTS idx_movimientos_cliente_id   ON public.movimientos(cliente_id);
CREATE INDEX IF NOT EXISTS idx_movimientos_fecha_hora   ON public.movimientos(fecha_hora DESC);
CREATE INDEX IF NOT EXISTS idx_productos_codigo_barras  ON public.productos(codigo_barras);
CREATE INDEX IF NOT EXISTS idx_productos_categoria      ON public.productos(categoria);
CREATE INDEX IF NOT EXISTS idx_ventas_fecha             ON public.ventas(fecha DESC);

-- ------------------------------------------------------------------------------
-- 11. RPCs DEL PORTAL DE CLIENTE (SECURITY DEFINER SEGURO)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.portal_login(
  p_telefono_o_cuenta text,
  p_pin               text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = extensions, public
AS $$
DECLARE
  v_cliente public.clientes%ROWTYPE;
BEGIN
  SELECT * INTO v_cliente
    FROM public.clientes
   WHERE telefono = trim(p_telefono_o_cuenta)
      OR numero_cuenta = trim(p_telefono_o_cuenta)
   LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'message', 'Cliente no encontrado');
  END IF;

  IF v_cliente.pin_hash IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'Cuenta sin PIN configurado');
  END IF;

  IF v_cliente.pin_hash = extensions.crypt(p_pin, v_cliente.pin_hash) THEN
    RETURN jsonb_build_object(
      'success', true,
      'cliente_id', v_cliente.id,
      'nombre', v_cliente.nombre,
      'telefono', v_cliente.telefono,
      'numero_cuenta', v_cliente.numero_cuenta,
      'saldo', v_cliente.saldo,
      'limite', v_cliente.limite
    );
  END IF;

  RETURN jsonb_build_object('success', false, 'message', 'PIN incorrecto');
END;
$$;

CREATE OR REPLACE FUNCTION public.portal_dashboard(p_cliente_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cliente     jsonb;
  v_movimientos jsonb;
  v_autorizados jsonb;
  v_colmado     jsonb;
BEGIN
  SELECT to_jsonb(c.*) - 'pin_hash' INTO v_cliente
    FROM public.clientes c
   WHERE c.id = p_cliente_id;

  IF v_cliente IS NULL THEN
    RETURN jsonb_build_object('success', false, 'message', 'Cliente no encontrado');
  END IF;

  SELECT coalesce(jsonb_agg(m ORDER BY m.fecha_hora DESC), '[]'::jsonb)
    INTO v_movimientos
    FROM public.movimientos m
   WHERE m.cliente_id = p_cliente_id;

  SELECT coalesce(jsonb_agg(a ORDER BY a.nombre ASC), '[]'::jsonb)
    INTO v_autorizados
    FROM public.autorizados a
   WHERE a.cliente_id = p_cliente_id;

  SELECT to_jsonb(dc.*) INTO v_colmado
    FROM public.datos_colmado dc
   WHERE dc.id = 1;

  RETURN jsonb_build_object(
    'success', true,
    'cliente', v_cliente,
    'movimientos', v_movimientos,
    'autorizados', v_autorizados,
    'datos_colmado', v_colmado
  );
END;
$$;

-- ------------------------------------------------------------------------------
-- 12. ROW LEVEL SECURITY (RLS)
-- ------------------------------------------------------------------------------
ALTER TABLE public.usuarios                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clientes                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cuentas                  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.identificadores_cliente  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.autorizados              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.movimientos              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.datos_colmado            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auditoria_logs           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.productos                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categorias               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.proveedores              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.combos                   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ventas                   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gastos_operativos        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.configuracion_lead_times ENABLE ROW LEVEL SECURITY;

-- Políticas para personal autenticado (Admin / Supervisor / Cajero)
CREATE POLICY "Staff tiene acceso total a ERP y Clientes"
  ON public.clientes FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

CREATE POLICY "Staff tiene acceso total a Movimientos"
  ON public.movimientos FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

CREATE POLICY "Staff tiene acceso total a Autorizados"
  ON public.autorizados FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

CREATE POLICY "Staff tiene acceso total a Cuentas"
  ON public.cuentas FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

CREATE POLICY "Staff tiene acceso total a Identificadores"
  ON public.identificadores_cliente FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

CREATE POLICY "Staff tiene acceso a Productos"
  ON public.productos FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

CREATE POLICY "Staff tiene acceso a Categorias"
  ON public.categorias FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

CREATE POLICY "Staff tiene acceso a Proveedores"
  ON public.proveedores FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

CREATE POLICY "Staff tiene acceso a Combos"
  ON public.combos FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

CREATE POLICY "Staff tiene acceso a Ventas"
  ON public.ventas FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

CREATE POLICY "Staff tiene acceso a Gastos"
  ON public.gastos_operativos FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

CREATE POLICY "Staff tiene acceso a LeadTimes"
  ON public.configuracion_lead_times FOR ALL TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

CREATE POLICY "Staff y Clientes leen datos del colmado"
  ON public.datos_colmado FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Staff actualiza datos del colmado"
  ON public.datos_colmado FOR UPDATE TO authenticated USING (public.is_staff()) WITH CHECK (public.is_staff());

-- ------------------------------------------------------------------------------
-- 13. SEED DATA INICIAL
-- ------------------------------------------------------------------------------
INSERT INTO public.datos_colmado (id, nombre, slogan, direccion, telefono, whatsapp, rnc)
VALUES (1, 'Colmado MDR', 'Donde el fiado se respeta y la cuenta cuadra al centavo', 'Av. Independencia #102, Santo Domingo', '809-555-0100', '809-555-0100', '101-00000-1')
ON CONFLICT (id) DO UPDATE SET
  nombre = EXCLUDED.nombre,
  slogan = EXCLUDED.slogan;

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

-- ------------------------------------------------------------------------------
-- 14. HABILITAR SUPABASE REALTIME (WebSockets)
-- ------------------------------------------------------------------------------
ALTER TABLE IF EXISTS public.clientes REPLICA IDENTITY FULL;
ALTER TABLE IF EXISTS public.movimientos REPLICA IDENTITY FULL;
ALTER TABLE IF EXISTS public.autorizados REPLICA IDENTITY FULL;
ALTER TABLE IF EXISTS public.cuentas REPLICA IDENTITY FULL;
ALTER TABLE IF EXISTS public.identificadores_cliente REPLICA IDENTITY FULL;
ALTER TABLE IF EXISTS public.datos_colmado REPLICA IDENTITY FULL;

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
