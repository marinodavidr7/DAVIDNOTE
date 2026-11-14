-- ==============================================================================
-- ESQUEMA COMPLETO - SISTEMA DE FIADOS Y COLMADO (SUPABASE / POSTGRESQL)
-- ==============================================================================
-- • PK = uuid interno + código legible (CLI-000001) en columna `codigo`
-- • PIN hasheado con pgcrypto (bcrypt) en esquema `extensions`
-- • Cliente.saldo mantenido por trigger a partir de movimientos
-- • Movimientos append-only + trigger FIFO de abonos
-- • Permisos por rol (Admin / Supervisor / Cajero) vía RLS
-- • Protección de columnas sensibles (saldo, limite, pin_hash, bloqueada, nfc_uid)
-- • Portal cliente vía RPCs SECURITY DEFINER (sin exposición anónima de tablas)
-- • Policies y triggers idempotentes (DROP IF EXISTS)
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 0. Extensiones y secuencias
-- ------------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS citext   WITH SCHEMA extensions;

CREATE SEQUENCE IF NOT EXISTS usuarios_codigo_seq     START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS clientes_codigo_seq     START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS autorizados_codigo_seq  START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS movimientos_codigo_seq  START WITH 1 INCREMENT BY 1;

-- ------------------------------------------------------------------------------
-- 1. Funciones helper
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
-- 2. Funciones helper de rol (SECURITY DEFINER evita recursión RLS)
-- ------------------------------------------------------------------------------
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
  SELECT COALESCE(public.current_user_rol() IN ('Admin', 'Desarrollador'), false);
$$;

CREATE OR REPLACE FUNCTION public.is_supervisor()
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT COALESCE(public.current_user_rol() = 'Supervisor', false);
$$;

CREATE OR REPLACE FUNCTION public.is_supervisor_or_admin()
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT public.current_user_rol() IN ('Admin','Supervisor','Desarrollador');
$$;

CREATE OR REPLACE FUNCTION public.is_staff()
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT public.current_user_rol() IN ('Admin','Supervisor','Cajero','Desarrollador');
$$;

-- ------------------------------------------------------------------------------
-- 3. Tabla USUARIOS
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.usuarios (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  codigo         text NOT NULL UNIQUE
                 DEFAULT ('USR-' || lpad(nextval('usuarios_codigo_seq')::text, 6, '0')),
  auth_user_id   uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  nombre         varchar(120) NOT NULL,
  email          extensions.citext UNIQUE NOT NULL,
  password_hash  text,                                   -- legacy; Supabase Auth lo maneja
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

-- ------------------------------------------------------------------------------
-- 4. Tabla CLIENTES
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

-- ------------------------------------------------------------------------------
-- 4.1 Tabla CUENTAS / TARJETAS
-- ------------------------------------------------------------------------------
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

CREATE INDEX IF NOT EXISTS idx_cuentas_cliente_id ON public.cuentas(cliente_id);

-- ------------------------------------------------------------------------------
-- 4.2 Tabla IDENTIFICADORES_CLIENTE (QR, NFC, códigos de barras)
-- ------------------------------------------------------------------------------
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

  CONSTRAINT uq_identificador_tipo_valor UNIQUE (tipo, valor),

  CONSTRAINT chk_revocado_coherente
    CHECK ( (activo = true  AND revocado_at IS NULL)
         OR (activo = false AND revocado_at IS NOT NULL) ),

  CONSTRAINT chk_nfc_formato
    CHECK ( tipo <> 'NFC'
         OR valor ~ '^([0-9A-Fa-f]{2}[:-]?){4,10}$' ),

  CONSTRAINT chk_qr_longitud
    CHECK ( tipo <> 'QR' OR length(valor) >= 16 )
);

CREATE INDEX IF NOT EXISTS idx_identificadores_cliente_id ON public.identificadores_cliente(cliente_id);
CREATE INDEX IF NOT EXISTS idx_identificadores_tipo_valor ON public.identificadores_cliente(tipo, valor);

-- ------------------------------------------------------------------------------
-- 5. Tabla AUTORIZADOS
-- ------------------------------------------------------------------------------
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

-- ------------------------------------------------------------------------------
-- 6. Tabla MOVIMIENTOS (append-only)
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
-- 7. Tabla DATOS_COLMADO (singleton)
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
  rnc               varchar(50),
  nota              text,
  etiqueta_cliente  varchar(50) DEFAULT 'Cliente VIP',
  updated_at        timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.datos_colmado (id) VALUES (1)
