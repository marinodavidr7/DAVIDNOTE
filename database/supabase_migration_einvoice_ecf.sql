-- ==============================================================================
-- COLMAPP v2.2 - MIGRACIÓN FACTURACIÓN ELECTRÓNICA (e-CF DGII)
-- Implementación multi-emisor con adaptación para Proveedor PSFE de terceros
-- ==============================================================================

-- 1. PERFIL FISCAL POR COLMADO / TENANT (Multi-Emisor)
CREATE TABLE IF NOT EXISTS public.fiscal_profiles (
  id                  BIGSERIAL PRIMARY KEY,
  tenant_id           TEXT NOT NULL UNIQUE,          -- Identificador de cuenta / colmado
  rnc                 TEXT NOT NULL,                 -- 9 dígitos (RNC) u 11 dígitos (Cédula)
  legal_name          TEXT NOT NULL,                 -- Razón Social registrada en DGII
  trade_name          TEXT,                          -- Nombre Comercial (ej. Súper Colmado David)
  address             TEXT NOT NULL,                 -- Domicilio fiscal en Rep. Dom.
  economic_activity   TEXT,                          -- Código o descripción de actividad económica
  provider            TEXT NOT NULL DEFAULT 'mock',  -- Nombre del PSFE (ej. 'mock', 'alanube', 'voxel')
  provider_emitter_id TEXT,                          -- ID asignado por el PSFE al colmado
  status              TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'enabled' | 'blocked'
  credentials_enc     TEXT,                          -- API Key o token del PSFE (cifrado)
  cert_expires_at     TIMESTAMPTZ,                   -- Fecha de expiración de certificado si aplica
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. COMPROBANTES FISCALES ELECTRÓNICOS (e-CF)
CREATE TABLE IF NOT EXISTS public.einvoices (
  id                  BIGSERIAL PRIMARY KEY,
  tenant_id           TEXT NOT NULL,
  order_id            TEXT,                          -- ID de movimiento / venta en Colmapp
  doc_type            TEXT NOT NULL,                 -- '31' (Crédito Fiscal), '32' (Consumo), '33' (Nota Débito), '34' (Nota Crédito)
  idempotency_key     TEXT NOT NULL,                 -- Clave única para evitar duplicar e-NCF
  e_ncf               TEXT,                          -- e-NCF asignado (ej. E310000000001, E320000000001)
  status              TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'submitted' | 'accepted' | 'accepted_conditional' | 'rejected' | 'error_transient' | 'error_validation' | 'voided'
  provider_doc_id     TEXT,                          -- Identificador único retornado por el PSFE
  track_id            TEXT,                          -- TrackID de recepción en DGII
  security_code       TEXT,                          -- Código de seguridad de 6 caracteres para representación impresa
  qr_url              TEXT,                          -- URL de verificación del timbre en DGII
  xml_url             TEXT,                          -- Enlace de descarga del XML firmado (conservación >= 10 años)
  pdf_url             TEXT,                          -- URL de la representación impresa (RI) oficial
  total_cents         BIGINT NOT NULL,               -- Importe total en centavos enteros DOP
  itbis_cents         BIGINT NOT NULL,               -- ITBIS en centavos enteros DOP
  tip_cents           BIGINT NOT NULL DEFAULT 0,     -- Propina legal (10%) en centavos enteros si aplica
  payload             JSONB NOT NULL,                -- Factura canónica completa enviada
  reference_e_ncf     TEXT,                          -- e-NCF original si es Nota de Crédito (34) o Débito (33)
  rejection_reason    TEXT,                          -- Motivo de rechazo DGII / PSFE si ocurrió
  attempts            INT NOT NULL DEFAULT 0,        -- Intentos de envío realizados
  issued_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_einvoices_idempotency UNIQUE (tenant_id, idempotency_key),
  CONSTRAINT uq_einvoices_encf UNIQUE (tenant_id, e_ncf)
);

-- Índices de consulta rápida
CREATE INDEX IF NOT EXISTS idx_einvoices_tenant ON public.einvoices(tenant_id);
CREATE INDEX IF NOT EXISTS idx_einvoices_order ON public.einvoices(order_id);
CREATE INDEX IF NOT EXISTS idx_einvoices_open ON public.einvoices (status, updated_at)
  WHERE status IN ('pending', 'submitted', 'error_transient', 'error_validation');

-- 3. AUDITORÍA INMUTABLE DE CADA CAMBIO DE ESTADO
CREATE TABLE IF NOT EXISTS public.einvoice_events (
  id          BIGSERIAL PRIMARY KEY,
  einvoice_id BIGINT NOT NULL REFERENCES public.einvoices(id) ON DELETE CASCADE,
  status      TEXT NOT NULL,
  data        JSONB,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Protección contra alteración o borrado de la auditoría
REVOKE UPDATE, DELETE ON public.einvoice_events FROM PUBLIC;

-- 4. REGISTRO DE EVENTOS WEBHOOK (Evitar procesamiento duplicado)
CREATE TABLE IF NOT EXISTS public.webhook_events (
  source      TEXT NOT NULL,
  event_id    TEXT NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (source, event_id)
);

-- 5. SEGURIDAD Y POLÍTICAS ROW LEVEL SECURITY (RLS)
ALTER TABLE public.fiscal_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.einvoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.einvoice_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webhook_events ENABLE ROW LEVEL SECURITY;

-- Acceso para personal autenticado
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'fiscal_profiles' AND policyname = 'fiscal_profiles_auth_all'
  ) THEN
    CREATE POLICY fiscal_profiles_auth_all ON public.fiscal_profiles
      FOR ALL TO authenticated USING (true) WITH CHECK (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'einvoices' AND policyname = 'einvoices_auth_all'
  ) THEN
    CREATE POLICY einvoices_auth_all ON public.einvoices
      FOR ALL TO authenticated USING (true) WITH CHECK (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'einvoice_events' AND policyname = 'einvoice_events_auth_select'
  ) THEN
    CREATE POLICY einvoice_events_auth_select ON public.einvoice_events
      FOR SELECT TO authenticated USING (true);
  END IF;
END $$;
