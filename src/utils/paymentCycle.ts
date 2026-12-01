import { EstadoPago, Movimiento } from '../types';

/**
 * Parsea una cadena de fecha de forma segura sin aplicar desplazamientos rígidos por zona horaria.
 * Si recibe 'YYYY-MM-DD', la interpreta como fecha de calendario preservando el día local exacto
 * para evitar que diferencias de huso horario (ej. UTC vs GMT-4) retrocedan el día al día anterior.
 */
export function parsearFechaSegura(valor?: string | Date | null): Date | null {
  if (!valor) return null;
  if (valor instanceof Date) return isNaN(valor.getTime()) ? null : valor;
  const str = String(valor).trim();
  if (!str) return null;

  // Si viene solo fecha 'YYYY-MM-DD', construir fecha a mediodía local para preservar el día exacto
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const [anio, mes, dia] = str.split('-').map(Number);
    const d = new Date(anio, mes - 1, dia, 12, 0, 0);
    return isNaN(d.getTime()) ? null : d;
  }

  const d = new Date(str);
  return isNaN(d.getTime()) ? null : d;
}

let cachedDeviceTimeZone: string | null = null;
let dtfComponentesCache: Intl.DateTimeFormat | null = null;
let dtfMonedaCache: Intl.NumberFormat | null = null;
let dtfFechaCortaCache: Intl.DateTimeFormat | null = null;
let dtfFechaTextoCache: Intl.DateTimeFormat | null = null;
let dtfFechaLargaCache: Intl.DateTimeFormat | null = null;
let dtfHoraCache: Intl.DateTimeFormat | null = null;

const MAX_FECHA_HORA_CACHE = 3000;
const fechaHoraCache = new Map<string, { fechaTexto: string; fechaLarga: string; hora: string }>();

/**
 * Obtiene la zona horaria del dispositivo actual de forma segura.
 * Respeta la zona horaria real del usuario (móvil, PC o tablet)
 * y utiliza 'America/Santo_Domingo' como fallback si no estuviera disponible.
 */
export function obtenerZonaHorariaDispositivo(): string {
  if (cachedDeviceTimeZone) return cachedDeviceTimeZone;
  try {
    if (typeof Intl !== 'undefined' && Intl.DateTimeFormat) {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz && typeof tz === 'string' && tz.trim().length > 0) {
        cachedDeviceTimeZone = tz;
        return tz;
      }
    }
  } catch {}
  cachedDeviceTimeZone = 'America/Santo_Domingo';
  return cachedDeviceTimeZone;
}

/**
 * Obtiene los componentes de fecha (año, mes 0-indexed, día) para la zona horaria del dispositivo
 * utilizando Intl.DateTimeFormat para evitar desfases de medianoche o huso horario.
 */
export function obtenerComponentesFechaRD(fecha: Date = new Date()): { anio: number; mes: number; dia: number } {
  try {
    if (!dtfComponentesCache) {
      dtfComponentesCache = new Intl.DateTimeFormat('en-US', {
        timeZone: obtenerZonaHorariaDispositivo(),
        year: 'numeric',
        month: 'numeric',
        day: 'numeric'
      });
    }
    const parts = dtfComponentesCache.formatToParts(fecha);
    let anio = fecha.getFullYear();
    let mes = fecha.getMonth();
    let dia = fecha.getDate();
    for (const p of parts) {
      if (p.type === 'year') anio = parseInt(p.value, 10);
      if (p.type === 'month') mes = parseInt(p.value, 10) - 1;
      if (p.type === 'day') dia = parseInt(p.value, 10);
    }
    return { anio, mes, dia };
  } catch {
    return { anio: fecha.getFullYear(), mes: fecha.getMonth(), dia: fecha.getDate() };
  }
}

/**
 * Retorna la fecha en formato YYYY-MM-DD respetando la zona horaria del dispositivo
 * para evitar que UTC desplace el día hacia ayer o mañana cerca de medianoche.
 */
