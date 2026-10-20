import React, { useState, useEffect } from 'react';
import {
  Bell,
  BellRing,
  X,
  CheckCheck,
  Trash2,
  AlertTriangle,
  UserPlus,
  ShoppingBag,
  DollarSign,
  Inbox,
  CheckCircle2,
  ShieldCheck,
  ShieldAlert,
  Smartphone
} from 'lucide-react';
import {
  notificationService,
  ColmadoNotification,
  NotificationType
} from '../services/notificationService';

interface NotificationCenterModalProps {
  isOpen: boolean;
  onClose: () => void;
  rol: 'admin' | 'cliente';
  clienteId?: number;
  onSelectNotification?: (notification: ColmadoNotification) => void;
}

type FilterKey = 'todos' | 'limite' | 'registro' | 'consumo' | 'abono';

const TYPE_ICON: Record<NotificationType, React.ComponentType<{ className?: string }>> = {
  'limite-credito': AlertTriangle,
  'nuevo-registro': UserPlus,
  consumo: ShoppingBag,
  abono: DollarSign,
  sistema: Bell
};

const TYPE_META: Record<
  NotificationType,
  { label: string; iconColor: string; iconBg: string; badge: string }
> = {
  'limite-credito': {
    label: 'Límite de Crédito',
    iconColor: 'text-red-600',
    iconBg: 'bg-red-50 border-red-100',
    badge: 'bg-red-50 text-red-600 border-red-100'
  },
  'nuevo-registro': {
    label: 'Nuevo Registro',
    iconColor: 'text-blue-600',
    iconBg: 'bg-blue-50 border-blue-100',
    badge: 'bg-blue-50 text-blue-600 border-blue-100'
  },
  consumo: {
    label: 'Consumo',
    iconColor: 'text-amber-600',
    iconBg: 'bg-amber-50 border-amber-100',
    badge: 'bg-amber-50 text-amber-600 border-amber-100'
  },
  abono: {
    label: 'Abono',
    iconColor: 'text-emerald-600',
    iconBg: 'bg-emerald-50 border-emerald-100',
    badge: 'bg-emerald-50 text-emerald-600 border-emerald-100'
  },
  sistema: {
    label: 'Sistema',
    iconColor: 'text-slate-600',
    iconBg: 'bg-slate-100 border-slate-200',
    badge: 'bg-slate-100 text-slate-600 border-slate-200'
  }
};

const FILTERS: { key: FilterKey; label: string; dot?: string }[] = [
  { key: 'todos', label: 'Todas' },
  { key: 'limite', label: 'Límites', dot: 'bg-red-500' },
  { key: 'registro', label: 'Registros', dot: 'bg-blue-500' },
  { key: 'consumo', label: 'Consumos', dot: 'bg-amber-500' },
  { key: 'abono', label: 'Abonos', dot: 'bg-emerald-500' }
];

