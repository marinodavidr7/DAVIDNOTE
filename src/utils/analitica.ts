import { ClienteCalculado, EstadoPago, Movimiento } from '../types';
import { formatoMoneda as formatearMonto } from './paymentCycle';

const MS_POR_DIA = 86_400_000;

export type NivelEsfuerzo = 'Alto' | 'Medio' | 'Bajo';

export interface Recomendacion {
  id: string;
  titulo: string;
  detalle: string;
  accion: string;
  impacto: NivelEsfuerzo;
  esfuerzo: NivelEsfuerzo;
  clientes: number;
  monto: number;
}

export interface GrupoAging {
  clave: string;
  etiqueta: string;
  monto: number;
  clientes: number;
  pct: number;
}

export interface ClienteRiesgo {
  id: number;
  nombre: string;
  saldo: number;
  limite: number;
  usoLimitePct: number;
  diasAtraso: number;
  diasSinAbono: number | null;
  estadoPago: EstadoPago;
  score: number;
  bloqueada: boolean;
}

export interface SemanaFlujo {
  etiqueta: string;
  fiados: number;
  abonos: number;
  neto: number;
}

export interface MetricasCartera {
  totalCartera: number;
  deudoresActivos: number;
  clientesRegistrados: number;
  ticketPromedio: number;
  deudaVencida: number;
  pctVencida: number;
  saldoRiesgoAlto: number;
  pctSaldoRiesgoAlto: number;
  atrasoPromedioPonderado: number;
  concentracionTop5: number;
  clientesAlLimite: number;
  clientesSinAbono: number;
  exposicionLimite: number;
  fiados30: number;
  abonos30: number;
  tasaRecuperacion30: number | null;
  fiados90: number;
  abonos90: number;
  tasaRecuperacion90: number | null;
  diasCobertura: number | null;
}

export interface AnaliticaNegocio {
  generadoEn: string;
  cartera: MetricasCartera;
  aging: GrupoAging[];
  topRiesgo: ClienteRiesgo[];
  semanas: SemanaFlujo[];
  recomendaciones: Recomendacion[];
  alertasDatos: string[];
  trazabilidadPct: number;
  movimientosAnalizados: number;
}

const inicioDia = (d: Date): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate());

const diasHasta = (desde: Date, hasta: Date): number =>
  Math.max(0, Math.floor((inicioDia(hasta).getTime() - inicioDia(desde).getTime()) / MS_POR_DIA));

const PATRON_SOLO_FECHA = /^\d{4}-\d{2}-\d{2}$/;

const fechaValida = (valor?: string | null): Date | null => {
  if (!valor) return null;
  if (PATRON_SOLO_FECHA.test(valor)) {
    const [anio, mes, dia] = valor.split('-').map(Number);
    const local = new Date(anio, mes - 1, dia);
    const valida =
      !isNaN(local.getTime()) && local.getMonth() === mes - 1 && local.getDate() === dia;
    return valida ? local : null;
  }
  const f = new Date(valor);
  return isNaN(f.getTime()) ? null : f;
};

const redondear = (n: number, decimales = 0): number => {
  const factor = Math.pow(10, decimales);
  return Math.round(n * factor) / factor;
};

const porcentaje = (parte: number, total: number): number =>
  total > 0 ? redondear((parte / total) * 100, 1) : 0;

const etiquetaCorta = (d: Date): string => {
  const meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  return `${d.getDate()} ${meses[d.getMonth()]}`;
};

const sumarMovimientos = (
  movimientos: Movimiento[],
  desde: number,
  hasta: number
): { fiados: number; abonos: number } => {
  let fiados = 0;
  let abonos = 0;
  for (const m of movimientos) {
    const fecha = fechaValida(m.fechaHora);
    if (!fecha) continue;
    const t = fecha.getTime();
    if (t < desde || t >= hasta) continue;
    if (m.tipo === 'Fiado') fiados += m.monto || 0;
    else if (m.tipo === 'Abono') abonos += m.monto || 0;
  }
  return { fiados, abonos };
};

