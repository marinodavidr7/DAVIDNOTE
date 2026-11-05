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
  Camera,
  ChevronRight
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
  esCompraContado
} from '../types';
import { formatearFechaCorta, obtenerFechaLocalIso } from '../utils/paymentCycle';
import {
  generarReporteHistorialPDF,
  generarGastosQuincenaPDF
} from '../utils/pdfGenerator';
import { normalizarTelefonoWhatsApp } from '../utils/whatsapp';
import { NotificationBellButton } from './NotificationBellButton';
import { NotificationPermissionBanner } from './NotificationPermissionBanner';
import { ClientVipCard } from './ClientVipCard';
import { DateRangePicker, DateRange } from './DateRangePicker';
import { WhatsAppIcon } from './WhatsAppButton';
import { ConfirmPinModal } from './ConfirmPinModal';
import { ClientTerminosModal } from './ClientTerminosModal';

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
  setActiveReceipt,
  showToast,
  vibrate
}) => {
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
  const [subiendoFoto, setSubiendoFoto] = useState(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const handleFotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showToast('Archivo no válido', 'Por favor selecciona una imagen (JPG, PNG, WebP).', 'error');
      return;
    }

    setSubiendoFoto(true);
    try {
      const reader = new FileReader();
      reader.onload = (event) => {
        const src = event.target?.result as string;
        const img = new Image();
        img.onload = async () => {
          try {
            const canvas = document.createElement('canvas');
            const maxSize = 400;
            let { width, height } = img;
            if (width > height) {
              if (width > maxSize) {
                height = Math.round((height * maxSize) / width);
                width = maxSize;
              }
            } else {
              if (height > maxSize) {
                width = Math.round((width * maxSize) / height);
                height = maxSize;
              }
            }
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (ctx) {
              ctx.drawImage(img, 0, 0, width, height);
              const compressed = canvas.toDataURL('image/jpeg', 0.85);

              await store.actualizarFotoCliente(currentClient.id, compressed);
              if (setCurrentClient) {
                setCurrentClient((prev: any) => ({ ...prev, foto: compressed }));
              }
              vibrate(15);
              showToast('Foto Actualizada', 'Tu foto de perfil se ha guardado correctamente.', 'success');
            }
          } catch (compErr) {
            console.error('Error comprimiendo foto:', compErr);
            showToast('Error', 'No se pudo procesar la imagen.', 'error');
          } finally {
            setSubiendoFoto(false);
          }
        };
        img.onerror = () => {
          setSubiendoFoto(false);
          showToast('Error', 'No se pudo cargar la imagen seleccionada.', 'error');
        };
        img.src = src;
      };
      reader.readAsDataURL(file);
    } catch (err) {
      setSubiendoFoto(false);
      showToast('Error', 'Hubo un fallo al subir la foto.', 'error');
    }
  };

  const handleEliminarFoto = async () => {
    vibrate(10);
    await store.actualizarFotoCliente(currentClient.id, '');
    if (setCurrentClient) {
      setCurrentClient((prev: any) => ({ ...prev, foto: '' }));
    }
    showToast('Foto Eliminada', 'Se ha restablecido el avatar por defecto.', 'info');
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
    <div className="flex-1 flex flex-col lg:flex-row bg-[#f8fafc] h-[100dvh] lg:h-screen w-full max-w-5xl lg:max-w-none mx-auto lg:mx-0 relative overflow-hidden lg:my-0 lg:rounded-none lg:border-0 lg:shadow-none">
      {/* Sidebar fijo (solo desktop, lg+) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 bg-slate-900 border-r border-slate-800 shrink-0 select-none overflow-y-auto">
        <div className="p-5 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center text-white shadow-md shadow-blue-500/20 shrink-0">
              <Crown className="w-5 h-5 fill-white text-white" />
            </div>
            <div className="min-w-0">
              <h3 className="font-black text-white text-sm leading-tight truncate">
                {currentClient.nombre.split(' ')[0]}
              </h3>
              <p className="text-blue-400 text-[10px] font-bold truncate">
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
              clientTab === 'inicio' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:text-white hover:bg-slate-800/80'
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
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/80'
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
              clientTab === 'tarjeta' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:text-white hover:bg-slate-800/80'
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
              clientTab === 'perfil' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:text-white hover:bg-slate-800/80'
            }`}
          >
            <User className="w-4 h-4" />
            <span>Perfil</span>
          </button>

          <button
            type="button"
            onClick={forzarActualizacionYLimpiarCache}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold text-amber-300 hover:text-white hover:bg-slate-800/80 transition cursor-pointer mt-1"
            title="Limpiar caché y forzar actualización"
          >
            <RefreshCw className="w-4 h-4 text-amber-400" />
            <span>Limpiar Caché</span>
          </button>
        </nav>

        <div className="p-4 border-t border-slate-800 bg-slate-950/40 flex items-center justify-between">
          <div className="min-w-0 pr-2">
            <div className="text-xs font-bold text-white truncate">{currentClient.nombre}</div>
            <div className="text-[10px] text-slate-400 truncate">{etiquetaCliente}</div>
          </div>
          <button
            onClick={onLogout}
            className="p-2 rounded-xl text-slate-400 hover:text-red-400 hover:bg-slate-800 transition"
            title="Cerrar Sesión"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Columna de contenido */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        <header className="bg-white px-4 sm:px-6 pb-3.5 pt-[calc(0.875rem+env(safe-area-inset-top))] lg:pt-3.5 border-b border-slate-100 flex items-center justify-between sticky top-0 z-30 shadow-xs">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center text-white shadow-md shadow-blue-500/20 ring-4 ring-blue-50 shrink-0 overflow-hidden">
              {currentClient.foto ? (
                <img src={currentClient.foto} alt={currentClient.nombre} className="w-full h-full object-cover" />
              ) : (
                <span className="text-sm font-black tracking-wider">{inicialesNombre(currentClient.nombre)}</span>
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-black text-slate-900 leading-tight truncate">
                Hola, {currentClient.nombre.trim().split(/\s+/)[0]} 👋
              </h2>
              <p className="text-[11px] sm:text-xs font-semibold text-slate-400 truncate">
                {datosColmado.nombre} · {etiquetaCliente}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={forzarActualizacionYLimpiarCache}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center transition active:scale-95 border border-slate-200/80 cursor-pointer"
              title="Forzar actualización y limpiar caché"
            >
              <RefreshCw className="w-4 h-4 text-slate-600" />
            </button>
            <NotificationBellButton
              rol="cliente"
              clienteId={currentClient.id}
              onClick={() => {
                vibrate();
                onOpenNotificationModal();
              }}
              className="bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200"
            />
            <button
              onClick={onLogout}
              className="hidden items-center gap-1 px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50 rounded-xl transition"
              title="Cerrar sesión"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Salir</span>
            </button>
          </div>
        </header>

        {/* Contenido scrolleable */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain pb-32 lg:pb-6">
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
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-sm font-black text-slate-900">Acciones rápidas</span>
                    </div>
                    <div className="grid grid-cols-4 gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          vibrate();
                          setClientTab('tarjeta');
                        }}
                        className="bg-slate-900 text-white rounded-2xl py-3.5 px-2 shadow-lg shadow-slate-900/15 flex flex-col items-center justify-center gap-2 active:scale-95 transition touch-manipulation"
                      >
                        <CreditCard className="w-5 h-5" />
                        <span className="text-[10px] font-bold leading-none">Mi Tarjeta</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          vibrate();
                          setClientTab('movimientos');
                        }}
                        className="bg-white rounded-2xl py-3.5 px-2 border border-slate-200/80 flex flex-col items-center justify-center gap-2 text-slate-700 hover:bg-slate-50 active:scale-95 transition touch-manipulation"
                      >
                        <ListOrdered className="w-5 h-5" />
                        <span className="text-[10px] font-bold leading-none">Historial</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          vibrate();
                          setClientTab('perfil');
                        }}
                        className="bg-white rounded-2xl py-3.5 px-2 border border-slate-200/80 flex flex-col items-center justify-center gap-2 text-slate-700 hover:bg-slate-50 active:scale-95 transition touch-manipulation"
                      >
                        <User className="w-5 h-5" />
                        <span className="text-[10px] font-bold leading-none">Mi Perfil</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          vibrate();
                          onOpenChangePinModal();
                        }}
                        className="bg-white rounded-2xl py-3.5 px-2 border border-slate-200/80 flex flex-col items-center justify-center gap-2 text-slate-700 hover:bg-slate-50 active:scale-95 transition touch-manipulation"
                      >
                        <Key className="w-5 h-5" />
                        <span className="text-[10px] font-bold leading-none">Cambiar PIN</span>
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

                    <div className="flex gap-3 overflow-x-auto pb-1 -mx-4 px-4 sm:mx-0 sm:px-0 snap-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                      {clientAutorizados.map((a, i) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => {
                            vibrate(8);
                            setClientTab('perfil');
                          }}
                          className="snap-start shrink-0 w-[76px] flex flex-col items-center gap-1.5 touch-manipulation"
                        >
                          <div className="relative">
                            <div
                              className={`w-16 h-16 rounded-full flex items-center justify-center text-sm font-black ${
                                pastelAvatar[i % pastelAvatar.length]
                              }`}
                            >
                              {inicialesNombre(a.nombre)}
                            </div>
                            <span
                              className={`absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full border-2 border-white ${
                                a.bloqueado ? 'bg-red-500' : 'bg-emerald-500'
                              }`}
                            />
                          </div>
                          <span className="text-[11px] font-bold text-slate-700 truncate w-full text-center">
                            {a.nombre.split(' ')[0]}
                          </span>
                          <span className="text-[9px] font-semibold text-slate-400 truncate w-full text-center">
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
                        className="snap-start shrink-0 w-[76px] flex flex-col items-center gap-1.5 touch-manipulation"
                      >
                        <div className="w-16 h-16 rounded-full border-2 border-dashed border-slate-300 bg-slate-50 flex items-center justify-center text-slate-400">
                          <PlusCircle className="w-6 h-6" />
                        </div>
                        <span className="text-[11px] font-bold text-slate-600 truncate w-full text-center">Agregar</span>
                        <span className="text-[9px] font-semibold text-slate-400 truncate w-full text-center">Gestionar</span>
                      </button>
                    </div>
                  </div>

                  {/* Movimientos */}
                  <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-xs">
                    <div className="flex items-center justify-between gap-3 mb-4">
                      <span className="text-sm font-black text-slate-900">Movimientos</span>
                      <div className="flex items-center gap-1 bg-slate-100/90 p-1 rounded-xl">
                        {(['hoy', 'ayer', 'todos'] as const).map(f => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => {
                              vibrate(8);
                              setClientHomeFilter(f);
                            }}
                            aria-pressed={clientHomeFilter === f}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition touch-manipulation ${
                              clientHomeFilter === f ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-500 hover:text-slate-700'
                            }`}
                          >
                            {f === 'hoy' ? 'Hoy' : f === 'ayer' ? 'Ayer' : 'Todos'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="divide-y divide-slate-100">
                      {clientHomeMovimientos.length === 0 ? (
                        <div className="py-8 text-center text-xs text-slate-400">
                          {clientHomeFilter === 'todos'
                            ? 'Sin movimientos registrados'
                            : `Sin movimientos de ${clientHomeFilter === 'hoy' ? 'hoy' : 'ayer'}`}
                        </div>
                      ) : (
                        clientHomeMovimientos.slice(0, 5).map(m => {
                          const esFiado = m.tipo === 'Fiado';
                          const reciboPos = extraerReciboDeMovimiento(m);
                          const resumenCompra =
                            reciboPos.items.length > 0
                              ? reciboPos.items.map(it => `${it.cantidad}x ${it.nombre}`).join(', ')
                              : m.observaciones || (esFiado ? m.autorizadoNombre || 'Compra' : 'Abono realizado');
                          return (
                            <button
                              type="button"
                              key={m.idMov}
                              onClick={() => {
                                vibrate(10);
                                setActiveReceipt(m);
                              }}
                              className="w-full text-left py-3 flex items-center justify-between gap-3 hover:bg-blue-50/50 -mx-2 px-2 rounded-xl transition touch-manipulation cursor-pointer"
                            >
                              <span className="flex items-center gap-3 min-w-0 flex-1">
                                <span
                                  className={`w-11 h-11 rounded-2xl inline-flex items-center justify-center shrink-0 ${
                                    esFiado ? (m.pagado ? 'bg-blue-50 text-blue-600' : 'bg-red-50 text-red-500') : 'bg-emerald-50 text-emerald-600'
                                  }`}
                                >
                                  {esFiado ? <ShoppingBag className="w-5 h-5" /> : <ArrowDown className="w-5 h-5" />}
                                </span>
                                <span className="block min-w-0 flex-1">
                                  <span className="block font-bold text-xs text-slate-800 truncate">
                                    {resumenCompra}
                                  </span>
                                  <span className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-400 truncate mt-0.5">
                                    <span>
                                      {esFiado
                                        ? `${m.pagado ? `Compra Pagada (${reciboPos.metodoPago || 'Contado'})` : 'Fiado'}${
                                            m.autorizadoNombre ? ` · ${m.autorizadoNombre}` : ''
                                          }`
                                        : 'Abono'}
                                    </span>
                                    <span className="text-blue-600 font-bold underline">· 🧾 Ver recibo</span>
                                  </span>
                                </span>
                              </span>

                              <span className="block text-right shrink-0">
                                <span
                                  className={`block text-sm font-black ${
                                    esFiado ? (m.pagado ? 'text-blue-600' : 'text-red-600') : 'text-emerald-600'
                                  }`}
                                >
                                  {esFiado ? '-' : '+'}{ocultarMonto(m.monto)}
                                </span>
                                <span className="block text-[10px] font-semibold text-slate-400">
                                  {formatMovementRelative(m)}
                                </span>
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        vibrate();
                        setClientTab('movimientos');
                      }}
                      className="mt-2 w-full py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-[11px] font-bold text-slate-600 transition touch-manipulation"
                    >
                      Ver todos los movimientos
                    </button>
                  </div>
                </div>

                {/* Columna Lateral */}
                <div className="lg:col-span-4 space-y-4">
                  <div
                    onClick={() => {
                      vibrate();
                      setClientTab('tarjeta');
                    }}
                    className="cursor-pointer bg-gradient-to-br from-blue-700 to-indigo-900 rounded-3xl p-5 text-white shadow-lg relative overflow-hidden group hover:scale-[1.02] transition-transform"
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
                        onClick={() => {
                          vibrate(15);
                          const fiados = filteredClientMovimientos.filter(m => m.tipo === 'Fiado');
                          if (fiados.length === 0) {
                            showToast('Sin gastos', 'No hay compras registradas en el periodo', 'warning');
                            return;
                          }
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
                        onClick={() => {
                          vibrate(15);
                          if (filteredClientMovimientos.length === 0) {
                            showToast('Sin movimientos', 'No hay registros para exportar', 'warning');
                            return;
                          }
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

                <div className="lg:col-span-8 bg-white rounded-3xl p-5 border border-slate-100 shadow-xs space-y-5">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <h3 className="font-black text-slate-800 text-sm">Registro de Operaciones</h3>
                    <span className="text-xs text-slate-400 font-bold">{filteredClientMovimientos.length} registros</span>
                  </div>

                  {clientGroupedMovimientos.length === 0 ? (
                    <div className="py-12 text-center text-slate-400 text-xs">
                      No hay movimientos para los filtros o fechas seleccionadas
                    </div>
                  ) : (
                    clientGroupedMovimientos.map(group => (
                      <div key={group.label} className="space-y-2">
                        <div className="text-[11px] font-black text-slate-400 uppercase tracking-wider pb-1 border-b border-slate-100 flex items-center justify-between">
                          <span>{group.label}</span>
                          <span className="text-[10px] font-medium text-slate-400">
                            {group.items.length} {group.items.length === 1 ? 'movimiento' : 'movimientos'}
                          </span>
                        </div>

                        <div className="divide-y divide-slate-50">
                          {group.items.map(m => {
                            const esFiado = m.tipo === 'Fiado';
                            const reciboPos = extraerReciboDeMovimiento(m);
                            const resumenCompra =
                              reciboPos.items.length > 0
                                ? reciboPos.items.map(it => `${it.cantidad}x ${it.nombre}`).join(', ')
                                : m.observaciones || (esFiado ? m.autorizadoNombre || 'Compra' : 'Abono realizado');
                            return (
                              <div
                                key={m.idMov}
                                onClick={() => {
                                  vibrate(10);
                                  setActiveReceipt(m);
                                }}
                                className="py-3 flex items-center justify-between gap-3 cursor-pointer hover:bg-blue-50/50 -mx-2 px-2 rounded-xl transition"
                              >
                                <div className="flex items-center gap-3 min-w-0 flex-1">
                                  <div
                                    className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                                      esFiado ? (m.pagado ? 'bg-blue-50 text-blue-600' : 'bg-red-50 text-red-500') : 'bg-emerald-50 text-emerald-600'
                                    }`}
                                  >
                                    {esFiado ? <ShoppingBag className="w-5 h-5" /> : <ArrowDown className="w-5 h-5" />}
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <div className="font-bold text-xs text-slate-800 truncate">
                                      {resumenCompra}
                                    </div>
                                    <div className="text-[10px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                                      <span>
                                        {m.hora} ·{' '}
                                        {esFiado
                                          ? m.pagado
                                            ? `Compra Pagada (${reciboPos.metodoPago || 'Contado'})`
                                          : 'Fiado'
                                          : 'Abono'}
                                        {reciboPos.ticketNumero ? ` · #${reciboPos.ticketNumero}` : ''}
                                      </span>
                                      <span className="text-blue-600 font-bold underline">🧾 Ver recibo</span>
                                    </div>
                                  </div>
                                </div>

                                <div className="text-right shrink-0">
                                  <div
                                    className={`text-sm font-black ${
                                      esFiado ? (m.pagado ? 'text-blue-600' : 'text-red-600') : 'text-emerald-600'
                                    }`}
                                  >
                                    {esFiado ? '-' : '+'}RD${' '}
                                    {m.monto.toLocaleString('en-US', {
                                      minimumFractionDigits: 2,
                                      maximumFractionDigits: 2
                                    })}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))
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
                          className="px-3.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-xl font-bold text-xs flex items-center gap-1.5 border border-blue-200/80 transition active:scale-95 shadow-2xs cursor-pointer touch-manipulation"
                        >
                          <Key className="w-3.5 h-3.5 text-blue-600" />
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
                  
                  {/* Hero Card de Perfil con Subida de Foto */}
                  <div className="bg-white/85 dark:bg-slate-900/85 backdrop-blur-2xl rounded-[28px] p-6 text-center border border-black/[0.05] dark:border-white/[0.08] shadow-sm relative overflow-hidden">
                    {/* Input de archivo oculto para foto */}
                    <input
                      type="file"
                      ref={fileInputRef}
                      accept="image/*"
                      onChange={handleFotoChange}
                      className="hidden"
                    />

                    {/* Contenedor del Avatar interactivo estilo Apple */}
                    <div className="relative w-24 h-24 mx-auto mb-3.5 group">
                      <div
                        onClick={() => {
                          vibrate(8);
                          fileInputRef.current?.click();
                        }}
                        title="Toca para cambiar foto de perfil"
                        className="w-24 h-24 rounded-full ring-4 ring-white dark:ring-slate-800 shadow-xl overflow-hidden bg-gradient-to-br from-blue-600 via-indigo-600 to-blue-700 flex items-center justify-center text-white cursor-pointer active:scale-95 transition-all duration-200"
                      >
                        {subiendoFoto ? (
                          <div className="flex flex-col items-center justify-center gap-1">
                            <RefreshCw className="w-6 h-6 animate-spin text-white" />
                            <span className="text-[9px] font-bold">Guardando...</span>
                          </div>
                        ) : currentClient.foto ? (
                          <img
                            src={currentClient.foto}
                            alt={currentClient.nombre}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                        ) : (
                          <span className="text-2xl font-black tracking-wider">
                            {inicialesNombre(currentClient.nombre)}
                          </span>
                        )}
                      </div>

                      {/* Botón flotante para editar foto con cámara */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          vibrate(8);
                          fileInputRef.current?.click();
                        }}
                        className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center shadow-lg active:scale-90 transition cursor-pointer border-2 border-white dark:border-slate-900"
                        title="Cambiar foto de perfil"
                        aria-label="Cambiar foto de perfil"
                      >
                        <Camera className="w-4 h-4" />
                      </button>
                    </div>

                    <h3 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
                      {currentClient.nombre}
                    </h3>

                    <div className="inline-flex items-center gap-1.5 px-3 py-0.5 mt-1.5 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700/60 text-xs font-semibold text-slate-600 dark:text-slate-300 font-mono">
                      <CreditCard className="w-3.5 h-3.5 text-blue-600" />
                      {currentClient.numeroCuenta || generarNumeroCuentaCliente(currentClient.id)}
                    </div>

                    <p className="text-[11px] font-medium text-slate-400 mt-1">
                      {etiquetaCliente} · {datosColmado.nombre}
                    </p>

                    <div className="mt-3 flex items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          vibrate(8);
                          fileInputRef.current?.click();
                        }}
                        className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 active:scale-95 transition cursor-pointer"
                      >
                        {currentClient.foto ? 'Cambiar foto' : 'Subir foto de perfil'}
                      </button>

                      {currentClient.foto && (
                        <>
                          <span className="text-slate-300 dark:text-slate-700">·</span>
                          <button
                            type="button"
                            onClick={handleEliminarFoto}
                            className="text-[11px] font-semibold text-rose-500 hover:text-rose-600 active:scale-95 transition cursor-pointer"
                          >
                            Eliminar
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Grupo 1: INFORMACIÓN DE LA CUENTA (Apple Inset Grouped) */}
                  <div className="space-y-1.5">
                    <div className="px-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                      Información de la Cuenta
                    </div>
                    <div className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl rounded-[24px] border border-black/[0.05] dark:border-white/[0.08] shadow-xs divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden text-xs">
                      
                      <div className="p-3.5 flex justify-between items-center">
                        <span className="text-slate-600 dark:text-slate-300 font-medium flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                            <User className="w-4 h-4" />
                          </div>
                          Titular
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-white">{currentClient.nombre}</span>
                      </div>

                      <div className="p-3.5 flex justify-between items-center">
                        <span className="text-slate-600 dark:text-slate-300 font-medium flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                            <Phone className="w-4 h-4" />
                          </div>
                          Teléfono
                        </span>
                        <span className="font-mono font-semibold text-slate-900 dark:text-white">{currentClient.telefono}</span>
                      </div>

                      <div className="p-3.5 flex justify-between items-center">
                        <span className="text-slate-600 dark:text-slate-300 font-medium flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                            <CreditCard className="w-4 h-4" />
                          </div>
                          Número de Cuenta
                        </span>
                        <span className="font-mono font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-lg border border-blue-200/80 text-xs">
                          {currentClient.numeroCuenta || generarNumeroCuentaCliente(currentClient.id)}
                        </span>
                      </div>

                      <div className="p-3.5 flex justify-between items-center flex-wrap gap-2">
                        <span className="text-slate-600 dark:text-slate-300 font-medium flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                            <Lock className="w-4 h-4" />
                          </div>
                          PIN de Seguridad
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-slate-900 dark:text-white text-sm">
                            {showClientPin ? currentClient.pin : '••••'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowClientPin(!showClientPin)}
                            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition active:scale-95"
                            title={showClientPin ? 'Ocultar PIN' : 'Mostrar PIN'}
                          >
                            {showClientPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              vibrate();
                              onOpenChangePinModal();
                            }}
                            className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-xl font-bold text-xs flex items-center gap-1 border border-blue-200/70 transition active:scale-95 shadow-2xs"
                          >
                            <Key className="w-3.5 h-3.5 text-blue-600" />
                            <span>Cambiar PIN</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Grupo 2: LEGAL Y PRIVACIDAD (Apple Inset Grouped) */}
                  <div className="space-y-1.5">
                    <div className="px-3 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                      Legal y Privacidad
                    </div>
                    <div className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl rounded-[24px] border border-black/[0.05] dark:border-white/[0.08] shadow-xs divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden text-xs">
                      
                      {/* Fila Términos y Condiciones */}
                      <button
                        type="button"
                        onClick={() => {
                          vibrate(8);
                          setIsTerminosOpen(true);
                        }}
                        className="w-full p-3.5 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 active:bg-slate-100 transition touch-manipulation cursor-pointer group"
                      >
                        <div className="flex items-center gap-3 min-w-0 pr-2">
                          <div className="w-8 h-8 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center shrink-0">
                            <ShieldCheck className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 dark:text-white leading-tight">
                              Términos y Condiciones de Colmapp
                            </div>
                            <div className="text-[11px] text-slate-400 truncate mt-0.5">
                              Licencia de uso, privacidad y derechos de la plataforma
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 text-slate-400 group-hover:text-blue-600 shrink-0">
                          <span className="text-[11px] font-semibold hidden sm:inline">Consultar</span>
                          <ChevronRight className="w-4 h-4" />
                        </div>
                      </button>

                      {/* Fila Seguridad y Cifrado */}
                      <div className="p-3.5 flex items-center justify-between">
                        <div className="flex items-center gap-3 min-w-0 pr-2">
                          <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                            <Lock className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 dark:text-white leading-tight">
                              Cifrado y Seguridad Local
                            </div>
                            <div className="text-[11px] text-slate-400 truncate mt-0.5">
                              Protección biométrica y persistencia con PIN
                            </div>
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 text-[10px] font-bold">
                          Activo
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Grupo 3: DATOS DEL COLMADO (Apple Dark Material Card) */}
                  <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-950 text-white rounded-[28px] p-5 shadow-lg border border-white/10 relative overflow-hidden">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-10 h-10 rounded-2xl bg-white/15 backdrop-blur-md flex items-center justify-center border border-white/10">
                        <Store className="w-5 h-5 text-amber-300" />
                      </div>
                      <div>
                        <h4 className="font-extrabold text-sm text-white tracking-tight">{datosColmado.nombre}</h4>
                        <p className="text-[11px] text-blue-200">{datosColmado.slogan}</p>
                      </div>
                    </div>

                    <div className="space-y-2 text-xs text-blue-100/90 pt-2 border-t border-white/10">
                      <div className="flex items-start gap-2">
                        <MapPin className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        <span>{datosColmado.direccion}</span>
                      </div>

                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-cyan-400 shrink-0" />
                        <span>
                          {datosColmado.horario} ({datosColmado.diasAtencion})
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <Phone className="w-4 h-4 text-amber-400 shrink-0" />
                        <span>Tel: {datosColmado.telefono}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 mt-4 pt-3 border-t border-white/10">
                      <a
                        href={`tel:${datosColmado.telefono.replace(/[^0-9]/g, '')}`}
                        className="py-2.5 px-3 rounded-xl bg-white/15 hover:bg-white/25 active:scale-95 text-xs font-bold text-white flex items-center justify-center gap-1.5 transition text-center"
                      >
                        <Phone className="w-3.5 h-3.5 text-amber-300" />
                        Llamar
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

                  {/* Grupo 4: SISTEMA Y CIERRE */}
                  <div className="space-y-2 pt-1">
                    <button
                      type="button"
                      onClick={forzarActualizacionYLimpiarCache}
                      className="w-full py-3 px-4 bg-amber-500/10 hover:bg-amber-500/15 text-amber-800 dark:text-amber-300 font-bold rounded-2xl text-xs flex items-center justify-center gap-2 border border-amber-500/20 transition active:scale-[0.98] cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      <span>Forzar Actualización / Limpiar Caché</span>
                    </button>

                    <button
                      type="button"
                      onClick={onLogout}
                      className="w-full py-3.5 bg-rose-500/10 hover:bg-rose-500/15 text-rose-600 dark:text-rose-400 font-bold rounded-2xl text-xs flex items-center justify-center gap-2 border border-rose-500/20 transition active:scale-[0.98] cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Cerrar sesión</span>
                    </button>
                  </div>
                </div>

                {/* Columna Derecha: PERSONAL AUTORIZADO (Apple Inset Grouped) */}
                <div className="lg:col-span-7 bg-white/90 dark:bg-slate-900/90 backdrop-blur-2xl rounded-[28px] p-5 sm:p-6 border border-black/[0.05] dark:border-white/[0.08] shadow-xs space-y-4">
                  <div className="flex justify-between items-center">
                    <div>
                      <div className="text-xs font-black text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-1.5">
                        <Users className="w-4 h-4 text-purple-600" />
                        PERSONAL AUTORIZADO
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Personas autorizadas para retirar fiado a tu nombre.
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
                      className="bg-blue-600 hover:bg-blue-700 active:scale-95 text-white py-2 px-4 rounded-xl font-bold transition shadow-md hover:shadow-lg shadow-blue-500/25 flex items-center gap-1.5 shrink-0 cursor-pointer touch-manipulation text-xs"
                    >
                      <UserPlus className="w-4 h-4 text-white" />
                      <span>Agregar +</span>
                    </button>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {clientAutorizados.length === 0 ? (
                      <div className="py-8 text-center bg-slate-50/80 rounded-2xl border border-dashed border-slate-200 p-6 flex flex-col items-center justify-center">
                        <div className="w-12 h-12 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center mb-2.5 shadow-2xs">
                          <Users className="w-6 h-6" />
                        </div>
                        <p className="text-xs font-bold text-slate-700">Sin personas autorizadas</p>
                        <p className="text-[11px] text-slate-400 max-w-xs mt-0.5 mb-3">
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
                          className="bg-blue-600 hover:bg-blue-700 active:scale-95 text-white py-2 px-4 rounded-xl font-bold transition shadow-md hover:shadow-lg shadow-blue-500/25 flex items-center gap-1.5 cursor-pointer touch-manipulation text-xs"
                        >
                          <UserPlus className="w-4 h-4 text-white" />
                          <span>Agregar +</span>
                        </button>
                      </div>
                    ) : (
                      clientAutorizados.map(a => {
                        const esTitular = a.parentesco.toLowerCase() === 'titular';
                        return (
                          <div key={a.id} className="py-3.5 flex items-center justify-between">
                            <div className="min-w-0 pr-3">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-bold text-sm text-slate-900 truncate">{a.nombre}</span>
                                {a.bloqueado ? (
                                  <span className="text-[9px] bg-red-100 text-red-700 font-extrabold px-2 py-0.5 rounded-md">
                                    Bloqueado
                                  </span>
                                ) : (
                                  <span className="text-[9px] bg-emerald-100 text-emerald-700 font-bold px-2 py-0.5 rounded-md">
                                    Activo
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-slate-400 flex items-center gap-2 mt-0.5">
                                <span className="font-medium text-slate-600">{a.parentesco}</span>
                                {a.telefono && <span>· Tel: {a.telefono}</span>}
                              </div>
                            </div>

                            {esTitular ? (
                              <span className="text-[10px] bg-blue-100 text-blue-700 px-2.5 py-1 rounded-full font-black tracking-wide shrink-0">
                                TITULAR
                              </span>
                            ) : (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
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
                                  title={a.bloqueado ? 'Desbloquear autorizado' : 'Bloquear autorizado'}
                                  className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition ${
                                    a.bloqueado
                                      ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                  }`}
                                >
                                  {a.bloqueado ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                                  <span className="hidden lg:inline">{a.bloqueado ? 'Desbloquear' : 'Bloquear'}</span>
                                </button>

                                <button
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
                                  title="Editar"
                                  className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 hover:bg-blue-100 flex items-center justify-center transition"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>

                                <button
                                  onClick={() => {
                                    vibrate();
                                    pedirPinParaAccion({
                                      titulo: 'Eliminar Autorizado',
                                      subtitulo: `Ingresa tu PIN de 4 dígitos para remover el permiso de fiar a ${a.nombre}.`,
                                      accionTexto: 'Continuar',
                                      onConfirm: () => {
                                        onOpenDeleteAuthModal({
                                          autorizado: a,
                                          targetClienteId: currentClient.id,
                                          esCliente: true
                                        });
                                      }
                                    });
                                  }}
                                  title="Eliminar"
                                  className="w-8 h-8 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 flex items-center justify-center transition"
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
            </div>
          )}
        </div>

        {/* Bottom Nav Client (móvil) */}
        <nav className="lg:hidden fixed bottom-3 left-1/2 -translate-x-1/2 w-[calc(100%-1.5rem)] max-w-md bg-white/95 backdrop-blur-md border border-slate-200/80 rounded-2xl px-2 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] flex items-center justify-around z-30 shadow-xl shadow-slate-900/10">
          <button
            type="button"
            onClick={() => {
              vibrate();
              setClientTab('inicio');
            }}
            className={`flex-1 flex flex-col items-center py-1 font-bold text-[10px] transition touch-manipulation cursor-pointer ${
              clientTab === 'inicio' ? 'text-slate-900' : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            <Home className={`w-5 h-5 mb-0.5 ${clientTab === 'inicio' ? 'text-blue-600' : ''}`} />
            <span>Inicio</span>
          </button>

          <button
            type="button"
            onClick={() => {
              vibrate();
              setClientTab('tarjeta');
            }}
            className={`flex-1 flex flex-col items-center py-1 font-bold text-[10px] transition touch-manipulation cursor-pointer ${
              clientTab === 'tarjeta' ? 'text-slate-900' : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            <CreditCard className={`w-5 h-5 mb-0.5 ${clientTab === 'tarjeta' ? 'text-blue-600' : ''}`} />
            <span>Card</span>
          </button>

          <button
            type="button"
            onClick={() => {
              vibrate();
              setClientTab('movimientos');
            }}
            className={`flex-1 flex flex-col items-center py-1 font-bold text-[10px] transition touch-manipulation cursor-pointer ${
              clientTab === 'movimientos' || clientTab === 'historial' ? 'text-slate-900' : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            <ListOrdered
              className={`w-5 h-5 mb-0.5 ${
                clientTab === 'movimientos' || clientTab === 'historial' ? 'text-blue-600' : ''
              }`}
            />
            <span className="truncate">Historial</span>
          </button>

          <button
            type="button"
            onClick={() => {
              vibrate();
              setClientTab('perfil');
            }}
            className={`flex-1 flex flex-col items-center py-1 font-bold text-[10px] transition touch-manipulation cursor-pointer ${
              clientTab === 'perfil' ? 'text-slate-900' : 'text-slate-400 hover:text-slate-600'
            }`}
          >
            <User className={`w-5 h-5 mb-0.5 ${clientTab === 'perfil' ? 'text-blue-600' : ''}`} />
            <span>Perfil</span>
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
