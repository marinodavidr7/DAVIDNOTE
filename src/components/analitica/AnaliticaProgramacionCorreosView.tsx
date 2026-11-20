import React, { useEffect, useMemo, useState } from 'react';
import {
  Mail,
  FileSpreadsheet,
  Bell,
  Calendar,
  Clock,
  Check,
  Copy,
  Send,
  RefreshCw,
  Search,
  AlertCircle,
  CheckCircle2,
  Download,
  Code2,
  Save,
  ShieldAlert,
  Users,
  Power,
  LogOut
} from 'lucide-react';
import { User } from 'firebase/auth';
import { ClienteCalculado, DatosColmado, Movimiento } from '../../types';
import { formatoMoneda } from '../../utils/paymentCycle';
import { esEmailValido } from '../../utils/clientEmailCache';
import { store } from '../../services/storeService';
import { notificationService } from '../../services/notificationService';
import {
  initGmailAuth,
  gmailGoogleSignIn,
  getGmailAccessToken,
  getGmailCurrentUser,
  gmailLogout
} from '../../services/gmailReportService';
import {
  ProgramacionReportesClientesConfig,
  getProgramacionReportesClientes,
  saveProgramacionReportesClientes,
  obtenerProximoCorteQuincenal,
  prepararClientesParaAutomatizacion,
  pingGoogleSheetsAutomation,
  sincronizarProgramacionConGoogleSheets,
  ejecutarEnvioViaGoogleSheets,
  ejecutarEnvioViaGmailDirecto,
  generarCodigoAppsScriptReportesClientes,
  exportarCsvParaGoogleSheets
} from '../../services/clientDebtAutomationService';

interface AnaliticaProgramacionCorreosViewProps {
  clientes: ClienteCalculado[];
  historial: Movimiento[];
  datosColmado: DatosColmado;
  vibrate: (ms?: number) => void;
  showToast: (titulo: string, msj: string, tipo?: 'success' | 'error' | 'info' | 'warning') => void;
}

