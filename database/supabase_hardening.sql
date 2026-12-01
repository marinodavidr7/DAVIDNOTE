-- ==============================================================================
-- COLMAPP · ENDURECIMIENTO DE SEGURIDAD (2026-10-30)
-- ==============================================================================
-- Corrige la exposición anónima detectada: con la clave "publishable" del cliente
-- cualquier persona puede leer y escribir clientes, movimientos, autorizados,
-- cuentas, identificadores y datos_colmado.
--
-- Ejecutar completo en el SQL Editor de Supabase. Es idempotente.
-- Después ejecutar: node docs/auditoria/verificar_exposicion.mjs
-- ==============================================================================

begin;

-- 1. RLS activo en todas las tablas privadas
alter table public.clientes              enable row level security;
alter table public.movimientos           enable row level security;
alter table public.autorizados           enable row level security;
alter table public.cuentas               enable row level security;
alter table public.identificadores_cliente enable row level security;
alter table public.usuarios              enable row level security;
alter table public.auditoria_logs        enable row level security;
alter table public.datos_colmado         enable row level security;

-- 2. Revocar TODOS los privilegios del rol anon sobre datos privados
revoke all on public.clientes               from anon;
revoke all on public.movimientos            from anon;
revoke all on public.autorizados            from anon;
revoke all on public.cuentas                from anon;
revoke all on public.identificadores_cliente from anon;
revoke all on public.usuarios               from anon;
revoke all on public.auditoria_logs         from anon;
revoke all on public.datos_colmado          from anon;
revoke usage, select on all sequences in schema public from anon;

-- 3. Eliminar políticas permisivas que apuntan solo a anon
do $$
declare
  r record;
begin
  for r in
    select policyname, tablename
      from pg_policies
     where schemaname = 'public'
       and tablename in ('clientes','movimientos','autorizados','cuentas',
                         'identificadores_cliente','usuarios','auditoria_logs')
       and roles = array['anon']::name[]
  loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- 4. Lectura pública mínima del colmado (nombre, contacto, horario)
grant select (id, nombre, slogan, direccion, telefono, whatsapp, horario,
              dias_atencion, rnc, nota, etiqueta_cliente)
  on public.datos_colmado to anon;

drop policy if exists pol_datos_colmado_anon_read on public.datos_colmado;
create policy pol_datos_colmado_anon_read on public.datos_colmado
  for select to anon using (true);

-- 5. Límite de intentos de PIN (4 dígitos sin bloqueo = 10.000 combinaciones)
create table if not exists public.pin_intentos (
  id          bigserial primary key,
  telefono    text        not null,
  exito       boolean     not null default false,
  creado_en   timestamptz not null default now()
);

create index if not exists idx_pin_intentos_tel
  on public.pin_intentos (telefono, creado_en desc);

alter table public.pin_intentos enable row level security;
revoke all on public.pin_intentos from anon, authenticated;

create or replace function public.pin_normalizar(p text)
returns text
language sql
immutable
as $$
  select right(regexp_replace(coalesce(p, ''), '\D', '', 'g'), 10);
$$;