export const NotificationCenterModal: React.FC<NotificationCenterModalProps> = ({
  isOpen,
  onClose,
  rol,
  clienteId,
  onSelectNotification
}) => {
  const [notifications, setNotifications] = useState<ColmadoNotification[]>([]);
  const [permission, setPermission] = useState<NotificationPermission>('default');
  const [filter, setFilter] = useState<FilterKey>('todos');
  const [testSuccess, setTestSuccess] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    const updateState = () => {
      setNotifications(notificationService.getNotifications(rol, clienteId));
      setPermission(notificationService.getPermissionStatus());
    };

    updateState();
    const unsubscribe = notificationService.subscribe(updateState);
    return () => unsubscribe();
  }, [isOpen, rol, clienteId]);

  if (!isOpen) return null;

  const handleRequestPermission = async () => {
    const res = await notificationService.requestPermission();
    setPermission(res);
    if (res === 'granted') {
      await notificationService.testNotification(rol);
      setTestSuccess(true);
      setTimeout(() => setTestSuccess(false), 4000);
    }
  };

  const handleMarkAllRead = () => {
    notificationService.markAllAsRead(rol, clienteId);
  };

  const handleClear = () => {
    if (window.confirm('¿Deseas vaciar el historial de notificaciones?')) {
      notificationService.clearNotifications();
    }
  };

  const handleItemClick = (notif: ColmadoNotification) => {
    notificationService.markAsRead(notif.id);
    if (onSelectNotification) {
      onSelectNotification(notif);
    }
  };

  const matchesFilter = (n: ColmadoNotification, key: FilterKey) => {
    if (key === 'todos') return true;
    if (key === 'limite') return n.tipo === 'limite-credito';
    if (key === 'registro') return n.tipo === 'nuevo-registro';
    if (key === 'consumo') return n.tipo === 'consumo';
    if (key === 'abono') return n.tipo === 'abono';
    return true;
  };

  const countForFilter = (key: FilterKey) =>
    notifications.filter((n) => matchesFilter(n, key)).length;

  const filteredList = notifications.filter((n) => matchesFilter(n, filter));

  const formatFechaRelativa = (isoString: string) => {
    try {
      const date = new Date(isoString);
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffSecs = Math.floor(diffMs / 1000);
      const diffMins = Math.floor(diffSecs / 60);
      const diffHours = Math.floor(diffMins / 60);
      const diffDays = Math.floor(diffHours / 24);

      if (diffSecs < 60) return 'Ahora';
      if (diffMins < 60) return `Hace ${diffMins} min`;
      if (diffHours < 24) return `Hace ${diffHours} h`;
      if (diffDays === 1) return 'Ayer';
      return date.toLocaleDateString('es-DO', { day: 'numeric', month: 'short' });
    } catch {
      return '';
    }
  };

  const groupLabelFor = (isoString: string) => {
    try {
      const d = new Date(isoString);
      const now = new Date();
      const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const startYesterday = new Date(startToday);
      startYesterday.setDate(startToday.getDate() - 1);
      const startWeek = new Date(startToday);
      startWeek.setDate(startToday.getDate() - 6);
      if (d >= startToday) return 'Hoy';
      if (d >= startYesterday) return 'Ayer';
      if (d >= startWeek) return 'Esta semana';
      return 'Anteriores';
    } catch {
      return 'Anteriores';
    }
  };

  const groupOrder = ['Hoy', 'Ayer', 'Esta semana', 'Anteriores'];
  const groupedList: { label: string; items: ColmadoNotification[] }[] = groupOrder
    .map((label) => ({ label, items: filteredList.filter((n) => groupLabelFor(n.fechaHora) === label) }))
    .filter((g) => g.items.length > 0);

  const unreadCount = notifications.filter((n) => !n.leida).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-sm sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Centro de Notificaciones"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white w-full sm:max-w-md lg:max-w-lg rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200/80 max-h-[92vh] sm:max-h-[85vh] flex flex-col overflow-hidden animate-in slide-in-from-bottom lg:zoom-in-95 duration-200"
      >
        {/* Handle (solo móvil) */}
        <div className="sm:hidden pt-2.5 flex justify-center">
          <span className="w-10 h-1.5 rounded-full bg-slate-200" />
        </div>

        {/* Header */}
        <header className="px-4 sm:px-5 pt-2.5 sm:pt-5 pb-3.5 flex items-start justify-between gap-3 border-b border-slate-100">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-blue-500/25 shrink-0">
              <BellRing className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
                  Notificaciones
                </h3>
                {unreadCount > 0 && (
                  <span className="px-2 py-0.5 text-[10px] font-black rounded-full bg-blue-600 text-white">
                    {unreadCount} nuevas
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 font-medium mt-0.5">
                Fiados, abonos y avisos de tu cuenta
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Cerrar"
            className="w-9 h-9 shrink-0 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center transition active:scale-95"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Estado del permiso del navegador */}
        <div className="px-4 sm:px-5 pt-3">
          {permission === 'granted' ? (
            <div className="flex items-center gap-2.5 p-3 rounded-2xl bg-emerald-50 border border-emerald-100">
              <ShieldCheck className="w-4.5 h-4.5 text-emerald-600 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-xs font-bold text-emerald-700">Push activas en tu dispositivo</div>
                <div className="text-[11px] text-emerald-600/80">Recibirás avisos de cada operación</div>
              </div>
              <span className="px-2 py-0.5 text-[10px] font-black rounded-full bg-emerald-600 text-white shrink-0">
                Activo
              </span>
            </div>
          ) : permission === 'denied' ? (
            <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-amber-50 border border-amber-100">
              <ShieldAlert className="w-4.5 h-4.5 text-amber-600 shrink-0 mt-0.5" />
              <p className="text-[11px] text-amber-700 leading-relaxed">
                <span className="font-bold text-amber-800">Notificaciones bloqueadas. </span>
                Permítelas en el candado o configuración del navegador para recibir avisos.
              </p>
            </div>
          ) : (
            <div className="flex items-center gap-3 p-3 rounded-2xl bg-blue-50 border border-blue-100">
              <Smartphone className="w-5 h-5 text-blue-600 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-xs font-bold text-blue-800">Activa los avisos push</div>
                <div className="text-[11px] text-blue-500/90">Alertas al instante en tu teléfono</div>
              </div>
              <button
                onClick={handleRequestPermission}
                className="shrink-0 px-3.5 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl shadow-sm shadow-blue-500/25 transition active:scale-95"
              >
                Permitir
              </button>
            </div>
          )}

          {testSuccess && (
            <div className="mt-2 text-[11px] text-emerald-600 font-semibold flex items-center gap-1.5 animate-in fade-in">
              <CheckCircle2 className="w-3.5 h-3.5" />
              ¡Notificación de prueba enviada!
            </div>
          )}
        </div>

        {/* Filtros + acciones */}
        <div className="px-4 sm:px-5 pt-3 pb-1 flex items-center gap-2">
          <div className="flex-1 flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
            {FILTERS.map((f) => {
              const active = filter === f.key;
              const count = countForFilter(f.key);
              return (
                <button
                  key={f.key}
                  onClick={() => setFilter(f.key)}
                  className={`shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                    active
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {f.dot && <span className={`w-1.5 h-1.5 rounded-full ${f.dot}`} />}
                  {f.label}
                  <span className={`${active ? 'text-white/70' : 'text-slate-400'}`}>{count}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1 shrink-0 border-l border-slate-100 pl-2">
            {unreadCount > 0 && (
              <button
                onClick={handleMarkAllRead}
                title="Marcar todas como leídas"
                aria-label="Marcar todas como leídas"
                className="w-9 h-9 rounded-xl text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 flex items-center justify-center transition active:scale-95"
              >
                <CheckCheck className="w-4 h-4" />
              </button>
            )}
            {notifications.length > 0 && (
              <button
                onClick={handleClear}
                title="Vaciar notificaciones"
                aria-label="Vaciar notificaciones"
                className="w-9 h-9 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center transition active:scale-95"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Lista */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-3 sm:px-4 py-3 space-y-4 min-h-[220px]">
          {filteredList.length === 0 ? (
            <div className="py-14 px-4 text-center">
              <div className="w-16 h-16 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-center text-slate-300 mx-auto mb-3.5">
                <Inbox className="w-7 h-7" />
              </div>
              <p className="text-sm font-bold text-slate-700">Todo en orden</p>
              <p className="text-xs text-slate-400 mt-1 max-w-[16rem] mx-auto leading-relaxed">
                Aquí verás las alertas de nuevos fiados, abonos y límites alcanzados.
              </p>
            </div>
          ) : (
            groupedList.map((group) => (
              <section key={group.label} className="space-y-2">
                <h4 className="sticky top-0 z-[1] text-[10px] font-black uppercase tracking-widest text-slate-400 bg-white/95 backdrop-blur px-1 py-1">
                  {group.label}
                </h4>
                <div className="space-y-1.5">
                  {group.items.map((notif) => {
                    const meta = TYPE_META[notif.tipo] ?? TYPE_META.sistema;
                    const Icon = TYPE_ICON[notif.tipo] ?? Bell;
                    return (
                      <div
                        key={notif.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => handleItemClick(notif)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleItemClick(notif);
                          }
                        }}
                        className={`group text-left p-3 rounded-2xl border transition cursor-pointer flex items-start gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40 ${
                          notif.leida
                            ? 'bg-white border-slate-100 hover:bg-slate-50'
                            : 'bg-blue-50/60 border-blue-100 hover:bg-blue-50'
                        }`}
                      >
                        <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${meta.iconBg}`}>
                          <Icon className={`w-5 h-5 ${meta.iconColor}`} />
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-bold text-sm text-slate-800 leading-snug flex items-start gap-1.5 min-w-0">
                              {!notif.leida && (
                                <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0 mt-1.5" />
                              )}
                              <span className="truncate">{notif.titulo}</span>
                            </span>
                            <span className="text-[10px] text-slate-400 font-semibold shrink-0 mt-0.5">
                              {formatFechaRelativa(notif.fechaHora)}
                            </span>
                          </div>

                          <p className="text-xs text-slate-500 leading-relaxed mt-0.5 line-clamp-2">
                            {notif.cuerpo}
                          </p>

                          <div className="mt-2 flex items-center gap-2 flex-wrap">
                            <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full border ${meta.badge}`}>
                              {meta.label}
                            </span>
                            {notif.monto !== undefined && notif.monto > 0 && (
                              <span className="text-[11px] font-black text-slate-700">
                                RD$ {notif.monto.toLocaleString('es-DO', { minimumFractionDigits: 2 })}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))
          )}
        </div>

        {/* Footer */}
        <footer className="px-4 py-3 border-t border-slate-100 bg-slate-50/80 flex items-center justify-between gap-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          <span className="flex items-center gap-1.5 text-[11px] text-slate-400 font-medium min-w-0">
            <Smartphone className="w-3.5 h-3.5 text-blue-500 shrink-0" />
            <span className="truncate">Sincronizado con tu dispositivo</span>
          </span>
          <button
            onClick={onClose}
            className="shrink-0 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold text-xs transition active:scale-95"
          >
            Listo
          </button>
        </footer>
      </div>
    </div>
  );
};
