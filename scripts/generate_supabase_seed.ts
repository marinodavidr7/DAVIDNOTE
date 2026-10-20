import { store } from '../src/services/storeService';
import fs from 'fs';
import path from 'path';

function generateSql(): string {
  const colmado = store.getDatosColmado();
  const clientesRaw = store.getClientesRaw();
  const movimientosRaw = store.getMovimientosRaw();
  const usuariosRaw = store.getUsuarios();

  return `-- ==============================================================================
-- CARGA COMPLETA DE DATOS A SUPABASE (SÚPER COLMADO DAVID)
-- ==============================================================================
-- Este script inserta todos los datos actuales del sistema a Supabase y habilita
-- los permisos necesarios para sincronización en tiempo real con la App.
-- Ejecuta este script en el SQL Editor de tu proyecto en Supabase:
-- https://supabase.com/dashboard/project/njigifrvmpipsqbljuhx/sql
-- ==============================================================================

-- 1. EXTENSIONES Y AJUSTES DE PERMISOS
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS citext   WITH SCHEMA extensions;

-- Ajustar constraint de roles para incluir 'Desarrollador'
ALTER TABLE public.usuarios DROP CONSTRAINT IF EXISTS usuarios_rol_check;
ALTER TABLE public.usuarios ADD CONSTRAINT usuarios_rol_check 
  CHECK (rol IN ('Admin','Cajero','Supervisor','Desarrollador'));

-- Ajustar constraint de numero_cuenta para aceptar cualquier formato válido
ALTER TABLE public.clientes DROP CONSTRAINT IF EXISTS chk_cliente_cuenta;
ALTER TABLE public.clientes ADD CONSTRAINT chk_cliente_cuenta 
  CHECK (numero_cuenta IS NULL OR length(trim(numero_cuenta)) >= 3);

-- 2. HABILITAR PERMISOS PARA LA CLAVE ANÓNIMA DE LA APP (ANON ROLE)
-- Permite que la App y el APK puedan guardar clientes, fiados y abonos directamente.
DROP POLICY IF EXISTS pol_anon_all_clientes ON public.clientes;
CREATE POLICY pol_anon_all_clientes ON public.clientes FOR ALL TO anon USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS pol_anon_all_autorizados ON public.autorizados;
CREATE POLICY pol_anon_all_autorizados ON public.autorizados FOR ALL TO anon USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS pol_anon_all_movimientos ON public.movimientos;
CREATE POLICY pol_anon_all_movimientos ON public.movimientos FOR ALL TO anon USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS pol_anon_all_usuarios ON public.usuarios;
CREATE POLICY pol_anon_all_usuarios ON public.usuarios FOR ALL TO anon USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS pol_anon_all_datos ON public.datos_colmado;
CREATE POLICY pol_anon_all_datos ON public.datos_colmado FOR ALL TO anon USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS pol_anon_all_auditoria ON public.auditoria_logs;
CREATE POLICY pol_anon_all_auditoria ON public.auditoria_logs FOR ALL TO anon USING (true) WITH CHECK (true);

-- Conceder permisos DDL/DML a anon
GRANT ALL ON public.clientes TO anon;
GRANT ALL ON public.autorizados TO anon;
GRANT ALL ON public.movimientos TO anon;
GRANT ALL ON public.usuarios TO anon;
GRANT ALL ON public.datos_colmado TO anon;
GRANT ALL ON public.auditoria_logs TO anon;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon;

-- Desactivar temporalmente triggers para cargar datos históricos exactos sin colisiones
SET session_replication_role = 'replica';

-- 3. DATOS DEL COLMADO (SÚPER COLMADO DAVID)
INSERT INTO public.datos_colmado (
  id,
  nombre,
  slogan,
  direccion,
  telefono,
  whatsapp,
  horario,
  dias_atencion,
  rnc,
  nota,
  etiqueta_cliente,
  updated_at
) VALUES (
  1,
  '${colmado.nombre.replace(/'/g, "''")}',
  '${colmado.slogan.replace(/'/g, "''")}',
  '${colmado.direccion.replace(/'/g, "''")}',
  '${colmado.telefono}',
  '${colmado.whatsapp}',
  '${colmado.horario}',
  '${colmado.diasAtencion}',
  '${colmado.rnc || ''}',
  '${(colmado.nota || '').replace(/'/g, "''")}',
  '${colmado.etiquetaCliente || 'Cliente VIP'}',
  now()
) ON CONFLICT (id) DO UPDATE SET
  nombre = EXCLUDED.nombre,
  slogan = EXCLUDED.slogan,
  direccion = EXCLUDED.direccion,
  telefono = EXCLUDED.telefono,
  whatsapp = EXCLUDED.whatsapp,
  horario = EXCLUDED.horario,
  dias_atencion = EXCLUDED.dias_atencion,
  rnc = EXCLUDED.rnc,
  nota = EXCLUDED.nota,
  etiqueta_cliente = EXCLUDED.etiqueta_cliente,
  updated_at = now();

-- 4. USUARIOS DEL SISTEMA
INSERT INTO public.usuarios (
  id,
  codigo,
  nombre,
  email,
  password_hash,
  rol,
  activo,
  created_at
) VALUES 
(
  '00000000-0000-0000-0000-000000000001'::uuid,
  'USR-000001',
  'Administrador ColmaApp',
  'colmadmin@colmaapp.com',
  extensions.crypt('8734', extensions.gen_salt('bf', 10)),
  'Admin',
  true,
  now()
),
(
  '00000000-0000-0000-0000-000000000002'::uuid,
  'USR-000002',
  'Marino David Rincón',
  'Marinodavidr06@de.com',
  extensions.crypt('4021', extensions.gen_salt('bf', 10)),
  'Desarrollador',
  true,
  now()
)
ON CONFLICT (email) DO UPDATE SET
  nombre = EXCLUDED.nombre,
  rol = EXCLUDED.rol,
  activo = EXCLUDED.activo;

-- 5. CLIENTES
-- 5.1 Cliente Principal Real: Claribel Amador
INSERT INTO public.clientes (
  id,
  codigo,
  nombre,
  apodo,
  telefono,
  pin_hash,
  saldo,
  limite,
  dias_pago,
  bloqueada,
  nfc_uid,
  codigo_qr,
  numero_cuenta,
  created_at
) VALUES 
(
  'a0000000-0000-0000-0000-000000000006'::uuid,
  'CLI-000006',
  'Claribel Amador',
  'Claribel',
  '8094957437',
  extensions.crypt('1234', extensions.gen_salt('bf', 10)),
  0.00,
  3000.00,
  ARRAY[15,30],
  false,
  'NFC-0006',
  'QR-6-8094957437',
  'CU-27001-161001',
  '2026-10-17 18:00:00+00'
),
-- 5.2 Clientes de Demostración
(
  'a0000000-0000-0000-0000-000000000101'::uuid,
  'CLI-000101',
  'Juan Carlos Pérez (Demo)',
  'Juancito',
  '809-000-0000',
  extensions.crypt('1234', extensions.gen_salt('bf', 10)),
  1450.00,
  5000.00,
  ARRAY[15,30],
  false,
  'NFC-0101',
  'QR-101-8090000000',
  'CU-27001-161002',
  '2026-10-18 10:00:00+00'
),
(
  'a0000000-0000-0000-0000-000000000102'::uuid,
  'CLI-000102',
  'María Altagracia Gómez (Demo)',
  'Doña María',
  '809-000-0001',
  extensions.crypt('4567', extensions.gen_salt('bf', 10)),
  2300.00,
  6000.00,
  ARRAY[15,30],
  false,
  'NFC-0102',
  'QR-102-8090000001',
  'CU-27001-161003',
  '2026-10-18 11:00:00+00'
),
(
  'a0000000-0000-0000-0000-000000000103'::uuid,
  'CLI-000103',
  'Roberto Antonio Santos (Demo)',
  'Don Roberto',
  '809-000-0002',
  extensions.crypt('8901', extensions.gen_salt('bf', 10)),
  850.00,
  4000.00,
  ARRAY[15,30],
  false,
  'NFC-0103',
  'QR-103-8090000002',
  'CU-27001-161004',
  '2026-10-18 12:00:00+00'
),
(
  'a0000000-0000-0000-0000-000000000104'::uuid,
  'CLI-000104',
  'Ana Lucía Díaz (Demo)',
  'Anita',
  '809-000-0003',
  extensions.crypt('2345', extensions.gen_salt('bf', 10)),
  0.00,
  3500.00,
  ARRAY[15,30],
  false,
  'NFC-0104',
  'QR-104-8090000003',
  'CU-27001-161005',
  '2026-10-18 13:00:00+00'
)
ON CONFLICT (id) DO UPDATE SET
  nombre = EXCLUDED.nombre,
  apodo = EXCLUDED.apodo,
  telefono = EXCLUDED.telefono,
  saldo = EXCLUDED.saldo,
  limite = EXCLUDED.limite,
  dias_pago = EXCLUDED.dias_pago,
  nfc_uid = EXCLUDED.nfc_uid,
  codigo_qr = EXCLUDED.codigo_qr,
  numero_cuenta = EXCLUDED.numero_cuenta;

-- 5.3 Asegurar que todos los clientes tengan su número de cuenta asignado explícitamente
UPDATE public.clientes SET numero_cuenta = 'CU-27001-161001' WHERE telefono = '8094957437' OR id = 'a0000000-0000-0000-0000-000000000006'::uuid;
UPDATE public.clientes SET numero_cuenta = 'CU-27001-161002' WHERE telefono = '809-000-0000' OR id = 'a0000000-0000-0000-0000-000000000101'::uuid;
UPDATE public.clientes SET numero_cuenta = 'CU-27001-161003' WHERE telefono = '809-000-0001' OR id = 'a0000000-0000-0000-0000-000000000102'::uuid;
UPDATE public.clientes SET numero_cuenta = 'CU-27001-161004' WHERE telefono = '809-000-0002' OR id = 'a0000000-0000-0000-0000-000000000103'::uuid;
UPDATE public.clientes SET numero_cuenta = 'CU-27001-161005' WHERE telefono = '809-000-0003' OR id = 'a0000000-0000-0000-0000-000000000104'::uuid;

-- Asignar automáticamente número de cuenta a cualquier cliente adicional que no lo tenga
UPDATE public.clientes 
SET numero_cuenta = 'CU-27001-' || (161000 + COALESCE(NULLIF(regexp_replace(codigo, '\\D','','g'), '')::integer, 1))::text
WHERE numero_cuenta IS NULL OR trim(numero_cuenta) = '';

-- Trigger de respaldo: genera automáticamente numero_cuenta para cualquier cliente nuevo que se cree sin él
CREATE OR REPLACE FUNCTION public.generar_numero_cuenta_default()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  v_num integer;
BEGIN
  IF NEW.numero_cuenta IS NULL OR trim(NEW.numero_cuenta) = '' THEN
    v_num := COALESCE(NULLIF(regexp_replace(NEW.codigo, '\\D','','g'), '')::integer, 1);
    NEW.numero_cuenta := 'CU-27001-' || (161000 + v_num)::text;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_clientes_default_numero_cuenta ON public.clientes;
CREATE TRIGGER trg_clientes_default_numero_cuenta
  BEFORE INSERT ON public.clientes
  FOR EACH ROW EXECUTE FUNCTION public.generar_numero_cuenta_default();

-- 6. AUTORIZADOS
INSERT INTO public.autorizados (
  id,
  codigo,
  cliente_id,
  nombre,
  parentesco,
  telefono,
  bloqueado
) VALUES
-- Claribel Amador (Titular)
(
  'b0000000-0000-0000-0000-000000000001'::uuid,
  'AUT-000001',
  'a0000000-0000-0000-0000-000000000006'::uuid,
  'Claribel Amador',
  'Titular',
  '8094957437',
  false
),
-- Juan Carlos Pérez (Titular) y Esposa
(
  'b0000000-0000-0000-0000-000000000101'::uuid,
  'AUT-000101',
  'a0000000-0000-0000-0000-000000000101'::uuid,
  'Juan Carlos Pérez (Demo)',
  'Titular',
  '809-000-0000',
  false
),
(
  'b0000000-0000-0000-0000-000000000102'::uuid,
  'AUT-000102',
  'a0000000-0000-0000-0000-000000000101'::uuid,
  'Laura Pérez',
  'Esposa',
  '809-000-0004',
  false
),
-- María Altagracia Gómez (Titular) e Hijo
(
  'b0000000-0000-0000-0000-000000000103'::uuid,
  'AUT-000103',
  'a0000000-0000-0000-0000-000000000102'::uuid,
  'María Altagracia Gómez (Demo)',
  'Titular',
  '809-000-0001',
  false
),
(
  'b0000000-0000-0000-0000-000000000104'::uuid,
  'AUT-000104',
  'a0000000-0000-0000-0000-000000000102'::uuid,
  'Carlos Gómez',
  'Hijo',
  '809-000-0005',
  false
),
-- Roberto Antonio Santos (Titular)
(
  'b0000000-0000-0000-0000-000000000105'::uuid,
  'AUT-000105',
  'a0000000-0000-0000-0000-000000000103'::uuid,
  'Roberto Antonio Santos (Demo)',
  'Titular',
  '809-000-0002',
  false
),
-- Ana Lucía Díaz (Titular) y Hermana
(
  'b0000000-0000-0000-0000-000000000106'::uuid,
  'AUT-000106',
  'a0000000-0000-0000-0000-000000000104'::uuid,
  'Ana Lucía Díaz (Demo)',
  'Titular',
  '809-000-0003',
  false
),
(
  'b0000000-0000-0000-0000-000000000107'::uuid,
  'AUT-000107',
  'a0000000-0000-0000-0000-000000000104'::uuid,
  'Elena Díaz',
  'Hermana',
  '809-000-0006',
  false
)
ON CONFLICT (id) DO NOTHING;

-- 7. MOVIMIENTOS (FIADOS Y ABONOS)
INSERT INTO public.movimientos (
  id,
  codigo,
  cliente_id,
  autorizado_id,
  tipo,
  monto,
  fecha_hora,
  observaciones,
  pagado,
  monto_pagado,
  saldo_pendiente,
  fiados_pagados_ids
) VALUES 
-- Claribel: Fiado histórico de cuaderno ($2,045)
(
  'c0000000-0000-0000-0000-000000000001'::uuid,
  'MOV-000001',
  'a0000000-0000-0000-0000-000000000006'::uuid,
  'b0000000-0000-0000-0000-000000000001'::uuid,
  'Fiado',
  2045.00,
  '2026-10-17 22:19:04+00',
  'Suma total en el cuaderno',
  true,
  2045.00,
  0.00,
  '[]'::jsonb
),
-- Claribel: Abono recibido ($2,045) que saldó la cuenta
(
  'c0000000-0000-0000-0000-000000000002'::uuid,
  'MOV-000002',
  'a0000000-0000-0000-0000-000000000006'::uuid,
  NULL,
  'Abono',
  2045.00,
  '2026-10-17 23:13:40+00',
  'Pago recibido (cuenta saldada)',
  NULL,
  2045.00,
  0.00,
  '[\"c0000000-0000-0000-0000-000000000001\"]'::jsonb
),
-- Movimientos Demo para Juan Carlos Pérez
(
  'c0000000-0000-0000-0000-000000000101'::uuid,
  'MOV-000101',
  'a0000000-0000-0000-0000-000000000101'::uuid,
  'b0000000-0000-0000-0000-000000000101'::uuid,
  'Fiado',
  1950.00,
  now() - interval '2 days',
  'Arroz selecto 10 lb, aceite, huevos y leche',
  false,
  500.00,
  1450.00,
  '[]'::jsonb
),
(
  'c0000000-0000-0000-0000-000000000102'::uuid,
  'MOV-000102',
  'a0000000-0000-0000-0000-000000000101'::uuid,
  NULL,
  'Abono',
  500.00,
  now() - interval '1 day',
  'Abono en efectivo en mostrador',
  NULL,
  500.00,
  0.00,
  '[\"c0000000-0000-0000-0000-000000000101\"]'::jsonb
),
-- Movimientos Demo para María Gómez
(
  'c0000000-0000-0000-0000-000000000103'::uuid,
  'MOV-000103',
  'a0000000-0000-0000-0000-000000000102'::uuid,
  'b0000000-0000-0000-0000-000000000103'::uuid,
  'Fiado',
  2300.00,
  now() - interval '3 days',
  'Embutidos, queso, pan y refrescos familiares',
  false,
  0.00,
  2300.00,
  '[]'::jsonb
)
ON CONFLICT (id) DO NOTHING;

-- 8. REGISTRO DE AUDITORÍA
INSERT INTO public.auditoria_logs (
  fecha,
  usuario,
  tipo,
  accion,
  detalle
) VALUES (
  now(),
  'Administrador ColmaApp',
  'Admin',
  'Migración Inicial a Supabase',
  'Carga completa de clientes, autorizados, movimientos y datos del negocio desde la base de datos local'
);

-- Reactivar triggers de negocio
SET session_replication_role = 'origin';

-- Sincronizar secuencias
SELECT setval('clientes_codigo_seq', COALESCE((SELECT MAX(SUBSTRING(codigo, 5)::integer) FROM public.clientes), 1));
SELECT setval('autorizados_codigo_seq', COALESCE((SELECT MAX(SUBSTRING(codigo, 5)::integer) FROM public.autorizados), 1));
SELECT setval('movimientos_codigo_seq', COALESCE((SELECT MAX(SUBSTRING(codigo, 5)::integer) FROM public.movimientos), 1));
SELECT setval('usuarios_codigo_seq', COALESCE((SELECT MAX(SUBSTRING(codigo, 5)::integer) FROM public.usuarios), 1));

-- ==============================================================================
-- FIN DE LA MIGRACIÓN
-- ==============================================================================
`;
}

const sql = generateSql();
fs.writeFileSync(path.resolve(process.cwd(), 'supabase_seed_data.sql'), sql);
fs.writeFileSync(path.resolve(process.cwd(), 'public/supabase_seed_data.sql'), sql);
console.log('Successfully generated supabase_seed_data.sql and public/supabase_seed_data.sql');
