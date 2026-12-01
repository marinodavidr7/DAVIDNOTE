import { ClienteCalculado, DatosColmado, Movimiento, esCompraContado } from '../types';
import { formatoMoneda, obtenerComponentesFechaRD } from '../utils/paymentCycle';
import {
  esEmailValido,
  getCachedClientEmailsMap,
  setCachedClientEmail,
  resolveCachedClientEmail
} from '../utils/clientEmailCache';
import { obtenerQuincenaParaReporte } from '../utils/quincenalReportMeta';
import { notificationService } from './notificationService';
import { store } from './storeService';

export {
  esEmailValido,
  getCachedClientEmailsMap,
  setCachedClientEmail,
  resolveCachedClientEmail
};

const CONFIG_KEY = 'colmado_auto_reportes_clientes_v1';

export interface EjecucionReporteClientesHistorial {
  id: string;
  fecha: string;
  quincenaKey: string;
  quincenaNombre: string;
  canal: 'Google Sheets' | 'Gmail';
  enviados: number;
  omitidos: number;
  fallidos: number;
  montoTotal: number;
  estado: 'completado' | 'parcial' | 'error';
  resumen: string;
}

export interface ProgramacionReportesClientesConfig {
  habilitada: boolean;
  webAppUrl: string;
  horaEnvio: string;
  primerDiaCorte: number;
  segundoDiaCorte: 'ultimo' | number;
  soloConDeuda: boolean;
  incluirUltimosMovimientos: boolean;
  asuntoPersonalizado: string;
  mensajePersonalizado: string;
  notificarPushAlProgramar: boolean;
  notificarPushEnCorte: boolean;
  notificarPushAlEnviar: boolean;
  triggerActivoEnSheets: boolean;
  ultimaSincronizacionSheets?: string;
  ultimoEnvioQuincenaKey?: string;
  ultimoEnvioFecha?: string;
  clientesExcluidosIds: number[];
  historialEjecuciones: EjecucionReporteClientesHistorial[];
}

export const DEFAULT_PROGRAMACION_CLIENTES: ProgramacionReportesClientesConfig = {
  habilitada: false,
  webAppUrl: '',
  horaEnvio: '08:00',
  primerDiaCorte: 15,
  segundoDiaCorte: 'ultimo',
  soloConDeuda: true,
  incluirUltimosMovimientos: true,
  asuntoPersonalizado: 'Estado de Cuenta Quincenal - {colmado}',
  mensajePersonalizado: 'Gracias por su preferencia. Puede pasar por el colmado o coordinar su abono por WhatsApp.',
  notificarPushAlProgramar: true,
  notificarPushEnCorte: true,
  notificarPushAlEnviar: true,
  triggerActivoEnSheets: false,
  clientesExcluidosIds: [],
  historialEjecuciones: []
};

export function getProgramacionReportesClientes(): ProgramacionReportesClientesConfig {
  try {
    const fallbackUrl =
      (typeof localStorage !== 'undefined' ? localStorage.getItem('colmapp_pos_sheets_url') : '') ||
      store.getWebAppUrl() ||
      '';
    if (typeof localStorage === 'undefined') {
      return { ...DEFAULT_PROGRAMACION_CLIENTES, webAppUrl: fallbackUrl };
    }
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) {
      return { ...DEFAULT_PROGRAMACION_CLIENTES, webAppUrl: fallbackUrl };
    }
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_PROGRAMACION_CLIENTES,
      ...parsed,
      webAppUrl: (parsed?.webAppUrl || fallbackUrl || '').trim(),
      clientesExcluidosIds: Array.isArray(parsed?.clientesExcluidosIds) ? parsed.clientesExcluidosIds : [],
      historialEjecuciones: Array.isArray(parsed?.historialEjecuciones) ? parsed.historialEjecuciones : []
    };
  } catch {
    return { ...DEFAULT_PROGRAMACION_CLIENTES };
  }
}

export function saveProgramacionReportesClientes(
  partial: Partial<ProgramacionReportesClientesConfig>
): ProgramacionReportesClientesConfig {
  const actual = getProgramacionReportesClientes();
  const next: ProgramacionReportesClientesConfig = {
    ...actual,
    ...partial,
    webAppUrl: (partial.webAppUrl !== undefined ? partial.webAppUrl : actual.webAppUrl).trim(),
    clientesExcluidosIds: Array.isArray(partial.clientesExcluidosIds)
      ? partial.clientesExcluidosIds
      : actual.clientesExcluidosIds,
    historialEjecuciones: Array.isArray(partial.historialEjecuciones)
      ? partial.historialEjecuciones
      : actual.historialEjecuciones
  };

  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(CONFIG_KEY, JSON.stringify(next));
      if (next.webAppUrl) {
        store.setWebAppUrl(next.webAppUrl);
      }
      window.dispatchEvent(new CustomEvent('colmado_programacion_clientes_updated', { detail: next }));
    }
  } catch {}
  return next;
}

