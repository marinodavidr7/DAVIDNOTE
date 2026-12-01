-- ==============================================================================
-- COLMAPP · PORTAL DEL CLIENTE SIN ACCESO ANÓNIMO A TABLAS (2026-10-30)
-- ==============================================================================
-- Requerido después de aplicar supabase_hardening.sql.
-- Aporta:
--   1. Corrección de portal_cambiar_pin (evita el statement timeout del bcrypt).
--   2. portal_dashboard: cliente + movimientos + autorizados en una sola llamada.
--   3. portal_gestionar_autorizado: alta/edición/bloqueo/baja desde el portal.
--   4. Auditoría real en auditoria_logs mediante triggers.
-- Idempotente. Ejecutar completo en el SQL Editor de Supabase.
-- ==============================================================================

begin;

-- 1. Cambio de PIN: ubicar la fila primero y ejecutar bcrypt una sola vez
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
  v_id      uuid;
  v_hash    text;
  v_tel     text := public.pin_normalizar(p_telefono);
begin
  if p_pin_nuevo is null or p_pin_nuevo !~ '^[0-9]{4}$' then
    raise exception 'El nuevo PIN debe tener exactamente 4 dígitos';
  end if;

  if v_tel = '' or public.pin_bloqueado(v_tel) then
    return false;
  end if;

  select id, pin_hash into v_id, v_hash
    from public.clientes
   where right(regexp_replace(telefono, '\D', '', 'g'), 10) = v_tel
     and pin_hash is not null
   limit 1;

  if v_id is null or v_hash is null or v_hash <> extensions.crypt(p_pin_actual, v_hash) then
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

revoke execute on function public.portal_cambiar_pin(text, text, text) from public, anon;
grant execute on function public.portal_cambiar_pin(text, text, text) to anon, authenticated;

-- 1b. Al cambiar o restablecer el PIN del cliente, limpiar intentos fallidos previos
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

-- 2. Dashboard del portal (una sola verificación de PIN)
create or replace function public.portal_dashboard(
  p_telefono text,
  p_pin      text
) returns jsonb
language plpgsql
security definer
set search_path = extensions, public
as $$
declare
  v_cliente public.clientes%rowtype;
  v_tel     text := public.pin_normalizar(p_telefono);
  v_movs    jsonb;
  v_auts    jsonb;
begin
  if p_pin is null or v_tel = '' then return null; end if;
  if public.pin_bloqueado(v_tel) then
    return jsonb_build_object(
      'bloqueado_intentos', true,
      'message', 'Demasiados intentos fallidos. Espera 15 minutos o solicita al colmado que actualice tu PIN.'
    );
  end if;

  select * into v_cliente
    from public.clientes c
   where right(regexp_replace(c.telefono, '\D', '', 'g'), 10) = v_tel
   limit 1;

  if v_cliente.id is null
     or v_cliente.pin_hash is null
     or v_cliente.pin_hash <> extensions.crypt(p_pin, v_cliente.pin_hash) then
    perform public.pin_registrar(v_tel, false);
    return null;
  end if;

  perform public.pin_registrar(v_tel, true);

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', m.id,
           'codigo', m.codigo,
           'tipo', m.tipo,
           'monto', m.monto,
           'fecha_hora', m.fecha_hora,
           'observaciones', m.observaciones,
           'saldo_pendiente', m.saldo_pendiente,
           'monto_pagado', m.monto_pagado,
           'pagado', m.pagado
         ) order by m.fecha_hora desc), '[]'::jsonb)
    into v_movs
    from public.movimientos m
   where m.cliente_id = v_cliente.id;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', a.id,
           'nombre', a.nombre,
           'parentesco', a.parentesco,
           'telefono', a.telefono,
           'bloqueado', a.bloqueado
         ) order by a.created_at asc), '[]'::jsonb)
    into v_auts
    from public.autorizados a
   where a.cliente_id = v_cliente.id;

  return jsonb_build_object(
    'cliente', jsonb_build_object(
      'id', v_cliente.id,
      'codigo', v_cliente.codigo,
      'nombre', v_cliente.nombre,
      'apodo', v_cliente.apodo,
      'telefono', v_cliente.telefono,
      'saldo', v_cliente.saldo,
      'limite', v_cliente.limite,
      'dias_pago', v_cliente.dias_pago,
      'bloqueada', v_cliente.bloqueada,
      'numero_cuenta', v_cliente.numero_cuenta,
      'nfc_uid', v_cliente.nfc_uid,
      'codigo_qr', v_cliente.codigo_qr
    ),
    'movimientos', v_movs,
    'autorizados', v_auts
  );