ON CONFLICT (id) DO NOTHING;

-- ------------------------------------------------------------------------------
-- 8. Tabla AUDITORIA_LOGS (append-only)
-- ------------------------------------------------------------------------------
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
-- 9. Índices
-- ------------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_usuarios_auth_user_id    ON public.usuarios(auth_user_id);

CREATE INDEX IF NOT EXISTS idx_clientes_telefono        ON public.clientes(telefono);
CREATE INDEX IF NOT EXISTS idx_clientes_nfc_uid         ON public.clientes(nfc_uid);
CREATE INDEX IF NOT EXISTS idx_clientes_numero_cuenta   ON public.clientes(numero_cuenta);
CREATE INDEX IF NOT EXISTS idx_clientes_bloqueada       ON public.clientes(bloqueada) WHERE bloqueada;

CREATE INDEX IF NOT EXISTS idx_autorizados_cliente_id   ON public.autorizados(cliente_id);

CREATE INDEX IF NOT EXISTS idx_mov_cliente_fecha        ON public.movimientos(cliente_id, fecha_hora DESC);
CREATE INDEX IF NOT EXISTS idx_mov_fecha                ON public.movimientos(fecha_hora DESC);
CREATE INDEX IF NOT EXISTS idx_mov_tipo                 ON public.movimientos(tipo);
CREATE INDEX IF NOT EXISTS idx_mov_pendientes
  ON public.movimientos(cliente_id) WHERE tipo = 'Fiado' AND saldo_pendiente > 0;

CREATE INDEX IF NOT EXISTS idx_auditoria_fecha          ON public.auditoria_logs(fecha DESC);

-- ------------------------------------------------------------------------------
-- 10. Triggers de updated_at
-- ------------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_usuarios_updated_at       ON public.usuarios;
CREATE TRIGGER trg_usuarios_updated_at
  BEFORE UPDATE ON public.usuarios
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_clientes_updated_at       ON public.clientes;
CREATE TRIGGER trg_clientes_updated_at
  BEFORE UPDATE ON public.clientes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_autorizados_updated_at    ON public.autorizados;
CREATE TRIGGER trg_autorizados_updated_at
  BEFORE UPDATE ON public.autorizados
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_datos_colmado_updated_at  ON public.datos_colmado;
CREATE TRIGGER trg_datos_colmado_updated_at
  BEFORE UPDATE ON public.datos_colmado
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_identificadores_updated_at ON public.identificadores_cliente;
CREATE TRIGGER trg_identificadores_updated_at
  BEFORE UPDATE ON public.identificadores_cliente
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ------------------------------------------------------------------------------
-- 11. Triggers de normalización
-- ------------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_clientes_hash_pin ON public.clientes;
CREATE TRIGGER trg_clientes_hash_pin
  BEFORE INSERT OR UPDATE OF pin_hash ON public.clientes
  FOR EACH ROW EXECUTE FUNCTION public.hash_pin_if_needed();

DROP TRIGGER IF EXISTS trg_clientes_nfc ON public.clientes;
CREATE TRIGGER trg_clientes_nfc
  BEFORE INSERT OR UPDATE OF nfc_uid ON public.clientes
  FOR EACH ROW EXECUTE FUNCTION public.normalize_nfc_uid();

-- ------------------------------------------------------------------------------
-- 12. Triggers de negocio de MOVIMIENTOS
-- ------------------------------------------------------------------------------

-- 12.1 Validación + inicialización (BEFORE INSERT)
CREATE OR REPLACE FUNCTION public.preparar_movimiento()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_saldo      numeric;
  v_limite     numeric;
  v_bloqueada  boolean;
