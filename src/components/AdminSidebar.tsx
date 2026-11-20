import React, { useEffect, useState } from 'react';
import {
  ShoppingBag,
  ChevronLeft,
  ChevronRight,
  Home,
  Users,
  Clock,
  PlusCircle,
  ArrowDownLeft,
  UserCheck,
  Tag,
  Store,
  Database,
  FileSpreadsheet,
  BarChart3,
  Shield,
  Bell,
  LogOut,
  MessageSquare,
  Smartphone,
  RefreshCw,
  Zap,
  Mail
} from 'lucide-react';
import { store } from '../services/storeService';
import { notificationService } from '../services/notificationService';
import { isRealtimeConnected } from '../services/supabaseRealtimeService';
import { evaluarRecordatorioQuincenal } from '../services/gmailReportService';
import { DatosColmado, Usuario } from '../types';

export type AdminTab = 'inicio' | 'clientes' | 'historial' | 'auditoria';

export interface AdminSidebarProps {
  isSidebarCollapsed: boolean;
  toggleSidebar: () => void;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  adminTab: AdminTab;
  setAdminTab: (tab: AdminTab) => void;
  currentView: string;
  setCurrentView: (view: any) => void;
  datosColmado: DatosColmado;
  currentAdminUser: Usuario | null;
  onLogout: () => void;
  onOpenColmadoSettings: () => void;
  onOpenSupabaseModal: () => void;
  onOpenSheetsConfig: () => void;
  onOpenApkGuide: () => void;
  onOpenNotificationModal: () => void;
  onOpenProductsModal: () => void;
  onOpenQuincenalEmailModal?: () => void;
  forzarActualizacionYLimpiarCache: () => void;
  vibrate: (ms?: number) => void;
}

