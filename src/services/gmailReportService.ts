import { ClienteCalculado, DatosColmado, Movimiento, esCompraContado, esFiadoReal } from '../types';
import { formatoMoneda, obtenerComponentesFechaRD } from '../utils/paymentCycle';
import { calcularAnalitica } from '../utils/analitica';
import { store } from './storeService';
import {
  initChatAuth,
  gmailGoogleSignIn,
  getChatAccessToken,
  getChatCurrentUser,
  chatLogout
} from './googleChatService';

export {
  initChatAuth as initGmailAuth,
  gmailGoogleSignIn,
  getChatAccessToken as getGmailAccessToken,
  getChatCurrentUser as getGmailCurrentUser,
  chatLogout as gmailLogout
};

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

export interface ResumenReporteQuincenal {
  periodo: PeriodoQuincenal;
  generadoEn: string;
  nombreColmado: string;
  telefonoColmado: string;
  totalFiado: number;
  cantidadFiados: number;
  totalComprasContado: number;
  cantidadComprasContado: number;
  totalAbonado: number;
  cantidadAbonos: number;
  balanceNeto: number;
  carteraPendienteTotal: number;
  clientesConDeuda: number;
  clientesVencidos: number;
  clientesAlLimite: number;
  topDeudores: Array<{
    nombre: string;
    telefono: string;
    saldo: number;
    limite: number;
    porcentajeLimite: number;
    estado: string;
  }>;
  alertasCobro: Array<{
    nombre: string;
    telefono: string;
    saldo: number;
    scoreRiesgo: number;
    motivo: string;
  }>;
  movimientosPeriodo: Array<{
    fechaTexto: string;
    cliente: string;
    tipo: 'Fiado' | 'Abono' | 'Contado';
    monto: number;
    observaciones: string;
  }>;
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

const escapeHtml = (str?: string | null): string =>
  String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const round2 = (n: number): number => Math.round((Number(n) || 0) * 100) / 100;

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

/**
 * Calcula los límites de la quincena actual o de la quincena anterior cerrada
 * en zona horaria de República Dominicana.
 */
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
      // Si estamos en la 1ra quincena, la anterior cerrada es la 2da del mes pasado
      targetMes = mes - 1;
      if (targetMes < 0) {
        targetMes = 11;
        targetAnio = anio - 1;
      }
      primera = false;
    } else {
      // Si estamos en la 2da quincena, la anterior cerrada es la 1ra del mismo mes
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

/**
 * Determina si corresponde recordar al usuario el envío de un cierre quincenal pendiente:
 * - En días de corte (día 15 o último día del mes): sugiere la quincena actual que cierra hoy.
 * - En los primeros 3 días tras un cierre (días 1–3 o 16–18): sugiere la quincena recién cerrada si aún no fue enviada.
 */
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

export function generarResumenReporteQuincenal(
  clientes: ClienteCalculado[],
  historial: Movimiento[],
  periodo: PeriodoQuincenal,
  datosColmado: DatosColmado
): ResumenReporteQuincenal {
  const inicioMs = periodo.inicio.getTime();
  const finMs = periodo.fin.getTime();

  const movsPeriodoRaw = (historial || [])
    .filter((m) => {
      const t = new Date(m.fechaHora).getTime();
      return !isNaN(t) && t >= inicioMs && t <= finMs;
    })
    .sort((a, b) => new Date(b.fechaHora).getTime() - new Date(a.fechaHora).getTime());

  let totalFiado = 0;
  let cantidadFiados = 0;
  let totalComprasContado = 0;
  let cantidadComprasContado = 0;
  let totalAbonado = 0;
  let cantidadAbonos = 0;

  const clientePorId = new Map<number, ClienteCalculado>();
  for (const c of clientes || []) {
    clientePorId.set(Number(c.id), c);
  }

  const movimientosPeriodo: ResumenReporteQuincenal['movimientosPeriodo'] = [];

  for (const m of movsPeriodoRaw) {
    const monto = round2(m.monto);
    const cli = clientePorId.get(Number(m.idCliente));
    const nombreCli = m.nombreCliente || cli?.nombre || 'Cliente';
    const fechaTexto = new Date(m.fechaHora).toLocaleString('es-DO', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });

    if (esFiadoReal(m)) {
      totalFiado = round2(totalFiado + monto);
      cantidadFiados++;
      movimientosPeriodo.push({
        fechaTexto,
        cliente: nombreCli,
        tipo: 'Fiado',
        monto,
        observaciones: m.observaciones || 'Consumo a crédito'
      });
    } else if (esCompraContado(m)) {
      totalComprasContado = round2(totalComprasContado + monto);
      cantidadComprasContado++;
      movimientosPeriodo.push({
        fechaTexto,
        cliente: nombreCli,
        tipo: 'Contado',
        monto,
        observaciones: m.observaciones || 'Compra al contado'
      });
    } else if (m.tipo === 'Abono') {
      totalAbonado = round2(totalAbonado + monto);
      cantidadAbonos++;
      movimientosPeriodo.push({
        fechaTexto,
        cliente: nombreCli,
        tipo: 'Abono',
        monto,
        observaciones: m.observaciones || 'Pago recibido'
      });
    }
  }

  const deudores = (clientes || [])
    .filter((c) => Number(c.saldo) > 0)
    .sort((a, b) => Number(b.saldo) - Number(a.saldo));

  const carteraPendienteTotal = round2(deudores.reduce((acc, c) => acc + Number(c.saldo || 0), 0));
  const clientesVencidos = deudores.filter(
    (c) => c.estadoPago === 'pendiente' || c.estadoPago === 'sin_pago'
  ).length;
  const clientesAlLimite = deudores.filter((c) => c.alLimite).length;

  const topDeudores = deudores.slice(0, 15).map((c) => {
    const limite = Number(c.limite) || 0;
    const saldo = round2(c.saldo);
    const pct = limite > 0 ? Math.round((saldo / limite) * 100) : 0;
    const estadoLabel =
      c.estadoPago === 'pendiente'
        ? 'Pago pendiente'
        : c.estadoPago === 'sin_pago'
        ? 'Sin pagos'
        : c.alLimite
        ? 'Al límite'
        : 'Al día';
    return {
      nombre: c.nombre,
      telefono: c.telefono || '-',
      saldo,
      limite,
      porcentajeLimite: pct,
      estado: estadoLabel
    };
  });

  const analitica = calcularAnalitica(clientes, historial);
  const alertasCobro = (analitica.topRiesgo || [])
    .filter((r) => r.saldo > 0 && (r.score >= 40 || (r.diasSinAbono !== null && r.diasSinAbono >= 15)))
    .slice(0, 10)
    .map((r) => {
      const cli = clientePorId.get(Number(r.id));
      const diasSinAbono = r.diasSinAbono;
      return {
        nombre: r.nombre,
        telefono: cli?.telefono || '-',
        saldo: round2(r.saldo),
        scoreRiesgo: r.score,
        motivo:
          diasSinAbono === null || diasSinAbono >= 999
            ? `Sin abonos registrados · Riesgo ${r.score}/100`
            : `${diasSinAbono} día(s) sin abonar · Riesgo ${r.score}/100`
      };
    });

  return {
    periodo,
    generadoEn: new Date().toISOString(),
    nombreColmado: datosColmado?.nombre || 'Colmapp',
    telefonoColmado: datosColmado?.telefono || '',
    totalFiado,
    cantidadFiados,
    totalComprasContado,
    cantidadComprasContado,
    totalAbonado,
    cantidadAbonos,
    balanceNeto: round2(totalAbonado - totalFiado),
    carteraPendienteTotal,
    clientesConDeuda: deudores.length,
    clientesVencidos,
    clientesAlLimite,
    topDeudores,
    alertasCobro,
    movimientosPeriodo
  };
}