BEGIN
  SELECT saldo, limite, bloqueada
    INTO v_saldo, v_limite, v_bloqueada
    FROM clientes WHERE id = NEW.cliente_id
    FOR UPDATE;

  IF v_bloqueada THEN
    RAISE EXCEPTION 'El cliente está bloqueado.';
  END IF;

  IF NEW.tipo = 'Fiado' THEN
    IF v_saldo + NEW.monto > v_limite THEN
      RAISE EXCEPTION 'Excede el límite de crédito (saldo % + fiado % > límite %)',
        v_saldo, NEW.monto, v_limite;
    END IF;
    NEW.saldo_pendiente    := NEW.monto;
    NEW.monto_pagado       := 0;
    NEW.pagado             := false;
    NEW.fiados_pagados_ids := '[]'::jsonb;

  ELSIF NEW.tipo = 'Abono' THEN
    IF NEW.monto > v_saldo THEN
      RAISE EXCEPTION 'El abono (%) supera el saldo pendiente (%).', NEW.monto, v_saldo;
    END IF;
    NEW.saldo_pendiente := 0;
    NEW.monto_pagado    := NEW.monto;
    NEW.pagado          := NULL;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_mov_preparar ON public.movimientos;
CREATE TRIGGER trg_mov_preparar
  BEFORE INSERT ON public.movimientos
  FOR EACH ROW EXECUTE FUNCTION public.preparar_movimiento();

-- 12.2 Actualización del saldo del cliente (AFTER INSERT)
CREATE OR REPLACE FUNCTION public.aplicar_saldo_movimiento()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.tipo = 'Fiado' THEN
    UPDATE clientes SET saldo = saldo + NEW.monto WHERE id = NEW.cliente_id;
  ELSIF NEW.tipo = 'Abono' THEN
    UPDATE clientes SET saldo = GREATEST(saldo - NEW.monto, 0) WHERE id = NEW.cliente_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_mov_saldo ON public.movimientos;
CREATE TRIGGER trg_mov_saldo
  AFTER INSERT ON public.movimientos
  FOR EACH ROW EXECUTE FUNCTION public.aplicar_saldo_movimiento();

-- 12.2b Reversión del saldo del cliente al eliminar movimiento (AFTER DELETE)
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

-- 12.2c Funciones RPC para ajuste y recálculo de saldo por el desarrollador (SECURITY DEFINER)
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

-- 12.3 Aplicación FIFO de abonos a fiados pendientes (AFTER INSERT)
CREATE OR REPLACE FUNCTION public.aplicar_abono_fifo()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  fiado      record;
  restante   numeric := NEW.monto;
  aplicado   numeric;
  ids        jsonb  := '[]'::jsonb;
BEGIN
  IF NEW.tipo <> 'Abono' THEN
    RETURN NEW;
  END IF;

  FOR fiado IN
    SELECT id, saldo_pendiente
      FROM movimientos
     WHERE cliente_id = NEW.cliente_id
       AND tipo       = 'Fiado'
       AND saldo_pendiente > 0
     ORDER BY fecha_hora ASC
  LOOP
    EXIT WHEN restante <= 0;

    aplicado := LEAST(restante, fiado.saldo_pendiente);

    UPDATE movimientos
       SET saldo_pendiente = saldo_pendiente - aplicado,
           monto_pagado    = monto_pagado    + aplicado,
           pagado          = (saldo_pendiente - aplicado = 0)
     WHERE id = fiado.id;

    ids      := ids || to_jsonb(fiado.id::text);
    restante := restante - aplicado;
  END LOOP;

  UPDATE movimientos SET fiados_pagados_ids = ids WHERE id = NEW.id;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_mov_abono_fifo ON public.movimientos;
CREATE TRIGGER trg_mov_abono_fifo
  AFTER INSERT ON public.movimientos
  FOR EACH ROW EXECUTE FUNCTION public.aplicar_abono_fifo();

-- 12.4 Protección de columnas sensibles en CLIENTES
--      (RLS es por fila; este trigger es por columna)
CREATE OR REPLACE FUNCTION public.enforce_client_field_permissions()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  -- Updates internos (trigger aplicar_saldo_movimiento corre como postgres)
  IF current_user IN ('postgres','supabase_admin','service_role') THEN
    RETURN NEW;
  END IF;

  -- Nadie (ni Admin) modifica saldo directamente
  IF OLD.saldo IS DISTINCT FROM NEW.saldo THEN
    RAISE EXCEPTION 'El saldo solo se modifica a través de movimientos';
  END IF;

  IF public.is_admin() THEN
    RETURN NEW;
  END IF;

  -- Supervisor y Cajero no pueden tocar estos campos
  IF OLD.limite    IS DISTINCT FROM NEW.limite    THEN
    RAISE EXCEPTION 'Solo Admin puede cambiar el límite de crédito';
  END IF;
  IF OLD.pin_hash  IS DISTINCT FROM NEW.pin_hash  THEN
    RAISE EXCEPTION 'Solo Admin puede cambiar el PIN';
  END IF;
  IF OLD.bloqueada IS DISTINCT FROM NEW.bloqueada THEN
    RAISE EXCEPTION 'Solo Admin puede bloquear/desbloquear clientes';
  END IF;
  IF OLD.nfc_uid   IS DISTINCT FROM NEW.nfc_uid   THEN
    RAISE EXCEPTION 'Solo Admin puede reasignar el NFC';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_clientes_field_permissions ON public.clientes;
