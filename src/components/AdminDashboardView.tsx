import React, { useState, useMemo, useEffect, Suspense, lazy } from 'react';
import {
  Menu,
  Wifi,
  Database,
  ChevronRight,
  X,
  Clock,
  DollarSign,
  Users,
  ShoppingBag,
  ArrowDownLeft,
  Calendar,
  BarChart3,
  Bell,
  Phone,
  FileText,
  Store,
  MapPin,
  PlusCircle,
  Shield,
  Printer,
  Download,
  QrCode,
  Edit2,
  Home,
  Zap,
  CheckCircle,
  Mail
} from 'lucide-react';
import { store } from '../services/storeService';
import { timeSyncService } from '../services/timeSyncService';
import { evaluarRecordatorioQuincenal } from '../utils/quincenalReportMeta';
import {
  ClienteCalculado,
  Movimiento,
  DatosColmado,
  generarNumeroCuentaCliente
} from '../types';
import { formatoMoneda, esDiaDePagoHoy, clienteAbonoHoy, clienteAbonoEstaSemana, obtenerFechaLocalIso } from '../utils/paymentCycle';
import { NotificationBellButton } from './NotificationBellButton';
import { NotificationPermissionBanner } from './NotificationPermissionBanner';
import { WhatsAppIconButton } from './WhatsAppButton';

const TopDebtorsChart = lazy(() => import('./TopDebtorsChart').then(m => ({ default: m.TopDebtorsChart })));
import { ClientSearchScanner } from './ClientSearchScanner';
import { DateRangePicker, DateRange } from './DateRangePicker';

export type AdminTab = 'inicio' | 'clientes' | 'historial' | 'auditoria';