export const AdminSidebar: React.FC<AdminSidebarProps> = ({
  isSidebarCollapsed,
  toggleSidebar,
  drawerOpen,
  setDrawerOpen,
  adminTab,
  setAdminTab,
  currentView,
  setCurrentView,
  datosColmado,
  currentAdminUser,
  onLogout,
  onOpenColmadoSettings,
  onOpenSupabaseModal,
  onOpenSheetsConfig,
  onOpenApkGuide,
  onOpenNotificationModal,
  onOpenProductsModal,
  onOpenQuincenalEmailModal,
  forzarActualizacionYLimpiarCache,
  vibrate
}) => {
  const [rtActivo, setRtActivo] = useState<boolean>(() => isRealtimeConnected());
  const [reportePendiente, setReportePendiente] = useState<boolean>(() => evaluarRecordatorioQuincenal().pendiente);

  // Realtime es un snapshot sin eventos; se refresca periódicamente para reflejar la suscripción.
  useEffect(() => {
    const id = window.setInterval(() => {
      setRtActivo(isRealtimeConnected());
    }, 3000);
    const onReporteUpdate = () => setReportePendiente(evaluarRecordatorioQuincenal().pendiente);
    window.addEventListener('colmado_reporte_quincenal_updated', onReporteUpdate);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('colmado_reporte_quincenal_updated', onReporteUpdate);
    };
  }, []);

  return (
    <>
      {/* Sidebar Desktop y Tablet (≥ 1024px) - Retraíble/Expandible */}
      <aside
        className={`hidden lg:flex lg:flex-col bg-slate-900 sticky top-0 h-screen border-r border-slate-800 z-30 shrink-0 select-none overflow-y-auto overflow-x-hidden transition-all duration-300 ease-in-out ${
          isSidebarCollapsed ? 'lg:w-[76px]' : 'lg:w-64'
        }`}
      >
        {/* Sidebar Header */}
        <div
          className={`border-b border-slate-800 transition-all duration-300 ${
            isSidebarCollapsed ? 'p-3 flex flex-col items-center gap-2' : 'p-4 flex items-center justify-between gap-2'
          }`}
        >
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
            onTouchStart={() => {
              vibrate(10);
              setAdminTab('inicio');
              setCurrentView('admin-dashboard');
            }}
            onClick={() => {
              vibrate(10);
              setAdminTab('inicio');
              setCurrentView('admin-dashboard');
            }}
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
            onTouchStart={() => {
              vibrate(10);
              setAdminTab('clientes');
              setCurrentView('admin-dashboard');
            }}
            onClick={() => {
              vibrate(10);
              setAdminTab('clientes');
              setCurrentView('admin-dashboard');
            }}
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
            onTouchStart={() => {
              vibrate(10);
              setAdminTab('historial');
              setCurrentView('admin-dashboard');
            }}
            onClick={() => {
              vibrate(10);
              setAdminTab('historial');
              setCurrentView('admin-dashboard');
            }}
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

          {/* Punto de Venta POS (MDRPost) */}
          <button
            onClick={() => {
              vibrate(10);
              setCurrentView('admin-pos');
            }}
            title="Punto de Venta (Colmapp Post)"
            className={`w-full flex items-center rounded-xl text-xs font-bold transition cursor-pointer ${
              isSidebarCollapsed ? 'justify-center p-2.5' : 'gap-3 px-3.5 py-2'
            } ${
              currentView === 'admin-pos'
                ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md'
                : 'text-amber-300 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Zap className={`w-4 h-4 shrink-0 ${currentView === 'admin-pos' ? 'text-white' : 'text-amber-400 fill-amber-400'}`} />
            {!isSidebarCollapsed && (
              <div className="flex items-center justify-between flex-1 truncate">
                <span className="truncate">Punto de Venta</span>
                <span className="text-[9px] bg-indigo-500/30 text-indigo-300 px-1.5 py-0.2 rounded font-black border border-indigo-400/30">
                  POS
                </span>
              </div>
            )}
          </button>

          {/* Modo Pistola Móvil (Lector Inalámbrico para Smartphone) */}
          <button
            onClick={() => {
              vibrate(10);
              setCurrentView('modo-pistola');
            }}
            title="Modo Pistola Móvil (Escanear códigos con smartphone)"
            className={`w-full flex items-center rounded-xl text-xs font-bold transition cursor-pointer ${
              isSidebarCollapsed ? 'justify-center p-2.5' : 'gap-3 px-3.5 py-2'
            } ${
              currentView === 'modo-pistola'
                ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-md'
                : 'text-amber-200/90 hover:text-white hover:bg-slate-800'
            }`}
          >
            <span className="text-sm">🔫</span>
            {!isSidebarCollapsed && (
              <div className="flex items-center justify-between flex-1 truncate">
                <span className="truncate">Modo Pistola</span>
                <span className="text-[9px] bg-amber-500/30 text-amber-300 px-1.5 py-0.2 rounded font-black border border-amber-400/30">
                  Móvil
                </span>
              </div>
            )}
          </button>

          <button
            onClick={() => {
              vibrate();
              setCurrentView('admin-fiado');
            }}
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
            onClick={() => {
              vibrate();
              setCurrentView('admin-abono');
            }}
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
            onClick={() => {
              vibrate();
              setCurrentView('admin-crear-cliente');
            }}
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
            onClick={() => {
              vibrate();
              setCurrentView('admin-autorizado');
            }}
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
            onClick={() => {
              vibrate();
              onOpenProductsModal();
            }}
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
            onClick={() => {
              vibrate();
              onOpenColmadoSettings();
            }}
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
                onClick={() => {
                  vibrate();
                  onOpenSupabaseModal();
                }}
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
                onClick={() => {
                  vibrate();
                  onOpenSheetsConfig();
                }}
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
            onClick={() => {
              vibrate();
              setCurrentView('admin-usuarios');
            }}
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
            onClick={() => {
              vibrate();
              setCurrentView('admin-analitica');
            }}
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

          {onOpenQuincenalEmailModal && (
            <button
              onClick={() => {
                vibrate();
                onOpenQuincenalEmailModal();
              }}
              title="Reportes por Correo (Gmail)"
              className={`w-full flex items-center rounded-xl text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition cursor-pointer relative ${
                isSidebarCollapsed ? 'justify-center p-2.5' : 'justify-between px-3.5 py-2'
              }`}
            >
              <div className="flex items-center gap-3">
                <Mail className="w-4 h-4 text-sky-400 shrink-0" />
                {!isSidebarCollapsed && <span className="truncate">Reportes por Correo</span>}
              </div>
              {reportePendiente && (
                !isSidebarCollapsed ? (
                  <span className="text-[10px] bg-amber-500 text-slate-950 font-black px-1.5 py-0.5 rounded-full">
                    Corte
                  </span>
                ) : (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-400" />
                )
              )}
            </button>
          )}

          <button
            onClick={() => {
              vibrate();
              setCurrentView('admin-auditoria');
            }}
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
            onClick={() => {
              vibrate();
              onOpenNotificationModal();
            }}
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
        <div
          className={`border-t border-slate-800 bg-slate-950/40 transition-all duration-300 ${
            isSidebarCollapsed ? 'p-2 flex flex-col items-center gap-2' : 'p-4 flex items-center justify-between'
          }`}
        >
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
                onClick={onLogout}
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
                onClick={onLogout}
                className="w-9 h-9 rounded-xl text-slate-400 hover:text-red-400 hover:bg-slate-800 flex items-center justify-center transition cursor-pointer"
                title="Cerrar Sesión"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </aside>

      {/* Drawer Backdrop y Drawer Lateral (solo se renderizan cuando está abierto) */}
      {drawerOpen && (
        <>
          <div onClick={() => setDrawerOpen(false)} className="drawer-backdrop open" />
          <div className="drawer open">
            <div className="header-gradient p-6 pt-[calc(1.5rem+env(safe-area-inset-top))] text-white shrink-0">
              <div className="w-14 h-14 bg-white/20 rounded-2xl flex items-center justify-center mb-3">
                <ShoppingBag className="w-7 h-7 text-yellow-300" />
              </div>
              <h3 className="font-extrabold text-lg">Súper Colmado</h3>
              <p className="text-blue-100 text-xs">{datosColmado.nombre} · Panel de Control</p>
            </div>

            <div className="flex-1 py-3 px-2 overflow-y-auto divide-y divide-slate-100">
              <div className="py-1 space-y-1">
                {/* 1. Inicio */}
                <button
                  type="button"
                  data-nav-tab="inicio"
                  onTouchStart={() => {
                    vibrate(10);
                    setAdminTab('inicio');
                    setCurrentView('admin-dashboard');
                    setDrawerOpen(false);
                  }}
                  onClick={() => {
                    vibrate(10);
                    setAdminTab('inicio');
                    setCurrentView('admin-dashboard');
                    setDrawerOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-bold transition-all duration-150 touch-manipulation cursor-pointer text-left ${
                    currentView === 'admin-dashboard' && adminTab === 'inicio'
                      ? 'bg-blue-50 text-blue-700 border-l-[3.5px] border-blue-600 shadow-xs'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                        currentView === 'admin-dashboard' && adminTab === 'inicio'
                          ? 'bg-blue-600 text-white shadow-xs shadow-blue-500/25'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      <Home className="w-4 h-4" />
                    </div>
                    <span className="truncate text-[13.5px]">Inicio</span>
                  </div>
                </button>

                {/* 2. Clientes */}
                <button
                  type="button"
                  data-nav-tab="clientes"
                  onTouchStart={() => {
                    vibrate(10);
                    setAdminTab('clientes');
                    setCurrentView('admin-dashboard');
                    setDrawerOpen(false);
                  }}
                  onClick={() => {
                    vibrate(10);
                    setAdminTab('clientes');
                    setCurrentView('admin-dashboard');
                    setDrawerOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-bold transition-all duration-150 touch-manipulation cursor-pointer text-left ${
                    currentView === 'admin-dashboard' && adminTab === 'clientes'
                      ? 'bg-blue-50 text-blue-700 border-l-[3.5px] border-blue-600 shadow-xs'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                        currentView === 'admin-dashboard' && adminTab === 'clientes'
                          ? 'bg-blue-600 text-white shadow-xs shadow-blue-500/25'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      <Users className="w-4 h-4" />
                    </div>
                    <span className="truncate text-[13.5px]">Clientes</span>
                  </div>
                </button>

                {/* 3. Historial de Movimientos */}
                <button
                  type="button"
                  data-nav-tab="historial"
                  onTouchStart={() => {
                    vibrate(10);
                    setAdminTab('historial');
                    setCurrentView('admin-dashboard');
                    setDrawerOpen(false);
                  }}
                  onClick={() => {
                    vibrate(10);
                    setAdminTab('historial');
                    setCurrentView('admin-dashboard');
                    setDrawerOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-bold transition-all duration-150 touch-manipulation cursor-pointer text-left ${
                    currentView === 'admin-dashboard' && adminTab === 'historial'
                      ? 'bg-blue-50 text-blue-700 border-l-[3.5px] border-blue-600 shadow-xs'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                        currentView === 'admin-dashboard' && adminTab === 'historial'
                          ? 'bg-blue-600 text-white shadow-xs shadow-blue-500/25'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      <Clock className="w-4 h-4" />
                    </div>
                    <span className="truncate text-[13.5px]">Historial de Movimientos</span>
                  </div>
                </button>

                {/* 4. Punto de Venta POS (MDRPost) */}
                <button
                  type="button"
                  onClick={() => {
                    vibrate(10);
                    setCurrentView('admin-pos');
                    setDrawerOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-bold transition-all duration-150 touch-manipulation cursor-pointer text-left ${
                    currentView === 'admin-pos'
                      ? 'bg-indigo-50 text-indigo-700 border-l-[3.5px] border-indigo-600 shadow-xs'
                      : 'text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                        currentView === 'admin-pos'
                          ? 'bg-indigo-600 text-white shadow-xs shadow-indigo-500/25'
                          : 'bg-amber-100/80 text-amber-600'
                      }`}
                    >
                      <Zap className="w-4 h-4 fill-current" />
                    </div>
                    <span className="truncate text-[13.5px]">Punto de Venta (POS)</span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-[11px] bg-gradient-to-r from-amber-500/10 to-indigo-500/10 text-indigo-700 border border-indigo-200/80 font-black px-2.5 py-1 rounded-full whitespace-nowrap shrink-0 shadow-2xs">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                    Colmapp POS
                  </span>
                </button>

                {/* 4.1 Modo Pistola Móvil */}
                <button
                  type="button"
                  onClick={() => {
                    vibrate(10);
                    setCurrentView('modo-pistola');
                    setDrawerOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-bold transition-all duration-150 touch-manipulation cursor-pointer text-left ${
                    currentView === 'modo-pistola'
                      ? 'bg-amber-50 text-amber-700 border-l-[3.5px] border-amber-500 shadow-xs'
                      : 'text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                        currentView === 'modo-pistola'
                          ? 'bg-amber-500 text-white shadow-xs shadow-amber-500/25'
                          : 'bg-amber-100/80 text-amber-700'
                      }`}
                    >
                      <span className="text-base">🔫</span>
                    </div>
                    <span className="truncate text-[13.5px]">Modo Pistola (Escáner)</span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-[11px] bg-amber-500/10 text-amber-700 border border-amber-200/80 font-black px-2.5 py-1 rounded-full whitespace-nowrap shrink-0 shadow-2xs">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
                    Láser Móvil
                  </span>
                </button>

                {/* 5. Análisis del Negocio */}
                <button
                  type="button"
                  onClick={() => {
                    vibrate(10);
                    setCurrentView('admin-analitica');
                    setDrawerOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-bold transition-all duration-150 touch-manipulation cursor-pointer text-left ${
                    currentView === 'admin-analitica'
                      ? 'bg-emerald-50 text-emerald-700 border-l-[3.5px] border-emerald-600 shadow-xs'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                        currentView === 'admin-analitica'
                          ? 'bg-emerald-600 text-white shadow-xs shadow-emerald-500/25'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      <BarChart3 className="w-4 h-4" />
                    </div>
                    <span className="truncate text-[13.5px]">Análisis del Negocio</span>
                  </div>
                </button>

                {/* 6. Usuarios y Roles */}
                <button
                  type="button"
                  onClick={() => {
                    setCurrentView('admin-usuarios');
                    setDrawerOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-bold transition-all duration-150 touch-manipulation cursor-pointer text-left ${
                    currentView === 'admin-usuarios'
                      ? 'bg-purple-50 text-purple-700 border-l-[3.5px] border-purple-600 shadow-xs'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                        currentView === 'admin-usuarios'
                          ? 'bg-purple-600 text-white shadow-xs shadow-purple-500/25'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      <UserCheck className="w-4 h-4" />
                    </div>
                    <span className="truncate text-[13.5px]">Usuarios y Roles</span>
                  </div>
                  <span className="inline-flex items-center justify-center min-w-[22px] h-[22px] text-[11px] bg-purple-50 text-purple-700 border border-purple-200 font-black px-1.5 rounded-full whitespace-nowrap shrink-0">
                    {store.getUsuarios().length}
                  </span>
                </button>

                {/* 7. Auditoría del Sistema */}
                <button
                  type="button"
                  onClick={() => {
                    setCurrentView('admin-auditoria');
                    setDrawerOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-bold transition-all duration-150 touch-manipulation cursor-pointer text-left ${
                    currentView === 'admin-auditoria'
                      ? 'bg-blue-50 text-blue-700 border-l-[3.5px] border-blue-600 shadow-xs'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                        currentView === 'admin-auditoria'
                          ? 'bg-blue-600 text-white shadow-xs shadow-blue-500/25'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      <Shield className="w-4 h-4" />
                    </div>
                    <span className="truncate text-[13.5px]">Auditoría del Sistema</span>
                  </div>
                </button>

                {/* 8. Datos del Colmado */}
                <button
                  type="button"
                  onClick={() => {
                    onOpenColmadoSettings();
                    setDrawerOpen(false);
                  }}
                  className="w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-bold text-slate-700 hover:bg-slate-50 transition-all duration-150 touch-manipulation cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                      <Store className="w-4 h-4" />
                    </div>
                    <span className="truncate text-[13.5px]">Datos del Colmado</span>
                  </div>
                  <span className="inline-flex items-center text-[11px] bg-blue-50 text-blue-700 border border-blue-200 font-bold px-2.5 py-1 rounded-full whitespace-nowrap shrink-0">
                    Editar
                  </span>
                </button>

                {/* 9. Base de Datos Supabase */}
                {store.isDeveloperSession() && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenSupabaseModal();
                      setDrawerOpen(false);
                    }}
                    className="w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-bold text-slate-700 hover:bg-slate-50 transition-all duration-150 touch-manipulation cursor-pointer text-left"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                        <Database className="w-4 h-4" />
                      </div>
                      <span className="truncate text-[13.5px]">Base de Datos Supabase</span>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-[11px] bg-emerald-50 text-emerald-700 border border-emerald-200 font-extrabold px-2.5 py-1 rounded-full whitespace-nowrap shrink-0 shadow-2xs">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0 animate-pulse" />
                      Conectado
                    </span>
                  </button>
                )}

                {/* 10. Notificaciones Push */}
                <button
                  type="button"
                  onClick={() => {
                    onOpenNotificationModal();
                    setDrawerOpen(false);
                  }}
                  className="w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-bold text-slate-700 hover:bg-slate-50 transition-all duration-150 touch-manipulation cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                      <Bell className="w-4 h-4" />
                    </div>
                    <span className="truncate text-[13.5px]">Notificaciones Push</span>
                  </div>
                  {notificationService.getUnreadCount('admin') > 0 ? (
                    <span className="inline-flex items-center gap-1.5 text-[11px] bg-rose-600 text-white font-black px-2.5 py-1 rounded-full whitespace-nowrap shrink-0 shadow-xs shadow-rose-600/30">
                      <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0 animate-ping" />
                      {notificationService.getUnreadCount('admin')} {notificationService.getUnreadCount('admin') === 1 ? 'nueva' : 'nuevas'}
                    </span>
                  ) : (
                    <span className="inline-flex items-center text-[10px] bg-slate-100 text-slate-500 border border-slate-200 font-bold px-2 py-0.5 rounded-full whitespace-nowrap shrink-0">
                      Activo
                    </span>
                  )}
                </button>

                {/* 11. Reportes Quincenales por Correo (Gmail) */}
                {onOpenQuincenalEmailModal && (
                  <button
                    type="button"
                    onClick={() => {
                      vibrate();
                      onOpenQuincenalEmailModal();
                      setDrawerOpen(false);
                    }}
                    className="w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-bold text-slate-700 hover:bg-slate-50 transition-all duration-150 touch-manipulation cursor-pointer text-left"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                        <Mail className="w-4 h-4" />
                      </div>
                      <span className="truncate text-[13.5px]">Reportes por Correo</span>
                    </div>
                    {reportePendiente ? (
                      <span className="inline-flex items-center text-[10px] bg-amber-100 text-amber-800 border border-amber-200 font-black px-2 py-0.5 rounded-full whitespace-nowrap shrink-0">
                        Corte pendiente
                      </span>
                    ) : (
                      <span className="inline-flex items-center text-[10px] bg-blue-50 text-blue-700 border border-blue-200 font-bold px-2 py-0.5 rounded-full whitespace-nowrap shrink-0">
                        Gmail
                      </span>
                    )}
                  </button>
                )}
              </div>

              {/* Sección Herramientas Desarrollador */}
              <div className="py-2 space-y-1">
                {store.isDeveloperSession() && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onOpenSheetsConfig();
                        setDrawerOpen(false);
                      }}
                      className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-bold text-emerald-700 hover:bg-emerald-50 transition-all duration-150 touch-manipulation cursor-pointer text-left"
                    >
                      <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                        <Database className="w-4 h-4" />
                      </div>
                      <span className="truncate text-[13.5px]">Google Sheets & API</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onOpenApkGuide();
                        setDrawerOpen(false);
                      }}
                      className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-bold text-indigo-700 hover:bg-indigo-50 transition-all duration-150 touch-manipulation cursor-pointer text-left"
                    >
                      <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                        <Smartphone className="w-4 h-4" />
                      </div>
                      <span className="truncate text-[13.5px]">Generar APK Móvil</span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={forzarActualizacionYLimpiarCache}
                  className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-bold text-amber-700 hover:bg-amber-50 transition-all duration-150 touch-manipulation cursor-pointer text-left"
                >
                  <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                    <RefreshCw className="w-4 h-4" />
                  </div>
                  <span className="truncate text-[13.5px]">Forzar Actualización / Caché</span>
                </button>
              </div>
            </div>

            <div className="p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] border-t border-slate-100 space-y-2.5">
              <div
                className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-[11px] font-bold ${
                  rtActivo
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-slate-50 border-slate-200 text-slate-500'
                }`}
                title={rtActivo ? 'Canal de tiempo real activo (cambios en la base de datos)' : 'Tiempo real inactivo: la app usa sondeo de respaldo y reintenta con espera creciente'}
                role="status"
                aria-live="polite"
              >
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    rtActivo ? 'bg-emerald-500' : 'bg-slate-400 animate-pulse'
                  }`}
                />
                <span className="truncate">{rtActivo ? 'Tiempo real activo' : 'Tiempo real inactivo · sondeo cada 15s'}</span>
              </div>
              <button
                onClick={onLogout}
                className="w-full py-3 bg-red-50 hover:bg-red-100 text-red-600 font-bold text-sm rounded-xl flex items-center justify-center gap-2 transition"
              >
                <LogOut className="w-4 h-4" />
                Cerrar Sesión
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );
};
