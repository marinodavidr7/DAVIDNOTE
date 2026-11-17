import React, { useCallback, useState, useEffect, useMemo, useRef } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { store } from './services/storeService';
import {
  hasActiveStaffSession,
  signOutStaffSupabase,
  restaurarSesionColmadero,
  iniciarMonitoreoPersistencia,
  obtenerSesionPersistente,
  revocarSesionPersistente,
  PERSISTENT_SESSION_KEY,
} from './services/supabaseAuthService';
import { startSupabaseRealtime, stopSupabaseRealtime } from './services/supabaseRealtimeService';
import { validarTelefonoRD } from './utils/phoneValidation';
import {
  Cliente,
  ClienteCalculado,
  Movimiento,
  ItemReciboPOS,
  Autorizado,
  AuditoriaLog,
  DiaGastoCliente,
  DatosColmado,
  generarNumeroCuentaCliente,
  Usuario,
  esFiadoReal,
  esCompraContado
} from './types';
import { formatoMoneda, formatearFechaCorta, esDiaDePagoHoy, clienteAbonoHoy, clienteAbonoEstaSemana, obtenerQuincenaActual } from './utils/paymentCycle';
import { ToastContainer, ToastMessage } from './components/Toast';
import { OfflineSyncIndicator } from './components/OfflineSyncIndicator';
import { LoginView } from './components/LoginView';
import { AdminSidebar } from './components/AdminSidebar';
import { DateRange } from './components/DateRangePicker';
import { notificationService } from './services/notificationService';
import { timeSyncService } from './services/timeSyncService';
import { startNfcRead, type NfcReader } from './services/nfcService';
import { usePWAInstall } from './hooks/usePWAInstall';
import { descargarTarjetaVipImagen } from './utils/vipCardImage';
import {
  ejecutarAperturaWhatsApp,
  ejecutarAperturaWhatsAppConsumo,
  ejecutarAperturaWhatsAppAbono
} from './utils/whatsapp';
import { segmentOrderPhrase } from './services/ventasFlashParser';
import type {
  EstadoMicrofonoFlash,
  FaseVentasFlash,
  LoteVozSegmentado
} from './components/VentasFlashModal';

// Code-split dynamic views & containers
const AdminModalsContainer = React.lazy(() =>
  import('./components/AdminModalsContainer').then(m => ({ default: m.AdminModalsContainer }))
);
const AdminDashboardView = React.lazy(() =>
  import('./components/AdminDashboardView').then(m => ({ default: m.AdminDashboardView }))
);
const AdminDetalleClienteView = React.lazy(() =>
  import('./components/AdminDetalleClienteView').then(m => ({ default: m.AdminDetalleClienteView }))
);
const AdminCrearClienteView = React.lazy(() =>
  import('./components/AdminCrearClienteView').then(m => ({ default: m.AdminCrearClienteView }))
);
const AdminFiadoView = React.lazy(() =>
  import('./components/AdminFiadoView').then(m => ({ default: m.AdminFiadoView }))
);
const AdminAbonoView = React.lazy(() =>
  import('./components/AdminAbonoView').then(m => ({ default: m.AdminAbonoView }))
);
const AdminAutorizadoView = React.lazy(() =>
  import('./components/AdminAutorizadoView').then(m => ({ default: m.AdminAutorizadoView }))
);
const AdminAuditoriaView = React.lazy(() =>
  import('./components/AdminAuditoriaView').then(m => ({ default: m.AdminAuditoriaView }))
);
const AdminAnaliticaView = React.lazy(() =>
  import('./components/AdminAnaliticaView').then(m => ({ default: m.AdminAnaliticaView }))
);
const UsersManagementView = React.lazy(() =>
  import('./components/UsersManagementView').then(m => ({ default: m.UsersManagementView }))
);
const ClientDashboardView = React.lazy(() =>
  import('./components/ClientDashboardView').then(m => ({ default: m.ClientDashboardView }))
);
const AdminPosView = React.lazy(() =>
  import('./components/AdminPosView').then(m => ({ default: m.AdminPosView }))
);
const ModoPistolaView = React.lazy(() =>
  import('./components/pos/ModoPistolaView').then(m => ({ default: m.ModoPistolaView }))
);