export const AnaliticaProgramacionCorreosView: React.FC<AnaliticaProgramacionCorreosViewProps> = ({
  clientes,
  historial,
  datosColmado,
  vibrate,
  showToast
}) => {
  const [config, setConfig] = useState<ProgramacionReportesClientesConfig>(() =>
    getProgramacionReportesClientes()
  );
  const [busqueda, setBusqueda] = useState('');
  const [filtroClientes, setFiltroClientes] = useState<'todos' | 'con_correo' | 'sin_correo' | 'con_deuda'>('todos');
  const [emailDrafts, setEmailDrafts] = useState<Record<number, string>>({});
  const [savingEmailId, setSavingEmailId] = useState<number | null>(null);

  const [testingSheets, setTestingSheets] = useState(false);
  const [syncingSheets, setSyncingSheets] = useState(false);
  const [sendingNow, setSendingNow] = useState(false);
  const [showAppsScriptCode, setShowAppsScriptCode] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [sheetsStatusBanner, setSheetsStatusBanner] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  // Confirmación explícita antes de enviar correos reales a clientes
  const [confirmCanal, setConfirmCanal] = useState<'sheets' | 'gmail' | null>(null);

  // Estado opcional de Gmail OAuth para envío directo desde la app
  const [gmailUser, setGmailUser] = useState<User | null>(null);
  const [gmailToken, setGmailToken] = useState<string | null>(null);
  const [loadingGmailLogin, setLoadingGmailLogin] = useState(false);

  useEffect(() => {
    const unsubscribe = initGmailAuth(
      (u, t) => {
        setGmailUser(u);
        setGmailToken(t);
      },
      () => {
        setGmailUser(null);
        setGmailToken(null);
      }
    );
    void getGmailAccessToken().then((t) => {
      if (t) {
        setGmailToken(t);
        setGmailUser(getGmailCurrentUser());
      }
    });
    return () => unsubscribe();
  }, []);

  const clientesPreparados = useMemo(
    () => prepararClientesParaAutomatizacion(clientes, historial, config),
    [clientes, historial, config]
  );

  const resumenConteos = useMemo(() => {
    const total = clientesPreparados.length;
    const conCorreo = clientesPreparados.filter((c) => c.tieneEmail).length;
    const elegibles = clientesPreparados.filter((c) => c.elegibleEnvio).length;
    const montoElegible = clientesPreparados
      .filter((c) => c.elegibleEnvio)
      .reduce((acc, c) => acc + c.saldo, 0);
    return { total, conCorreo, elegibles, montoElegible };
  }, [clientesPreparados]);

  const proximoCorte = useMemo(() => obtenerProximoCorteQuincenal(config), [config]);

  const clientesFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return clientesPreparados.filter((c) => {
      if (filtroClientes === 'con_correo' && !c.tieneEmail) return false;
      if (filtroClientes === 'sin_correo' && c.tieneEmail) return false;
      if (filtroClientes === 'con_deuda' && c.saldo <= 0) return false;
      if (!q) return true;
      return (
        c.nombre.toLowerCase().includes(q) ||
        (c.apodo && c.apodo.toLowerCase().includes(q)) ||
        c.telefono.includes(q) ||
        c.email.toLowerCase().includes(q)
      );
    });
  }, [clientesPreparados, busqueda, filtroClientes]);

  const codigoAppsScript = useMemo(
    () => generarCodigoAppsScriptReportesClientes(config, datosColmado),
    [config, datosColmado]
  );

  const updateConfigLocal = (partial: Partial<ProgramacionReportesClientesConfig>) => {
    setConfig((prev) => ({ ...prev, ...partial }));
  };

  const handleGuardarYSincronizar = async () => {
    vibrate(15);
    setSyncingSheets(true);
    setSheetsStatusBanner(null);
    try {
      const res = await sincronizarProgramacionConGoogleSheets({
        clientes,
        historial,
        datosColmado,
        config
      });
      setConfig(res.configActualizada);
      setSheetsStatusBanner({
        type: res.success ? 'success' : 'error',
        text: res.message
      });
      showToast(
        res.success ? 'Programación Guardada' : 'Error de Sincronización',
        res.message,
        res.success ? 'success' : 'error'
      );
    } finally {
      setSyncingSheets(false);
    }
  };

  const handleProbarConexionSheets = async () => {
    vibrate(10);
    setTestingSheets(true);
    setSheetsStatusBanner(null);
    try {
      const saved = saveProgramacionReportesClientes(config);
      setConfig(saved);
      const res = await pingGoogleSheetsAutomation(config.webAppUrl);
      if (res.success && res.triggerActivo !== undefined) {
        const updated = saveProgramacionReportesClientes({
          ...saved,
          triggerActivoEnSheets: res.triggerActivo
        });
        setConfig(updated);
      }
      setSheetsStatusBanner({
        type: res.success ? 'success' : 'error',
        text: res.message
      });
      showToast(
        res.success ? 'Google Sheets Conectado' : 'Error de Conexión',
        res.message,
        res.success ? 'success' : 'error'
      );
    } finally {
      setTestingSheets(false);
    }
  };

  const handleCopiarCodigo = () => {
    vibrate(10);
    navigator.clipboard.writeText(codigoAppsScript);
    setCopiedCode(true);
    showToast('Código Copiado', 'Pega el script en Extensiones > Apps Script de tu Google Sheet', 'success');
    setTimeout(() => setCopiedCode(false), 2500);
  };

  const handleGuardarEmailCliente = async (clienteId: number, currentEmail: string) => {
    const valor = emailDrafts[clienteId] !== undefined ? emailDrafts[clienteId] : currentEmail;
    const limpio = valor.trim().toLowerCase();
    if (limpio && !esEmailValido(limpio)) {
      showToast('Correo inválido', 'Ingresa un correo electrónico válido (ej. cliente@gmail.com).', 'warning');
      return;
    }

    setSavingEmailId(clienteId);
    vibrate(10);
    try {
      const res = await store.actualizarEmailCliente(clienteId, limpio);
      if (res.success) {
        setEmailDrafts((prev) => {
          const copy = { ...prev };
          delete copy[clienteId];
          return copy;
        });
        showToast(
          'Correo Guardado',
          limpio ? `Correo registrado: ${limpio}` : 'Correo removido del cliente',
          'success'
        );
      } else {
        showToast('Error', res.message || 'No se pudo guardar el correo', 'error');
      }
    } finally {
      setSavingEmailId(null);
    }
  };

  const handleToggleExclusionCliente = (clienteId: number) => {
    vibrate(10);
    const excluidos = new Set(config.clientesExcluidosIds || []);
    if (excluidos.has(clienteId)) excluidos.delete(clienteId);
    else excluidos.add(clienteId);
    const next = saveProgramacionReportesClientes({
      ...config,
      clientesExcluidosIds: Array.from(excluidos)
    });
    setConfig(next);
  };

  const handleConfirmarEnvio = async () => {
    if (!confirmCanal) return;
    vibrate(20);
    setSendingNow(true);
    setSheetsStatusBanner(null);

    try {
      if (confirmCanal === 'sheets') {
        const res = await ejecutarEnvioViaGoogleSheets({
          clientes,
          historial,
          datosColmado,
          config,
          forzarReenvio: true
        });
        setConfig(res.configActualizada);
        setSheetsStatusBanner({
          type: res.success ? 'success' : 'error',
          text: res.message
        });
        showToast(
          res.success ? 'Envío por Google Sheets' : 'Error en Google Sheets',
          res.message,
          res.success ? 'success' : 'error'
        );
      } else if (confirmCanal === 'gmail') {
        const freshToken = (await getGmailAccessToken()) || gmailToken;
        if (!freshToken) {
          showToast('Sesión Google requerida', 'Conecta tu cuenta Gmail primero para enviar directamente.', 'warning');
          return;
        }
        const res = await ejecutarEnvioViaGmailDirecto({
          accessToken: freshToken,
          clientes,
          historial,
          datosColmado,
          config
        });
        setConfig(res.configActualizada);
        setSheetsStatusBanner({
          type: res.success ? 'success' : 'error',
          text: res.message
        });
        showToast(
          res.success ? 'Correos Enviados por Gmail' : 'Error enviando por Gmail',
          res.message,
          res.success ? 'success' : 'error'
        );
      }
    } finally {
      setSendingNow(false);
      setConfirmCanal(null);
    }
  };

  const handleGmailLogin = async () => {
    vibrate(10);
    setLoadingGmailLogin(true);
    try {
      const res = await gmailGoogleSignIn();
      if (!res) {
        showToast('Inicio Cancelado', 'No se completó la autenticación con Google.', 'info');
        return;
      }
      setGmailUser(res.user);
      setGmailToken(res.accessToken);
      showToast('Gmail Conectado', `Sesión iniciada como ${res.user.email || 'Google'}`, 'success');
    } catch (err: any) {
      showToast('Error Google', err?.message || 'No se pudo iniciar sesión con Google', 'error');
    } finally {
      setLoadingGmailLogin(false);
    }
  };

  const handleProbarNotificacionServicio = async () => {
    vibrate(15);
    await notificationService.notifyProgramacionReportesClientes({
      activa: config.habilitada,
      frecuenciaLabel: `Días ${config.primerDiaCorte} y fin de mes`,
      clientesConCorreo: resumenConteos.conCorreo,
      googleSheetsConectado: Boolean(config.webAppUrl.trim()),
      horaEnvio: config.horaEnvio
    });
    showToast('Notificación Enviada', 'Revisa el Centro de Notificaciones (campana) para ver la alerta.', 'success');
  };

  return (
    <div className="space-y-5">
      {/* HEADER HERO DE AUTOMATIZACIÓN */}
      <section className="bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 text-white rounded-3xl p-5 sm:p-6 border border-slate-800 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center shrink-0">
              <Mail className="w-6 h-6 text-sky-300" />
            </div>
            <div className="min-w-0">
              <h3 className="text-lg font-black text-white leading-tight">
                Envío Quincenal Automático a Clientes
              </h3>
              <p className="text-xs text-blue-200 mt-1 max-w-2xl leading-relaxed">
                Programa el envío automático de estados de cuenta y reportes de deuda a los correos registrados de tus
                clientes los días <strong>15 y fin de mes</strong> usando triggers de <strong>Google Sheets (Apps Script)</strong> y alertas en tu <strong>Centro de Notificaciones</strong>.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              vibrate(15);
              const nextVal = !config.habilitada;
              const nextCfg = saveProgramacionReportesClientes({ ...config, habilitada: nextVal });
              setConfig(nextCfg);
              showToast(
                nextVal ? 'Programación Activada' : 'Programación Pausada',
                'Pulsa "Guardar y Sincronizar con Google Sheets" para actualizar el trigger remoto.',
                'info'
              );
            }}
            className={`px-4 py-2.5 rounded-2xl text-xs font-black flex items-center gap-2 transition cursor-pointer shrink-0 border ${
              config.habilitada
                ? 'bg-emerald-500 hover:bg-emerald-600 text-slate-950 border-emerald-400 shadow-md shadow-emerald-500/20'
                : 'bg-white/10 hover:bg-white/20 text-white border-white/20'
            }`}
          >
            <Power className="w-4 h-4" />
            <span>{config.habilitada ? 'Automatización Activa' : 'Activar Automatización'}</span>
          </button>
        </div>

        {/* KPIs DE ESTADO */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
          <div className="bg-white/10 border border-white/10 rounded-2xl p-3.5">
            <div className="text-[10px] font-black uppercase tracking-wider text-blue-200">Próximo corte quincenal</div>
            <div className="text-sm font-black text-white mt-1 tabular-nums">{proximoCorte.fechaTexto}</div>
            <div className="text-[11px] text-sky-200 mt-0.5">
              {proximoCorte.esHoyCorte ? 'Hoy es día de corte' : `En ${proximoCorte.diasRestantes} día(s)`}
            </div>
          </div>

          <div className="bg-white/10 border border-white/10 rounded-2xl p-3.5">
            <div className="text-[10px] font-black uppercase tracking-wider text-blue-200">Clientes con correo</div>
            <div className="text-lg font-black text-white mt-1 tabular-nums">
              {resumenConteos.conCorreo} <span className="text-xs font-semibold text-blue-200">/ {resumenConteos.total}</span>
            </div>
            <div className="text-[11px] text-sky-200 mt-0.5">Registrados para recibir reportes</div>
          </div>

          <div className="bg-white/10 border border-white/10 rounded-2xl p-3.5">
            <div className="text-[10px] font-black uppercase tracking-wider text-blue-200">Elegibles en este corte</div>
            <div className="text-lg font-black text-emerald-300 mt-1 tabular-nums">
              {resumenConteos.elegibles} cliente(s)
            </div>
            <div className="text-[11px] text-sky-200 mt-0.5 tabular-nums">
              Cartera: {formatoMoneda(resumenConteos.montoElegible)}
            </div>
          </div>

          <div className="bg-white/10 border border-white/10 rounded-2xl p-3.5">
            <div className="text-[10px] font-black uppercase tracking-wider text-blue-200">Trigger Google Sheets</div>
            <div className="text-sm font-black text-white mt-1 flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full ${
                  config.triggerActivoEnSheets ? 'bg-emerald-400' : config.webAppUrl ? 'bg-amber-400' : 'bg-slate-400'
                }`}
              />
              <span>
                {config.triggerActivoEnSheets
                  ? 'Trigger Activo'
                  : config.webAppUrl
                  ? 'Pendiente Sincronizar'
                  : 'Sin URL Web App'}
              </span>
            </div>
            <div className="text-[11px] text-sky-200 mt-0.5 truncate">
              {config.ultimaSincronizacionSheets
                ? `Sync: ${new Date(config.ultimaSincronizacionSheets).toLocaleDateString('es-DO')}`
                : 'Aún no sincronizado'}
            </div>
          </div>
        </div>
      </section>

      {sheetsStatusBanner && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-bold flex items-start gap-2.5 ${
            sheetsStatusBanner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : sheetsStatusBanner.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-blue-50 border-blue-200 text-blue-800'
          }`}
        >
          {sheetsStatusBanner.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{sheetsStatusBanner.text}</span>
        </div>
      )}

      {/* GRID PRINCIPAL: REGLAS + GOOGLE SHEETS AUTOMATION */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* PANEL 1: CALENDARIO QUINCENAL Y SERVICIO DE NOTIFICACIONES */}
        <section className="bg-white border border-slate-200/80 rounded-3xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <Calendar className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-black text-slate-900">Calendario Quincenal y Notificaciones</h4>
                <p className="text-[11px] text-slate-500">Reglas de corte, contenido del correo y alertas push</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1">
                1er corte mensual
              </label>
              <select
                value={config.primerDiaCorte}
                onChange={(e) => updateConfigLocal({ primerDiaCorte: Number(e.target.value) })}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800"
              >
                <option value={14}>Día 14</option>
                <option value={15}>Día 15 (Quincena)</option>
                <option value={16}>Día 16</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1">
                2do corte mensual
              </label>
              <select
                value={config.segundoDiaCorte}
                onChange={(e) =>
                  updateConfigLocal({
                    segundoDiaCorte: e.target.value === 'ultimo' ? 'ultimo' : Number(e.target.value)
                  })
                }
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800"
              >
                <option value="ultimo">Último día del mes (28–31)</option>
                <option value={30}>Día 30</option>
                <option value={28}>Día 28</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1 flex items-center gap-1">
                <Clock className="w-3 h-3 text-blue-600" />
                Hora de ejecución
              </label>
              <select
                value={config.horaEnvio}
                onChange={(e) => updateConfigLocal({ horaEnvio: e.target.value })}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-800"
              >
                <option value="07:00">07:00 AM</option>
                <option value="08:00">08:00 AM</option>
                <option value="09:00">09:00 AM</option>
                <option value="12:00">12:00 PM</option>
                <option value="18:00">06:00 PM</option>
                <option value="20:00">08:00 PM</option>
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <label className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-200/80 cursor-pointer">
              <div>
                <div className="text-xs font-bold text-slate-800">Solo enviar a clientes con deuda pendiente</div>
                <div className="text-[11px] text-slate-500">Evita enviar correos a clientes con saldo en RD$ 0.00</div>
              </div>
              <input
                type="checkbox"
                checked={config.soloConDeuda}
                onChange={(e) => updateConfigLocal({ soloConDeuda: e.target.checked })}
                className="w-4 h-4 accent-blue-600 rounded cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-200/80 cursor-pointer">
              <div>
                <div className="text-xs font-bold text-slate-800">Incluir últimos 4 movimientos en el correo</div>
                <div className="text-[11px] text-slate-500">Detalle de fiados y abonos recientes del cliente</div>
              </div>
              <input
                type="checkbox"
                checked={config.incluirUltimosMovimientos}
                onChange={(e) => updateConfigLocal({ incluirUltimosMovimientos: e.target.checked })}
                className="w-4 h-4 accent-blue-600 rounded cursor-pointer"
              />
            </label>
          </div>

          <div className="space-y-2.5 pt-1">
            <div>
              <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1">
                Asunto del correo
              </label>
              <input
                type="text"
                value={config.asuntoPersonalizado}
                onChange={(e) => updateConfigLocal({ asuntoPersonalizado: e.target.value })}
                placeholder="Estado de Cuenta Quincenal - {colmado}"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:border-blue-600 focus:outline-hidden"
              />
              <p className="text-[10px] text-slate-400 mt-1">
                Variables disponibles: <code>{'{colmado}'}</code>, <code>{'{cliente}'}</code>, <code>{'{quincena}'}</code>
              </p>
            </div>

            <div>
              <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1">
                Mensaje de cobro / pie del correo
              </label>
              <textarea
                rows={2}
                value={config.mensajePersonalizado}
                onChange={(e) => updateConfigLocal({ mensajePersonalizado: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-hidden resize-none"
              />
            </div>
          </div>

          {/* INTEGRACIÓN CON SERVICIO DE NOTIFICACIONES */}
          <div className="border-t border-slate-100 pt-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5 text-rose-500" />
                Servicio de Notificaciones (Push & Centro de Alertas)
              </span>
              <button
                type="button"
                onClick={handleProbarNotificacionServicio}
                className="text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
              >
                Probar alerta
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <label className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.notificarPushAlProgramar}
                  onChange={(e) => updateConfigLocal({ notificarPushAlProgramar: e.target.checked })}
                  className="accent-blue-600"
                />
                <span>Al programar / sincronizar</span>
              </label>
              <label className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.notificarPushEnCorte}
                  onChange={(e) => updateConfigLocal({ notificarPushEnCorte: e.target.checked })}
                  className="accent-blue-600"
                />
                <span>Aviso en día de corte</span>
              </label>
              <label className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.notificarPushAlEnviar}
                  onChange={(e) => updateConfigLocal({ notificarPushAlEnviar: e.target.checked })}
                  className="accent-blue-600"
                />
                <span>Resumen tras envíos</span>
              </label>
            </div>
          </div>
        </section>

        {/* PANEL 2: AUTOMATIZACIÓN EN GOOGLE SHEETS (APPS SCRIPT) + ENVÍO DIRECTO */}
        <section className="bg-white border border-slate-200/80 rounded-3xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-black text-slate-900">Automatización Google Sheets (Apps Script)</h4>
                <p className="text-[11px] text-slate-500">Trigger en la nube cada quincena aunque la app esté cerrada</p>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
              URL de Web App de Google Apps Script (/exec)
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                value={config.webAppUrl}
                onChange={(e) => updateConfigLocal({ webAppUrl: e.target.value })}
                placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                className="flex-1 px-3.5 py-2.5 rounded-xl border-2 border-slate-200 bg-slate-50 focus:bg-white focus:border-emerald-600 focus:outline-hidden text-xs font-mono text-slate-800"
              />
              <button
                type="button"
                onClick={handleProbarConexionSheets}
                disabled={testingSheets}
                className="px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold border border-slate-200 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${testingSheets ? 'animate-spin' : ''}`} />
                <span>{testingSheets ? 'Probando...' : 'Probar'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleGuardarYSincronizar}
              disabled={syncingSheets}
              className="py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center justify-center gap-2 shadow-sm transition active:scale-95 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{syncingSheets ? 'Sincronizando...' : 'Guardar y Sincronizar Trigger'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                vibrate(10);
                exportarCsvParaGoogleSheets(clientes, historial, config);
                showToast('CSV Exportado', 'Archivo listo para importar en Google Sheets', 'success');
              }}
              className="py-3 px-4 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <Download className="w-4 h-4 text-emerald-600" />
              <span>Exportar CSV para Sheets</span>
            </button>
          </div>

          {/* CÓDIGO APPS SCRIPT PARA INSTALAR TRIGGER */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-black text-slate-800">
                <Code2 className="w-4 h-4 text-emerald-600" />
                <span>Script de Automatización Quincenal (.gs)</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopiarCodigo}
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                >
                  {copiedCode ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedCode ? 'Copiado' : 'Copiar .gs'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowAppsScriptCode((v) => !v)}
                  className="text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
                >
                  {showAppsScriptCode ? 'Ocultar' : 'Ver instrucciones'}
                </button>
              </div>
            </div>

            {showAppsScriptCode && (
              <div className="mt-3 space-y-2">
                <ol className="text-[11px] text-slate-600 space-y-1 list-decimal list-inside leading-relaxed">
                  <li>En tu hoja de Google Sheets abre <strong>Extensiones &gt; Apps Script</strong>.</li>
                  <li>Pega el script copiado y presiona <strong>Implementar &gt; Nueva implementación &gt; Aplicación web</strong> (Acceso: <em>Cualquier persona</em>).</li>
                  <li>Pega la URL <code>/exec</code> arriba y pulsa <strong>Guardar y Sincronizar Trigger</strong>: Google creará el activador automático y las hojas <code>Clientes_Reportes_Email</code> e <code>Historial_Envios_Email</code>.</li>
                </ol>
                <pre className="bg-slate-900 text-slate-100 p-3 rounded-xl text-[10px] font-mono overflow-x-auto max-h-44">
                  {codigoAppsScript}
                </pre>
              </div>
            )}
          </div>

          {/* ENVÍO MANUAL INMEDIATO (SHEETS O GMAIL DIRECTO) */}
          <div className="border-t border-slate-100 pt-3.5 space-y-2.5">
            <div className="text-[11px] font-black uppercase tracking-wider text-slate-600">
              Ejecución manual inmediata ({resumenConteos.elegibles} cliente(s) elegible(s))
            </div>

            {confirmCanal ? (
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 space-y-2.5">
                <div className="flex items-start gap-2 text-xs text-amber-950 font-bold">
                  <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    ¿Confirmas enviar estados de cuenta por{' '}
                    <strong>{confirmCanal === 'sheets' ? 'Google Sheets (Apps Script)' : 'Gmail Directo'}</strong> a{' '}
                    <strong>{resumenConteos.elegibles} cliente(s)</strong> (total {formatoMoneda(resumenConteos.montoElegible)})?
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={sendingNow}
                    onClick={() => setConfirmCanal(null)}
                    className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={sendingNow}
                    onClick={handleConfirmarEnvio}
                    className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{sendingNow ? 'Enviando...' : 'Confirmar y Enviar'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={!config.webAppUrl.trim() || resumenConteos.elegibles === 0}
                  onClick={() => {
                    vibrate(10);
                    setConfirmCanal('sheets');
                  }}
                  className="py-2.5 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Enviar ahora vía Sheets</span>
                </button>

                {gmailToken ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={resumenConteos.elegibles === 0}
                      onClick={() => {
                        vibrate(10);
                        setConfirmCanal('gmail');
                      }}
                      className="flex-1 py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-40"
                      title={`Enviar desde ${gmailUser?.email || 'Gmail'}`}
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Enviar vía Gmail</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => gmailLogout()}
                      className="w-9 h-9 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-500 flex items-center justify-center shrink-0 cursor-pointer"
                      title="Cerrar sesión Google"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={loadingGmailLogin}
                    onClick={handleGmailLogin}
                    className="gsi-material-button py-2 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <Mail className="w-3.5 h-3.5 text-red-500" />
                    <span>{loadingGmailLogin ? 'Conectando...' : 'Conectar Gmail (Alternativo)'}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* PANEL 3: DIRECTORIO DE CORREOS DE CLIENTES */}
      <section className="bg-white border border-slate-200/80 rounded-3xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-black text-slate-900">Correos Electrónicos de Clientes</h4>
              <p className="text-[11px] text-slate-500">
                Registra o actualiza el correo de cada cliente y controla quién participa en el envío automático quincenal.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['todos', `Todos (${resumenConteos.total})`],
                ['con_correo', `Con correo (${resumenConteos.conCorreo})`],
                ['sin_correo', `Sin correo (${resumenConteos.total - resumenConteos.conCorreo})`],
                ['con_deuda', 'Con deuda']
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFiltroClientes(key)}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition cursor-pointer ${
                  filtroClientes === key
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar cliente por nombre, apodo, teléfono o correo..."
            className="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-600 focus:outline-hidden text-xs font-medium text-slate-800"
          />
        </div>

        <div className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto pr-1">
          {clientesFiltrados.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              No hay clientes que coincidan con el filtro seleccionado.
            </div>
          ) : (
            clientesFiltrados.map((c) => {
              const draftVal = emailDrafts[c.id] !== undefined ? emailDrafts[c.id] : c.email;
              const isDirty = emailDrafts[c.id] !== undefined && emailDrafts[c.id].trim().toLowerCase() !== c.email.toLowerCase();
              const excluido = (config.clientesExcluidosIds || []).includes(c.id);

              return (
                <div
                  key={c.id}
                  className="py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-black text-slate-900">{c.nombre}</span>
                      {c.apodo && <span className="text-[11px] text-slate-500">({c.apodo})</span>}
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full tabular-nums ${
                          c.saldo > 0 ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}
                      >
                        Saldo: {formatoMoneda(c.saldo)}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Tel: {c.telefono} · Corte: días {c.diasPago}
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 lg:w-[440px] shrink-0">
                    <div className="flex-1 flex items-center gap-1.5">
                      <input
                        type="email"
                        value={draftVal}
                        onChange={(e) => setEmailDrafts((prev) => ({ ...prev, [c.id]: e.target.value }))}
                        placeholder="cliente@correo.com"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-600 focus:outline-hidden text-xs font-medium text-slate-800"
                      />
                      {isDirty && (
                        <button
                          type="button"
                          disabled={savingEmailId === c.id}
                          onClick={() => handleGuardarEmailCliente(c.id, c.email)}
                          className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold shrink-0 cursor-pointer disabled:opacity-50"
                        >
                          {savingEmailId === c.id ? '...' : 'Guardar'}
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={!c.tieneEmail}
                      onClick={() => handleToggleExclusionCliente(c.id)}
                      className={`px-2.5 py-2 rounded-xl text-[11px] font-bold border transition shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        !c.tieneEmail
                          ? 'bg-slate-100 text-slate-400 border-slate-200'
                          : excluido
                          ? 'bg-amber-50 text-amber-700 border-amber-200'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}
                      title={
                        !c.tieneEmail
                          ? 'Registra primero un correo válido'
                          : excluido
                          ? 'Excluido del envío automático (clic para incluir)'
                          : 'Incluido en el envío quincenal automático'
                      }
                    >
                      {!c.tieneEmail ? 'Sin correo' : excluido ? 'Omitido' : 'Auto ON'}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* PANEL 4: HISTORIAL DE EJECUCIONES */}
      <section className="bg-white border border-slate-200/80 rounded-3xl p-5 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-black text-slate-900">Historial de Envíos Quincenales a Clientes</h4>
          <span className="text-[11px] font-bold text-slate-500">
            {(config.historialEjecuciones || []).length} registro(s)
          </span>
        </div>

        {(config.historialEjecuciones || []).length === 0 ? (
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-500 text-center">
            Aún no se han ejecutado envíos automáticos o manuales a clientes desde este dispositivo.
          </div>
        ) : (
          <div className="space-y-2">
            {config.historialEjecuciones.map((item) => (
              <div
                key={item.id}
                className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div>
                  <div className="font-bold text-slate-900">
                    {item.quincenaNombre}{' '}
                    <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 ml-1">
                      {item.canal}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {new Date(item.fecha).toLocaleString('es-DO')} · {item.resumen}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-black text-slate-900 tabular-nums">{formatoMoneda(item.montoTotal)}</div>
                  <div className="text-[10px] font-bold text-emerald-700">
                    {item.enviados} enviado(s) · {item.fallidos} error(es)
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