export function obtenerProximoCorteQuincenal(
  config: ProgramacionReportesClientesConfig,
  hoy: Date = new Date()
): { fechaTexto: string; diasRestantes: number; esHoyCorte: boolean; quincenaNombre: string; quincenaKey: string } {
  const { anio, mes, dia } = obtenerComponentesFechaRD(hoy);
  const ultimoDiaMes = new Date(anio, mes + 1, 0).getDate();
  const primerCorte = Math.min(28, Math.max(1, Number(config.primerDiaCorte) || 15));
  const segundoCorte =
    config.segundoDiaCorte === 'ultimo'
      ? ultimoDiaMes
      : Math.min(ultimoDiaMes, Math.max(primerCorte + 1, Number(config.segundoDiaCorte) || ultimoDiaMes));

  let targetAnio = anio;
  let targetMes = mes;
  let targetDia = primerCorte;

  if (dia <= primerCorte) {
    targetDia = primerCorte;
  } else if (dia <= segundoCorte) {
    targetDia = segundoCorte;
  } else {
    targetMes = mes + 1;
    if (targetMes > 11) {
      targetMes = 0;
      targetAnio = anio + 1;
    }
    targetDia = primerCorte;
  }

  const fechaCorte = new Date(targetAnio, targetMes, targetDia, 12, 0, 0);
  const hoyMid = new Date(anio, mes, dia, 12, 0, 0);
  const diasRestantes = Math.max(0, Math.round((fechaCorte.getTime() - hoyMid.getTime()) / 86_400_000));
  const periodo = obtenerQuincenaParaReporte('actual', hoy);

  const meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  return {
    fechaTexto: `${targetDia} ${meses[targetMes]} ${targetAnio} · ${config.horaEnvio || '08:00'}`,
    diasRestantes,
    esHoyCorte: dia === primerCorte || dia === segundoCorte,
    quincenaNombre: periodo.nombre,
    quincenaKey: periodo.key
  };
}

function resumenUltimosMovimientosCliente(
  clienteId: number,
  historial: Movimiento[]
): string {
  const movs = (historial || [])
    .filter((m) => Number(m.idCliente) === Number(clienteId))
    .sort((a, b) => new Date(b.fechaHora).getTime() - new Date(a.fechaHora).getTime())
    .slice(0, 4);

  if (movs.length === 0) return 'Sin movimientos recientes';
  return movs
    .map((m) => {
      const f = new Date(m.fechaHora).toLocaleDateString('es-DO', { day: '2-digit', month: 'short' });
      const tipoLabel = esCompraContado(m) ? 'Contado' : m.tipo;
      return `${f} · ${tipoLabel}: ${formatoMoneda(m.monto)}${m.observaciones ? ` (${m.observaciones})` : ''}`;
    })
    .join('\n');
}

export function prepararClientesParaAutomatizacion(
  clientes: ClienteCalculado[],
  historial: Movimiento[],
  config: ProgramacionReportesClientesConfig
) {
  const excluidos = new Set(config.clientesExcluidosIds || []);
  return (clientes || []).map((c) => {
    const email = (c.email || resolveCachedClientEmail(c) || '').trim();
    const tieneEmail = esEmailValido(email);
    const incluido = !excluidos.has(Number(c.id));
    const cumpleSaldo = config.soloConDeuda ? Number(c.saldo || 0) > 0 : true;
    return {
      id: c.id,
      nombre: c.nombre,
      apodo: c.apodo || '',
      telefono: c.telefono,
      email,
      tieneEmail,
      saldo: Math.round((Number(c.saldo) || 0) * 100) / 100,
      limite: Math.round((Number(c.limite) || 0) * 100) / 100,
      disponible: Math.round((Number(c.disponible) || 0) * 100) / 100,
      diasPago: c.diasPago || '15,30',
      estadoPago: c.estadoPago,
      enviarAuto: tieneEmail && incluido,
      elegibleEnvio: tieneEmail && incluido && cumpleSaldo,
      ultimosMovimientos: config.incluirUltimosMovimientos
        ? resumenUltimosMovimientosCliente(c.id, historial)
        : ''
    };
  });
}