export function generarHtmlReporteQuincenal(
  resumen: ResumenReporteQuincenal,
  opciones: {
    incluirTopDeudores: boolean;
    incluirAlertasMora: boolean;
    incluirMovimientosDetalle: boolean;
  }
): string {
  const fechaGen = new Date(resumen.generadoEn).toLocaleString('es-DO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });

  const balanceColor = resumen.balanceNeto >= 0 ? '#047857' : '#b45309';
  const balanceSign = resumen.balanceNeto >= 0 ? '+' : '';

  const topDeudoresHtml =
    opciones.incluirTopDeudores && resumen.topDeudores.length > 0
      ? `
      <div style="margin-top:24px;">
        <h3 style="margin:0 0 10px;font-size:15px;color:#0f172a;">Principales Cuentas por Cobrar (${resumen.topDeudores.length})</h3>
        <table width="100%" cellpadding="8" cellspacing="0" style="border-collapse:collapse;font-size:12px;border:1px solid #e2e8f0;">
          <thead>
            <tr style="background:#f8fafc;color:#475569;text-align:left;border-bottom:1px solid #e2e8f0;">
              <th style="padding:8px 10px;">Cliente</th>
              <th style="padding:8px 10px;">Estado</th>
              <th style="padding:8px 10px;text-align:right;">Límite</th>
              <th style="padding:8px 10px;text-align:right;">Saldo</th>
            </tr>
          </thead>
          <tbody>
            ${resumen.topDeudores
              .map(
                (d) => `
              <tr style="border-bottom:1px solid #f1f5f9;">
                <td style="padding:8px 10px;font-weight:600;color:#0f172a;">${escapeHtml(d.nombre)}<br><span style="font-weight:400;color:#64748b;font-size:11px;">${escapeHtml(d.telefono)}</span></td>
                <td style="padding:8px 10px;color:#475569;">${escapeHtml(d.estado)} (${d.porcentajeLimite}%)</td>
                <td style="padding:8px 10px;text-align:right;color:#64748b;">${escapeHtml(formatoMoneda(d.limite))}</td>
                <td style="padding:8px 10px;text-align:right;font-weight:700;color:#dc2626;">${escapeHtml(formatoMoneda(d.saldo))}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>`
      : '';

  const alertasHtml =
    opciones.incluirAlertasMora && resumen.alertasCobro.length > 0
      ? `
      <div style="margin-top:24px;background:#fffbeb;border:1px solid #fde68a;border-radius:12px;padding:14px;">
        <h3 style="margin:0 0 8px;font-size:14px;color:#92400e;">Alertas de Seguimiento de Cobro</h3>
        <ul style="margin:0;padding-left:18px;font-size:12px;color:#78350f;line-height:1.6;">
          ${resumen.alertasCobro
            .map(
              (a) =>
                `<li><strong>${escapeHtml(a.nombre)}</strong> (${escapeHtml(formatoMoneda(a.saldo))}) — ${escapeHtml(a.motivo)}</li>`
            )
            .join('')}
        </ul>
      </div>`
      : '';

  const movsRecientes = resumen.movimientosPeriodo.slice(0, 40);
  const movsHtml =
    opciones.incluirMovimientosDetalle && movsRecientes.length > 0
      ? `
      <div style="margin-top:24px;">
        <h3 style="margin:0 0 10px;font-size:15px;color:#0f172a;">Movimientos de la Quincena (${resumen.movimientosPeriodo.length}${resumen.movimientosPeriodo.length > 40 ? ', últimos 40' : ''})</h3>
        <table width="100%" cellpadding="7" cellspacing="0" style="border-collapse:collapse;font-size:12px;border:1px solid #e2e8f0;">
          <thead>
            <tr style="background:#f8fafc;color:#475569;text-align:left;border-bottom:1px solid #e2e8f0;">
              <th style="padding:7px 8px;">Fecha</th>
              <th style="padding:7px 8px;">Cliente</th>
              <th style="padding:7px 8px;">Tipo</th>
              <th style="padding:7px 8px;text-align:right;">Monto</th>
            </tr>
          </thead>
          <tbody>
            ${movsRecientes
              .map((m) => {
                const color =
                  m.tipo === 'Abono' ? '#047857' : m.tipo === 'Fiado' ? '#dc2626' : '#334155';
                return `
              <tr style="border-bottom:1px solid #f1f5f9;">
                <td style="padding:7px 8px;color:#64748b;">${escapeHtml(m.fechaTexto)}</td>
                <td style="padding:7px 8px;color:#0f172a;">${escapeHtml(m.cliente)}</td>
                <td style="padding:7px 8px;font-weight:600;color:${color};">${escapeHtml(m.tipo)}</td>
                <td style="padding:7px 8px;text-align:right;font-weight:700;color:${color};">${escapeHtml(formatoMoneda(m.monto))}</td>
              </tr>`;
              })
              .join('')}
          </tbody>
        </table>
      </div>`
      : '';

  return `
  <!DOCTYPE html>
  <html lang="es">
  <body style="margin:0;padding:20px;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
    <div style="max-width:680px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
      <div style="background:#1d4ed8;color:#ffffff;padding:22px 24px;">
        <div style="font-size:11px;letter-spacing:0.06em;text-transform:uppercase;opacity:0.85;">Reporte Quincenal</div>
        <h1 style="margin:4px 0 4px;font-size:20px;">${escapeHtml(resumen.nombreColmado)}</h1>
        <div style="font-size:13px;opacity:0.95;">${escapeHtml(resumen.periodo.nombre)} · ${escapeHtml(resumen.periodo.rangoTexto)}</div>
      </div>

      <div style="padding:22px 24px;">
        <table width="100%" cellpadding="10" cellspacing="8" style="border-collapse:separate;">
          <tr>
            <td width="50%" style="background:#fef2f2;border:1px solid #fecaca;border-radius:12px;">
              <div style="font-size:11px;color:#991b1b;font-weight:700;text-transform:uppercase;">Fiados en la Quincena</div>
              <div style="font-size:18px;font-weight:800;color:#dc2626;margin-top:4px;">${escapeHtml(formatoMoneda(resumen.totalFiado))}</div>
              <div style="font-size:11px;color:#7f1d1d;margin-top:2px;">${resumen.cantidadFiados} operación(es) a crédito</div>
            </td>
            <td width="50%" style="background:#ecfdf5;border:1px solid #a7f3d0;border-radius:12px;">
              <div style="font-size:11px;color:#065f46;font-weight:700;text-transform:uppercase;">Abonos Recibidos</div>
              <div style="font-size:18px;font-weight:800;color:#047857;margin-top:4px;">${escapeHtml(formatoMoneda(resumen.totalAbonado))}</div>
              <div style="font-size:11px;color:#064e3b;margin-top:2px;">${resumen.cantidadAbonos} pago(s) registrado(s)</div>
            </td>
          </tr>
          <tr>
            <td width="50%" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;">
              <div style="font-size:11px;color:#475569;font-weight:700;text-transform:uppercase;">Flujo Neto Quincenal</div>
              <div style="font-size:18px;font-weight:800;color:${balanceColor};margin-top:4px;">${balanceSign}${escapeHtml(formatoMoneda(resumen.balanceNeto))}</div>
              <div style="font-size:11px;color:#64748b;margin-top:2px;">Abonos menos fiados del período</div>
            </td>
            <td width="50%" style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:12px;">
              <div style="font-size:11px;color:#1e40af;font-weight:700;text-transform:uppercase;">Cartera Total Actual</div>
              <div style="font-size:18px;font-weight:800;color:#1d4ed8;margin-top:4px;">${escapeHtml(formatoMoneda(resumen.carteraPendienteTotal))}</div>
              <div style="font-size:11px;color:#1e3a8a;margin-top:2px;">${resumen.clientesConDeuda} deudor(es) · ${resumen.clientesVencidos} vencido(s)</div>
            </td>
          </tr>
        </table>

        ${resumen.totalComprasContado > 0 ? `<p style="font-size:12px;color:#475569;margin:12px 0 0;">Ventas al contado vinculadas a clientes en la quincena: <strong>${escapeHtml(formatoMoneda(resumen.totalComprasContado))}</strong> (${resumen.cantidadComprasContado}).</p>` : ''}

        ${alertasHtml}
        ${topDeudoresHtml}
        ${movsHtml}

        <div style="margin-top:24px;padding-top:14px;border-top:1px solid #e2e8f0;font-size:11px;color:#64748b;">
          Generado el ${escapeHtml(fechaGen)} desde ${escapeHtml(resumen.nombreColmado)}${resumen.telefonoColmado ? ` · Tel. ${escapeHtml(resumen.telefonoColmado)}` : ''}.
        </div>
      </div>
    </div>
  </body>
  </html>`;
}

const encodeUtf8Base64 = (input: string): string => {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
};

const encodeUtf8Base64Url = (input: string): string =>
  encodeUtf8Base64(input).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/**
 * Envía el reporte quincenal utilizando la API oficial de Gmail (users/me/messages/send).
 * Requiere confirmación previa explícita del usuario en la interfaz.
 */
export async function enviarReporteQuincenalGmail(params: {
  accessToken: string;
  correoDestino: string;
  resumen: ResumenReporteQuincenal;
  incluirTopDeudores: boolean;
  incluirAlertasMora: boolean;
  incluirMovimientosDetalle: boolean;
}): Promise<{ id: string; threadId?: string }> {
  const { accessToken, correoDestino, resumen } = params;
  const destino = correoDestino.trim();
  if (!destino || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(destino)) {
    throw new Error('Ingresa un correo electrónico destinatario válido.');
  }
  if (!accessToken) {
    throw new Error('Debes iniciar sesión con Google para enviar correos desde Gmail.');
  }

  const subject = `Reporte Quincenal · ${resumen.nombreColmado} · ${resumen.periodo.nombre}`;
  const encodedSubject = `=?UTF-8?B?${encodeUtf8Base64(subject)}?=`;
  const htmlBody = generarHtmlReporteQuincenal(resumen, {
    incluirTopDeudores: params.incluirTopDeudores,
    incluirAlertasMora: params.incluirAlertasMora,
    incluirMovimientosDetalle: params.incluirMovimientosDetalle
  });

  const rawMime = [
    'From: me',
    `To: ${destino}`,
    `Subject: ${encodedSubject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    encodeUtf8Base64(htmlBody)
  ].join('\r\n');

  const rawEncoded = encodeUtf8Base64Url(rawMime);

  const response = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ raw: rawEncoded })
  });

  if (!response.ok) {
    let errDetail = `Error HTTP ${response.status}`;
    try {
      const errJson = await response.json();
      errDetail = errJson?.error?.message || errDetail;
    } catch {}
    if (response.status === 401 || response.status === 403) {
      throw new Error(
        `Tu sesión de Google expiró o no tiene permiso de Gmail (${errDetail}). Vuelve a iniciar sesión con Google.`
      );
    }
    throw new Error(`No se pudo enviar el correo vía Gmail: ${errDetail}`);
  }

  const data = await response.json();

  // Registrar envío exitoso en preferencias e historial local + auditoría
  const configActual = getConfigReporteQuincenal();
  const nuevoRegistro: EnvioReporteQuincenalHistorial = {
    id: String(data?.id || crypto.randomUUID()),
    quincenaKey: resumen.periodo.key,
    quincenaNombre: resumen.periodo.nombre,
    correoDestino: destino,
    fechaEnvio: new Date().toISOString(),
    totalFiado: resumen.totalFiado,
    totalAbonado: resumen.totalAbonado,
    carteraPendiente: resumen.carteraPendienteTotal,
    messageId: data?.id
  };

  saveConfigReporteQuincenal({
    correoDestino: destino,
    ultimaQuincenaEnviadaKey: resumen.periodo.key,
    ultimoEnvioFecha: nuevoRegistro.fechaEnvio,
    historialEnvios: [nuevoRegistro, ...configActual.historialEnvios].slice(0, 24)
  });

  try {
    const actor = store.getActiveAdminUser().nombre;
    store.registrarLog(
      actor,
      'Admin',
      'Envío Reporte Quincenal por Gmail',
      `Período: ${resumen.periodo.nombre} | Destino: ${destino} | Fiados: ${formatoMoneda(resumen.totalFiado)} | Abonos: ${formatoMoneda(resumen.totalAbonado)} | Cartera: ${formatoMoneda(resumen.carteraPendienteTotal)}`
    );
  } catch {}

  return { id: data?.id || '', threadId: data?.threadId };
}