end;
$$;

revoke execute on function public.portal_dashboard(text, text) from public, anon;
grant execute on function public.portal_dashboard(text, text) to anon, authenticated;

-- 3. Gestión de autorizados desde el portal (siempre validando PIN)
create or replace function public.portal_gestionar_autorizado(
  p_telefono  text,
  p_pin       text,
  p_accion    text,
  p_autorizado_id uuid   default null,
  p_nombre    text   default null,
  p_parentesco text  default null,
  p_telefono_autorizado text default null,
  p_bloqueado boolean default null
) returns jsonb
language plpgsql
security definer
set search_path = extensions, public
as $$
declare
  v_cliente public.clientes%rowtype;
  v_tel     text := public.pin_normalizar(p_telefono);
  v_aut     public.autorizados%rowtype;
begin
  if p_pin is null or v_tel = '' then
    return jsonb_build_object('ok', false, 'message', 'Sesión no válida.');
  end if;
  if public.pin_bloqueado(v_tel) then
    return jsonb_build_object('ok', false, 'message', 'Demasiados intentos. Intenta en 15 minutos.');
  end if;

  select * into v_cliente
    from public.clientes c
   where right(regexp_replace(c.telefono, '\D', '', 'g'), 10) = v_tel
   limit 1;

  if v_cliente.id is null
     or v_cliente.pin_hash is null
     or v_cliente.pin_hash <> extensions.crypt(p_pin, v_cliente.pin_hash) then
    perform public.pin_registrar(v_tel, false);
    return jsonb_build_object('ok', false, 'message', 'PIN incorrecto.');
  end if;

  perform public.pin_registrar(v_tel, true);

  if p_accion = 'crear' then
    if coalesce(trim(p_nombre), '') = '' or coalesce(trim(p_parentesco), '') = '' then
      return jsonb_build_object('ok', false, 'message', 'Nombre y parentesco son requeridos.');
    end if;
    if lower(trim(p_parentesco)) = 'titular' then
      return jsonb_build_object('ok', false, 'message', 'No se puede registrar otro titular.');
    end if;
    if (select count(*) from public.autorizados a where a.cliente_id = v_cliente.id) >= 8 then
      return jsonb_build_object('ok', false, 'message', 'Límite de 8 autorizados alcanzado.');
    end if;

    insert into public.autorizados (cliente_id, nombre, parentesco, telefono)
    values (v_cliente.id, trim(p_nombre), trim(p_parentesco), nullif(trim(coalesce(p_telefono_autorizado, '')), ''))
    returning * into v_aut;

    return jsonb_build_object('ok', true, 'autorizado', jsonb_build_object(
      'id', v_aut.id, 'nombre', v_aut.nombre, 'parentesco', v_aut.parentesco,
      'telefono', v_aut.telefono, 'bloqueado', v_aut.bloqueado));
  end if;

  if p_autorizado_id is null then
    return jsonb_build_object('ok', false, 'message', 'Autorizado no indicado.');
  end if;

  select * into v_aut
    from public.autorizados
   where id = p_autorizado_id and cliente_id = v_cliente.id;

  if v_aut.id is null then
    return jsonb_build_object('ok', false, 'message', 'Autorizado no encontrado.');
  end if;

  if p_accion = 'editar' then
    if lower(v_aut.parentesco) = 'titular' then
      return jsonb_build_object('ok', false, 'message', 'El titular no se puede editar desde el portal.');
    end if;
    if lower(trim(coalesce(p_parentesco, ''))) = 'titular' then
      return jsonb_build_object('ok', false, 'message', 'Solo puede existir un titular.');
    end if;

    update public.autorizados
       set nombre = coalesce(nullif(trim(p_nombre), ''), nombre),
           parentesco = coalesce(nullif(trim(p_parentesco), ''), parentesco),
           telefono = nullif(trim(coalesce(p_telefono_autorizado, '')), ''),
           updated_at = now()
     where id = v_aut.id
     returning * into v_aut;

  elsif p_accion = 'bloquear' then
    if lower(v_aut.parentesco) = 'titular' then
      return jsonb_build_object('ok', false, 'message', 'El titular no se puede bloquear.');
    end if;
    update public.autorizados
       set bloqueado = coalesce(p_bloqueado, true), updated_at = now()
     where id = v_aut.id
     returning * into v_aut;

  elsif p_accion = 'eliminar' then
    if lower(v_aut.parentesco) = 'titular' then
      return jsonb_build_object('ok', false, 'message', 'El titular no se puede eliminar.');
    end if;
    delete from public.autorizados where id = v_aut.id;
    return jsonb_build_object('ok', true);

  else
    return jsonb_build_object('ok', false, 'message', 'Acción no soportada.');
  end if;

  return jsonb_build_object('ok', true, 'autorizado', jsonb_build_object(
    'id', v_aut.id, 'nombre', v_aut.nombre, 'parentesco', v_aut.parentesco,
    'telefono', v_aut.telefono, 'bloqueado', v_aut.bloqueado));
