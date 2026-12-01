import React, { useState, useMemo } from 'react';
import {
  Crown,
  Home,
  ListOrdered,
  CreditCard,
  User,
  RefreshCw,
  LogOut,
  Calendar,
  Eye,
  EyeOff,
  Key,
  UserCheck,
  PlusCircle,
  ShoppingBag,
  ArrowDown,
  ArrowDownLeft,
  QrCode,
  Store,
  MapPin,
  Clock,
  Phone,
  FileText,
  Download,
  Shield,
  ShieldCheck,
  Lock,
  Unlock,
  Edit2,
  Trash2,
  UserPlus,
  Users,
  Wifi,
  ChevronRight,
  Plus,
  Star,
  Copy,
  Check
} from 'lucide-react';
import { store } from '../services/storeService';
import {
  ClienteCalculado,
  Movimiento,
  Autorizado,
  DatosColmado,
  DiaGastoCliente,
  generarNumeroCuentaCliente,
  extraerReciboDeMovimiento,
  esFiadoReal,
  esCompraContado,
  getMovementTitle
} from '../types';
import { formatearFechaCorta, obtenerFechaLocalIso } from '../utils/paymentCycle';
import { normalizarTelefonoWhatsApp } from '../utils/whatsapp';
import { NotificationBellButton } from './NotificationBellButton';
import { NotificationPermissionBanner } from './NotificationPermissionBanner';
import { ClientVipCard } from './ClientVipCard';
import { DateRangePicker, DateRange } from './DateRangePicker';
import { WhatsAppIcon } from './WhatsAppButton';
import { ConfirmPinModal } from './ConfirmPinModal';
import { ClientTerminosModal } from './ClientTerminosModal';
import { MovimientoRow } from './MovimientoRow';
import { BoopFaceAvatar, getClientBoopSkin } from './BoopFaceAvatar';

export interface ClientDashboardViewProps {
  currentClient: any;
  setCurrentClient: any;
  datosColmado: DatosColmado;
  etiquetaCliente: string;
  clientTab: 'inicio' | 'tarjeta' | 'movimientos' | 'perfil' | 'historial';
  setClientTab: (tab: any) => void;
  clientMovimientos: Movimiento[];
  clientGastos: DiaGastoCliente[];
  clientAutorizados: Autorizado[];
  setClientAutorizados: (auts: Autorizado[]) => void;
  showClientBalance: boolean;
  setShowClientBalance: React.Dispatch<React.SetStateAction<boolean>>;
  showClientPin: boolean;
  setShowClientPin: React.Dispatch<React.SetStateAction<boolean>>;
  clientHomeFilter: 'hoy' | 'ayer' | 'todos';
  setClientHomeFilter: (f: 'hoy' | 'ayer' | 'todos') => void;
  clientHistorialFiltro: 'todos' | 'Fiado' | 'Abono' | 'Contado';
  setClientHistorialFiltro: (f: 'todos' | 'Fiado' | 'Abono' | 'Contado') => void;
  clientDateRange: DateRange;
  setClientDateRange: (r: DateRange) => void;
  isNfcCardPopupOpen: boolean;
  setIsNfcCardPopupOpen: (open: boolean) => void;
  forzarActualizacionYLimpiarCache: () => void;
  onLogout: () => void;
  onOpenNotificationModal: () => void;
  onOpenChangePinModal: () => void;
  onOpenAuthModal: (config: {
    isOpen: boolean;
    modo: 'agregar' | 'editar';
    autorizado: Autorizado | null;
    targetClienteId: number;
    esCliente: boolean;
  }) => void;
  onOpenDeleteAuthModal: (config: {
    autorizado: Autorizado | null;
    targetClienteId: number;
    esCliente: boolean;
  }) => void;
  onOpenQrModal: (cliente: ClienteCalculado) => void;
  activeReceipt?: Movimiento | null;
  setActiveReceipt: (m: Movimiento) => void;
  showToast: (titulo: string, msj: string, tipo?: 'success' | 'error' | 'info' | 'warning') => void;
  vibrate: (ms?: number) => void;
}