export function obtenerFechaLocalIso(valor?: Date | string | null): string {
  const d = valor instanceof Date ? valor : (valor ? parsearFechaSegura(valor) : new Date());
  const f = d || new Date();
  const { anio, mes, dia } = obtenerComponentesFechaRD(f);
  return `${anio}-${String(mes + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

export function parseDiasPago(diasPago?: string): number[] {
  const raw = (diasPago || '15,30').toString().trim();
  const normalized = raw === '15.3' || raw === '15.30' ? '15,30' : raw.replace(/\./g, ',');
  const dias = normalized
    .split(',')
    .map(d => parseInt(d.trim(), 10))
    .filter(d => !isNaN(d) && d >= 1 && d <= 31);
  if (dias.length === 0) return [15, 30];
  return dias.sort((a, b) => a - b);
}

export function calcularUltimoPagoEsperado(diasPago: string, hoy: Date = new Date()): Date {
  const dias = parseDiasPago(diasPago).slice().sort((a, b) => b - a);
  const { anio, mes, dia: diaHoy } = obtenerComponentesFechaRD(hoy);

  for (let i = 0; i < dias.length; i++) {
    if (dias[i] <= diaHoy) {
      return new Date(anio, mes, dias[i], 0, 0, 0);
    }
  }

  const mesAnt = mes === 0 ? 11 : mes - 1;
  const anioAnt = mes === 0 ? anio - 1 : anio;
  return new Date(anioAnt, mesAnt, dias[0], 0, 0, 0);
}

export function calcularProximoPago(diasPago: string, hoy: Date = new Date()): Date {
  const dias = parseDiasPago(diasPago);
  const { anio, mes, dia: diaHoy } = obtenerComponentesFechaRD(hoy);

  for (let i = 0; i < dias.length; i++) {
    if (dias[i] > diaHoy) {
      return new Date(anio, mes, dias[i], 0, 0, 0);
    }
  }

  return new Date(anio, mes + 1, dias[0], 0, 0, 0);
}

export function getUltimoAbonoCliente(idCliente: number, movs: Movimiento[]): Date | null {
  let ultimo: Date | null = null;
  for (const m of movs) {
    if (Number(m.idCliente) === Number(idCliente) && m.tipo === 'Abono') {
      const f = parsearFechaSegura(m.fechaHora);
      if (f && (!ultimo || f > ultimo)) {
        ultimo = f;
      }
    }
  }
  return ultimo;
}

export function calcularEstadoPago(saldo: number, ultimoAbono: Date | null, diasPago: string, hoy: Date = new Date()): EstadoPago {
  if (saldo <= 0) return 'al_dia';
  if (!ultimoAbono) return 'sin_pago';
  const ultimoEsperado = calcularUltimoPagoEsperado(diasPago, hoy);
  const inicioEsperado = new Date(ultimoEsperado);
  inicioEsperado.setHours(0, 0, 0, 0);
  if (ultimoAbono >= inicioEsperado) return 'al_dia';

  // Si el cliente abonó en el transcurso de la semana (últimos 7 días o desde el lunes),
  // se considera al día en su ciclo de pago
  const limiteSemana = obtenerLimiteSemanaAbonos(hoy);
  if (ultimoAbono >= limiteSemana) return 'al_dia';

  return 'pendiente';
}

export function formatoMoneda(monto: number): string {
  if (!dtfMonedaCache) {
    dtfMonedaCache = new Intl.NumberFormat('es-DO', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  }
  return 'RD$ ' + dtfMonedaCache.format(Number(monto || 0));
}

export function formatearFechaCorta(isoString?: string | null): string {
  if (!isoString) return '—';
  const f = parsearFechaSegura(isoString);
  if (!f) return '—';
  if (!dtfFechaCortaCache) {
    dtfFechaCortaCache = new Intl.DateTimeFormat('es-DO', {
      day: 'numeric',
      month: 'short',
      timeZone: obtenerZonaHorariaDispositivo()
    });
  }
  return dtfFechaCortaCache.format(f);
}

export function formatearFechaHora(isoString?: string | null): { fechaTexto: string; fechaLarga: string; hora: string } {
  if (!isoString) return { fechaTexto: '—', fechaLarga: '—', hora: '—' };
  const cached = fechaHoraCache.get(isoString);
  if (cached) return cached;

  const fecha = parsearFechaSegura(isoString);
  if (!fecha) return { fechaTexto: '—', fechaLarga: '—', hora: '—' };
  const tz = obtenerZonaHorariaDispositivo();
  if (!dtfFechaTextoCache) {
    dtfFechaTextoCache = new Intl.DateTimeFormat('es-DO', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: tz
    });
  }
  if (!dtfFechaLargaCache) {
    dtfFechaLargaCache = new Intl.DateTimeFormat('es-DO', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: tz
    });
  }
  if (!dtfHoraCache) {
    dtfHoraCache = new Intl.DateTimeFormat('es-DO', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      timeZone: tz
    });
  }
  const result = {
    fechaTexto: dtfFechaTextoCache.format(fecha),
    fechaLarga: dtfFechaLargaCache.format(fecha),
    hora: dtfHoraCache.format(fecha)
  };
  if (fechaHoraCache.size >= MAX_FECHA_HORA_CACHE) {
    const firstKey = fechaHoraCache.keys().next().value;
    if (firstKey !== undefined) fechaHoraCache.delete(firstKey);
  }
  fechaHoraCache.set(isoString, result);
  return result;
}

export function esDiaDePagoHoy(diasPago?: string, hoy: Date = new Date()): boolean {
  const dias = parseDiasPago(diasPago);
  const { dia } = obtenerComponentesFechaRD(hoy);
  return dias.includes(dia);
}

/**
 * Verifica si un cliente ha realizado al menos un abono en el día de hoy (fecha local RD).
 * Permite excluir clientes que ya abonaron (incluso de forma parcial) de los cobros del día de hoy.
 */
export function clienteAbonoHoy(
  cliente: { id: number; ultimoAbono?: string | null },
  historial?: Movimiento[],
  hoy: Date = new Date()
): boolean {
  const hoyIso = obtenerFechaLocalIso(hoy);

  if (cliente.ultimoAbono) {
    const fAbono = obtenerFechaLocalIso(cliente.ultimoAbono);
    if (fAbono === hoyIso) return true;
  }

  if (historial && historial.length > 0) {
    const idNum = Number(cliente.id);
    return historial.some(m => {
      if (Number(m.idCliente) !== idNum) return false;
      if (m.tipo !== 'Abono') return false;
      if (!m.monto || Number(m.monto) <= 0) return false;
      const fMovIso = obtenerFechaLocalIso(m.fechaHora || m.fechaTexto);
      return fMovIso === hoyIso;
    });
  }

  return false;
}

/**
 * Retorna la fecha límite para abonos de la semana actual en hora local RD.
 * Abarca el lunes de la semana en curso (00:00:00) y los últimos 7 días.
 */
export function obtenerLimiteSemanaAbonos(hoy: Date = new Date()): Date {
  const { anio, mes, dia } = obtenerComponentesFechaRD(hoy);
  const fechaHoy = new Date(anio, mes, dia, 0, 0, 0);

  // Inicio de la semana calendario (Lunes a las 00:00:00)
  const diaSemana = fechaHoy.getDay(); // 0 = Domingo, 1 = Lunes, ..., 6 = Sábado
  const diasDesdeLunes = diaSemana === 0 ? 6 : diaSemana - 1;
  const inicioSemanaCalendario = new Date(fechaHoy);
  inicioSemanaCalendario.setDate(fechaHoy.getDate() - diasDesdeLunes);
  inicioSemanaCalendario.setHours(0, 0, 0, 0);

  // Ventana de 7 días atrás a las 00:00:00
  const ventanaSieteDias = new Date(fechaHoy);
  ventanaSieteDias.setDate(fechaHoy.getDate() - 7);
  ventanaSieteDias.setHours(0, 0, 0, 0);

  return inicioSemanaCalendario < ventanaSieteDias ? inicioSemanaCalendario : ventanaSieteDias;
}

/**
 * Verifica si un cliente ha realizado al menos un abono en el transcurso de la semana
 * (en los últimos 7 días o desde el inicio de la semana actual).
 * Permite excluir clientes que ya abonaron recientemente de los cobros del día de hoy.
 */
export function clienteAbonoEstaSemana(
  cliente: { id: number; ultimoAbono?: string | null },
  historial?: Movimiento[],
  hoy: Date = new Date()
): boolean {
  const limite = obtenerLimiteSemanaAbonos(hoy);

  if (cliente.ultimoAbono) {
    const fAbono = parsearFechaSegura(cliente.ultimoAbono);
    if (fAbono && fAbono >= limite) {
      return true;
    }
  }

  if (historial && historial.length > 0) {
    const idNum = Number(cliente.id);
    return historial.some(m => {
      if (Number(m.idCliente) !== idNum) return false;
      if (m.tipo !== 'Abono') return false;
      if (!m.monto || Number(m.monto) <= 0) return false;
      const fMov = parsearFechaSegura(m.fechaHora || m.fechaTexto);
      return fMov ? fMov >= limite : false;
    });
  }

  return false;
}

export function obtenerQuincenaActual(hoy: Date = new Date()): {
  esPrimeraQuincena: boolean;
  nombre: string;
  rangoTexto: string;
  inicio: Date;
  fin: Date;
} {
  const { anio, mes, dia } = obtenerComponentesFechaRD(hoy);
  const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

  if (dia <= 15) {
    return {
      esPrimeraQuincena: true,
      nombre: `1ra Quincena de ${meses[mes]} (${anio})`,
      rangoTexto: `1 al 15 de ${meses[mes]} de ${anio}`,
      inicio: new Date(anio, mes, 1, 0, 0, 0),
      fin: new Date(anio, mes, 15, 23, 59, 59)
    };
  } else {
    const ultimoDiaMes = new Date(anio, mes + 1, 0).getDate();
    return {
      esPrimeraQuincena: false,
      nombre: `2da Quincena de ${meses[mes]} (${anio})`,
      rangoTexto: `16 al ${ultimoDiaMes} de ${meses[mes]} de ${anio}`,
      inicio: new Date(anio, mes, 16, 0, 0, 0),
      fin: new Date(anio, mes, ultimoDiaMes, 23, 59, 59)
    };
  }
}
