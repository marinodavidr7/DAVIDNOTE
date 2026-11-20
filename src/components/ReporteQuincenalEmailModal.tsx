import React, { useState, useEffect, useMemo } from 'react';
import {
  Mail,
  X,
  Send,
  Calendar,
  CheckCircle2,
  AlertCircle,
  LogOut,
  Save,
  Clock,
  RefreshCw,
  ShieldAlert
} from 'lucide-react';
import { User } from 'firebase/auth';
import { ClienteCalculado, DatosColmado, Movimiento } from '../types';
import { formatoMoneda } from '../utils/paymentCycle';
import {
  ConfigReporteQuincenal,
  getConfigReporteQuincenal,
  saveConfigReporteQuincenal,
  obtenerQuincenaParaReporte,
  generarResumenReporteQuincenal,
  enviarReporteQuincenalGmail,
  initGmailAuth,
  gmailGoogleSignIn,
  getGmailAccessToken,
  getGmailCurrentUser,
  gmailLogout
} from '../services/gmailReportService';

export interface ReporteQuincenalEmailModalProps {
  isOpen: boolean;
  onClose: () => void;
  clientes: ClienteCalculado[];
  historial: Movimiento[];
  datosColmado: DatosColmado;
  initialPeriodType?: 'actual' | 'anterior';
  showToast?: (titulo: string, msj: string, tipo?: 'success' | 'error' | 'info' | 'warning') => void;
  vibrate?: (ms?: number) => void;
}

