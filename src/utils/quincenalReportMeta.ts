import { obtenerComponentesFechaRD } from './paymentCycle';

const CONFIG_STORAGE_KEY = 'colmado_reportes_quincenales_v1';

export interface EnvioReporteQuincenalHistorial {
  id: string;
  quincenaKey: string;
  quincenaNombre: string;
  correoDestino: string;
  fechaEnvio: string;
  totalFiado: number;
  totalAbonado: number;
  carteraPendiente: number;
  messageId?: string;
}

export interface ConfigReporteQuincenal {
  habilitado: boolean;
  correoDestino: string;
  incluirTopDeudores: boolean;
  incluirMovimientosDetalle: boolean;
  incluirAlertasMora: boolean;
  ultimaQuincenaEnviadaKey?: string;
  ultimoEnvioFecha?: string;
  historialEnvios: EnvioReporteQuincenalHistorial[];
}

export const DEFAULT_CONFIG_REPORTE_QUINCENAL: ConfigReporteQuincenal = {
  habilitado: true,
  correoDestino: '',
  incluirTopDeudores: true,
  incluirMovimientosDetalle: true,
  incluirAlertasMora: true,
  historialEnvios: []
};

export interface PeriodoQuincenal {
  key: string; // e.g., '2026-11-Q1' | '2026-11-Q2'
  esPrimeraQuincena: boolean;
  nombre: string;
  rangoTexto: string;
  inicio: Date;
  fin: Date;
}

const MESES_ES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre'
];

export function getConfigReporteQuincenal(): ConfigReporteQuincenal {
  try {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_CONFIG_REPORTE_QUINCENAL };
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CONFIG_REPORTE_QUINCENAL };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_CONFIG_REPORTE_QUINCENAL,
      ...parsed,
      historialEnvios: Array.isArray(parsed?.historialEnvios) ? parsed.historialEnvios : []
    };
  } catch {
    return { ...DEFAULT_CONFIG_REPORTE_QUINCENAL };
  }
}

export function saveConfigReporteQuincenal(
  partial: Partial<ConfigReporteQuincenal>
): ConfigReporteQuincenal {
  const actual = getConfigReporteQuincenal();
  const next: ConfigReporteQuincenal = {
    ...actual,
    ...partial,
    historialEnvios: Array.isArray(partial.historialEnvios)
      ? partial.historialEnvios
      : actual.historialEnvios
  };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent('colmado_reporte_quincenal_updated', { detail: next }));
    }
  } catch {}
  return next;
}

export function obtenerQuincenaParaReporte(
  tipo: 'actual' | 'anterior',
  hoy: Date = new Date()
): PeriodoQuincenal {
  const { anio, mes, dia } = obtenerComponentesFechaRD(hoy);

  let targetAnio = anio;
  let targetMes = mes;
  let primera = dia <= 15;

  if (tipo === 'anterior') {
    if (primera) {
      targetMes = mes - 1;
      if (targetMes < 0) {
        targetMes = 11;
        targetAnio = anio - 1;
      }
      primera = false;
    } else {
      primera = true;
    }
  }

  const mesStr = String(targetMes + 1).padStart(2, '0');
  if (primera) {
    return {
      key: `${targetAnio}-${mesStr}-Q1`,
      esPrimeraQuincena: true,
      nombre: `1ra Quincena de ${MESES_ES[targetMes]} (${targetAnio})`,
      rangoTexto: `1 al 15 de ${MESES_ES[targetMes]} de ${targetAnio}`,
      inicio: new Date(targetAnio, targetMes, 1, 0, 0, 0, 0),
      fin: new Date(targetAnio, targetMes, 15, 23, 59, 59, 999)
    };
  }

  const ultimoDia = new Date(targetAnio, targetMes + 1, 0).getDate();
  return {
    key: `${targetAnio}-${mesStr}-Q2`,
    esPrimeraQuincena: false,
    nombre: `2da Quincena de ${MESES_ES[targetMes]} (${targetAnio})`,
    rangoTexto: `16 al ${ultimoDia} de ${MESES_ES[targetMes]} de ${targetAnio}`,
    inicio: new Date(targetAnio, targetMes, 16, 0, 0, 0, 0),
    fin: new Date(targetAnio, targetMes, ultimoDia, 23, 59, 59, 999)
  };
}

export function evaluarRecordatorioQuincenal(
  config: ConfigReporteQuincenal = getConfigReporteQuincenal(),
  hoy: Date = new Date()
): { pendiente: boolean; tipoSugerido: 'actual' | 'anterior'; periodo: PeriodoQuincenal; motivo: string } {
  const { anio, mes, dia } = obtenerComponentesFechaRD(hoy);
  const ultimoDiaMes = new Date(anio, mes + 1, 0).getDate();

  let tipoSugerido: 'actual' | 'anterior' = 'anterior';
  let enVentana = false;
  let motivo = '';

  if (dia === 15 || dia === ultimoDiaMes) {
    tipoSugerido = 'actual';
    enVentana = true;
    motivo = `Hoy es día ${dia} (cierre de quincena).`;
  } else if (dia >= 16 && dia <= 18) {
    tipoSugerido = 'anterior';
    enVentana = true;
    motivo = 'Cierre de la 1ra quincena del mes listo para enviar.';
  } else if (dia >= 1 && dia <= 3) {
    tipoSugerido = 'anterior';
    enVentana = true;
    motivo = 'Cierre de la 2da quincena del mes pasado listo para enviar.';
  }

  const periodo = obtenerQuincenaParaReporte(tipoSugerido, hoy);
  const yaEnviado =
    config.ultimaQuincenaEnviadaKey === periodo.key ||
    config.historialEnvios.some((h) => h.quincenaKey === periodo.key);

  return {
    pendiente: Boolean(config.habilitado && enVentana && !yaEnviado),
    tipoSugerido,
    periodo,
    motivo
  };
}