async function callSheetsAutomationApi(
  webAppUrl: string,
  action: string,
  payload: Record<string, any> = {}
): Promise<any> {
  const target = webAppUrl.trim();
  if (!target) {
    throw new Error('Ingresa la URL de tu Web App de Google Apps Script (/exec).');
  }
  if (!/^https:\/\/script\.google\.com\//i.test(target)) {
    throw new Error('La URL debe comenzar con https://script.google.com/...');
  }

  if (action === 'ping' || action === 'obtenerEstadoAutomatizacion') {
    const sep = target.includes('?') ? '&' : '?';
    const res = await fetch(`${target}${sep}action=${encodeURIComponent(action)}&_t=${Date.now()}`, {
      method: 'GET',
      redirect: 'follow'
    });
    if (!res.ok) throw new Error(`Google Sheets respondió con código HTTP ${res.status}`);
    return await res.json();
  }

  const res = await fetch(target, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, ...payload })
  });
  if (!res.ok) throw new Error(`Google Sheets respondió con código HTTP ${res.status}`);
  return await res.json();
}

export async function pingGoogleSheetsAutomation(webAppUrl: string): Promise<{
  success: boolean;
  triggerActivo?: boolean;
  message: string;
}> {
  try {
    const data = await callSheetsAutomationApi(webAppUrl, 'ping');
    if (data && data.success) {
      return {
        success: true,
        triggerActivo: Boolean(data.triggerActivo),
        message: 'Conexión verificada con Google Sheets Web App.'
      };
    }
    return {
      success: false,
      message: data?.message || 'La Web App respondió sin confirmar el estado.'
    };
  } catch (err: any) {
    return {
      success: false,
      message: err?.message || 'No se pudo conectar con la URL de Google Sheets.'
    };
  }
}

export async function sincronizarProgramacionConGoogleSheets(params: {
  clientes: ClienteCalculado[];
  historial: Movimiento[];
  datosColmado: DatosColmado;
  config: ProgramacionReportesClientesConfig;
}): Promise<{
  success: boolean;
  message: string;
  configActualizada: ProgramacionReportesClientesConfig;
}> {
  const { clientes, historial, datosColmado, config } = params;
  const clientesPayload = prepararClientesParaAutomatizacion(clientes, historial, config);
  const clientesConCorreo = clientesPayload.filter((c) => c.tieneEmail && c.enviarAuto).length;

  let nextCfg = saveProgramacionReportesClientes(config);

  if (!config.webAppUrl.trim()) {
    if (config.notificarPushAlProgramar) {
      await notificationService.notifyProgramacionReportesClientes({
        activa: config.habilitada,
        frecuenciaLabel: `Días ${config.primerDiaCorte} y fin de mes`,
        clientesConCorreo,
        googleSheetsConectado: false,
        horaEnvio: config.horaEnvio
      });
    }
    return {
      success: true,
      message: 'Preferencias guardadas localmente. Conecta la URL de Google Sheets para activar el trigger en la nube.',
      configActualizada: nextCfg
    };
  }

  try {
    const res = await callSheetsAutomationApi(config.webAppUrl, 'sincronizarProgramacionClientes', {
      clientes: clientesPayload,
      config,
      datosColmado
    });

    if (!res || !res.success) {
      throw new Error(res?.message || 'Google Sheets no pudo guardar la programación.');
    }

    nextCfg = saveProgramacionReportesClientes({
      ...config,
      triggerActivoEnSheets: Boolean(res.triggerActivo),
      ultimaSincronizacionSheets: res.ultimaSincronizacion || new Date().toISOString()
    });

    store.registrarLog(
      store.getActiveAdminUser().nombre,
      'Admin',
      'Programar Reportes Clientes (Sheets)',
      `Estado: ${config.habilitada ? 'Activa' : 'Pausada'}, Clientes con correo: ${clientesConCorreo}, Trigger Sheets: ${res.triggerActivo ? 'Activo' : 'Inactivo'}`
    );

    if (config.notificarPushAlProgramar) {
      await notificationService.notifyProgramacionReportesClientes({
        activa: config.habilitada,
        frecuenciaLabel: `Días ${config.primerDiaCorte} y fin de mes`,
        clientesConCorreo,
        googleSheetsConectado: true,
        horaEnvio: config.horaEnvio
      });
    }

    return {
      success: true,
      message: res.message || `Sincronizado con Google Sheets (${clientesPayload.length} clientes).`,
      configActualizada: nextCfg
    };
  } catch (err: any) {
    return {
      success: false,
      message: err?.message || 'Error al sincronizar programación con Google Sheets.',
      configActualizada: nextCfg
    };
  }
}