end;
$$;

revoke execute on function public.portal_gestionar_autorizado(text, text, text, uuid, text, text, text, boolean) from public, anon;
grant execute on function public.portal_gestionar_autorizado(text, text, text, uuid, text, text, text, boolean) to anon, authenticated;

-- 4. Auditoría real del lado del servidor
create or replace function public.audit_movimientos()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_usuario text;
  v_detalle jsonb;
begin
  select nombre into v_usuario
    from public.usuarios
   where auth_user_id = auth.uid()
   limit 1;
  v_usuario := coalesce(v_usuario, 'sistema');

  if tg_op = 'DELETE' then
    v_detalle := jsonb_build_object('id', old.id, 'codigo', old.codigo, 'cliente_id', old.cliente_id,
                                    'tipo', old.tipo, 'monto', old.monto, 'auth_uid', auth.uid());
  else
    v_detalle := jsonb_build_object('id', new.id, 'codigo', new.codigo, 'cliente_id', new.cliente_id,
                                    'tipo', new.tipo, 'monto', new.monto, 'auth_uid', auth.uid());
  end if;

  insert into public.auditoria_logs (usuario, tipo, accion, detalle, ip_address)
  values (v_usuario, 'Admin',
          case tg_op when 'INSERT' then 'Crear Movimiento'
                     when 'UPDATE' then 'Editar Movimiento'
                     else 'Eliminar Movimiento' end,
          v_detalle::text, 'db-trigger');

  return null;
end;
$$;

drop trigger if exists trg_audit_movimientos on public.movimientos;
create trigger trg_audit_movimientos
  after insert or update or delete on public.movimientos
  for each row execute function public.audit_movimientos();

