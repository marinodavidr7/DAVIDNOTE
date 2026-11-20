-- ==============================================================================
-- MIGRACIÓN: Correo electrónico de clientes para reportes quincenales automáticos
-- ==============================================================================
-- Ejecutar en Supabase SQL Editor si se desea persistir `email` directamente
-- en la tabla remota `public.clientes`. La app mantiene compatibilidad total
-- incluso antes de ejecutar esta migración.
-- ==============================================================================

ALTER TABLE public.clientes
  ADD COLUMN IF NOT EXISTS email text;

CREATE INDEX IF NOT EXISTS idx_clientes_email
  ON public.clientes (lower(email))
  WHERE email IS NOT NULL AND btrim(email) <> '';