export function calcularAnalitica(
  clientes: ClienteCalculado[],
  movimientos: Movimiento[],
  hoy: Date = new Date()
): AnaliticaNegocio {
  const deudores = clientes.filter(c => Number(c.saldo) > 0);

  // Fiados individuales todavía pendientes: permiten medir cuánta cartera es trazable.
  const fiadosPendientes = new Map<number, { monto: number; masAntiguo: Date }>();
  let movimientosConFechaInvalida = 0;
  let movimientosConFechaFutura = 0;
  const limiteFuturo = hoy.getTime() + MS_POR_DIA;

  for (const m of movimientos) {
    const fecha = fechaValida(m.fechaHora);
    if (!fecha) {
      movimientosConFechaInvalida++;
      continue;
    }
    if (fecha.getTime() > limiteFuturo) {
      movimientosConFechaFutura++;
      continue;
    }
    if (m.tipo !== 'Fiado') continue;
    const pendiente = typeof m.saldoPendiente === 'number' ? m.saldoPendiente : m.pagado ? 0 : m.monto || 0;
    if (!(pendiente > 0)) continue;
    const previo = fiadosPendientes.get(m.idCliente);
    if (!previo) {
      fiadosPendientes.set(m.idCliente, { monto: pendiente, masAntiguo: fecha });
    } else {
      previo.monto += pendiente;
      if (fecha < previo.masAntiguo) previo.masAntiguo = fecha;
    }
  }

  const riesgos: ClienteRiesgo[] = deudores.map(c => {
    const saldo = Number(c.saldo) || 0;
    const limite = Number(c.limite) || 0;
    const esperado = fechaValida(c.ultimoPagoEsperado);
    const ultimoAbono = fechaValida(c.ultimoAbono);
    const fiadoPendiente = fiadosPendientes.get(c.id);

    let diasAtraso = 0;
    if (c.estadoPago !== 'al_dia') {
      // La mora arranca en la obligación más antigua sin pagar, no en el último ciclo vencido.
      // El último abono reinicia ese reloj para no castigar deuda antigua ya cubierta.
      diasAtraso = esperado ? diasHasta(esperado, hoy) : 0;
      if (fiadoPendiente) {
        const origen = new Date(
          Math.max(fiadoPendiente.masAntiguo.getTime(), ultimoAbono ? ultimoAbono.getTime() : 0)
        );
        diasAtraso = Math.max(diasAtraso, diasHasta(origen, hoy));
      }
    }

    const diasSinAbono = ultimoAbono ? diasHasta(ultimoAbono, hoy) : null;
    const usoLimitePct = limite > 0 ? porcentaje(saldo, limite) : 0;

    const normAtraso = Math.min(1, diasAtraso / 60);
    const normSinAbono = diasSinAbono === null ? 1 : Math.min(1, diasSinAbono / 60);
    const normUso = limite > 0 ? Math.min(1, saldo / limite) : 1;
    const score = Math.round(100 * (0.45 * normAtraso + 0.3 * normUso + 0.25 * normSinAbono));

    return {
      id: c.id,
      nombre: c.nombre,
      saldo,
      limite,
      usoLimitePct,
      diasAtraso,
      diasSinAbono,
      estadoPago: c.estadoPago,
      score,
      bloqueada: !!c.bloqueada
    };
  });

  const totalCartera = deudores.reduce((acc, c) => acc + (Number(c.saldo) || 0), 0);
  const deudaVencida = deudores
    .filter(c => c.estadoPago !== 'al_dia')
    .reduce((acc, c) => acc + (Number(c.saldo) || 0), 0);
  const saldoRiesgoAlto = riesgos
    .filter(r => r.diasAtraso > 30)
    .reduce((acc, r) => acc + r.saldo, 0);

  const atrasoPonderado =
    deudaVencida > 0
      ? riesgos.reduce((acc, r) => acc + (r.estadoPago !== 'al_dia' ? r.diasAtraso * r.saldo : 0), 0) / deudaVencida
      : 0;

  const top5 = [...riesgos].sort((a, b) => b.saldo - a.saldo).slice(0, 5);
  const concentracionTop5 = porcentaje(
    top5.reduce((acc, r) => acc + r.saldo, 0),
    totalCartera
  );

  const totalLimites = deudores.reduce((acc, c) => acc + Math.max(0, Number(c.limite) || 0), 0);
  const exposicionLimite = porcentaje(
    deudores.reduce((acc, c) => acc + (Number(c.limite) > 0 ? Number(c.saldo) || 0 : 0), 0),
    totalLimites
  );

  const clientesAlLimite = deudores.filter(c => Number(c.limite) > 0 && Number(c.saldo) >= Number(c.limite)).length;
  const clientesSinAbono = riesgos.filter(r => r.diasSinAbono === null).length;

  const ahora = hoy.getTime();
  const flujo30 = sumarMovimientos(movimientos, ahora - 30 * MS_POR_DIA, ahora);
  const flujo90 = sumarMovimientos(movimientos, ahora - 90 * MS_POR_DIA, ahora);

  const cartera: MetricasCartera = {
    totalCartera: redondear(totalCartera, 2),
    deudoresActivos: deudores.length,
    clientesRegistrados: clientes.length,
    ticketPromedio: deudores.length > 0 ? redondear(totalCartera / deudores.length, 2) : 0,
    deudaVencida: redondear(deudaVencida, 2),
    pctVencida: porcentaje(deudaVencida, totalCartera),
    saldoRiesgoAlto: redondear(saldoRiesgoAlto, 2),
    pctSaldoRiesgoAlto: porcentaje(saldoRiesgoAlto, totalCartera),
    atrasoPromedioPonderado: redondear(atrasoPonderado, 1),
    concentracionTop5,
    clientesAlLimite,
    clientesSinAbono,
    exposicionLimite,
    fiados30: redondear(flujo30.fiados, 2),
    abonos30: redondear(flujo30.abonos, 2),
    tasaRecuperacion30: flujo30.fiados > 0 ? porcentaje(flujo30.abonos, flujo30.fiados) : null,
    fiados90: redondear(flujo90.fiados, 2),
    abonos90: redondear(flujo90.abonos, 2),
    tasaRecuperacion90: flujo90.fiados > 0 ? porcentaje(flujo90.abonos, flujo90.fiados) : null,
    diasCobertura: flujo30.abonos > 0 ? Math.ceil(totalCartera / (flujo30.abonos / 30)) : null
  };

  const definicionAging = [
    { clave: '0-15', etiqueta: 'Al día / 0–15 días', desde: 0, hasta: 16 },
    { clave: '16-30', etiqueta: '16–30 días', desde: 16, hasta: 31 },
    { clave: '31-60', etiqueta: '31–60 días', desde: 31, hasta: 61 },
    { clave: '60+', etiqueta: 'Más de 60 días', desde: 61, hasta: Infinity }
  ];

  const aging: GrupoAging[] = definicionAging.map(g => {
    const grupo = riesgos.filter(r => r.diasAtraso >= g.desde && r.diasAtraso < g.hasta);
    const monto = grupo.reduce((acc, r) => acc + r.saldo, 0);
    return {
      clave: g.clave,
      etiqueta: g.etiqueta,
      monto: redondear(monto, 2),
      clientes: grupo.length,
      pct: porcentaje(monto, totalCartera)
    };
  });

  const carteraTrazada = [...fiadosPendientes.values()].reduce((acc, f) => acc + f.monto, 0);
  const trazabilidadPct = porcentaje(Math.min(carteraTrazada, totalCartera), totalCartera);

  const semanas: SemanaFlujo[] = [];
  const fin = inicioDia(hoy).getTime() + MS_POR_DIA;
  for (let i = 0; i < 8; i++) {
    const desde = fin - (i + 1) * 7 * MS_POR_DIA;
    const hasta = fin - i * 7 * MS_POR_DIA;
    const flujo = sumarMovimientos(movimientos, desde, hasta);
    semanas.unshift({
      etiqueta: etiquetaCorta(new Date(desde)),
      fiados: redondear(flujo.fiados, 2),
      abonos: redondear(flujo.abonos, 2),
      neto: redondear(flujo.abonos - flujo.fiados, 2)
    });
  }

  const topRiesgo = [...riesgos].sort((a, b) => b.score - a.score || b.saldo - a.saldo).slice(0, 8);

  const recomendaciones: Recomendacion[] = [];

  if (deudaVencida > 0) {
    const enMora = riesgos.filter(r => r.estadoPago !== 'al_dia');
    const prioritarios = enMora.filter(r => r.diasAtraso > 30);
    const montoPrioritario = prioritarios.reduce((acc, r) => acc + r.saldo, 0);
    recomendaciones.push({
      id: 'cobro-vencido',
      titulo: prioritarios.length > 0 ? 'Cobro focalizado en mora mayor a 30 días' : 'Recordatorio de cobro del ciclo vencido',
      detalle: `${enMora.length} clientes con deuda vencida por ${formatearMonto(deudaVencida)}${
        prioritarios.length > 0
          ? `; ${prioritarios.length} superan 30 días de atraso y concentran ${formatearMonto(montoPrioritario)}`
          : ''
      }.`,
      accion:
        prioritarios.length > 0
          ? 'Enviar recordatorio por WhatsApp a los clientes con mayor atraso y priorizar los de mayor saldo en la ruta de cobro.'
          : 'Enviar recordatorio por WhatsApp a los clientes con el ciclo recién vencido antes de que acumulen mora.',
      impacto: 'Alto',
      esfuerzo: 'Bajo',
      clientes: enMora.length,
      monto: redondear(deudaVencida, 2)
    });
  }

  const nuncaAbonaron = riesgos.filter(r => r.diasSinAbono === null);
  if (nuncaAbonaron.length > 0) {
    recomendaciones.push({
      id: 'sin-abonos',
      titulo: 'Activar a clientes que nunca han abonado',
      detalle: `${nuncaAbonaron.length} clientes con saldo pendiente no registran ningún abono por ${formatearMonto(
        nuncaAbonaron.reduce((acc, r) => acc + r.saldo, 0)
      )}.`,
      accion: 'Llamar o visitar a estos clientes esta semana para acordar un primer pago y registrar el abono en el sistema.',
      impacto: 'Alto',
      esfuerzo: 'Medio',
      clientes: nuncaAbonaron.length,
      monto: redondear(nuncaAbonaron.reduce((acc, r) => acc + r.saldo, 0), 2)
    });
  }

  if (clientesAlLimite > 0) {
    recomendaciones.push({
      id: 'limite',
      titulo: 'Revisar límites de crédito agotados',
      detalle: `${clientesAlLimite} clientes están en o por encima de su límite. La exposición global sobre límites definidos es ${exposicionLimite}%.`,
      accion: 'Condicionar nuevos fiados a un abono previo y evaluar subir el límite solo a clientes con historial de pago al día.',
      impacto: 'Medio',
      esfuerzo: 'Bajo',
      clientes: clientesAlLimite,
      monto: redondear(
        deudores
          .filter(c => Number(c.limite) > 0 && Number(c.saldo) >= Number(c.limite))
          .reduce((acc, c) => acc + (Number(c.saldo) || 0), 0),
        2
      )
    });
  }

  if (concentracionTop5 >= 50 && deudores.length > 5) {
    recomendaciones.push({
      id: 'concentracion',
      titulo: `Riesgo de concentración: ${concentracionTop5}% en 5 clientes`,
      detalle: `Los 5 mayores deudores concentran ${formatearMonto(
        top5.reduce((acc, r) => acc + r.saldo, 0)
      )} de la cartera total.`,
      accion: 'Evitar aumentar crédito a esos 5 clientes y priorizar su cobro; diversificar la cartera con clientes de menor saldo y buen historial.',
      impacto: 'Alto',
      esfuerzo: 'Medio',
      clientes: top5.length,
      monto: redondear(top5.reduce((acc, r) => acc + r.saldo, 0), 2)
    });
  }

  if (cartera.tasaRecuperacion30 !== null && cartera.tasaRecuperacion30 < 70 && flujo30.fiados >= 1000) {
    recomendaciones.push({
      id: 'recuperacion',
      titulo: `Recuperación baja en los últimos 30 días (${cartera.tasaRecuperacion30}%)`,
      detalle: `Se abonó ${formatearMonto(flujo30.abonos)} frente a ${formatearMonto(flujo30.fiados)} de nuevos fiados en 30 días.`,
      accion: 'Frenar el otorgamiento de crédito nuevo hasta recuperar caja y comunicar una fecha de pago clara a cada deudor.',
      impacto: 'Alto',
      esfuerzo: 'Medio',
      clientes: deudores.length,
      monto: redondear(flujo30.abonos, 2)
    });
  }

  if (trazabilidadPct < 80 && totalCartera > 0) {
    recomendaciones.push({
      id: 'trazabilidad',
      titulo: 'Mejorar el registro de abonos por fiado',
      detalle: `Solo el ${trazabilidadPct}% de la cartera está vinculado a fiados individuales pendientes; la antigüedad se estima por el atraso del cliente.`,
      accion: 'Exigir que cada abono se aplique a fiados específicos para poder medir antigüedad y mora con precisión.',
      impacto: 'Medio',
      esfuerzo: 'Medio',
      clientes: 0,
      monto: redondear(carteraTrazada, 2)
    });
  }

  if (recomendaciones.length === 0) {
    recomendaciones.push({
      id: 'mantener',
      titulo: totalCartera > 0 ? 'Cartera sana: mantener la disciplina actual' : 'Sin cartera pendiente registrada',
      detalle:
        totalCartera > 0
          ? 'No hay deuda vencida, concentración crítica ni caída de recuperación con los datos actuales.'
          : 'No hay saldos pendientes con los datos cargados en este dispositivo.',
      accion: 'Mantener la política de crédito y revisar esta sesión al cierre de cada quincena.',
      impacto: 'Bajo',
      esfuerzo: 'Bajo',
      clientes: 0,
      monto: 0
    });
  }

  const alertasDatos: string[] = [];
  if (movimientos.length === 0) {
    alertasDatos.push('No hay movimientos registrados: el flujo y la recuperación no se pueden calcular.');
  }
  if (trazabilidadPct < 80 && totalCartera > 0) {
    alertasDatos.push(
      `Solo el ${trazabilidadPct}% de la cartera está vinculado a fiados individuales; la antigüedad se estima con los días de atraso del cliente.`
    );
  }
  const sinLimite = deudores.filter(c => !(Number(c.limite) > 0)).length;
  if (sinLimite > 0) {
    alertasDatos.push(`${sinLimite} clientes con deuda no tienen límite de crédito definido.`);
  }
  if (movimientosConFechaInvalida > 0) {
    alertasDatos.push(`${movimientosConFechaInvalida} movimientos con fecha inválida fueron excluidos del análisis.`);
  }
  if (movimientosConFechaFutura > 0) {
    alertasDatos.push(`${movimientosConFechaFutura} movimientos con fecha futura fueron excluidos del análisis.`);
  }
  const sinFechaPago = deudores.filter(c => !fechaValida(c.ultimoPagoEsperado)).length;
  if (sinFechaPago > 0) {
    alertasDatos.push(`${sinFechaPago} clientes con deuda no tienen ciclo de pago válido; su atraso se reporta como 0.`);
  }

  return {
    generadoEn: hoy.toISOString(),
    cartera,
    aging,
    topRiesgo,
    semanas,
    recomendaciones: recomendaciones.slice(0, 3),
    alertasDatos,
    trazabilidadPct,
    movimientosAnalizados: movimientos.length
  };
}