CREATE TRIGGER trg_clientes_field_permissions
  BEFORE UPDATE ON public.clientes
  FOR EACH ROW EXECUTE FUNCTION public.enforce_client_field_permissions();

-- ------------------------------------------------------------------------------
-- 13. RLS con permisos por rol
-- ------------------------------------------------------------------------------
ALTER TABLE public.usuarios        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clientes        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cuentas         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.identificadores_cliente ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.autorizados     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.movimientos     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.datos_colmado   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auditoria_logs  ENABLE ROW LEVEL SECURITY;

-- ============ USUARIOS ============
DROP POLICY IF EXISTS pol_usuarios_auth           ON public.usuarios;
DROP POLICY IF EXISTS pol_usuarios_select_admin   ON public.usuarios;
DROP POLICY IF EXISTS pol_usuarios_select_super   ON public.usuarios;
DROP POLICY IF EXISTS pol_usuarios_select_self    ON public.usuarios;
DROP POLICY IF EXISTS pol_usuarios_insert_admin   ON public.usuarios;
DROP POLICY IF EXISTS pol_usuarios_update_admin   ON public.usuarios;
DROP POLICY IF EXISTS pol_usuarios_delete_admin   ON public.usuarios;

CREATE POLICY pol_usuarios_select_admin ON public.usuarios
  FOR SELECT TO authenticated USING (public.is_admin());

CREATE POLICY pol_usuarios_select_super ON public.usuarios
  FOR SELECT TO authenticated USING (public.is_supervisor());

CREATE POLICY pol_usuarios_select_self ON public.usuarios
  FOR SELECT TO authenticated USING (auth_user_id = auth.uid());

CREATE POLICY pol_usuarios_insert_admin ON public.usuarios
  FOR INSERT TO authenticated WITH CHECK (public.is_admin());

CREATE POLICY pol_usuarios_update_admin ON public.usuarios
  FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY pol_usuarios_delete_admin ON public.usuarios
  FOR DELETE TO authenticated USING (public.is_admin());

-- ============ CUENTAS ============
DROP POLICY IF EXISTS pol_cuentas_select ON public.cuentas;
DROP POLICY IF EXISTS pol_cuentas_insert ON public.cuentas;
DROP POLICY IF EXISTS pol_cuentas_update ON public.cuentas;
DROP POLICY IF EXISTS pol_cuentas_delete ON public.cuentas;

CREATE POLICY pol_cuentas_select ON public.cuentas
  FOR SELECT TO authenticated USING (public.is_staff());

CREATE POLICY pol_cuentas_insert ON public.cuentas
  FOR INSERT TO authenticated WITH CHECK (public.is_staff());

CREATE POLICY pol_cuentas_update ON public.cuentas
  FOR UPDATE TO authenticated
  USING (public.is_staff()) WITH CHECK (public.is_staff());

CREATE POLICY pol_cuentas_delete ON public.cuentas
  FOR DELETE TO authenticated USING (public.is_admin());

-- ============ IDENTIFICADORES_CLIENTE ============
DROP POLICY IF EXISTS pol_identificadores_select ON public.identificadores_cliente;
DROP POLICY IF EXISTS pol_identificadores_insert ON public.identificadores_cliente;
DROP POLICY IF EXISTS pol_identificadores_update ON public.identificadores_cliente;
DROP POLICY IF EXISTS pol_identificadores_delete ON public.identificadores_cliente;

CREATE POLICY pol_identificadores_select ON public.identificadores_cliente
  FOR SELECT TO authenticated USING (public.is_staff());

CREATE POLICY pol_identificadores_insert ON public.identificadores_cliente
  FOR INSERT TO authenticated WITH CHECK (public.is_staff());

CREATE POLICY pol_identificadores_update ON public.identificadores_cliente
  FOR UPDATE TO authenticated
  USING (public.is_staff()) WITH CHECK (public.is_staff());