export async function ejecutarEnvioViaGoogleSheets(params: {
  clientes: ClienteCalculado[];
  historial: Movimiento[];
  datosColmado: DatosColmado;
  config: ProgramacionReportesClientesConfig;
  forzarReenvio?: boolean;
}): Promise<{
  success: boolean;
  message: string;
  enviados: number;
  omitidos: number;
  fallidos: number;
  configActualizada: ProgramacionReportesClientesConfig;
}> {
  const { clientes, historial, datosColmado, config, forzarReenvio = false } = params;
  const periodo = obtenerQuincenaParaReporte('actual');
  const clientesPayload = prepararClientesParaAutomatizacion(clientes, historial, config);

  try {
    const res = await callSheetsAutomationApi(config.webAppUrl, 'ejecutarEnvioQuincenalClientes', {
      clientes: clientesPayload,
      config,
      datosColmado,
      forzarReenvio,
      quincenaKey: periodo.key,
      quincenaNombre: periodo.nombre
    });

    if (!res || !res.success) {
      throw new Error(res?.message || 'Google Sheets devolvió un error al ejecutar el envío.');
    }

    const enviados = Number(res.enviados || 0);
    const omitidos = Number(res.omitidos || 0);
    const fallidos = Number(res.fallidos || 0);
    const montoTotal = Number(res.montoTotal || 0);

    const registro: EjecucionReporteClientesHistorial = {
      id: `exec-${Date.now()}`,
      fecha: new Date().toISOString(),
      quincenaKey: periodo.key,
      quincenaNombre: periodo.nombre,
      canal: 'Google Sheets',
      enviados,
      omitidos,
      fallidos,
      montoTotal,
      estado: fallidos > 0 && enviados === 0 ? 'error' : fallidos > 0 ? 'parcial' : 'completado',
      resumen: res.message || `${enviados} enviado(s), ${omitidos} omitido(s)`
    };

    const nextCfg = saveProgramacionReportesClientes({
      ...config,
      ultimoEnvioQuincenaKey: enviados > 0 ? periodo.key : config.ultimoEnvioQuincenaKey,
      ultimoEnvioFecha: new Date().toISOString(),
      historialEjecuciones: [registro, ...(config.historialEjecuciones || [])].slice(0, 20)
    });

    store.registrarLog(
      store.getActiveAdminUser().nombre,
      'Admin',
      'Envío Reportes Clientes (Google Sheets)',
      `${periodo.nombre}: ${enviados} enviados, ${omitidos} omitidos, ${fallidos} fallidos`
    );

    if (config.notificarPushAlEnviar) {
      await notificationService.notifyEnvioReportesClientesResultado({
        quincenaNombre: periodo.nombre,
        enviados,
        omitidos,
        fallidos,
        montoTotalNotificado: montoTotal,
        canal: 'Google Sheets (Apps Script)'
      });
    }

    return {
      success: true,
      message: res.message || `Envío completado: ${enviados} reporte(s) enviado(s).`,
      enviados,
      omitidos,
      fallidos,
      configActualizada: nextCfg
    };
  } catch (err: any) {
    return {
      success: false,
      message: err?.message || 'No se pudo ejecutar el envío desde Google Sheets.',
      enviados: 0,
      omitidos: 0,
      fallidos: 0,
      configActualizada: config
    };
  }
}

