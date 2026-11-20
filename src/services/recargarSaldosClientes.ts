import { supabase, isSupabaseConfigured } from '../lib/supabaseClient';

export interface LogRecargaSaldoCliente {
  clienteId: string;
  codigo?: string;
  nombre: string;
  totalFiadosCredito: number;
  fiadosNoPagadosAntes: number;
  totalAbonos: number;
  saldoAnterior: number;
  saldoNuevo: number;
  diferencia: number;
  movimientosRevisados: number;
  movimientosFifoCorregidos: number;
  saldoActualizado: boolean;
  fifoActualizado: boolean;
}

export interface ResultadoRecargarSaldos {
  ejecutadoEn: string;
  totalClientes: number;
  totalMovimientos: number;
  clientesConSaldoCorregido: number;
  clientesConFifoCorregido: number;
  detalles: LogRecargaSaldoCliente[];
  logs: string[];
}

const round2 = (n: number): number => Math.round((Number(n) || 0) * 100) / 100;

const esCompraContadoObs = (tipo?: string, observaciones?: string | null): boolean => {
  if (tipo !== 'Fiado') return false;
  const obs = (observaciones || '').trim();
  if (/^compra de contado/i.test(obs)) return true;
  const metodoMatch = obs.match(/\]\s*\(([^)]+)\)\s*-/);
  if (metodoMatch) {
    const met = metodoMatch[1].trim().toLowerCase();
    if (met === 'efectivo' || met === 'tarjeta' || met === 'transferencia') return true;
  }
  return false;
};

/**
 * Recorre la tabla de movimientos de cada cliente en Supabase,
 * calcula el saldo real sumando los fiados a crédito pendientes tras aplicar
 * cronológicamente (FIFO) todos los abonos, repara estados FIFO desfasados
 * (`pagado`, `monto_pagado`, `saldo_pendiente`, `fiados_pagados_ids`)
 * y actualiza el campo `saldo` en la tabla `clientes`.
 */