CREATE POLICY pol_identificadores_delete ON public.identificadores_cliente
  FOR DELETE TO authenticated USING (public.is_admin());

-- ============ CLIENTES ============
DROP POLICY IF EXISTS pol_clientes_auth         ON public.clientes;
DROP POLICY IF EXISTS pol_clientes_select       ON public.clientes;
DROP POLICY IF EXISTS pol_clientes_insert       ON public.clientes;
DROP POLICY IF EXISTS pol_clientes_update       ON public.clientes;
DROP POLICY IF EXISTS pol_clientes_delete_admin ON public.clientes;

CREATE POLICY pol_clientes_select ON public.clientes
  FOR SELECT TO authenticated USING (public.is_staff());

CREATE POLICY pol_clientes_insert ON public.clientes
  FOR INSERT TO authenticated WITH CHECK (public.is_staff());

CREATE POLICY pol_clientes_update ON public.clientes
  FOR UPDATE TO authenticated
  USING (public.is_staff()) WITH CHECK (public.is_staff());

CREATE POLICY pol_clientes_delete_admin ON public.clientes
  FOR DELETE TO authenticated USING (public.is_admin());

-- ============ AUTORIZADOS ============
DROP POLICY IF EXISTS pol_autorizados_auth       ON public.autorizados;
DROP POLICY IF EXISTS pol_autorizados_select     ON public.autorizados;
DROP POLICY IF EXISTS pol_autorizados_insert     ON public.autorizados;
DROP POLICY IF EXISTS pol_autorizados_update     ON public.autorizados;
DROP POLICY IF EXISTS pol_autorizados_delete_sup ON public.autorizados;

CREATE POLICY pol_autorizados_select ON public.autorizados
  FOR SELECT TO authenticated USING (public.is_staff());

CREATE POLICY pol_autorizados_insert ON public.autorizados
  FOR INSERT TO authenticated WITH CHECK (public.is_staff());

CREATE POLICY pol_autorizados_update ON public.autorizados
  FOR UPDATE TO authenticated
  USING (public.is_staff()) WITH CHECK (public.is_staff());

CREATE POLICY pol_autorizados_delete_sup ON public.autorizados
  FOR DELETE TO authenticated USING (public.is_supervisor_or_admin());

-- ============ MOVIMIENTOS (append-only) ============
DROP POLICY IF EXISTS pol_mov_auth        ON public.movimientos;
DROP POLICY IF EXISTS pol_mov_auth_select ON public.movimientos;
DROP POLICY IF EXISTS pol_mov_auth_insert ON public.movimientos;

CREATE POLICY pol_mov_auth_select ON public.movimientos
  FOR SELECT TO authenticated USING (public.is_staff());

CREATE POLICY pol_mov_auth_insert ON public.movimientos
  FOR INSERT TO authenticated WITH CHECK (public.is_staff());

-- Solo Admin puede borrar movimientos; se usa al eliminar un cliente completo.
DROP POLICY IF EXISTS pol_mov_delete_admin ON public.movimientos;
CREATE POLICY pol_mov_delete_admin ON public.movimientos
  FOR DELETE TO authenticated USING (public.is_admin());

-- ============ DATOS_COLMADO ============
DROP POLICY IF EXISTS pol_datos_auth   ON public.datos_colmado;
DROP POLICY IF EXISTS pol_datos_select ON public.datos_colmado;
DROP POLICY IF EXISTS pol_datos_update ON public.datos_colmado;
DROP POLICY IF EXISTS pol_datos_anon   ON public.datos_colmado;

CREATE POLICY pol_datos_select ON public.datos_colmado
  FOR SELECT TO authenticated USING (public.is_staff());

CREATE POLICY pol_datos_update ON public.datos_colmado
  FOR UPDATE TO authenticated
  USING (public.is_supervisor_or_admin())
  WITH CHECK (public.is_supervisor_or_admin());

CREATE POLICY pol_datos_anon ON public.datos_colmado
  FOR SELECT TO anon USING (true);

-- ============ AUDITORIA_LOGS ============
DROP POLICY IF EXISTS pol_audit_auth        ON public.auditoria_logs;
DROP POLICY IF EXISTS pol_audit_auth_select ON public.auditoria_logs;
DROP POLICY IF EXISTS pol_audit_auth_insert ON public.auditoria_logs;