const ViewSuspenseFallback: React.FC = () => (
  <div className="flex-1 w-full flex items-center justify-center p-12 min-h-[300px]">
    <div className="flex flex-col items-center gap-3">
      <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
      <span className="text-xs font-bold text-slate-500">Cargando módulo...</span>
    </div>
  </div>
);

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
  | 'admin-pos'
  | 'modo-pistola'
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

  // Current Admin/Staff User Session (Con soporte de sesión persistente con JWT)
  const [currentAdminUser, setCurrentAdminUser] = useState<Usuario | null>(() => {
    // 1. Verificar sesión persistente oficial con JWT
    const persistent = obtenerSesionPersistente();
    if (persistent && persistent.usuario) {
      const u = { ...persistent.usuario };
      if (
        u.uuid === 'adce807a-6a87-48b2-bad2-95b5ff17af7c' ||
        (u.email && String(u.email).toLowerCase() === 'marinodavidr06@de.com')
      ) {
        u.uuid = 'adce807a-6a87-48b2-bad2-95b5ff17af7c';
        u.rol = 'Desarrollador';
        store.setDeveloperSession(true);
      }
      return u;
    }

    // 2. Fallback a saved local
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
    // Si la URL contiene #pistola o parámetro de pistola, abrir directamente Modo Pistola
    if (typeof window !== 'undefined') {
      const hash = window.location.hash || '';
      const search = window.location.search || '';
      if (hash.includes('pistola') || search.includes('pistola')) {
        return 'modo-pistola';
      }
    }

    const saved = localStorage.getItem('colmado_current_view');
    if (saved === 'modo-pistola') {
      return 'modo-pistola';
    }

    const hasAdmin =
      !!localStorage.getItem('colmado_current_admin_user') ||
      !!localStorage.getItem(PERSISTENT_SESSION_KEY);
    const hasClient = !!localStorage.getItem('colmado_current_client_id');

    // 1. Si hay sesión activa de Administrador / Personal
    if (hasAdmin) {
      if (saved === 'admin-pos') {
        return 'admin-pos';
      }
      if (saved === 'admin-usuarios') {
        return 'admin-usuarios';
      }
      if (
        saved &&
        saved.startsWith('admin-') &&
        saved !== 'admin-login'
      ) {
        if (
          saved === 'admin-detalle-cliente' ||
          saved === 'admin-fiado' ||
          saved === 'admin-abono' ||
          saved === 'admin-autorizado' ||
          saved === 'admin-crear-cliente' ||
          saved === 'admin-auditoria' ||
          saved === 'admin-analitica'
        ) {
          return 'admin-dashboard';
        }
        return saved as AppView;
      }
      return 'admin-dashboard';
    }

    // 2. Si hay sesión activa o persistida del cliente (estilo Facebook/PWA)
    const hasClientSession = !!store.getPersistedPortalSession();
    if (hasClient || hasClientSession) {
      return 'client-dashboard';
    }

    // 3. Sin sesión activa
    if (saved === 'admin-login') {
      return 'admin-login';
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

  // Listener para enlaces/QR de emparejamiento con hash #pistola=XXXX
  useEffect(() => {
    const handleHashCheck = () => {
      const hash = window.location.hash || '';
      if (hash.includes('pistola')) {
        setCurrentView('modo-pistola');
      }
    };
    window.addEventListener('hashchange', handleHashCheck);
    return () => window.removeEventListener('hashchange', handleHashCheck);
  }, []);

  // Toast Notifications
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const showToast = (title: string, message: string = '', type: 'success' | 'error' | 'warning' | 'info' = 'info') => {
    setToasts(prev => {
      // Evitar acumular avisos idénticos si se presiona varias veces seguidas
      if (prev.some(t => t.title === title && t.message === message)) {
        return prev;
      }
      const id = Math.random().toString(36).substring(2, 9);
      setTimeout(() => {
        setToasts(curr => curr.filter(t => t.id !== id));
      }, 4000);
      return [...prev, { id, title, message, type }];
    });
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
  const [isColmadoSettingsOpen, setIsColmadoSettingsOpen] = useState(false);
  const [isNotificationModalOpen, setIsNotificationModalOpen] = useState(false);
  const [datosColmado, setDatosColmado] = useState<DatosColmado>(() => store.getDatosColmado());

  // Etiqueta/badge del cliente (configurable en Datos del Colmado)
  const etiquetaCliente = (datosColmado.etiquetaCliente?.trim()) || 'Cliente VIP';
  const [dismissDemoBanner, setDismissDemoBanner] = useState(() => localStorage.getItem('colmado_dismiss_demo_banner') === 'true');
  const [activeReceipt, setActiveReceipt] = useState<Movimiento | null>(null);
  const [devMovementModal, setDevMovementModal] = useState<{
    isOpen: boolean;
    mode: 'crear' | 'editar';
    movimiento?: Movimiento | null;
    initialClienteId?: number;
  }>({ isOpen: false, mode: 'crear' });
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
  const selectedClientDetailRef = React.useRef<ClienteCalculado | null>(null);
  selectedClientDetailRef.current = selectedClientDetail;
  const [selectedClientHistory, setSelectedClientHistory] = useState<Movimiento[]>([]);
  const [selectedClientDateFiltro, setSelectedClientDateFiltro] = useState<string>('');
  const [selectedClientMesFiltro, setSelectedClientMesFiltro] = useState<string>('');
  const [selectedClientEstadoFiltro, setSelectedClientEstadoFiltro] = useState<'pendientes' | 'todos'>('pendientes');
  const [adminFormOriginView, setAdminFormOriginView] = useState<AppView | null>(null);
  const [isClockSkewed, setIsClockSkewed] = useState(() => timeSyncService.isClockSkewed());

  // Regresa a detalle de cliente si el formulario se abrió desde allí, o al dashboard general
  const handleVolverDeFormulario = () => {
    vibrate(10);
    setContadorRafagaFiado(0);
    setUltimoFiadoRafaga(null);
    if (adminFormOriginView === 'admin-detalle-cliente' && selectedClientDetail) {
      setAdminFormOriginView(null);
      setCurrentView('admin-detalle-cliente');
      return;
    }
    if (selectedClientDetail && currentView !== 'admin-dashboard') {
      setAdminFormOriginView(null);
      setCurrentView('admin-detalle-cliente');
      return;
    }
    setAdminFormOriginView(null);
    setCurrentView('admin-dashboard');
  };

  useEffect(() => {
    const unsub = timeSyncService.subscribe(() => {
      setIsClockSkewed(timeSyncService.isClockSkewed());
    });
    return unsub;
  }, []);

  const totalPendientesClientDetail = useMemo(() => {
    if (selectedClientDetail && selectedClientDetail.saldo <= 0) return 0;
    return selectedClientHistory.filter(m => m.tipo === 'Fiado' && !m.pagado).length;
  }, [selectedClientHistory, selectedClientDetail?.saldo]);

  const mesesDisponiblesMovimientos = useMemo(() => {
    const set = new Set<string>();
    selectedClientHistory.forEach(m => {
      const ym = (m.fechaHora || '').slice(0, 7);
      if (ym) set.add(ym);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [selectedClientHistory]);

  const selectedClientHistoryFiltrada = useMemo(() => {
    let list = selectedClientHistory;
    if (selectedClientMesFiltro) {
      list = list.filter(m => (m.fechaHora || '').slice(0, 7) === selectedClientMesFiltro);
    }
    if (selectedClientEstadoFiltro === 'pendientes') {
      list = list.filter(m => m.tipo === 'Fiado' && !m.pagado);
    }
    return list;
  }, [selectedClientHistory, selectedClientMesFiltro, selectedClientEstadoFiltro]);

  const formatearMesAnioMov = (ym: string) => {
    const [y, mm] = ym.split('-');
    const meses = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
    return `${meses[Number(mm) - 1] || mm} ${y}`;
  };

  // Client Session State
  const [currentClient, setCurrentClient] = useState<ClienteCalculado | null>(() => {
    const session = store.getPersistedPortalSession();
    const savedId = localStorage.getItem('colmado_current_client_id');
    if (session && savedId) {
      return store.getClienteById(Number(savedId)) || null;
    }
    return null;
  });
  const [clientGastos, setClientGastos] = useState<DiaGastoCliente[]>([]);
  const [clientMovimientos, setClientMovimientos] = useState<Movimiento[]>([]);
  const [clientHistorialFiltro, setClientHistorialFiltro] = useState<'todos' | 'Fiado' | 'Abono' | 'Contado'>('todos');
  const [clientDateRange, setClientDateRange] = useState<DateRange>({ startDate: '', endDate: '' });
  const [clientAutorizados, setClientAutorizados] = useState<Autorizado[]>([]);

  useEffect(() => {
    if (currentView === 'admin-detalle-cliente' && !selectedClientDetail) {
      setCurrentView('admin-dashboard');
    }
    if (currentView === 'client-dashboard' && !currentClient && !localStorage.getItem('colmado_current_client_id') && !store.getPersistedPortalSession()) {
      setCurrentView('client-login');
    }
  }, [currentView, selectedClientDetail, currentClient]);

  // Restaurar la sesión del cliente al recargar la página (Persistencia estilo Facebook/PWA)
  useEffect(() => {
    const session = store.getPersistedPortalSession();
    if (!session) {
      if (currentView === 'client-dashboard') {
        setCurrentView('client-login');
      }
      return;
    }

    // Inicializar credenciales en memoria en el store inmediatamente
    store.initPortalSessionFromPersistence(session.telefono, session.pin);

    // Revalidar y refrescar datos
    store.loginCliente(session.telefono, session.pin).then(res => {
      if (res.encontrado && res.cliente) {
        localStorage.setItem('colmado_current_client_id', String(res.cliente.id));
        setCurrentClient(res.cliente);
        const dias = store.getGastosDiariosCliente(res.cliente.id);
        setClientGastos(dias);
        const movs: Movimiento[] = [];
        dias.forEach(d => movs.push(...d.movimientos));
        setClientMovimientos(movs);
        setClientAutorizados(store.getAutorizadosDeCliente(res.cliente.id));
      } else {
        // Credenciales no válidas (ej. cambio de PIN o cliente bloqueado)
        store.clearPortalSession();
        localStorage.removeItem('colmado_current_client_id');
        setCurrentClient(null);
        setCurrentView('client-login');
        showToast('Sesión Expirada', 'Por favor ingresa tu PIN nuevamente', 'warning');
      }
    }).catch(err => {
      console.warn('Modo offline: usando datos locales para portal de cliente', err);
      const savedId = localStorage.getItem('colmado_current_client_id');
      if (savedId) {
        const cached = store.getClienteById(Number(savedId));
        if (cached) {
          setCurrentClient(cached);
          const dias = store.getGastosDiariosCliente(cached.id);
          setClientGastos(dias);
          const movs: Movimiento[] = [];
          dias.forEach(d => movs.push(...d.movimientos));
          setClientMovimientos(movs);
          setClientAutorizados(store.getAutorizadosDeCliente(cached.id));
        }
      }
    });
  }, []);

  // Restaurar y monitorear la sesión persistente del Colmadero con JWT de larga duración
  useEffect(() => {
    // 1. Iniciar auto-refresco preventivo de token de Supabase en segundo plano
    const cleanupMonitoreo = iniciarMonitoreoPersistencia();

    // 2. Validar JWT persistente al abrir o recargar la aplicación
    void restaurarSesionColmadero().then((authRes) => {
      if (authRes && authRes.success && authRes.usuario) {
        setCurrentAdminUser(authRes.usuario);
        localStorage.setItem('colmado_current_admin_user', JSON.stringify(authRes.usuario));
        setDatosColmado(store.getDatosColmado());
        if (!store.isDemoSession()) {
          startSupabaseRealtime(() => {
            void (async () => {
              await store.loadDataFromSupabase();
              await refreshAdminDashboard();
            })();
          });
        }
      } else if (authRes === null) {
        // Si el token fue revocado o el usuario está inactivo en Supabase
        const persistent = obtenerSesionPersistente();
        if (persistent) {
          console.warn('[Colmapp Auth] Sesión persistente revocada o inactiva.');
          setCurrentAdminUser(null);
          localStorage.removeItem('colmado_current_admin_user');
          void revocarSesionPersistente();
          if (currentView.startsWith('admin-') && currentView !== 'admin-login') {
            showToast('Sesión Expirada o Revocada', 'Inicie sesión nuevamente para continuar.', 'error');
            setCurrentView('admin-login');
          }
        }
      }
    });

    return () => {
      cleanupMonitoreo();
    };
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
    if (!store.tienePortalActivo()) return;
    const cli = await store.refrescarPortal();
    if (!cli) return;
    setCurrentClient(prev => (prev && JSON.stringify(prev) === JSON.stringify(cli) ? prev : cli));
    const dias = store.getGastosDiariosCliente(cli.id);
    setClientGastos(prev => (JSON.stringify(prev) === JSON.stringify(dias) ? prev : dias));
    const movs: Movimiento[] = [];
    dias.forEach(d => movs.push(...d.movimientos));
    setClientMovimientos(prev => (JSON.stringify(prev) === JSON.stringify(movs) ? prev : movs));
    const auts = store.getAutorizadosDeCliente(cli.id);
    setClientAutorizados(prev => (JSON.stringify(prev) === JSON.stringify(auts) ? prev : auts));

    // Detectar consumos o abonos nuevos para notificar al cliente en su propio dispositivo (solo recientes)
    try {
      const storageKey = `colmado_notified_movs_${cli.id}`;
      const rawNotified = localStorage.getItem(storageKey);
      const notifiedSet = new Set<number>(rawNotified ? JSON.parse(rawNotified) : []);

      if (!rawNotified) {
        // Primera carga en este dispositivo: inicializar con movimientos actuales para no alertar de compras históricas
        for (const m of movs) {
          notifiedSet.add(m.idMov);
        }
        localStorage.setItem(storageKey, JSON.stringify(Array.from(notifiedSet).slice(-500)));
      } else {
        const ahora = Date.now();
        const MAX_AGE_MS = 5 * 60 * 1000; // Solo alertar si el consumo ocurrió en los últimos 5 minutos

        const nuevos = movs.filter(m => {
          if (notifiedSet.has(m.idMov)) return false;
          const fechaMov = new Date(m.fechaHora).getTime();
          if (isNaN(fechaMov)) return false;
          const antiguedad = ahora - fechaMov;
          return antiguedad >= 0 && antiguedad <= MAX_AGE_MS;
        });

        // Registrar todos los movimientos conocidos para que no se alerten después
        for (const m of movs) {
          notifiedSet.add(m.idMov);
        }
        localStorage.setItem(storageKey, JSON.stringify(Array.from(notifiedSet).slice(-500)));

        if (nuevos.length > 0) {
          for (const m of nuevos) {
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
                data: { idMov: m.idMov, fechaHora: m.fechaHora },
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
                data: { idMov: m.idMov, fechaHora: m.fechaHora },
                url: '/#client-dashboard'
              });
            }
          }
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

    return () => {
      window.removeEventListener('colmado_store_updated', refrescar);
      window.removeEventListener('focus', refrescar);
      document.removeEventListener('visibilitychange', onVisibility);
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
  const [modoRafagaFiado, setModoRafagaFiado] = useState(false);
  const [contadorRafagaFiado, setContadorRafagaFiado] = useState(0);
  const [ultimoFiadoRafaga, setUltimoFiadoRafaga] = useState<{ clienteNombre: string; monto: number } | null>(null);
  const [limpiarClienteAlGuardar, setLimpiarClienteAlGuardar] = useState(false);
  const [ventasFlashOpen, setVentasFlashOpen] = useState(false);
  const [ventasFlashFase, setVentasFlashFase] = useState<FaseVentasFlash>('seleccion_cliente');
  const [ventasFlashMicEstado, setVentasFlashMicEstado] = useState<EstadoMicrofonoFlash>('pausado');
  const [ventasFlashTextoEnVivo, setVentasFlashTextoEnVivo] = useState('');
  const [ventasFlashLoteVoz, setVentasFlashLoteVoz] = useState<LoteVozSegmentado | null>(null);
  const [posInitialClienteId, setPosInitialClienteId] = useState<number | null>(null);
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
  const [posInitialModule, setPosInitialModule] = useState<'pos' | 'productos'>('pos');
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
      const allMovs = store.getHistorialAdmin();
      setAdminHistorial(allMovs);

      // Detectar nuevos consumos y abonos en tiempo real (exclusivamente consumos RECIENTES, nunca viejos)
      try {
        const storageKey = 'colmado_notified_movs_admin';
        const rawNotified = localStorage.getItem(storageKey);
        const notifiedSet = new Set<number>(rawNotified ? JSON.parse(rawNotified) : []);

        if (!rawNotified) {
          // Primera carga: registrar todos los movimientos existentes como conocidos
          // para NUNCA alertar sobre consumos o abonos viejos / históricos
          for (const m of allMovs) {
            notifiedSet.add(m.idMov);
          }
          localStorage.setItem(storageKey, JSON.stringify(Array.from(notifiedSet).slice(-1000)));
        } else {
          const ahora = Date.now();
          const MAX_AGE_MS = 5 * 60 * 1000; // Solo alertar si el consumo ocurrió en los últimos 5 minutos

          const nuevos = allMovs.filter(m => {
            if (notifiedSet.has(m.idMov)) return false;
            // Validar que no sea un consumo viejo/histórico
            const fechaMov = new Date(m.fechaHora).getTime();
            if (isNaN(fechaMov)) return false;
            const antiguedad = ahora - fechaMov;
            return antiguedad >= 0 && antiguedad <= MAX_AGE_MS;
          });

          // Registrar todos los movimientos conocidos para no re-evaluarlos
          for (const m of allMovs) {
            notifiedSet.add(m.idMov);
          }
          localStorage.setItem(storageKey, JSON.stringify(Array.from(notifiedSet).slice(-1000)));

          if (nuevos.length > 0) {
            for (const m of nuevos) {
              const cli = data.clientes.find(c => c.id === m.idCliente);
              const clienteNombre = cli?.nombre || m.nombreCliente || 'Cliente';
              if (m.tipo === 'Fiado') {
                void notificationService.notifyConsumoCliente({
                  clienteId: m.idCliente,
                  clienteNombre,
                  monto: m.monto,
                  quienCompro: m.autorizadoNombre || clienteNombre,
                  nuevoSaldo: cli?.saldo || 0,
                  limite: cli?.limite || 0,
                  idMov: m.idMov,
                  fechaHora: m.fechaHora,
                  skipBroadcast: true
                });
              } else if (m.tipo === 'Abono') {
                void notificationService.notifyAbonoCliente({
                  clienteId: m.idCliente,
                  clienteNombre,
                  monto: m.monto,
                  nuevoSaldo: cli?.saldo || 0,
                  idMov: m.idMov,
                  fechaHora: m.fechaHora,
                  skipBroadcast: true
                });
              }
            }
          }
        }
      } catch (syncErr) {
        console.warn('Error verificando nuevos movimientos para admin:', syncErr);
      }

      // If viewing detail, update that client
      const currentDetail = selectedClientDetailRef.current;
      if (currentDetail) {
        const updated = data.clientes.find(
          c => Number(c.id) === Number(currentDetail.id) || (c.uuid && currentDetail.uuid && c.uuid === currentDetail.uuid)
        );
        if (updated) {
          setSelectedClientDetail(updated);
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
          // Hidratación instantánea desde IndexedDB si local está vacío
          if (store.getClientesRaw().length === 0) {
            const hidratado = await store.hydrateFromCache();
            if (hidratado && !cancelado) {
              await refreshAdminDashboard();
            }
          }
          // Refresco en segundo plano desde Supabase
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
        showToast('¡Bienvenido!', `${res.usuario.nombre} (${res.usuario.rol || 'Admin'}) • Sesión persistente activa`, 'success');
        if (!store.isDemoSession()) {
          const tieneDatosInstant = store.getClientesRaw().length > 0 || (await store.hydrateFromCache());
          if (tieneDatosInstant) {
            // Mostrar panel inmediatamente y refrescar Supabase en segundo plano
            void store.loadDataFromSupabase()
              .then(() => refreshAdminDashboard())
              .catch(() => {});
          } else {
            try {
              await store.loadDataFromSupabase();
            } catch {
              showToast('Sin sincronización', 'No se pudieron descargar los datos de Supabase. Se muestran los locales.', 'error');
            }
          }
          startSupabaseRealtime(() => {
            void (async () => {
              await store.loadDataFromSupabase();
              await refreshAdminDashboard();
            })();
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

    if (currentViewRef.current === 'admin-pos') {
      window.dispatchEvent(
        new CustomEvent('colmapp_pos_nfc_client', {
          detail: { cliente: encontrado || null, payload: rawPayload, serial: rawSerial }
        })
      );
      return;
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
        if (clientRemember) {
          localStorage.setItem('colmado_cliente_tel', valTel.limpio);
          store.savePortalSession(valTel.limpio, clientPin);
        } else {
          localStorage.removeItem('colmado_cliente_tel');
          try {
            localStorage.removeItem('colmado_client_session');
          } catch {}
        }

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

  const ejecutarRegistroFiado = async (
    idC: number,
    idA: number,
    monto: number,
    observaciones: string,
    posMeta?: Partial<Movimiento>
  ): Promise<{ success: boolean; limiteSuperado?: boolean; message?: string }> => {
    const auths = store.getAutorizadosDeCliente(idC);
    if (!auths.some(a => a.id === idA)) {
      showToast('Autorizado inválido', 'Elige quién vino a comprar para este cliente', 'warning');
      return { success: false, message: 'Autorizado inválido' };
    }

    setIsSubmitting(true);
    try {
      const res = await store.registrarFiado(idC, idA, monto, observaciones, posMeta);
      if (res.success) {
        // Datos para alertas y notificaciones push
        const clientObj = adminClientes.find(c => c.id === idC);
        const authObj = auths.find(a => a.id === idA);
        const quienCompro = authObj ? `${authObj.nombre} (${authObj.parentesco})` : (clientObj?.nombre || 'Cliente');
        const nuevoSaldo = (clientObj?.saldo || 0) + monto;
        const limite = clientObj?.limite || 0;

        // 1. Alerta Push al cliente y al colmadero notificando el consumo registrado
        notificationService.notifyConsumoCliente({
          clienteId: idC,
          clienteNombre: clientObj?.nombre || 'Cliente',
          monto,
          quienCompro,
          nuevoSaldo,
          limite,
          idMov: res.idMov
        }).catch(() => {});

        if (res.idMov) {
          try {
            const storageKey = 'colmado_notified_movs_admin';
            const raw = localStorage.getItem(storageKey);
            const set = raw ? new Set(JSON.parse(raw)) : new Set();
            set.add(res.idMov);
            localStorage.setItem(storageKey, JSON.stringify(Array.from(set).slice(-250)));
          } catch {}
        }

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

        if (modoRafagaFiado) {
          setContadorRafagaFiado(prev => prev + 1);
          setUltimoFiadoRafaga({
            clienteNombre: clientObj?.nombre || 'Cliente',
            monto
          });
          if (limpiarClienteAlGuardar) {
            setFormFiadoCliente('');
            setFormFiadoAutorizado('');
          }
          showToast(
            '⚡ Fiado guardado (Ráfaga)',
            `${formatoMoneda(res.total || monto)} a ${clientObj?.nombre || 'Cliente'}. Listo para el siguiente.`,
            'success'
          );
        } else {
          showToast('Fiado registrado', `Monto: ${formatoMoneda(res.total || monto)}`, 'success');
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
        }
        return { success: true };
      }

      if (res.limiteSuperado) {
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
        return { success: false, limiteSuperado: true, message: res.message };
      }

      showToast('Error', res.message || 'No se pudo registrar el fiado', 'error');
      return { success: false, message: res.message };
    } finally {
      setIsSubmitting(false);
    }
  };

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
    await ejecutarRegistroFiado(idC, idA, monto, formFiadoObs);
  };

  // Motor de Web Speech API en App.tsx para modo 'despachando' (Ventas Flash por Voz)
  const speechRecognitionRef = useRef<any>(null);
  const speechShouldListenRef = useRef(false);
  const speechRestartTimerRef = useRef<number | null>(null);
  const speechLastFinalRef = useRef<{ text: string; time: number }>({ text: '', time: 0 });
  const speechLoteSeqRef = useRef(0);

  const detenerMotorWebSpeechFlash = useCallback(() => {
    speechShouldListenRef.current = false;
    if (speechRestartTimerRef.current !== null) {
      window.clearTimeout(speechRestartTimerRef.current);
      speechRestartTimerRef.current = null;
    }
    if (speechRecognitionRef.current) {
      try {
        speechRecognitionRef.current.stop();
      } catch {}
      speechRecognitionRef.current = null;
    }
    setVentasFlashTextoEnVivo('');
  }, []);

  const iniciarMotorWebSpeechFlash = useCallback(() => {
    if (typeof window === 'undefined') return;
    const SpeechRecognitionCtor =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognitionCtor) {
      setVentasFlashMicEstado('no_disponible');
      speechShouldListenRef.current = false;
      return;
    }

    if (speechRecognitionRef.current) {
      try {
        speechRecognitionRef.current.stop();
      } catch {}
      speechRecognitionRef.current = null;
    }
    if (speechRestartTimerRef.current !== null) {
      window.clearTimeout(speechRestartTimerRef.current);
      speechRestartTimerRef.current = null;
    }

    speechShouldListenRef.current = true;

    const crearEIniciar = (lang: string) => {
      try {
        const recognition = new SpeechRecognitionCtor();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.maxAlternatives = 1;
        recognition.lang = lang;

        // Procesamiento del evento 'result': separa transcripción en vivo y frases finales por los conectores del plan
        const handleSpeechResult = (event: any) => {
          let textoProvisional = '';
          let fraseFinalAcumulada = '';

          for (let i = event.resultIndex; i < event.results.length; i++) {
            const resultado = event.results[i];
            const transcripcion = resultado?.[0]?.transcript || '';
            if (resultado.isFinal) {
              fraseFinalAcumulada += ` ${transcripcion}`;
            } else {
              textoProvisional += ` ${transcripcion}`;
            }
          }

          setVentasFlashTextoEnVivo(textoProvisional.trim());

          const fraseLimpia = fraseFinalAcumulada.trim();
          if (fraseLimpia) {
            const ahora = Date.now();
            const normalizada = fraseLimpia.toLowerCase();
            if (
              speechLastFinalRef.current.text === normalizada &&
              ahora - speechLastFinalRef.current.time < 950
            ) {
              return;
            }
            speechLastFinalRef.current = { text: normalizada, time: ahora };
            setVentasFlashTextoEnVivo('');

            // Separar la frase dictada usando los conectores definidos en el plan (comas, "y", "también", "ponle", etc.)
            const segmentos = segmentOrderPhrase(fraseLimpia);
            if (segmentos.length > 0) {
              speechLoteSeqRef.current += 1;
              setVentasFlashLoteVoz({
                id: speechLoteSeqRef.current,
                fraseCompleta: fraseLimpia,
                segmentos,
              });
            }
          }
        };

        const handleSpeechError = (event: any) => {
          const err = event?.error || '';
          if (err === 'not-allowed' || err === 'service-not-allowed' || err === 'audio-capture') {
            speechShouldListenRef.current = false;
            setVentasFlashMicEstado('error_permiso');
            setVentasFlashTextoEnVivo('');
            return;
          }
          if (err === 'language-not-supported' && lang === 'es-DO') {
            crearEIniciar('es-ES');
          }
        };

        const handleSpeechEnd = () => {
          setVentasFlashTextoEnVivo('');
          if (speechShouldListenRef.current) {
            if (speechRestartTimerRef.current !== null) {
              window.clearTimeout(speechRestartTimerRef.current);
            }
            speechRestartTimerRef.current = window.setTimeout(() => {
              speechRestartTimerRef.current = null;
              if (speechShouldListenRef.current) {
                crearEIniciar(lang);
              }
            }, 260);
          }
        };

        recognition.addEventListener('result', handleSpeechResult);
        recognition.addEventListener('error', handleSpeechError);
        recognition.addEventListener('end', handleSpeechEnd);

        speechRecognitionRef.current = recognition;
        recognition.start();
      } catch {
        if (lang === 'es-DO') {
          crearEIniciar('es-ES');
        } else {
          speechShouldListenRef.current = false;
          setVentasFlashMicEstado('no_disponible');
        }
      }
    };

    crearEIniciar('es-DO');
  }, []);

  // Activar escucha continua únicamente en la vista admin-fiado con Ventas Flash en modo 'despachando'
  useEffect(() => {
    if (
      currentView === 'admin-fiado' &&
      ventasFlashOpen &&
      ventasFlashFase === 'despachando' &&
      ventasFlashMicEstado === 'escuchando'
    ) {
      iniciarMotorWebSpeechFlash();
    } else {
      detenerMotorWebSpeechFlash();
    }
    return () => {
      detenerMotorWebSpeechFlash();
    };
  }, [
    currentView,
    ventasFlashOpen,
    ventasFlashFase,
    ventasFlashMicEstado,
    iniciarMotorWebSpeechFlash,
    detenerMotorWebSpeechFlash,
  ]);

  const handleAbrirVentasFlash = useCallback(() => {
    const SpeechRecognitionCtor =
      typeof window !== 'undefined'
        ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        : null;
    if (formFiadoCliente) {
      setVentasFlashFase('despachando');
      setVentasFlashMicEstado(SpeechRecognitionCtor ? 'escuchando' : 'no_disponible');
    } else {
      setVentasFlashFase('seleccion_cliente');
      setVentasFlashMicEstado('pausado');
    }
    setVentasFlashTextoEnVivo('');
    setVentasFlashOpen(true);
  }, [formFiadoCliente]);

  const handleCerrarVentasFlash = useCallback(() => {
    detenerMotorWebSpeechFlash();
    setVentasFlashMicEstado('pausado');
    setVentasFlashOpen(false);
  }, [detenerMotorWebSpeechFlash]);

  const handleCambiarFaseVentasFlash = useCallback((nuevaFase: FaseVentasFlash) => {
    setVentasFlashFase(nuevaFase);
    if (nuevaFase === 'despachando') {
      const SpeechRecognitionCtor =
        typeof window !== 'undefined'
          ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
          : null;
      setVentasFlashMicEstado((prev) => {
        if (prev === 'error_permiso') return prev;
        return SpeechRecognitionCtor ? 'escuchando' : 'no_disponible';
      });
    } else {
      setVentasFlashMicEstado((prev) => (prev === 'escuchando' ? 'pausado' : prev));
    }
  }, []);

  const handleToggleMicVentasFlash = useCallback(() => {
    vibrate(12);
    setVentasFlashMicEstado((prev) => {
      if (prev === 'escuchando') return 'pausado';
      const SpeechRecognitionCtor =
        typeof window !== 'undefined'
          ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
          : null;
      if (!SpeechRecognitionCtor) {
        showToast('Voz no compatible', 'Usa el campo de texto manual para dictar productos.', 'info');
        return 'no_disponible';
      }
      return 'escuchando';
    });
  }, []);

  const handleReiniciarEscuchaVentasFlash = useCallback(() => {
    setVentasFlashTextoEnVivo('');
    const SpeechRecognitionCtor =
      typeof window !== 'undefined'
        ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
        : null;
    if (!SpeechRecognitionCtor) {
      setVentasFlashMicEstado('no_disponible');
      return;
    }
    if (ventasFlashMicEstado === 'error_permiso') return;
    if (ventasFlashMicEstado === 'escuchando') {
      iniciarMotorWebSpeechFlash();
    } else {
      setVentasFlashMicEstado('escuchando');
    }
  }, [ventasFlashMicEstado, iniciarMotorWebSpeechFlash]);

  const handleGuardarFiadoFlash = async (payload: {
    clienteId: number;
    autorizadoId: number;
    monto: number;
    observaciones: string;
    itemsCompra: ItemReciboPOS[];
  }) => {
    return ejecutarRegistroFiado(payload.clienteId, payload.autorizadoId, payload.monto, payload.observaciones, {
      metodoPago: 'Crédito',
      subtotal: payload.monto,
      itemsCompra: payload.itemsCompra,
    });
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

        // Notificación Push al cliente y al colmadero confirmando el abono
        const clientObj = adminClientes.find(c => c.id === idC);
        notificationService.notifyAbonoCliente({
          clienteId: idC,
          clienteNombre: clientObj?.nombre || 'Cliente',
          monto,
          nuevoSaldo: res.nuevoSaldo || 0,
          idMov: res.idMov
        }).catch(() => {});

        if (res.idMov) {
          try {
            const storageKey = 'colmado_notified_movs_admin';
            const raw = localStorage.getItem(storageKey);
            const set = raw ? new Set(JSON.parse(raw)) : new Set();
            set.add(res.idMov);
            localStorage.setItem(storageKey, JSON.stringify(Array.from(set).slice(-250)));
          } catch {}
        }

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
    return adminClientes.filter(c => {
      if (!esDiaDePagoHoy(c.diasPago) || c.saldo <= 0) return false;
      // Si el cliente ya realizó un abono hoy o en el transcurso de la semana (incluso pago parcial),
      // ya no debe salir en cobros del día de hoy
      if (clienteAbonoEstaSemana(c, adminHistorial)) return false;
      return true;
    });
  }, [adminClientes, adminHistorial]);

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
      if (clientHistorialFiltro === 'Fiado') {
        if (!esFiadoReal(m)) return false;
      } else if (clientHistorialFiltro === 'Abono') {
        if (m.tipo !== 'Abono') return false;
      } else if (clientHistorialFiltro === 'Contado') {
        if (!esCompraContado(m)) return false;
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
    return clientMovimientos.filter(m => esFiadoReal(m)).reduce((sum, m) => sum + m.monto, 0);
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

      {/* Modals Container (Code-split lazy loaded) */}
      <React.Suspense fallback={null}>
        <AdminModalsContainer
          activeReceipt={activeReceipt}
          setActiveReceipt={setActiveReceipt}
          devMovementModal={devMovementModal}
          setDevMovementModal={setDevMovementModal}
          limitExceededData={limitExceededData}
          setLimitExceededData={setLimitExceededData}
          isApkGuideOpen={isApkGuideOpen}
          setIsApkGuideOpen={setIsApkGuideOpen}
          isSheetsConfigOpen={isSheetsConfigOpen}
          setIsSheetsConfigOpen={setIsSheetsConfigOpen}
          isSupabaseModalOpen={isSupabaseModalOpen}
          setIsSupabaseModalOpen={setIsSupabaseModalOpen}
          isColmadoSettingsOpen={isColmadoSettingsOpen}
          setIsColmadoSettingsOpen={setIsColmadoSettingsOpen}
          vistaTablaMovimientos={vistaTablaMovimientos}
          setVistaTablaMovimientos={setVistaTablaMovimientos}
          datosColmado={datosColmado}
          setDatosColmado={setDatosColmado}
          isNotificationModalOpen={isNotificationModalOpen}
          setIsNotificationModalOpen={setIsNotificationModalOpen}
          currentView={currentView}
          setCurrentView={setCurrentView}
          currentClient={currentClient}
          setCurrentClient={setCurrentClient}
          adminClientes={adminClientes}
          openClientDetail={openClientDetail}
          setAdminTab={setAdminTab}
          setClientTab={setClientTab}
          editLimitModal={editLimitModal}
          setEditLimitModal={setEditLimitModal}
          editPaymentDaysModal={editPaymentDaysModal}
          setEditPaymentDaysModal={setEditPaymentDaysModal}
          authModal={authModal}
          setAuthModal={setAuthModal}
          deleteAuthModal={deleteAuthModal}
          setDeleteAuthModal={setDeleteAuthModal}
          setClientAutorizados={setClientAutorizados}
          whatsAppModalCliente={whatsAppModalCliente}
          setWhatsAppModalCliente={setWhatsAppModalCliente}
          activeQrModalCliente={activeQrModalCliente}
          setActiveQrModalCliente={setActiveQrModalCliente}
          activeNfcModalCliente={activeNfcModalCliente}
          setActiveNfcModalCliente={setActiveNfcModalCliente}
          selectedClientDetail={selectedClientDetail}
          setSelectedClientDetail={setSelectedClientDetail}
          isProductsModalOpen={isProductsModalOpen}
          setIsProductsModalOpen={setIsProductsModalOpen}
          isChangePinModalOpen={isChangePinModalOpen}
          setIsChangePinModalOpen={setIsChangePinModalOpen}
          clientToEdit={clientToEdit}
          setClientToEdit={setClientToEdit}
          handleEditarCliente={handleEditarCliente}
          clientToDelete={clientToDelete}
          setClientToDelete={setClientToDelete}
          handleEliminarCliente={handleEliminarCliente}
          showToast={showToast}
          vibrate={vibrate}
          refreshAdminDashboard={refreshAdminDashboard}
          formatoMoneda={formatoMoneda}
        />
      </React.Suspense>

      {/* Main Container - Responsive Mobile-First Root */}
      <div className={`w-full flex flex-col relative ${currentView === 'client-dashboard' ? 'flex-none h-[100dvh] overflow-hidden bg-[#f8fafc]' : 'flex-1 min-h-[100dvh] overflow-x-hidden'}`}>
        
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
            
            {/* Sidebar Desktop y Tablet (≥ 1024px) - Retraíble/Expandible y Drawer Móvil */}
            {currentView !== 'admin-pos' && (
              <AdminSidebar
                isSidebarCollapsed={isSidebarCollapsed}
                toggleSidebar={toggleSidebar}
                drawerOpen={drawerOpen}
                setDrawerOpen={setDrawerOpen}
                adminTab={adminTab}
                setAdminTab={setAdminTab}
                currentView={currentView}
                setCurrentView={(nextView: any) => {
                  if (nextView === 'admin-pos') {
                    setPosInitialModule('pos');
                  }
                  setCurrentView(nextView);
                }}
                datosColmado={datosColmado}
                currentAdminUser={currentAdminUser}
                onLogout={() => {
                  vibrate();
                  setDrawerOpen(false);
                  setCurrentAdminUser(null);
                  void revocarSesionPersistente();
                  void signOutStaffSupabase();
                  stopSupabaseRealtime();
                  store.setDeveloperSession(false);
                  store.setDemoSession(false);
                  localStorage.removeItem('colmado_current_admin_user');
                  setCurrentView('admin-login');
                  showToast('Sesión Cerrada', '', 'info');
                }}
                onOpenColmadoSettings={() => setIsColmadoSettingsOpen(true)}
                onOpenSupabaseModal={() => setIsSupabaseModalOpen(true)}
                onOpenSheetsConfig={() => setIsSheetsConfigOpen(true)}
                onOpenApkGuide={() => setIsApkGuideOpen(true)}
                onOpenNotificationModal={() => setIsNotificationModalOpen(true)}
                onOpenProductsModal={() => {
                  setPosInitialModule('productos');
                  setCurrentView('admin-pos');
                }}
                forzarActualizacionYLimpiarCache={forzarActualizacionYLimpiarCache}
                vibrate={vibrate}
              />
            )}

            <React.Suspense fallback={<ViewSuspenseFallback />}>

            {currentView === 'admin-dashboard' && (
                <AdminDashboardView
                  adminTab={adminTab}
                  setAdminTab={setAdminTab}
                  setDrawerOpen={setDrawerOpen}
                  datosColmado={datosColmado}
                  adminTotalCobrar={adminTotalCobrar}
                  adminClientes={adminClientes}
                  adminPendientesPago={adminPendientesPago}
                  adminAlDiaPago={adminAlDiaPago}
                  adminHoyFiados={adminHoyFiados}
                  adminHoyAbonos={adminHoyAbonos}
                  adminHistorial={adminHistorial}
                  dismissDemoBanner={dismissDemoBanner}
                  setDismissDemoBanner={setDismissDemoBanner}
                  isClockSkewed={isClockSkewed}
                  diaHoyNumero={diaHoyNumero}
                  clientesCobroHoyConDeuda={clientesCobroHoyConDeuda}
                  openClientDetail={openClientDetail}
                  onOpenWhatsAppModal={(cli) => {
                    vibrate(15);
                    setWhatsAppModalCliente(cli);
                  }}
                  onOpenNfcModal={(cli) => {
                    vibrate(10);
                    setActiveNfcModalCliente(cli);
                  }}
                  onOpenQrModal={(cli) => {
                    vibrate(10);
                    setActiveQrModalCliente(cli);
                  }}
                  onOpenDevMovementModal={(clienteId) => {
                    vibrate(10);
                    setDevMovementModal({
                      isOpen: true,
                      mode: 'crear',
                      initialClienteId: clienteId
                    });
                  }}
                  onOpenColmadoSettings={() => setIsColmadoSettingsOpen(true)}
                  onOpenSheetsConfig={() => setIsSheetsConfigOpen(true)}
                  onOpenNotificationModal={() => setIsNotificationModalOpen(true)}
                  setActiveReceipt={(mov) => setActiveReceipt(mov)}
                  onEditMovimiento={(mov) => {
                    vibrate(10);
                    setDevMovementModal({
                      isOpen: true,
                      mode: 'editar',
                      movimiento: mov,
                      initialClienteId: mov.idCliente
                    });
                  }}
                  setCurrentView={setCurrentView}
                  showToast={showToast}
                  vibrate={vibrate}
                />
              )}

        {currentView === 'admin-detalle-cliente' && selectedClientDetail && (
                <AdminDetalleClienteView
                  selectedClientDetail={selectedClientDetail}
                  selectedClientHistory={selectedClientHistory}
                  datosColmado={datosColmado}
                  vistaTablaMovimientos={vistaTablaMovimientos}
                  setVistaTablaMovimientos={setVistaTablaMovimientos}
                  diaHoyNumero={diaHoyNumero}
                  onVolver={() => {
                    vibrate(10);
                    setSelectedClientDetail(null);
                    setSelectedClientHistory([]);
                    setAdminFormOriginView(null);
                    setCurrentView('admin-dashboard');
                  }}
                  onOpenDevMovementModal={(clienteId) => {
                    vibrate(10);
                    setDevMovementModal({
                      isOpen: true,
                      mode: 'crear',
                      initialClienteId: clienteId
                    });
                  }}
                  onOpenEditCliente={(cli) => {
                    vibrate(10);
                    setClientToEdit(cli);
                  }}
                  onOpenDeleteCliente={(cli) => {
                    vibrate(15);
                    setClientToDelete(cli);
                  }}
                  onOpenEditLimitModal={(cli) => {
                    setEditLimitModal({
                      isOpen: true,
                      nombre: cli.nombre,
                      saldo: cli.saldo,
                      limite: cli.limite,
                      targetId: cli.id,
                      esCliente: false
                    });
                  }}
                  onOpenEditPaymentDaysModal={(cli) => {
                    setEditPaymentDaysModal({
                      isOpen: true,
                      nombre: cli.nombre,
                      dias: cli.diasPago,
                      targetId: cli.id
                    });
                  }}
                  onOpenWhatsAppModal={(cli) => {
                    vibrate(15);
                    setWhatsAppModalCliente(cli);
                  }}
                  onOpenQrModal={(cli) => {
                    vibrate(10);
                    setActiveQrModalCliente(cli);
                  }}
                  onOpenNfcModal={(cli) => {
                    vibrate(10);
                    setActiveNfcModalCliente(cli);
                  }}
                  onOpenAddAuthorized={(targetClienteId) => {
                    setAuthModal({
                      isOpen: true,
                      modo: 'agregar',
                      autorizado: null,
                      targetClienteId,
                      esCliente: false
                    });
                  }}
                  onOpenEditAuthorized={(autorizado, targetClienteId) => {
                    setAuthModal({
                      isOpen: true,
                      modo: 'editar',
                      autorizado,
                      targetClienteId,
                      esCliente: false
                    });
                  }}
                  onOpenDeleteAuthorized={(autorizado, targetClienteId) => {
                    setDeleteAuthModal({
                      autorizado,
                      targetClienteId,
                      esCliente: false
                    });
                  }}
                  onResetPin={handleResetPin}
                  onToggleBlock={async (cli) => {
                    vibrate(20);
                    const res = await store.bloquearCliente(cli.id, !cli.bloqueada);
                    if (res.success) {
                      showToast(
                        cli.bloqueada ? 'Cuenta Desbloqueada' : 'Cuenta Bloqueada',
                        `El cliente ${cli.nombre} ha sido ${cli.bloqueada ? 'desbloqueado' : 'bloqueado'}`,
                        'success'
                      );
                      await refreshAdminDashboard();
                    }
                  }}
                  onSelectMovimiento={(m) => setActiveReceipt(m)}
                  onEditMovimiento={(mov) => {
                    vibrate(10);
                    setDevMovementModal({
                      isOpen: true,
                      mode: 'editar',
                      movimiento: mov,
                      initialClienteId: mov.idCliente
                    });
                  }}
                  onIrAFiado={(clienteId) => {
                    vibrate(15);
                    handleFiadoClienteChange(String(clienteId));
                    setAdminFormOriginView('admin-detalle-cliente');
                    setCurrentView('admin-fiado');
                  }}
                  onIrAAbono={(clienteId) => {
                    vibrate(15);
                    setFormAbonoCliente(String(clienteId));
                    setAdminFormOriginView('admin-detalle-cliente');
                    setCurrentView('admin-abono');
                  }}
                  onIrAPosConCliente={(clienteId) => {
                    vibrate(15);
                    setPosInitialModule('pos');
                    setPosInitialClienteId(clienteId);
                    setAdminFormOriginView('admin-detalle-cliente');
                    setCurrentView('admin-pos');
                  }}
                  showToast={showToast}
                  vibrate={vibrate}
                />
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
            onVolver={handleVolverDeFormulario}
            modoRafaga={modoRafagaFiado}
            onModoRafagaChange={setModoRafagaFiado}
            contadorRafaga={contadorRafagaFiado}
            ultimoFiadoRafaga={ultimoFiadoRafaga}
            limpiarClienteAlGuardar={limpiarClienteAlGuardar}
            onLimpiarClienteAlGuardarChange={setLimpiarClienteAlGuardar}
            vibrate={vibrate}
            showToast={showToast}
            ventasFlashOpen={ventasFlashOpen}
            onAbrirVentasFlash={handleAbrirVentasFlash}
            onCerrarVentasFlash={handleCerrarVentasFlash}
            ventasFlashFase={ventasFlashFase}
            onVentasFlashFaseChange={handleCambiarFaseVentasFlash}
            ventasFlashMicEstado={ventasFlashMicEstado}
            onVentasFlashToggleMic={handleToggleMicVentasFlash}
            onVentasFlashReiniciarEscucha={handleReiniciarEscuchaVentasFlash}
            ventasFlashTextoEnVivo={ventasFlashTextoEnVivo}
            ventasFlashLoteVoz={ventasFlashLoteVoz}
            onRegistrarFiadoFlash={handleGuardarFiadoFlash}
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
            onVolver={handleVolverDeFormulario}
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
            onVolver={handleVolverDeFormulario}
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

        {currentView === 'admin-crear-cliente' && (
                <AdminCrearClienteView
                  formNewClientNombre={formNewClientNombre}
                  setFormNewClientNombre={setFormNewClientNombre}
                  formNewClientApodo={formNewClientApodo}
                  setFormNewClientApodo={setFormNewClientApodo}
                  formNewClientTel={formNewClientTel}
                  setFormNewClientTel={setFormNewClientTel}
                  formNewClientPin={formNewClientPin}
                  setFormNewClientPin={setFormNewClientPin}
                  formNewClientLimite={formNewClientLimite}
                  setFormNewClientLimite={setFormNewClientLimite}
                  formNewClientDias={formNewClientDias}
                  setFormNewClientDias={setFormNewClientDias}
                  formNewClientAuts={formNewClientAuts}
                  setFormNewClientAuts={setFormNewClientAuts}
                  isSubmitting={isSubmitting}
                  onVolver={() => setCurrentView('admin-dashboard')}
                  onSubmit={handleCrearCliente}
                  formatoMoneda={formatoMoneda}
                />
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

        {/* ======================================================== */}
        {/* 9.2 PUNTO DE VENTA (POS / MDRPost) */}
        {/* ======================================================== */}
        {currentView === 'admin-pos' && (
          <div className="flex-1 w-full h-screen overflow-hidden bg-[#0b0f1e]">
            <AdminPosView
              clientes={adminClientes}
              datosColmado={datosColmado}
              initialModule={posInitialModule}
              initialClienteId={posInitialClienteId}
              onVolver={() => {
                vibrate(10);
                setPosInitialModule('pos');
                setPosInitialClienteId(null);
                handleVolverDeFormulario();
              }}
              vibrate={vibrate}
              showToast={showToast}
              onVentaCompletada={() => {
                refreshAdminDashboard();
                if (selectedClientDetail) {
                  setCurrentView('admin-detalle-cliente');
                }
              }}
            />
          </div>
        )}
            </React.Suspense>
          </div>
        )}

        {/* ======================================================== */}
        {/* 9.3 MODO PISTOLA INALÁMBRICA (Smartphone Barcode Gun) */}
        {/* ======================================================== */}
        {currentView === 'modo-pistola' && (
          <React.Suspense fallback={<ViewSuspenseFallback />}>
            <ModoPistolaView
              onVolver={() => {
                vibrate(10);
                if (window.location.hash.includes('pistola')) {
                  window.location.hash = '';
                }
                const hasStaff =
                  !!localStorage.getItem('colmado_current_admin_user') ||
                  !!localStorage.getItem(PERSISTENT_SESSION_KEY);
                setCurrentView(hasStaff ? 'admin-pos' : 'client-login');
              }}
            />
          </React.Suspense>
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
        {currentView === 'client-dashboard' && !currentClient && (
          <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
            <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mb-3" />
            <p className="text-slate-600 font-bold text-sm">Cargando tu libreta...</p>
          </div>
        )}

        {currentView === 'client-dashboard' && currentClient && (
          <React.Suspense fallback={<ViewSuspenseFallback />}>
            <ClientDashboardView
              currentClient={currentClient}
              setCurrentClient={setCurrentClient}
              datosColmado={datosColmado}
              etiquetaCliente={etiquetaCliente}
              clientTab={clientTab}
              setClientTab={setClientTab}
              clientMovimientos={clientMovimientos}
              clientGastos={clientGastos}
              clientAutorizados={clientAutorizados}
              setClientAutorizados={setClientAutorizados}
              showClientBalance={showClientBalance}
              setShowClientBalance={setShowClientBalance}
              showClientPin={showClientPin}
              setShowClientPin={setShowClientPin}
              clientHomeFilter={clientHomeFilter}
              setClientHomeFilter={setClientHomeFilter}
              clientHistorialFiltro={clientHistorialFiltro}
              setClientHistorialFiltro={setClientHistorialFiltro}
              clientDateRange={clientDateRange}
              setClientDateRange={setClientDateRange}
              isNfcCardPopupOpen={isNfcCardPopupOpen}
              setIsNfcCardPopupOpen={setIsNfcCardPopupOpen}
              forzarActualizacionYLimpiarCache={forzarActualizacionYLimpiarCache}
              onLogout={() => {
                vibrate();
                store.clearPortalSession();
                localStorage.removeItem('colmado_current_client_id');
                setCurrentClient(null);
                setClientGastos([]);
                setClientMovimientos([]);
                setClientAutorizados([]);
                setCurrentView('client-login');
                showToast('Sesión Cerrada', '', 'info');
              }}
              onOpenNotificationModal={() => setIsNotificationModalOpen(true)}
              onOpenChangePinModal={() => setIsChangePinModalOpen(true)}
              onOpenAuthModal={(cfg) => setAuthModal(cfg)}
              onOpenDeleteAuthModal={(cfg) => setDeleteAuthModal(cfg)}
              onOpenQrModal={(c) => {
                vibrate(10);
                setActiveQrModalCliente(c);
              }}
              activeReceipt={activeReceipt}
              setActiveReceipt={(m) => setActiveReceipt(m)}
              showToast={showToast}
              vibrate={vibrate}
            />
          </React.Suspense>
        )}
      </div>
    </div>
  );
}