const csvCampo = (valor: string | number): string => {
  const bruto = String(valor ?? '');
  // Evita inyección de fórmulas al abrir el CSV en Excel/Sheets.
  const texto = typeof valor === 'string' && /^[=+\-@\t\r]/.test(bruto) ? `'${bruto}` : bruto;
  return /[",;\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
};

export function generarCsvAnalitica(analitica: AnaliticaNegocio): string {
  const { cartera, aging, topRiesgo, semanas, recomendaciones } = analitica;
  const filas: Array<Array<string | number>> = [
    ['Sección', 'Indicador', 'Valor', 'Nota'],
    ['Cartera', 'Total por cobrar', cartera.totalCartera, 'Saldo pendiente de todos los deudores'],
    ['Cartera', 'Deudores activos', cartera.deudoresActivos, `${cartera.clientesRegistrados} clientes registrados`],
    ['Cartera', 'Ticket promedio', cartera.ticketPromedio, 'Saldo promedio por deudor'],
    ['Cartera', 'Deuda vencida', cartera.deudaVencida, `${cartera.pctVencida}% de la cartera`],
    ['Cartera', 'Saldo con más de 30 días', cartera.saldoRiesgoAlto, `${cartera.pctSaldoRiesgoAlto}% de la cartera`],
    ['Cartera', 'Atraso promedio ponderado', cartera.atrasoPromedioPonderado, 'Días, ponderado por saldo vencido'],
    ['Cartera', 'Concentración top 5', cartera.concentracionTop5, '% de la cartera'],
    ['Cartera', 'Clientes al límite', cartera.clientesAlLimite, `Exposición sobre límites: ${cartera.exposicionLimite}%`],
    ['Flujo', 'Fiados 30 días', cartera.fiados30, ''],
    ['Flujo', 'Abonos 30 días', cartera.abonos30, ''],
    ['Flujo', 'Recuperación 30 días', cartera.tasaRecuperacion30 ?? 'Sin fiados', '% abonos / fiados'],
    ['Flujo', 'Fiados 90 días', cartera.fiados90, ''],
    ['Flujo', 'Abonos 90 días', cartera.abonos90, ''],
    ['Flujo', 'Recuperación 90 días', cartera.tasaRecuperacion90 ?? 'Sin fiados', '% abonos / fiados'],
    ['Flujo', 'Días para cubrir la cartera', cartera.diasCobertura ?? 'Sin abonos', 'Al ritmo de abonos de 30 días'],
    [],
    ['Antigüedad', 'Grupo', 'Monto', 'Clientes', '% cartera']
  ];

  aging.forEach(g => filas.push(['Antigüedad', g.etiqueta, g.monto, g.clientes, g.pct]));

  filas.push([], ['Semanas', 'Semana', 'Fiados', 'Abonos', 'Neto']);
  semanas.forEach(s => filas.push(['Semanas', s.etiqueta, s.fiados, s.abonos, s.neto]));

  filas.push([], ['Riesgo', 'Cliente', 'Saldo', 'Días atraso', 'Días sin abono', 'Score', 'Estado']);
  topRiesgo.forEach(r =>
    filas.push([
      'Riesgo',
      r.nombre,
      r.saldo,
      r.diasAtraso,
      r.diasSinAbono === null ? 'Nunca' : r.diasSinAbono,
      r.score,
      r.estadoPago
    ])
  );

  filas.push([], ['Recomendación', 'Prioridad', 'Título', 'Impacto', 'Esfuerzo', 'Clientes', 'Monto', 'Acción']);
  recomendaciones.forEach((r, i) =>
    filas.push(['Recomendación', i + 1, r.titulo, r.impacto, r.esfuerzo, r.clientes, r.monto, r.accion])
  );

  return filas.map(fila => fila.map(csvCampo).join(',')).join('\r\n');
}

export function descargarCsv(nombreArchivo: string, contenido: string): void {
  const blob = new Blob(['\uFEFF' + contenido], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombreArchivo;
  document.body.appendChild(enlace);
  enlace.click();
  document.body.removeChild(enlace);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