CREATE POLICY pol_audit_auth_select ON public.auditoria_logs
  FOR SELECT TO authenticated USING (public.is_supervisor_or_admin());

CREATE POLICY pol_audit_auth_insert ON public.auditoria_logs
  FOR INSERT TO authenticated WITH CHECK (public.is_staff());

-- ------------------------------------------------------------------------------
-- 14. RPCs para el portal del cliente (SECURITY DEFINER)
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.portal_consultar_cliente(
  p_pin       text,
  p_telefono  text DEFAULT NULL,
  p_nfc       text DEFAULT NULL
) RETURNS TABLE (
  codigo          text,
  nombre          text,
  apodo           text,
  saldo           numeric,
  limite          numeric,
  dias_pago       int[],
  bloqueada       boolean,
  numero_cuenta   text
)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = extensions, public
AS $$
DECLARE
  v_cliente public.clientes%ROWTYPE;
BEGIN
  IF p_pin IS NULL THEN
    RETURN;
  END IF;

  -- Primero se ubica UNA sola fila y después se valida el PIN una sola vez.
  -- Así se evita ejecutar bcrypt para todas las filas de clientes (causaba timeout).
  IF p_nfc IS NOT NULL THEN
    SELECT * INTO v_cliente
      FROM public.clientes c
     WHERE upper(trim(c.nfc_uid)) = upper(trim(p_nfc))
     LIMIT 1;
  ELSIF p_telefono IS NOT NULL THEN
    SELECT * INTO v_cliente
      FROM public.clientes c
     WHERE right(regexp_replace(c.telefono, '\D', '', 'g'), 10) =
           right(regexp_replace(p_telefono, '\D', '', 'g'), 10)
     LIMIT 1;
  END IF;

  IF v_cliente.id IS NULL OR v_cliente.pin_hash IS NULL THEN
    RETURN;
  END IF;

  IF v_cliente.pin_hash <> extensions.crypt(p_pin, v_cliente.pin_hash) THEN
    RETURN;
  END IF;

  RETURN QUERY
    SELECT v_cliente.codigo, v_cliente.nombre, v_cliente.apodo,
           v_cliente.saldo, v_cliente.limite, v_cliente.dias_pago,
           v_cliente.bloqueada, v_cliente.numero_cuenta;
END;
$$;

CREATE OR REPLACE FUNCTION public.portal_consultar_movimientos(
  p_pin       text,
  p_telefono  text,
  p_limit     int DEFAULT 50
) RETURNS TABLE (
  codigo           text,
  tipo             text,
  monto            numeric,
  fecha_hora       timestamptz,
  observaciones    text,
  saldo_pendiente  numeric,
  pagado           boolean
)
LANGUAGE sql SECURITY DEFINER
SET search_path = extensions, public
AS $$
  SELECT m.codigo, m.tipo, m.monto, m.fecha_hora, m.observaciones,
         m.saldo_pendiente, m.pagado
    FROM movimientos m
    JOIN clientes    c ON c.id = m.cliente_id
   WHERE right(regexp_replace(c.telefono, '\D', '', 'g'), 10) = right(regexp_replace(p_telefono, '\D', '', 'g'), 10)
     AND c.pin_hash = extensions.crypt(p_pin, c.pin_hash)
   ORDER BY m.fecha_hora DESC
   LIMIT LEAST(p_limit, 200);
$$;