export interface AdminDashboardViewProps {
  adminTab: AdminTab;
  setAdminTab: (tab: AdminTab) => void;
  setDrawerOpen: (open: boolean) => void;
  datosColmado: DatosColmado;
  adminTotalCobrar: number;
  adminClientes: ClienteCalculado[];
  adminPendientesPago: number;
  adminAlDiaPago: number;
  adminHoyFiados: number;
  adminHoyAbonos: number;
  adminHistorial: Movimiento[];
  dismissDemoBanner: boolean;
  setDismissDemoBanner: (val: boolean) => void;
  isClockSkewed: boolean;
  diaHoyNumero: number;
  clientesCobroHoyConDeuda: ClienteCalculado[];
  openClientDetail: (cliente: ClienteCalculado) => void;
  onOpenWhatsAppModal: (cliente: ClienteCalculado) => void;
  onOpenNfcModal: (cliente: ClienteCalculado) => void;
  onOpenQrModal: (cliente: ClienteCalculado) => void;
  onOpenDevMovementModal: (clienteId?: number) => void;
  onOpenColmadoSettings: () => void;
  onOpenSheetsConfig: () => void;
  onOpenNotificationModal: () => void;
  onOpenQuincenalEmailModal?: (period?: 'actual' | 'anterior') => void;
  setActiveReceipt: (mov: Movimiento) => void;
  onEditMovimiento?: (mov: Movimiento) => void;
  setCurrentView: (view: any) => void;
  showToast: (titulo: string, msj: string, tipo?: 'success' | 'error' | 'info' | 'warning') => void;
  vibrate: (ms?: number) => void;
}

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  adminTab,
  setAdminTab,
  setDrawerOpen,
  datosColmado,
  adminTotalCobrar,
  adminClientes,
  adminPendientesPago,
  adminAlDiaPago,
  adminHoyFiados,
  adminHoyAbonos,
  adminHistorial,
  dismissDemoBanner,
  setDismissDemoBanner,
  isClockSkewed,
  diaHoyNumero,
  clientesCobroHoyConDeuda,
  openClientDetail,
  onOpenWhatsAppModal,
  onOpenNfcModal,
  onOpenQrModal,
  onOpenDevMovementModal,
  onOpenColmadoSettings,
  onOpenSheetsConfig,
  onOpenNotificationModal,
  onOpenQuincenalEmailModal,
  setActiveReceipt,
  onEditMovimiento,
  setCurrentView,
  showToast,
  vibrate
}) => {
  // Clientes Tab State
  const [clienteSearch, setClienteSearch] = useState('');
  const [clienteSearchModo, setClienteSearchModo] = useState<'nombre' | 'qr' | 'nfc'>('nombre');
  const [filtroCliente, setFiltroCliente] = useState<'todos' | 'deuda' | 'aldia'>('todos');

  // Historial Tab State
  const [adminHistorialFiltro, setAdminHistorialFiltro] = useState<'todos' | 'Fiado' | 'Abono'>('todos');
  const [adminDateRange, setAdminDateRange] = useState<DateRange>({ startDate: '', endDate: '' });

  // Banner recordatorio de reporte quincenal
  const [dismissQuincenalBanner, setDismissQuincenalBanner] = useState(false);
  const [recordatorioQuincenal, setRecordatorioQuincenal] = useState(() => evaluarRecordatorioQuincenal());

  useEffect(() => {
    const refresh = () => setRecordatorioQuincenal(evaluarRecordatorioQuincenal());
    window.addEventListener('colmado_reporte_quincenal_updated', refresh);
    return () => window.removeEventListener('colmado_reporte_quincenal_updated', refresh);
  }, []);

  const filteredClientes = useMemo(() => {
    let list = adminClientes;
    if (filtroCliente === 'deuda') list = list.filter(c => c.saldo > 0);
    if (filtroCliente === 'aldia') list = list.filter(c => c.saldo <= 0);
    if (clienteSearch.trim()) {
      const q = clienteSearch.toLowerCase().trim();
      list = list.filter(
        c =>
          c.nombre.toLowerCase().includes(q) ||
          (c.apodo && c.apodo.toLowerCase().includes(q)) ||
          c.telefono.includes(q) ||
          (c.codigoQR && c.codigoQR.toLowerCase().includes(q)) ||
          (c.nfcUid && c.nfcUid.toLowerCase().includes(q))
      );
    }
    return list;
  }, [adminClientes, filtroCliente, clienteSearch]);

  const filteredAdminHistorial = useMemo(() => {
    return adminHistorial.filter(m => {
      if (adminHistorialFiltro !== 'todos' && m.tipo !== adminHistorialFiltro) {
        return false;
      }
      const mDate = obtenerFechaLocalIso(m.fechaHora) || (m.fechaTexto || '').slice(0, 10);
      if (adminDateRange.startDate && mDate && mDate < adminDateRange.startDate) {
        return false;
      }
      if (adminDateRange.endDate && mDate && mDate > adminDateRange.endDate) {
        return false;
      }
      return true;
    });
  }, [adminHistorial, adminHistorialFiltro, adminDateRange]);

  return (
    <>
      {/* Header móvil FIXED */}
      <header className="lg:hidden fixed top-0 left-0 right-0 z-40 flex justify-between items-center bg-blue-700 text-white p-4 pt-[calc(1.25rem+env(safe-area-inset-top))] shadow-md">
        <div className="flex items-center gap-3 min-w-0 flex-1 pr-2">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="w-10 h-10 rounded-xl bg-white/20 hover:bg-white/30 flex items-center justify-center transition active:scale-95 shrink-0 cursor-pointer"
            aria-label="Abrir menú"
          >
            <Menu className="w-5 h-5 text-white" />
          </button>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-black leading-tight text-white truncate">{datosColmado.nombre}</h2>
            <p className="text-[10px] text-blue-200 truncate">
              {adminTab === 'inicio'
                ? datosColmado.slogan
                : adminTab === 'clientes'
                ? 'Directorio de Clientes'
                : 'Historial General'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <NotificationBellButton
            rol="admin"
            onClick={() => {
              vibrate();
              onOpenNotificationModal();
            }}
            className="w-10 h-10 rounded-xl bg-white/20 hover:bg-white/30 text-white border border-white/20"
          />
        </div>
      </header>

      <main className="flex-1 w-full px-0 lg:px-8 xl:px-10 pt-[calc(4.75rem+env(safe-area-inset-top))] lg:pt-6 pb-40 lg:pb-24 lg:overflow-y-auto lg:overscroll-contain lg:h-screen main-content-scroll">
        {/* TAB INICIO */}
        {adminTab === 'inicio' && (
          <div className="space-y-5">
            <div className="px-3 sm:px-4 lg:px-0 space-y-5">
              {/* Header Desktop y Tablet (≥ 768px) */}
              <div className="hidden lg:flex justify-between items-center mb-6 pb-4 border-b border-slate-200">
                <div>
                  <h1 className="text-2xl font-black text-slate-900 tracking-tight">{datosColmado.nombre}</h1>
                  <p className="text-xs text-slate-500 font-medium">{datosColmado.slogan} · Panel de Control</p>
                </div>
                <div className="flex items-center gap-3">
                  <NotificationBellButton
                    rol="admin"
                    onClick={() => {
                      vibrate();
                      onOpenNotificationModal();
                    }}
                    className="w-10 h-10 rounded-2xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 shadow-2xs"
                  />
                  <div className="flex items-center gap-2.5 bg-white px-3.5 py-1.5 rounded-2xl border border-slate-200 shadow-2xs hover:border-slate-300 transition">
                    <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white font-black text-xs flex items-center justify-center shadow-xs">
                      {datosColmado.nombre.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-900 leading-tight">Colmadero</div>
                      <div className="text-[10px] text-emerald-600 font-bold flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                        <span>En Línea</span>
                        <span className="text-slate-300">·</span>
                        <span className="inline-flex items-center gap-1 text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full font-extrabold text-[10px] border border-blue-200/80">
                          <Wifi className="w-2.5 h-2.5 text-blue-600" />
                          NFC Activo
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Banner Google Sheet (exclusivo para Desarrollador) */}
              {store.isDeveloperSession() && !store.isGoogleSheetConnected() && !dismissDemoBanner && (
                <div
                  onClick={() => {
                    vibrate();
                    onOpenSheetsConfig();
                  }}
                  className="bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/40 rounded-2xl p-3 flex items-center justify-between text-amber-900 text-xs cursor-pointer transition backdrop-blur-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0 pr-2">
                    <Database className="w-4 h-4 text-amber-600 shrink-0" />
                    <span className="font-semibold text-[11px] text-amber-900 truncate sm:whitespace-normal">
                      Viendo datos locales. Toca aquí para sincronizar tu Google Sheet.
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <ChevronRight className="w-4 h-4 text-amber-700" />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDismissDemoBanner(true);
                        try {
                          localStorage.setItem('colmado_dismiss_demo_banner', 'true');
                        } catch {}
                      }}
                      className="w-6 h-6 rounded-full hover:bg-amber-200/50 flex items-center justify-center text-amber-800 transition"
                      title="Cerrar aviso"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* Banner de Permiso de Notificaciones */}
              <NotificationPermissionBanner rol="admin" />

              {/* Aviso si el reloj está desfasado */}
              {isClockSkewed && (
                <div className="bg-amber-50 border border-amber-200/80 rounded-2xl p-3 flex items-center justify-between text-amber-900 text-xs shadow-2xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                    <div>
                      <span className="font-bold block text-[11px] text-amber-900">
                        Hora del dispositivo desfasada ({timeSyncService.getOffsetMinutes() > 0 ? `+${timeSyncService.getOffsetMinutes()}` : timeSyncService.getOffsetMinutes()} min)
                      </span>
                      <span className="text-[10px] text-amber-700">
                        Tus fiados y abonos se guardan con la hora oficial de República Dominicana.
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => timeSyncService.resetOffset()}
                    className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg text-[11px] transition-colors shrink-0 ml-2"
                  >
                    Restablecer
                  </button>
                </div>
              )}

              {/* Recordatorio de Reporte Quincenal por Correo */}
              {recordatorioQuincenal.pendiente && !dismissQuincenalBanner && onOpenQuincenalEmailModal && (
                <div className="bg-blue-50 border border-blue-200 rounded-2xl p-3 sm:p-3.5 flex items-center justify-between gap-3 text-blue-950 text-xs shadow-2xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                      <Mail className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <span className="font-bold block text-xs text-blue-950 truncate">
                        Cierre quincenal listo para enviar por correo
                      </span>
                      <span className="text-[11px] text-blue-800 block truncate">
                        {recordatorioQuincenal.motivo} ({recordatorioQuincenal.periodo.nombre})
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        vibrate(10);
                        onOpenQuincenalEmailModal(recordatorioQuincenal.tipoSugerido);
                      }}
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-[11px] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Revisar y Enviar
                    </button>
                    <button
                      type="button"
                      onClick={() => setDismissQuincenalBanner(true)}
                      className="w-7 h-7 rounded-lg hover:bg-blue-200/60 flex items-center justify-center text-blue-700 transition cursor-pointer"
                      title="Ocultar por hoy"
                      aria-label="Ocultar aviso de reporte quincenal"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* KPIs dashboard */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {/* Total por cobrar */}
                <div className="bg-white text-slate-800 rounded-3xl p-3.5 sm:p-5 shadow-xs border border-slate-200/80 flex flex-col justify-between min-w-0">
                  <div className="flex items-center justify-between gap-1 text-[10px] sm:text-xs text-slate-500 font-extrabold uppercase tracking-tight sm:tracking-wider mb-2">
                    <span className="leading-tight">Total por cobrar</span>
                    <span className="w-6 h-6 sm:w-8 sm:h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                      <DollarSign className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    </span>
                  </div>
                  <div className="min-w-0">
                    <div
                      className="text-lg sm:text-2xl xl:text-3xl font-black text-slate-900 tracking-tight truncate"
                      title={formatoMoneda(adminTotalCobrar)}
                    >
                      {formatoMoneda(adminTotalCobrar)}
                    </div>
                    <div className="text-[10px] sm:text-[11px] text-blue-600 font-bold mt-1 truncate">
                      {adminClientes.filter(c => c.saldo > 0).length} clientes con deuda
                    </div>
                  </div>
                </div>

                {/* Deudores Activos */}
                <div className="bg-white rounded-3xl p-3.5 sm:p-5 shadow-xs border border-slate-200/80 flex flex-col justify-between min-w-0">
                  <div className="flex items-center justify-between gap-1 text-[10px] sm:text-xs text-slate-500 font-extrabold uppercase tracking-tight sm:tracking-wider mb-2">
                    <span className="leading-tight">Deudores Activos</span>
                    <span className="w-6 h-6 sm:w-8 sm:h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                      <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    </span>
                  </div>
                  <div className="min-w-0">
                    <div className="text-lg sm:text-2xl xl:text-3xl font-black text-slate-900 tracking-tight truncate">
                      {adminClientes.filter(c => c.saldo > 0).length}
                    </div>
                    <div className="text-[10px] sm:text-[11px] text-slate-500 font-medium mt-1 truncate">
                      de {adminClientes.length} registrados
                    </div>
                  </div>
                </div>

                {/* Fiados de Hoy */}
                <div className="bg-white rounded-3xl p-3.5 sm:p-5 shadow-xs border border-slate-200/80 flex flex-col justify-between min-w-0">
                  <div className="flex items-center justify-between gap-1 text-[10px] sm:text-xs text-slate-500 font-extrabold uppercase tracking-tight sm:tracking-wider mb-2">
                    <span className="leading-tight">Fiados de Hoy</span>
                    <span className="w-6 h-6 sm:w-8 sm:h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                      <ShoppingBag className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    </span>
                  </div>
                  <div className="min-w-0">
                    <div className="text-lg sm:text-2xl xl:text-3xl font-black text-slate-900 tracking-tight truncate">
                      {adminHoyFiados}
                    </div>
                    <div className="text-[10px] sm:text-[11px] text-amber-600 font-bold mt-1 truncate">
                      Compras hoy
                    </div>
                  </div>
                </div>

                {/* Abonos de Hoy */}
                <div className="bg-white rounded-3xl p-3.5 sm:p-5 shadow-xs border border-slate-200/80 flex flex-col justify-between min-w-0">
                  <div className="flex items-center justify-between gap-1 text-[10px] sm:text-xs text-slate-500 font-extrabold uppercase tracking-tight sm:tracking-wider mb-2">
                    <span className="leading-tight">Abonos de Hoy</span>
                    <span className="w-6 h-6 sm:w-8 sm:h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                      <ArrowDownLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    </span>
                  </div>
                  <div className="min-w-0">
                    <div className="text-lg sm:text-2xl xl:text-3xl font-black text-slate-900 tracking-tight truncate">
                      {adminHoyAbonos}
                    </div>
                    <div className="text-[10px] sm:text-[11px] text-emerald-600 font-bold mt-1 truncate">
                      Cobros hoy
                    </div>
                  </div>
                </div>
              </div>

              {/* Payment Cycles Alert */}
              <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-2xl p-4 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                  <Calendar className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                    Ciclos de pago (15 y 30)
                  </div>
                  <div className="flex items-center gap-4 text-xs font-bold mt-1">
                    <span className="text-amber-700">
                      <strong>{adminPendientesPago}</strong> pendientes
                    </span>
                    <span className="text-emerald-700">
                      <strong>{adminAlDiaPago}</strong> al día
                    </span>
                  </div>
                </div>
              </div>

              {/* Acceso a sesión de análisis */}
              <button
                type="button"
                onClick={() => {
                  vibrate();
                  setCurrentView('admin-analitica');
                }}
                className="w-full text-left bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 rounded-2xl p-4 flex items-center gap-3 shadow-md hover:shadow-lg transition active:scale-[0.99] cursor-pointer"
              >
                <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
                  <BarChart3 className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-black text-white uppercase tracking-wide">Sesión de Análisis</div>
                  <div className="text-[11px] text-slate-300 truncate">
                    Deudores, retrasos y recuperación con recomendaciones
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
              </button>

              {/* Clientes con Día de Pago HOY */}
              {clientesCobroHoyConDeuda.length > 0 && (
                <div className="bg-gradient-to-r from-red-600 via-rose-600 to-amber-600 rounded-3xl p-4 text-white shadow-lg shadow-red-200 animate-in fade-in duration-300">
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-2">
                      <span className="relative flex h-3 w-3">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-yellow-300 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-3 w-3 bg-yellow-400"></span>
                      </span>
                      <h3 className="font-black text-sm uppercase tracking-wide flex items-center gap-1.5">
                        <Bell className="w-4 h-4 text-yellow-300" />
                        ¡Cobros de Hoy (Día {diaHoyNumero})!
                      </h3>
                    </div>
                    <span className="text-[11px] font-black bg-white/20 backdrop-blur-xs px-2.5 py-0.5 rounded-full">
                      {clientesCobroHoyConDeuda.length} por cobrar
                    </span>
                  </div>
                  <p className="text-xs text-red-100 mb-3">
                    Hoy coincide con su fecha de pago acordada. Recuérdales su saldo pendiente por WhatsApp:
                  </p>
                  <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4 w-full">
                    {clientesCobroHoyConDeuda.map(c => (
                      <div
                        key={c.id}
                        role="button"
                        tabIndex={0}
                        data-action="open-detail"
                        onClick={() => openClientDetail(c)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            openClientDetail(c);
                          }
                        }}
                        className="cliente-card w-full bg-white text-slate-800 p-4 rounded-2xl flex flex-col justify-between gap-3 cursor-pointer hover:shadow-md transition active:scale-98 shadow-xs border border-red-200 select-none touch-manipulation"
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <div className="w-10 h-10 rounded-xl bg-red-600 text-white font-black text-sm flex items-center justify-center shrink-0 shadow-xs">
                              {c.nombre.charAt(0).toUpperCase()}
                            </div>
                            <div className="min-w-0 flex-1 flex flex-col gap-1 overflow-hidden">
                              <div className="min-w-0 w-full whitespace-nowrap truncate">
                                <div className="font-extrabold text-xs sm:text-sm text-slate-900 whitespace-nowrap truncate">
                                  {c.nombre}
                                </div>
                              </div>
                              <div className="flex items-center gap-2 flex-nowrap overflow-hidden whitespace-nowrap truncate">
                                <span className="font-mono text-[9px] text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded font-bold border border-blue-200/60 whitespace-nowrap shrink-0">
                                  {c.numeroCuenta || generarNumeroCuentaCliente(c.id)}
                                </span>
                              </div>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-black text-xs sm:text-sm text-red-600">{formatoMoneda(c.saldo)}</div>
                            <div className="text-[10px] text-red-500 font-extrabold uppercase flex items-center gap-0.5 justify-end">
                              <Bell className="w-2.5 h-2.5" /> Paga hoy
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                          <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-lg">
                            Días: {c.diasPago}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {c.telefono && (
                              <a
                                href={`tel:${c.telefono}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  vibrate(10);
                                }}
                                className="w-7 h-7 rounded-lg bg-blue-50 border border-blue-200 text-blue-600 hover:bg-blue-100 flex items-center justify-center transition shadow-2xs"
                                title={`Llamar al ${c.telefono}`}
                              >
                                <Phone className="w-3.5 h-3.5" />
                              </a>
                            )}
                            <WhatsAppIconButton
                              cliente={c}
                              nombreColmado={datosColmado.nombre}
                              pagaHoy={true}
                              size="sm"
                              onOpenModal={(cli) => {
                                vibrate(15);
                                onOpenWhatsAppModal(cli as ClienteCalculado);
                              }}
                            />
                            <button
                              type="button"
                              onClick={async (e) => {
                                e.stopPropagation();
                                vibrate(15);
                                const movs = store.getHistorialAdmin().filter(m => m.idCliente === c.id);
                                const { generarHistorialCompletoClientePDF } = await import('../utils/pdfGenerator');
                                generarHistorialCompletoClientePDF(c, movs);
                                showToast('Historial en PDF', `Descargando historial detallado de ${c.nombre}...`, 'success');
                              }}
                              className="w-7 h-7 rounded-lg bg-amber-50 border border-amber-200/80 text-amber-700 hover:bg-amber-100 flex items-center justify-center transition shadow-2xs hover:scale-105 active:scale-95"
                              title={`Descargar historial detallado de ${c.nombre} en PDF`}
                              aria-label="Descargar historial en PDF"
                            >
                              <FileText className="w-3.5 h-3.5 text-amber-600" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Reportes/charts */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 min-w-0">
                <Suspense fallback={<div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-sm h-72 animate-pulse" />}>
                  <TopDebtorsChart clientes={adminClientes} onSelectClient={openClientDetail} />
                </Suspense>

                {/* Resumen de Cartera y Cobranzas */}
                <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-sm flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-2">
                        <span className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                          <DollarSign className="w-4 h-4" />
                        </span>
                        <div>
                          <h3 className="font-extrabold text-sm text-slate-900 leading-tight">Estado de la Cartera</h3>
                          <p className="text-[11px] text-slate-500">Métricas clave de recuperación</p>
                        </div>
                      </div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">
                        {adminClientes.length} Clientes
                      </span>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <div className="flex justify-between text-xs font-bold text-slate-600 mb-1">
                          <span>Clientes con Deuda ({adminClientes.filter(c => c.saldo > 0).length})</span>
                          <span className="text-red-600">
                            {Math.round((adminClientes.filter(c => c.saldo > 0).length / (adminClientes.length || 1)) * 100)}%
                          </span>
                        </div>
                        <div className="progress-track">
                          <div
                            className="progress-fill warn"
                            style={{
                              width: `${(adminClientes.filter(c => c.saldo > 0).length / (adminClientes.length || 1)) * 100}%`
                            }}
                          />
                        </div>
                      </div>

                      <div>
                        <div className="flex justify-between text-xs font-bold text-slate-600 mb-1">
                          <span>Clientes al Día ({adminAlDiaPago})</span>
                          <span className="text-emerald-600">
                            {Math.round((adminAlDiaPago / (adminClientes.length || 1)) * 100)}%
                          </span>
                        </div>
                        <div className="progress-track">
                          <div
                            className="progress-fill ok"
                            style={{
                              width: `${(adminAlDiaPago / (adminClientes.length || 1)) * 100}%`
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 mt-4 pt-4 border-t border-slate-100">
                      <div className="bg-slate-50 p-3 rounded-2xl">
                        <div className="text-[10px] font-bold text-slate-400 uppercase">Promedio por Deudor</div>
                        <div className="text-sm font-black text-slate-800 mt-0.5">
                          {formatoMoneda(
                            adminTotalCobrar / (adminClientes.filter(c => c.saldo > 0).length || 1)
                          )}
                        </div>
                      </div>
                      <div className="bg-slate-50 p-3 rounded-2xl">
                        <div className="text-[10px] font-bold text-slate-400 uppercase">Cobro Hoy (Día {diaHoyNumero})</div>
                        <div className="text-sm font-black text-blue-700 mt-0.5">
                          {clientesCobroHoyConDeuda.length} pendientes
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="text-slate-500 font-medium">Ciclo principal de cobros:</span>
                    <span className="font-bold text-slate-800">Días 15 y 30 de cada mes</span>
                  </div>
                </div>
              </div>

              {/* Clientes con Deuda List */}
              <div className="pt-2">
                <div className="flex justify-between items-center mb-2 px-1">
                  <h3 className="font-bold text-slate-800 text-sm flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-blue-600" />
                    Clientes con Deuda Pendiente
                  </h3>
                  <button
                    onClick={() => setAdminTab('clientes')}
                    className="text-blue-600 text-xs font-bold hover:underline"
                  >
                    Ver todos →
                  </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4 w-full">
                  {adminClientes.filter(c => c.saldo > 0).slice(0, 4).map((c) => {
                    const pagaHoy = esDiaDePagoHoy(c.diasPago);
                    const yaAbonoHoy = clienteAbonoHoy(c, adminHistorial);
                    const yaAbonoSemana = clienteAbonoEstaSemana(c, adminHistorial);
                    const debeCobrarHoy = pagaHoy && c.saldo > 0 && !yaAbonoSemana;
                    return (
                      <div
                        key={c.id}
                        role="button"
                        tabIndex={0}
                        data-action="open-detail"
                        onClick={() => openClientDetail(c)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            openClientDetail(c);
                          }
                        }}
                        className={`cliente-card w-full p-4 rounded-2xl flex flex-col justify-between gap-3 cursor-pointer hover:shadow-md transition active:scale-98 select-none touch-manipulation ${
                          debeCobrarHoy
                            ? 'bg-red-50/50 border-2 border-red-400/80 shadow-xs ring-1 ring-red-400/30'
                            : 'bg-white border border-slate-100 shadow-xs'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <div
                              className={`w-10 h-10 rounded-xl font-bold flex items-center justify-center shrink-0 ${
                                debeCobrarHoy
                                  ? 'bg-red-600 text-white shadow-sm'
                                  : 'bg-gradient-to-br from-blue-600 to-indigo-700 text-white'
                              }`}
                            >
                              {c.nombre.charAt(0).toUpperCase()}
                            </div>
                            <div className="min-w-0 flex-1 flex flex-col gap-1">
                              <div className="font-bold text-xs sm:text-sm text-slate-900 leading-snug break-words">
                                {c.nombre}
                              </div>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {c.apodo && (
                                  <span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-100 leading-none">
                                    "{c.apodo}"
                                  </span>
                                )}
                                <span className="font-mono text-[9px] text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded font-bold border border-blue-200/60 whitespace-nowrap shrink-0">
                                  {c.numeroCuenta || generarNumeroCuentaCliente(c.id)}
                                </span>
                              </div>
                            </div>
                          </div>
                          <div className="text-right shrink-0 whitespace-nowrap min-w-max pl-2">
                            <div className="font-black text-xs sm:text-sm text-red-600 whitespace-nowrap tabular-nums">
                              {formatoMoneda(c.saldo)}
                            </div>
                            <div className={`text-[10px] whitespace-nowrap font-medium ${
                              debeCobrarHoy ? 'text-red-500 font-bold' : (yaAbonoHoy || yaAbonoSemana) ? 'text-emerald-600 font-bold' : 'text-slate-400'
                            }`}>
                              {debeCobrarHoy ? 'Cobrar hoy' : yaAbonoHoy ? 'Abonó hoy' : yaAbonoSemana ? 'Abonó en la semana' : 'Deuda'}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                          <div className="flex flex-wrap gap-1 min-w-0">
                            {debeCobrarHoy && (
                              <span className="text-[9px] bg-red-600 text-white px-2 py-0.5 rounded-full font-black flex items-center gap-1 shadow-xs animate-pulse">
                                <Bell className="w-2.5 h-2.5 text-yellow-300" />
                                PAGA HOY
                              </span>
                            )}
                            {yaAbonoHoy && (
                              <span className="text-[9px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-bold flex items-center gap-1 shadow-xs">
                                ✓ Abonó hoy
                              </span>
                            )}
                            {!yaAbonoHoy && yaAbonoSemana && (
                              <span className="text-[9px] bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-bold flex items-center gap-1 shadow-xs">
                                ✓ Abonó en la semana
                              </span>
                            )}
                            {c.alLimite && (
                              <span className="text-[9px] bg-red-100 text-red-700 px-2 py-0.5 rounded-full font-bold">
                                Al Límite
                              </span>
                            )}
                          </div>
                          <WhatsAppIconButton
                            cliente={c}
                            nombreColmado={datosColmado.nombre}
                            pagaHoy={debeCobrarHoy}
                            size="sm"
                            onOpenModal={(cli) => {
                              vibrate(15);
                              onOpenWhatsAppModal(cli as ClienteCalculado);
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Ficha del Negocio */}
              <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-700 flex items-center justify-center">
                      <Store className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="font-extrabold text-sm text-slate-900">{datosColmado.nombre}</h4>
                      <p className="text-[11px] text-slate-500 font-medium">{datosColmado.slogan}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        vibrate();
                        onOpenColmadoSettings();
                      }}
                      className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold transition flex items-center gap-1.5"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      Editar
                    </button>
                  </div>
                </div>

                <div className="divide-y divide-slate-100 lg:divide-y-0 grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs text-slate-600 pt-1">
                  <div className="py-2 md:p-3 md:bg-slate-50 md:rounded-2xl flex items-start gap-2.5">
                    <MapPin className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold text-slate-700 block text-[11px]">Dirección:</span>
                      <span className="text-slate-600">{datosColmado.direccion}</span>
                    </div>
                  </div>

                  <div className="py-2 md:p-3 md:bg-slate-50 md:rounded-2xl flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <Clock className="w-4 h-4 text-blue-600 shrink-0" />
                      <div>
                        <span className="font-bold text-slate-700 block text-[11px]">Horario:</span>
                        <span className="text-slate-600">
                          {datosColmado.horario} ({datosColmado.diasAtencion})
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="py-2 md:p-3 md:bg-slate-50 md:rounded-2xl flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <Phone className="w-4 h-4 text-amber-600 shrink-0" />
                      <div>
                        <span className="font-bold text-slate-700 block text-[11px]">Teléfono & WhatsApp:</span>
                        <span className="text-slate-600">{datosColmado.telefono}</span>
                      </div>
                    </div>
                    {datosColmado.rnc && (
                      <span className="text-[10px] bg-slate-200 text-slate-700 px-2 py-0.5 rounded-md font-mono">
                        RNC: {datosColmado.rnc}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB CLIENTES */}
        {adminTab === 'clientes' && (
          <div className="page-content w-full flex flex-col">
            <div className="hidden lg:block mb-6">
              <div className="flex items-center justify-between pb-4 border-b border-slate-200">
                <div>
                  <h1 className="text-2xl font-black text-slate-900 tracking-tight">Directorio de Clientes</h1>
                  <p className="text-xs text-slate-500 font-medium">Gestión de cuentas, límites y fiados</p>
                </div>
                <button
                  onClick={() => {
                    vibrate();
                    setCurrentView('admin-crear-cliente');
                  }}
                  className="py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition active:scale-95 shrink-0"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>Agregar Nuevo Cliente</span>
                </button>
              </div>
            </div>

            <div className="search-wrapper w-full mb-4">
              <ClientSearchScanner
                clientes={adminClientes}
                activeMode={clienteSearchModo}
                onChangeMode={setClienteSearchModo}
                searchQuery={clienteSearch}
                onSearchChange={setClienteSearch}
                onClientDetected={(cliente, method) => {
                  vibrate(25);
                  showToast(
                    method === 'nfc' ? 'Cliente Identificado por NFC' : 'Cliente Identificado por QR',
                    `Bienvenido ${cliente.nombre}. Abriendo detalle...`,
                    'success'
                  );
                  openClientDetail(cliente);
                }}
              />
            </div>

            <div className="w-full space-y-3">
              <button
                onClick={() => {
                  vibrate();
                  setCurrentView('admin-crear-cliente');
                }}
                className="lg:hidden w-full py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-bold text-xs flex items-center justify-center gap-2 shadow-md transition"
              >
                <PlusCircle className="w-4 h-4" />
                Agregar Nuevo Cliente
              </button>

              <div className="bg-slate-200/70 p-1 rounded-2xl flex gap-1 w-full lg:max-w-xl">
                {(['todos', 'deuda', 'aldia'] as const).map(f => (
                  <button
                    key={f}
                    onClick={() => setFiltroCliente(f)}
                    className={`flex-1 py-2 rounded-xl text-xs font-bold transition ${
                      filtroCliente === f ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {f === 'todos' ? 'Todos' : f === 'deuda' ? 'Con deuda' : 'Al día'}
                  </button>
                ))}
              </div>

              <div
                className="clientes-grid grid gap-4 w-full auto-rows-fr"
                style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))' }}
              >
                {filteredClientes.map(c => {
                  const pagaHoy = esDiaDePagoHoy(c.diasPago);
                  const yaAbonoHoy = clienteAbonoHoy(c, adminHistorial);
                  const yaAbonoSemana = clienteAbonoEstaSemana(c, adminHistorial);
                  const debeCobrarHoy = pagaHoy && c.saldo > 0 && !yaAbonoSemana;
                  return (
                    <div
                      key={c.id}
                      role="button"
                      tabIndex={0}
                      data-action="open-detail"
                      onClick={() => openClientDetail(c)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          openClientDetail(c);
                        }
                      }}
                      className={`client-card cliente-card w-full h-full p-4 rounded-2xl flex flex-col justify-between gap-3 cursor-pointer hover:shadow-md transition active:scale-[0.99] select-none touch-manipulation ${
                        debeCobrarHoy
                          ? 'bg-red-50/40 border-2 border-red-300 shadow-xs'
                          : 'bg-white border border-slate-200/80 shadow-xs hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <div
                            className={`w-11 h-11 rounded-2xl font-black text-base flex items-center justify-center shrink-0 shadow-xs ${
                              debeCobrarHoy
                                ? 'bg-red-600 text-white'
                                : 'bg-gradient-to-br from-blue-600 to-indigo-700 text-white'
                            }`}
                          >
                            {c.nombre.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0 flex-1 flex flex-col gap-1">
                            <h4 className="font-extrabold text-sm sm:text-base text-slate-900 leading-snug break-words">
                              {c.nombre}
                            </h4>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {c.apodo && (
                                <span className="text-[11px] font-bold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-100 leading-none">
                                  "{c.apodo}"
                                </span>
                              )}
                              <span className="font-mono text-[9px] text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded font-bold border border-blue-200/60 whitespace-nowrap shrink-0">
                                {c.numeroCuenta || generarNumeroCuentaCliente(c.id)}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0 whitespace-nowrap min-w-max pl-2">
                          <div
                            className={`font-black text-sm sm:text-base tracking-tight whitespace-nowrap tabular-nums ${
                              c.saldo > 0 ? 'text-red-600' : 'text-emerald-600'
                            }`}
                          >
                            {formatoMoneda(c.saldo)}
                          </div>
                          <div className={`text-[11px] font-medium whitespace-nowrap ${
                            debeCobrarHoy ? 'text-red-500 font-bold' : (yaAbonoHoy || yaAbonoSemana) ? 'text-emerald-600 font-bold' : 'text-slate-400'
                          }`}>
                            {debeCobrarHoy ? 'Cobrar hoy' : yaAbonoHoy ? 'Abonó hoy' : yaAbonoSemana ? 'Abonó en la semana' : c.saldo > 0 ? 'Deuda' : 'Al día'}
                          </div>
                        </div>
                      </div>

                      <div className="pt-2.5 border-t border-slate-100">
                        <div className="flex items-center gap-1.5 flex-wrap py-0.5">
                          <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-lg shrink-0 whitespace-nowrap tabular-nums">
                            Límite: {formatoMoneda(c.limite)}
                          </span>
                          {debeCobrarHoy && (
                            <span className="text-[10px] bg-red-600 text-white px-2.5 py-0.5 rounded-full font-black inline-flex items-center gap-1 shadow-xs shrink-0 whitespace-nowrap">
                              <Bell className="w-2.5 h-2.5 text-yellow-300 shrink-0" />
                              PAGA HOY (Día {diaHoyNumero})
                            </span>
                          )}
                          {yaAbonoHoy && (
                            <span className="text-[10px] bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full font-bold inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
                              <CheckCircle className="w-2.5 h-2.5 shrink-0" />
                              Abonó hoy
                            </span>
                          )}
                          {!yaAbonoHoy && yaAbonoSemana && (
                            <span className="text-[10px] bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full font-bold inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
                              <CheckCircle className="w-2.5 h-2.5 shrink-0" />
                              Abonó en la semana
                            </span>
                          )}
                          {pagaHoy && c.saldo <= 0 && !yaAbonoHoy && !yaAbonoSemana && (
                            <span className="text-[10px] bg-blue-100 text-blue-700 px-2.5 py-0.5 rounded-full font-bold inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
                              <Calendar className="w-2.5 h-2.5 shrink-0" />
                              Al día
                            </span>
                          )}
                          {c.alLimite && (
                            <span className="text-[10px] bg-red-100 text-red-700 px-2.5 py-0.5 rounded-full font-bold shrink-0 whitespace-nowrap">
                              Al Límite
                            </span>
                          )}
                          {c.nfcUid && (
                            <span className="text-[10px] bg-indigo-100 text-indigo-700 px-1.5 py-0.5 rounded-full font-bold inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
                              <Wifi className="w-2.5 h-2.5 shrink-0" />
                              NFC
                            </span>
                          )}
                        </div>

                        <div className="client-actions mt-2.5">
                          {c.telefono && (
                            <a
                              href={`tel:${c.telefono}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                vibrate(10);
                              }}
                              className="action-btn bg-blue-50 border border-blue-200 text-blue-600 hover:bg-blue-100 flex items-center justify-center transition shadow-2xs"
                              title={`Llamar al ${c.telefono}`}
                            >
                              <Phone className="w-3.5 h-3.5" />
                            </a>
                          )}
                          {c.saldo > 0 && (
                            <WhatsAppIconButton
                              cliente={c}
                              nombreColmado={datosColmado.nombre}
                              pagaHoy={debeCobrarHoy}
                              size="sm"
                              className="action-btn"
                              onOpenModal={(cli) => {
                                vibrate(15);
                                onOpenWhatsAppModal(cli as ClienteCalculado);
                              }}
                            />
                          )}

                          <button
                            type="button"
                            onClick={async (e) => {
                              e.stopPropagation();
                              vibrate(15);
                              const movs = store.getHistorialAdmin().filter(m => m.idCliente === c.id);
                              const { generarHistorialCompletoClientePDF } = await import('../utils/pdfGenerator');
                              generarHistorialCompletoClientePDF(c, movs);
                              showToast('Historial en PDF', `Descargando historial detallado de ${c.nombre}...`, 'success');
                            }}
                            className="action-btn bg-amber-50 border border-amber-200/80 text-amber-700 hover:bg-amber-100 flex items-center justify-center transition shadow-2xs hover:scale-105 active:scale-95"
                            title={`Descargar historial detallado de ${c.nombre} en PDF`}
                            aria-label="Descargar historial en PDF"
                          >
                            <FileText className="w-3.5 h-3.5 text-amber-600" />
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              vibrate(10);
                              onOpenNfcModal(c);
                            }}
                            className={`action-btn flex items-center justify-center transition border ${
                              c.nfcUid
                                ? 'bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100 shadow-2xs'
                                : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-indigo-50 hover:text-indigo-600'
                            }`}
                            title={c.nfcUid ? `NFC: ${c.nfcUid}` : 'Vincular tarjeta NFC'}
                          >
                            <Wifi className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              vibrate(10);
                              onOpenQrModal(c);
                            }}
                            className="action-btn bg-blue-50/70 border border-blue-200 text-blue-600 hover:bg-blue-100 flex items-center justify-center transition shadow-2xs"
                            title="Ver código QR personal"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB HISTORIAL */}
        {adminTab === 'historial' && (
          <div className="page-content w-full flex flex-col">
            <div className="hidden lg:block mb-6 pb-4 border-b border-slate-200">
              <h1 className="text-2xl font-black text-slate-900 tracking-tight">Historial General</h1>
              <p className="text-xs text-slate-500 font-medium">
                Registro de fiados y abonos del colmado con filtros y exportación en PDF
              </p>
            </div>

            <div className="w-full space-y-3">
              <div className="space-y-2">
                <div className="flex-1 bg-slate-200/70 p-1 rounded-2xl flex gap-1">
                  {(['todos', 'Fiado', 'Abono'] as const).map(f => (
                    <button
                      key={f}
                      onClick={() => setAdminHistorialFiltro(f)}
                      className={`flex-1 py-2 rounded-xl text-xs font-bold transition ${
                        adminHistorialFiltro === f ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {f === 'todos' ? 'Todos' : f === 'Fiado' ? 'Fiados' : 'Abonos'}
                    </button>
                  ))}
                </div>

                <DateRangePicker
                  range={adminDateRange}
                  onChange={setAdminDateRange}
                  totalFilteredCount={filteredAdminHistorial.length}
                  totalUnfilteredCount={adminHistorial.length}
                />

                <button
                  type="button"
                  onClick={async () => {
                    vibrate(15);
                    const { generarResumenMensualPDF } = await import('../utils/pdfGenerator');
                    generarResumenMensualPDF(adminHistorial);
                    showToast('Resumen Mensual', 'Descargando resumen detallado de todo el mes actual listo para impresión...', 'success');
                  }}
                  className="w-full py-2.5 px-3 bg-gradient-to-r from-emerald-700 via-teal-700 to-emerald-800 hover:from-emerald-800 hover:to-teal-900 text-white rounded-2xl font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition active:scale-98"
                  title="Exportar reporte detallado de todo el mes actual optimizado para impresión"
                >
                  <Printer className="w-4 h-4 text-emerald-200 shrink-0" />
                  <span>Resumen Mes Actual Completo (PDF Impresión)</span>
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      vibrate(15);
                      const fiados = filteredAdminHistorial.filter(m => m.tipo === 'Fiado');
                      if (fiados.length === 0) {
                        showToast('Sin gastos', 'No hay compras/fiados registrados en el periodo seleccionado', 'warning');
                        return;
                      }
                      const { generarGastosQuincenaPDF } = await import('../utils/pdfGenerator');
                      generarGastosQuincenaPDF(filteredAdminHistorial);
                      showToast('PDF Quincena', 'Descargando reporte de gastos del periodo...', 'success');
                    }}
                    className="py-2.5 px-3 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white rounded-2xl font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition active:scale-95"
                    title="Descargar PDF con gastos del periodo"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Gastos Periodo (PDF)</span>
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      vibrate(15);
                      if (filteredAdminHistorial.length === 0) {
                        showToast('Sin movimientos', 'No hay registros para exportar', 'warning');
                        return;
                      }
                      const { generarReporteHistorialPDF } = await import('../utils/pdfGenerator');
                      generarReporteHistorialPDF(filteredAdminHistorial, adminHistorialFiltro, adminTotalCobrar);
                      showToast('Reporte PDF', `Descargando reporte de ${filteredAdminHistorial.length} movimientos...`, 'success');
                    }}
                    className="py-2.5 px-3 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition active:scale-95"
                    title="Descargar listado filtrado en PDF"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Reporte Lista (PDF)</span>
                  </button>
                </div>

                {store.canAdminManageRecords() && (
                  <button
                    type="button"
                    onClick={() => {
                      vibrate(10);
                      onOpenDevMovementModal();
                    }}
                    className={`w-full py-2.5 px-3 bg-gradient-to-r ${
                      store.isDeveloperSession()
                        ? 'from-purple-700 to-indigo-700 hover:from-purple-800 hover:to-indigo-800'
                        : 'from-blue-600 to-indigo-700 hover:from-blue-700 hover:to-indigo-800'
                    } text-white rounded-2xl font-black text-xs flex items-center justify-center gap-2 shadow-sm transition active:scale-95 cursor-pointer`}
                    title={
                      store.isDeveloperSession()
                        ? 'Crear o registrar movimiento retroactivo sin dejar rastros (Exclusivo Super Dev)'
                        : 'Registrar movimiento manual o retroactivo (queda guardado en Auditoría)'
                    }
                  >
                    <PlusCircle className={`w-4 h-4 ${store.isDeveloperSession() ? 'text-purple-200' : 'text-blue-200'}`} />
                    <span>
                      {store.isDeveloperSession()
                        ? '+ Movimiento Retroactivo / Manual (Super Dev)'
                        : '+ Movimiento Manual / Retroactivo (Admin)'}
                    </span>
                  </button>
                )}
              </div>

              <div className="bg-white rounded-3xl border border-slate-100 overflow-hidden divide-y divide-slate-100">
                {filteredAdminHistorial.length === 0 ? (
                  <div className="p-8 text-center text-slate-400 text-xs">No hay movimientos registrados</div>
                ) : (
                  filteredAdminHistorial.map(m => {
                    const esFiado = m.tipo === 'Fiado';
                    return (
                      <div
                        key={m.idMov}
                        role="button"
                        tabIndex={0}
                        data-action="view-receipt"
                        onClick={() => setActiveReceipt(m)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActiveReceipt(m);
                          }
                        }}
                        className="historial-item p-4 flex items-center justify-between cursor-pointer hover:bg-slate-50 transition active:scale-98 select-none touch-manipulation"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                              esFiado ? 'bg-red-100 text-red-600' : 'bg-emerald-100 text-emerald-600'
                            }`}
                          >
                            {esFiado ? <ShoppingBag className="w-5 h-5" /> : <ArrowDownLeft className="w-5 h-5" />}
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-sm text-slate-900 truncate">{m.nombreCliente}</div>
                            <div className="text-xs text-slate-400 mt-0.5">
                              {m.fechaTexto} · {m.hora}
                            </div>
                            {esFiado && /^(?:pendiente de la quincena anterior|saldo pendiente tras abono)/i.test((m.observaciones || '').trim()) ? (
                              <div className="text-[11px] text-amber-700 font-semibold">Pendiente de la quincena anterior</div>
                            ) : esFiado && m.autorizadoNombre && m.autorizadoNombre !== '-' ? (
                              <div className="text-[11px] text-blue-600 font-medium">Por: {m.autorizadoNombre}</div>
                            ) : null}
                          </div>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0">
                          <div className="text-right">
                            <div className={`font-black text-sm ${esFiado ? 'text-red-600' : 'text-emerald-600'}`}>
                              {esFiado ? '-' : '+'}{formatoMoneda(m.monto)}
                            </div>
                            <div className="text-[10px] text-slate-400 font-mono">#{m.idMov}</div>
                          </div>
                          {store.canAdminManageRecords() && onEditMovimiento && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                vibrate(10);
                                onEditMovimiento(m);
                              }}
                              className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-indigo-100 text-slate-500 hover:text-indigo-700 flex items-center justify-center transition cursor-pointer"
                              title={
                                store.isDeveloperSession()
                                  ? 'Editar o eliminar movimiento (Super Dev)'
                                  : 'Editar o eliminar movimiento (con auditoría)'
                              }
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async (e) => {
                              e.stopPropagation();
                              vibrate(10);
                              const { generarReciboPDF } = await import('../utils/pdfGenerator');
                              generarReciboPDF(m);
                              showToast('Recibo PDF', `Descargando comprobante #${m.idMov}...`, 'success');
                            }}
                            className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-blue-100 text-slate-500 hover:text-blue-600 flex items-center justify-center transition"
                            title="Descargar comprobante en PDF"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Bottom Navigation (móvil y tablet < 1024px) */}
      <nav className="bottom-nav">
        <button
          type="button"
          data-nav-tab="inicio"
          onTouchStart={(e) => {
            e.stopPropagation();
            vibrate(10);
            setAdminTab('inicio');
          }}
          onClick={() => {
            vibrate(10);
            setAdminTab('inicio');
          }}
          className={`nav-item touch-manipulation cursor-pointer ${adminTab === 'inicio' ? 'active' : ''}`}
        >
          <Home className="w-5 h-5 mb-0.5" />
          <span>Inicio</span>
        </button>

        <button
          type="button"
          data-nav-tab="clientes"
          onTouchStart={(e) => {
            e.stopPropagation();
            vibrate(10);
            setAdminTab('clientes');
          }}
          onClick={() => {
            vibrate(10);
            setAdminTab('clientes');
          }}
          className={`nav-item touch-manipulation cursor-pointer ${adminTab === 'clientes' ? 'active' : ''}`}
        >
          <Users className="w-5 h-5 mb-0.5" />
          <span>Clientes</span>
        </button>

        <button
          type="button"
          onClick={() => {
            vibrate();
            setCurrentView('admin-fiado');
          }}
          className="w-12 h-12 -mt-5 bg-gradient-to-r from-blue-600 to-indigo-700 text-white rounded-full flex items-center justify-center shadow-lg shadow-blue-300 hover:scale-105 active:scale-95 transition touch-manipulation cursor-pointer shrink-0"
          title="Registrar Fiado"
        >
          <PlusCircle className="w-6 h-6" />
        </button>

        <button
          type="button"
          data-nav-tab="historial"
          onTouchStart={(e) => {
            e.stopPropagation();
            vibrate(10);
            setAdminTab('historial');
          }}
          onClick={() => {
            vibrate(10);
            setAdminTab('historial');
          }}
          className={`nav-item touch-manipulation cursor-pointer ${adminTab === 'historial' ? 'active' : ''}`}
        >
          <Clock className="w-5 h-5 mb-0.5" />
          <span>Historial</span>
        </button>

        <button
          type="button"
          onClick={() => {
            vibrate();
            setCurrentView('admin-auditoria');
          }}
          className="nav-item touch-manipulation cursor-pointer"
        >
          <Shield className="w-5 h-5 mb-0.5" />
          <span>Auditoría</span>
        </button>
      </nav>

      {/* Botones flotantes de acción (solo desktop ≥ 1024px) */}
      <div className="hidden lg:flex fixed bottom-8 right-8 z-40 gap-3">
        <button
          onClick={() => {
            vibrate(10);
            setCurrentView('admin-pos');
          }}
          className="py-3 px-5 bg-gradient-to-r from-indigo-600 via-indigo-700 to-purple-700 hover:from-indigo-500 hover:to-purple-600 text-white font-extrabold text-xs rounded-2xl flex items-center gap-2 shadow-xl shadow-indigo-600/30 active:scale-95 transition cursor-pointer"
        >
          <Zap className="w-4 h-4 text-amber-300 fill-amber-300" />
          <span>Punto de Venta POS</span>
        </button>
        <button
          onClick={() => {
            vibrate();
            setCurrentView('admin-fiado');
          }}
          className="py-3 px-5 bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs rounded-2xl flex items-center gap-2 shadow-xl shadow-blue-600/30 active:scale-95 transition cursor-pointer"
        >
          <PlusCircle className="w-4 h-4" />
          <span>+ Registrar Fiado</span>
        </button>
        <button
          onClick={() => {
            vibrate();
            setCurrentView('admin-abono');
          }}
          className="py-3 px-5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-2xl flex items-center gap-2 shadow-xl shadow-emerald-600/30 active:scale-95 transition cursor-pointer"
        >
          <ArrowDownLeft className="w-4 h-4" />
          <span>+ Registrar Abono</span>
        </button>
      </div>
    </>
  );
};
