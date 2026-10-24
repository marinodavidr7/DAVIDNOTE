import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import {
  ShoppingBag,
  User,
  UserCheck,
  Shield,
  Home,
  Users,
  Clock,
  PlusCircle,
  ArrowDownLeft,
  Calendar,
  Phone,
  Lock,
  Search,
  Menu,
  X,
  LogOut,
  Sliders,
  Key,
  CheckCircle,
  CheckSquare,
  DollarSign,
  Database,
  Smartphone,
  Download,
  AlertTriangle,
  FileText,
  ChevronRight,
  ChevronLeft,
  TrendingDown,
  TrendingUp,
  Activity,
  BarChart3,
  Trash2,
  Edit2,
  Share2,
  Info,
  Bell,
  Store,
  MapPin,
  ShieldAlert,
  MessageSquare,
  RefreshCw,
  FileSpreadsheet,
  ArrowLeft,
  QrCode,
  Wifi,
  UserPlus,
  Package,
  Tag,
  Crown,
  CreditCard,
  ListOrdered,
  ArrowDown,
  Eye,
  EyeOff,
  Unlock,
  Printer
} from 'lucide-react';
import { store } from './services/storeService';
import { hasActiveStaffSession, signOutStaffSupabase } from './services/supabaseAuthService';
import { startSupabaseRealtime, stopSupabaseRealtime } from './services/supabaseRealtimeService';
import { validarTelefonoRD } from './utils/phoneValidation';
import {
  Cliente,
  ClienteCalculado,
  Movimiento,
  Autorizado,
  AuditoriaLog,
  DiaGastoCliente,
  DatosColmado,
  generarNumeroCuentaCliente
} from './types';
import { formatoMoneda, formatearFechaCorta, esDiaDePagoHoy, obtenerQuincenaActual } from './utils/paymentCycle';
import { ToastContainer, ToastMessage } from './components/Toast';
import { OfflineSyncIndicator } from './components/OfflineSyncIndicator';
import { ReceiptModal } from './components/ReceiptModal';
import { LimitExceededModal } from './components/LimitExceededModal';
import { EditLimitModal } from './components/EditLimitModal';
import { EditPaymentDaysModal } from './components/EditPaymentDaysModal';
import { AuthorizedModal } from './components/AuthorizedModal';
import { DeleteAuthorizedModal } from './components/DeleteAuthorizedModal';
import { ApkGuideModal } from './components/ApkGuideModal';
import { GoogleSheetsConfigModal } from './components/GoogleSheetsConfigModal';
import { SupabaseConfigModal } from './components/SupabaseConfigModal';
import { GoogleChatModal } from './components/GoogleChatModal';
import { ColmadoSettingsModal } from './components/ColmadoSettingsModal';
import { TopDebtorsChart } from './components/TopDebtorsChart';
import { NotificationCenterModal } from './components/NotificationCenterModal';
import { NotificationBellButton } from './components/NotificationBellButton';
import { NotificationPermissionBanner } from './components/NotificationPermissionBanner';
import { notificationService } from './services/notificationService';
import { timeSyncService } from './services/timeSyncService';
import { startNfcRead, type NfcReader } from './services/nfcService';
import { usePWAInstall } from './hooks/usePWAInstall';
import {
  generarReciboPDF,
  generarReporteHistorialPDF,
  generarGastosQuincenaPDF,
  generarHistorialCompletoClientePDF,
  generarResumenMensualPDF
} from './utils/pdfGenerator';
import { descargarTarjetaVipImagen } from './utils/vipCardImage';
import { WhatsAppIconButton, WhatsAppIcon } from './components/WhatsAppButton';
import { WhatsAppModal } from './components/WhatsAppModal';
import { ClientMovementsSpreadsheet } from './components/ClientMovementsSpreadsheet';
import { ClientAbonosTable } from './components/ClientAbonosTable';
import { ClientSearchScanner } from './components/ClientSearchScanner';
import { ClientQrModal } from './components/ClientQrModal';
import { ClientNfcModal } from './components/ClientNfcModal';
import { ClientVipCard } from './components/ClientVipCard';
import { DateRangePicker, DateRange } from './components/DateRangePicker';
import { ProductsModal } from './components/ProductsModal';
import { ChangePinModal } from './components/ChangePinModal';
import { LoginView } from './components/LoginView';
import { CashFlowTrendChart } from './components/CashFlowTrendChart';
import { EditClientModal } from './components/EditClientModal';
import { DeleteClientModal } from './components/DeleteClientModal';
import { UsersManagementView } from './components/UsersManagementView';
import { ClientDetailCarousel } from './components/ClientDetailCarousel';
import { AdminAutorizadoView } from './components/AdminAutorizadoView';
import { AdminAuditoriaView } from './components/AdminAuditoriaView';
import { AdminAnaliticaView } from './components/AdminAnaliticaView';
import { AdminFiadoView } from './components/AdminFiadoView';
import { AdminAbonoView } from './components/AdminAbonoView';
import { AdminFormShell } from './components/AdminFormShell';
import {
  ejecutarAperturaWhatsApp,
  normalizarTelefonoWhatsApp,
  ejecutarAperturaWhatsAppConsumo,
  ejecutarAperturaWhatsAppAbono
} from './utils/whatsapp';
import { Usuario } from './types';

type AppView =
  | 'admin-login'
  | 'admin-dashboard'
  | 'admin-fiado'
  | 'admin-abono'
  | 'admin-autorizado'
  | 'admin-crear-cliente'
  | 'admin-detalle-cliente'
  | 'admin-auditoria'
  | 'admin-analitica'
  | 'admin-usuarios'
  | 'client-login'
  | 'client-dashboard';

export type AdminTab = 'inicio' | 'clientes' | 'historial' | 'auditoria';

const normalizarNfcUid = (uid?: string | null): string =>
  (uid || '').replace(/[^0-9a-zA-Z]/g, '').toUpperCase();

const extraerUidNfc = (valor: unknown): string => {
  if (typeof valor === 'string') {
    try {
      const parsed = JSON.parse(valor);
      if (parsed && typeof parsed === 'object') {
        return extraerUidNfc(parsed);
      }
    } catch {}
    return valor;
  }
  if (valor && typeof valor === 'object') {
    const data = valor as any;
    return String(data.serialNumber || data.uid || data.payload || '');
  }
  return '';
};