create or replace function public.audit_clientes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_usuario text;
begin
  select nombre into v_usuario
    from public.usuarios
   where auth_user_id = auth.uid()
   limit 1;
  v_usuario := coalesce(v_usuario, 'sistema');

  if tg_op = 'DELETE' then
    insert into public.auditoria_logs (usuario, tipo, accion, detalle, ip_address)
    values (v_usuario, 'Admin', 'Eliminar Cliente',
            jsonb_build_object('id', old.id, 'codigo', old.codigo, 'nombre', old.nombre,
                               'saldo', old.saldo, 'auth_uid', auth.uid())::text, 'db-trigger');
  elsif tg_op = 'UPDATE' and (old.saldo is distinct from new.saldo
                              or old.limite is distinct from new.limite
                              or old.bloqueada is distinct from new.bloqueada) then
    insert into public.auditoria_logs (usuario, tipo, accion, detalle, ip_address)
    values (v_usuario, 'Admin', 'Cambio en Cliente',
            jsonb_build_object('id', new.id, 'codigo', new.codigo, 'nombre', new.nombre,
                               'saldo_antes', old.saldo, 'saldo_despues', new.saldo,
                               'limite_antes', old.limite, 'limite_despues', new.limite,
                               'bloqueada_antes', old.bloqueada, 'bloqueada_despues', new.bloqueada,
                               'auth_uid', auth.uid())::text, 'db-trigger');
  end if;

  return null;
end;
$$;

drop trigger if exists trg_audit_clientes on public.clientes;
create trigger trg_audit_clientes
  after update or delete on public.clientes
  for each row execute function public.audit_clientes();

commit;

-- Verificación rápida
-- select public.portal_dashboard('0000000000', '0000');           -- debe devolver null
-- select public.portal_gestionar_autorizado('0000000000','0000','crear','0',null,null,null,null); -- null

-- ==============================================================================
-- COLMAPP: RECALCULAR FIFO DEL SALDO DEL CLIENTE AL INSERTAR/EDITAR/ELIMINAR
-- (réplica del bloque en actualizar_trigger_eliminar_movimiento.sql; si ejecutas
--  ambos archivos, la instalación es idempotente: or replace / drop if exists)
-- ==============================================================================

begin;

create or replace function public.recalcular_fifo_cliente(p_cliente_id uuid)
returns numeric
language plpgsql
security definer
set search_path = public
as $$
declare
  v_abono record;
  v_fiado record;
  v_restante numeric(12,2);
  v_aplicar numeric(12,2);
  v_nuevo_saldo numeric(12,2) := 0;
begin
  -- Evitar recursión del trigger sobre public.movimientos.
  perform set_config('colmapp.fifo_ok', '1', true);

  -- 1. Reset: los fiados de crédito vuelven a su monto completo.
  for v_fiado in
    select id, monto
      from public.movimientos
     where cliente_id = p_cliente_id
       and tipo = 'Fiado'
       and lower(coalesce(metodo_pago, 'Crédito')) not in ('efectivo', 'tarjeta', 'transferencia')
       and lower(coalesce(observaciones, '')) not like 'compra de contado%'
  loop
    update public.movimientos
       set saldo_pendiente = v_fiado.monto,
           monto_pagado = 0,
           pagado = false
     where id = v_fiado.id;
  end loop;

  -- 2. FIFO: aplicar abonos cronológicamente.
  for v_abono in
    select id, monto
      from public.movimientos
     where cliente_id = p_cliente_id
       and tipo = 'Abono'
     order by fecha_hora asc, codigo asc nulls last, id asc
  loop
    v_restante := v_abono.monto;
    for v_fiado in
      select id, saldo_pendiente
        from public.movimientos
       where cliente_id = p_cliente_id
         and tipo = 'Fiado'
         and saldo_pendiente > 0
         and lower(coalesce(metodo_pago, 'Crédito')) not in ('efectivo', 'tarjeta', 'transferencia')
         and lower(coalesce(observaciones, '')) not like 'compra de contado%'
       order by fecha_hora asc, codigo asc nulls last, id asc
    loop
      exit when v_restante <= 0.009;
      v_aplicar := least(v_restante, v_fiado.saldo_pendiente);
      update public.movimientos
         set saldo_pendiente = greatest(saldo_pendiente - v_aplicar, 0),
             monto_pagado = monto_pagado + v_aplicar,
             pagado = (saldo_pendiente - v_aplicar) <= 0.009
       where id = v_fiado.id;
      v_restante := v_restante - v_aplicar;
    end loop;
  end loop;

  -- 3. Saldo del cliente = suma de pendientes de fiados de crédito.
  select coalesce(sum(m.saldo_pendiente), 0)
    into v_nuevo_saldo
    from public.movimientos m
   where m.cliente_id = p_cliente_id
     and m.tipo = 'Fiado'
     and lower(coalesce(m.metodo_pago, 'Crédito')) not in ('efectivo', 'tarjeta', 'transferencia')
     and lower(coalesce(m.observaciones, '')) not like 'compra de contado%';

  update public.clientes
     set saldo = greatest(v_nuevo_saldo, 0)
   where id = p_cliente_id;

  return greatest(v_nuevo_saldo, 0);