export const ClientDashboardView: React.FC<ClientDashboardViewProps> = ({
  currentClient,
  setCurrentClient,
  datosColmado,
  etiquetaCliente,
  clientTab,
  setClientTab,
  clientMovimientos,
  clientAutorizados,
  setClientAutorizados,
  showClientBalance,
  setShowClientBalance,
  showClientPin,
  setShowClientPin,
  clientHomeFilter,
  setClientHomeFilter,
  clientHistorialFiltro,
  setClientHistorialFiltro,
  clientDateRange,
  setClientDateRange,
  isNfcCardPopupOpen,
  setIsNfcCardPopupOpen,
  forzarActualizacionYLimpiarCache,
  onLogout,
  onOpenNotificationModal,
  onOpenChangePinModal,
  onOpenAuthModal,
  onOpenDeleteAuthModal,
  onOpenQrModal,
  activeReceipt,
  setActiveReceipt,
  showToast,
  vibrate
}) => {
  const mainScrollRef = React.useRef<HTMLDivElement | null>(null);

  // Reiniciar scroll al cambiar de pestaña
  React.useEffect(() => {
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTop = 0;
    }
  }, [clientTab]);

  const inicialesNombre = (nombre: string) =>
    (nombre || '?').split(' ').filter(Boolean).slice(0, 2).map(n => n[0]?.toUpperCase()).join('');

  const pastelAvatar = [
    'bg-blue-50 text-blue-700',
    'bg-indigo-50 text-indigo-700',
    'bg-emerald-50 text-emerald-700',
    'bg-amber-50 text-amber-700',
    'bg-rose-50 text-rose-700'
  ];

  const [pinConfirmModal, setPinConfirmModal] = useState<{
    isOpen: boolean;
    titulo: string;
    subtitulo: string;
    accionTexto?: string;
    onSuccess: () => void;
  }>({
    isOpen: false,
    titulo: '',
    subtitulo: '',
    accionTexto: 'Continuar',
    onSuccess: () => {}
  });

  const [isTerminosOpen, setIsTerminosOpen] = useState(false);
  const [copiadoCuenta, setCopiadoCuenta] = useState(false);

  const handleCopiarCuenta = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    vibrate(8);
    const num = currentClient.numeroCuenta || generarNumeroCuentaCliente(currentClient.id);
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(num);
    }
    setCopiadoCuenta(true);
    setTimeout(() => setCopiadoCuenta(false), 1500);
  };

  const pedirPinParaAccion = (config: {
    titulo: string;
    subtitulo: string;
    accionTexto?: string;
    onConfirm: () => void | Promise<void>;
  }) => {
    setPinConfirmModal({
      isOpen: true,
      titulo: config.titulo,
      subtitulo: config.subtitulo,
      accionTexto: config.accionTexto || 'Continuar',
      onSuccess: () => {
        config.onConfirm();
      }
    });
  };

  const ocultarMonto = (valor: number) =>
    showClientBalance
      ? `RD$ ${valor.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      : 'RD$ ••••••';

  const formatMovementRelative = (m: Movimiento) => {
    try {
      const hoy = new Date();
      const mDate = new Date(m.fechaHora);
      if (Number.isNaN(mDate.getTime())) {
        return [m.fechaTexto, m.hora].filter(Boolean).join(' · ') || 'Fecha no disponible';
      }
      const isHoy = hoy.toDateString() === mDate.toDateString();
      const ayer = new Date();
      ayer.setDate(ayer.getDate() - 1);
      const isAyer = ayer.toDateString() === mDate.toDateString();
      const tz = typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Santo_Domingo' : 'America/Santo_Domingo';
      const timePart =
        m.hora ||
        mDate.toLocaleTimeString('es-DO', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
          timeZone: tz
        });

      if (isHoy) return `Hoy · ${timePart}`;
      if (isAyer) return `Ayer · ${timePart}`;

      const day = mDate.getDate();
      const month = mDate.toLocaleDateString('es-DO', { month: 'short' });
      const year = mDate.getFullYear();
      return `${day} ${month} ${year} · ${timePart}`;
    } catch {
      return `${m.fechaTexto || ''} · ${m.hora || ''}`;
    }
  };

  const filteredClientMovimientos = useMemo(() => {
    return clientMovimientos.filter(m => {
      if (clientHistorialFiltro === 'Fiado') {
        if (!esFiadoReal(m)) return false;
      } else if (clientHistorialFiltro === 'Abono') {
        if (m.tipo !== 'Abono') return false;
      } else if (clientHistorialFiltro === 'Contado') {
        if (!esCompraContado(m)) return false;
      }
      const mDate = obtenerFechaLocalIso(m.fechaHora) || (m.fechaTexto || '').slice(0, 10);
      if (clientDateRange.startDate && mDate && mDate < clientDateRange.startDate) {
        return false;
      }
      if (clientDateRange.endDate && mDate && mDate > clientDateRange.endDate) {
        return false;
      }
      return true;
    });
  }, [clientMovimientos, clientHistorialFiltro, clientDateRange]);

  const clientTotalFiado = useMemo(() => {
    return clientMovimientos.filter(m => esFiadoReal(m)).reduce((sum, m) => sum + m.monto, 0);
  }, [clientMovimientos]);

  const clientTotalAbonado = useMemo(() => {
    return clientMovimientos.filter(m => m.tipo === 'Abono').reduce((sum, m) => sum + m.monto, 0);
  }, [clientMovimientos]);

  const clientTotalContado = useMemo(() => {
    return clientMovimientos.filter(m => esCompraContado(m)).reduce((sum, m) => sum + m.monto, 0);
  }, [clientMovimientos]);

  const clientHomeMovimientos = useMemo(() => {
    const ordenados = [...clientMovimientos].sort(
      (a, b) => new Date(b.fechaHora).getTime() - new Date(a.fechaHora).getTime()
    );
    if (clientHomeFilter === 'todos') return ordenados;
    const objetivo = new Date();
    if (clientHomeFilter === 'ayer') objetivo.setDate(objetivo.getDate() - 1);
    return ordenados.filter(m => {
      const fecha = new Date(m.fechaHora);
      return !Number.isNaN(fecha.getTime()) && fecha.toDateString() === objetivo.toDateString();
    });
  }, [clientMovimientos, clientHomeFilter]);

  const clientGroupedMovimientos = useMemo(() => {
    const groups: { label: string; items: Movimiento[] }[] = [];
    const map = new Map<string, Movimiento[]>();

    filteredClientMovimientos.forEach(m => {
      let label = 'OTRAS FECHAS';
      try {
        const hoy = new Date();
        const mDate = new Date(m.fechaHora);
        if (hoy.toDateString() === mDate.toDateString()) {
          label = 'HOY';
        } else {
          const ayer = new Date();
          ayer.setDate(ayer.getDate() - 1);
          if (ayer.toDateString() === mDate.toDateString()) {
            label = 'AYER';
          } else {
            const day = mDate.getDate();
            const month = mDate.toLocaleDateString('es-DO', { month: 'short' }).toUpperCase();
            const year = mDate.getFullYear();
            label = `${day} ${month} ${year}`;
          }
        }
      } catch {
        label = m.fechaTexto?.toUpperCase() || 'MOVIMIENTOS';
      }

      if (!map.has(label)) {
        map.set(label, []);
        groups.push({ label, items: map.get(label)! });
      }
      map.get(label)!.push(m);
    });

    return groups;
  }, [filteredClientMovimientos]);

  return (
    <div className="flex-1 flex flex-col lg:flex-row bg-[#F5F7FB] text-slate-900 h-[100dvh] lg:h-screen w-full max-w-5xl lg:max-w-none mx-auto lg:mx-0 relative overflow-hidden lg:my-0 lg:rounded-none lg:border-0 lg:shadow-none">
      {/* Sidebar fijo (solo desktop, lg+) estilo Blanco y Azul */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 bg-white border-r border-slate-200 shrink-0 select-none overflow-y-auto">
        <div className="p-5 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center text-white shadow-md shadow-blue-500/20 shrink-0">
              <Crown className="w-5 h-5 fill-white text-white" />
            </div>
            <div className="min-w-0">
              <h3 className="font-black text-slate-900 text-sm leading-tight truncate">
                {currentClient.nombre.split(' ')[0]}
              </h3>
              <p className="text-blue-600 text-[10px] font-bold truncate">
                {datosColmado.nombre} · {etiquetaCliente}
              </p>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          <button
            onClick={() => {
              vibrate();
              setClientTab('inicio');
            }}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition ${
              clientTab === 'inicio'
                ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                : 'text-slate-600 hover:text-blue-600 hover:bg-blue-50/80'
            }`}
          >
            <Home className="w-4 h-4" />
            <span>Inicio</span>
          </button>

          <button
            onClick={() => {
              vibrate();
              setClientTab('movimientos');
            }}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition ${
              clientTab === 'movimientos' || clientTab === 'historial'
                ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                : 'text-slate-600 hover:text-blue-600 hover:bg-blue-50/80'
            }`}
          >
            <ListOrdered className="w-4 h-4" />
            <span>Historial</span>
          </button>

          <button
            onClick={() => {
              vibrate();
              setClientTab('tarjeta');
            }}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition ${
              clientTab === 'tarjeta'
                ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                : 'text-slate-600 hover:text-blue-600 hover:bg-blue-50/80'
            }`}
          >
            <CreditCard className="w-4 h-4" />
            <span>Mi Tarjeta</span>
          </button>

          <button
            onClick={() => {
              vibrate();
              setClientTab('perfil');
            }}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition ${
              clientTab === 'perfil'
                ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                : 'text-slate-600 hover:text-blue-600 hover:bg-blue-50/80'
            }`}
          >
            <User className="w-4 h-4" />
            <span>Perfil</span>
          </button>

          <button
            type="button"
            onClick={forzarActualizacionYLimpiarCache}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:text-blue-600 hover:bg-blue-50/80 transition cursor-pointer mt-1"
            title="Limpiar caché y forzar actualización"
          >
            <RefreshCw className="w-4 h-4 text-blue-600" />
            <span>Limpiar Caché</span>
          </button>
        </nav>

        <div className="p-4 border-t border-slate-100 bg-slate-50/80 flex items-center justify-between">
          <div className="min-w-0 pr-2">
            <div className="text-xs font-bold text-slate-900 truncate">{currentClient.nombre}</div>
            <div className="text-[10px] text-slate-500 truncate">{etiquetaCliente}</div>
          </div>
          <button
            onClick={onLogout}
            className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
            title="Cerrar Sesión"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Columna de contenido */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#F5F7FB]">
        {/* Cabecera Sticky (Opción A recomendada): siempre visible, z-50, sin transform ni recortes */}
        <header className="bg-white px-4 sm:px-6 py-2.5 pt-[calc(0.625rem+env(safe-area-inset-top))] flex items-center justify-between sticky top-0 z-50 border-b border-slate-200/80 shadow-2xs shrink-0 min-h-[64px]">
          <div className="flex items-center gap-3 min-w-0">
            {/* Avatar de 38px BoopFace */}
            <div className="w-[38px] h-[38px] rounded-full overflow-hidden shrink-0 border border-slate-200/80 bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center">
              <BoopFaceAvatar
                size={38}
                skin={getClientBoopSkin(currentClient.nombre || currentClient.id)}
                interactive={false}
                title={`Avatar de ${currentClient.nombre}`}
              />
            </div>

            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-[#0F172A] leading-tight truncate">
                Hola, {currentClient.nombre}
              </h2>
              <p className="text-xs text-[#64748B] font-medium truncate">
                {datosColmado.nombre || 'Súper Colmado DAVID'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <NotificationBellButton
              rol="cliente"
              clienteId={currentClient.id}
              onClick={() => {
                vibrate();
                onOpenNotificationModal();
              }}
              className="w-[34px] h-[34px] rounded-xl bg-[#F1F5F9] hover:bg-slate-200 text-[#475569] flex items-center justify-center transition active:scale-95 cursor-pointer border-0 shadow-2xs [&_svg]:!w-4 [&_svg]:!h-4 [&_svg]:!text-[#475569]"
            />
          </div>
        </header>

        {/* Contenido scrolleable - Un solo contenedor vertical con fondo uniforme #F5F7FB */}
        <div
          ref={mainScrollRef}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain bg-[#F5F7FB] pb-[calc(3.75rem+env(safe-area-inset-bottom))] lg:pb-12"
        >
          {/* TAB 1: INICIO */}
          {clientTab === 'inicio' && (
            <div className="p-4 sm:p-5 lg:p-6 space-y-5 animate-in fade-in duration-200">
              <NotificationPermissionBanner rol="cliente" />

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-8 space-y-4">
                  {/* Tarjeta de saldo */}
                  <div className="rounded-3xl p-6 sm:p-7 bg-gradient-to-br from-blue-600 via-blue-600 to-indigo-700 text-white shadow-xl shadow-blue-500/20 relative overflow-hidden">
                    <div className="absolute -right-20 -top-24 w-60 h-60 rounded-full border border-white/10 pointer-events-none" />
                    <div className="absolute -right-8 -bottom-28 w-52 h-52 rounded-full border border-white/10 pointer-events-none" />

                    <div className="relative flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-blue-100 tracking-wider uppercase">
                          <CreditCard className="w-3.5 h-3.5 text-blue-200" />
                          <span>Saldo pendiente</span>
                        </div>
                        <div className="flex items-center gap-2 mt-2 flex-wrap">
                          <span className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight whitespace-nowrap tabular-nums">
                            {ocultarMonto(currentClient.saldo)}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              vibrate(8);
                              setShowClientBalance(v => !v);
                            }}
                            className="shrink-0 p-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white transition active:scale-90 touch-manipulation cursor-pointer"
                            aria-label={showClientBalance ? 'Ocultar saldo' : 'Mostrar saldo'}
                            title={showClientBalance ? 'Ocultar saldo' : 'Mostrar saldo'}
                          >
                            {showClientBalance ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4 text-white/70" />}
                          </button>
                        </div>
                      </div>

                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 backdrop-blur-md text-[10px] font-bold text-white shrink-0 mt-0.5">
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            currentClient.saldo <= 0 || currentClient.estadoPago === 'al_dia'
                              ? 'bg-emerald-300'
                              : 'bg-amber-300'
                          }`}
                        ></span>
                        {currentClient.saldo <= 0 || currentClient.estadoPago === 'al_dia'
                          ? 'Al día'
                          : currentClient.estadoPago === 'pendiente'
                          ? 'Pendiente'
                          : 'Sin pagos'}
                      </span>
                    </div>

                    <div className="relative flex items-center gap-1.5 mt-3 text-[10px] font-bold text-blue-100">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Próximo pago: {formatearFechaCorta(currentClient.proximoPago)}</span>
                    </div>

                    <div className="relative flex items-center justify-between text-[11px] font-bold text-blue-100 mt-5 mb-1.5 gap-2 flex-wrap">
                      <span className="whitespace-nowrap tabular-nums">Límite {ocultarMonto(currentClient.limite)}</span>
                      <span className="whitespace-nowrap tabular-nums">
                        Disponible {ocultarMonto(Math.max(0, currentClient.limite - currentClient.saldo))}
                      </span>
                    </div>

                    <div className="relative w-full h-2 rounded-full bg-black/25 overflow-hidden">
                      <div
                        className="h-full bg-amber-400 rounded-full transition-all duration-500"
                        style={{
                          width: `${Math.min(100, (currentClient.saldo / (currentClient.limite || 1)) * 100)}%`
                        }}
                      />
                    </div>
                  </div>

                  {/* Acciones Rápidas */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-black text-slate-900 uppercase tracking-wider">Acciones rápidas</span>
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          vibrate();
                          setClientTab('tarjeta');
                        }}
                        className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl py-2 px-1.5 shadow-sm shadow-blue-500/20 flex flex-col items-center justify-center gap-1 active:scale-95 transition touch-manipulation cursor-pointer"
                      >
                        <CreditCard className="w-4 h-4 shrink-0" />
                        <span className="text-[10px] font-bold leading-none truncate">Mi Tarjeta</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          vibrate();
                          setClientTab('movimientos');
                        }}
                        className="bg-white hover:bg-blue-50/50 text-slate-700 hover:text-blue-600 rounded-xl py-2 px-1.5 border border-slate-200/80 flex flex-col items-center justify-center gap-1 active:scale-95 transition touch-manipulation shadow-2xs cursor-pointer"
                      >
                        <ListOrdered className="w-4 h-4 shrink-0" />
                        <span className="text-[10px] font-bold leading-none truncate">Historial</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          vibrate();
                          setClientTab('perfil');
                        }}
                        className="bg-white hover:bg-blue-50/50 text-slate-700 hover:text-blue-600 rounded-xl py-2 px-1.5 border border-slate-200/80 flex flex-col items-center justify-center gap-1 active:scale-95 transition touch-manipulation shadow-2xs cursor-pointer"
                      >
                        <User className="w-4 h-4 shrink-0" />
                        <span className="text-[10px] font-bold leading-none truncate">Mi Perfil</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          vibrate();
                          onOpenChangePinModal();
                        }}
                        className="bg-white hover:bg-blue-50/50 text-slate-700 hover:text-blue-600 rounded-xl py-2 px-1.5 border border-slate-200/80 flex flex-col items-center justify-center gap-1 active:scale-95 transition touch-manipulation shadow-2xs cursor-pointer"
                      >
                        <Key className="w-4 h-4 shrink-0" />
                        <span className="text-[10px] font-bold leading-none truncate">Cambiar PIN</span>
                      </button>
                    </div>
                  </div>

                  {/* Autorizados */}
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <UserCheck className="w-4 h-4 text-slate-500" />
                        <span className="text-sm font-black text-slate-900">Autorizados</span>
                        <span className="text-[10px] font-bold text-slate-400">({clientAutorizados.length})</span>
                      </div>
                      <button
                        onClick={() => {
                          vibrate();
                          setClientTab('perfil');
                        }}
                        className="text-[11px] font-bold text-slate-600 hover:text-slate-900 transition"
                      >
                        Ver todos →
                      </button>
                    </div>

                    <div className="flex gap-2.5 overflow-x-auto pb-1 -mx-4 px-4 sm:mx-0 sm:px-0 snap-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                      {clientAutorizados.map((a, i) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => {
                            vibrate(8);
                            setClientTab('perfil');
                          }}
                          className="snap-start shrink-0 w-[58px] flex flex-col items-center gap-1 touch-manipulation cursor-pointer group"
                        >
                          <div className="relative">
                            <div
                              className={`w-11 h-11 rounded-full flex items-center justify-center text-xs font-black shadow-2xs ${
                                pastelAvatar[i % pastelAvatar.length]
                              }`}
                            >
                              {inicialesNombre(a.nombre)}
                            </div>
                            <span
                              className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white ${
                                a.bloqueado ? 'bg-red-500' : 'bg-emerald-500'
                              }`}
                            />
                          </div>
                          <span className="text-[10px] font-bold text-slate-700 truncate w-full text-center leading-tight">
                            {a.nombre.split(' ')[0]}
                          </span>
                          <span className="text-[9px] font-medium text-slate-400 truncate w-full text-center leading-tight">
                            {a.bloqueado ? 'Bloqueado' : a.parentesco}
                          </span>
                        </button>
                      ))}

                      <button
                        type="button"
                        onClick={() => {
                          vibrate(8);
                          setClientTab('perfil');
                        }}
                        className="snap-start shrink-0 w-[58px] flex flex-col items-center gap-1 touch-manipulation cursor-pointer group"
                      >
                        <div className="w-11 h-11 rounded-full border-2 border-dashed border-slate-300 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-400 group-hover:text-blue-600 group-hover:border-blue-300 transition-colors">
                          <Plus className="w-4 h-4" />
                        </div>
                        <span className="text-[10px] font-bold text-slate-600 truncate w-full text-center leading-tight">
                          Agregar
                        </span>
                        <span className="text-[9px] font-medium text-slate-400 truncate w-full text-center leading-tight">
                          Nuevo
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Movimientos */}
                  <div className="bg-white rounded-[16px] border border-[#E5E9F0] overflow-hidden">
                    <div className="flex items-center justify-between px-3.5 py-3 border-b border-[#EEF1F6]">
                      <span className="text-[15px] sm:text-[16px] font-bold text-[#0F172A]">Movimientos</span>
                      <div className="flex items-center gap-0.5 bg-[#F1F5F9] p-[3px] rounded-[10px]">
                        {(['hoy', 'ayer', 'todos'] as const).map(f => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => {
                              vibrate(8);
                              setClientHomeFilter(f);
                            }}
                            aria-pressed={clientHomeFilter === f}
                            className={`px-2.5 py-1 rounded-[7px] text-[12px] font-medium transition touch-manipulation cursor-pointer ${
                              clientHomeFilter === f
                                ? 'bg-[#0F172A] text-white shadow-xs'
                                : 'text-[#64748B] hover:text-[#0F172A]'
                            }`}
                          >
                            {f === 'hoy' ? 'Hoy' : f === 'ayer' ? 'Ayer' : 'Todos'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="divide-y divide-[#EEF1F6]">
                      {clientHomeMovimientos.length === 0 ? (
                        <div className="py-8 text-center text-xs text-[#64748B]">
                          {clientHomeFilter === 'todos'
                            ? 'Sin movimientos registrados'
                            : `Sin movimientos de ${clientHomeFilter === 'hoy' ? 'hoy' : 'ayer'}`}
                        </div>
                      ) : (
                        clientHomeMovimientos.slice(0, 5).map(m => (
                          <MovimientoRow
                            key={m.idMov}
                            movimiento={m}
                            showClientBalance={showClientBalance}
                            onOpenReceipt={(mov) => {
                              vibrate(10);
                              setActiveReceipt(mov);
                            }}
                          />
                        ))
                      )}
                    </div>

                    <div className="border-t border-[#EEF1F6] py-3 px-4 text-center">
                      <button
                        type="button"
                        onClick={() => {
                          vibrate(8);
                          setClientTab('movimientos');
                        }}
                        className="text-[14px] font-medium text-[#2563EB] hover:text-blue-700 transition cursor-pointer touch-manipulation inline-block"
                      >
                        Ver todos los movimientos
                      </button>
                    </div>
                  </div>
                </div>

                {/* Columna Lateral */}
                <div className="lg:col-span-4 space-y-4">
                  <div
                    onClick={() => {
                      vibrate();
                      setClientTab('tarjeta');
                    }}
                    className="cursor-pointer bg-gradient-to-br from-blue-700 to-indigo-900 rounded-3xl p-5 text-white shadow-lg relative overflow-hidden group"
                  >
                    <svg
                      className="absolute inset-0 w-full h-full pointer-events-none opacity-40"
                      preserveAspectRatio="none"
                      viewBox="0 0 100 100"
                    >
                      <path d="M 0 65 Q 50 85 100 68 L 100 100 L 0 100 Z" fill="#ff5722" />
                    </svg>
                    <div className="relative z-10 flex justify-between items-center mb-6">
                      <span className="text-[10px] font-bold text-blue-200 uppercase tracking-widest">DÉBITO DAVID VIP</span>
                      <QrCode className="w-5 h-5 text-yellow-300" />
                    </div>
                    <div className="relative z-10">
                      <div className="text-xs uppercase text-slate-200 font-mono font-bold tracking-widest">
                        {currentClient.numeroCuenta || generarNumeroCuentaCliente(currentClient.id)}
                      </div>
                      <div className="text-base font-black truncate uppercase mt-0.5">{currentClient.nombre}</div>
                      <div className="text-[10px] text-emerald-300 font-bold mt-2 flex items-center justify-between">
                        <span>Tarjeta Activa</span>
                        <span className="text-white underline">Ver tarjeta completa →</span>
                      </div>
                    </div>
                  </div>

                  {/* Info negocio */}
                  <div className="bg-gradient-to-br from-slate-900 to-blue-950 text-white rounded-3xl p-5 shadow-md relative overflow-hidden">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-10 h-10 rounded-2xl bg-white/10 backdrop-blur-md flex items-center justify-center">
                        <Store className="w-5 h-5 text-yellow-300" />
                      </div>
                      <div>
                        <h4 className="font-extrabold text-sm text-white">{datosColmado.nombre}</h4>
                        <p className="text-[11px] text-blue-200">{datosColmado.slogan}</p>
                      </div>
                    </div>

                    <div className="space-y-2 text-xs text-blue-100 pt-2 border-t border-white/10">
                      <div className="flex items-start gap-2">
                        <MapPin className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        <span className="leading-snug">{datosColmado.direccion}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-cyan-400 shrink-0" />
                        <span>{datosColmado.horario}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Phone className="w-4 h-4 text-amber-400 shrink-0" />
                        <span>Tel: {datosColmado.telefono}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 mt-4 pt-3 border-t border-white/10">
                      <a
                        href={`tel:${datosColmado.telefono.replace(/[^0-9]/g, '')}`}
                        className="py-2 px-3 rounded-xl bg-white/15 hover:bg-white/25 active:scale-95 text-xs font-bold text-white flex items-center justify-center gap-1.5 transition text-center"
                      >
                        <Phone className="w-3.5 h-3.5 text-yellow-300" />
                        Llamar
                      </a>

                      <a
                        href={`https://api.whatsapp.com/send?phone=${normalizarTelefonoWhatsApp(
                          datosColmado.whatsapp
                        )}&text=${encodeURIComponent('Hola, me comunico desde la app de ' + datosColmado.nombre)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="py-2 px-3 rounded-xl bg-[#25D366] hover:bg-[#20ba5a] active:scale-95 text-xs font-bold text-white flex items-center justify-center gap-1.5 transition text-center shadow-md shadow-emerald-500/20"
                      >
                        <WhatsAppIcon className="w-3.5 h-3.5" />
                        <span>WhatsApp</span>
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: MOVIMIENTOS */}
          {(clientTab === 'movimientos' || clientTab === 'historial') && (
            <div className="p-4 sm:p-5 lg:p-6 space-y-5 animate-in fade-in duration-200">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-4 space-y-4">
                  <div className="rounded-3xl p-6 bg-gradient-to-br from-blue-600 via-blue-600 to-indigo-700 text-white shadow-xl shadow-blue-500/20">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-blue-100 tracking-wider uppercase">
                      <CreditCard className="w-4 h-4 text-blue-200" />
                      <span>TU DEUDA ACTUAL</span>
                    </div>

                    <div className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight mt-1 mb-4 whitespace-nowrap tabular-nums">
                      RD$ {currentClient.saldo.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="bg-white/10 rounded-2xl p-3 border border-white/10 backdrop-blur-xs">
                        <div className="text-[10px] font-bold text-blue-200 uppercase tracking-wider mb-0.5 whitespace-nowrap">
                          TOTAL FIADO
                        </div>
                        <div className="text-xs sm:text-sm font-black text-white whitespace-nowrap tabular-nums">
                          RD$ {clientTotalFiado.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </div>
                      </div>

                      <div className="bg-white/10 rounded-2xl p-3 border border-white/10 backdrop-blur-xs">
                        <div className="text-[10px] font-bold text-blue-200 uppercase tracking-wider mb-0.5 whitespace-nowrap">
                          TOTAL ABONADO
                        </div>
                        <div className="text-xs sm:text-sm font-black text-emerald-300 whitespace-nowrap tabular-nums">
                          RD$ {clientTotalAbonado.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </div>
                      </div>

                      {clientTotalContado > 0 && (
                        <div className="bg-white/10 rounded-2xl p-3 border border-white/10 backdrop-blur-xs col-span-2">
                          <div className="text-[10px] font-bold text-blue-200 uppercase tracking-wider mb-0.5 whitespace-nowrap">
                            PAGADO DE CONTADO (CAJA)
                          </div>
                          <div className="text-xs sm:text-sm font-black text-sky-200 whitespace-nowrap tabular-nums">
                            RD$ {clientTotalContado.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl p-2.5 border border-slate-100 shadow-xs space-y-2">
                    <div className="text-[11px] font-black text-slate-500 uppercase px-1">Filtrar por tipo</div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {([
                        'todos',
                        'Fiado',
                        'Abono',
                        ...(clientTotalContado > 0 ? ['Contado'] : [])
                      ] as const).map(f => (
                        <button
                          key={f}
                          onClick={() => {
                            vibrate();
                            setClientHistorialFiltro(f as any);
                          }}
                          className={`flex-1 min-w-[70px] py-2 rounded-xl text-xs font-bold transition ${
                            clientHistorialFiltro === f
                              ? 'bg-blue-600 text-white shadow-xs'
                              : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {f === 'todos' ? 'Todos' : f === 'Fiado' ? 'Fiados' : f === 'Abono' ? 'Abonos' : 'Contado'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl p-3 border border-slate-100 shadow-xs space-y-3">
                    <DateRangePicker
                      range={clientDateRange}
                      onChange={setClientDateRange}
                      totalFilteredCount={filteredClientMovimientos.length}
                      totalUnfilteredCount={clientMovimientos.length}
                    />

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          vibrate(15);
                          const fiados = filteredClientMovimientos.filter(m => m.tipo === 'Fiado');
                          if (fiados.length === 0) {
                            showToast('Sin gastos', 'No hay compras registradas en el periodo', 'warning');
                            return;
                          }
                          const { generarGastosQuincenaPDF } = await import('../utils/pdfGenerator');
                          generarGastosQuincenaPDF(filteredClientMovimientos, {
                            nombreCliente: currentClient.nombre,
                            telefonoCliente: currentClient.telefono
                          });
                          showToast('PDF Quincena', 'Descargando gastos...', 'success');
                        }}
                        className="py-2.5 px-2 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs transition active:scale-95"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Gastos (PDF)</span>
                      </button>

                      <button
                        type="button"
                        onClick={async () => {
                          vibrate(15);
                          if (filteredClientMovimientos.length === 0) {
                            showToast('Sin movimientos', 'No hay registros para exportar', 'warning');
                            return;
                          }
                          const { generarReporteHistorialPDF } = await import('../utils/pdfGenerator');
                          generarReporteHistorialPDF(filteredClientMovimientos, clientHistorialFiltro, currentClient.saldo);
                          showToast('PDF Generado', `Descargando reporte...`, 'success');
                        }}
                        className="py-2.5 px-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs transition active:scale-95"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Reporte (PDF)</span>
                      </button>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-8 bg-white rounded-[16px] border border-[#E5E9F0] overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-[#EEF1F6]">
                    <h3 className="text-[15px] sm:text-[16px] font-bold text-[#0F172A]">Registro de Operaciones</h3>
                    <span className="text-[12px] font-medium text-[#64748B]">{filteredClientMovimientos.length} registros</span>
                  </div>

                  {clientGroupedMovimientos.length === 0 ? (
                    <div className="py-12 text-center text-[#64748B] text-xs">
                      No hay movimientos para los filtros o fechas seleccionadas
                    </div>
                  ) : (
                    <div className="divide-y divide-[#EEF1F6]">
                      {clientGroupedMovimientos.map(group => (
                        <div key={group.label}>
                          <div className="px-[14px] py-1.5 bg-[#F8FAFC] border-b border-[#EEF1F6] flex items-center justify-between text-[11px] font-semibold text-[#64748B] uppercase tracking-wider">
                            <span>{group.label}</span>
                            <span className="text-[10px] font-normal text-[#94A3B8]">
                              {group.items.length} {group.items.length === 1 ? 'movimiento' : 'movimientos'}
                            </span>
                          </div>

                          <div className="divide-y divide-[#EEF1F6]">
                            {group.items.map(m => (
                              <MovimientoRow
                                key={m.idMov}
                                movimiento={m}
                                showClientBalance={showClientBalance}
                                onOpenReceipt={(mov) => {
                                  vibrate(10);
                                  setActiveReceipt(mov);
                                }}
                              />
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: TARJETA */}
          {clientTab === 'tarjeta' && (
            <div className="p-4 sm:p-5 lg:p-6 space-y-5 animate-in fade-in duration-200">
              <div className="text-center md:text-left mb-2">
                <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">Mi Tarjeta VIP Digital</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Toca la tarjeta para girarla y ver tu código QR al reverso · NFC siempre activo
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-6 space-y-4">
                  <ClientVipCard cliente={currentClient} datosColmado={datosColmado} />

                  <button
                    onClick={() => {
                      vibrate();
                      onOpenQrModal(currentClient);
                    }}
                    className="w-full py-4 bg-blue-600 hover:bg-blue-700 active:scale-98 text-white font-bold rounded-2xl text-base shadow-lg shadow-blue-500/25 flex items-center justify-center gap-2.5 transition"
                  >
                    <QrCode className="w-5 h-5" />
                    <span>Mostrar código QR en pantalla completa</span>
                  </button>
                </div>

                <div className="lg:col-span-6 space-y-4">
                  <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-100 shadow-xs">
                    <div className="text-xs font-black text-slate-800 uppercase tracking-wider mb-3">
                      DATOS DE LA TARJETA
                    </div>

                    <div className="divide-y divide-slate-100 text-xs">
                      <div className="py-2.5 flex justify-between items-center">
                        <span className="text-slate-500 font-medium">Titular de la cuenta</span>
                        <span className="font-bold text-slate-900">{currentClient.nombre}</span>
                      </div>

                      <div className="py-2.5 flex justify-between items-center">
                        <span className="text-slate-500 font-medium">Número de Cuenta</span>
                        <span className="font-mono font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-lg border border-blue-200/80">
                          {currentClient.numeroCuenta || generarNumeroCuentaCliente(currentClient.id)}
                        </span>
                      </div>

                      <div className="py-2.5 flex justify-between items-center">
                        <span className="text-slate-500 font-medium">Tipo de Tarjeta</span>
                        <span className="font-bold text-blue-700">Débito VIP Colmado DAVID</span>
                      </div>

                      <div className="py-2.5 flex justify-between items-center">
                        <span className="text-slate-500 font-medium">Emitida por</span>
                        <span className="font-black text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-lg border border-amber-200">
                          DB (David&apos;s Business Group)
                        </span>
                      </div>

                      <div className="py-2.5 flex justify-between items-center">
                        <span className="text-slate-500 font-medium">Límite de Fiado</span>
                        <span className="font-bold text-slate-900">
                          RD$ {currentClient.limite.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                        </span>
                      </div>

                      <div className="py-2.5 flex justify-between items-center">
                        <span className="text-slate-500 font-medium">Saldo Disponible</span>
                        <span className="font-bold text-emerald-600">
                          RD${' '}
                          {Math.max(0, currentClient.limite - currentClient.saldo).toLocaleString('en-US', {
                            minimumFractionDigits: 2
                          })}
                        </span>
                      </div>

                      <div className="py-2.5 flex justify-between items-center">
                        <span className="text-slate-500 font-medium">Estado / Sensor NFC</span>
                        <span className="font-bold text-emerald-600 flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping"></span>
                          Activa · NFC Siempre Activo
                        </span>
                      </div>

                      <div className="py-2.5 flex justify-between items-center flex-wrap gap-2 pt-3 border-t border-slate-100">
                        <div>
                          <span className="text-slate-700 font-bold block text-xs">Clave de Seguridad</span>
                          <span className="text-[10px] text-slate-400">PIN de 4 dígitos para acceder</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            vibrate();
                            onOpenChangePinModal();
                          }}
                          className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg font-bold text-[11px] flex items-center gap-1 border border-blue-200/80 transition active:scale-95 shadow-2xs cursor-pointer touch-manipulation"
                        >
                          <Key className="w-3 h-3 text-blue-600" />
                          <span>Cambiar PIN</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="bg-blue-50/70 border border-blue-200/80 rounded-2xl p-4 text-xs text-blue-900 space-y-1.5">
                    <div className="font-bold flex items-center gap-1.5 text-blue-800">
                      <Shield className="w-4 h-4 text-blue-600" />
                      Esta tarjeta es emitida por DB (David&apos;s Business Group)
                    </div>
                    <p className="text-[11px] text-blue-800 leading-relaxed">
                      Solo tú y las personas que tengas agregadas en <strong>Personal Autorizado</strong> pueden comprar con tu tarjeta. Toca la tarjeta arriba para girarla y mostrar tu código QR en caja.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: PERFIL (APPLE DESIGN SPECIFICATION) */}
          {clientTab === 'perfil' && (
            <div className="p-4 sm:p-5 lg:p-6 space-y-6 animate-in fade-in duration-200">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                
                {/* Columna Izquierda: Perfil, Cuenta, Legal y Contacto */}
                <div className="lg:col-span-5 space-y-5">
                  
                  {/* TARJETA ÚNICA DE PERFIL (Blanco y Azul) */}
                  <div className="bg-white rounded-[16px] p-[14px] border border-[#E5E9F0] shadow-xs space-y-3">
                    {/* Fila superior: foto a la izquierda y datos a la derecha */}
                    <div className="flex items-center gap-[14px]">
                      {/* Avatar BoopFace interactivo 80x80px */}
                      <div className="shrink-0 w-20 h-20">
                        <div
                          className="w-20 h-20 rounded-full border-[3px] border-[#EAF1FF] overflow-hidden flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100 shadow-sm"
                          title="¡Toca o jala tu avatar BoopFace!"
                        >
                          <BoopFaceAvatar
                            size={78}
                            skin={getClientBoopSkin(currentClient.nombre || currentClient.id)}
                            interactive={true}
                            autoReactOnClick={true}
                            title="¡Toca o jala tu avatar BoopFace!"
                          />
                        </div>
                      </div>

                      {/* Nombre completo y etiqueta Cliente VIP */}
                      <div className="min-w-0 flex-1">
                        <h3 className="text-[16px] font-medium text-[#0F172A] leading-snug line-clamp-2">
                          {currentClient.nombre}
                        </h3>
                        <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#FEF3C7] text-[#92400E]">
                            <Star className="w-3 h-3 fill-[#92400E] text-[#92400E]" />
                            <span>{etiquetaCliente || 'Cliente VIP'}</span>
                          </span>

                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                            <span>🤖 Avatar BoopFace</span>
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Franja del número de cuenta */}
                    <div className="w-full bg-[#EAF1FF] rounded-[10px] p-[8px_10px] flex items-center justify-between">
                      <div className="flex items-center gap-2 min-w-0">
                        <CreditCard className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                        <span className="font-mono text-[13px] font-medium text-[#1D4ED8] truncate">
                          {currentClient.numeroCuenta || generarNumeroCuentaCliente(currentClient.id)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={handleCopiarCuenta}
                        className="flex items-center gap-1 text-[11px] font-medium text-[#1D4ED8] hover:text-blue-800 transition active:scale-95 shrink-0 ml-2 cursor-pointer p-0.5 rounded"
                        title="Copiar número de cuenta"
                        aria-label="Copiar número de cuenta"
                      >
                        {copiadoCuenta ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            <span className="text-emerald-700 font-bold">Copiado</span>
                          </>
                        ) : (
                          <Copy className="w-3.5 h-3.5 text-[#1D4ED8]" />
                        )}
                      </button>
                    </div>

                    {/* Separador */}
                    <div className="border-t border-[#EEF1F6]" />

                    {/* Fila Teléfono */}
                    <div className="flex items-center justify-between text-xs py-0.5">
                      <div className="flex items-center gap-2 text-[#64748B]">
                        <div className="w-6 h-6 rounded-md bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                          <Phone className="w-3.5 h-3.5" />
                        </div>
                        <span className="text-[13px]">Teléfono</span>
                      </div>
                      <span className="font-mono text-[13px] font-medium text-[#0F172A]">
                        {currentClient.telefono}
                      </span>
                    </div>

                    {/* Fila PIN */}
                    <div className="flex items-center justify-between text-xs py-0.5 gap-2 whitespace-nowrap">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-6 h-6 rounded-md bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                          <Lock className="w-3.5 h-3.5" />
                        </div>
                        <span className="text-[13px] text-[#64748B] shrink-0">PIN</span>
                        <span className="font-mono font-medium text-[#0F172A] text-sm shrink-0">
                          {showClientPin ? currentClient.pin : '••••'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowClientPin(!showClientPin)}
                          className="text-slate-400 hover:text-slate-600 p-1 rounded-md hover:bg-slate-100 transition active:scale-95 cursor-pointer shrink-0"
                          title={showClientPin ? 'Ocultar PIN' : 'Mostrar PIN'}
                          aria-label={showClientPin ? 'Ocultar PIN' : 'Mostrar PIN'}
                        >
                          {showClientPin ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          vibrate();
                          onOpenChangePinModal();
                        }}
                        className="h-[32px] px-2.5 bg-[#EAF1FF] hover:bg-blue-100 text-[#1D4ED8] rounded-[8px] font-medium text-xs flex items-center gap-1 transition active:scale-95 shrink-0 cursor-pointer"
                        aria-label="Cambiar PIN de seguridad"
                      >
                        <Key className="w-3.5 h-3.5 text-[#1D4ED8]" />
                        <span>Cambiar PIN</span>
                      </button>
                    </div>
                  </div>

                  {/* LEGAL Y PRIVACIDAD */}
                  <div className="space-y-1.5">
                    <div className="px-1 text-[11px] font-bold text-[#64748B] uppercase tracking-wider">
                      Legal y Privacidad
                    </div>
                    <div className="bg-white rounded-[16px] border border-[#E5E9F0] shadow-xs divide-y divide-[#EEF1F6] overflow-hidden text-xs">
                      {/* Fila Términos y Condiciones */}
                      <button
                        type="button"
                        onClick={() => {
                          vibrate(8);
                          setIsTerminosOpen(true);
                        }}
                        className="w-full p-[10px_12px] flex items-center justify-between text-left hover:bg-slate-50 active:bg-slate-100 transition touch-manipulation cursor-pointer group"
                      >
                        <div className="flex items-center gap-3 min-w-0 pr-2">
                          <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
                            <ShieldCheck className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-[13px] font-medium text-[#0F172A] leading-tight truncate">
                              Términos y condiciones
                            </div>
                            <div className="text-[12px] text-[#64748B] truncate mt-0.5 leading-snug">
                              Licencia, privacidad y derechos
                            </div>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-blue-600 shrink-0" />
                      </button>

                      {/* Fila Cifrado y Seguridad Local */}
                      <div className="p-[10px_12px] flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0 pr-2">
                          <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                            <Lock className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-[13px] font-medium text-[#0F172A] leading-tight truncate">
                              Cifrado y seguridad local
                            </div>
                            <div className="text-[12px] text-[#64748B] truncate mt-0.5 leading-snug">
                              Protección con PIN
                            </div>
                          </div>
                        </div>
                        <span
                          style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
                          className="px-2.5 py-0.5 rounded-full bg-[#DCFCE7] text-[#166534] text-[11px] font-bold whitespace-nowrap shrink-0"
                        >
                          Activo
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Grupo 3: DATOS DEL COLMADO (Blanco con Azul) */}
                  <div className="bg-white rounded-3xl p-5 border border-blue-200/80 shadow-xs text-slate-900 relative overflow-hidden">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-10 h-10 rounded-2xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0">
                        <Store className="w-5 h-5 text-blue-600" />
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-extrabold text-sm text-slate-900 tracking-tight truncate">{datosColmado.nombre}</h4>
                        <p className="text-[11px] text-blue-600 font-semibold truncate">{datosColmado.slogan}</p>
                      </div>
                    </div>

                    <div className="space-y-2.5 text-xs text-slate-700 pt-2.5 border-t border-slate-100">
                      <div className="flex items-start gap-2.5">
                        <MapPin className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                        <span className="leading-snug">{datosColmado.direccion}</span>
                      </div>

                      <div className="flex items-start gap-2.5">
                        <Clock className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                        <span className="leading-snug">
                          {datosColmado.horario} ({datosColmado.diasAtencion})
                        </span>
                      </div>

                      <div className="flex items-start gap-2.5">
                        <Phone className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                        <span className="leading-snug">Tel: {datosColmado.telefono}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 mt-4 pt-3 border-t border-slate-100">
                      <a
                        href={`tel:${datosColmado.telefono.replace(/[^0-9]/g, '')}`}
                        className="py-2.5 px-3 rounded-xl bg-blue-50 hover:bg-blue-100 active:scale-95 text-xs font-bold text-blue-700 flex items-center justify-center gap-1.5 transition text-center border border-blue-200"
                      >
                        <Phone className="w-3.5 h-3.5 text-blue-600" />
                        <span>Llamar</span>
                      </a>

                      <a
                        href={`https://api.whatsapp.com/send?phone=${normalizarTelefonoWhatsApp(
                          datosColmado.whatsapp
                        )}&text=${encodeURIComponent('Hola, me comunico desde la app de ' + datosColmado.nombre)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="py-2.5 px-3 rounded-xl bg-[#25D366] hover:bg-[#20ba5a] active:scale-95 text-xs font-bold text-white flex items-center justify-center gap-1.5 transition text-center shadow-md shadow-emerald-500/20"
                      >
                        <WhatsAppIcon className="w-3.5 h-3.5" />
                        <span>WhatsApp</span>
                      </a>
                    </div>
                  </div>
                </div>

                {/* Columna Derecha: PERSONAL AUTORIZADO (Blanco y Azul) */}
                <div className="lg:col-span-7 bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/80 shadow-xs space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="text-xs sm:text-sm font-black text-slate-900 uppercase tracking-wider flex items-center gap-1.5 whitespace-nowrap">
                        <Users className="w-4 h-4 text-blue-600 shrink-0" />
                        <span>Personal Autorizado</span>
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                        Personas autorizadas para fiar a tu nombre.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        vibrate(10);
                        pedirPinParaAccion({
                          titulo: 'Agregar Autorizado',
                          subtitulo: 'Ingresa tu PIN de 4 dígitos para permitir que otra persona retire fiado a tu nombre.',
                          accionTexto: 'Continuar',
                          onConfirm: () => {
                            onOpenAuthModal({
                              isOpen: true,
                              modo: 'agregar',
                              autorizado: null,
                              targetClienteId: currentClient.id,
                              esCliente: true
                            });
                          }
                        });
                      }}
                      className="py-1.5 px-3 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white rounded-xl font-bold text-xs flex items-center gap-1 shrink-0 whitespace-nowrap shadow-sm cursor-pointer"
                      aria-label="Agregar persona autorizada"
                      title="Agregar persona autorizada"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Agregar</span>
                    </button>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {clientAutorizados.length === 0 ? (
                      <div className="py-8 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 p-6 flex flex-col items-center justify-center">
                        <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mb-2.5 shadow-2xs border border-blue-100">
                          <Users className="w-6 h-6" />
                        </div>
                        <p className="text-xs font-bold text-slate-800">Sin personas autorizadas</p>
                        <p className="text-[11px] text-slate-500 max-w-xs mt-0.5 mb-3">
                          Agrega a familiares o allegados con permiso para retirar fiados a tu nombre.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            vibrate(10);
                            pedirPinParaAccion({
                              titulo: 'Agregar Autorizado',
                              subtitulo: 'Ingresa tu PIN de 4 dígitos para permitir que otra persona retire fiado a tu nombre.',
                              accionTexto: 'Continuar',
                              onConfirm: () => {
                                onOpenAuthModal({
                                  isOpen: true,
                                  modo: 'agregar',
                                  autorizado: null,
                                  targetClienteId: currentClient.id,
                                  esCliente: true
                                });
                              }
                            });
                          }}
                          className="bg-blue-600 hover:bg-blue-700 active:scale-95 text-white py-1.5 px-3.5 rounded-xl font-bold transition shadow-sm flex items-center gap-1 cursor-pointer touch-manipulation text-xs"
                          aria-label="Agregar autorizado"
                          title="Agregar autorizado"
                        >
                          <Plus className="w-3.5 h-3.5 text-white" />
                          <span>Agregar</span>
                        </button>
                      </div>
                    ) : (
                      clientAutorizados.map(a => {
                        const esTitular = a.parentesco.toLowerCase() === 'titular';
                        return (
                          <div key={a.id} className="py-3.5 flex items-center justify-between gap-3">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-sm text-slate-900 truncate">{a.nombre}</span>
                                {a.bloqueado ? (
                                  <span className="text-[10px] bg-rose-50 text-rose-700 font-bold px-2 py-0.5 rounded-md whitespace-nowrap shrink-0 border border-rose-200">
                                    Bloqueado
                                  </span>
                                ) : (
                                  <span
                                    style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
                                    className="text-[10px] bg-emerald-50 text-emerald-700 font-bold px-2 py-0.5 rounded-md whitespace-nowrap shrink-0 border border-emerald-200"
                                  >
                                    Activo
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-slate-500 flex items-center gap-2 mt-0.5">
                                <span className="font-semibold text-slate-700">{a.parentesco}</span>
                                {a.telefono && <span>· Tel: {a.telefono}</span>}
                              </div>
                            </div>

                            {esTitular ? (
                              <span className="text-[10px] bg-blue-50 text-blue-700 px-2.5 py-1 rounded-full font-black tracking-wide whitespace-nowrap shrink-0 border border-blue-200">
                                TITULAR
                              </span>
                            ) : (
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    vibrate(10);
                                    const nuevoEstado = !a.bloqueado;
                                    pedirPinParaAccion({
                                      titulo: nuevoEstado ? 'Bloquear Autorizado' : 'Desbloquear Autorizado',
                                      subtitulo: `Ingresa tu PIN de 4 dígitos para ${nuevoEstado ? 'bloquear' : 'desbloquear'} a ${a.nombre}.`,
                                      accionTexto: nuevoEstado ? 'Bloquear' : 'Desbloquear',
                                      onConfirm: async () => {
                                        await store.bloquearAutorizado(a.id, nuevoEstado, true);
                                        setClientAutorizados(store.getAutorizadosDeCliente(currentClient.id));
                                        showToast(
                                          nuevoEstado ? 'Autorizado bloqueado' : 'Autorizado activo',
                                          nuevoEstado
                                            ? `${a.nombre} ya no podrá retirar fiado`
                                            : `${a.nombre} puede retirar fiado`,
                                          nuevoEstado ? 'warning' : 'success'
                                        );
                                      }
                                    });
                                  }}
                                  aria-label={a.bloqueado ? `Desbloquear a ${a.nombre}` : `Bloquear a ${a.nombre}`}
                                  title={a.bloqueado ? `Desbloquear a ${a.nombre}` : `Bloquear a ${a.nombre}`}
                                  className={`p-2 rounded-xl text-xs font-bold flex items-center gap-1 transition cursor-pointer active:scale-95 border ${
                                    a.bloqueado
                                      ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                                      : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                                  }`}
                                >
                                  {a.bloqueado ? <Unlock className="w-3.5 h-3.5 text-amber-700" /> : <Lock className="w-3.5 h-3.5 text-slate-600" />}
                                  <span className="hidden sm:inline text-[11px]">{a.bloqueado ? 'Desbloquear' : 'Bloquear'}</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    vibrate();
                                    pedirPinParaAccion({
                                      titulo: 'Editar Autorizado',
                                      subtitulo: `Ingresa tu PIN de 4 dígitos para modificar a ${a.nombre}.`,
                                      accionTexto: 'Continuar',
                                      onConfirm: () => {
                                        onOpenAuthModal({
                                          isOpen: true,
                                          modo: 'editar',
                                          autorizado: a,
                                          targetClienteId: currentClient.id,
                                          esCliente: true
                                        });
                                      }
                                    });
                                  }}
                                  aria-label={`Editar a ${a.nombre}`}
                                  title={`Editar a ${a.nombre}`}
                                  className="p-2 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 flex items-center justify-center transition cursor-pointer active:scale-95"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    vibrate();
                                    if (!window.confirm(`¿Seguro que deseas eliminar a "${a.nombre}" (${a.parentesco}) de tu personal autorizado?`)) {
                                      return;
                                    }
                                    pedirPinParaAccion({
                                      titulo: 'Eliminar Autorizado',
                                      subtitulo: `Ingresa tu PIN de 4 dígitos para remover el permiso a ${a.nombre}.`,
                                      accionTexto: 'Eliminar',
                                      onConfirm: () => {
                                        onOpenDeleteAuthModal({
                                          autorizado: a,
                                          targetClienteId: currentClient.id,
                                          esCliente: true
                                        });
                                      }
                                    });
                                  }}
                                  aria-label={`Eliminar a ${a.nombre}`}
                                  title={`Eliminar a ${a.nombre}`}
                                  className="p-2 ml-1.5 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 flex items-center justify-center transition cursor-pointer active:scale-95"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>

              {/* Botones de Cerrar sesión y Forzar actualización abajo del todo */}
              <div className="pt-2 max-w-sm sm:max-w-md mx-auto space-y-2">
                <button
                  type="button"
                  onClick={onLogout}
                  className="w-full py-3 bg-[#FEE2E2] hover:bg-rose-100 active:scale-[0.98] text-[#B91C1C] font-bold rounded-2xl text-xs sm:text-sm flex items-center justify-center gap-2 border border-rose-200/60 transition cursor-pointer shadow-2xs"
                >
                  <LogOut className="w-4 h-4 text-[#B91C1C]" />
                  <span>Cerrar sesión</span>
                </button>

                <div className="text-center pt-0.5">
                  <button
                    type="button"
                    onClick={forzarActualizacionYLimpiarCache}
                    className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 hover:text-blue-600 transition cursor-pointer hover:underline py-1"
                    title="Forzar actualización y limpiar caché local"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-slate-400" />
                    <span>Forzar actualización / Limpiar caché</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Nav Client (móvil: fija a toda la anchura, fondo blanco limpio #FFFFFF, altura compacta) */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 w-full bg-[#FFFFFF] border-t border-[#E5E9F0] px-3 pt-1 pb-[calc(0.25rem+env(safe-area-inset-bottom))] flex items-center justify-around z-40 shadow-sm">
          <button
            type="button"
            onClick={() => {
              vibrate();
              setClientTab('inicio');
            }}
            className={`flex-1 flex flex-col items-center py-0.5 text-[10px] font-bold transition touch-manipulation cursor-pointer ${
              clientTab === 'inicio' ? 'text-[#2563EB]' : 'text-[#94A3B8] hover:text-[#64748B]'
            }`}
          >
            <Home className={`w-[18px] h-[18px] mb-0.5 ${clientTab === 'inicio' ? 'text-[#2563EB]' : 'text-[#94A3B8]'}`} />
            <span className="leading-tight">Inicio</span>
          </button>

          <button
            type="button"
            onClick={() => {
              vibrate();
              setClientTab('tarjeta');
            }}
            className={`flex-1 flex flex-col items-center py-0.5 text-[10px] font-bold transition touch-manipulation cursor-pointer ${
              clientTab === 'tarjeta' ? 'text-[#2563EB]' : 'text-[#94A3B8] hover:text-[#64748B]'
            }`}
          >
            <CreditCard className={`w-[18px] h-[18px] mb-0.5 ${clientTab === 'tarjeta' ? 'text-[#2563EB]' : 'text-[#94A3B8]'}`} />
            <span className="leading-tight">Card</span>
          </button>

          <button
            type="button"
            onClick={() => {
              vibrate();
              setClientTab('movimientos');
            }}
            className={`flex-1 flex flex-col items-center py-0.5 text-[10px] font-bold transition touch-manipulation cursor-pointer ${
              clientTab === 'movimientos' || clientTab === 'historial'
                ? 'text-[#2563EB]'
                : 'text-[#94A3B8] hover:text-[#64748B]'
            }`}
          >
            <ListOrdered
              className={`w-[18px] h-[18px] mb-0.5 ${
                clientTab === 'movimientos' || clientTab === 'historial' ? 'text-[#2563EB]' : 'text-[#94A3B8]'
              }`}
            />
            <span className="leading-tight truncate">Historial</span>
          </button>

          <button
            type="button"
            onClick={() => {
              vibrate();
              setClientTab('perfil');
            }}
            className={`flex-1 flex flex-col items-center py-0.5 text-[10px] font-bold transition touch-manipulation cursor-pointer ${
              clientTab === 'perfil' ? 'text-[#2563EB]' : 'text-[#94A3B8] hover:text-[#64748B]'
            }`}
          >
            <User className={`w-[18px] h-[18px] mb-0.5 ${clientTab === 'perfil' ? 'text-[#2563EB]' : 'text-[#94A3B8]'}`} />
            <span className="leading-tight">Perfil</span>
          </button>
        </nav>
      </div>

      {/* POPUP TARJETA NFC */}
      {isNfcCardPopupOpen && currentClient && (
        <div
          onClick={() => setIsNfcCardPopupOpen(false)}
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200"
        >
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md space-y-4 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between text-white px-1">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
                <Wifi className="w-4 h-4 text-emerald-400" />
                <span className="text-xs font-black uppercase tracking-wider text-emerald-300">
                  Tarjeta NFC Detectada
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsNfcCardPopupOpen(false)}
                className="px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition"
              >
                Cerrar ✕
              </button>
            </div>

            <ClientVipCard cliente={currentClient} datosColmado={datosColmado} />

            <p className="text-center text-[11px] font-bold text-slate-300">
              Toca la tarjeta para girarla y ver el código QR e información en la parte de atrás
            </p>
          </div>
        </div>
      )}

      {/* MODAL DE CONFIRMACIÓN DE PIN PARA CAMBIOS DE AUTORIZADOS */}
      <ConfirmPinModal
        isOpen={pinConfirmModal.isOpen}
        titulo={pinConfirmModal.titulo}
        subtitulo={pinConfirmModal.subtitulo}
        accionTexto={pinConfirmModal.accionTexto}
        clienteId={currentClient.id}
        onClose={() => setPinConfirmModal(prev => ({ ...prev, isOpen: false }))}
        onSuccess={pinConfirmModal.onSuccess}
      />

      {/* MODAL DE TÉRMINOS Y CONDICIONES (APPLE DESIGN) */}
      <ClientTerminosModal
        isOpen={isTerminosOpen}
        onClose={() => setIsTerminosOpen(false)}
        datosColmado={datosColmado}
      />
    </div>
  );
};