export default function App() {
  const { isInstallable, install, isInstalled } = usePWAInstall();

  // Current Admin/Staff User Session
  const [currentAdminUser, setCurrentAdminUser] = useState<Usuario | null>(() => {
    const saved = localStorage.getItem('colmado_current_admin_user');
    if (saved) {
      try {
        const u = JSON.parse(saved);
        if (
          u.uuid === 'adce807a-6a87-48b2-bad2-95b5ff17af7c' ||
          (u.email && String(u.email).toLowerCase() === 'marinodavidr06@de.com')
        ) {
          u.uuid = 'adce807a-6a87-48b2-bad2-95b5ff17af7c';
          u.rol = 'Desarrollador';
          store.setDeveloperSession(true);
        }
        return u;
      } catch {
        return null;
      }
    }
    return null;
  });

  // Navigation State
  const [currentView, setCurrentView] = useState<AppView>(() => {
    const saved = localStorage.getItem('colmado_current_view');
    if (
      saved === 'admin-detalle-cliente' ||
      saved === 'admin-fiado' ||
      saved === 'admin-abono' ||
      saved === 'admin-autorizado' ||
      saved === 'admin-crear-cliente' ||
      saved === 'admin-auditoria' ||
      saved === 'admin-analitica' ||
      saved === 'admin-usuarios'
    ) {
      return 'admin-dashboard';
    }
    if (saved === 'client-dashboard') {
      return localStorage.getItem('colmado_current_client_id') ? 'client-dashboard' : 'client-login';
    }
    if (saved && ['admin-login', 'admin-dashboard', 'client-login'].includes(saved)) {
      return saved as AppView;
    }
    return 'client-login';
  });
  const [adminTab, setAdminTab] = useState<'inicio' | 'clientes' | 'historial' | 'auditoria'>(() => {
    const saved = localStorage.getItem('colmado_admin_tab');
    return (saved as any) || 'inicio';
  });
  const [clientTab, setClientTab] = useState<'inicio' | 'tarjeta' | 'movimientos' | 'perfil' | 'historial'>('inicio');
  const [clientHomeFilter, setClientHomeFilter] = useState<'hoy' | 'ayer' | 'todos'>('todos');
  const [showClientBalance, setShowClientBalance] = useState(true);
  const [showClientPin, setShowClientPin] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('colmado_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const toggleSidebar = () => {
    vibrate(10);
    setIsSidebarCollapsed(prev => {
      const next = !prev;
      try {
        localStorage.setItem('colmado_sidebar_collapsed', String(next));
      } catch {}
      return next;
    });
  };

  const [isChangePinModalOpen, setIsChangePinModalOpen] = useState(false);

  useEffect(() => {
    localStorage.setItem('colmado_current_view', currentView);
  }, [currentView]);

  // Al cambiar de vista, volver arriba: evita que el encabezado quede fuera de vista tras el login
  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [currentView]);

  useEffect(() => {
    localStorage.setItem('colmado_admin_tab', adminTab);
  }, [adminTab]);

  // Toast Notifications
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const showToast = (title: string, message: string = '', type: 'success' | 'error' | 'warning' | 'info' = 'info') => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts(prev => [...prev, { id, title, message, type }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4000);
  };
  const dismissToast = (id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  const vibrate = (ms: number | number[] = 10) => {
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      try { navigator.vibrate(ms); } catch {}
    }
  };

  const forzarActualizacionYLimpiarCache = async () => {
    vibrate(15);
    showToast('Actualizando', 'Limpiando caché y recargando la última versión...', 'info');
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        for (const r of regs) {
          await r.unregister();
        }
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        for (const k of keys) {
          await caches.delete(k);
        }
      }
    } catch {}
    setTimeout(() => {
      window.location.reload();
    }, 500);
  };

  // Modals state
  const [isApkGuideOpen, setIsApkGuideOpen] = useState(false);
  const [isSheetsConfigOpen, setIsSheetsConfigOpen] = useState(false);
  const [isSupabaseModalOpen, setIsSupabaseModalOpen] = useState(false);
  const [isGoogleChatOpen, setIsGoogleChatOpen] = useState(false);
  const [isColmadoSettingsOpen, setIsColmadoSettingsOpen] = useState(false);
  const [isNotificationModalOpen, setIsNotificationModalOpen] = useState(false);
  const [datosColmado, setDatosColmado] = useState<DatosColmado>(() => store.getDatosColmado());

  // Etiqueta/badge del cliente (configurable en Datos del Colmado)
  const etiquetaCliente = (datosColmado.etiquetaCliente?.trim()) || 'Cliente VIP';
  const [dismissDemoBanner, setDismissDemoBanner] = useState(() => localStorage.getItem('colmado_dismiss_demo_banner') === 'true');
  const [activeReceipt, setActiveReceipt] = useState<Movimiento | null>(null);
  const [limitExceededData, setLimitExceededData] = useState<{
    nombreCliente: string;
    telefonoCliente: string;
    limite: number;
    saldoActual: number;
    disponible: number;
    montoIntentado: number;
  } | null>(null);

  // Edit modals state
  const [editLimitModal, setEditLimitModal] = useState<{
    isOpen: boolean;
    nombre: string;
    saldo: number;
    limite: number;
    targetId: number;
    esCliente: boolean;
  }>({ isOpen: false, nombre: '', saldo: 0, limite: 0, targetId: 0, esCliente: false });

  const [editPaymentDaysModal, setEditPaymentDaysModal] = useState<{
    isOpen: boolean;
    nombre: string;
    dias: string;
    targetId: number;
  }>({ isOpen: false, nombre: '', dias: '15,30', targetId: 0 });

  const [authModal, setAuthModal] = useState<{
    isOpen: boolean;
    modo: 'agregar' | 'editar';
    autorizado: Autorizado | null;
    targetClienteId: number;
    esCliente: boolean;
  }>({ isOpen: false, modo: 'agregar', autorizado: null, targetClienteId: 0, esCliente: false });

  const [deleteAuthModal, setDeleteAuthModal] = useState<{
    autorizado: Autorizado | null;
    targetClienteId: number;
    esCliente: boolean;
  }>({ autorizado: null, targetClienteId: 0, esCliente: false });
  const [whatsAppModalCliente, setWhatsAppModalCliente] = useState<ClienteCalculado | null>(null);
  const [vistaTablaMovimientos, setVistaTablaMovimientos] = useState<boolean>(() => {
    return localStorage.getItem('colmado_vista_tabla_movimientos') === 'true';
  });

  // Admin Data State
  const [adminClientes, setAdminClientes] = useState<ClienteCalculado[]>([]);
  const [adminTotalCobrar, setAdminTotalCobrar] = useState(0);
  const [adminPendientesPago, setAdminPendientesPago] = useState(0);
  const [adminAlDiaPago, setAdminAlDiaPago] = useState(0);
  const [adminHoyFiados, setAdminHoyFiados] = useState(0);
  const [adminHoyAbonos, setAdminHoyAbonos] = useState(0);
  const [clienteSearch, setClienteSearch] = useState('');
  const [filtroCliente, setFiltroCliente] = useState<'todos' | 'deuda' | 'aldia'>('todos');
  const [adminHistorial, setAdminHistorial] = useState<Movimiento[]>(() => store.getHistorialAdmin());
  const [adminHistorialFiltro, setAdminHistorialFiltro] = useState<'todos' | 'Fiado' | 'Abono'>('todos');
  const [adminDateRange, setAdminDateRange] = useState<DateRange>({ startDate: '', endDate: '' });
  const [selectedClientDetail, setSelectedClientDetail] = useState<ClienteCalculado | null>(null);
  const [selectedClientHistory, setSelectedClientHistory] = useState<Movimiento[]>([]);
  const [selectedClientDateFiltro, setSelectedClientDateFiltro] = useState<string>('');
  const [selectedClientMesFiltro, setSelectedClientMesFiltro] = useState<string>('');
  const [isClockSkewed, setIsClockSkewed] = useState(() => timeSyncService.isClockSkewed());

  useEffect(() => {
    const unsub = timeSyncService.subscribe(() => {
      setIsClockSkewed(timeSyncService.isClockSkewed());
    });
    return unsub;
  }, []);

  const mesesDisponiblesMovimientos = useMemo(() => {
    const set = new Set<string>();
    selectedClientHistory.forEach(m => {
      const ym = (m.fechaHora || '').slice(0, 7);
      if (ym) set.add(ym);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [selectedClientHistory]);

  const selectedClientHistoryFiltrada = useMemo(() => {
    if (!selectedClientMesFiltro) return selectedClientHistory;
    return selectedClientHistory.filter(m => (m.fechaHora || '').slice(0, 7) === selectedClientMesFiltro);
  }, [selectedClientHistory, selectedClientMesFiltro]);

  const formatearMesAnioMov = (ym: string) => {
    const [y, mm] = ym.split('-');
    const meses = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
    return `${meses[Number(mm) - 1] || mm} ${y}`;
  };

  // Client Session State
  const [currentClient, setCurrentClient] = useState<ClienteCalculado | null>(null);
  const [clientGastos, setClientGastos] = useState<DiaGastoCliente[]>([]);
  const [clientMovimientos, setClientMovimientos] = useState<Movimiento[]>([]);
  const [clientHistorialFiltro, setClientHistorialFiltro] = useState<'todos' | 'Fiado' | 'Abono'>('todos');
  const [clientDateRange, setClientDateRange] = useState<DateRange>({ startDate: '', endDate: '' });
  const [clientAutorizados, setClientAutorizados] = useState<Autorizado[]>([]);

  useEffect(() => {
    if (currentView === 'admin-detalle-cliente' && !selectedClientDetail) {
      setCurrentView('admin-dashboard');
    }
    if (currentView === 'client-dashboard' && !currentClient && !localStorage.getItem('colmado_current_client_id')) {
      setCurrentView('client-login');
    }
  }, [currentView, selectedClientDetail, currentClient]);

  // Restaurar la sesión del cliente al recargar la página
  useEffect(() => {
    const savedId = localStorage.getItem('colmado_current_client_id');
    if (!savedId) return;
    (async () => {
      try {
        const data = await store.getDashboardAdmin();
        const cli = data.clientes.find(c => c.id === Number(savedId));
        if (!cli) {
          localStorage.removeItem('colmado_current_client_id');
          setCurrentView('client-login');
          return;
        }
        setCurrentClient(cli);
        const dias = store.getGastosDiariosCliente(cli.id);
        setClientGastos(dias);
        const movs: Movimiento[] = [];
        dias.forEach(d => movs.push(...d.movimientos));
        setClientMovimientos(movs);
        setClientAutorizados(store.getAutorizadosDeCliente(cli.id));
      } catch {
        localStorage.removeItem('colmado_current_client_id');
        setCurrentView('client-login');
      }
    })();
  }, []);

  const handleDescargarTarjetaVip = async (cliente: ClienteCalculado) => {
    vibrate(15);
    try {
      await descargarTarjetaVipImagen(cliente, datosColmado);
      showToast('Tarjeta VIP', `Imagen de ${cliente.nombre} descargada`, 'success');
    } catch {
      showToast('Error', 'No se pudo generar la imagen de la tarjeta', 'error');
    }
  };

  // Recarga la vista del cliente logueado con el estado más reciente del store
  const refreshClientSession = async () => {
    const savedId = localStorage.getItem('colmado_current_client_id');
    if (!savedId) return;
    const data = await store.getDashboardAdmin();
    const cli = data.clientes.find(c => c.id === Number(savedId));
    if (!cli) return;
    setCurrentClient(prev => (prev && JSON.stringify(prev) === JSON.stringify(cli) ? prev : cli));
    const dias = store.getGastosDiariosCliente(cli.id);
    setClientGastos(prev => (JSON.stringify(prev) === JSON.stringify(dias) ? prev : dias));
    const movs: Movimiento[] = [];
    dias.forEach(d => movs.push(...d.movimientos));
    setClientMovimientos(prev => (JSON.stringify(prev) === JSON.stringify(movs) ? prev : movs));
    const auts = store.getAutorizadosDeCliente(cli.id);
    setClientAutorizados(prev => (JSON.stringify(prev) === JSON.stringify(auts) ? prev : auts));

    // Detectar consumos o abonos nuevos para notificar al cliente en su propio dispositivo
    try {
      const storageKey = `colmado_notified_movs_${cli.id}`;
      const rawNotified = localStorage.getItem(storageKey);
      if (!rawNotified) {
        // Primera carga en este dispositivo: inicializar con movimientos actuales para no alertar de compras históricas
        const existingIds = movs.map(m => m.idMov);
        localStorage.setItem(storageKey, JSON.stringify(existingIds));
      } else {
        const notifiedSet = new Set<number>(JSON.parse(rawNotified));
        const nuevos = movs.filter(m => !notifiedSet.has(m.idMov));
        if (nuevos.length > 0) {
          for (const m of nuevos) {
            notifiedSet.add(m.idMov);
            const authObj = auts.find(a => a.id === m.idAutorizado);
            const quien = authObj ? `${authObj.nombre} (${authObj.parentesco})` : (m.autorizadoNombre || cli.nombre);
            if (m.tipo === 'Fiado') {
              void notificationService.sendNotification({
                tipo: 'consumo',
                titulo: '🛍️ Nuevo Consumo Registrado',
                cuerpo: `Se anotó una compra de ${formatoMoneda(m.monto)} por ${quien}. Tu saldo pendiente actual es ${formatoMoneda(cli.saldo)}. ¡Gracias por preferirnos!`,
                targetRol: 'cliente',
                clienteId: cli.id,
                clienteNombre: cli.nombre,
                monto: m.monto,
                tag: `consumo-${cli.id}-${m.idMov}`,
                data: { idMov: m.idMov },
                url: '/#client-dashboard'
              });
            } else if (m.tipo === 'Abono') {
              void notificationService.sendNotification({
                tipo: 'abono',
                titulo: '💵 Abono Recibido',
                cuerpo: `Se acreditó tu pago de ${formatoMoneda(m.monto)}. Tu saldo pendiente actual es ${formatoMoneda(cli.saldo)}. ¡Muchas gracias!`,
                targetRol: 'cliente',
                clienteId: cli.id,
                clienteNombre: cli.nombre,
                monto: m.monto,
                tag: `abono-${cli.id}-${m.idMov}`,
                data: { idMov: m.idMov },
                url: '/#client-dashboard'
              });
            }
          }
          localStorage.setItem(storageKey, JSON.stringify(Array.from(notifiedSet).slice(-150)));
        }
      }
    } catch (err) {
      console.warn('Error verificando notificaciones en portal del cliente:', err);
    }
  };

  // Portal del cliente: fiados al instante (eventos del store, realtime y sondeo corto)
  useEffect(() => {
    if (currentView !== 'client-dashboard') return;

    const refrescar = () => {
      if (document.visibilityState !== 'visible') return;
      void refreshClientSession().catch(() => {});
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refrescar();
    };

    window.addEventListener('colmado_store_updated', refrescar);
    window.addEventListener('focus', refrescar);
    document.addEventListener('visibilitychange', onVisibility);

    const interval = setInterval(async () => {
      if (document.visibilityState !== 'visible' || !navigator.onLine || store.isDemoSession()) return;
      await store.loadDataFromSupabase();
    }, 15000);

    return () => {
      window.removeEventListener('colmado_store_updated', refrescar);
      window.removeEventListener('focus', refrescar);
      document.removeEventListener('visibilitychange', onVisibility);
      clearInterval(interval);
    };
  }, [currentView]);

  // Event handler global y capa de interacción para registrar touchstart en navegación ('inicio', 'clientes', 'historial')
  // sin interferencia de modales ni delays de toque en iOS/Android/WebViews
  useEffect(() => {
    const handleGlobalTouch = (e: TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      // Si hay un modal abierto o el toque es dentro de un diálogo modal, no interferir
      if (
        target.closest('[role="dialog"]') ||
        target.closest('.modal-backdrop') ||
        target.closest('.drawer-backdrop.open')
      ) {
        return;
      }

      // Si el toque ocurrió en un elemento con data-nav-tab
      const navTarget = target.closest<HTMLElement>('[data-nav-tab]');
      if (navTarget) {
        const tab = navTarget.getAttribute('data-nav-tab') as AdminTab | null;
        if (tab && (tab === 'inicio' || tab === 'clientes' || tab === 'historial')) {
          if (adminTab !== tab) {
            vibrate(10);
            setAdminTab(tab);
          }
        }
      }
    };

    window.addEventListener('touchstart', handleGlobalTouch, { passive: true });
    return () => {
      window.removeEventListener('touchstart', handleGlobalTouch);
    };
  }, [adminTab]);

  // Login inputs
  const [adminEmail, setAdminEmail] = useState(() => localStorage.getItem('colmado_admin_email') || '');
  const [adminPass, setAdminPass] = useState('');
  const [adminRemember, setAdminRemember] = useState(true);
  const [clientPhone, setClientPhone] = useState(() => localStorage.getItem('colmado_cliente_tel') || '');
  const [clientPin, setClientPin] = useState('');
  const [clientRemember, setClientRemember] = useState(true);

  // Form states
  const [formFiadoCliente, setFormFiadoCliente] = useState('');
  const [formFiadoAutorizado, setFormFiadoAutorizado] = useState('');
  const [formFiadoMonto, setFormFiadoMonto] = useState('');
  const [formFiadoObs, setFormFiadoObs] = useState('');
  const [formAbonoCliente, setFormAbonoCliente] = useState('');
  const [formAbonoMonto, setFormAbonoMonto] = useState('');
  const [formAbonoObs, setFormAbonoObs] = useState('');
  const [selectedFiadosPagados, setSelectedFiadosPagados] = useState<number[]>([]);
  const [formNewClientNombre, setFormNewClientNombre] = useState('');
  const [formNewClientApodo, setFormNewClientApodo] = useState('');
  const [formNewClientTel, setFormNewClientTel] = useState('');
  const [formNewClientPin, setFormNewClientPin] = useState('');
  const [formNewClientLimite, setFormNewClientLimite] = useState('5000');
  const [formNewClientDias, setFormNewClientDias] = useState('15,30');
  const [formNewClientAuts, setFormNewClientAuts] = useState<{ nombre: string; parentesco: string }[]>([]);
  const [clienteSearchModo, setClienteSearchModo] = useState<'nombre' | 'qr' | 'nfc'>('nombre');
  const [activeQrModalCliente, setActiveQrModalCliente] = useState<ClienteCalculado | null>(null);
  const [activeNfcModalCliente, setActiveNfcModalCliente] = useState<ClienteCalculado | null>(null);
  const [clientToEdit, setClientToEdit] = useState<ClienteCalculado | Cliente | null>(null);
  const [clientToDelete, setClientToDelete] = useState<ClienteCalculado | Cliente | null>(null);
  const [isProductsModalOpen, setIsProductsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [pendingOfflineCount, setPendingOfflineCount] = useState<number>(() => store.getPendingOfflineCount());

  // Hardware & Browser Back Button Navigation Handler (Soporta Navegador móvil, PWA y APK Capacitor)
  const isNotificationModalOpenRef = useRef(isNotificationModalOpen);
  const whatsAppModalClienteRef = useRef(whatsAppModalCliente);
  const activeQrModalClienteRef = useRef(activeQrModalCliente);
  const activeNfcModalClienteRef = useRef(activeNfcModalCliente);
  const drawerOpenRef = useRef(drawerOpen);
  const activeReceiptRef = useRef(activeReceipt);
  const clientToEditRef = useRef(clientToEdit);
  const clientToDeleteRef = useRef(clientToDelete);
  const authModalRef = useRef(authModal);
  const deleteAuthModalRef = useRef(deleteAuthModal);
  const isProductsModalOpenRef = useRef(isProductsModalOpen);
  const isApkGuideOpenRef = useRef(isApkGuideOpen);
  const isSheetsConfigOpenRef = useRef(isSheetsConfigOpen);
  const isSupabaseModalOpenRef = useRef(isSupabaseModalOpen);
  const currentViewRef = useRef(currentView);
  const adminTabRef = useRef(adminTab);
  const clientTabRef = useRef(clientTab);
  const isNavigatingBackRef = useRef(false);

  useEffect(() => {
    isNotificationModalOpenRef.current = isNotificationModalOpen;
    whatsAppModalClienteRef.current = whatsAppModalCliente;
    activeQrModalClienteRef.current = activeQrModalCliente;
    activeNfcModalClienteRef.current = activeNfcModalCliente;
    drawerOpenRef.current = drawerOpen;
    activeReceiptRef.current = activeReceipt;
    clientToEditRef.current = clientToEdit;
    clientToDeleteRef.current = clientToDelete;
    authModalRef.current = authModal;
    deleteAuthModalRef.current = deleteAuthModal;
    isProductsModalOpenRef.current = isProductsModalOpen;
    isApkGuideOpenRef.current = isApkGuideOpen;
    isSheetsConfigOpenRef.current = isSheetsConfigOpen;
    isSupabaseModalOpenRef.current = isSupabaseModalOpen;
    currentViewRef.current = currentView;
    adminTabRef.current = adminTab;
    clientTabRef.current = clientTab;
  });

  // 1. Registro de pasos en el historial del navegador para que el botón de retroceso (◀) no cierre la app
  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (isNavigatingBackRef.current) {
      isNavigatingBackRef.current = false;
      return;
    }

    if (!window.history.state?.colmadoRoot) {
      window.history.replaceState({ colmadoRoot: true, view: 'inicio' }, '');
    }

    const hasModal = isNotificationModalOpen ||
      !!whatsAppModalCliente ||
      !!activeQrModalCliente ||
      !!activeNfcModalCliente ||
      drawerOpen ||
      !!activeReceipt ||
      !!clientToEdit ||
      !!clientToDelete ||
      authModal.isOpen ||
      !!deleteAuthModal.autorizado ||
      isProductsModalOpen ||
      isApkGuideOpen ||
      isSheetsConfigOpen ||
      isSupabaseModalOpen;

    const isNonHomeTab = (currentView === 'client-dashboard' && clientTab !== 'inicio') ||
                         (currentView === 'admin-dashboard' && adminTab !== 'inicio');

    const isSubView = currentView !== 'admin-dashboard' && currentView !== 'client-dashboard' && currentView !== 'client-login' && currentView !== 'admin-login';

    if (hasModal || isNonHomeTab || isSubView) {
      window.history.pushState({
        colmadoStep: true,
        clientTab,
        adminTab,
        view: currentView
      }, '');
    }
  }, [
    clientTab,
    adminTab,
    currentView,
    isNotificationModalOpen,
    whatsAppModalCliente,
    activeQrModalCliente,
    activeNfcModalCliente,
    drawerOpen,
    activeReceipt,
    clientToEdit,
    clientToDelete,
    authModal.isOpen,
    deleteAuthModal.autorizado,
    isProductsModalOpen,
    isApkGuideOpen,
    isSheetsConfigOpen,
    isSupabaseModalOpen
  ]);

  // 2. Manejador unificado de retroceso (Web + Capacitor)
  useEffect(() => {
    const handleBackButton = (): boolean => {
      isNavigatingBackRef.current = true;

      // A. Cerrar modales o menús si están abiertos
      if (isNotificationModalOpenRef.current) {
        setIsNotificationModalOpen(false);
        return true;
      }
      if (whatsAppModalClienteRef.current) {
        setWhatsAppModalCliente(null);
        return true;
      }
      if (activeQrModalClienteRef.current) {
        setActiveQrModalCliente(null);
        return true;
      }
      if (activeNfcModalClienteRef.current) {
        setActiveNfcModalCliente(null);
        return true;
      }
      if (drawerOpenRef.current) {
        setDrawerOpen(false);
        return true;
      }
      if (activeReceiptRef.current) {
        setActiveReceipt(null);
        return true;
      }
      if (clientToEditRef.current) {
        setClientToEdit(null);
        return true;
      }
      if (clientToDeleteRef.current) {
        setClientToDelete(null);
        return true;
      }
      if (authModalRef.current.isOpen) {
        setAuthModal(prev => ({ ...prev, isOpen: false }));
        return true;
      }
      if (deleteAuthModalRef.current.autorizado) {
        setDeleteAuthModal({ autorizado: null, targetClienteId: 0, esCliente: false });
        return true;
      }
      if (isProductsModalOpenRef.current) {
        setIsProductsModalOpen(false);
        return true;
      }
      if (isApkGuideOpenRef.current) {
        setIsApkGuideOpen(false);
        return true;
      }
      if (isSheetsConfigOpenRef.current) {
        setIsSheetsConfigOpen(false);
        return true;
      }
      if (isSupabaseModalOpenRef.current) {
        setIsSupabaseModalOpen(false);
        return true;
      }

      // B. Subvistas de admin -> volver a admin-dashboard
      if (currentViewRef.current !== 'admin-dashboard' && currentViewRef.current !== 'client-dashboard') {
        if (currentViewRef.current === 'client-login') {
          setCurrentView('client-dashboard');
          return true;
        }
        setCurrentView('admin-dashboard');
        return true;
      }

      // C. Tab del cliente distinto de 'inicio' -> volver a 'inicio' (ej. de 'tarjeta' a 'inicio')
      if (currentViewRef.current === 'client-dashboard' && clientTabRef.current !== 'inicio') {
        vibrate(10);
        setClientTab('inicio');
        return true;
      }

      // D. Tab del admin distinto de 'inicio' -> volver a 'inicio'
      if (currentViewRef.current === 'admin-dashboard' && adminTabRef.current !== 'inicio') {
        vibrate(10);
        setAdminTab('inicio');
        return true;
      }

      return false;
    };

    // Escuchar botón de atrás del navegador / PWA
    const onPopState = () => {
      handleBackButton();
    };
    window.addEventListener('popstate', onPopState);

    // Escuchar botón físico de Android si estamos en Capacitor APK
    let capListener: any = null;
    if (Capacitor.isNativePlatform()) {
      try {
        capListener = CapApp.addListener('backButton', () => {
          const handled = handleBackButton();
          if (!handled) {
            if (window.confirm('¿Deseas salir de la aplicación?')) {
              CapApp.exitApp();
            }
          }
        });
      } catch (err) {
        console.warn('Capacitor back button listener error:', err);
      }
    }

    return () => {
      window.removeEventListener('popstate', onPopState);
      if (capListener) {
        capListener.then((l: any) => l.remove?.()).catch(() => {});
      }
    };
  }, []);

  // Load Admin Dashboard
  const refreshAdminDashboard = async () => {
    try {
      const data = await store.getDashboardAdmin();
      setAdminTotalCobrar(data.totalCobrar);
      setAdminClientes(data.clientes);
      setAdminPendientesPago(data.pendientesPago);
      setAdminAlDiaPago(data.alDiaPago);
      setAdminHoyFiados(data.hoyFiados);
      setAdminHoyAbonos(data.hoyAbonos);
      setAdminHistorial(store.getHistorialAdmin());

      // If viewing detail, update that client
      if (selectedClientDetail) {
        const updated = data.clientes.find(c => Number(c.id) === Number(selectedClientDetail.id));
        if (updated) {
          setSelectedClientDetail(updated);
          const allMovs = store.getHistorialAdmin();
          setSelectedClientHistory(allMovs.filter(m => Number(m.idCliente) === Number(updated.id)));
        } else {
          // Si el cliente visualizado ya no existe (fue eliminado), limpiar y volver a la pestaña de clientes
          setSelectedClientDetail(null);
          setSelectedClientHistory([]);
          setCurrentView(prev => (prev === 'admin-detalle-cliente' ? 'admin-dashboard' : prev));
          setAdminTab('clientes');
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Sincronización en vivo con Supabase
  useEffect(() => {
    refreshAdminDashboard();

    const handleStoreUpdate = () => {
      setDatosColmado(store.getDatosColmado());
      refreshAdminDashboard();
    };
    window.addEventListener('colmado_store_updated', handleStoreUpdate);

    const pollingInterval = setInterval(async () => {
      if (typeof navigator !== 'undefined' && navigator.onLine && !store.isDemoSession()) {
        try {
          await store.loadDataFromSupabase();
          await refreshAdminDashboard();
        } catch (e) {
          console.warn('Error en sincronización de Supabase:', e);
        }
      }
    }, 60000);

    return () => {
      window.removeEventListener('colmado_store_updated', handleStoreUpdate);
      clearInterval(pollingInterval);
    };
  }, [selectedClientDetail?.id]);

  // Carga y Realtime de Supabase: Supabase es la fuente de verdad.
  useEffect(() => {
    let cancelado = false;

    const iniciarSupabase = async () => {
      try {
        if (!store.isDemoSession()) {
          await store.loadDataFromSupabase();
          if (!cancelado) {
            await refreshAdminDashboard();
            startSupabaseRealtime(() => {
              void (async () => {
                await store.loadDataFromSupabase();
                await refreshAdminDashboard();
              })();
            });
          }
        }
      } catch (err) {
        console.warn('Error inicializando datos desde Supabase:', err);
      }
    };

    void iniciarSupabase();

    const onFocus = () => {
      if (!store.isDemoSession()) {
        void (async () => {
          await store.loadDataFromSupabase();
          await refreshAdminDashboard();
        })();
      }
    };
    window.addEventListener('focus', onFocus);

    return () => {
      cancelado = true;
      window.removeEventListener('focus', onFocus);
      stopSupabaseRealtime();
    };
  }, []);

  // Vacía la cola offline y refresca el indicador. announce = muestra toast del resultado.
  const syncPendingQueue = async (announce: boolean) => {
    if (store.getPendingOfflineCount() === 0) {
      setPendingOfflineCount(0);
      return;
    }
    try {
      const res = await store.syncOfflineQueue();
      setPendingOfflineCount(store.getPendingOfflineCount());
      if (res.syncedCount > 0) {
        await refreshAdminDashboard();
        if (announce) {
          showToast('Sincronización Exitosa', `Se enviaron ${res.syncedCount} operaciones a Google Sheets`, 'success');
        }
      }
    } catch (e) {
      console.warn('Error sincronizando cola offline:', e);
    }
  };

  const handleForceSync = async () => {
    vibrate(10);
    await syncPendingQueue(true);
  };

  // Listener para monitoreo de conexión Online / Offline y sincronización automática de la cola
  useEffect(() => {
    const handleOnline = async () => {
      setIsOnline(true);
      if (store.getPendingOfflineCount() > 0) {
        showToast('Conexión Restablecida', 'Sincronizando operaciones pendientes con Google Sheets...', 'info');
      }
      await syncPendingQueue(true);
    };

    const handleOffline = () => {
      setIsOnline(false);
      showToast('Modo Offline', 'Trabajando sin conexión. Tus fiados y abonos se guardarán localmente.', 'warning');
    };

    const handleQueueChange = (e: any) => {
      setPendingOfflineCount(e.detail?.count ?? store.getPendingOfflineCount());
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('colmado_offline_queue_changed', handleQueueChange);

    // Al abrir la app, intenta vaciar la cola si hay conexión y operaciones pendientes
    if (typeof navigator !== 'undefined' && navigator.onLine) {
      syncPendingQueue(false);
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('colmado_offline_queue_changed', handleQueueChange);
    };
  }, []);

  // WhatsApp reminder
  const sendWhatsAppReminder = (c: { nombre: string; telefono: string; saldo: number; diasPago?: string }) => {
    vibrate(20);
    const res = ejecutarAperturaWhatsApp(c, datosColmado.nombre);
    if (!res.ok) {
      showToast('Error Teléfono', res.error || 'El cliente no tiene teléfono válido para WhatsApp', 'error');
      return;
    }
    store.registrarLog('Colmadero', 'Admin', 'Envío Recordatorio WhatsApp', `Cliente: ${c.nombre} - Monto: ${formatoMoneda(c.saldo)}`);
    showToast('WhatsApp Abierto', `Abriendo recordatorio para ${c.nombre}`, 'success');
  };

  // Open Client Detail (Admin)
  const openClientDetail = (c: ClienteCalculado) => {
    vibrate(15);
    setSelectedClientDetail(c);
    const allMovs = store.getHistorialAdmin();
    setSelectedClientHistory(allMovs.filter(m => m.idCliente === c.id));
    setCurrentView('admin-detalle-cliente');
  };

  // Admin Login Action
  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    vibrate(15);
    ensureWebNfcScanning();
    setIsSubmitting(true);
    try {
      const res = await store.loginUsuario(adminEmail, adminPass);
      if (res.success && res.usuario) {
        setCurrentAdminUser(res.usuario);
        setDatosColmado(store.getDatosColmado());
        localStorage.setItem('colmado_current_admin_user', JSON.stringify(res.usuario));
        if (adminRemember) localStorage.setItem('colmado_admin_email', adminEmail);
        else localStorage.removeItem('colmado_admin_email');
        showToast('¡Bienvenido!', `${res.usuario.nombre} (${res.usuario.rol || 'Admin'})`, 'success');
        if (!store.isDemoSession()) {
          try {
            await store.loadDataFromSupabase();
          } catch {
            showToast('Sin sincronización', 'No se pudieron descargar los datos de Supabase. Se muestran los locales.', 'error');
          }
          startSupabaseRealtime(() => {
            void store.loadDataFromSupabase();
          });
        }
        await refreshAdminDashboard();
        setCurrentView('admin-dashboard');
        setAdminTab('inicio');
      } else {
        showToast('Error de acceso', res.message || 'Credenciales incorrectas', 'error');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // Estado del popup/vista de Card al detectar tarjeta NFC en el portal del cliente logueado
  const [isNfcCardPopupOpen, setIsNfcCardPopupOpen] = useState(false);

  // Referencias para disparar NFC automáticamente (tanto para Colmadero como para Cliente)
  const triggerClientNfcRef = useRef<(uid?: string) => void>(() => {});
  const triggerUniversalNfcRef = useRef<(payload?: string, serial?: string) => void>(() => {});
  const webNfcListeningRef = useRef(false);
  const webNfcStartingRef = useRef(false);
  const ndefInstanceRef = useRef<any>(null);
  const lastNfcTriggerRef = useRef(0);

  // Cuando el Colmadero (Admin) escanea una tarjeta NFC desde CUALQUIER lugar de la app:
  // Se identifica al cliente vinculado (por UID, número de cuenta, identificadores, etc.) y se le redirige inmediatamente a su detalle.
  const handleAdminNfcCardDetected = (payload?: string, serial?: string) => {
    const rawPayload = (payload || '').trim();
    const rawSerial = (serial || '').trim();
    if (!rawPayload && !rawSerial) return;

    const ahora = Date.now();
    if (ahora - lastNfcTriggerRef.current < 2000) return;
    lastNfcTriggerRef.current = ahora;

    const cleanPayload = rawPayload.toLowerCase();
    const cleanSerial = rawSerial.toLowerCase();
    const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
    const normPayload = norm(cleanPayload);
    const normSerial = norm(cleanSerial);

    const poolClientes: ClienteCalculado[] = adminClientes;

    const cuentaDe = (c: ClienteCalculado) => norm(c.numeroCuenta || generarNumeroCuentaCliente(c.id));

    // 1. Coincidencia por número de cuenta (mínimo 6 caracteres para evitar falsos positivos)
    const porCuenta = poolClientes.filter(c => {
      const cuenta = cuentaDe(c);
      return cuenta.length >= 6 && (normPayload === cuenta || normPayload.includes(cuenta));
    });

    let encontrado: ClienteCalculado | undefined;
    if (porCuenta.length === 1) {
      encontrado = porCuenta[0];
    }

    // 2. Coincidencia por UID NFC, identificadores extras, ID de cliente, teléfono o apodo
    if (!encontrado) {
      encontrado = poolClientes.find(c => {
        const idStr = String(c.id);
        const tel = c.telefono.replace(/[^0-9]/g, '');
        const uid = (c.nfcUid || '').toLowerCase();
        const normUid = norm(c.nfcUid || '');

        const tieneNfcIdent = c.identificadores?.some(idItem =>
          idItem.tipo === 'NFC' && norm(idItem.valor) && (normPayload.includes(norm(idItem.valor)) || normSerial.includes(norm(idItem.valor)))
        );

        return (
          tieneNfcIdent ||
          (normUid && (normPayload === normUid || normSerial === normUid || normPayload.includes(normUid) || normSerial.includes(normUid))) ||
          (uid && (cleanPayload.includes(uid) || cleanSerial.includes(uid))) ||
          cleanPayload.includes(`cliente:${idStr}`) ||
          cleanPayload.includes(`nfc-${idStr}`) ||
          cleanPayload === idStr ||
          (norm(idStr) && normPayload === norm(idStr)) ||
          (tel.length >= 7 && (cleanPayload.includes(tel) || cleanSerial.includes(tel)))
        );
      });
    }

    if (encontrado) {
      vibrate([40, 60, 40]);
      showToast(
        'Cliente Identificado por NFC',
        `Abriendo cuenta de ${encontrado.nombre}${encontrado.apodo ? ` (${encontrado.apodo})` : ''}`,
        'success'
      );
      openClientDetail(encontrado);
    } else {
      vibrate(25);
      const tagDisplay = (rawSerial || rawPayload).slice(0, 24);
      showToast(
        'Tarjeta NFC no registrada',
        `Tag: ${tagDisplay}. Puedes asignarla a un cliente en su detalle («Editar»).`,
        'warning'
      );
    }
  };

  // Cuando el cliente YA LOGUEADO acerca SU tarjeta NFC, mostrar la Card automáticamente.
  // Se exige que el UID leído coincida con el tag vinculado al cliente: cualquier otro tag se ignora.
  const handleClientNfcCardDetected = (uid?: string) => {
    if (currentView !== 'client-dashboard' || !currentClient) return;

    const telActual = String(currentClient.telefono || '').replace(/[^0-9]/g, '').slice(-10);
    const clientesGuardados = store.getClientesRaw();
    const clienteGuardado =
      (telActual
        ? clientesGuardados.find(c => String(c.telefono || '').replace(/[^0-9]/g, '').slice(-10) === telActual)
        : undefined) ||
      (currentClient.id > 0 ? clientesGuardados.find(c => c.id === currentClient.id) : undefined);

    const esperado = normalizarNfcUid(clienteGuardado?.nfcUid || currentClient.nfcUid);
    const detectado = normalizarNfcUid(uid);
    const tokensDetectados = String(uid || '')
      .split(/\s+/)
      .map(t => normalizarNfcUid(t))
      .filter(Boolean);
    const cuentaCliente = normalizarNfcUid(clienteGuardado?.numeroCuenta || currentClient.numeroCuenta);
    const coincideUid = !!esperado && tokensDetectados.includes(esperado);
    const coincideCuenta =
      !!cuentaCliente &&
      !!detectado &&
      (detectado === cuentaCliente || (cuentaCliente.length >= 8 && detectado.includes(cuentaCliente)));
    if (!coincideUid && !coincideCuenta) return;

    const ahora = Date.now();
    if (ahora - lastNfcTriggerRef.current < 2500) return;
    lastNfcTriggerRef.current = ahora;

    vibrate(50);
    setClientTab('tarjeta');
    setIsNfcCardPopupOpen(true);
  };

  // Dispatcher universal: ejecuta la lógica de Colmadero o de Cliente según la sesión activa
  const handleUniversalNfcDetected = (payload?: string, serial?: string) => {
    // 1. Si estamos en el portal del cliente autenticado:
    if (currentView === 'client-dashboard' && currentClient) {
      handleClientNfcCardDetected(payload || serial);
      return;
    }

    // 2. Si estamos en el Colmadero (Admin) desde CUALQUIER pantalla:
    const isColmaderoMode =
      (currentView.startsWith('admin-') && currentView !== 'admin-login') ||
      !!currentAdminUser;

    if (isColmaderoMode) {
      handleAdminNfcCardDetected(payload, serial);
      return;
    }
  };

  triggerUniversalNfcRef.current = handleUniversalNfcDetected;
  triggerClientNfcRef.current = handleClientNfcCardDetected;

  // Activa el lector Web NFC nativo con bloqueo sincrónico para evitar llamadas concurrentes que aborten scan()
  const ensureWebNfcScanning = async () => {
    if (typeof window === 'undefined' || !('NDEFReader' in window)) return;
    if (Capacitor.isNativePlatform()) return;
    if (webNfcListeningRef.current || webNfcStartingRef.current) return;

    webNfcStartingRef.current = true;
    try {
      const ndef = new (window as any).NDEFReader();
      ndefInstanceRef.current = ndef;
      (window as any).__colmaPersistentNdefReader = ndef;

      // Un único listener: Web NFC dispara "reading" tanto por onreading como por addEventListener,
      // así que registrar ambos provocaba la Card/notificación varias veces por un solo toque.
      const onTag = (event: any) => {
        const serial = (event?.serialNumber || '').trim();
        const textos: string[] = [];
        for (const record of event?.message?.records || []) {
          try {
            const text = new TextDecoder(record.encoding || 'utf-8').decode(record.data).trim();
            if (text) textos.push(text);
          } catch {}
        }
        const payload = [serial, ...textos].filter(Boolean).join(' ').trim();
        if (payload || serial) triggerUniversalNfcRef.current(payload, serial);
      };
      (ndef as any).__colmaNfcOnTag = onTag;

      ndef.addEventListener('reading', onTag);

      await ndef.scan();
      webNfcListeningRef.current = true;
    } catch {
      webNfcListeningRef.current = false;
      ndefInstanceRef.current = null;
    } finally {
      webNfcStartingRef.current = false;
    }
  };

  // Client Login Action
  const handleClientLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    vibrate(15);

    const valTel = validarTelefonoRD(clientPhone);
    if (!valTel.valido) {
      showToast('Teléfono inválido', valTel.error || 'Debe tener 10 dígitos y comenzar con 809, 829 u 849', 'warning');
      return;
    }

    if (!clientPin || clientPin.length !== 4) {
      showToast('PIN requerido', 'El PIN debe ser exactamente de 4 dígitos', 'warning');
      return;
    }

    // Activar el hardware Web NFC sincrónicamente aprovechando el clic de "Iniciar Sesión"
    ensureWebNfcScanning();
    setIsSubmitting(true);
    try {
      const res = await store.loginCliente(valTel.limpio, clientPin);
      if (res.encontrado && res.cliente) {
        if (clientRemember) localStorage.setItem('colmado_cliente_tel', valTel.limpio);
        else localStorage.removeItem('colmado_cliente_tel');

        localStorage.setItem('colmado_current_client_id', String(res.cliente.id));
        setCurrentClient(res.cliente);
        const dias = store.getGastosDiariosCliente(res.cliente.id);
        setClientGastos(dias);
        const movs: Movimiento[] = [];
        dias.forEach(d => movs.push(...d.movimientos));
        setClientMovimientos(movs);
        setClientAutorizados(store.getAutorizadosDeCliente(res.cliente.id));

        showToast('¡Bienvenido!', res.cliente.nombre, 'success');
        setCurrentView('client-dashboard');
        setClientTab('inicio');
      } else {
        showToast('Error de acceso', res.mensaje || 'Teléfono o PIN incorrecto', 'error');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // Lector NFC SIEMPRE ACTIVO tanto en Colmadero (Admin) como en Cliente (client-dashboard)
  useEffect(() => {
    const isColmaderoMode =
      (currentView.startsWith('admin-') && currentView !== 'admin-login') ||
      !!currentAdminUser;
    const isClientMode = currentView === 'client-dashboard' && !!currentClient;
    const isNfcActiveView = isColmaderoMode || isClientMode;

    const onValidUserActivation = () => {
      if (isNfcActiveView && !webNfcListeningRef.current && !webNfcStartingRef.current) {
        ensureWebNfcScanning();
      }
    };

    window.addEventListener('click', onValidUserActivation, { capture: true, passive: true });
    window.addEventListener('touchend', onValidUserActivation, { capture: true, passive: true });
    window.addEventListener('keydown', onValidUserActivation, { capture: true, passive: true });

    if (!isNfcActiveView) {
      return () => {
        window.removeEventListener('click', onValidUserActivation, true);
        window.removeEventListener('touchend', onValidUserActivation, true);
        window.removeEventListener('keydown', onValidUserActivation, true);
      };
    }

    // 1. Activar Web NFC al entrar a cualquier vista activa (y en el primer gesto del usuario)
    ensureWebNfcScanning();

    let active = true;
    const onNfcDetected = (uid?: string, raw?: string) => {
      if (!active) return;
      const combined = [uid, raw].filter(Boolean).join(' ').trim();
      triggerUniversalNfcRef.current(combined || uid, uid);
    };

    // 2. Plugin nativo Capacitor NFC (solo dentro del APK nativo; en navegador lo maneja Web NFC)
    let nativeNfcReader: NfcReader | null = null;
    if (Capacitor.isNativePlatform()) {
      startNfcRead((uid, raw) => {
        if (!active) return;
        onNfcDetected(uid, raw);
      }).then((reader) => {
        if (active) {
          nativeNfcReader = reader;
        } else {
          reader.stop();
        }
      }).catch(() => {});
    }

    // 3. Soporte automático para lectores NFC USB / Bluetooth HID (con o sin tecla Enter al final)
    let wedgeBuffer = '';
    let lastKeyTime = 0;
    let wedgeTimeout: ReturnType<typeof setTimeout> | null = null;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return;

      const now = Date.now();
      const delta = lastKeyTime === 0 ? 0 : now - lastKeyTime;
      if (delta > 180) {
        wedgeBuffer = '';
      }
      lastKeyTime = now;

      if ((e.key === 'Enter' || e.key === 'Tab') && wedgeBuffer.length >= 4) {
        e.preventDefault();
        if (wedgeTimeout) clearTimeout(wedgeTimeout);
        const uid = wedgeBuffer;
        wedgeBuffer = '';
        onNfcDetected(uid);
      } else if (e.key.length === 1) {
        wedgeBuffer += e.key;
        if (wedgeTimeout) clearTimeout(wedgeTimeout);
        // Si el lector NFC USB escupe >= 4 caracteres rápidos y no envía Enter, disparar automáticamente a los 110ms
        if (wedgeBuffer.length >= 4 && delta >= 0 && delta < 140) {
          wedgeTimeout = setTimeout(() => {
            if (wedgeBuffer.length >= 4) {
              const uid = wedgeBuffer;
              wedgeBuffer = '';
              onNfcDetected(uid);
            }
          }, 110);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);

    // 4. Eventos NFC personalizados / BroadcastChannel / localStorage (siempre con UID)
    const onCustomNfcEvent = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      const uid = extraerUidNfc(detail);
      const serial = typeof detail === 'object' && detail?.serialNumber ? String(detail.serialNumber) : uid;
      onNfcDetected(uid, serial);
    };
    window.addEventListener('nfc-tag-detected', onCustomNfcEvent);

    const onStorageEvent = (ev: StorageEvent) => {
      if (ev.key === 'colma_nfc_broadcast' && ev.newValue) {
        try {
          const parsed = JSON.parse(ev.newValue);
          onNfcDetected(parsed.payload || parsed.serialNumber, parsed.serialNumber);
        } catch {
          const uid = extraerUidNfc(ev.newValue);
          onNfcDetected(uid);
        }
      }
    };
    window.addEventListener('storage', onStorageEvent);

    let bc: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        bc = new BroadcastChannel('colma_nfc_channel');
        bc.onmessage = (ev) => {
          if (ev.data && typeof ev.data === 'object') {
            onNfcDetected(ev.data.payload || ev.data.serialNumber, ev.data.serialNumber);
          } else {
            const uid = extraerUidNfc(ev.data);
            onNfcDetected(uid);
          }
        };
      } catch {}
    }

    return () => {
      active = false;
      if (wedgeTimeout) clearTimeout(wedgeTimeout);

      // Detener el lector Web NFC solo si ya no estamos en ninguna vista activa
      const ndef = ndefInstanceRef.current;
      const onWebTag = ndef?.__colmaNfcOnTag || ndef?.__colmaClientOnTag;
      if (ndef && onWebTag) {
        try { ndef.removeEventListener('reading', onWebTag); } catch {}
      }
      ndefInstanceRef.current = null;
      if ((window as any).__colmaPersistentNdefReader === ndef) {
        (window as any).__colmaPersistentNdefReader = null;
      }
      webNfcListeningRef.current = false;
      webNfcStartingRef.current = false;

      window.removeEventListener('click', onValidUserActivation, true);
      window.removeEventListener('touchend', onValidUserActivation, true);
      window.removeEventListener('keydown', onValidUserActivation, true);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('nfc-tag-detected', onCustomNfcEvent);
      window.removeEventListener('storage', onStorageEvent);
      try {
        bc?.close();
      } catch {}
      try {
        nativeNfcReader?.stop();
      } catch {}
    };
  }, [currentView, currentClient?.id, currentAdminUser?.uuid, adminClientes.length]);

  // Submit Fiado
  const handleGuardarFiado = async (e: React.FormEvent) => {
    e.preventDefault();
    vibrate(20);
    const idC = Number(formFiadoCliente);
    const idA = Number(formFiadoAutorizado);
    const monto = parseFloat(formFiadoMonto);
    if (!idC || !idA || isNaN(monto) || monto <= 0) {
      showToast('Campos requeridos', 'Selecciona cliente, autorizado y monto', 'warning');
      return;
    }

    const auths = store.getAutorizadosDeCliente(idC);
    if (!auths.some(a => a.id === idA)) {
      showToast('Autorizado inválido', 'Elige quién vino a comprar para este cliente', 'warning');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await store.registrarFiado(idC, idA, monto, formFiadoObs);
      if (res.success) {
        showToast('Fiado registrado', `Monto: ${formatoMoneda(res.total || monto)}`, 'success');
        
        // Datos para alertas y notificaciones push
        const clientObj = adminClientes.find(c => c.id === idC);
        const authObj = auths.find(a => a.id === idA);
        const quienCompro = authObj ? `${authObj.nombre} (${authObj.parentesco})` : (clientObj?.nombre || 'Cliente');
        const nuevoSaldo = (clientObj?.saldo || 0) + monto;
        const limite = clientObj?.limite || 0;

        // 1. Alerta Push al cliente notificando el consumo registrado
        notificationService.notifyConsumoCliente({
          clienteId: idC,
          clienteNombre: clientObj?.nombre || 'Cliente',
          monto,
          quienCompro,
          nuevoSaldo,
          limite,
          idMov: res.idMov
        }).catch(() => {});

        // 2. Alerta Push al administrador si el cliente alcanza su límite de crédito
        if (limite > 0 && nuevoSaldo >= limite) {
          notificationService.notifyLimiteCreditoAlcanzado({
            clienteId: idC,
            clienteNombre: clientObj?.nombre || 'Cliente',
            saldo: nuevoSaldo,
            limite,
            bloqueado: false
          }).catch(() => {});
        }

        setFormFiadoMonto('');
        setFormFiadoObs('');
        await refreshAdminDashboard();
        if (selectedClientDetail) {
          const freshMovs = store.getHistorialAdmin();
          setSelectedClientHistory(freshMovs.filter(m => m.idCliente === idC));
          const freshData = await store.getDashboardAdmin();
          const freshClient = freshData.clientes.find(c => c.id === idC);
          if (freshClient) setSelectedClientDetail(freshClient);
          setCurrentView('admin-detalle-cliente');
        } else {
          setCurrentView('admin-dashboard');
        }
      } else if (res.limiteSuperado) {
        // Alerta Push al administrador: intento que superaría el límite de crédito
        notificationService.notifyLimiteCreditoAlcanzado({
          clienteId: idC,
          clienteNombre: res.nombreCliente || 'Cliente',
          saldo: res.saldoActual || 0,
          limite: res.limite || 0,
          montoIntentado: res.montoIntentado || monto,
          bloqueado: true
        }).catch(() => {});

        setLimitExceededData({
          nombreCliente: res.nombreCliente || 'Cliente',
          telefonoCliente: res.telefonoCliente || '',
          limite: res.limite || 0,
          saldoActual: res.saldoActual || 0,
          disponible: res.disponible || 0,
          montoIntentado: res.montoIntentado || monto
        });
      } else {
        showToast('Error', res.message || 'No se pudo registrar el fiado', 'error');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // Submit Abono
  const handleGuardarAbono = async (e: React.FormEvent) => {
    e.preventDefault();
    vibrate(20);
    const idC = Number(formAbonoCliente);
    const monto = parseFloat(formAbonoMonto);
    if (!idC || isNaN(monto) || monto <= 0) {
      showToast('Campos requeridos', 'Selecciona cliente y monto', 'warning');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await store.registrarAbono(idC, monto, formAbonoObs, selectedFiadosPagados);
      if (res.success) {
        showToast('Abono registrado', `Nuevo saldo: ${formatoMoneda(res.nuevoSaldo || 0)}`, 'success');

        // Notificación Push al cliente confirmando el abono
        const clientObj = adminClientes.find(c => c.id === idC);
        notificationService.notifyAbonoCliente({
          clienteId: idC,
          clienteNombre: clientObj?.nombre || 'Cliente',
          monto,
          nuevoSaldo: res.nuevoSaldo || 0,
          idMov: res.idMov
        }).catch(() => {});

        setFormAbonoMonto('');
        setFormAbonoObs('');
        setSelectedFiadosPagados([]);
        await refreshAdminDashboard();
        if (selectedClientDetail) {
          const freshMovs = store.getHistorialAdmin();
          setSelectedClientHistory(freshMovs.filter(m => m.idCliente === idC));
          const freshData = await store.getDashboardAdmin();
          const freshClient = freshData.clientes.find(c => c.id === idC);
          if (freshClient) setSelectedClientDetail(freshClient);
          setCurrentView('admin-detalle-cliente');
        } else {
          setCurrentView('admin-dashboard');
        }
      } else {
        showToast('Error', res.message || 'No se pudo registrar el abono', 'error');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // Submit Crear Cliente
  const handleCrearCliente = async (e: React.FormEvent) => {
    e.preventDefault();
    vibrate(20);
    if (!formNewClientNombre.trim() || !formNewClientTel.trim()) {
      showToast('Campos requeridos', 'Nombre y teléfono son obligatorios', 'warning');
      return;
    }
    if (formNewClientPin.length !== 4) {
      showToast('PIN inválido', 'El PIN debe ser exactamente de 4 dígitos', 'warning');
      return;
    }

    const valTel = validarTelefonoRD(formNewClientTel);
    if (!valTel.valido) {
      showToast('Teléfono inválido', valTel.error || 'Debe tener 10 dígitos y comenzar con 809, 829 u 849', 'warning');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await store.crearCliente(
        formNewClientNombre,
        valTel.limpio,
        formNewClientPin,
        formNewClientLimite,
        formNewClientAuts,
        formNewClientDias || '15,30',
        formNewClientApodo
      );
      if (res.success) {
        // Alerta Push al Administrador: Nuevo Cliente Registrado
        const limiteNum = parseFloat(formNewClientLimite) || 5000;
        notificationService.notifyNuevoRegistroCliente({
          id: res.id || Date.now(),
          nombre: formNewClientNombre,
          limite: limiteNum,
          telefono: formNewClientTel
        }).catch(() => {});

        showToast('Cliente Creado', `${formNewClientNombre}${formNewClientApodo ? ` (${formNewClientApodo})` : ''} fue registrado con éxito`, 'success');
        setFormNewClientNombre('');
        setFormNewClientApodo('');
        setFormNewClientTel('');
        setFormNewClientPin('');
        setFormNewClientAuts([]);
        await refreshAdminDashboard();
        setCurrentView('admin-dashboard');
        setAdminTab('clientes');
      } else {
        showToast('Error', res.message || 'Error al crear cliente', 'error');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // Manejador para editar cliente
  const handleEditarCliente = async (
    id: number,
    datos: {
      nombre: string;
      apodo?: string;
      telefono: string;
      limite: number;
      diasPago: string;
      pin?: string;
    }
  ) => {
    vibrate(15);
    const res = await store.editarCliente(id, datos);
    if (res.success) {
      showToast('Cliente Actualizado', `Datos de ${datos.nombre} guardados con éxito`, 'success');
      await refreshAdminDashboard();
      if (selectedClientDetail && selectedClientDetail.id === id) {
        setSelectedClientDetail(prev => prev ? ({
          ...prev,
          nombre: datos.nombre,
          apodo: datos.apodo,
          telefono: datos.telefono.replace(/[^0-9]/g, ''),
          limite: datos.limite,
          diasPago: datos.diasPago
        }) : null);
      }
    } else {
      showToast('Error', res.message || 'No se pudo editar el cliente', 'error');
    }
    return res;
  };

  // Manejador para eliminar cliente
  const handleEliminarCliente = async (id: number) => {
    vibrate(25);
    const idNum = Number(id);
    const res = await store.eliminarCliente(idNum);
    if (res.success) {
      showToast('Cliente Eliminado', `${res.nombreEliminado || 'Cliente'} ha sido eliminado del sistema`, 'success');
      setClientToDelete(null);
      // Purgar inmediatamente del estado local de React para que desaparezca al instante en la UI
      setAdminClientes(prev => prev.filter(c => Number(c.id) !== idNum));
      setSelectedClientDetail(null);
      setSelectedClientHistory([]);
      setCurrentView('admin-dashboard');
      setAdminTab('clientes');
      await refreshAdminDashboard();
    } else {
      showToast('Error', res.message || 'No se pudo eliminar el cliente', 'error');
    }
    return res;
  };

  // Reset PIN
  const handleResetPin = async (c: ClienteCalculado) => {
    vibrate(20);
    const res = await store.generarPINCliente(c.id);
    if (res.success) {
      showToast('Nuevo PIN Generado', `El PIN para ${c.nombre} es: ${res.pin}`, 'success');
      await refreshAdminDashboard();
    }
  };

  // Filtered Clients for Admin Clientes Tab
  const filteredClientes = useMemo(() => {
    let list = adminClientes;
    if (filtroCliente === 'deuda') list = list.filter(c => c.saldo > 0);
    if (filtroCliente === 'aldia') list = list.filter(c => c.saldo <= 0);
    if (clienteSearch.trim()) {
      const q = clienteSearch.toLowerCase().trim();
      list = list.filter(c =>
        c.nombre.toLowerCase().includes(q) ||
        (c.apodo && c.apodo.toLowerCase().includes(q)) ||
        c.telefono.includes(q) ||
        (c.codigoQR && c.codigoQR.toLowerCase().includes(q)) ||
        (c.nfcUid && c.nfcUid.toLowerCase().includes(q))
      );
    }
    return list;
  }, [adminClientes, filtroCliente, clienteSearch]);

  // Clientes cuyo día de pago coincide con hoy
  const diaHoyNumero = new Date().getDate();
  const clientesPaganHoy = useMemo(() => {
    return adminClientes.filter(c => esDiaDePagoHoy(c.diasPago));
  }, [adminClientes]);

  const clientesCobroHoyConDeuda = useMemo(() => {
    return adminClientes.filter(c => esDiaDePagoHoy(c.diasPago) && c.saldo > 0);
  }, [adminClientes]);

  // Filtered History for Admin with Date Range
  const filteredAdminHistorial = useMemo(() => {
    return adminHistorial.filter(m => {
      if (adminHistorialFiltro !== 'todos' && m.tipo !== adminHistorialFiltro) {
        return false;
      }
      const mDate = (m.fechaHora ? m.fechaHora.slice(0, 10) : m.fechaTexto || '').slice(0, 10);
      if (adminDateRange.startDate && mDate && mDate < adminDateRange.startDate) {
        return false;
      }
      if (adminDateRange.endDate && mDate && mDate > adminDateRange.endDate) {
        return false;
      }
      return true;
    });
  }, [adminHistorial, adminHistorialFiltro, adminDateRange]);

  // Filtered History for Client with Date Range
  const filteredClientMovimientos = useMemo(() => {
    return clientMovimientos.filter(m => {
      if (clientHistorialFiltro !== 'todos' && m.tipo !== clientHistorialFiltro) {
        return false;
      }
      const mDate = (m.fechaHora ? m.fechaHora.slice(0, 10) : m.fechaTexto || '').slice(0, 10);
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
    return clientMovimientos.filter(m => m.tipo === 'Fiado').reduce((sum, m) => sum + m.monto, 0);
  }, [clientMovimientos]);

  const clientTotalAbonado = useMemo(() => {
    return clientMovimientos.filter(m => m.tipo === 'Abono').reduce((sum, m) => sum + m.monto, 0);
  }, [clientMovimientos]);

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
      const timePart = m.hora || mDate.toLocaleTimeString('es-DO', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'America/Santo_Domingo' });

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

  const inicialesNombre = (nombre: string) =>
    (nombre || '?').split(' ').filter(Boolean).slice(0, 2).map(n => n[0]?.toUpperCase()).join('');

  const pastelAvatar = [
    'bg-blue-50 text-blue-700',
    'bg-indigo-50 text-indigo-700',
    'bg-emerald-50 text-emerald-700',
    'bg-amber-50 text-amber-700',
    'bg-rose-50 text-rose-700'
  ];

  const ocultarMonto = (valor: number) =>
    showClientBalance
      ? `RD$ ${valor.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      : 'RD$ ••••••';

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

  // Client Fiado selection autorizados
  const fiadoAutorizados = useMemo(() => {
    if (!formFiadoCliente) return [];
    return store.getAutorizadosDeCliente(Number(formFiadoCliente));
  }, [formFiadoCliente, adminClientes]);

  const fiadoClienteSeleccionado = useMemo(() => {
    if (!formFiadoCliente) return null;
    return adminClientes.find(c => c.id === Number(formFiadoCliente)) || null;
  }, [formFiadoCliente, adminClientes]);

  // Mantener el autorizado siempre dentro del cliente seleccionado
  useEffect(() => {
    if (!formFiadoCliente) {
      if (formFiadoAutorizado) setFormFiadoAutorizado('');
      return;
    }
    if (fiadoAutorizados.some(a => String(a.id) === formFiadoAutorizado)) return;
    setFormFiadoAutorizado(fiadoAutorizados.length > 0 ? String(fiadoAutorizados[0].id) : '');
  }, [formFiadoCliente, fiadoAutorizados, formFiadoAutorizado]);

  const abonoClienteSeleccionado = useMemo(() => {
    if (!formAbonoCliente) return null;
    return adminClientes.find(c => c.id === Number(formAbonoCliente)) || null;
  }, [formAbonoCliente, adminClientes]);

  // Fiados pendientes del cliente seleccionado en el formulario de Abono (solo fiados que no estén pagos)
  const fiadosPendientesAbono = useMemo(() => {
    const idC = Number(formAbonoCliente);
    if (!idC) return [];
    const cliente = adminClientes.find(c => c.id === idC);
    const saldoCliente = cliente ? Math.max(0, cliente.saldo) : 0;
    if (saldoCliente <= 0) return [];

    // Solo fiados del cliente no pagados con saldo pendiente > 0
    const fiadosNoPagados = adminHistorial
      .filter(m => Number(m.idCliente) === idC && m.tipo === 'Fiado' && !m.pagado && (typeof m.saldoPendiente === 'number' ? m.saldoPendiente > 0 : m.monto > 0))
      .sort((a, b) => new Date(a.fechaHora).getTime() - new Date(b.fechaHora).getTime() || a.idMov - b.idMov);

    // Garantía absoluta: Solo mostrar fiados que componen exactamente la deuda actual (saldoCliente).
    // Si el cliente debe 60 pesos, NUNCA deben mostrarse fiados de compras pasadas ya pagadas.
    let acumuladoDeuda = 0;
    const listaResultante: Movimiento[] = [];

    for (const f of fiadosNoPagados) {
      if (acumuladoDeuda >= saldoCliente) break;

      const pendOriginal = typeof f.saldoPendiente === 'number' ? f.saldoPendiente : f.monto;
      if (pendOriginal <= 0) continue;

      const restanteHastaSaldo = Math.round((saldoCliente - acumuladoDeuda) * 100) / 100;
      const pendEfectivo = Math.min(pendOriginal, restanteHastaSaldo);

      if (pendEfectivo > 0) {
        listaResultante.push({
          ...f,
          saldoPendiente: pendEfectivo
        });
        acumuladoDeuda = Math.round((acumuladoDeuda + pendEfectivo) * 100) / 100;
      }
    }

    return listaResultante;
  }, [adminHistorial, formAbonoCliente, adminClientes]);

  // Sincronizar selección de fiados pendientes para evitar selecciones huérfanas
  useEffect(() => {
    if (selectedFiadosPagados.length > 0) {
      const idsValidos = new Set(fiadosPendientesAbono.map(f => f.idMov));
      setSelectedFiadosPagados(prev => prev.filter(id => idsValidos.has(id)));
    }
  }, [fiadosPendientesAbono]);

  const todosFiadosAbonoSeleccionados = useMemo(() => {
    return fiadosPendientesAbono.length > 0 && fiadosPendientesAbono.every(f => selectedFiadosPagados.includes(f.idMov));
  }, [fiadosPendientesAbono, selectedFiadosPagados]);

  const totalSumaFiadosSeleccionados = useMemo(() => {
    return fiadosPendientesAbono
      .filter(f => selectedFiadosPagados.includes(f.idMov))
      .reduce((acc, f) => acc + (typeof f.saldoPendiente === 'number' ? f.saldoPendiente : f.monto), 0);
  }, [fiadosPendientesAbono, selectedFiadosPagados]);

  const handleToggleSeleccionarTodosFiados = () => {
    vibrate(15);
    if (todosFiadosAbonoSeleccionados) {
      setSelectedFiadosPagados([]);
    } else {
      setSelectedFiadosPagados(fiadosPendientesAbono.map(f => f.idMov));
      // Auto-completar el monto del abono con el total de fiados seleccionados
      const suma = fiadosPendientesAbono.reduce((acc, f) => acc + (typeof f.saldoPendiente === 'number' ? f.saldoPendiente : f.monto), 0);
      if (suma > 0) {
        setFormAbonoMonto(suma.toString());
      }
    }
  };

  const handleFiadoClienteChange = (cid: string) => {
    setFormFiadoCliente(cid);
    if (cid) {
      const auths = store.getAutorizadosDeCliente(Number(cid));
      if (auths.length > 0) {
        setFormFiadoAutorizado(String(auths[0].id));
      } else {
        setFormFiadoAutorizado('');
      }
    } else {
      setFormFiadoAutorizado('');
    }
  };

  const handleSeleccionarFiadoAbono = (idMov: number, checked: boolean) => {
    vibrate(10);
    if (checked) {
      const item = fiadosPendientesAbono.find(f => f.idMov === idMov);
      if (!item) return;
      const deudaActual = typeof item.saldoPendiente === 'number' ? item.saldoPendiente : item.monto;
      const saldoMax = abonoClienteSeleccionado ? abonoClienteSeleccionado.saldo : Infinity;
      const nuevaSuma = totalSumaFiadosSeleccionados + deudaActual;
      if (nuevaSuma > saldoMax + 0.01) {
        showToast('Límite del saldo', `No puedes seleccionar más del saldo pendiente total (${formatoMoneda(saldoMax)})`, 'warning');
        return;
      }
      setSelectedFiadosPagados([...selectedFiadosPagados, idMov]);
      setFormAbonoMonto(nuevaSuma.toString());
    } else {
      const nuevosSeleccionados = selectedFiadosPagados.filter(id => id !== idMov);
      setSelectedFiadosPagados(nuevosSeleccionados);
      const nuevaSuma = fiadosPendientesAbono
        .filter(item => nuevosSeleccionados.includes(item.idMov))
        .reduce((acc, item) => acc + (typeof item.saldoPendiente === 'number' ? item.saldoPendiente : item.monto), 0);
      setFormAbonoMonto(nuevaSuma > 0 ? nuevaSuma.toString() : '');
    }
  };

  // Simulación en tiempo real de cómo se distribuirá el pago entre los fiados seleccionados o todos los pendientes
  const simulacionDistribucionAbono = useMemo(() => {
    const montoNum = parseFloat(formAbonoMonto);
    if (isNaN(montoNum) || montoNum <= 0 || fiadosPendientesAbono.length === 0) {
      return null;
    }

    // Prioridad: primero fiados seleccionados expresamente (en orden cronológico), luego los demás
    let listaObjetivo: Movimiento[] = [];
    if (selectedFiadosPagados.length > 0) {
      const seleccionados = fiadosPendientesAbono.filter(f => selectedFiadosPagados.includes(f.idMov));
      const noSeleccionados = fiadosPendientesAbono.filter(f => !selectedFiadosPagados.includes(f.idMov));
      listaObjetivo = [...seleccionados, ...noSeleccionados];
    } else {
      listaObjetivo = fiadosPendientesAbono;
    }

    let restante = montoNum;
    const resultados: Record<number, {
      deudaPendiente: number;
      aplicado: number;
      quedaPendiente: number;
      estado: 'PAGO_COMPLETO' | 'PAGO_PARCIAL' | 'SIN_CUBRIR';
    }> = {};

    let countCompletos = 0;
    let parcialItem: { idMov: number; aplicado: number; quedaPendiente: number } | null = null;

    for (const f of listaObjetivo) {
      const deuda = typeof f.saldoPendiente === 'number' ? f.saldoPendiente : f.monto;
      if (deuda <= 0) continue;

      if (restante <= 0) {
        resultados[f.idMov] = {
          deudaPendiente: deuda,
          aplicado: 0,
          quedaPendiente: deuda,
          estado: 'SIN_CUBRIR'
        };
        continue;
      }

      if (restante >= deuda) {
        // Cubre completo
        resultados[f.idMov] = {
          deudaPendiente: deuda,
          aplicado: deuda,
          quedaPendiente: 0,
          estado: 'PAGO_COMPLETO'
        };
        restante = Math.round((restante - deuda) * 100) / 100;
        countCompletos++;
      } else {
        // Cubre parcial
        const aplicado = restante;
        const queda = Math.round((deuda - aplicado) * 100) / 100;
        resultados[f.idMov] = {
          deudaPendiente: deuda,
          aplicado,
          quedaPendiente: queda,
          estado: 'PAGO_PARCIAL'
        };
        parcialItem = { idMov: f.idMov, aplicado, quedaPendiente: queda };
        restante = 0;
      }
    }

    return {
      resultados,
      countCompletos,
      parcialItem,
      montoNum
    };
  }, [formAbonoMonto, fiadosPendientesAbono, selectedFiadosPagados]);

  return (
      <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col selection:bg-blue-500 selection:text-white">
      {/* Toast Notifications */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      {/* ======================================================== */}
      {/* INDICADOR OFFLINE & COLA DE SINCRONIZACIÓN */}
      {/* ======================================================== */}
      <OfflineSyncIndicator
        isOnline={isOnline}
        pendingCount={pendingOfflineCount}
        onForceSync={handleForceSync}
      />

      {/* Modals */}
      <ReceiptModal movimiento={activeReceipt} onClose={() => setActiveReceipt(null)} />

      <LimitExceededModal data={limitExceededData} onClose={() => setLimitExceededData(null)} />
      <ApkGuideModal isOpen={store.isDeveloperSession() && isApkGuideOpen} onClose={() => setIsApkGuideOpen(false)} />
      <GoogleSheetsConfigModal
        isOpen={store.isDeveloperSession() && isSheetsConfigOpen}
        onClose={() => setIsSheetsConfigOpen(false)}
        onConfigChanged={refreshAdminDashboard}
      />
      <SupabaseConfigModal
        isOpen={store.isDeveloperSession() && isSupabaseModalOpen}
        onClose={() => setIsSupabaseModalOpen(false)}
        onSynced={refreshAdminDashboard}
      />
      <GoogleChatModal
        isOpen={store.isDeveloperSession() && isGoogleChatOpen}
        onClose={() => setIsGoogleChatOpen(false)}
        showToast={showToast}
      />
      <ColmadoSettingsModal
        isOpen={isColmadoSettingsOpen}
        onClose={() => setIsColmadoSettingsOpen(false)}
        vistaTablaMovimientos={vistaTablaMovimientos}
        onToggleVistaTabla={(val) => {
          setVistaTablaMovimientos(val);
          showToast('Vista de Movimientos', val ? 'Formato Hoja de Cálculo activado' : 'Formato Tarjetas activado', 'info');
        }}
        onSaved={updated => {
          setDatosColmado(updated);
          showToast('Datos del Colmado Guardados', updated.nombre, 'success');
        }}
      />
      <NotificationCenterModal
        isOpen={isNotificationModalOpen}
        onClose={() => setIsNotificationModalOpen(false)}
        rol={currentView.startsWith('admin') ? 'admin' : 'cliente'}
        clienteId={currentClient?.id}
          onSelectNotification={(notif) => {
            setIsNotificationModalOpen(false);
            if (currentView.startsWith('admin')) {
              if (notif.clienteId) {
                const target = adminClientes.find(c => c.id === notif.clienteId);
                if (target) openClientDetail(target);
              }
            } else if (notif.tipo === 'consumo' || notif.tipo === 'abono') {
              setClientTab('movimientos');
            }
          }}
          onOpenSettings={() => {
            setIsNotificationModalOpen(false);
            if (currentView.startsWith('admin')) {
              setIsColmadoSettingsOpen(true);
            } else {
              setClientTab('perfil');
            }
          }}
        />
      <EditLimitModal
        isOpen={editLimitModal.isOpen}
        nombreCliente={editLimitModal.nombre}
        saldoActual={editLimitModal.saldo}
        limiteActual={editLimitModal.limite}
        onClose={() => setEditLimitModal(prev => ({ ...prev, isOpen: false }))}
        onSave={async nuevo => {
          await store.actualizarLimiteCliente(editLimitModal.targetId, nuevo, editLimitModal.esCliente);
          showToast('Límite actualizado', `Nuevo límite: ${formatoMoneda(nuevo)}`, 'success');
          await refreshAdminDashboard();
          if (editLimitModal.esCliente && currentClient) {
            const updated = store.getDashboardAdmin();
            updated.then(d => {
              const cli = d.clientes.find(c => c.id === currentClient.id);
              if (cli) setCurrentClient(cli);
            });
          }
        }}
      />
      <EditPaymentDaysModal
        isOpen={editPaymentDaysModal.isOpen}
        nombreCliente={editPaymentDaysModal.nombre}
        diasActuales={editPaymentDaysModal.dias}
        onClose={() => setEditPaymentDaysModal(prev => ({ ...prev, isOpen: false }))}
        onSave={async dias => {
          await store.actualizarDiasPagoCliente(editPaymentDaysModal.targetId, dias);
          showToast('Días de pago guardados', `Días: ${dias}`, 'success');
          await refreshAdminDashboard();
        }}
      />
      <AuthorizedModal
        isOpen={authModal.isOpen}
        modo={authModal.modo}
        autorizado={authModal.autorizado}
        onClose={() => setAuthModal(prev => ({ ...prev, isOpen: false }))}
        onSave={async (nombre, parentesco, telefono) => {
          if (authModal.modo === 'editar' && authModal.autorizado) {
            await store.editarAutorizado(authModal.autorizado.id, nombre, parentesco, authModal.esCliente, telefono);
            showToast('Autorizado actualizado', nombre, 'success');
          } else {
            await store.agregarAutorizadoCliente(authModal.targetClienteId, nombre, parentesco, authModal.esCliente, telefono);
            const cli = adminClientes.find(c => c.id === authModal.targetClienteId);
            notificationService.notifyNuevoAutorizado(
              cli?.nombre || 'Cliente',
              nombre,
              parentesco,
              authModal.targetClienteId
            ).catch(() => {});
            showToast('Autorizado agregado', nombre, 'success');
            if (currentView === 'admin-autorizado') {
              setCurrentView('admin-dashboard');
              setAdminTab('clientes');
            }
          }
          if (authModal.esCliente) {
            setClientAutorizados(store.getAutorizadosDeCliente(authModal.targetClienteId));
          }
          await refreshAdminDashboard();
        }}
      />
      <DeleteAuthorizedModal
        autorizado={deleteAuthModal.autorizado}
        onClose={() => setDeleteAuthModal({ autorizado: null, targetClienteId: 0, esCliente: false })}
        onConfirm={async () => {
          if (deleteAuthModal.autorizado) {
            await store.eliminarAutorizado(
              deleteAuthModal.autorizado.id,
              deleteAuthModal.targetClienteId,
              deleteAuthModal.esCliente
            );
            showToast('Eliminado', deleteAuthModal.autorizado.nombre, 'success');
            if (deleteAuthModal.esCliente) {
              setClientAutorizados(store.getAutorizadosDeCliente(deleteAuthModal.targetClienteId));
            }
            await refreshAdminDashboard();
          }
        }}
      />
      <WhatsAppModal
        isOpen={!!whatsAppModalCliente}
        cliente={whatsAppModalCliente}
        nombreColmado={datosColmado.nombre}
        onClose={() => setWhatsAppModalCliente(null)}
        showToast={showToast}
        onSent={(c) => {
          vibrate(20);
          store.registrarLog('Colmadero', 'Admin', 'Envío Recordatorio WhatsApp', `Cliente: ${c.nombre} - Monto: ${formatoMoneda(c.saldo)}`);
          showToast('WhatsApp Abierto', `Abriendo recordatorio para ${c.nombre}`, 'success');
        }}
      />
      <ClientQrModal
        cliente={activeQrModalCliente}
        onClose={() => setActiveQrModalCliente(null)}
      />
      <ClientNfcModal
        cliente={activeNfcModalCliente}
        onClose={() => setActiveNfcModalCliente(null)}
        onSuccess={async (nuevoUid) => {
          await refreshAdminDashboard();
          if (selectedClientDetail && activeNfcModalCliente && selectedClientDetail.id === activeNfcModalCliente.id) {
            setSelectedClientDetail(prev => prev ? { ...prev, nfcUid: nuevoUid || undefined } : null);
          }
          showToast(
            nuevoUid ? 'NFC Vinculado' : 'NFC Desvinculado',
            nuevoUid ? `Tag UID: ${nuevoUid}` : 'El tag NFC ha sido removido del cliente',
            'success'
          );
        }}
      />
      <ProductsModal
        isOpen={isProductsModalOpen}
        onClose={() => setIsProductsModalOpen(false)}
      />
      <ChangePinModal
        isOpen={isChangePinModalOpen}
        cliente={currentClient}
        onClose={() => setIsChangePinModalOpen(false)}
        onSuccess={(nuevoPin) => {
          vibrate(20);
          showToast('PIN Actualizado', 'Tu nuevo PIN ha sido guardado exitosamente', 'success');
          if (currentClient) {
            setCurrentClient(prev => prev ? { ...prev, pin: nuevoPin } : null);
          }
          refreshAdminDashboard();
        }}
      />
      <EditClientModal
        isOpen={!!clientToEdit}
        cliente={clientToEdit}
        onClose={() => setClientToEdit(null)}
        onSave={handleEditarCliente}
      />
      <DeleteClientModal
        isOpen={!!clientToDelete}
        cliente={clientToDelete}
        onClose={() => setClientToDelete(null)}
        onConfirm={handleEliminarCliente}
      />

      {/* Main Container - Responsive Mobile-First Root */}
      <div className={`w-full flex flex-col relative ${currentView === 'client-dashboard' ? 'flex-none h-[100dvh] overflow-hidden' : 'flex-1 overflow-x-clip'}`}>
        
        {/* ======================================================== */}
        {/* 2. ADMIN LOGIN */}
        {/* ======================================================== */}
        {currentView === 'admin-login' && (
          <LoginView
            initialRole="admin"
            onAdminLogin={handleAdminLogin}
            onClientLogin={handleClientLogin}
            onOpenApkGuide={() => { vibrate(10); setIsApkGuideOpen(true); }}
            datosColmado={datosColmado}
            adminEmail={adminEmail}
            setAdminEmail={setAdminEmail}
            adminPass={adminPass}
            setAdminPass={setAdminPass}
            adminRemember={adminRemember}
            setAdminRemember={setAdminRemember}
            clientPhone={clientPhone}
            setClientPhone={setClientPhone}
            clientPin={clientPin}
            setClientPin={setClientPin}
            clientRemember={clientRemember}
            setClientRemember={setClientRemember}
            isSubmitting={isSubmitting}
            onRoleChanged={(r) => {
              setCurrentView(r === 'client' ? 'client-login' : 'admin-login');
            }}
          />
        )}

        {/* ======================================================== */}
        {/* 3. PANEL ADMINISTRATIVO CON SIDEBAR FIJO EN PC */}
        {/* ======================================================== */}
        {currentView.startsWith('admin-') && currentView !== 'admin-login' && (
          <div id="view-admin-dashboard" className="w-full flex-1 flex flex-col lg:flex-row relative bg-slate-50 min-h-[100dvh] lg:h-screen lg:overflow-hidden">
            
            {/* Sidebar Desktop y Tablet (≥ 1024px) - Retraíble/Expandible */}
            <aside
              className={`hidden lg:flex lg:flex-col bg-slate-900 sticky top-0 h-screen border-r border-slate-800 z-30 shrink-0 select-none overflow-y-auto overflow-x-hidden transition-all duration-300 ease-in-out ${
                isSidebarCollapsed ? 'lg:w-[76px]' : 'lg:w-64'
              }`}
            >
              {/* Sidebar Header */}
              <div className={`border-b border-slate-800 transition-all duration-300 ${isSidebarCollapsed ? 'p-3 flex flex-col items-center gap-2' : 'p-4 flex items-center justify-between gap-2'}`}>
                {!isSidebarCollapsed ? (
                  <>
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 bg-blue-600 rounded-2xl flex items-center justify-center text-white shadow-md shadow-blue-500/20 shrink-0">
                        <ShoppingBag className="w-5 h-5 text-yellow-300" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-black text-white text-sm leading-tight truncate">{datosColmado.nombre}</h3>
                        <p className="text-blue-400 text-[10px] font-bold">Panel Colmadero</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={toggleSidebar}
                      className="w-8 h-8 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center transition shrink-0 cursor-pointer"
                      title="Retraer barra lateral"
                      aria-label="Retraer barra lateral"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                  </>
                ) : (
                  <div className="w-full flex flex-col items-center gap-2">
                    <button
                      type="button"
                      onClick={toggleSidebar}
                      className="w-10 h-10 bg-blue-600 hover:bg-blue-500 rounded-2xl flex items-center justify-center text-white shadow-md shadow-blue-500/20 transition cursor-pointer relative group"
                      title="Expandir barra lateral"
                      aria-label="Expandir barra lateral"
                    >
                      <ShoppingBag className="w-5 h-5 text-yellow-300" />
                      <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-slate-800 border border-slate-700 rounded-full flex items-center justify-center text-slate-300 shadow-xs">
                        <ChevronRight className="w-3 h-3" />
                      </div>
                    </button>
                  </div>
                )}
              </div>

              {/* Sidebar Navigation */}
              <nav className="flex-1 p-2 space-y-1 overflow-y-auto">
                <button
                  type="button"
                  data-nav-tab="inicio"
                  title="Inicio & Métricas"
                  onTouchStart={() => { vibrate(10); setAdminTab('inicio'); setCurrentView('admin-dashboard'); }}
                  onClick={() => { vibrate(10); setAdminTab('inicio'); setCurrentView('admin-dashboard'); }}
                  className={`w-full flex items-center rounded-xl text-xs font-bold transition touch-manipulation cursor-pointer ${
                    isSidebarCollapsed ? 'justify-center p-3' : 'gap-3 px-3.5 py-2.5'
                  } ${
                    currentView === 'admin-dashboard' && adminTab === 'inicio'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/80'
                  }`}
                >
                  <Home className="w-4 h-4 shrink-0" />
                  {!isSidebarCollapsed && <span className="truncate">Inicio & Métricas</span>}
                </button>

                <button
                  type="button"
                  data-nav-tab="clientes"
                  title="Clientes"
                  onTouchStart={() => { vibrate(10); setAdminTab('clientes'); setCurrentView('admin-dashboard'); }}
                  onClick={() => { vibrate(10); setAdminTab('clientes'); setCurrentView('admin-dashboard'); }}
                  className={`w-full flex items-center rounded-xl text-xs font-bold transition touch-manipulation cursor-pointer ${
                    isSidebarCollapsed ? 'justify-center p-3' : 'gap-3 px-3.5 py-2.5'
                  } ${
                    (currentView === 'admin-dashboard' && adminTab === 'clientes') || currentView === 'admin-detalle-cliente'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/80'
                  }`}
                >
                  <Users className="w-4 h-4 shrink-0" />
                  {!isSidebarCollapsed && <span className="truncate">Clientes</span>}
                </button>

                <button
                  type="button"
                  data-nav-tab="historial"
                  title="Historial General"
                  onTouchStart={() => { vibrate(10); setAdminTab('historial'); setCurrentView('admin-dashboard'); }}
                  onClick={() => { vibrate(10); setAdminTab('historial'); setCurrentView('admin-dashboard'); }}
                  className={`w-full flex items-center rounded-xl text-xs font-bold transition touch-manipulation cursor-pointer ${
                    isSidebarCollapsed ? 'justify-center p-3' : 'gap-3 px-3.5 py-2.5'
                  } ${
                    currentView === 'admin-dashboard' && adminTab === 'historial'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800/80'
                  }`}
                >
                  <Clock className="w-4 h-4 shrink-0" />
                  {!isSidebarCollapsed && <span className="truncate">Historial General</span>}
                </button>

                {!isSidebarCollapsed ? (
                  <div className="pt-3 pb-1 px-3 text-[10px] font-black text-slate-500 uppercase tracking-wider truncate">
                    Acciones Rápidas
                  </div>
                ) : (
                  <div className="my-2 border-t border-slate-800/80 mx-1" />
                )}

                <button
                  onClick={() => { vibrate(); setCurrentView('admin-fiado'); }}
                  title="Registrar Fiado"
                  className={`w-full flex items-center rounded-xl text-xs font-medium transition cursor-pointer ${
                    isSidebarCollapsed ? 'justify-center p-2.5' : 'gap-3 px-3.5 py-2'
                  } ${
                    currentView === 'admin-fiado'
                      ? 'bg-blue-600 text-white font-bold shadow-sm'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  <PlusCircle className={`w-4 h-4 shrink-0 ${currentView === 'admin-fiado' ? 'text-white' : 'text-blue-400'}`} />
                  {!isSidebarCollapsed && <span className="truncate">Registrar Fiado</span>}
                </button>

                <button
                  onClick={() => { vibrate(); setCurrentView('admin-abono'); }}
                  title="Registrar Abono"
                  className={`w-full flex items-center rounded-xl text-xs font-medium transition cursor-pointer ${
                    isSidebarCollapsed ? 'justify-center p-2.5' : 'gap-3 px-3.5 py-2'
                  } ${
                    currentView === 'admin-abono'
                      ? 'bg-blue-600 text-white font-bold shadow-sm'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  <ArrowDownLeft className={`w-4 h-4 shrink-0 ${currentView === 'admin-abono' ? 'text-white' : 'text-emerald-400'}`} />
                  {!isSidebarCollapsed && <span className="truncate">Registrar Abono</span>}
                </button>

                <button
                  onClick={() => { vibrate(); setCurrentView('admin-crear-cliente'); }}
                  title="Nuevo Cliente"
                  className={`w-full flex items-center rounded-xl text-xs font-medium transition cursor-pointer ${
                    isSidebarCollapsed ? 'justify-center p-2.5' : 'gap-3 px-3.5 py-2'
                  } ${
                    currentView === 'admin-crear-cliente'
                      ? 'bg-blue-600 text-white font-bold shadow-sm'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  <Users className={`w-4 h-4 shrink-0 ${currentView === 'admin-crear-cliente' ? 'text-white' : 'text-indigo-400'}`} />
                  {!isSidebarCollapsed && <span className="truncate">Nuevo Cliente</span>}
                </button>

                <button
                  onClick={() => { vibrate(); setCurrentView('admin-autorizado'); }}
                  title="Agregar Autorizado"
                  className={`w-full flex items-center rounded-xl text-xs font-medium transition cursor-pointer ${
                    isSidebarCollapsed ? 'justify-center p-2.5' : 'gap-3 px-3.5 py-2'
                  } ${
                    currentView === 'admin-autorizado'
                      ? 'bg-blue-600 text-white font-bold shadow-sm'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  <UserCheck className={`w-4 h-4 shrink-0 ${currentView === 'admin-autorizado' ? 'text-white' : 'text-purple-400'}`} />
                  {!isSidebarCollapsed && <span className="truncate">Agregar Autorizado</span>}
                </button>

                <button
                  onClick={() => { vibrate(); setIsProductsModalOpen(true); }}
                  title="Productos"
                  className={`w-full flex items-center rounded-xl text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition cursor-pointer ${
                    isSidebarCollapsed ? 'justify-center p-2.5' : 'gap-3 px-3.5 py-2'
                  }`}
                >
                  <Tag className="w-4 h-4 text-amber-400 shrink-0" />
                  {!isSidebarCollapsed && <span className="truncate">Productos</span>}
                </button>

                {!isSidebarCollapsed ? (
                  <div className="pt-3 pb-1 px-3 text-[10px] font-black text-slate-500 uppercase tracking-wider truncate">
                    Configuración
                  </div>
                ) : (
                  <div className="my-2 border-t border-slate-800/80 mx-1" />
                )}

                <button
                  onClick={() => { vibrate(); setIsColmadoSettingsOpen(true); }}
                  title="Datos del Colmado"
                  className={`w-full flex items-center rounded-xl text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition cursor-pointer ${
                    isSidebarCollapsed ? 'justify-center p-2.5' : 'gap-3 px-3.5 py-2'
                  }`}
                >
                  <Store className="w-4 h-4 text-amber-400 shrink-0" />
                  {!isSidebarCollapsed && <span className="truncate">Datos del Colmado</span>}
                </button>

                {store.isDeveloperSession() && (
                  <>
                    <button
                      onClick={() => { vibrate(); setIsSupabaseModalOpen(true); }}
                      title="Supabase DB"
                      className={`w-full flex items-center rounded-xl text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition cursor-pointer ${
                        isSidebarCollapsed ? 'justify-center p-2.5' : 'justify-between px-3.5 py-2'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <Database className="w-4 h-4 text-emerald-400 shrink-0" />
                        {!isSidebarCollapsed && <span className="truncate">Supabase DB</span>}
                      </div>
                      {!isSidebarCollapsed && (
                        <span className="text-[10px] bg-emerald-500/20 text-emerald-300 font-bold px-1.5 py-0.5 rounded">
                          Conectado
                        </span>
                      )}
                    </button>

                    <button
                      onClick={() => { vibrate(); setIsSheetsConfigOpen(true); }}
                      title="Google Sheets API"
                      className={`w-full flex items-center rounded-xl text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition cursor-pointer ${
                        isSidebarCollapsed ? 'justify-center p-2.5' : 'gap-3 px-3.5 py-2'
                      }`}
                    >
                      <FileSpreadsheet className="w-4 h-4 text-teal-400 shrink-0" />
                      {!isSidebarCollapsed && <span className="truncate">Google Sheets API</span>}
                    </button>
                  </>
                )}

                <button
                  onClick={() => { vibrate(); setCurrentView('admin-usuarios'); }}
                  title="Usuarios y Roles"
                  className={`w-full flex items-center rounded-xl text-xs font-medium transition cursor-pointer relative ${
                    isSidebarCollapsed ? 'justify-center p-2.5' : 'justify-between px-3.5 py-2'
                  } ${
                    currentView === 'admin-usuarios'
                      ? 'bg-blue-600 text-white font-bold shadow-sm'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <UserCheck className={`w-4 h-4 shrink-0 ${currentView === 'admin-usuarios' ? 'text-white' : 'text-purple-400'}`} />
                    {!isSidebarCollapsed && <span className="truncate">Usuarios y Roles</span>}
                  </div>
                  {!isSidebarCollapsed ? (
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                      currentView === 'admin-usuarios'
                        ? 'bg-white/20 text-white'
                        : 'bg-purple-500/20 text-purple-300'
                    }`}>
                      {store.getUsuarios().length}
                    </span>
                  ) : (
                    <span className="absolute top-1.5 right-1.5 min-w-3.5 h-3.5 px-0.5 bg-purple-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center">
                      {store.getUsuarios().length}
                    </span>
                  )}
                </button>

                <button
                  onClick={() => { vibrate(); setCurrentView('admin-analitica'); }}
                  title="Análisis del Negocio"
                  className={`w-full flex items-center rounded-xl text-xs font-medium transition cursor-pointer ${
                    isSidebarCollapsed ? 'justify-center p-2.5' : 'gap-3 px-3.5 py-2'
                  } ${
                    currentView === 'admin-analitica'
                      ? 'bg-blue-600 text-white font-bold shadow-sm'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  <BarChart3 className={`w-4 h-4 shrink-0 ${currentView === 'admin-analitica' ? 'text-white' : 'text-emerald-400'}`} />
                  {!isSidebarCollapsed && <span className="truncate">Análisis del Negocio</span>}
                </button>

                <button
                  onClick={() => { vibrate(); setCurrentView('admin-auditoria'); }}
                  title="Auditoría"
                  className={`w-full flex items-center rounded-xl text-xs font-medium transition cursor-pointer ${
                    isSidebarCollapsed ? 'justify-center p-2.5' : 'gap-3 px-3.5 py-2'
                  } ${
                    currentView === 'admin-auditoria'
                      ? 'bg-blue-600 text-white font-bold shadow-sm'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  <Shield className={`w-4 h-4 shrink-0 ${currentView === 'admin-auditoria' ? 'text-white' : 'text-blue-400'}`} />
                  {!isSidebarCollapsed && <span className="truncate">Auditoría</span>}
                </button>

                <button
                  onClick={() => { vibrate(); setIsNotificationModalOpen(true); }}
                  title="Notificaciones"
                  className={`w-full flex items-center rounded-xl text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition cursor-pointer relative ${
                    isSidebarCollapsed ? 'justify-center p-2.5' : 'justify-between px-3.5 py-2'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Bell className="w-4 h-4 text-rose-400 shrink-0" />
                    {!isSidebarCollapsed && <span className="truncate">Notificaciones</span>}
                  </div>
                  {notificationService.getUnreadCount('admin') > 0 && (
                    !isSidebarCollapsed ? (
                      <span className="text-[10px] bg-red-600 text-white font-black px-1.5 py-0.5 rounded-full">
                        {notificationService.getUnreadCount('admin')}
                      </span>
                    ) : (
                      <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                    )
                  )}
                </button>
              </nav>

              {/* Sidebar Footer */}
              <div className={`border-t border-slate-800 bg-slate-950/40 transition-all duration-300 ${isSidebarCollapsed ? 'p-2 flex flex-col items-center gap-2' : 'p-4 flex items-center justify-between'}`}>
                {!isSidebarCollapsed ? (
                  <>
                    <div className="min-w-0 pr-2">
                      <div className="text-xs font-bold text-white truncate">
                        {currentAdminUser?.nombre || 'Administrador'}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate flex items-center gap-1.5 mt-0.5">
                        <span
                          className={`inline-block w-1.5 h-1.5 rounded-full shrink-0 ${
                            currentAdminUser?.rol === 'Desarrollador'
                              ? 'bg-amber-400'
                              : currentAdminUser?.rol === 'Admin'
                              ? 'bg-purple-400'
                              : currentAdminUser?.rol === 'Supervisor'
                              ? 'bg-blue-400'
                              : 'bg-emerald-400'
                          }`}
                        />
                        <span className="font-semibold text-slate-300 truncate">
                          Rol: {currentAdminUser?.rol || 'Admin'}
                        </span>
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        vibrate();
                        setCurrentAdminUser(null);
                        void signOutStaffSupabase();
                        stopSupabaseRealtime();
                        store.setDeveloperSession(false);
                        store.setDemoSession(false);
                        localStorage.removeItem('colmado_current_admin_user');
                        setCurrentView('admin-login');
                        showToast('Sesión Cerrada', '', 'info');
                      }}
                      className="p-2 rounded-xl text-slate-400 hover:text-red-400 hover:bg-slate-800 transition cursor-pointer shrink-0"
                      title="Cerrar Sesión"
                    >
                      <LogOut className="w-4 h-4" />
                    </button>
                  </>
                ) : (
                  <>
                    <div
                      className="w-9 h-9 rounded-xl bg-slate-800 flex items-center justify-center font-black text-xs text-white relative"
                      title={`${currentAdminUser?.nombre || 'Administrador'} (Rol: ${currentAdminUser?.rol || 'Admin'})`}
                    >
                      {(currentAdminUser?.nombre || 'A').charAt(0).toUpperCase()}
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full border border-slate-900 ${
                          currentAdminUser?.rol === 'Desarrollador'
                            ? 'bg-amber-400'
                            : currentAdminUser?.rol === 'Admin'
                            ? 'bg-purple-400'
                            : currentAdminUser?.rol === 'Supervisor'
                            ? 'bg-blue-400'
                            : 'bg-emerald-400'
                        }`}
                      />
                    </div>
                    <button
                      onClick={() => {
                        vibrate();
                        setCurrentAdminUser(null);
                        void signOutStaffSupabase();
                        stopSupabaseRealtime();
                        store.setDeveloperSession(false);
                        store.setDemoSession(false);
                        localStorage.removeItem('colmado_current_admin_user');
                        setCurrentView('admin-login');
                        showToast('Sesión Cerrada', '', 'info');
                      }}
                      className="w-9 h-9 rounded-xl text-slate-400 hover:text-red-400 hover:bg-slate-800 flex items-center justify-center transition cursor-pointer"
                      title="Cerrar Sesión"
                    >
                      <LogOut className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
            </aside>

            {/* Drawer Backdrop y Drawer Lateral (solo se renderizan cuando está abierto para evitar interceptar toques o clics) */}
            {drawerOpen && (
              <>
                <div
                  onClick={() => setDrawerOpen(false)}
                  className="drawer-backdrop open"
                />
                <div className="drawer open">
              <div className="header-gradient p-6 pt-[calc(1.5rem+env(safe-area-inset-top))] text-white shrink-0">
                <div className="w-14 h-14 bg-white/20 rounded-2xl flex items-center justify-center mb-3">
                  <ShoppingBag className="w-7 h-7 text-yellow-300" />
                </div>
                <h3 className="font-extrabold text-lg">Súper Colmado</h3>
                <p className="text-blue-100 text-xs">DAVID · Panel de Control</p>
              </div>

              <div className="flex-1 py-3 overflow-y-auto divide-y divide-slate-100">
                <div className="py-2 space-y-1">
                  <button
                    type="button"
                    data-nav-tab="inicio"
                    onTouchStart={() => { vibrate(10); setAdminTab('inicio'); setCurrentView('admin-dashboard'); setDrawerOpen(false); }}
                    onClick={() => { vibrate(10); setAdminTab('inicio'); setCurrentView('admin-dashboard'); setDrawerOpen(false); }}
                    className={`w-full flex items-center gap-3 px-6 py-3.5 text-sm font-bold transition touch-manipulation cursor-pointer ${
                      currentView === 'admin-dashboard' && adminTab === 'inicio' ? 'bg-blue-50 text-blue-700' : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Home className="w-5 h-5 text-blue-600" />
                    Inicio
                  </button>

                  <button
                    type="button"
                    data-nav-tab="clientes"
                    onTouchStart={() => { vibrate(10); setAdminTab('clientes'); setCurrentView('admin-dashboard'); setDrawerOpen(false); }}
                    onClick={() => { vibrate(10); setAdminTab('clientes'); setCurrentView('admin-dashboard'); setDrawerOpen(false); }}
                    className={`w-full flex items-center gap-3 px-6 py-3.5 text-sm font-bold transition touch-manipulation cursor-pointer ${
                      currentView === 'admin-dashboard' && adminTab === 'clientes' ? 'bg-blue-50 text-blue-700' : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Users className="w-5 h-5 text-blue-600" />
                    Clientes
                  </button>

                  <button
                    type="button"
                    data-nav-tab="historial"
                    onTouchStart={() => { vibrate(10); setAdminTab('historial'); setCurrentView('admin-dashboard'); setDrawerOpen(false); }}
                    onClick={() => { vibrate(10); setAdminTab('historial'); setCurrentView('admin-dashboard'); setDrawerOpen(false); }}
                    className={`w-full flex items-center gap-3 px-6 py-3.5 text-sm font-bold transition touch-manipulation cursor-pointer ${
                      currentView === 'admin-dashboard' && adminTab === 'historial' ? 'bg-blue-50 text-blue-700' : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <Clock className="w-5 h-5 text-blue-600" />
                    Historial de Movimientos
                  </button>

                  <button
                    type="button"
                    onClick={() => { vibrate(10); setCurrentView('admin-analitica'); setDrawerOpen(false); }}
                    className={`w-full flex items-center gap-3 px-6 py-3.5 text-sm font-bold transition touch-manipulation cursor-pointer ${
                      currentView === 'admin-analitica' ? 'bg-blue-50 text-blue-700' : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <BarChart3 className="w-5 h-5 text-emerald-600" />
                    Análisis del Negocio
                  </button>

                  <button
                    onClick={() => { setCurrentView('admin-usuarios'); setDrawerOpen(false); }}
                    className="w-full flex items-center justify-between px-6 py-3.5 text-sm font-bold text-slate-700 hover:bg-slate-50 transition"
                  >
                    <div className="flex items-center gap-3">
                      <UserCheck className="w-5 h-5 text-purple-600" />
                      <span>Usuarios y Roles</span>
                    </div>
                    <span className="text-[10px] bg-purple-100 text-purple-700 font-extrabold px-2 py-0.5 rounded-full">
                      {store.getUsuarios().length}
                    </span>
                  </button>

                  <button
                    onClick={() => { setCurrentView('admin-auditoria'); setDrawerOpen(false); }}
                    className="w-full flex items-center gap-3 px-6 py-3.5 text-sm font-bold text-slate-700 hover:bg-slate-50 transition"
                  >
                    <Shield className="w-5 h-5 text-blue-600" />
                    Auditoría del Sistema
                  </button>

                  <button
                    onClick={() => { setIsColmadoSettingsOpen(true); setDrawerOpen(false); }}
                    className="w-full flex items-center justify-between px-6 py-3.5 text-sm font-bold text-slate-700 hover:bg-slate-50 transition"
                  >
                    <div className="flex items-center gap-3">
                      <Store className="w-5 h-5 text-blue-600" />
                      <span>Datos del Colmado</span>
                    </div>
                    <span className="text-[10px] bg-blue-100 text-blue-700 font-extrabold px-2 py-0.5 rounded-full">
                      Editar
                    </span>
                  </button>

                  {store.isDeveloperSession() && (
                    <button
                      onClick={() => { setIsSupabaseModalOpen(true); setDrawerOpen(false); }}
                      className="w-full flex items-center justify-between px-6 py-3.5 text-sm font-bold text-slate-700 hover:bg-slate-50 transition"
                    >
                      <div className="flex items-center gap-3">
                        <Database className="w-5 h-5 text-emerald-600" />
                        <span>Base de Datos Supabase</span>
                      </div>
                      <span className="text-[10px] bg-emerald-100 text-emerald-800 font-extrabold px-2 py-0.5 rounded-full">
                        Conectado
                      </span>
                    </button>
                  )}

                  <button
                    onClick={() => { setIsNotificationModalOpen(true); setDrawerOpen(false); }}
                    className="w-full flex items-center justify-between px-6 py-3.5 text-sm font-bold text-slate-700 hover:bg-slate-50 transition"
                  >
                    <div className="flex items-center gap-3">
                      <Bell className="w-5 h-5 text-blue-600" />
                      <span>Notificaciones Push</span>
                    </div>
                    {notificationService.getUnreadCount('admin') > 0 ? (
                      <span className="text-[10px] bg-red-600 text-white font-black px-2 py-0.5 rounded-full">
                        {notificationService.getUnreadCount('admin')} nuevas
                      </span>
                    ) : (
                      <span className="text-[10px] bg-slate-100 text-slate-600 font-bold px-2 py-0.5 rounded-full">
                        SW API
                      </span>
                    )}
                  </button>
                </div>

                <div className="py-2 space-y-1">
                  {store.isDeveloperSession() && (
                    <>
                      <button
                        onClick={() => { setIsSheetsConfigOpen(true); setDrawerOpen(false); }}
                        className="w-full flex items-center gap-3 px-6 py-3.5 text-sm font-bold text-emerald-700 hover:bg-emerald-50 transition"
                      >
                        <Database className="w-5 h-5 text-emerald-600" />
                        Google Sheets & API
                      </button>
                      <button
                        onClick={() => { setIsGoogleChatOpen(true); setDrawerOpen(false); }}
                        className="w-full flex items-center gap-3 px-6 py-3.5 text-sm font-bold text-blue-700 hover:bg-blue-50 transition"
                      >
                        <MessageSquare className="w-5 h-5 text-blue-600" />
                        Google Chat
                      </button>
                      <button
                        onClick={() => { setIsApkGuideOpen(true); setDrawerOpen(false); }}
                        className="w-full flex items-center gap-3 px-6 py-3.5 text-sm font-bold text-indigo-700 hover:bg-indigo-50 transition"
                      >
                        <Smartphone className="w-5 h-5 text-indigo-600" />
                        Generar APK Móvil
                      </button>
                    </>
                  )}

                  <button
                    onClick={forzarActualizacionYLimpiarCache}
                    className="w-full flex items-center gap-3 px-6 py-3.5 text-sm font-bold text-amber-700 hover:bg-amber-50 transition cursor-pointer"
                  >
                    <RefreshCw className="w-5 h-5 text-amber-600" />
                    Forzar Actualización / Limpiar Caché
                  </button>
                </div>
              </div>

              <div className="p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] border-t border-slate-100">
                <button
                  onClick={() => {
                    vibrate();
                    setDrawerOpen(false);
                    setCurrentAdminUser(null);
                    void signOutStaffSupabase();
                    stopSupabaseRealtime();
                    store.setDeveloperSession(false);
                    store.setDemoSession(false);
                    localStorage.removeItem('colmado_current_admin_user');
                    setCurrentView('admin-login');
                    showToast('Sesión Cerrada', '', 'info');
                  }}
                  className="w-full py-3 bg-red-50 hover:bg-red-100 text-red-600 font-bold text-sm rounded-xl flex items-center justify-center gap-2 transition"
                >
                  <LogOut className="w-4 h-4" />
                  Cerrar Sesión
                </button>
              </div>
            </div>
          </>
        )}

            {/* MAIN CONTENT AREA PARA ADMIN DASHBOARD */}
            {currentView === 'admin-dashboard' && (
              <>
                {/* Header móvil FIXED (inmovilizado en la parte superior con safe-area) */}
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
                        {adminTab === 'inicio' ? datosColmado.slogan : adminTab === 'clientes' ? 'Directorio de Clientes' : 'Historial General'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <NotificationBellButton
                      rol="admin"
                      onClick={() => { vibrate(); setIsNotificationModalOpen(true); }}
                      className="bg-white/20 hover:bg-white/30 text-white border-white/20"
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
                      onClick={() => { vibrate(); setIsNotificationModalOpen(true); }}
                      className="bg-white hover:bg-slate-100 text-slate-700 border-slate-200 shadow-2xs"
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

                {/* Banner de sincronización de Google Sheet (exclusivo para el Desarrollador) */}
                {store.isDeveloperSession() && !store.isGoogleSheetConnected() && !dismissDemoBanner && (
                  <div
                    onClick={() => { vibrate(); setIsSheetsConfigOpen(true); }}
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
                          localStorage.setItem('colmado_dismiss_demo_banner', 'true');
                        }}
                        className="w-6 h-6 rounded-full hover:bg-amber-200/50 flex items-center justify-center text-amber-800 transition"
                        title="Cerrar aviso"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                )}

                {/* Banner de Permiso de Notificaciones Push */}
                <NotificationPermissionBanner rol="admin" />

                {/* Aviso si el reloj del dispositivo físico está desfasado */}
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
                  </div>
                )}

                {/* KPIs dashboard: grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                  {/* Card 1: Total Por Cobrar */}
                  <div className="bg-white text-slate-800 rounded-3xl p-3.5 sm:p-5 shadow-xs border border-slate-200/80 flex flex-col justify-between min-w-0">
                    <div className="flex items-center justify-between gap-1 text-[10px] sm:text-xs text-slate-500 font-extrabold uppercase tracking-tight sm:tracking-wider mb-2">
                      <span className="leading-tight">Total por cobrar</span>
                      <span className="w-6 h-6 sm:w-8 sm:h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                        <DollarSign className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      </span>
                    </div>
                    <div className="min-w-0">
                      <div className="text-lg sm:text-2xl xl:text-3xl font-black text-slate-900 tracking-tight truncate" title={formatoMoneda(adminTotalCobrar)}>
                        {formatoMoneda(adminTotalCobrar)}
                      </div>
                      <div className="text-[10px] sm:text-[11px] text-blue-600 font-bold mt-1 truncate">
                        {adminClientes.filter(c => c.saldo > 0).length} clientes con deuda
                      </div>
                    </div>
                  </div>

                  {/* Card 2: Deudores Activos */}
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

                  {/* Card 3: Fiados Hoy */}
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

                  {/* Card 4: Abonos Hoy */}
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

                {/* Acceso a la sesión de análisis del negocio */}
                <button
                  type="button"
                  onClick={() => { vibrate(); setCurrentView('admin-analitica'); }}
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



                  {/* Widget Especial: Clientes con Día de Pago HOY */}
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
                            {/* Nivel Superior: Avatar, Nombre/Tel a la izq; Balance a la der */}
                            <div className="flex items-start justify-between gap-2.5">
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                <div className="w-10 h-10 rounded-xl bg-red-600 text-white font-black text-sm flex items-center justify-center shrink-0 shadow-xs">
                                  {c.nombre.charAt(0).toUpperCase()}
                                </div>
                                <div className="min-w-0 flex-1 flex flex-col gap-1 overflow-hidden">
                                  <div className="min-w-0 w-full whitespace-nowrap truncate">
                                    <div className="font-extrabold text-xs sm:text-sm text-slate-900 whitespace-nowrap truncate">{c.nombre}</div>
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

                            {/* Nivel Inferior: Días de pago a la izq; Botones Llamar y WhatsApp a la der */}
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
                                    setWhatsAppModalCliente(cli as ClienteCalculado);
                                  }}
                                />
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    vibrate(15);
                                    const movs = store.getHistorialAdmin().filter(m => m.idCliente === c.id);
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

                  {/* Reportes/charts: grid-cols-1 lg:grid-cols-2 gap-6 */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 min-w-0">
                    <TopDebtorsChart
                      clientes={adminClientes}
                      onSelectClient={(c) => openClientDetail(c)}
                    />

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
                      {adminClientes.filter(c => c.saldo > 0).slice(0, 4).map((c, i) => {
                        const pagaHoy = esDiaDePagoHoy(c.diasPago);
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
                              pagaHoy && c.saldo > 0
                                ? 'bg-red-50/50 border-2 border-red-400/80 shadow-xs ring-1 ring-red-400/30'
                                : 'bg-white border border-slate-100 shadow-xs'
                            }`}
                          >
                            {/* Nivel Superior: Avatar, Nombre/Tel a la izq; Balance a la der */}
                            <div className="flex items-start justify-between gap-2.5">
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                <div className={`w-10 h-10 rounded-xl font-bold flex items-center justify-center shrink-0 ${
                                  pagaHoy && c.saldo > 0
                                    ? 'bg-red-600 text-white shadow-sm'
                                    : 'bg-gradient-to-br from-blue-600 to-indigo-700 text-white'
                                }`}>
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
                                <div className="font-black text-xs sm:text-sm text-red-600 whitespace-nowrap tabular-nums">{formatoMoneda(c.saldo)}</div>
                                <div className="text-[10px] text-slate-400 whitespace-nowrap">
                                  {pagaHoy ? 'Cobrar hoy' : 'Deuda'}
                                </div>
                              </div>
                            </div>

                            {/* Nivel Inferior: Badges a la izq; WhatsApp a la der */}
                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                              <div className="flex flex-wrap gap-1 min-w-0">
                                {pagaHoy && c.saldo > 0 && (
                                  <span className="text-[9px] bg-red-600 text-white px-2 py-0.5 rounded-full font-black flex items-center gap-1 shadow-xs animate-pulse">
                                    <Bell className="w-2.5 h-2.5 text-yellow-300" />
                                    PAGA HOY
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
                                pagaHoy={pagaHoy}
                                size="sm"
                                onOpenModal={(cli) => {
                                  vibrate(15);
                                  setWhatsAppModalCliente(cli as ClienteCalculado);
                                }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Ficha del Negocio / Datos del Colmado */}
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
                          onClick={() => { vibrate(); setIsColmadoSettingsOpen(true); }}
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
                            <span className="text-slate-600">{datosColmado.horario} ({datosColmado.diasAtencion})</span>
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

                {/* Header Desktop y Tablet (≥ 768px) */}
                <div className="hidden lg:block mb-6">
                  <div className="flex items-center justify-between pb-4 border-b border-slate-200">
                    <div>
                      <h1 className="text-2xl font-black text-slate-900 tracking-tight">Directorio de Clientes</h1>
                      <p className="text-xs text-slate-500 font-medium">Gestión de cuentas, límites y fiados</p>
                    </div>
                    <button
                      onClick={() => { vibrate(); setCurrentView('admin-crear-cliente'); }}
                      className="py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition active:scale-95 shrink-0"
                    >
                      <PlusCircle className="w-4 h-4" />
                      <span>Agregar Nuevo Cliente</span>
                    </button>
                  </div>
                </div>

                {/* Scanner / Búsqueda: una sola instancia para todos los tamaños */}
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
                    onClick={() => { vibrate(); setCurrentView('admin-crear-cliente'); }}
                    className="lg:hidden w-full py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-bold text-xs flex items-center justify-center gap-2 shadow-md transition"
                  >
                    <PlusCircle className="w-4 h-4" />
                    Agregar Nuevo Cliente
                  </button>

                  {/* Filters */}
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

                  {/* Clientes List (Grid fluido: las tarjetas ocupan todo el ancho disponible) */}
                  <div
                    className="clientes-grid grid gap-4 w-full auto-rows-fr"
                    style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))' }}
                  >
                    {filteredClientes.map(c => {
                      const pagaHoy = esDiaDePagoHoy(c.diasPago);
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
                            pagaHoy && c.saldo > 0
                              ? 'bg-red-50/40 border-2 border-red-300 shadow-xs'
                              : 'bg-white border border-slate-200/80 shadow-xs hover:border-slate-300'
                          }`}
                        >
                          {/* Nivel Superior: Avatar con inicial, Nombre y Teléfono a la izquierda; Balance pendiente (RD$) y estado a la derecha */}
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <div className={`w-11 h-11 rounded-2xl font-black text-base flex items-center justify-center shrink-0 shadow-xs ${
                                pagaHoy && c.saldo > 0
                                  ? 'bg-red-600 text-white'
                                  : 'bg-gradient-to-br from-blue-600 to-indigo-700 text-white'
                              }`}>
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
                              <div className={`font-black text-sm sm:text-base tracking-tight whitespace-nowrap tabular-nums ${c.saldo > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                                {formatoMoneda(c.saldo)}
                              </div>
                              <div className="text-[11px] text-slate-400 font-medium whitespace-nowrap">
                                {pagaHoy ? 'Cobrar hoy' : (c.saldo > 0 ? 'Deuda' : 'Al día')}
                              </div>
                            </div>
                          </div>

                          {/* Nivel Inferior: Límite acordado y etiquetas a la izquierda; botones de acción rápida a la derecha */}
                          <div className="pt-2.5 border-t border-slate-100">
                            <div className="flex items-center gap-1.5 flex-wrap py-0.5">
                              <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-lg shrink-0 whitespace-nowrap tabular-nums">
                                Límite: {formatoMoneda(c.limite)}
                              </span>
                              {pagaHoy && c.saldo > 0 && (
                                <span className="text-[10px] bg-red-600 text-white px-2.5 py-0.5 rounded-full font-black inline-flex items-center gap-1 shadow-xs shrink-0 whitespace-nowrap">
                                  <Bell className="w-2.5 h-2.5 text-yellow-300 shrink-0" />
                                  PAGA HOY (Día {diaHoyNumero})
                                </span>
                              )}
                              {pagaHoy && c.saldo <= 0 && (
                                <span className="text-[10px] bg-blue-100 text-blue-700 px-2.5 py-0.5 rounded-full font-bold inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
                                  <Calendar className="w-2.5 h-2.5 shrink-0" />
                                  Al día
                                </span>
                              )}
                              {c.alLimite && (
                                <span className="text-[10px] bg-red-100 text-red-700 px-2 py-0.5 rounded-full font-bold shrink-0 whitespace-nowrap">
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
                                  pagaHoy={pagaHoy}
                                  size="sm"
                                  className="action-btn"
                                  onOpenModal={(cli) => {
                                    vibrate(15);
                                    setWhatsAppModalCliente(cli as ClienteCalculado);
                                  }}
                                />
                              )}

                              {/* Botón pequeño para generar y descargar PDF con historial detallado de este cliente */}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  vibrate(15);
                                  const movs = store.getHistorialAdmin().filter(m => m.idCliente === c.id);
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
                                  setActiveNfcModalCliente(c);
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
                                  setActiveQrModalCliente(c);
                                }}
                                className="action-btn bg-blue-50/70 border border-blue-200 text-blue-600 hover:bg-blue-100 flex items-center justify-center transition shadow-2xs"
                                title="Ver c��digo QR personal"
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

                {/* Header Desktop y Tablet (≥ 768px) */}
                <div className="hidden lg:block mb-6 pb-4 border-b border-slate-200">
                  <h1 className="text-2xl font-black text-slate-900 tracking-tight">Historial General</h1>
                  <p className="text-xs text-slate-500 font-medium">Registro de fiados y abonos del colmado con filtros y exportación en PDF</p>
                </div>

                <div className="w-full space-y-3">
                  {/* Filters & PDF Export Actions */}
                  <div className="space-y-2">
                    <div className="flex-1 bg-slate-200/70 p-1 rounded-2xl flex gap-1">
                      {(['todos', 'Fiado', 'Abono'] as const).map(f => (
                        <button
                          key={f}
                          onClick={() => setAdminHistorialFiltro(f)}
                          className={`flex-1 py-2 rounded-xl text-xs font-bold transition ${
                            adminHistorialFiltro === f
                              ? 'bg-white text-blue-700 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {f === 'todos' ? 'Todos' : f === 'Fiado' ? 'Fiados' : 'Abonos'}
                        </button>
                      ))}
                    </div>

                    {/* Selector de Rango de Fechas */}
                    <DateRangePicker
                      range={adminDateRange}
                      onChange={setAdminDateRange}
                      totalFilteredCount={filteredAdminHistorial.length}
                      totalUnfilteredCount={adminHistorial.length}
                    />

                    {/* Botón Destacado: Resumen Mensual Completo (Optimizado para Impresión) */}
                    <button
                      type="button"
                      onClick={() => {
                        vibrate(15);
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
                        onClick={() => {
                          vibrate(15);
                          const fiados = filteredAdminHistorial.filter(m => m.tipo === 'Fiado');
                          if (fiados.length === 0) {
                            showToast('Sin gastos', 'No hay compras/fiados registrados en el periodo seleccionado', 'warning');
                            return;
                          }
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
                        onClick={() => {
                          vibrate(15);
                          if (filteredAdminHistorial.length === 0) {
                            showToast('Sin movimientos', 'No hay registros para exportar', 'warning');
                            return;
                          }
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
                                {esFiado && m.autorizadoNombre && m.autorizadoNombre !== '-' && (
                                  <div className="text-[11px] text-blue-600 font-medium">
                                    Por: {m.autorizadoNombre}
                                  </div>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-2.5 shrink-0">
                              <div className="text-right">
                                <div className={`font-black text-sm ${esFiado ? 'text-red-600' : 'text-emerald-600'}`}>
                                  {esFiado ? '-' : '+'}{formatoMoneda(m.monto)}
                                </div>
                                <div className="text-[10px] text-slate-400 font-mono">#{m.idMov}</div>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  vibrate(10);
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

            {/* Bottom Navigation (solo móvil y tablet < 1024px) */}
            <nav className="bottom-nav">
              <button
                type="button"
                data-nav-tab="inicio"
                onTouchStart={(e) => { e.stopPropagation(); vibrate(10); setAdminTab('inicio'); }}
                onClick={() => { vibrate(10); setAdminTab('inicio'); }}
                className={`nav-item touch-manipulation cursor-pointer ${adminTab === 'inicio' ? 'active' : ''}`}
              >
                <Home className="w-5 h-5 mb-0.5" />
                <span>Inicio</span>
              </button>

              <button
                type="button"
                data-nav-tab="clientes"
                onTouchStart={(e) => { e.stopPropagation(); vibrate(10); setAdminTab('clientes'); }}
                onClick={() => { vibrate(10); setAdminTab('clientes'); }}
                className={`nav-item touch-manipulation cursor-pointer ${adminTab === 'clientes' ? 'active' : ''}`}
              >
                <Users className="w-5 h-5 mb-0.5" />
                <span>Clientes</span>
              </button>

              <button
                type="button"
                onClick={() => { vibrate(); setCurrentView('admin-fiado'); }}
                className="w-12 h-12 -mt-5 bg-gradient-to-r from-blue-600 to-indigo-700 text-white rounded-full flex items-center justify-center shadow-lg shadow-blue-300 hover:scale-105 active:scale-95 transition touch-manipulation cursor-pointer shrink-0"
                title="Registrar Fiado"
              >
                <PlusCircle className="w-6 h-6" />
              </button>

              <button
                type="button"
                data-nav-tab="historial"
                onTouchStart={(e) => { e.stopPropagation(); vibrate(10); setAdminTab('historial'); }}
                onClick={() => { vibrate(10); setAdminTab('historial'); }}
                className={`nav-item touch-manipulation cursor-pointer ${adminTab === 'historial' ? 'active' : ''}`}
              >
                <Clock className="w-5 h-5 mb-0.5" />
                <span>Historial</span>
              </button>

              <button
                type="button"
                onClick={() => { vibrate(); setCurrentView('admin-auditoria'); }}
                className="nav-item touch-manipulation cursor-pointer"
              >
                <Shield className="w-5 h-5 mb-0.5" />
                <span>Auditoría</span>
              </button>
            </nav>

            {/* Botones flotantes de acción (solo desktop ≥ 1024px) */}
            <div className="hidden lg:flex fixed bottom-8 right-8 z-40 gap-3">
              <button
                onClick={() => { vibrate(); setCurrentView('admin-fiado'); }}
                className="py-3 px-5 bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs rounded-2xl flex items-center gap-2 shadow-xl shadow-blue-600/30 active:scale-95 transition"
              >
                <PlusCircle className="w-4 h-4" />
                <span>+ Registrar Fiado</span>
              </button>
              <button
                onClick={() => { vibrate(); setCurrentView('admin-abono'); }}
                className="py-3 px-5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs rounded-2xl flex items-center gap-2 shadow-xl shadow-emerald-600/30 active:scale-95 transition"
              >
                <ArrowDownLeft className="w-4 h-4" />
                <span>+ Registrar Abono</span>
              </button>
            </div>
              </>
            )}

        {/* ======================================================== */}
        {/* 4. ADMIN DETALLE CLIENTE */}
        {/* ======================================================== */}
        {currentView === 'admin-detalle-cliente' && selectedClientDetail && (
          <div className="flex-1 w-full bg-slate-50 min-h-[100dvh] lg:h-screen lg:overflow-y-auto lg:overscroll-contain pb-36 lg:pb-24 relative">
            {/* HEADER MOVIL (< 1024px) - fijo arriba con safe-area (Fiel a detalle_clientes.html) */}
            <div className="lg:hidden fixed top-0 left-0 right-0 z-40 flex items-center justify-between gap-2 bg-gradient-to-r from-[#1f4df2] to-[#3260fb] text-white p-4 shadow-md pt-[calc(1.25rem+env(safe-area-inset-top))]">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => { vibrate(10); setCurrentView('admin-dashboard'); }}
                  className="w-10 h-10 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0 transition active:scale-95 cursor-pointer border-none text-white text-lg"
                  title="Volver"
                >
                  <ArrowLeft className="w-5 h-5 text-white" />
                </button>
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold leading-tight text-white truncate mb-0.5">Detalle del Cliente</h2>
                  <p className="text-xs text-[#d1d8ff] truncate">Ficha comercial y estado de cuenta</p>
                </div>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => { vibrate(10); setClientToEdit(selectedClientDetail); }}
                  className="w-10 h-10 rounded-xl bg-white/15 hover:bg-white/25 text-white transition flex items-center justify-center active:scale-95 cursor-pointer border-none"
                  title="Editar datos del cliente"
                  aria-label="Editar cliente"
                >
                  <Edit2 className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => { vibrate(15); setClientToDelete(selectedClientDetail); }}
                  className="w-10 h-10 rounded-xl bg-[#eb3b5a] hover:bg-[#d92c4b] text-white transition flex items-center justify-center active:scale-95 cursor-pointer border-none shadow-xs"
                  title="Eliminar cliente"
                  aria-label="Eliminar cliente"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* HEADER ESCRITORIO (>= 1024px) */}
            <div className="hidden lg:flex justify-between items-center gap-4 w-full px-3 lg:px-6 pt-6 pb-4 border-b border-slate-200">
              <div className="flex items-center gap-3.5 min-w-0">
                <button
                  onClick={() => setCurrentView('admin-dashboard')}
                  className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center shrink-0 transition active:scale-95 cursor-pointer"
                  title="Volver al panel"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <h2 className="text-2xl lg:text-3xl font-black text-slate-900 tracking-tight uppercase">
                      {selectedClientDetail.nombre}
                    </h2>
                    {selectedClientDetail.apodo && (
                      <span className="text-xs font-black text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 rounded-lg">
                        "{selectedClientDetail.apodo}"
                      </span>
                    )}
                    <span className={`inline-flex items-center text-xs font-black px-2.5 py-0.5 rounded-full ${
                      selectedClientDetail.saldo > 0
                        ? 'bg-rose-50 text-rose-600 border border-rose-200'
                        : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    }`}>
                      {selectedClientDetail.saldo > 0 ? 'Con Deuda' : 'Al Día'}
                    </span>
                    {selectedClientDetail.bloqueada && (
                      <span className="inline-flex items-center text-xs font-black px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-300">
                        Bloqueado
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 flex items-center gap-2 mt-1 font-medium">
                    <span className="font-semibold text-slate-600">Cuenta:</span>
                    <span className="font-mono font-bold text-slate-700">{selectedClientDetail.numeroCuenta || generarNumeroCuentaCliente(selectedClientDetail.id)}</span>
                    {selectedClientDetail.telefono && (
                      <>
                        <span>·</span>
                        <span className="flex items-center gap-1 text-slate-600">
                          <Phone className="w-3 h-3 text-slate-400" />
                          <span>{selectedClientDetail.telefono}</span>
                        </span>
                      </>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => { vibrate(10); setClientToEdit(selectedClientDetail); }}
                  className="py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition flex items-center gap-1.5 active:scale-95 cursor-pointer"
                  title="Editar datos del cliente"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>Editar Cliente</span>
                </button>

                <button
                  type="button"
                  onClick={() => { vibrate(15); setClientToDelete(selectedClientDetail); }}
                  className="py-2 px-3 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5 active:scale-95 cursor-pointer"
                  title="Eliminar cliente"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Eliminar</span>
                </button>
              </div>
            </div>

            {/* Contenedor principal con Grid de 12 Columnas (Ancho fluido completo) */}
            <div className="w-full px-3 sm:px-4 lg:px-4 pt-[calc(4.75rem+env(safe-area-inset-top))] lg:pt-4 pb-12">
              {/* VISTA MOVIL (< 1024px): Carrusel Deslizable Elegante que reduce la saturación */}
              <div className="block lg:hidden mb-6">
                <ClientDetailCarousel
                  client={selectedClientDetail}
                  datosColmado={datosColmado}
                  autorizados={store.getAutorizadosDeCliente(selectedClientDetail.id)}
                  onOpenEditLimit={() =>
                    setEditLimitModal({
                      isOpen: true,
                      nombre: selectedClientDetail.nombre,
                      saldo: selectedClientDetail.saldo,
                      limite: selectedClientDetail.limite,
                      targetId: selectedClientDetail.id,
                      esCliente: false
                    })
                  }
                  onOpenEditPaymentDays={() =>
                    setEditPaymentDaysModal({
                      isOpen: true,
                      nombre: selectedClientDetail.nombre,
                      dias: selectedClientDetail.diasPago,
                      targetId: selectedClientDetail.id
                    })
                  }
                  onOpenWhatsApp={() => {
                    vibrate(15);
                    setWhatsAppModalCliente(selectedClientDetail);
                  }}
                  onOpenQrModal={() => {
                    vibrate(10);
                    setActiveQrModalCliente(selectedClientDetail);
                  }}
                  onOpenNfcModal={() => {
                    vibrate(10);
                    setActiveNfcModalCliente(selectedClientDetail);
                  }}
                  onOpenAddAuthorized={() =>
                    setAuthModal({
                      isOpen: true,
                      modo: 'agregar',
                      autorizado: null,
                      targetClienteId: selectedClientDetail.id,
                      esCliente: false
                    })
                  }
                  onEditAuthorized={(a) =>
                    setAuthModal({
                      isOpen: true,
                      modo: 'editar',
                      autorizado: a,
                      targetClienteId: selectedClientDetail.id,
                      esCliente: false
                    })
                  }
                  onDeleteAuthorized={(a) =>
                    setDeleteAuthModal({
                      autorizado: a,
                      targetClienteId: selectedClientDetail.id,
                      esCliente: false
                    })
                  }
                  onResetPin={() => handleResetPin(selectedClientDetail)}
                  onToggleBlock={async () => {
                    vibrate(20);
                    const res = await store.bloquearCliente(selectedClientDetail.id, !selectedClientDetail.bloqueada);
                    if (res.success) {
                      showToast(
                        selectedClientDetail.bloqueada ? 'Cuenta Desbloqueada' : 'Cuenta Bloqueada',
                        `El cliente ${selectedClientDetail.nombre} ha sido ${selectedClientDetail.bloqueada ? 'desbloqueado' : 'bloqueado'}`,
                        'success'
                      );
                      await refreshAdminDashboard();
                    }
                  }}
                  onDownloadVipCard={() => void handleDescargarTarjetaVip(selectedClientDetail)}
                  onDownloadFullHistoryPdf={() => {
                    vibrate(10);
                    generarHistorialCompletoClientePDF(selectedClientDetail, selectedClientHistory);
                    showToast('PDF Generado', 'Descargando historial completo...', 'info');
                  }}
                  onDownloadQuincenaPdf={() => {
                    vibrate(10);
                    generarGastosQuincenaPDF(selectedClientHistory, {
                      nombreCliente: selectedClientDetail.nombre,
                      telefonoCliente: selectedClientDetail.telefono
                    });
                    showToast('PDF Generado', 'Descargando gastos de la quincena...', 'info');
                  }}
                  diaHoyNumero={diaHoyNumero}
                  movimientos={selectedClientHistory}
                  onSelectMovimiento={(m) => setActiveReceipt(m)}
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

                {/* ======================================================== */}
                {/* COLUMNA IZQUIERDA: lg:col-span-4 xl:col-span-3 (Oculta en móvil porque ya está en el Carrusel) */}
                {/* ======================================================== */}
                <div className="hidden lg:block lg:col-span-4 xl:col-span-3 space-y-4">
                  <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-md">
                    <div className="flex items-center gap-4 mb-4">
                      <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white font-black text-2xl flex items-center justify-center shadow-md shrink-0">
                        {selectedClientDetail.nombre.charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0 flex-1">
                        <span className="text-[10px] font-black uppercase tracking-wider text-blue-600 block">CLIENTE</span>
                        <h3 className="font-black text-xl text-slate-900 leading-tight uppercase truncate" title={selectedClientDetail.nombre}>
                          {selectedClientDetail.nombre}
                        </h3>
                        {selectedClientDetail.apodo && (
                          <span className="text-xs font-bold text-indigo-600 block mt-0.5">
                            "{selectedClientDetail.apodo}"
                          </span>
                        )}
                        <p className="text-xs text-slate-500 mt-1 flex items-center gap-1 font-medium">
                          <Phone className="w-3.5 h-3.5 text-slate-400" />
                          <span>{selectedClientDetail.telefono}</span>
                        </p>
                        <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                          <span className={`inline-flex items-center text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                            selectedClientDetail.saldo > 0
                              ? 'bg-red-50 text-red-600 border border-red-200'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          }`}>
                            {selectedClientDetail.saldo > 0 ? 'Con Deuda' : 'Al Día'}
                          </span>
                          {selectedClientDetail.bloqueada && (
                            <span className="inline-flex items-center text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-300">
                              Bloqueado
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Botón limpio para abrir Modal de WhatsApp */}
                    <div className="mb-4">
                      <button
                        type="button"
                        onClick={() => {
                          vibrate(15);
                          setWhatsAppModalCliente(selectedClientDetail);
                        }}
                        className="w-full py-2.5 px-3.5 bg-gradient-to-r from-emerald-50 to-teal-50 hover:from-emerald-100 hover:to-teal-100 border border-emerald-200/90 rounded-2xl flex items-center justify-between text-left transition active:scale-98 shadow-2xs group"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#25D366] to-[#128C7E] text-white flex items-center justify-center shadow-xs shrink-0 group-hover:scale-105 transition-transform">
                            <WhatsAppIcon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-black text-slate-800 leading-tight">Recordatorio por WhatsApp</div>
                            <div className="text-[10px] text-slate-500 font-medium">Ver mensaje y enviar cobro</div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                            Abrir
                          </span>
                          <ChevronRight className="w-4 h-4 text-emerald-600 group-hover:translate-x-0.5 transition-transform" />
                        </div>
                      </button>
                    </div>

                    {/* Metrics */}
                    <div className="divide-y divide-slate-100 text-xs">
                      <div className="flex justify-between items-center py-2.5">
                        <span className="text-slate-500 font-bold uppercase tracking-wider">Deuda Pendiente</span>
                        <span className="text-xl font-black text-red-600">{formatoMoneda(selectedClientDetail.saldo)}</span>
                      </div>

                      <div className="flex justify-between items-center py-2.5">
                        <span className="text-slate-500 font-bold uppercase tracking-wider">Límite de Fiado</span>
                        <button
                          onClick={() =>
                            setEditLimitModal({
                              isOpen: true,
                              nombre: selectedClientDetail.nombre,
                              saldo: selectedClientDetail.saldo,
                              limite: selectedClientDetail.limite,
                              targetId: selectedClientDetail.id,
                              esCliente: false
                            })
                          }
                          className="font-bold text-blue-600 flex items-center gap-1 hover:underline"
                        >
                          <span>{formatoMoneda(selectedClientDetail.limite)}</span>
                          <Edit2 className="w-3 h-3" />
                        </button>
                      </div>

                      <div className="flex justify-between items-center py-2.5">
                        <span className="text-slate-500 font-bold uppercase tracking-wider">Días de Pago</span>
                        <button
                          onClick={() =>
                            setEditPaymentDaysModal({
                              isOpen: true,
                              nombre: selectedClientDetail.nombre,
                              dias: selectedClientDetail.diasPago,
                              targetId: selectedClientDetail.id
                            })
                          }
                          className="font-bold text-blue-600 flex items-center gap-1 hover:underline"
                        >
                          <span>{selectedClientDetail.diasPago}</span>
                          <Edit2 className="w-3 h-3" />
                        </button>
                      </div>

                      <div className="flex justify-between items-center py-2.5">
                        <span className="text-slate-500 font-bold uppercase tracking-wider">Estado de Pago</span>
                        <span className="font-bold">
                          {selectedClientDetail.saldo <= 0 ? (
                            <span className="text-emerald-600">Al día (Sin deuda)</span>
                          ) : selectedClientDetail.estadoPago === 'pendiente' ? (
                            <span className="text-amber-600">Pendiente de pago</span>
                          ) : (
                            <span className="text-emerald-600">Al día</span>
                          )}
                        </span>
                      </div>
                    </div>

                    {/* Progress bar */}
                    {selectedClientDetail.limite > 0 && (
                      <div className="mt-4 pt-3 border-t border-slate-100">
                        <div className="flex justify-between text-[11px] font-bold text-slate-500 mb-1">
                          <span>Uso de crédito</span>
                          <span>
                            {Math.round((selectedClientDetail.saldo / selectedClientDetail.limite) * 100)}%
                          </span>
                        </div>
                        <div className="progress-track">
                          <div
                            className={`progress-fill ${
                              selectedClientDetail.alLimite ? 'danger' : 'ok'
                            }`}
                            style={{
                              width: `${Math.min(
                                100,
                                (selectedClientDetail.saldo / selectedClientDetail.limite) * 100
                              )}%`
                            }}
                          />
                        </div>
                        <div className="text-[11px] text-slate-500 mt-1">
                          Disponible: {formatoMoneda(selectedClientDetail.disponible)}
                        </div>
                      </div>
                    )}

                    {/* Notice if payment day is today */}
                    {esDiaDePagoHoy(selectedClientDetail.diasPago) && (
                      <div className="mt-3 bg-red-50 border border-red-300 text-red-900 rounded-2xl p-3 text-xs flex items-center justify-between font-bold">
                        <span className="flex items-center gap-1.5">
                          <Bell className="w-4 h-4 text-red-600 animate-pulse" />
                          ¡Hoy es su día de pago (Día {diaHoyNumero})!
                        </span>
                        <span className="text-[10px] bg-red-600 text-white px-2 py-0.5 rounded-full uppercase">
                          {selectedClientDetail.saldo > 0 ? 'Cobrar hoy' : 'Al día'}
                        </span>
                      </div>
                    )}

                    {/* Botones de Identificación Rápida: QR y NFC */}
                    <div className="grid grid-cols-2 gap-2 mt-3 pt-3 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => {
                          vibrate(10);
                          setActiveQrModalCliente(selectedClientDetail);
                        }}
                        className="py-2.5 px-3 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition active:scale-95"
                        title="Ver código QR personal del cliente"
                      >
                        <QrCode className="w-4 h-4 text-blue-600" />
                        <span>Código QR</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          vibrate(10);
                          setActiveNfcModalCliente(selectedClientDetail);
                        }}
                        className={`py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition active:scale-95 border ${
                          selectedClientDetail.nfcUid
                            ? 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200'
                            : 'bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border-slate-200'
                        }`}
                        title="Asociar o gestionar tarjeta/llavero NFC del cliente"
                      >
                        <Wifi className="w-4 h-4 text-indigo-600" />
                        <span>{selectedClientDetail.nfcUid ? 'NFC Vinculado' : 'Asociar NFC'}</span>
                      </button>
                    </div>

                    {selectedClientDetail.nfcUid && (
                      <div className="mt-1.5 text-[11px] text-indigo-700 bg-indigo-50/80 border border-indigo-100 rounded-xl px-2.5 py-1 flex items-center justify-between">
                        <span className="font-medium flex items-center gap-1">
                          <Wifi className="w-3 h-3 text-indigo-600" /> Tag NFC Vinculado:
                        </span>
                        <span className="font-mono font-bold tracking-wider">{selectedClientDetail.nfcUid}</span>
                      </div>
                    )}

                    <button
                      onClick={() => handleResetPin(selectedClientDetail)}
                      className="mt-2.5 w-full py-2.5 bg-purple-50 hover:bg-purple-100 text-purple-700 font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition"
                    >
                      <Key className="w-3.5 h-3.5" />
                      Generar Nuevo PIN para este cliente
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        vibrate(20);
                        const res = await store.bloquearCliente(selectedClientDetail.id, !selectedClientDetail.bloqueada);
                        if (res.success) {
                          showToast(
                            selectedClientDetail.bloqueada ? 'Cuenta Desbloqueada' : 'Cuenta Bloqueada',
                            `El cliente ${selectedClientDetail.nombre} ha sido ${selectedClientDetail.bloqueada ? 'desbloqueado' : 'bloqueado'}`,
                            'success'
                          );
                          await refreshAdminDashboard();
                        }
                      }}
                      className={`mt-2.5 w-full py-3 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition shadow-sm ${
                        selectedClientDetail.bloqueada
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          : 'bg-red-600 hover:bg-red-700 text-white'
                      }`}
                    >
                      <ShieldAlert className="w-4 h-4" />
                      {selectedClientDetail.bloqueada ? 'Desbloquear Cuenta de Cliente' : 'Bloquear Cuenta (Impedir Fiados)'}
                    </button>

                    {selectedClientDetail.bloqueada && (
                      <div className="mt-2.5 bg-red-600 text-white p-3 rounded-2xl text-xs font-black text-center flex items-center justify-center gap-2 shadow-sm animate-pulse">
                        <ShieldAlert className="w-4 h-4" />
                        CUENTA BLOQUEADA - No se pueden registrar nuevos fiados
                      </div>
                    )}
                  </div>
                </div>

                {/* ======================================================== */}
                {/* COLUMNA PRINCIPAL DERECHA: lg:col-span-8 xl:col-span-9 */}
                {/* ======================================================== */}
                <div className="hidden lg:block lg:col-span-8 xl:col-span-9 space-y-6">
                  {/* Tarjeta VIP del cliente (misma que el portal) */}
                  <div className="rounded-3xl border border-slate-100 bg-white p-4 shadow-md sm:p-5">
                    <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:gap-6">
                      <div className="mx-auto w-full max-w-sm">
                        <ClientVipCard cliente={selectedClientDetail} datosColmado={datosColmado} />
                      </div>
                      <div className="min-w-0 flex-1 text-center xl:text-left">
                        <div className="text-xs font-black uppercase tracking-wider text-slate-800">Tarjeta VIP del Cliente</div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-500">
                          Descárgala como imagen para imprimir o compartirla con {selectedClientDetail.nombre.split(' ')[0]}.
                        </p>
                        <button
                          type="button"
                          onClick={() => void handleDescargarTarjetaVip(selectedClientDetail)}
                          className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-blue-700 active:scale-95 cursor-pointer xl:w-auto"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Descargar tarjeta</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Fila Superior: 2 Columnas (Acciones + Abonos vs Autorizados + Resumen) */}
                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                    
                    {/* Subcolumna 1: Acciones directas (Llamar / WhatsApp), PDF y Abonos */}
                    <div className="xl:col-span-7 space-y-4">
                      {/* Botones de Contacto Directo: Llamar al [teléfono] & Enviar WhatsApp */}
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                        <a
                          href={`tel:${selectedClientDetail.telefono}`}
                          className="py-3.5 px-4 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-2xl text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm transition active:scale-95"
                        >
                          <Phone className="w-4 h-4" />
                          <span>Llamar al {selectedClientDetail.telefono}</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            vibrate(15);
                            setWhatsAppModalCliente(selectedClientDetail);
                          }}
                          className="py-3.5 px-4 bg-[#25D366] hover:bg-[#20ba59] text-white font-bold rounded-2xl text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm transition active:scale-95"
                        >
                          <WhatsAppIcon className="w-4 h-4" />
                          <span>Enviar WhatsApp</span>
                        </button>
                      </div>

                      {/* Botones de Descarga PDF: Historial Completo & Gastos de la Quincena */}
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                        <button
                          onClick={() => {
                            vibrate(15);
                            generarHistorialCompletoClientePDF(selectedClientDetail, selectedClientHistory);
                            showToast('Historial en PDF', `Descargando historial detallado de ${selectedClientDetail.nombre}...`, 'success');
                          }}
                          className="w-full py-3.5 bg-gradient-to-r from-blue-700 to-indigo-700 hover:from-blue-800 hover:to-indigo-800 text-white font-bold text-xs rounded-2xl flex items-center justify-center gap-2 shadow-md transition active:scale-98"
                        >
                          <FileText className="w-4 h-4 text-blue-200" />
                          Historial Detallado (PDF)
                        </button>

                        <button
                          onClick={() => {
                            vibrate(15);
                            generarGastosQuincenaPDF(selectedClientHistory, {
                              nombreCliente: selectedClientDetail.nombre,
                              telefonoCliente: selectedClientDetail.telefono
                            });
                            showToast('PDF Quincena', `Descargando gastos de la quincena de ${selectedClientDetail.nombre}...`, 'success');
                          }}
                          className="w-full py-3.5 bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 text-white font-bold text-xs rounded-2xl flex items-center justify-center gap-2 shadow-md transition active:scale-98"
                        >
                          <FileText className="w-4 h-4 text-yellow-200" />
                          Gastos Quincena (PDF)
                        </button>
                      </div>

                      {/* Sección dedicada: Tabla completa de Historial de Abonos */}
                      <ClientAbonosTable
                        movimientos={selectedClientHistory}
                        clienteNombre={selectedClientDetail.nombre}
                        clienteTelefono={selectedClientDetail.telefono}
                        onSelectAbono={(abono) => setActiveReceipt(abono)}
                      />

                      {/* Acceso a Autorizados en pantallas menores a XL */}
                      <div className="xl:hidden bg-white rounded-3xl p-4 border border-slate-100 shadow-xs">
                        <div className="flex items-center justify-between mb-3">
                          <div className="flex items-center gap-2">
                            <UserCheck className="w-4 h-4 text-purple-600" />
                            <h4 className="font-bold text-xs uppercase tracking-wide text-slate-800">
                              Personas Autorizadas
                            </h4>
                          </div>
                          <button
                            onClick={() => {
                              setAuthModal({
                                isOpen: true,
                                modo: 'agregar',
                                autorizado: null,
                                targetClienteId: selectedClientDetail.id,
                                esCliente: false
                              });
                            }}
                            className="bg-blue-600 hover:bg-blue-700 active:scale-95 text-white py-2 px-4 rounded-xl font-bold transition shadow-md shadow-blue-500/20 flex items-center gap-1.5 shrink-0 cursor-pointer touch-manipulation text-xs"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>Agregar +</span>
                          </button>
                        </div>

                        <div className="space-y-2">
                          {store.getAutorizadosDeCliente(selectedClientDetail.id).length === 0 ? (
                            <div className="text-center py-3 text-xs text-slate-400">
                              Solo el titular está autorizado para fiar
                            </div>
                          ) : (
                            store.getAutorizadosDeCliente(selectedClientDetail.id).map(a => (
                              <div key={a.id} className="flex items-center justify-between p-2.5 bg-slate-50 rounded-xl text-xs">
                                <div>
                                  <div className="font-bold text-slate-800">{a.nombre}</div>
                                  <div className="text-[10px] text-slate-400 capitalize">{a.parentesco}</div>
                                </div>
                                <div className="flex items-center gap-1">
                                  <button
                                    onClick={() => setAuthModal({ isOpen: true, modo: 'editar', autorizado: a, targetClienteId: selectedClientDetail.id, esCliente: false })}
                                    className="p-1 text-slate-400 hover:text-blue-600"
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => setDeleteAuthModal({ autorizado: a, targetClienteId: selectedClientDetail.id, esCliente: false })}
                                    className="p-1 text-slate-400 hover:text-red-600"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Subcolumna 2: Personas Autorizadas y Resumen de Cuenta */}
                    <div className="hidden xl:block xl:col-span-5 space-y-4">
                      {/* Tarjeta de Personas Autorizadas */}
                      <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-md">
                        <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-100">
                          <div className="flex items-center gap-2">
                            <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
                              <UserCheck className="w-4 h-4" />
                            </div>
                            <div>
                              <h4 className="font-black text-sm text-slate-900 leading-tight">Personas Autorizadas</h4>
                              <p className="text-[10px] text-slate-400">Familiares con permiso para fiar</p>
                            </div>
                          </div>
                          <button
                            onClick={() => {
                              setAuthModal({
                                isOpen: true,
                                modo: 'agregar',
                                autorizado: null,
                                targetClienteId: selectedClientDetail.id,
                                esCliente: false
                              });
                            }}
                            className="bg-blue-600 hover:bg-blue-700 active:scale-95 text-white py-2 px-4 rounded-xl font-bold transition shadow-md shadow-blue-500/20 flex items-center gap-1.5 shrink-0 cursor-pointer touch-manipulation text-xs"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            <span>Agregar +</span>
                          </button>
                        </div>

                        <div className="space-y-2 mt-3">
                          {store.getAutorizadosDeCliente(selectedClientDetail.id).length === 0 ? (
                            <div className="text-center py-6 text-slate-400 bg-slate-50 rounded-2xl p-4">
                              <UserCheck className="w-8 h-8 mx-auto text-slate-300 mb-1" />
                              <p className="text-xs font-bold">Sin familiares autorizados</p>
                              <p className="text-[10px] text-slate-400 mt-0.5">Solo el titular puede retirar mercancía</p>
                            </div>
                          ) : (
                            store.getAutorizadosDeCliente(selectedClientDetail.id).map(a => (
                              <div
                                key={a.id}
                                className="flex items-center justify-between p-3 bg-slate-50 hover:bg-purple-50/50 rounded-2xl border border-slate-100 transition"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="w-8 h-8 rounded-xl bg-purple-100 text-purple-700 font-bold text-xs flex items-center justify-center shrink-0">
                                    {a.nombre.charAt(0).toUpperCase()}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="font-bold text-xs text-slate-900 truncate">{a.nombre}</div>
                                    <div className="text-[10px] text-slate-400 capitalize">{a.parentesco}</div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    onClick={() => setAuthModal({ isOpen: true, modo: 'editar', autorizado: a, targetClienteId: selectedClientDetail.id, esCliente: false })}
                                    className="p-1.5 text-slate-400 hover:text-blue-600 rounded-lg hover:bg-white transition"
                                    title="Editar"
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => setDeleteAuthModal({ autorizado: a, targetClienteId: selectedClientDetail.id, esCliente: false })}
                                    className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-white transition"
                                    title="Eliminar"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      {/* Resumen Comercial del Cliente */}
                      <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-md">
                        <div className="flex items-center gap-2 mb-3 pb-2 border-b border-slate-100">
                          <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                            <ShoppingBag className="w-4 h-4" />
                          </div>
                          <div>
                            <h4 className="font-black text-sm text-slate-900 leading-tight">Resumen de Cuenta</h4>
                            <p className="text-[10px] text-slate-400">Comportamiento de pagos</p>
                          </div>
                        </div>

                        <div className="space-y-2.5 text-xs">
                          <div className="flex justify-between items-center py-1.5 border-b border-slate-50">
                            <span className="text-slate-500">Total fiados registrados</span>
                            <span className="font-black text-slate-900">
                              {selectedClientHistory.filter(m => m.tipo === 'Fiado').length} compras
                            </span>
                          </div>
                          <div className="flex justify-between items-center py-1.5 border-b border-slate-50">
                            <span className="text-slate-500">Total abonos efectuados</span>
                            <span className="font-black text-emerald-700">
                              {selectedClientHistory.filter(m => m.tipo === 'Abono').length} pagos
                            </span>
                          </div>
                          <div className="flex justify-between items-center py-1.5 border-b border-slate-50">
                            <span className="text-slate-500">Monto total fiado histórico</span>
                            <span className="font-black text-slate-900">
                              {formatoMoneda(
                                selectedClientHistory
                                  .filter(m => m.tipo === 'Fiado')
                                  .reduce((acc, m) => acc + m.monto, 0)
                              )}
                            </span>
                          </div>
                          <div className="flex justify-between items-center py-1.5">
                            <span className="text-slate-500">Monto total abonado histórico</span>
                            <span className="font-black text-emerald-600">
                              {formatoMoneda(
                                selectedClientHistory
                                  .filter(m => m.tipo === 'Abono')
                                  .reduce((acc, m) => acc + m.monto, 0)
                              )}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Fila Inferior AMPLIADA: Movimientos de este cliente a todo el ancho */}
              <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-xs w-full mt-6">
                    <div className="flex flex-col gap-2.5 mb-3">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <h4 className="font-bold text-slate-800 text-xs sm:text-sm uppercase tracking-wide flex items-center gap-1.5">
                          <Clock className="w-4 h-4 text-blue-600" />
                          <span>Movimientos de este cliente</span>
                        </h4>

                        {/* Selector de Vista: Tarjetas vs Hoja de Cálculo */}
                        <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-xl border border-slate-200">
                          <button
                            type="button"
                            onClick={() => {
                              setVistaTablaMovimientos(false);
                              localStorage.setItem('colmado_vista_tabla_movimientos', 'false');
                            }}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
                              !vistaTablaMovimientos
                                ? 'bg-white text-slate-800 shadow-2xs font-extrabold'
                                : 'text-slate-500 hover:text-slate-700'
                            }`}
                            title="Vista en Tarjetas"
                          >
                            <Clock className="w-3.5 h-3.5 text-blue-600" />
                            <span>Tarjetas</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setVistaTablaMovimientos(true);
                              localStorage.setItem('colmado_vista_tabla_movimientos', 'true');
                            }}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
                              vistaTablaMovimientos
                                ? 'bg-emerald-600 text-white shadow-2xs font-extrabold'
                                : 'text-slate-500 hover:text-slate-700'
                            }`}
                            title="Vista en Hoja de Cálculo"
                          >
                            <FileSpreadsheet className="w-3.5 h-3.5" />
                            <span>Hoja de Cálculo</span>
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between bg-slate-50 p-2.5 rounded-2xl border border-slate-100 text-xs flex-wrap gap-2">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-600">Mes:</span>
                          <select
                            value={selectedClientMesFiltro}
                            onChange={e => setSelectedClientMesFiltro(e.target.value)}
                            className="bg-white border border-slate-200 rounded-xl px-2.5 py-1 font-bold text-xs text-slate-800 focus:outline-hidden focus:border-blue-600"
                          >
                            <option value="">Todos los meses</option>
                            {mesesDisponiblesMovimientos.map(ym => (
                              <option key={ym} value={ym}>{formatearMesAnioMov(ym)}</option>
                            ))}
                          </select>
                          {selectedClientMesFiltro && (
                            <button
                              onClick={() => setSelectedClientMesFiltro('')}
                              className="text-[10px] text-blue-600 font-bold hover:underline"
                            >
                              Limpiar
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-600">Fecha de corte:</span>
                          <input
                            type="date"
                            value={selectedClientDateFiltro}
                            onChange={e => setSelectedClientDateFiltro(e.target.value)}
                            className="bg-white border border-slate-200 rounded-xl px-2.5 py-1 font-bold text-xs text-slate-800 focus:outline-hidden focus:border-blue-600"
                          />
                          {selectedClientDateFiltro && (
                            <button
                              onClick={() => setSelectedClientDateFiltro('')}
                              className="text-[10px] text-blue-600 font-bold hover:underline"
                            >
                              Limpiar
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {vistaTablaMovimientos ? (
                      <ClientMovementsSpreadsheet
                        movimientos={selectedClientHistoryFiltrada}
                        fechaCorteFiltro={selectedClientDateFiltro}
                        onSelectMovimiento={(m) => setActiveReceipt(m)}
                        saldoActual={selectedClientDetail.saldo}
                      />
                    ) : (
                      <div className="divide-y divide-slate-100 max-h-[65vh] overflow-y-auto pr-1">
                        {selectedClientHistoryFiltrada.length === 0 ? (
                          <div className="py-8 text-center text-slate-400 text-xs">Sin movimientos registrados</div>
                        ) : (
                          selectedClientHistoryFiltrada.map(m => {
                            const esFiado = m.tipo === 'Fiado';
                            const esPagado = esFiado && m.pagado;
                            const isAnterior = selectedClientDateFiltro ? m.fechaHora.slice(0, 10) < selectedClientDateFiltro : false;
                            return (
                              <div
                                key={m.idMov}
                                onClick={() => setActiveReceipt(m)}
                                className={`py-3 flex items-center justify-between cursor-pointer hover:bg-slate-50 transition ${isAnterior ? 'opacity-75' : ''}`}
                              >
                                <div className="flex items-center gap-2.5">
                                  <div
                                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                                      isAnterior
                                        ? 'bg-slate-100 text-slate-400'
                                        : esPagado
                                        ? 'bg-emerald-100 text-emerald-600'
                                        : esFiado
                                        ? 'bg-red-100 text-red-600'
                                        : 'bg-emerald-100 text-emerald-600'
                                    }`}
                                  >
                                    {esFiado ? <ShoppingBag className="w-4 h-4" /> : <ArrowDownLeft className="w-4 h-4" />}
                                  </div>
                                  <div>
                                    <div className={`font-bold text-xs ${isAnterior ? 'text-slate-400 line-through' : esPagado ? 'text-emerald-700' : 'text-slate-800'}`}>
                                      {esPagado ? 'Fiado (Pagado)' : esFiado && (m.montoPagado || 0) > 0 ? 'Fiado (Pago Parcial)' : m.tipo} {esFiado && !esPagado && m.autorizadoNombre !== '-' && `· ${m.autorizadoNombre}`}
                                      {isAnterior && <span className="ml-1.5 text-[9px] uppercase bg-slate-200 text-slate-600 px-1 rounded not-italic">Anterior</span>}
                                      {esPagado && <span className="ml-1.5 text-[9px] uppercase bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded-md font-bold not-italic">Pago</span>}
                                      {esFiado && !esPagado && (m.montoPagado || 0) > 0 && (
                                        <span className="ml-1.5 text-[9px] bg-amber-100 text-amber-900 border border-amber-300 px-1.5 py-0.5 rounded-md font-extrabold not-italic">
                                          Pago {formatoMoneda(m.montoPagado || 0)} / Resta {formatoMoneda(m.saldoPendiente || 0)}
                                        </span>
                                      )}
                                    </div>
                                    <div className={`text-[10px] ${isAnterior ? 'text-slate-400 line-through' : 'text-slate-400'}`}>
                                      {m.fechaTexto} · {m.hora}
                                    </div>
                                  </div>
                                </div>
                                <div className="text-right">
                                  <div className={`font-black text-xs sm:text-sm ${isAnterior ? 'text-slate-400 line-through' : esPagado ? 'text-emerald-600' : esFiado ? 'text-red-600' : 'text-emerald-600'}`}>
                                    {esFiado ? '-' : '+'}{formatoMoneda(m.monto)}
                                    {esPagado && <div className="text-[9px] text-emerald-600 font-bold not-italic">Pagado</div>}
                                    {esFiado && !esPagado && (m.montoPagado || 0) > 0 && (
                                      <div className="text-[9px] text-amber-700 font-bold not-italic">Resta {formatoMoneda(m.saldoPendiente || 0)}</div>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
            </div>
            {/* Barra de Acciones Fija Inferior Siempre Visible: [ Salir ] [ Fiado ] [ Abono ] (Fiel a detalle_clientes.html) */}
            <div className="fixed bottom-0 left-0 lg:left-64 right-0 z-40 bg-white border-t border-[#e0e0e0] px-4 py-3 pb-[calc(12px+env(safe-area-inset-bottom))] shadow-[0_-2px_10px_rgba(0,0,0,0.05)] flex items-center justify-center">
              <div className="w-full max-w-5xl lg:max-w-6xl mx-auto flex items-center gap-2.5">
                {/* Botón Salir */}
                <button
                  type="button"
                  onClick={() => {
                    vibrate(10);
                    setCurrentView('admin-dashboard');
                  }}
                  className="flex-1 py-3 px-3 bg-[#f0f2f5] hover:bg-slate-200 active:bg-slate-300 text-[#777] font-bold text-sm rounded-xl flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer border-none"
                  title="Volver al panel principal"
                >
                  <X className="w-4 h-4 text-[#777]" />
                  <span>Salir</span>
                </button>

                {/* Botón Fiado */}
                <button
                  type="button"
                  disabled={selectedClientDetail.bloqueada}
                  onClick={() => {
                    vibrate(15);
                    handleFiadoClienteChange(String(selectedClientDetail.id));
                    setCurrentView('admin-fiado');
                  }}
                  className={`flex-1 py-3 px-3 font-bold text-sm rounded-xl flex items-center justify-center gap-1.5 transition active:scale-95 border-none cursor-pointer ${
                    selectedClientDetail.bloqueada
                      ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                      : 'bg-[#1b4ff2] hover:bg-blue-700 text-white shadow-sm'
                  }`}
                  title="Registrar fiado para este cliente"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>+ Fiado</span>
                </button>

                {/* Botón Abono */}
                <button
                  type="button"
                  onClick={() => {
                    vibrate(15);
                    setFormAbonoCliente(String(selectedClientDetail.id));
                    setCurrentView('admin-abono');
                  }}
                  className="flex-1 py-3 px-3 bg-[#00c853] hover:bg-[#00b047] active:bg-[#009e3f] text-white font-bold text-sm rounded-xl flex items-center justify-center gap-1.5 transition active:scale-95 border-none cursor-pointer shadow-sm"
                  title="Registrar abono para este cliente"
                >
                  <ArrowDownLeft className="w-4 h-4" />
                  <span>Abono</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* 5. FORM REGISTRAR FIADO */}
        {/* ======================================================== */}
        {currentView === 'admin-fiado' && (
          <AdminFiadoView
            clientes={adminClientes}
            clienteId={formFiadoCliente}
            onClienteChange={handleFiadoClienteChange}
            autorizados={fiadoAutorizados}
            autorizadoId={formFiadoAutorizado}
            onAutorizadoChange={setFormFiadoAutorizado}
            clienteSeleccionado={fiadoClienteSeleccionado}
            monto={formFiadoMonto}
            onMontoChange={setFormFiadoMonto}
            observaciones={formFiadoObs}
            onObservacionesChange={setFormFiadoObs}
            onSubmit={handleGuardarFiado}
            isSubmitting={isSubmitting}
            onVolver={() => setCurrentView('admin-dashboard')}
          />
        )}

        {/* ======================================================== */}
        {/* 6. FORM REGISTRAR ABONO */}
        {/* ======================================================== */}
        {currentView === 'admin-abono' && (
          <AdminAbonoView
            clientes={adminClientes}
            clienteId={formAbonoCliente}
            onClienteChange={setFormAbonoCliente}
            clienteSeleccionado={abonoClienteSeleccionado}
            monto={formAbonoMonto}
            onMontoChange={setFormAbonoMonto}
            fiadosPendientes={fiadosPendientesAbono}
            todosSeleccionados={todosFiadosAbonoSeleccionados}
            onToggleSeleccionarTodos={handleToggleSeleccionarTodosFiados}
            seleccionados={selectedFiadosPagados}
            totalSeleccionados={totalSumaFiadosSeleccionados}
            simulacion={simulacionDistribucionAbono}
            onSeleccionarFiado={handleSeleccionarFiadoAbono}
            onPonerMonto={() => {
              vibrate(15);
              setFormAbonoMonto(totalSumaFiadosSeleccionados.toString());
            }}
            observaciones={formAbonoObs}
            onObservacionesChange={setFormAbonoObs}
            onSubmit={handleGuardarAbono}
            isSubmitting={isSubmitting}
            onVolver={() => setCurrentView('admin-dashboard')}
          />
        )}

        {/* ======================================================== */}
        {/* 7. FORM AGREGAR AUTORIZADO (Admin) */}
        {/* ======================================================== */}
        {currentView === 'admin-autorizado' && (
          <AdminAutorizadoView
            clientes={adminClientes}
            clienteSeleccionado={formFiadoCliente}
            onClienteSeleccionado={setFormFiadoCliente}
            onVolver={() => setCurrentView('admin-dashboard')}
            onContinuar={() => {
              if (!formFiadoCliente) {
                showToast('Selecciona un cliente', '', 'warning');
                return;
              }
              setAuthModal({
                isOpen: true,
                modo: 'agregar',
                autorizado: null,
                targetClienteId: Number(formFiadoCliente),
                esCliente: false
              });
            }}
          />
        )}

        {/* ======================================================== */}
        {/* 8. FORM NUEVO CLIENTE (Admin) */}
        {/* ======================================================== */}
        {currentView === 'admin-crear-cliente' && (
          <AdminFormShell
            tone="indigo"
            title="Nuevo cliente"
            subtitle="Crea la cuenta comercial y su libreta de fiados"
            onVolver={() => setCurrentView('admin-dashboard')}
            aside={
              <>
                <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">Vista previa</p>

                  <div className="mt-4 flex items-center gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-100 text-base font-black text-indigo-700">
                      {formNewClientNombre.trim()
                        ? formNewClientNombre
                            .trim()
                            .split(/\s+/)
                            .slice(0, 2)
                            .map(parte => parte[0]?.toUpperCase())
                            .join('')
                        : '?'}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-lg font-black leading-tight text-slate-900">
                        {formNewClientNombre.trim() || 'Nombre del cliente'}
                      </p>
                      <p className="truncate text-xs font-medium text-slate-500">
                        {formNewClientApodo.trim() ? `“${formNewClientApodo.trim()}”` : 'Sin apodo'}
                      </p>
                    </div>
                  </div>

                  <div className="mt-5 space-y-2.5 border-t border-slate-100 pt-4 text-sm">
                    <div className="flex items-center justify-between gap-4">
                      <span className="font-medium text-slate-500">Teléfono</span>
                      <span className="text-right font-bold text-slate-900">
                        {formNewClientTel
                          ? formNewClientTel.length === 10
                            ? `${formNewClientTel.slice(0, 3)}-${formNewClientTel.slice(3, 6)}-${formNewClientTel.slice(6)}`
                            : formNewClientTel
                          : 'Pendiente'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="font-medium text-slate-500">PIN</span>
                      <span className="font-bold tracking-widest text-slate-900">
                        {formNewClientPin ? '•'.repeat(formNewClientPin.length) : 'Pendiente'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="font-medium text-slate-500">Límite de fiado</span>
                      <span className="text-right font-bold text-slate-900">
                        {formatoMoneda(Number(formNewClientLimite) || 0)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="font-medium text-slate-500">Días de pago</span>
                      <span className="text-right font-bold text-slate-900">{formNewClientDias || '15,30'}</span>
                    </div>
                    <div className="flex items-center justify-between gap-4">
                      <span className="font-medium text-slate-500">Autorizados</span>
                      <span className="text-right font-bold text-slate-900">
                        {formNewClientAuts.filter(aut => aut.nombre.trim()).length + 1}
                      </span>
                    </div>
                  </div>

                  <p className="mt-4 rounded-2xl border border-indigo-100 bg-indigo-50 p-3 text-[11px] font-medium leading-relaxed text-indigo-900">
                    El titular se agrega automáticamente con el nombre y el teléfono indicados.
                  </p>
                </section>

                <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                  <button
                    type="submit"
                    form="form-nuevo-cliente"
                    disabled={isSubmitting}
                    className="w-full cursor-pointer rounded-2xl bg-indigo-600 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isSubmitting ? 'Creando cliente...' : 'Crear cliente'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentView('admin-dashboard')}
                    className="mt-2 w-full cursor-pointer rounded-2xl px-3 py-2.5 text-xs font-bold text-slate-500 transition hover:bg-slate-50 hover:text-slate-700"
                  >
                    Cancelar y volver
                  </button>
                </section>
              </>
            }
          >
            <form id="form-nuevo-cliente" onSubmit={handleCrearCliente} className="space-y-4">
                <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 space-y-4">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                      <User className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-slate-900">Datos del cliente</h3>
                      <p className="text-xs font-medium text-slate-500">Identificación y acceso a su cuenta</p>
                    </div>
                  </div>

                  {/* Grid 2 campos: Nombre y Apodo */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5 flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-blue-600" />
                        Nombre completo *
                      </label>
                      <input
                        type="text"
                        value={formNewClientNombre}
                        onChange={e => setFormNewClientNombre(e.target.value)}
                        placeholder="Ej. Juan Pérez"
                        className="w-full px-4 py-3.5 border-2 border-slate-200 rounded-2xl text-base font-semibold text-slate-800 focus:border-blue-600 focus:outline-hidden"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5 flex items-center gap-1.5">
                        <Tag className="w-3.5 h-3.5 text-indigo-600" />
                        Apodo / Sobrenombre (Opcional)
                      </label>
                      <input
                        type="text"
                        value={formNewClientApodo}
                        onChange={e => setFormNewClientApodo(e.target.value)}
                        placeholder="Ej. El Rubio, Ñangon, Doña Carmen"
                        className="w-full px-4 py-3.5 border-2 border-slate-200 rounded-2xl text-base font-semibold text-slate-800 focus:border-blue-600 focus:outline-hidden"
                      />
                      <p className="text-[11px] text-slate-400 mt-1">
                        Alias para identificarlo más rápido en el colmado
                      </p>
                    </div>
                  </div>

                  {/* Grid 2 campos: Teléfono y PIN */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5 flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-emerald-600" />
                          Teléfono *
                        </span>
                        <span className="text-[10px] text-blue-600 font-semibold normal-case">10 dígitos · 809, 829, 849</span>
                      </label>
                      <input
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        value={formNewClientTel}
                        onChange={e => {
                          const digits = e.target.value.replace(/[^0-9]/g, '').slice(0, 10);
                          setFormNewClientTel(digits);
                        }}
                        placeholder="8295550101"
                        className="w-full px-4 py-3.5 border-2 border-slate-200 rounded-2xl text-base font-semibold text-slate-800 focus:border-blue-600 focus:outline-hidden"
                        required
                      />
                      {formNewClientTel && formNewClientTel.length >= 3 && !['809', '829', '849'].includes(formNewClientTel.slice(0, 3)) && (
                        <p className="text-[11px] text-red-500 font-bold mt-1">
                          El teléfono debe iniciar con 809, 829 u 849.
                        </p>
                      )}
                      {formNewClientTel && formNewClientTel.length > 0 && formNewClientTel.length < 10 && ['809', '829', '849'].includes(formNewClientTel.slice(0, 3)) && (
                        <p className="text-[11px] text-amber-600 font-medium mt-1">
                          Faltan {10 - formNewClientTel.length} dígitos (10 dígitos en total).
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5 flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-purple-600" />
                        PIN de 4 dígitos *
                      </label>
                      <input
                        type="password"
                        maxLength={4}
                        value={formNewClientPin}
                        onChange={e => setFormNewClientPin(e.target.value.replace(/[^0-9]/g, ''))}
                        placeholder="0000"
                        className="w-full px-4 py-3.5 border-2 border-slate-200 rounded-2xl text-center text-2xl tracking-widest font-black text-slate-800 focus:border-blue-600 focus:outline-hidden"
                        required
                      />
                      <p className="text-[11px] text-slate-500 mt-1 text-center sm:text-left">
                        El cliente usará este PIN para consultar su cuenta
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-slate-100 pt-5">
                    <h3 className="text-sm font-black text-slate-900">Condiciones del crédito</h3>
                    <p className="text-xs font-medium text-slate-500">Límite y calendario de pago acordados</p>
                  </div>

                  {/* Grid 2 campos: Límite de fiado y Días de pago */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5 flex items-center gap-1.5">
                        <DollarSign className="w-3.5 h-3.5 text-blue-600" />
                        Límite de fiado (RD$)
                      </label>
                      <input
                        type="number"
                        step="100"
                        min="0"
                        value={formNewClientLimite}
                        onChange={e => setFormNewClientLimite(e.target.value)}
                        placeholder="5000"
                        className="w-full px-4 py-3.5 border-2 border-slate-200 rounded-2xl text-base font-bold text-slate-800 focus:border-blue-600 focus:outline-hidden"
                      />
                      <p className="text-[11px] text-slate-500 mt-1">
                        Monto máximo permitido en crédito
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5 flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-amber-600" />
                        Días de pago acordados
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={formNewClientDias}
                          onChange={e => setFormNewClientDias(e.target.value)}
                          placeholder="15,30"
                          className="w-full px-4 py-3.5 border-2 border-slate-200 rounded-2xl text-base font-bold text-slate-800 focus:border-blue-600 focus:outline-hidden"
                        />
                        <button
                          type="button"
                          onClick={() => setFormNewClientDias('15,30')}
                          className="px-3.5 py-3.5 bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 rounded-2xl text-xs font-bold whitespace-nowrap shrink-0 transition"
                        >
                          15 y 30
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        Días de cobro: 15 y 30 de cada mes (Quincenal).
                      </p>
                    </div>
                  </div>
                </div>

              {/* Dynamic Authorized persons */}
              <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-purple-50 text-purple-600">
                      <UserCheck className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-slate-900">Autorizados iniciales</h3>
                      <p className="text-xs font-medium text-slate-500">Opcional · pueden retirar fiado a su nombre</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFormNewClientAuts(prev => [...prev, { nombre: '', parentesco: '' }])}
                    className="shrink-0 cursor-pointer rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700 transition hover:bg-indigo-100"
                  >
                    + Agregar
                  </button>
                </div>

                {formNewClientAuts.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center text-xs text-slate-500">
                    El titular se agrega automáticamente. Puedes añadir parientes aquí o más tarde.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {formNewClientAuts.map((aut, idx) => (
                      <div key={idx} className="flex flex-col sm:flex-row gap-2 items-center">
                        <input
                          type="text"
                          placeholder="Nombre"
                          value={aut.nombre}
                          onChange={e => {
                            const val = e.target.value;
                            setFormNewClientAuts(prev => {
                              const copy = [...prev];
                              copy[idx].nombre = val;
                              return copy;
                            });
                          }}
                          className="w-full sm:flex-1 px-3 py-2.5 border border-slate-200 rounded-xl text-xs"
                        />
                        <div className="flex w-full sm:w-auto gap-2 items-center">
                          <input
                            type="text"
                            placeholder="Parentesco"
                            value={aut.parentesco}
                            onChange={e => {
                              const val = e.target.value;
                              setFormNewClientAuts(prev => {
                                const copy = [...prev];
                                copy[idx].parentesco = val;
                                return copy;
                              });
                            }}
                            className="flex-1 px-3 py-2.5 border border-slate-200 rounded-xl text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => setFormNewClientAuts(prev => prev.filter((_, i) => i !== idx))}
                            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-red-50 text-red-600 transition hover:bg-red-100"
                            title="Eliminar autorizado"
                            aria-label="Eliminar autorizado"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="xl:hidden">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full cursor-pointer rounded-2xl bg-indigo-600 py-4 text-base font-bold text-white shadow-lg transition hover:bg-indigo-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isSubmitting ? 'Creando Cliente...' : 'Crear Cliente'}
                </button>
              </div>
            </form>
          </AdminFormShell>
        )}

        {/* ======================================================== */}
        {/* 9. AUDITORÍA (Admin) */}
        {/* ======================================================== */}
        {currentView === 'admin-auditoria' && (
          <AdminAuditoriaView
            historial={adminHistorial}
            onVolver={() => setCurrentView('admin-dashboard')}
            vibrate={vibrate}
          />
        )}

        {/* ======================================================== */}
        {/* 9.0 SESIÓN DE ANÁLISIS DEL NEGOCIO (Admin) */}
        {/* ======================================================== */}
        {currentView === 'admin-analitica' && (
          <AdminAnaliticaView
            clientes={adminClientes}
            historial={adminHistorial}
            nombreColmado={datosColmado.nombre}
            onVolver={() => setCurrentView('admin-dashboard')}
            vibrate={vibrate}
          />
        )}

        {/* ======================================================== */}
        {/* 9.1 GESTIÓN DE USUARIOS Y ROLES (Admin) */}
        {/* ======================================================== */}
        {currentView === 'admin-usuarios' && (
          <div className="flex-1 w-full lg:h-screen lg:overflow-y-auto lg:overscroll-contain main-content-scroll">
            <UsersManagementView
              currentUser={currentAdminUser}
              onBack={() => {
                vibrate(10);
                setCurrentView('admin-dashboard');
              }}
              showToast={showToast}
              vibrate={vibrate}
            />
          </div>
        )}
          </div>
        )}

        {/* ======================================================== */}
        {/* 10. CLIENT LOGIN */}
        {/* ======================================================== */}
        {currentView === 'client-login' && (
          <LoginView
            initialRole="client"
            onAdminLogin={handleAdminLogin}
            onClientLogin={handleClientLogin}
            onOpenApkGuide={() => { vibrate(10); setIsApkGuideOpen(true); }}
            datosColmado={datosColmado}
            adminEmail={adminEmail}
            setAdminEmail={setAdminEmail}
            adminPass={adminPass}
            setAdminPass={setAdminPass}
            adminRemember={adminRemember}
            setAdminRemember={setAdminRemember}
            clientPhone={clientPhone}
            setClientPhone={setClientPhone}
            clientPin={clientPin}
            setClientPin={setClientPin}
            clientRemember={clientRemember}
            setClientRemember={setClientRemember}
            isSubmitting={isSubmitting}
            onRoleChanged={(r) => {
              setCurrentView(r === 'client' ? 'client-login' : 'admin-login');
            }}
          />
        )}

{/* ======================================================== */}
        {/* 11. CLIENT DASHBOARD (Completamente Responsivo) */}
        {/* ======================================================== */}
        {currentView === 'client-dashboard' && currentClient && (
          <div className="flex-1 flex flex-col lg:flex-row bg-[#f8fafc] h-[100dvh] lg:h-screen w-full max-w-5xl lg:max-w-none mx-auto lg:mx-0 relative overflow-hidden lg:my-0 lg:rounded-none lg:border-0 lg:shadow-none">
            
            {/* Header del Cliente — Con navegación en Tablet y Desktop (≥ 768px) */}
            {/* Sidebar fijo (solo desktop, lg+) */}
            <aside className="hidden lg:flex lg:flex-col lg:w-64 bg-slate-900 border-r border-slate-800 shrink-0 select-none overflow-y-auto">
              <div className="p-5 border-b border-slate-800">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center text-white shadow-md shadow-blue-500/20 shrink-0">
                    <Crown className="w-5 h-5 fill-white text-white" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-black text-white text-sm leading-tight truncate">{currentClient.nombre.split(' ')[0]}</h3>
                    <p className="text-blue-400 text-[10px] font-bold truncate">{datosColmado.nombre} · {etiquetaCliente}</p>
                  </div>
                </div>
              </div>

              <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
                <button
                  onClick={() => { vibrate(); setClientTab('inicio'); }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition ${
                    clientTab === 'inicio' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:text-white hover:bg-slate-800/80'
                  }`}
                >
                  <Home className="w-4 h-4" />
                  <span>Inicio</span>
                </button>

                <button
                  onClick={() => { vibrate(); setClientTab('movimientos'); }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition ${
                    clientTab === 'movimientos' || clientTab === 'historial' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:text-white hover:bg-slate-800/80'
                  }`}
                >
                  <ListOrdered className="w-4 h-4" />
                  <span>Historial</span>
                </button>

                <button
                  onClick={() => { vibrate(); setClientTab('tarjeta'); }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition ${
                    clientTab === 'tarjeta' ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-400 hover:text-white hover:bg-slate-800/80'
                  }`}
                >
                  <CreditCard className="w-4 h-4" />
                  <span>Mi Tarjeta</span>
                </button>

                <button
                  onClick={() => { vibrate(); setClientTab('perfil'); }}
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
                  onClick={() => { vibrate(); localStorage.removeItem('colmado_current_client_id'); setCurrentClient(null); setCurrentView('client-login'); showToast('Sesión Cerrada', '', 'info'); }}
                  className="p-2 rounded-xl text-slate-400 hover:text-red-400 hover:bg-slate-800 transition"
                  title="Cerrar Sesión"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </aside>

            {/* Columna de contenido (header + area scrolleable) */}
            <div className="flex-1 flex flex-col min-w-0 min-h-0">

            <header className="bg-white px-4 sm:px-6 pb-3.5 pt-[calc(0.875rem+env(safe-area-inset-top))] lg:pt-3.5 border-b border-slate-100 flex items-center justify-between sticky top-0 z-30 shadow-xs">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-600 to-indigo-700 flex items-center justify-center text-white shadow-md shadow-blue-500/20 ring-4 ring-blue-50 shrink-0">
                  <span className="text-sm font-black tracking-wider">
                    {inicialesNombre(currentClient.nombre)}
                  </span>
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

              {/* Botones de la derecha */}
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
                  onClick={() => { vibrate(); setIsNotificationModalOpen(true); }}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200"
                />
                <button
                  onClick={() => {
                    vibrate();
                    localStorage.removeItem('colmado_current_client_id'); setCurrentClient(null);
                    setCurrentView('client-login');
                    showToast('Sesión Cerrada', '', 'info');
                  }}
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

            {/* TAB 1: INICIO (IMAGE 1) — Adaptable a Móvil, Tablet y Desktop */}
            {clientTab === 'inicio' && (
              <div className="p-4 sm:p-5 lg:p-6 space-y-5 animate-in fade-in duration-200">
                <NotificationPermissionBanner rol="cliente" />

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {/* Columna Principal / Izquierda en Desktop */}
                  <div className="lg:col-span-8 space-y-4">
                    {/* Tarjeta de saldo: DEUDA ACTUAL */}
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
                              onClick={() => { vibrate(8); setShowClientBalance(v => !v); }}
                              className="shrink-0 p-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white transition active:scale-90 touch-manipulation cursor-pointer"
                              aria-label={showClientBalance ? 'Ocultar saldo' : 'Mostrar saldo'}
                              title={showClientBalance ? 'Ocultar saldo' : 'Mostrar saldo'}
                            >
                              {showClientBalance ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4 text-white/70" />}
                            </button>
                          </div>
                        </div>

                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/15 backdrop-blur-md text-[10px] font-bold text-white shrink-0 mt-0.5">
                          <span className={`w-1.5 h-1.5 rounded-full ${currentClient.saldo <= 0 || currentClient.estadoPago === 'al_dia' ? 'bg-emerald-300' : 'bg-amber-300'}`}></span>
                          {currentClient.saldo <= 0 || currentClient.estadoPago === 'al_dia' ? 'Al día' : currentClient.estadoPago === 'pendiente' ? 'Pendiente' : 'Sin pagos'}
                        </span>
                      </div>

                      <div className="relative flex items-center gap-1.5 mt-3 text-[10px] font-bold text-blue-100">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>Próximo pago: {formatearFechaCorta(currentClient.proximoPago)}</span>
                      </div>

                      <div className="relative flex items-center justify-between text-[11px] font-bold text-blue-100 mt-5 mb-1.5 gap-2 flex-wrap">
                        <span className="whitespace-nowrap tabular-nums">Límite {ocultarMonto(currentClient.limite)}</span>
                        <span className="whitespace-nowrap tabular-nums">Disponible {ocultarMonto(Math.max(0, currentClient.limite - currentClient.saldo))}</span>
                      </div>

                      {/* Barra de progreso */}
                      <div className="relative w-full h-2 rounded-full bg-black/25 overflow-hidden">
                        <div
                          className="h-full bg-amber-400 rounded-full transition-all duration-500"
                          style={{
                            width: `${Math.min(100, (currentClient.saldo / (currentClient.limite || 1)) * 100)}%`
                          }}
                        />
                      </div>
                    </div>

                    {/* ACCIONES RÁPIDAS */}
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-sm font-black text-slate-900">Acciones rápidas</span>
                      </div>
                      <div className="grid grid-cols-4 gap-2.5">
                        <button
                          type="button"
                          onClick={() => { vibrate(); setClientTab('tarjeta'); }}
                          className="bg-slate-900 text-white rounded-2xl py-3.5 px-2 shadow-lg shadow-slate-900/15 flex flex-col items-center justify-center gap-2 active:scale-95 transition touch-manipulation"
                        >
                          <CreditCard className="w-5 h-5" />
                          <span className="text-[10px] font-bold leading-none">Mi Tarjeta</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => { vibrate(); setClientTab('movimientos'); }}
                          className="bg-white rounded-2xl py-3.5 px-2 border border-slate-200/80 flex flex-col items-center justify-center gap-2 text-slate-700 hover:bg-slate-50 active:scale-95 transition touch-manipulation"
                        >
                          <ListOrdered className="w-5 h-5" />
                          <span className="text-[10px] font-bold leading-none">Historial</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => { vibrate(); setClientTab('perfil'); }}
                          className="bg-white rounded-2xl py-3.5 px-2 border border-slate-200/80 flex flex-col items-center justify-center gap-2 text-slate-700 hover:bg-slate-50 active:scale-95 transition touch-manipulation"
                        >
                          <User className="w-5 h-5" />
                          <span className="text-[10px] font-bold leading-none">Mi Perfil</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => { vibrate(); setIsChangePinModalOpen(true); }}
                          className="bg-white rounded-2xl py-3.5 px-2 border border-slate-200/80 flex flex-col items-center justify-center gap-2 text-slate-700 hover:bg-slate-50 active:scale-95 transition touch-manipulation"
                        >
                          <Key className="w-5 h-5" />
                          <span className="text-[10px] font-bold leading-none">Cambiar PIN</span>
                        </button>
                      </div>
                    </div>

                    {/* AUTORIZADOS */}
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                          <UserCheck className="w-4 h-4 text-slate-500" />
                          <span className="text-sm font-black text-slate-900">Autorizados</span>
                          <span className="text-[10px] font-bold text-slate-400">({clientAutorizados.length})</span>
                        </div>
                        <button
                          onClick={() => { vibrate(); setClientTab('perfil'); }}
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
                            onClick={() => { vibrate(8); setClientTab('perfil'); }}
                            className="snap-start shrink-0 w-[76px] flex flex-col items-center gap-1.5 touch-manipulation"
                          >
                            <div className="relative">
                              <div className={`w-16 h-16 rounded-full flex items-center justify-center text-sm font-black ${pastelAvatar[i % pastelAvatar.length]}`}>
                                {inicialesNombre(a.nombre)}
                              </div>
                              <span className={`absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full border-2 border-white ${a.bloqueado ? 'bg-red-500' : 'bg-emerald-500'}`} />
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
                          onClick={() => { vibrate(8); setClientTab('perfil'); }}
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
                              onClick={() => { vibrate(8); setClientHomeFilter(f); }}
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
                            return (
                              <button
                                type="button"
                                key={m.idMov}
                                onClick={() => { vibrate(10); setActiveReceipt(m); }}
                                className="w-full text-left py-3 flex items-center justify-between gap-3 hover:bg-slate-50/80 -mx-2 px-2 rounded-xl transition touch-manipulation"
                              >
                                <span className="flex items-center gap-3 min-w-0">
                                  <span className={`w-11 h-11 rounded-2xl inline-flex items-center justify-center shrink-0 ${esFiado ? 'bg-red-50 text-red-500' : 'bg-emerald-50 text-emerald-600'}`}>
                                    {esFiado ? <ShoppingBag className="w-5 h-5" /> : <ArrowDown className="w-5 h-5" />}
                                  </span>
                                  <span className="block min-w-0">
                                    <span className="block font-bold text-xs text-slate-800 truncate">
                                      {m.observaciones || (esFiado ? (m.autorizadoNombre || 'Compra') : 'Abono realizado')}
                                    </span>
                                    <span className="block text-[10px] font-semibold text-slate-400 truncate">
                                      {esFiado ? `Fiado${m.autorizadoNombre ? ` · ${m.autorizadoNombre}` : ''}` : 'Abono'}
                                    </span>
                                  </span>
                                </span>

                                <span className="block text-right shrink-0">
                                  <span className={`block text-sm font-black ${esFiado ? 'text-red-600' : 'text-emerald-600'}`}>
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
                        onClick={() => { vibrate(); setClientTab('movimientos'); }}
                        className="mt-2 w-full py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-[11px] font-bold text-slate-600 transition touch-manipulation"
                      >
                        Ver todos los movimientos
                      </button>
                    </div>
                  </div>

                  {/* Columna Lateral en Escritorio (lg:col-span-4) */}
                  <div className="lg:col-span-4 space-y-4">
                    {/* Mini Tarjeta VIP Digital Preview */}
                    <div
                      onClick={() => { vibrate(); setClientTab('tarjeta'); }}
                      className="cursor-pointer bg-gradient-to-br from-blue-700 to-indigo-900 rounded-3xl p-5 text-white shadow-lg relative overflow-hidden group hover:scale-[1.02] transition-transform"
                    >
                      <svg className="absolute inset-0 w-full h-full pointer-events-none opacity-40" preserveAspectRatio="none" viewBox="0 0 100 100">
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
                        <div className="text-base font-black truncate uppercase mt-0.5">
                          {currentClient.nombre}
                        </div>
                        <div className="text-[10px] text-emerald-300 font-bold mt-2 flex items-center justify-between">
                          <span>Tarjeta Activa</span>
                          <span className="text-white underline">Ver tarjeta completa →</span>
                        </div>
                      </div>
                    </div>

                    {/* Información del Negocio */}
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
                          href={`https://api.whatsapp.com/send?phone=${normalizarTelefonoWhatsApp(datosColmado.whatsapp)}&text=${encodeURIComponent('Hola, me comunico desde la app de ' + datosColmado.nombre)}`}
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

            {/* TAB 2: MOVIMIENTOS (IMAGE 2) — Adaptable a Móvil, Tablet y Desktop */}
            {(clientTab === 'movimientos' || clientTab === 'historial') && (
              <div className="p-4 sm:p-5 lg:p-6 space-y-5 animate-in fade-in duration-200">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  
                  {/* Columna Izquierda: Tarjeta de saldo y controles de filtro */}
                  <div className="lg:col-span-4 space-y-4">
                    {/* Tarjeta Azul: TU DEUDA ACTUAL */}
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
                      </div>
                    </div>

                    {/* Filtros de Tipo */}
                    <div className="bg-white rounded-2xl p-2.5 border border-slate-100 shadow-xs space-y-2">
                      <div className="text-[11px] font-black text-slate-500 uppercase px-1">Filtrar por tipo</div>
                      <div className="flex items-center gap-1.5">
                        {(['todos', 'Fiado', 'Abono'] as const).map(f => (
                          <button
                            key={f}
                            onClick={() => { vibrate(); setClientHistorialFiltro(f); }}
                            className={`flex-1 py-2 rounded-xl text-xs font-bold transition ${
                              clientHistorialFiltro === f
                                ? 'bg-blue-600 text-white shadow-xs'
                                : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                            }`}
                          >
                            {f === 'todos' ? 'Todos' : f === 'Fiado' ? 'Fiados' : 'Abonos'}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Selector de Rango de Fechas & Exportar PDF */}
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

                  {/* Columna Derecha: Lista agrupada de movimientos */}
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
                            <span className="text-[10px] font-medium text-slate-400">{group.items.length} {group.items.length === 1 ? 'movimiento' : 'movimientos'}</span>
                          </div>

                          <div className="divide-y divide-slate-50">
                            {group.items.map(m => {
                              const esFiado = m.tipo === 'Fiado';
                              return (
                                <div
                                  key={m.idMov}
                                  onClick={() => { vibrate(10); setActiveReceipt(m); }}
                                  className="py-3 flex items-center justify-between cursor-pointer hover:bg-slate-50/80 -mx-2 px-2 rounded-xl transition"
                                >
                                  <div className="flex items-center gap-3 min-w-0">
                                    <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${esFiado ? 'bg-red-50 text-red-500' : 'bg-emerald-50 text-emerald-600'}`}>
                                      {esFiado ? <ShoppingBag className="w-5 h-5" /> : <ArrowDown className="w-5 h-5" />}
                                    </div>
                                    <div className="min-w-0">
                                      <div className="font-bold text-xs text-slate-800 truncate">
                                        {m.observaciones || (esFiado ? (m.autorizadoNombre || 'Compra') : 'Abono realizado')}
                                      </div>
                                      <div className="text-[10px] text-slate-400">
                                        {m.hora} · {m.tipo}
                                      </div>
                                    </div>
                                  </div>

                                  <div className="text-right shrink-0">
                                    <div className={`text-sm font-black ${esFiado ? 'text-red-600' : 'text-emerald-600'}`}>
                                      {esFiado ? '-' : '+'}RD$ {m.monto.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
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

            {/* TAB 3: TARJETA (IMAGE 3) — Adaptable a Móvil, Tablet y Desktop */}
            {clientTab === 'tarjeta' && (
              <div className="p-4 sm:p-5 lg:p-6 space-y-5 animate-in fade-in duration-200">
                <div className="text-center md:text-left mb-2">
                  <h3 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                    Mi Tarjeta VIP Digital
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Toca la tarjeta para girarla y ver tu código QR al reverso · NFC siempre activo
                  </p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  
                  {/* Columna Izquierda: La Tarjeta Física Digital Interactiva 3D */}
                  <div className="lg:col-span-6 space-y-4">
                    <ClientVipCard
                      cliente={currentClient}
                      datosColmado={datosColmado}
                    />

                    <button
                      onClick={() => { vibrate(); setActiveQrModalCliente(currentClient); }}
                      className="w-full py-4 bg-blue-600 hover:bg-blue-700 active:scale-98 text-white font-bold rounded-2xl text-base shadow-lg shadow-blue-500/25 flex items-center justify-center gap-2.5 transition"
                    >
                      <QrCode className="w-5 h-5" />
                      <span>Mostrar código QR en pantalla completa</span>
                    </button>
                  </div>

                  {/* Columna Derecha: Datos de la Tarjeta y Beneficios */}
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
                          <span className="font-bold text-slate-900">RD$ {currentClient.limite.toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
                        </div>

                        <div className="py-2.5 flex justify-between items-center">
                          <span className="text-slate-500 font-medium">Saldo Disponible</span>
                          <span className="font-bold text-emerald-600">RD$ {Math.max(0, currentClient.limite - currentClient.saldo).toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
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
                              setIsChangePinModalOpen(true);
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

            {/* TAB 4: PERFIL (IMAGE 4) — Adaptable a Móvil, Tablet y Desktop */}
            {clientTab === 'perfil' && (
              <div className="p-4 sm:p-5 lg:p-6 space-y-5 animate-in fade-in duration-200">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  
                  {/* Columna Izquierda: Datos del usuario y del colmado */}
                  <div className="lg:col-span-5 space-y-4">
                    {/* User Card */}
                    <div className="bg-white rounded-3xl p-6 text-center border border-slate-100 shadow-xs">
                      <div className="w-20 h-20 rounded-full bg-blue-600 mx-auto mb-3 flex items-center justify-center text-white shadow-lg shadow-blue-500/20">
                        <User className="w-10 h-10 text-white" />
                      </div>
                      <h3 className="text-xl font-black text-slate-900">{currentClient.nombre}</h3>
                      <p className="text-xs font-semibold text-slate-400 mt-0.5">{etiquetaCliente} · {datosColmado.nombre}</p>
                    </div>

                    {/* INFORMACIÓN DE LA CUENTA */}
                    <div className="bg-white rounded-3xl p-5 border border-slate-100 shadow-xs">
                      <div className="text-xs font-black text-slate-800 uppercase tracking-wider mb-3">
                        INFORMACIÓN DE LA CUENTA
                      </div>

                      <div className="divide-y divide-slate-100 text-xs">
                        <div className="py-2.5 flex justify-between items-center">
                          <span className="text-slate-500 font-medium flex items-center gap-2">
                            <User className="w-4 h-4 text-slate-400" />
                            Nombre
                          </span>
                          <span className="font-bold text-slate-900">{currentClient.nombre}</span>
                        </div>

                        <div className="py-2.5 flex justify-between items-center">
                          <span className="text-slate-500 font-medium flex items-center gap-2">
                            <Phone className="w-4 h-4 text-slate-400" />
                            Teléfono
                          </span>
                          <span className="font-mono font-bold text-slate-900">{currentClient.telefono}</span>
                        </div>

                        <div className="py-2.5 flex justify-between items-center">
                          <span className="text-slate-500 font-medium flex items-center gap-2">
                            <CreditCard className="w-4 h-4 text-slate-400" />
                            Número de Cuenta
                          </span>
                          <span className="font-mono font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-lg border border-blue-200/80 text-xs">
                            {currentClient.numeroCuenta || generarNumeroCuentaCliente(currentClient.id)}
                          </span>
                        </div>

                        <div className="py-2.5 flex justify-between items-center flex-wrap gap-2">
                          <span className="text-slate-500 font-medium flex items-center gap-2">
                            <Lock className="w-4 h-4 text-slate-400" />
                            PIN de Seguridad
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-slate-900 text-sm">
                              {showClientPin ? currentClient.pin : '••••'}
                            </span>
                            <button
                              type="button"
                              onClick={() => setShowClientPin(!showClientPin)}
                              className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition"
                              title={showClientPin ? 'Ocultar PIN' : 'Mostrar PIN'}
                            >
                              {showClientPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                vibrate();
                                setIsChangePinModalOpen(true);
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

                    {/* INFORMACIÓN DEL NEGOCIO */}
                    <div className="bg-gradient-to-br from-blue-900 to-indigo-950 text-white rounded-3xl p-5 shadow-xl relative overflow-hidden">
                      <div className="flex items-center gap-3 mb-3">
                        <div className="w-10 h-10 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center">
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
                          <span>{datosColmado.direccion}</span>
                        </div>

                        <div className="flex items-center gap-2">
                          <Clock className="w-4 h-4 text-cyan-400 shrink-0" />
                          <span>{datosColmado.horario} ({datosColmado.diasAtencion})</span>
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
                          <Phone className="w-3.5 h-3.5 text-yellow-300" />
                          Llamar
                        </a>

                        <a
                          href={`https://api.whatsapp.com/send?phone=${normalizarTelefonoWhatsApp(datosColmado.whatsapp)}&text=${encodeURIComponent('Hola, me comunico desde la app de ' + datosColmado.nombre)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="py-2.5 px-3 rounded-xl bg-[#25D366] hover:bg-[#20ba5a] active:scale-95 text-xs font-bold text-white flex items-center justify-center gap-1.5 transition text-center shadow-md shadow-emerald-500/20"
                        >
                          <WhatsAppIcon className="w-4 h-4" />
                          <span>WhatsApp</span>
                        </a>
                      </div>
                    </div>

                    {/* Botón de Forzar Actualización y Limpiar Caché */}
                    <button
                      type="button"
                      onClick={forzarActualizacionYLimpiarCache}
                      className="w-full py-3.5 px-4 bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold rounded-2xl text-xs flex items-center justify-center gap-2 border border-amber-200/80 transition active:scale-98 shadow-2xs cursor-pointer"
                    >
                      <RefreshCw className="w-4 h-4 text-amber-600" />
                      <span>Forzar Actualización / Limpiar Caché</span>
                    </button>

                    {/* Cerrar Sesión Button */}
                    <button
                      onClick={() => {
                        vibrate();
                        localStorage.removeItem('colmado_current_client_id'); setCurrentClient(null);
                        setCurrentView('client-login');
                        showToast('Sesión Cerrada', '', 'info');
                      }}
                      className="w-full py-4 bg-red-50 hover:bg-red-100 text-red-600 font-bold rounded-2xl text-sm flex items-center justify-center gap-2 border border-red-200/60 transition active:scale-98"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Cerrar sesión</span>
                    </button>
                  </div>

                  {/* Columna Derecha: PERSONAL AUTORIZADO (Requerimiento explícito: agregar, eliminar, editar o bloquear) */}
                  <div className="lg:col-span-7 bg-white rounded-3xl p-5 sm:p-6 border border-slate-100 shadow-xs space-y-4">
                    <div className="flex justify-between items-center">
                      <div>
                        <div className="text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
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
                          setAuthModal({
                            isOpen: true,
                            modo: 'agregar',
                            autorizado: null,
                            targetClienteId: currentClient.id,
                            esCliente: true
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
                              setAuthModal({
                                isOpen: true,
                                modo: 'agregar',
                                autorizado: null,
                                targetClienteId: currentClient.id,
                                esCliente: true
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
                                  {/* Bloquear / Desbloquear */}
                                  <button
                                    onClick={async () => {
                                      vibrate(10);
                                      const nuevoEstado = !a.bloqueado;
                                      await store.bloquearAutorizado(a.id, nuevoEstado, true);
                                      setClientAutorizados(store.getAutorizadosDeCliente(currentClient.id));
                                      showToast(
                                        nuevoEstado ? 'Autorizado bloqueado' : 'Autorizado activo',
                                        nuevoEstado ? `${a.nombre} ya no podrá retirar fiado` : `${a.nombre} puede retirar fiado`,
                                        nuevoEstado ? 'warning' : 'success'
                                      );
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

                                  {/* Editar */}
                                  <button
                                    onClick={() => {
                                      vibrate();
                                      setAuthModal({
                                        isOpen: true,
                                        modo: 'editar',
                                        autorizado: a,
                                        targetClienteId: currentClient.id,
                                        esCliente: true
                                      });
                                    }}
                                    title="Editar"
                                    className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 hover:bg-blue-100 flex items-center justify-center transition"
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>

                                  {/* Eliminar */}
                                  <button
                                    onClick={() => {
                                      vibrate();
                                      setDeleteAuthModal({
                                        autorizado: a,
                                        targetClienteId: currentClient.id,
                                        esCliente: true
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

            {/* Bottom Nav Client (solo móvil < 768px para evitar tapar la pantalla en desktop) */}
            <nav className="lg:hidden fixed bottom-3 left-1/2 -translate-x-1/2 w-[calc(100%-1.5rem)] max-w-md bg-white/95 backdrop-blur-md border border-slate-200/80 rounded-2xl px-2 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] flex items-center justify-around z-30 shadow-xl shadow-slate-900/10">
              <button
                type="button"
                onClick={() => { vibrate(); setClientTab('inicio'); }}
                className={`flex-1 flex flex-col items-center py-1 font-bold text-[10px] transition touch-manipulation cursor-pointer ${
                  clientTab === 'inicio' ? 'text-slate-900' : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                <Home className={`w-5 h-5 mb-0.5 ${clientTab === 'inicio' ? 'text-blue-600' : ''}`} />
                <span>Inicio</span>
              </button>

              <button
                type="button"
                onClick={() => { vibrate(); setClientTab('tarjeta'); }}
                className={`flex-1 flex flex-col items-center py-1 font-bold text-[10px] transition touch-manipulation cursor-pointer ${
                  clientTab === 'tarjeta' ? 'text-slate-900' : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                <CreditCard className={`w-5 h-5 mb-0.5 ${clientTab === 'tarjeta' ? 'text-blue-600' : ''}`} />
                <span>Card</span>
              </button>

              <button
                type="button"
                onClick={() => { vibrate(); setClientTab('movimientos'); }}
                className={`flex-1 flex flex-col items-center py-1 font-bold text-[10px] transition touch-manipulation cursor-pointer ${
                  clientTab === 'movimientos' || clientTab === 'historial' ? 'text-slate-900' : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                <ListOrdered className={`w-5 h-5 mb-0.5 ${clientTab === 'movimientos' || clientTab === 'historial' ? 'text-blue-600' : ''}`} />
                <span className="truncate">Historial</span>
              </button>

              <button
                type="button"
                onClick={() => { vibrate(); setClientTab('perfil'); }}
                className={`flex-1 flex flex-col items-center py-1 font-bold text-[10px] transition touch-manipulation cursor-pointer ${
                  clientTab === 'perfil' ? 'text-slate-900' : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                <User className={`w-5 h-5 mb-0.5 ${clientTab === 'perfil' ? 'text-blue-600' : ''}`} />
                <span>Perfil</span>
              </button>
            </nav>
            </div>

            {/* MODAL EMERGENTE AL ACERCAR LA TARJETA NFC EN EL PORTAL DEL CLIENTE */}
            {isNfcCardPopupOpen && currentClient && (
              <div
                onClick={() => setIsNfcCardPopupOpen(false)}
                className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200"
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-md space-y-4 animate-in zoom-in-95 duration-200"
                >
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

                  {/* Card interactiva con giro 3D al tocarla */}
                  <ClientVipCard
                    cliente={currentClient}
                    datosColmado={datosColmado}
                  />

                  <p className="text-center text-[11px] font-bold text-slate-300">
                    Toca la tarjeta para girarla y ver el código QR e información en la parte de atrás
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