export const ReporteQuincenalEmailModal: React.FC<ReporteQuincenalEmailModalProps> = ({
  isOpen,
  onClose,
  clientes,
  historial,
  datosColmado,
  initialPeriodType = 'actual',
  showToast = () => {},
  vibrate = () => {}
}) => {
  const [config, setConfig] = useState<ConfigReporteQuincenal>(() => getConfigReporteQuincenal());
  const [tipoPeriodo, setTipoPeriodo] = useState<'actual' | 'anterior'>(initialPeriodType);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [loadingLogin, setLoadingLogin] = useState(false);
  const [sending, setSending] = useState(false);
  const [confirmSend, setConfirmSend] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [resultBanner, setResultBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setConfig(getConfigReporteQuincenal());
    setTipoPeriodo(initialPeriodType);
    setConfirmSend(false);
    setResultBanner(null);

    const unsubscribe = initGmailAuth(
      (u, t) => {
        setUser(u);
        setToken(t);
        setNeedsAuth(false);
        setConfig((prev) =>
          !prev.correoDestino && u?.email ? { ...prev, correoDestino: u.email } : prev
        );
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
      }
    );

    void getGmailAccessToken().then((t) => {
      if (t) {
        const current = getGmailCurrentUser();
        setToken(t);
        setUser(current);
        setNeedsAuth(false);
        if (current?.email) {
          setConfig((prev) => (!prev.correoDestino ? { ...prev, correoDestino: current.email || '' } : prev));
        }
      }
    });

    return () => unsubscribe();
  }, [isOpen, initialPeriodType]);

  const periodo = useMemo(() => obtenerQuincenaParaReporte(tipoPeriodo), [tipoPeriodo]);

  const resumen = useMemo(
    () => generarResumenReporteQuincenal(clientes, historial, periodo, datosColmado),
    [clientes, historial, periodo, datosColmado]
  );

  if (!isOpen) return null;

  const handleLogin = async () => {
    vibrate(10);
    setLoadingLogin(true);
    setResultBanner(null);
    try {
      const res = await gmailGoogleSignIn();
      if (res) {
        setUser(res.user);
        setToken(res.accessToken);
        setNeedsAuth(false);
        if (!config.correoDestino && res.user?.email) {
          const next = saveConfigReporteQuincenal({ ...config, correoDestino: res.user.email });
          setConfig(next);
        }
        showToast('Gmail conectado', 'Cuenta de Google lista para enviar reportes', 'success');
      }
    } catch (err: any) {
      setResultBanner({
        type: 'error',
        text: err?.message || 'No se pudo completar el inicio de sesión con Google.'
      });
    } finally {
      setLoadingLogin(false);
    }
  };

  const handleLogout = async () => {
    vibrate(10);
    await gmailLogout();
    setUser(null);
    setToken(null);
    setNeedsAuth(true);
    setConfirmSend(false);
  };

  const handleSavePrefs = () => {
    vibrate(10);
    const updated = saveConfigReporteQuincenal(config);
    setConfig(updated);
    setSavedNotice(true);
    showToast('Preferencias guardadas', 'Configuración de reportes quincenales actualizada', 'success');
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleConfirmSend = async () => {
    if (!token) {
      setNeedsAuth(true);
      setConfirmSend(false);
      return;
    }
    vibrate(15);
    setSending(true);
    setResultBanner(null);
    try {
      await enviarReporteQuincenalGmail({
        accessToken: token,
        correoDestino: config.correoDestino,
        resumen,
        incluirTopDeudores: config.incluirTopDeudores,
        incluirAlertasMora: config.incluirAlertasMora,
        incluirMovimientosDetalle: config.incluirMovimientosDetalle
      });
      setConfig(getConfigReporteQuincenal());
      setConfirmSend(false);
      setResultBanner({
        type: 'success',
        text: `Reporte de ${resumen.periodo.nombre} enviado correctamente a ${config.correoDestino}.`
      });
      showToast('Reporte enviado', `Enviado por Gmail a ${config.correoDestino}`, 'success');
    } catch (err: any) {
      const msg = err?.message || 'Error al enviar el reporte por correo.';
      setResultBanner({ type: 'error', text: msg });
      if (msg.toLowerCase().includes('expiró') || msg.toLowerCase().includes('sesión')) {
        setNeedsAuth(true);
        setToken(null);
      }
      showToast('Error al enviar', msg, 'error');
    } finally {
      setSending(false);
    }
  };

  const correoValido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(config.correoDestino.trim());

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-700 via-indigo-700 to-blue-800 p-5 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              <Mail className="w-6 h-6 text-yellow-300" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-black leading-tight truncate">
                Reportes Quincenales por Correo
              </h3>
              <p className="text-xs text-blue-100 truncate">
                Envío directo por Gmail · Cierres del 1 al 15 y del 16 al fin de mes
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              vibrate(10);
              onClose();
            }}
            className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition cursor-pointer shrink-0"
            aria-label="Cerrar ventana"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-slate-800">
          {resultBanner && (
            <div
              className={`p-3.5 rounded-2xl border text-xs flex items-start gap-2.5 ${
                resultBanner.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              {resultBanner.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              )}
              <span className="font-semibold leading-relaxed">{resultBanner.text}</span>
            </div>
          )}

          {/* Conexión con Google / Gmail */}
          <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black uppercase tracking-wider text-slate-500">
                Cuenta de Gmail emisora
              </span>
              {!needsAuth && token ? (
                <span className="text-[11px] font-bold text-emerald-700">Conectado</span>
              ) : (
                <span className="text-[11px] font-bold text-amber-700">Requiere inicio de sesión</span>
              )}
            </div>

            {needsAuth || !token ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <p className="text-xs text-slate-600 leading-relaxed">
                  Conecta tu cuenta de Google para autorizar el envío de reportes quincenales desde Gmail con tu permiso.
                </p>
                <button
                  type="button"
                  onClick={handleLogin}
                  disabled={loadingLogin}
                  className="gsi-material-button shrink-0 shadow-sm cursor-pointer disabled:opacity-60"
                >
                  <div className="gsi-material-button-state"></div>
                  <div className="gsi-material-button-content-wrapper">
                    <div className="gsi-material-button-icon">
                      <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" style={{ display: 'block' }}>
                        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
                        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
                        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
                        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
                        <path fill="none" d="M0 0h48v48H0z"></path>
                      </svg>
                    </div>
                    <span className="gsi-material-button-contents">
                      {loadingLogin ? 'Conectando...' : 'Sign in with Google'}
                    </span>
                  </div>
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 bg-white p-3 rounded-xl border border-slate-200">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 font-black text-sm flex items-center justify-center shrink-0">
                    {(user?.displayName || user?.email || 'G').charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0 text-xs">
                    <div className="font-bold text-slate-900 truncate">{user?.displayName || 'Cuenta Google'}</div>
                    <div className="text-slate-500 truncate">{user?.email || 'Sesión activa'}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Desconectar</span>
                </button>
              </div>
            )}
          </div>

          {/* Configuración de Destinatario y Recordatorio Quincenal */}
          <div className="p-4 rounded-2xl border border-slate-200 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                  Correo destinatario del reporte
                </label>
                <input
                  type="email"
                  value={config.correoDestino}
                  onChange={(e) => setConfig((prev) => ({ ...prev, correoDestino: e.target.value }))}
                  placeholder="tucorreo@gmail.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-medium text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-blue-600" />
                  Quincena a reportar
                </label>
                <select
                  value={tipoPeriodo}
                  onChange={(e) => {
                    vibrate(8);
                    setTipoPeriodo(e.target.value as 'actual' | 'anterior');
                    setConfirmSend(false);
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                >
                  <option value="actual">Quincena Actual ({obtenerQuincenaParaReporte('actual').rangoTexto})</option>
                  <option value="anterior">Quincena Anterior Cerrada ({obtenerQuincenaParaReporte('anterior').rangoTexto})</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 border-t border-slate-100">
              <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.habilitado}
                  onChange={(e) => setConfig((prev) => ({ ...prev, habilitado: e.target.checked }))}
                  className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                />
                <span>Recordar automáticamente en cada cierre quincenal (días 15 y fin de mes)</span>
              </label>

              <button
                type="button"
                onClick={handleSavePrefs}
                className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer shrink-0"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savedNotice ? '¡Guardado!' : 'Guardar Preferencias'}</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-4 text-xs text-slate-600 pt-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.incluirTopDeudores}
                  onChange={(e) => setConfig((prev) => ({ ...prev, incluirTopDeudores: e.target.checked }))}
                  className="w-4 h-4 rounded text-blue-600"
                />
                <span>Incluir Top Deudores</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.incluirAlertasMora}
                  onChange={(e) => setConfig((prev) => ({ ...prev, incluirAlertasMora: e.target.checked }))}
                  className="w-4 h-4 rounded text-blue-600"
                />
                <span>Incluir Alertas de Cobro</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={config.incluirMovimientosDetalle}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, incluirMovimientosDetalle: e.target.checked }))
                  }
                  className="w-4 h-4 rounded text-blue-600"
                />
                <span>Incluir Movimientos de la Quincena</span>
              </label>
            </div>
          </div>

          {/* Vista previa del resumen quincenal */}
          <div className="p-4 rounded-2xl border border-blue-200/80 bg-blue-50/40 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-black text-blue-950">{resumen.periodo.nombre}</div>
              <div className="text-[11px] font-semibold text-blue-700">{resumen.periodo.rangoTexto}</div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="bg-white p-3 rounded-xl border border-slate-200/80">
                <div className="text-[10px] font-bold uppercase text-rose-600">Fiados</div>
                <div className="text-sm font-black text-slate-900 tabular-nums mt-0.5">
                  {formatoMoneda(resumen.totalFiado)}
                </div>
                <div className="text-[10px] text-slate-400">{resumen.cantidadFiados} ops</div>
              </div>
              <div className="bg-white p-3 rounded-xl border border-slate-200/80">
                <div className="text-[10px] font-bold uppercase text-emerald-600">Abonos</div>
                <div className="text-sm font-black text-emerald-700 tabular-nums mt-0.5">
                  {formatoMoneda(resumen.totalAbonado)}
                </div>
                <div className="text-[10px] text-slate-400">{resumen.cantidadAbonos} pagos</div>
              </div>
              <div className="bg-white p-3 rounded-xl border border-slate-200/80">
                <div className="text-[10px] font-bold uppercase text-slate-500">Flujo Neto</div>
                <div
                  className={`text-sm font-black tabular-nums mt-0.5 ${
                    resumen.balanceNeto >= 0 ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {resumen.balanceNeto >= 0 ? '+' : ''}
                  {formatoMoneda(resumen.balanceNeto)}
                </div>
                <div className="text-[10px] text-slate-400">Abonos - Fiados</div>
              </div>
              <div className="bg-white p-3 rounded-xl border border-slate-200/80">
                <div className="text-[10px] font-bold uppercase text-blue-600">Cartera Actual</div>
                <div className="text-sm font-black text-blue-800 tabular-nums mt-0.5">
                  {formatoMoneda(resumen.carteraPendienteTotal)}
                </div>
                <div className="text-[10px] text-slate-400">{resumen.clientesConDeuda} deudor(es)</div>
              </div>
            </div>
          </div>

          {/* Confirmación explícita antes de enviar por Gmail */}
          {confirmSend ? (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 space-y-3">
              <div className="flex items-start gap-2.5 text-xs text-amber-950">
                <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-black">Confirmar envío de correo por Gmail</div>
                  <p className="leading-relaxed">
                    ¿Deseas enviar el reporte de <strong>{resumen.periodo.nombre}</strong> a{' '}
                    <strong>{config.correoDestino}</strong> desde tu cuenta de Gmail ({user?.email || 'conectada'})?
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmSend(false)}
                  disabled={sending}
                  className="flex-1 py-2.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void handleConfirmSend();
                  }}
                  disabled={sending}
                  className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
                >
                  {sending ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  <span>{sending ? 'Enviando correo...' : 'Confirmar y Enviar'}</span>
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              disabled={!token || !correoValido || sending}
              onClick={() => {
                vibrate(10);
                setConfirmSend(true);
              }}
              className="w-full min-h-[46px] py-3 px-4 rounded-2xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white text-xs font-black flex items-center justify-center gap-2 shadow-sm transition cursor-pointer disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span>
                {!token
                  ? 'Inicia sesión con Google para enviar'
                  : !correoValido
                  ? 'Ingresa un correo destinatario válido'
                  : 'Enviar Reporte Quincenal por Gmail'}
              </span>
            </button>
          )}

          {/* Historial de envíos */}
          {config.historialEnvios.length > 0 && (
            <div className="space-y-2 pt-1">
              <div className="text-[11px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                <span>Historial reciente de reportes enviados</span>
              </div>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-2xl overflow-hidden">
                {config.historialEnvios.slice(0, 5).map((h) => (
                  <div key={h.id} className="p-3 bg-white flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-bold text-slate-800 truncate">{h.quincenaNombre}</div>
                      <div className="text-[11px] text-slate-500 truncate">
                        Para: {h.correoDestino} · {new Date(h.fechaEnvio).toLocaleDateString('es-DO')}
                      </div>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <div className="font-bold text-emerald-700">{formatoMoneda(h.totalAbonado)} abonado</div>
                      <div className="text-[10px] text-slate-400">Cartera: {formatoMoneda(h.carteraPendiente)}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