create or replace function public.pin_bloqueado(p_telefono text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select count(*) >= 5
    from public.pin_intentos
   where telefono = public.pin_normalizar(p_telefono)
     and not exito
     and creado_en > now() - interval '15 minutes';
$$;

create or replace function public.pin_registrar(p_telefono text, p_exito boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tel text := public.pin_normalizar(p_telefono);
begin
  if v_tel = '' then return; end if;

  insert into public.pin_intentos (telefono, exito) values (v_tel, p_exito);

  delete from public.pin_intentos
   where telefono = v_tel
     and creado_en < now() - interval '2 days';
end;
$$;

revoke execute on function public.pin_normalizar(text)         from anon, authenticated;
revoke execute on function public.pin_bloqueado(text)          from anon, authenticated;
revoke execute on function public.pin_registrar(text, boolean) from anon, authenticated;

create or replace function public.limpiar_intentos_pin_al_actualizar()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tel text;
begin
  if new.pin_hash is distinct from old.pin_hash and new.pin_hash is not null then
    v_tel := public.pin_normalizar(new.telefono);
    if v_tel <> '' then
      delete from public.pin_intentos
       where telefono = v_tel
         and not exito;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_clientes_clear_pin_intentos on public.clientes;
create trigger trg_clientes_clear_pin_intentos
  after update of pin_hash on public.clientes
  for each row execute function public.limpiar_intentos_pin_al_actualizar();

-- 6. RPCs del portal con bloqueo por intentos y una sola verificación bcrypt

create or replace function public.portal_consultar_cliente(
  p_pin       text,
  p_telefono  text default null,
  p_nfc       text default null
) returns table (
  codigo          text,
  nombre          text,
  apodo           text,
  saldo           numeric,
  limite          numeric,
  dias_pago       int[],
  bloqueada       boolean,
  numero_cuenta   text
)
language plpgsql
security definer
set search_path = extensions, public
as $$
declare
  v_cliente public.clientes%rowtype;
  v_tel     text := public.pin_normalizar(p_telefono);
begin
  if p_pin is null then return; end if;
  if v_tel = '' then return; end if;
  if public.pin_bloqueado(v_tel) then return; end if;

  select * into v_cliente
    from public.clientes c
   where right(regexp_replace(c.telefono, '\D', '', 'g'), 10) = v_tel
   limit 1;

  if v_cliente.id is null
     or v_cliente.pin_hash is null
     or v_cliente.pin_hash <> extensions.crypt(p_pin, v_cliente.pin_hash) then
    perform public.pin_registrar(v_tel, false);
    return;
  end if;

  perform public.pin_registrar(v_tel, true);

  return query
    select v_cliente.codigo, v_cliente.nombre, v_cliente.apodo,
           v_cliente.saldo, v_cliente.limite, v_cliente.dias_pago,
           v_cliente.bloqueada, v_cliente.numero_cuenta;
end;
$$;

create or replace function public.portal_consultar_movimientos(
  p_pin       text,
  p_telefono  text,
  p_limit     int default 50
) returns table (
  codigo           text,
  tipo             text,
  monto            numeric,
  fecha_hora       timestamptz,
  observaciones    text,
  saldo_pendiente  numeric,
  pagado           boolean
)
language plpgsql
security definer
set search_path = extensions, public
as $$
declare
  v_cliente public.clientes%rowtype;
  v_tel     text := public.pin_normalizar(p_telefono);
begin
  if p_pin is null or v_tel = '' then return; end if;
  if public.pin_bloqueado(v_tel) then return; end if;

  select * into v_cliente
    from public.clientes c
   where right(regexp_replace(c.telefono, '\D', '', 'g'), 10) = v_tel
   limit 1;

  if v_cliente.id is null
     or v_cliente.pin_hash is null
     or v_cliente.pin_hash <> extensions.crypt(p_pin, v_cliente.pin_hash) then
    perform public.pin_registrar(v_tel, false);
    return;
  end if;

  perform public.pin_registrar(v_tel, true);

  return query
    select m.codigo, m.tipo, m.monto, m.fecha_hora, m.observaciones,
           m.saldo_pendiente, m.pagado
      from public.movimientos m
     where m.cliente_id = v_cliente.id
     order by m.fecha_hora desc
     limit least(greatest(coalesce(p_limit, 50), 1), 200);
end;
$$;

create or replace function public.portal_cambiar_pin(
  p_telefono   text,
  p_pin_actual text,
  p_pin_nuevo  text
) returns boolean
language plpgsql
security definer
set search_path = extensions, public
as $$
declare
  v_id  uuid;
  v_tel text := public.pin_normalizar(p_telefono);
begin
  if p_pin_nuevo is null or p_pin_nuevo !~ '^[0-9]{4}$' then
    raise exception 'El nuevo PIN debe tener exactamente 4 dígitos';
  end if;

  if v_tel = '' or public.pin_bloqueado(v_tel) then
    return false;
  end if;

  select id into v_id
    from public.clientes
   where right(regexp_replace(telefono, '\D', '', 'g'), 10) = v_tel
     and pin_hash is not null
     and pin_hash = extensions.crypt(p_pin_actual, pin_hash)
   limit 1;

  if v_id is null then
    perform public.pin_registrar(v_tel, false);
    return false;
  end if;

  update public.clientes
     set pin_hash = extensions.crypt(p_pin_nuevo, extensions.gen_salt('bf', 10))
   where id = v_id;

  perform public.pin_registrar(v_tel, true);
  return true;
end;
$$;

-- La inicialización del PIN solo la usa el personal autenticado (nunca anon)
create or replace function public.portal_inicializar_pin(
  p_telefono text,
  p_pin      text
) returns boolean
language plpgsql
security definer
set search_path = extensions, public
as $$
declare
  v_id  uuid;
  v_tel text := public.pin_normalizar(p_telefono);
begin
  if p_pin is null or p_pin !~ '^[0-9]{4}$' or v_tel = '' then
    return false;
  end if;

  select id into v_id
    from public.clientes
   where right(regexp_replace(telefono, '\D', '', 'g'), 10) = v_tel
     and pin_hash is null
   limit 1;

  if v_id is null then return false; end if;

  update public.clientes
     set pin_hash = extensions.crypt(p_pin, extensions.gen_salt('bf', 10))
   where id = v_id;

  return true;
end;
$$;

revoke execute on function public.portal_consultar_cliente(text, text, text)       from public, anon;
revoke execute on function public.portal_consultar_movimientos(text, text, int)    from public, anon;
revoke execute on function public.portal_cambiar_pin(text, text, text)             from public, anon;
revoke execute on function public.portal_inicializar_pin(text, text)               from public, anon;

grant execute on function public.portal_consultar_cliente(text, text, text)     to anon, authenticated;
grant execute on function public.portal_consultar_movimientos(text, text, int)  to anon, authenticated;
grant execute on function public.portal_cambiar_pin(text, text, text)           to anon, authenticated;
grant execute on function public.portal_inicializar_pin(text, text)             to authenticated;

commit;

-- ==============================================================================
-- Verificación posterior. La consulta no debe devolver filas de escritura
-- para anon. Si aparece grantee = 'PUBLIC', revocar también ese rol:
--   revoke all on public.clientes from public;  (repetir en cada tabla privada)
-- ==============================================================================
-- select grantee, table_name, privilege_type
--   from information_schema.role_table_grants
--  where table_schema = 'public'
--    and grantee in ('anon', 'PUBLIC')
--  order by grantee, table_name, privilege_type;