export async function recargarSaldosClientes(options?: {
  clienteId?: string;
  onLog?: (line: string) => void;
}): Promise<ResultadoRecargarSaldos> {
  const logs: string[] = [];
  const emit = (msg: string) => {
    const line = `[${new Date().toISOString()}] ${msg}`;
    logs.push(line);
    if (options?.onLog) {
      options.onLog(line);
    }
  };

  if (!isSupabaseConfigured) {
    emit('ERROR: Supabase no está configurado.');
    return {
      ejecutadoEn: new Date().toISOString(),
      totalClientes: 0,
      totalMovimientos: 0,
      clientesConSaldoCorregido: 0,
      clientesConFifoCorregido: 0,
      detalles: [],
      logs
    };
  }

  emit('Iniciando recargarSaldosClientes()...');

  let cliQuery = supabase
    .from('clientes')
    .select('id, codigo, nombre, saldo')
    .order('nombre', { ascending: true });

  if (options?.clienteId) {
    cliQuery = cliQuery.eq('id', options.clienteId);
  }

  const { data: clientes, error: cliErr } = await cliQuery;
  if (cliErr || !clientes) {
    const errMsg = cliErr?.message || 'No se pudieron consultar los clientes';
    emit(`ERROR consultando clientes: ${errMsg}`);
    throw new Error(errMsg);
  }

  emit(`Clientes cargados desde Supabase: ${clientes.length}`);

  const movs: any[] = [];
  const pageSize = 1000;
  let offset = 0;

  while (true) {
    let movQuery = supabase
      .from('movimientos')
      .select(
        'id, codigo, cliente_id, tipo, monto, observaciones, fecha_hora, created_at, pagado, monto_pagado, saldo_pendiente, fiados_pagados_ids'
      )
      .order('fecha_hora', { ascending: true })
      .order('created_at', { ascending: true })
      .range(offset, offset + pageSize - 1);

    if (options?.clienteId) {
      movQuery = movQuery.eq('cliente_id', options.clienteId);
    }

    const { data: page, error: movErr } = await movQuery;
    if (movErr) {
      emit(`ERROR consultando movimientos: ${movErr.message}`);
      throw new Error(movErr.message);
    }
    if (!page || page.length === 0) break;
    movs.push(...page);
    if (page.length < pageSize) break;
    offset += pageSize;
  }

  emit(`Movimientos cargados desde Supabase: ${movs.length}`);

  const movsPorCliente = new Map<string, any[]>();
  for (const m of movs) {
    const cid = String(m.cliente_id || '');
    if (!cid) continue;
    const list = movsPorCliente.get(cid);
    if (list) list.push(m);
    else movsPorCliente.set(cid, [m]);
  }

  const detalles: LogRecargaSaldoCliente[] = [];
  let clientesConSaldoCorregido = 0;
  let clientesConFifoCorregido = 0;

  for (const cli of clientes) {
    const movsCli = movsPorCliente.get(String(cli.id)) || [];
    const saldoAnterior = round2(cli.saldo);

    let totalFiadosCredito = 0;
    let fiadosNoPagadosAntes = 0;
    let totalAbonos = 0;

    interface FiadoSim {
      id: string;
      codigo?: string;
      monto: number;
      pagadoActual: boolean;
      montoPagadoActual: number;
      saldoPendienteActual: number;
      nuevoPagado: boolean;
      nuevoMontoPagado: number;
      nuevoSaldoPendiente: number;
    }

    interface AbonoSim {
      id: string;
      monto: number;
      fiadosIdsActual: string[];
      nuevosFiadosIds: string[];
    }

    const fiadosSim: FiadoSim[] = [];
    const abonosSim: AbonoSim[] = [];

    for (const m of movsCli) {
      const monto = round2(m.monto);
      if (m.tipo === 'Fiado') {
        if (esCompraContadoObs(m.tipo, m.observaciones)) {
          if (!m.pagado || Number(m.saldo_pendiente) > 0.009) {
            const { error: updContErr } = await supabase
              .from('movimientos')
              .update({ pagado: true, monto_pagado: monto, saldo_pendiente: 0 })
              .eq('id', m.id);
            if (updContErr) {
              emit(`  [WARN] ${cli.nombre}: No se pudo normalizar compra de contado ${m.id}: ${updContErr.message}`);
            }
          }
        } else {
          totalFiadosCredito = round2(totalFiadosCredito + monto);
          if (!m.pagado) {
            fiadosNoPagadosAntes = round2(fiadosNoPagadosAntes + monto);
          }
          fiadosSim.push({
            id: m.id,
            codigo: m.codigo,
            monto,
            pagadoActual: !!m.pagado,
            montoPagadoActual: round2(m.monto_pagado),
            saldoPendienteActual:
              m.saldo_pendiente !== null && m.saldo_pendiente !== undefined
                ? round2(m.saldo_pendiente)
                : monto,
            nuevoPagado: false,
            nuevoMontoPagado: 0,
            nuevoSaldoPendiente: monto
          });
        }
      } else if (m.tipo === 'Abono') {
        totalAbonos = round2(totalAbonos + monto);
        abonosSim.push({
          id: m.id,
          monto,
          fiadosIdsActual: Array.isArray(m.fiados_pagados_ids) ? m.fiados_pagados_ids.map(String) : [],
          nuevosFiadosIds: []
        });
      }
    }

    // Asignación FIFO cronológica de abonos sobre los fiados de crédito
    for (const abono of abonosSim) {
      let restante = abono.monto;
      for (const fiado of fiadosSim) {
        if (restante <= 0) break;
        if (fiado.nuevoSaldoPendiente <= 0) continue;
        const aplicar = Math.min(restante, fiado.nuevoSaldoPendiente);
        fiado.nuevoSaldoPendiente = Math.max(0, round2(fiado.nuevoSaldoPendiente - aplicar));
        fiado.nuevoMontoPagado = round2(fiado.nuevoMontoPagado + aplicar);
        fiado.nuevoPagado = fiado.nuevoSaldoPendiente <= 0.009;
        abono.nuevosFiadosIds.push(fiado.id);
        restante = round2(restante - aplicar);
      }
    }

    // Suma exacta de los fiados pendientes tras descontar los abonos
    const sumaPendienteFifo = round2(
      fiadosSim.reduce((acc, f) => acc + f.nuevoSaldoPendiente, 0)
    );
    const saldoNeto = Math.max(0, round2(totalFiadosCredito - totalAbonos));
    const saldoNuevo = Math.abs(sumaPendienteFifo - saldoNeto) >= 0.01 ? saldoNeto : sumaPendienteFifo;
    const diferencia = round2(saldoNuevo - saldoAnterior);

    let movimientosFifoCorregidos = 0;

    for (const f of fiadosSim) {
      const cambio =
        Math.abs(f.nuevoSaldoPendiente - f.saldoPendienteActual) >= 0.01 ||
        Math.abs(f.nuevoMontoPagado - f.montoPagadoActual) >= 0.01 ||
        f.nuevoPagado !== f.pagadoActual;

      if (cambio) {
        const { error: movUpdErr } = await supabase
          .from('movimientos')
          .update({
            pagado: f.nuevoPagado,
            monto_pagado: f.nuevoMontoPagado,
            saldo_pendiente: f.nuevoSaldoPendiente
          })
          .eq('id', f.id);

        if (movUpdErr) {
          emit(`  [ERROR] ${cli.nombre} - Movimiento ${f.codigo || f.id}: ${movUpdErr.message}`);
        } else {
          movimientosFifoCorregidos++;
          emit(
            `  [FIFO CORREGIDO] ${cli.nombre} · ${f.codigo || f.id} (RD$ ${f.monto.toFixed(2)}): ` +
              `pendiente RD$ ${f.saldoPendienteActual.toFixed(2)} -> RD$ ${f.nuevoSaldoPendiente.toFixed(2)} | ` +
              `pagado: ${f.pagadoActual} -> ${f.nuevoPagado}`
          );
        }
      }
    }

    for (const a of abonosSim) {
      if (JSON.stringify(a.fiadosIdsActual) !== JSON.stringify(a.nuevosFiadosIds)) {
        await supabase
          .from('movimientos')
          .update({ fiados_pagados_ids: a.nuevosFiadosIds })
          .eq('id', a.id);
      }
    }

    const necesitaActualizarSaldo = Math.abs(diferencia) >= 0.01;
    let saldoActualizado = false;

    if (necesitaActualizarSaldo || movimientosFifoCorregidos > 0) {
      const { error: cliUpdErr } = await supabase
        .from('clientes')
        .update({ saldo: saldoNuevo })
        .eq('id', cli.id);

      if (cliUpdErr) {
        emit(`  [ERROR] Actualizando saldo de ${cli.nombre}: ${cliUpdErr.message}`);
      } else {
        saldoActualizado = necesitaActualizarSaldo;
      }
    }

    if (saldoActualizado) clientesConSaldoCorregido++;
    if (movimientosFifoCorregidos > 0) clientesConFifoCorregido++;

    if (saldoActualizado || movimientosFifoCorregidos > 0) {
      emit(
        `[CORREGIDO] ${cli.nombre} (${cli.codigo || cli.id}): ` +
          `Fiados RD$ ${totalFiadosCredito.toFixed(2)} - Abonos RD$ ${totalAbonos.toFixed(2)} = ` +
          `Saldo anterior RD$ ${saldoAnterior.toFixed(2)} -> Saldo nuevo RD$ ${saldoNuevo.toFixed(2)} ` +
          `(Movs FIFO reparados: ${movimientosFifoCorregidos})`
      );
    } else {
      emit(
        `[OK] ${cli.nombre}: Fiados RD$ ${totalFiadosCredito.toFixed(2)} - Abonos RD$ ${totalAbonos.toFixed(2)} = RD$ ${saldoNuevo.toFixed(2)} (cuadrado)`
      );
    }

    detalles.push({
      clienteId: cli.id,
      codigo: cli.codigo,
      nombre: cli.nombre,
      totalFiadosCredito,
      fiadosNoPagadosAntes,
      totalAbonos,
      saldoAnterior,
      saldoNuevo,
      diferencia,
      movimientosRevisados: movsCli.length,
      movimientosFifoCorregidos,
      saldoActualizado,
      fifoActualizado: movimientosFifoCorregidos > 0
    });
  }

  emit(
    `Proceso finalizado. Clientes revisados: ${clientes.length} | ` +
      `Saldos actualizados: ${clientesConSaldoCorregido} | ` +
      `Clientes con FIFO reparado: ${clientesConFifoCorregido}`
  );

  return {
    ejecutadoEn: new Date().toISOString(),
    totalClientes: clientes.length,
    totalMovimientos: movs.length,
    clientesConSaldoCorregido,
    clientesConFifoCorregido,
    detalles,
    logs
  };
}