end;
$$;

grant execute on function public.recalcular_fifo_cliente(uuid) to anon, authenticated;

create or replace function public.trg_movimiento_fifo_recalc()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cid uuid;
begin
  if current_setting('colmapp.fifo_ok', true) = '1' then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;

  v_cid := case when tg_op = 'DELETE' then old.cliente_id else new.cliente_id end;
  perform public.recalcular_fifo_cliente(v_cid);

  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$$;

drop trigger if exists trg_mov_saldo on public.movimientos;
drop trigger if exists trg_mov_saldo_delete on public.movimientos;
drop trigger if exists trg_mov_fifo_recalc on public.movimientos;
create trigger trg_mov_fifo_recalc
  after insert or update or delete on public.movimientos
  for each row execute function public.trg_movimiento_fifo_recalc();

create or replace function public.developer_recalcular_saldo_cliente(p_cliente_id uuid)
returns numeric
language plpgsql
security definer
set search_path = public
as $$
begin
  return public.recalcular_fifo_cliente(p_cliente_id);
end;
$$;

do $$
declare
  r record;
begin
  for r in select distinct cliente_id from public.movimientos loop
    perform public.recalcular_fifo_cliente(r.cliente_id);
  end loop;
end $$;

create or replace function public.auditar_y_recalcular_saldos_masivo(p_cliente_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  v_reporte jsonb := '[]'::jsonb;
  v_revisados int := 0;
  v_anterior numeric(12,2);
  v_nuevo numeric(12,2);
  v_fiados numeric(12,2);
  v_abonos numeric(12,2);
begin
  for r in
    select id
      from public.clientes
     where (p_cliente_id is null or id = p_cliente_id)
     order by id
  loop
    v_fiados := (select coalesce(sum(m.monto), 0) from public.movimientos m
                  where m.cliente_id = r.id and m.tipo = 'Fiado'
                    and lower(coalesce(m.metodo_pago, 'Crédito')) not in ('efectivo', 'tarjeta', 'transferencia')
                    and lower(coalesce(m.observaciones, '')) not like 'compra de contado%');
    v_abonos := (select coalesce(sum(m.monto), 0) from public.movimientos m
                  where m.cliente_id = r.id and m.tipo = 'Abono');
    v_anterior := (select saldo from public.clientes where id = r.id);
    v_nuevo := public.recalcular_fifo_cliente(r.id);
    v_revisados := v_revisados + 1;
    if abs(v_nuevo - coalesce(v_anterior, 0)) >= 0.005 then
      v_reporte := v_reporte || jsonb_build_object(
        'cliente_id', r.id,
        'total_fiados', v_fiados,
        'total_abonos', v_abonos,
        'saldo_anterior', coalesce(v_anterior, 0),
        'saldo_nuevo', v_nuevo,
        'diferencia', v_nuevo - coalesce(v_anterior, 0)
      );
    end if;
  end loop;
  return jsonb_build_object('revisados', v_revisados, 'corregidos', v_reporte);
end;
$$;

grant execute on function public.auditar_y_recalcular_saldos_masivo(uuid) to anon, authenticated;


commit;

-- select 'recalcular_fifo_cliente instalado para TODOS los clientes' as resultado;