CREATE OR REPLACE FUNCTION public.portal_cambiar_pin(
  p_telefono   text,
  p_pin_actual text,
  p_pin_nuevo  text
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = extensions, public
AS $$
DECLARE
  v_id uuid;
BEGIN
  IF p_pin_nuevo IS NULL OR p_pin_nuevo !~ '^[0-9]{4}$' THEN
    RAISE EXCEPTION 'El nuevo PIN debe tener exactamente 4 dígitos';
  END IF;

  SELECT id INTO v_id
    FROM public.clientes
   WHERE right(regexp_replace(telefono, '\D', '', 'g'), 10) = right(regexp_replace(p_telefono, '\D', '', 'g'), 10)
     AND pin_hash IS NOT NULL
     AND pin_hash = extensions.crypt(p_pin_actual, pin_hash)
   LIMIT 1;

  IF v_id IS NULL THEN
    RETURN false;
  END IF;

  UPDATE public.clientes
     SET pin_hash = extensions.crypt(p_pin_nuevo, extensions.gen_salt('bf', 10))
   WHERE id = v_id;

  RETURN true;
END;
$$;

-- Inicializa el PIN de un cliente que a�n no tiene pin_hash (cuentas creadas
-- antes de enviar el PIN en el INSERT). Nunca sobrescribe un PIN existente.
CREATE OR REPLACE FUNCTION public.portal_inicializar_pin(
  p_telefono text,
  p_pin      text
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = extensions, public
AS $$
DECLARE
  v_id uuid;
BEGIN
  IF p_pin IS NULL OR p_pin !~ '^[0-9]{4}$' THEN
    RETURN false;
  END IF;

  SELECT id INTO v_id
    FROM public.clientes
   WHERE right(regexp_replace(telefono, '\D', '', 'g'), 10) = right(regexp_replace(p_telefono, '\D', '', 'g'), 10)
     AND pin_hash IS NULL
   LIMIT 1;

  IF v_id IS NULL THEN
    RETURN false;
  END IF;

  UPDATE public.clientes
     SET pin_hash = extensions.crypt(p_pin, extensions.gen_salt('bf', 10))
   WHERE id = v_id;

  RETURN true;
END;
$$;

-- ------------------------------------------------------------------------------
-- 15. GRANTs
-- ------------------------------------------------------------------------------
GRANT USAGE ON SCHEMA public TO anon, authenticated;

-- Tablas internas
GRANT SELECT, INSERT, UPDATE         ON public.usuarios        TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.clientes        TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cuentas         TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.identificadores_cliente TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.autorizados     TO authenticated;
GRANT SELECT, INSERT, DELETE          ON public.movimientos     TO authenticated;  -- DELETE solo Admin (pol_mov_delete_admin)
GRANT SELECT, INSERT, UPDATE         ON public.datos_colmado   TO authenticated;
GRANT SELECT, INSERT                 ON public.auditoria_logs  TO authenticated;  -- append-only
GRANT SELECT                         ON public.datos_colmado   TO anon;

-- Secuencias (para RETURNING en inserts)
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- RPCs portal público
REVOKE EXECUTE ON FUNCTION public.portal_consultar_cliente(text,text,text)     FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.portal_consultar_movimientos(text,text,int)  FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION public.portal_consultar_cliente(text,text,text)     TO anon, authenticated;
GRANT  EXECUTE ON FUNCTION public.portal_consultar_movimientos(text,text,int)  TO anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.portal_cambiar_pin(text,text,text)           FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION public.portal_cambiar_pin(text,text,text)           TO anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.portal_inicializar_pin(text,text)            FROM PUBLIC;
GRANT  EXECUTE ON FUNCTION public.portal_inicializar_pin(text,text)            TO anon, authenticated;

-- Helper de rol (necesario para las policies)
GRANT EXECUTE ON FUNCTION public.current_user_rol()       TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin()               TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_supervisor()          TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_supervisor_or_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_staff()               TO authenticated;

-- ------------------------------------------------------------------------------
-- 16. REALTIME (portal del cliente en vivo)
-- ------------------------------------------------------------------------------
ALTER TABLE public.clientes    REPLICA IDENTITY FULL;
ALTER TABLE public.movimientos REPLICA IDENTITY FULL;
ALTER TABLE public.autorizados REPLICA IDENTITY FULL;

DO $$
DECLARE
  t text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    EXECUTE 'CREATE PUBLICATION supabase_realtime';
  END IF;

  FOREACH t IN ARRAY ARRAY['clientes','movimientos','autorizados','cuentas','identificadores_cliente','datos_colmado']
  LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    EXCEPTION
      WHEN duplicate_object THEN NULL;
      WHEN undefined_table THEN NULL;
    END;
  END LOOP;
END $$;

-- ==============================================================================
-- FIN
-- ==============================================================================
--
-- BOOTSTRAP DEL PRIMER ADMIN (hacer manualmente, una sola vez):
--
--   1) Dashboard → Authentication → Add user → copia el UID
--   2) Ejecutar en SQL Editor (corre como postgres, sin RLS):
--
--        INSERT INTO public.usuarios (auth_user_id, nombre, email, rol)
--        VALUES ('<UID>'::uuid, 'Dueño del Colmado', 'admin@colmado.com', 'Admin');
--
--   3) Login desde la app. A partir de ahí ya puede crear más usuarios.
--
-- ==============================================================================