const toBase64Url = (input: string): string => {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const encodeSubjectUtf8 = (subject: string): string => {
  const bytes = new TextEncoder().encode(subject);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `=?UTF-8?B?${btoa(binary)}?=`;
};

const escapeHtml = (s?: string | null): string =>
  String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export async function ejecutarEnvioViaGmailDirecto(params: {
  accessToken: string;
  clientes: ClienteCalculado[];
  historial: Movimiento[];
  datosColmado: DatosColmado;
  config: ProgramacionReportesClientesConfig;
}): Promise<{
  success: boolean;
  message: string;
  enviados: number;
  omitidos: number;
  fallidos: number;
  configActualizada: ProgramacionReportesClientesConfig;
}> {
  const { accessToken, clientes, historial, datosColmado, config } = params;
  if (!accessToken) {
    return {
      success: false,
      message: 'Inicia sesión con Google para enviar directamente desde Gmail.',
      enviados: 0,
      omitidos: 0,
      fallidos: 0,
      configActualizada: config
    };
  }

  const periodo = obtenerQuincenaParaReporte('actual');
  const preparados = prepararClientesParaAutomatizacion(clientes, historial, config);

  let enviados = 0;
  let omitidos = 0;
  let fallidos = 0;
  let montoTotal = 0;

  for (const c of preparados) {
    if (!c.elegibleEnvio) {
      omitidos++;
      continue;
    }

    const nombreColmado = datosColmado?.nombre || 'Colmapp';
    const asunto = (config.asuntoPersonalizado || 'Estado de Cuenta Quincenal - {colmado}')
      .replace(/\{colmado\}/g, nombreColmado)
      .replace(/\{cliente\}/g, c.nombre)
      .replace(/\{quincena\}/g, periodo.nombre);

    const html = `
      <div style="font-family:Segoe UI,Arial,sans-serif;background:#f1f5f9;padding:24px;">
        <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
          <div style="background:linear-gradient(135deg,#1d4ed8,#312e81);padding:20px 24px;color:#ffffff;">
            <div style="font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#bfdbfe;">${escapeHtml(nombreColmado)}</div>
            <h2 style="margin:6px 0 0;font-size:20px;">Estado de Cuenta Quincenal</h2>
            <div style="margin-top:4px;font-size:13px;color:#dbeafe;">${escapeHtml(periodo.nombre)}</div>
          </div>
          <div style="padding:22px 24px;color:#1e293b;">
            <p style="margin:0 0 14px;font-size:14px;">Hola <strong>${escapeHtml(c.nombre)}</strong>, te compartimos el resumen actualizado de tu cuenta:</p>
            <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:12px;padding:14px 16px;margin-bottom:14px;">
              <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#991b1b;">Saldo Pendiente</div>
              <div style="font-size:26px;font-weight:900;color:#b91c1c;margin-top:2px;">${escapeHtml(formatoMoneda(c.saldo))}</div>
            </div>
            <table style="width:100%;border-collapse:collapse;font-size:13px;">
              <tr><td style="padding:6px 0;color:#64748b;">Límite de crédito</td><td style="padding:6px 0;text-align:right;font-weight:700;">${escapeHtml(formatoMoneda(c.limite))}</td></tr>
              <tr><td style="padding:6px 0;color:#64748b;">Crédito disponible</td><td style="padding:6px 0;text-align:right;font-weight:700;color:#047857;">${escapeHtml(formatoMoneda(c.disponible))}</td></tr>
              <tr><td style="padding:6px 0;color:#64748b;">Días de pago acordados</td><td style="padding:6px 0;text-align:right;font-weight:700;">Días ${escapeHtml(c.diasPago)}</td></tr>
            </table>
            ${
              c.ultimosMovimientos
                ? `<div style="margin-top:16px;padding:12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;"><div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#64748b;margin-bottom:6px;">Últimos movimientos</div><div style="font-size:12px;color:#334155;white-space:pre-line;line-height:1.5;">${escapeHtml(c.ultimosMovimientos)}</div></div>`
                : ''
            }
            ${
              config.mensajePersonalizado
                ? `<p style="margin:14px 0 0;padding:12px;background:#f8fafc;border-left:4px solid #2563eb;border-radius:8px;color:#334155;font-size:13px;">${escapeHtml(config.mensajePersonalizado)}</p>`
                : ''
            }
            <p style="margin:18px 0 0;font-size:12px;color:#64748b;">Contacto del colmado: ${escapeHtml(datosColmado?.whatsapp || datosColmado?.telefono || 'En tienda')}</p>
          </div>
        </div>
      </div>`;

    const mimeLines = [
      `To: ${c.email}`,
      `Subject: ${encodeSubjectUtf8(asunto)}`,
      'MIME-Version: 1.0',
      'Content-Type: text/html; charset=UTF-8',
      '',
      html
    ];

    try {
      const resp = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ raw: toBase64Url(mimeLines.join('\r\n')) })
      });
      if (resp.ok) {
        enviados++;
        montoTotal += c.saldo;
      } else {
        fallidos++;
      }
    } catch {
      fallidos++;
    }
  }

  const registro: EjecucionReporteClientesHistorial = {
    id: `gmail-${Date.now()}`,
    fecha: new Date().toISOString(),
    quincenaKey: periodo.key,
    quincenaNombre: periodo.nombre,
    canal: 'Gmail',
    enviados,
    omitidos,
    fallidos,
    montoTotal: Math.round(montoTotal * 100) / 100,
    estado: fallidos > 0 && enviados === 0 ? 'error' : fallidos > 0 ? 'parcial' : 'completado',
    resumen: `${enviados} enviado(s), ${omitidos} omitido(s), ${fallidos} error(es)`
  };

  const nextCfg = saveProgramacionReportesClientes({
    ...config,
    ultimoEnvioQuincenaKey: enviados > 0 ? periodo.key : config.ultimoEnvioQuincenaKey,
    ultimoEnvioFecha: new Date().toISOString(),
    historialEjecuciones: [registro, ...(config.historialEjecuciones || [])].slice(0, 20)
  });

  if (config.notificarPushAlEnviar) {
    await notificationService.notifyEnvioReportesClientesResultado({
      quincenaNombre: periodo.nombre,
      enviados,
      omitidos,
      fallidos,
      montoTotalNotificado: Math.round(montoTotal * 100) / 100,
      canal: 'Gmail Directo'
    });
  }

  return {
    success: enviados > 0 || fallidos === 0,
    message: `Envío por Gmail completado: ${enviados} enviado(s), ${omitidos} omitido(s), ${fallidos} error(es).`,
    enviados,
    omitidos,
    fallidos,
    configActualizada: nextCfg
  };
}

export function generarCodigoAppsScriptReportesClientes(
  config: ProgramacionReportesClientesConfig,
  datosColmado: DatosColmado
): string {
  const horaNum = parseInt((config.horaEnvio || '08:00').split(':')[0], 10) || 8;
  return `// ============================================================================
// COLMAPP - AUTOMATIZACIÓN QUINCENAL DE REPORTES DE DEUDA A CLIENTES
// Negocio: ${datosColmado?.nombre || 'Colmapp'} | Hora programada: ${String(horaNum).padStart(2, '0')}:00
// ============================================================================
// 1. En tu Google Sheet: Extensiones > Apps Script
// 2. Pega este código en Código.gs y guarda (Ctrl+S)
// 3. Implementar > Nueva implementación > Aplicación web (Acceso: Cualquier persona)
// 4. Pega la URL /exec en Análisis del Negocio > Envío Quincenal
// ============================================================================

const SHEET_CLIENTES_EMAIL = 'Clientes_Reportes_Email';
const SHEET_CONFIG_AUTO = 'Config_Automatizacion';
const SHEET_HISTORIAL_ENVIOS = 'Historial_Envios_Email';

const HEADERS_CLIENTES_EMAIL = [
  'ID_Cliente', 'Nombre', 'Apodo', 'Telefono', 'Email',
  'Saldo', 'Limite', 'Disponible', 'Dias_Pago', 'Estado_Pago',
  'Enviar_Auto', 'Ultimos_Movimientos', 'Ultima_Quincena_Enviada', 'Actualizado_En'
];

const HEADERS_HISTORIAL = [
  'Fecha_Ejecucion', 'Quincena_Key', 'Quincena_Nombre',
  'ID_Cliente', 'Cliente', 'Email', 'Saldo_Notificado', 'Estado_Envio', 'Detalle'
];

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function getOrCreateAutoSheet_(name, headers) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(name);
  if (!sheet) sheet = ss.insertSheet(name);
  if (sheet.getLastRow() === 0 && headers && headers.length > 0) {
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#1e3a8a').setFontColor('#ffffff');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function doGet(e) {
  try {
    var action = (e && e.parameter && e.parameter.action) ? String(e.parameter.action) : 'ping';
    return jsonOut_(handleAutomationAction_(action, e ? e.parameter : {}));
  } catch (err) {
    return jsonOut_({ success: false, message: err.message || String(err) });
  }
}

function doPost(e) {
  try {
    var body = (e && e.postData && e.postData.contents) ? JSON.parse(e.postData.contents) : {};
    return jsonOut_(handleAutomationAction_(body.action || 'ping', body));
  } catch (err) {
    return jsonOut_({ success: false, message: err.message || String(err) });
  }
}

function handleAutomationAction_(action, data) {
  switch (action) {
    case 'ping':
      return { success: true, status: 'online', triggerActivo: tieneTriggerActivo_() };
    case 'sincronizarProgramacionClientes':
      return sincronizarProgramacionClientes_(data);
    case 'instalarTriggerQuincenal':
      return instalarTriggerQuincenal_(data.horaEnvio || '${config.horaEnvio || '08:00'}');
    case 'desactivarTriggerQuincenal':
      return desactivarTriggerQuincenal_();
    case 'ejecutarEnvioQuincenalClientes':
      return ejecutarEnvioQuincenalClientesManual_(data);
    default:
      return { success: false, message: 'Acción no reconocida: ' + action };
  }
}

function tieneTriggerActivo_() {
  return ScriptApp.getProjectTriggers().some(function(t) {
    return t.getHandlerFunction() === 'ejecutarEnvioQuincenalAutomatico';
  });
}

function sincronizarProgramacionClientes_(data) {
  var clientes = Array.isArray(data.clientes) ? data.clientes : [];
  var cfg = data.config || {};
  var colmado = data.datosColmado || {};
  var sheetCli = getOrCreateAutoSheet_(SHEET_CLIENTES_EMAIL, HEADERS_CLIENTES_EMAIL);
  var prevMap = {};
  if (sheetCli.getLastRow() > 1) {
    var existing = sheetCli.getDataRange().getValues();
    for (var i = 1; i < existing.length; i++) prevMap[String(existing[i][0])] = String(existing[i][12] || '');
  }
  sheetCli.clearContents();
  sheetCli.appendRow(HEADERS_CLIENTES_EMAIL);
  sheetCli.getRange(1, 1, 1, HEADERS_CLIENTES_EMAIL.length).setFontWeight('bold').setBackground('#1e3a8a').setFontColor('#ffffff');
  var ahoraIso = new Date().toISOString();
  var rows = clientes.map(function(c) {
    var idKey = String(c.id || '');
    return [
      idKey, c.nombre || '', c.apodo || '', c.telefono || '', c.email || '',
      Number(c.saldo || 0), Number(c.limite || 0), Number(c.disponible || 0),
      c.diasPago || '15,30', c.estadoPago || '', c.enviarAuto === false ? 'NO' : 'SI',
      c.ultimosMovimientos || '', prevMap[idKey] || '', ahoraIso
    ];
  });
  if (rows.length > 0) sheetCli.getRange(2, 1, rows.length, HEADERS_CLIENTES_EMAIL.length).setValues(rows);

  var sheetCfg = getOrCreateAutoSheet_(SHEET_CONFIG_AUTO, ['Clave', 'Valor']);
  var entries = [
    ['habilitada', String(Boolean(cfg.habilitada))],
    ['horaEnvio', String(cfg.horaEnvio || '08:00')],
    ['primerDiaCorte', String(cfg.primerDiaCorte || 15)],
    ['segundoDiaCorte', String(cfg.segundoDiaCorte || 'ultimo')],
    ['soloConDeuda', String(cfg.soloConDeuda !== false)],
    ['asuntoPersonalizado', String(cfg.asuntoPersonalizado || 'Estado de Cuenta Quincenal - {colmado}')],
    ['mensajePersonalizado', String(cfg.mensajePersonalizado || '')],
    ['nombreColmado', String(colmado.nombre || 'Colmapp')],
    ['telefonoColmado', String(colmado.telefono || '')],
    ['whatsappColmado', String(colmado.whatsapp || '')],
    ['ultimaSincronizacion', ahoraIso]
  ];
  sheetCfg.clearContents();
  sheetCfg.appendRow(['Clave', 'Valor']);
  sheetCfg.getRange(2, 1, entries.length, 2).setValues(entries);

  var trig = cfg.habilitada ? instalarTriggerQuincenal_(cfg.horaEnvio || '08:00') : desactivarTriggerQuincenal_();
  return {
    success: true,
    message: 'Sincronizado con Google Sheets (' + rows.length + ' clientes).',
    triggerActivo: trig.triggerActivo,
    ultimaSincronizacion: ahoraIso
  };
}

function leerConfigMap_() {
  var sheetCfg = getOrCreateAutoSheet_(SHEET_CONFIG_AUTO, ['Clave', 'Valor']);
  var map = {};
  if (sheetCfg.getLastRow() > 1) {
    var vals = sheetCfg.getDataRange().getValues();
    for (var i = 1; i < vals.length; i++) if (vals[i][0]) map[String(vals[i][0]).trim()] = String(vals[i][1] || '');
  }
  return map;
}

function instalarTriggerQuincenal_(horaStr) {
  desactivarTriggerQuincenal_();
  var horaNum = parseInt(String(horaStr || '08:00').split(':')[0], 10);
  if (isNaN(horaNum) || horaNum < 0 || horaNum > 23) horaNum = 8;
  ScriptApp.newTrigger('ejecutarEnvioQuincenalAutomatico').timeBased().everyDays(1).atHour(horaNum).create();
  return { success: true, triggerActivo: true };
}

function desactivarTriggerQuincenal_() {
  ScriptApp.getProjectTriggers().forEach(function(t) {
    if (t.getHandlerFunction() === 'ejecutarEnvioQuincenalAutomatico') ScriptApp.deleteTrigger(t);
  });
  return { success: true, triggerActivo: false };
}

function ejecutarEnvioQuincenalAutomatico() {
  var cfg = leerConfigMap_();
  if (cfg.habilitada !== 'true') return;
  var ahora = new Date();
  var tz = 'America/Santo_Domingo';
  var anio = parseInt(Utilities.formatDate(ahora, tz, 'yyyy'), 10);
  var mes = parseInt(Utilities.formatDate(ahora, tz, 'MM'), 10);
  var dia = parseInt(Utilities.formatDate(ahora, tz, 'dd'), 10);
  var ultimo = new Date(anio, mes, 0).getDate();
  var c1 = parseInt(cfg.primerDiaCorte || '15', 10) || 15;
  var c2 = cfg.segundoDiaCorte === 'ultimo' ? ultimo : Math.min(ultimo, parseInt(cfg.segundoDiaCorte || String(ultimo), 10));
  if (dia !== c1 && dia !== c2) return;
  var key = anio + '-' + String(mes).padStart(2, '0') + (dia <= 15 ? '-Q1' : '-Q2');
  procesarEnvioReportesClientes_({ forzarReenvio: false, quincenaKey: key, quincenaNombre: 'Corte Quincenal ' + key });
}

function ejecutarEnvioQuincenalClientesManual_(data) {
  if (Array.isArray(data.clientes) && data.clientes.length > 0) sincronizarProgramacionClientes_(data);
  return procesarEnvioReportesClientes_({
    forzarReenvio: Boolean(data.forzarReenvio),
    quincenaKey: data.quincenaKey || 'MANUAL',
    quincenaNombre: data.quincenaNombre || 'Envío Manual'
  });
}

function procesarEnvioReportesClientes_(opts) {
  var cfg = leerConfigMap_();
  var soloConDeuda = cfg.soloConDeuda !== 'false';
  var sheetCli = getOrCreateAutoSheet_(SHEET_CLIENTES_EMAIL, HEADERS_CLIENTES_EMAIL);
  var sheetHist = getOrCreateAutoSheet_(SHEET_HISTORIAL_ENVIOS, HEADERS_HISTORIAL);
  if (sheetCli.getLastRow() <= 1) return { success: true, enviados: 0, omitidos: 0, fallidos: 0, montoTotal: 0 };

  var rows = sheetCli.getDataRange().getValues();
  var enviados = 0, omitidos = 0, fallidos = 0, montoTotal = 0;
  var ahoraStr = Utilities.formatDate(new Date(), 'America/Santo_Domingo', 'dd/MM/yyyy HH:mm');
  for (var i = 1; i < rows.length; i++) {
    var r = rows[i];
    var email = String(r[4] || '').trim(), saldo = Number(r[5] || 0);
    if (!email || email.indexOf('@') === -1 || String(r[10]).toUpperCase() === 'NO') { omitidos++; continue; }
    if (soloConDeuda && saldo <= 0) { omitidos++; continue; }
    if (!opts.forzarReenvio && String(r[12]) === opts.quincenaKey) { omitidos++; continue; }
    try {
      var asunto = (cfg.asuntoPersonalizado || 'Estado de Cuenta Quincenal - {colmado}')
        .replace('{colmado}', cfg.nombreColmado || 'Colmapp')
        .replace('{cliente}', String(r[1] || 'Cliente'));
      var html = '<div style="font-family:Arial,sans-serif;padding:20px;"><h2>' + (cfg.nombreColmado || 'Colmapp') + '</h2>' +
        '<p>Hola <strong>' + r[1] + '</strong>, tu saldo pendiente al corte (' + opts.quincenaNombre + ') es de <strong>RD$ ' + saldo.toFixed(2) + '</strong>.</p>' +
        '<p>Límite: RD$ ' + Number(r[6] || 0).toFixed(2) + ' · Días de pago: ' + r[8] + '</p>' +
        (r[11] ? '<pre style="background:#f8fafc;padding:10px;border-radius:8px;">' + r[11] + '</pre>' : '') +
        (cfg.mensajePersonalizado ? '<p>' + cfg.mensajePersonalizado + '</p>' : '') + '</div>';
      MailApp.sendEmail({ to: email, subject: asunto, htmlBody: html });
      enviados++; montoTotal += saldo;
      sheetCli.getRange(i + 1, 13).setValue(opts.quincenaKey);
      sheetHist.appendRow([ahoraStr, opts.quincenaKey, opts.quincenaNombre, r[0], r[1], email, saldo, 'ENVIADO', 'OK']);
    } catch (err) {
      fallidos++;
      sheetHist.appendRow([ahoraStr, opts.quincenaKey, opts.quincenaNombre, r[0], r[1], email, saldo, 'ERROR', err.message || String(err)]);
    }
  }
  return {
    success: true, enviados: enviados, omitidos: omitidos, fallidos: fallidos,
    montoTotal: Math.round(montoTotal * 100) / 100,
    message: 'Envío completado: ' + enviados + ' enviado(s), ' + omitidos + ' omitido(s), ' + fallidos + ' con error.'
  };
}`;
}

export function exportarCsvParaGoogleSheets(
  clientes: ClienteCalculado[],
  historial: Movimiento[],
  config: ProgramacionReportesClientesConfig
) {
  const filas = prepararClientesParaAutomatizacion(clientes, historial, config);
  const headers = [
    'ID_Cliente',
    'Nombre',
    'Apodo',
    'Telefono',
    'Email',
    'Saldo',
    'Limite',
    'Disponible',
    'Dias_Pago',
    'Estado_Pago',
    'Enviar_Auto'
  ];
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [
    headers.join(','),
    ...filas.map((c) =>
      [
        c.id,
        c.nombre,
        c.apodo,
        c.telefono,
        c.email,
        c.saldo.toFixed(2),
        c.limite.toFixed(2),
        c.disponible.toFixed(2),
        c.diasPago,
        c.estadoPago,
        c.enviarAuto ? 'SI' : 'NO'
      ]
        .map(esc)
        .join(',')
    )
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `clientes-reportes-quincenales-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
