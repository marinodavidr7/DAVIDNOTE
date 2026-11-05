import React, { useState, useEffect, useMemo, useRef } from 'react';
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
  CheckCircle2,
  Settings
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
  onOpenSettings?: () => void;
}

type FilterKey = 'todas' | 'consumos' | 'abonos' | 'alertas';

const TYPE_ICON: Record<NotificationType, React.ComponentType<{ className?: string }>> = {
  'limite-credito': AlertTriangle,
  'nuevo-registro': UserPlus,
  consumo: ShoppingBag,
  abono: DollarSign,
  sistema: Bell
};

const TYPE_STYLE: Record<
  NotificationType,
  { iconColor: string; iconBg: string; action: string }
> = {
  'limite-credito': {
    iconColor: 'text-red-600',
    iconBg: 'bg-red-50 border-red-100',
    action: 'bg-red-50 text-red-600 border-red-100 hover:bg-red-100'
  },
  'nuevo-registro': {
    iconColor: 'text-indigo-600',
    iconBg: 'bg-indigo-50 border-indigo-100',
    action: 'bg-indigo-50 text-indigo-600 border-indigo-100 hover:bg-indigo-100'
  },
  consumo: {
    iconColor: 'text-amber-600',
    iconBg: 'bg-amber-50 border-amber-100',
    action: 'bg-amber-50 text-amber-700 border-amber-100 hover:bg-amber-100'
  },
  abono: {
    iconColor: 'text-emerald-600',
    iconBg: 'bg-emerald-50 border-emerald-100',
    action: 'bg-emerald-50 text-emerald-700 border-emerald-100 hover:bg-emerald-100'
  },
  sistema: {
    iconColor: 'text-slate-500',
    iconBg: 'bg-slate-100 border-slate-200',
    action: 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
  }
};

const FILTERS: { key: FilterKey; label: string; dot?: string }[] = [
  { key: 'todas', label: 'Todas' },
  { key: 'consumos', label: 'Consumos', dot: 'bg-amber-500' },
  { key: 'abonos', label: 'Abonos', dot: 'bg-emerald-500' },
  { key: 'alertas', label: 'Alertas', dot: 'bg-red-500' }
];

const money = (value: number) =>
  `RD$ ${value.toLocaleString('es-DO', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;

const isAlerta = (tipo: NotificationType) =>
  tipo === 'limite-credito' || tipo === 'nuevo-registro' || tipo === 'sistema';

export const NotificationCenterModal: React.FC<NotificationCenterModalProps> = ({
  isOpen,
  onClose,
  rol,
  clienteId,
  onSelectNotification,
  onOpenSettings
}) => {
  const [notifications, setNotifications] = useState<ColmadoNotification[]>([]);
  const [permission, setPermission] = useState<NotificationPermission>('default');
  const [filter, setFilter] = useState<FilterKey>('todas');
  const [testSuccess, setTestSuccess] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const testTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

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

  useEffect(() => {
    if (!isOpen) return;
    panelRef.current?.focus();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (confirmClear) {
        setConfirmClear(false);
      } else {
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, confirmClear]);

  useEffect(() => {
    if (!isOpen) {
      setTestSuccess(false);
      setConfirmClear(false);
      if (testTimerRef.current) clearTimeout(testTimerRef.current);
    }
  }, [isOpen]);

  useEffect(
    () => () => {
      if (testTimerRef.current) clearTimeout(testTimerRef.current);
    },
    []
  );

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.leida).length,
    [notifications]
  );

  if (!isOpen) return null;

  const matchesFilter = (n: ColmadoNotification, key: FilterKey) => {
    if (key === 'todas') return true;
    if (key === 'consumos') return n.tipo === 'consumo';
    if (key === 'abonos') return n.tipo === 'abono';
    return isAlerta(n.tipo);
  };

  const countForFilter = (key: FilterKey) =>
    notifications.filter((n) => matchesFilter(n, key)).length;

  const filteredList = notifications.filter((n) => matchesFilter(n, filter));

  const handleRequestPermission = async () => {
    const res = await notificationService.requestPermission();
    setPermission(res);
    if (res === 'granted') {
      await notificationService.testNotification(rol);
      setTestSuccess(true);
      if (testTimerRef.current) clearTimeout(testTimerRef.current);
      testTimerRef.current = setTimeout(() => setTestSuccess(false), 4000);
    }
  };

  const handleMarkAllRead = () => {
    notificationService.markAllAsRead(rol, clienteId);
  };

  const handleClear = () => {
    notificationService.clearNotifications(rol, clienteId);
    setConfirmClear(false);
  };

  const handleOpen = (notif: ColmadoNotification) => {
    if (!notif.leida) notificationService.markAsRead(notif.id);
    onSelectNotification?.(notif);
  };

  const handleAction = (notif: ColmadoNotification) => {
    if (!notif.leida) notificationService.markAsRead(notif.id);
    if (onSelectNotification) {
      onSelectNotification(notif);
    } else {
      onOpenSettings?.();
    }
  };

  const actionLabel = (notif: ColmadoNotification) => {
    if (notif.tipo === 'consumo') return rol === 'admin' ? 'Ver cliente' : 'Ver detalle';
    if (notif.tipo === 'abono') return rol === 'admin' ? 'Ver cliente' : 'Ver movimiento';
    if (notif.tipo === 'limite-credito') {
      return rol === 'admin' ? 'Aumentar límite' : 'Ver detalle';
    }
    if (notif.tipo === 'nuevo-registro') return 'Ver cliente';
    return 'Ver detalle';
  };

  const cleanTitle = (titulo: string) => titulo.replace(/^[^A-Za-zÁÉÍÓÚÑáéíóúñ0-9]+/, '').trim();

  const formatFechaRelativa = (isoString: string) => {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return '';
    const diffMs = Date.now() - date.getTime();
    const diffSecs = Math.floor(diffMs / 1000);
    const diffMins = Math.floor(diffSecs / 60);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffSecs < 60) return 'Ahora';
    if (diffMins < 60) return `Hace ${diffMins} min`;
    if (diffHours < 24) return `Hace ${diffHours} h`;
    if (diffDays === 1) return 'Ayer';
    return date.toLocaleDateString('es-DO', { day: 'numeric', month: 'short' });
  };

  const groupLabelFor = (isoString: string) => {
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return 'Anteriores';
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
  };

  const groupedList = ['Hoy', 'Ayer', 'Esta semana', 'Anteriores']
    .map((label) => ({
      label,
      items: filteredList.filter((n) => groupLabelFor(n.fechaHora) === label)
    }))
    .filter((g) => g.items.length > 0);

  const emptyCopy: Record<FilterKey, string> = {
    todas: 'Aquí verás las alertas de nuevos fiados, abonos y límites alcanzados.',
    consumos: 'No hay consumos registrados todavía.',
    abonos: 'Aún no se han registrado abonos.',
    alertas: 'No tienes alertas pendientes.'
  };

  const pushSupported = notificationService.isPushSupported();
  const pushActive = pushSupported && permission === 'granted';
  const pushDenied = pushSupported && permission === 'denied';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Centro de Notificaciones"
        onClick={(e) => e.stopPropagation()}
        className="relative bg-slate-50 w-full focus:outline-none sm:max-w-md lg:max-w-lg rounded-t-[28px] sm:rounded-3xl shadow-2xl shadow-slate-950/20 border border-slate-200/70 max-h-[92vh] sm:max-h-[85vh] flex flex-col overflow-hidden animate-in slide-in-from-bottom lg:zoom-in-95 duration-200"
      >
        <div className="sm:hidden pt-2.5 flex justify-center bg-white">
          <span className="w-10 h-1.5 rounded-full bg-slate-200" />
        </div>

        <header className="px-4 sm:px-5 pt-3 sm:pt-5 pb-3.5 flex items-start justify-between gap-3 bg-white border-b border-slate-100">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-500 to-indigo-700 flex items-center justify-center text-white shadow-lg shadow-indigo-500/25 shrink-0">
              <BellRing className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                  Notificaciones
                </h3>
                {unreadCount > 0 && (
                  <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-indigo-600 text-white tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 font-medium mt-0.5">
                {rol === 'admin' ? 'Fiados, abonos y alertas del colmado' : 'Fiados, abonos y alertas de tu cuenta'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => (onOpenSettings ? onOpenSettings() : onClose())}
              title="Ajustes de Notificaciones"
              className="px-2.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 flex items-center gap-1 text-xs font-bold transition active:scale-95 cursor-pointer border border-indigo-200/60"
            >
              <Settings className="w-3.5 h-3.5 text-indigo-600" />
              <span className="hidden sm:inline">Ajustes</span>
            </button>
            <button
              onClick={onClose}
              aria-label="Cerrar"
              className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center transition active:scale-95 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        <div className="bg-white px-4 sm:px-5 pt-3">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {FILTERS.map((f) => {
              const active = filter === f.key;
              return (
                <button
                  key={f.key}
                  onClick={() => setFilter(f.key)}
                  aria-pressed={active}
                  className={`shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold border transition ${
                    active
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm shadow-indigo-500/25'
                      : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {f.dot && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${f.dot} ${
                        active ? 'ring-2 ring-white/30' : ''
                      }`}
                    />
                  )}
                  {f.label}
                  <span
                    className={`tabular-nums ${active ? 'text-white/70' : 'text-slate-400'}`}
                  >
                    {countForFilter(f.key)}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 py-2">
            <button
              onClick={handleMarkAllRead}
              disabled={unreadCount === 0}
              className="flex items-center gap-1.5 text-[11px] font-semibold text-indigo-600 disabled:text-slate-300 transition active:scale-95 py-1"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              Marcar todas como leídas
            </button>
            {notifications.length > 0 && (
              <button
                onClick={() => setConfirmClear(true)}
                aria-label="Vaciar notificaciones"
                className="w-8 h-8 rounded-lg text-slate-300 hover:text-red-600 hover:bg-red-50 flex items-center justify-center transition active:scale-95"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>

          {testSuccess && (
            <div className="mb-2 text-[11px] text-emerald-600 font-semibold flex items-center gap-1.5 animate-in fade-in">
              <CheckCircle2 className="w-3.5 h-3.5" />
              ¡Notificación de prueba enviada!
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-3 sm:px-4 pb-4 pt-1 space-y-4 min-h-[220px]">
          {groupedList.length === 0 ? (
            <div className="py-14 px-5 text-center">
              <div className="w-16 h-16 rounded-3xl bg-white border border-slate-200 shadow-sm flex items-center justify-center text-emerald-500 mx-auto mb-4">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <p className="text-sm font-bold text-slate-800">Todo en orden</p>
              <p className="text-xs text-slate-400 mt-1.5 max-w-[17rem] mx-auto leading-relaxed">
                {emptyCopy[filter]}
              </p>
            </div>
          ) : (
            groupedList.map((group) => (
              <section key={group.label} className="space-y-2">
                <h4 className="sticky top-0 z-[1] text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400 bg-slate-50/95 backdrop-blur px-1 py-1">
                  {group.label}
                </h4>
                <div className="space-y-2">
                  {group.items.map((notif) => {
                    const style = TYPE_STYLE[notif.tipo] ?? TYPE_STYLE.sistema;
                    const Icon = TYPE_ICON[notif.tipo] ?? Bell;
                    const saldoRaw = Number(notif.data?.saldo);
                    const limiteRaw = Number(notif.data?.limite);
                    const saldo = Number.isFinite(saldoRaw) ? saldoRaw : 0;
                    const limite = Number.isFinite(limiteRaw) ? limiteRaw : 0;
                    const pct =
                      notif.tipo === 'limite-credito' && limite > 0
                        ? Math.min(100, Math.round((saldo / limite) * 100))
                        : 0;
                    const titulo =
                      notif.tipo === 'nuevo-registro' && notif.clienteNombre
                        ? cleanTitle(notif.titulo) || notif.clienteNombre
                        : notif.clienteNombre || cleanTitle(notif.titulo);
                    const montoTarjeta =
                      notif.monto !== undefined &&
                      notif.monto > 0 &&
                      !(notif.tipo === 'limite-credito' && limite > 0)
                        ? notif.monto
                        : null;

                    return (
                      <div
                        key={notif.id}
                        className={`rounded-2xl border p-3.5 transition ${
                          notif.leida
                            ? 'bg-white border-slate-200/80'
                            : 'bg-indigo-50/50 border-indigo-100 shadow-sm shadow-indigo-500/5'
                        }`}
                      >
                        <button
                          onClick={() => handleOpen(notif)}
                          className="w-full text-left flex items-start gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 rounded-xl"
                        >
                          <span
                            className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${style.iconBg}`}
                          >
                            <Icon className={`w-5 h-5 ${style.iconColor}`} />
                          </span>

                          <span className="flex-1 min-w-0">
                            <span className="flex items-start justify-between gap-2">
                              <span className="flex items-center gap-1.5 min-w-0">
                                {!notif.leida && (
                                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0" />
                                )}
                                <span className="font-bold text-[13px] text-slate-900 leading-snug truncate">
                                  {titulo}
                                </span>
                              </span>
                              <span className="text-[10px] text-slate-400 font-semibold shrink-0 mt-0.5 tabular-nums">
                                {formatFechaRelativa(notif.fechaHora)}
                              </span>
                            </span>

                            <span className="block text-[11.5px] text-slate-500 leading-relaxed mt-1 line-clamp-2">
                              {notif.cuerpo}
                            </span>

                            {notif.tipo === 'limite-credito' && limite > 0 && (
                              <span className="block mt-2">
                                <span className="block h-1.5 rounded-full bg-slate-100 overflow-hidden">
                                  <span
                                    className={`block h-full rounded-full ${
                                      pct >= 100 ? 'bg-red-500' : 'bg-amber-400'
                                    }`}
                                    style={{ width: `${pct}%` }}
                                  />
                                </span>
                                <span className="block mt-1 text-[10px] font-semibold text-slate-400 tabular-nums">
                                  {money(saldo)} / {money(limite)}
                                </span>
                              </span>
                            )}
                          </span>
                        </button>

                        <div className="mt-2.5 pl-13 flex items-center justify-between gap-2">
                          <span
                            className={`text-[12px] font-bold tabular-nums ${
                              notif.tipo === 'abono'
                                ? 'text-emerald-600'
                                : notif.tipo === 'limite-credito'
                                  ? 'text-red-600'
                                  : 'text-slate-700'
                            }`}
                          >
                            {montoTarjeta !== null
                              ? `${notif.tipo === 'abono' ? '+' : ''}${money(montoTarjeta)}`
                              : ''}
                          </span>
                          <button
                            onClick={() => handleAction(notif)}
                            className={`px-3 py-1.5 rounded-lg text-[10.5px] font-bold border transition active:scale-95 ${style.action}`}
                          >
                            {actionLabel(notif)}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))
          )}
        </div>

        <footer className="px-4 sm:px-5 py-3 bg-white border-t border-slate-100 flex items-center justify-between gap-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="relative flex h-2 w-2 shrink-0">
              {pushActive && (
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              )}
              <span
                className={`relative inline-flex rounded-full h-2 w-2 ${
                  pushActive ? 'bg-emerald-500' : pushDenied ? 'bg-red-400' : 'bg-slate-300'
                }`}
              />
            </span>
            <span
              className={`text-[11px] font-semibold truncate ${
                pushActive ? 'text-slate-600' : pushDenied ? 'text-red-500' : 'text-slate-400'
              }`}
            >
              {!pushSupported
                ? 'Push no disponible en este dispositivo'
                : pushActive
                  ? 'Notificaciones Push activas'
                  : pushDenied
                    ? 'Notificaciones Push bloqueadas'
                    : 'Notificaciones Push desactivadas'}
            </span>
          </div>

          {pushSupported &&
            (pushActive || pushDenied ? (
              <button
                onClick={() => (onOpenSettings ? onOpenSettings() : onClose())}
                className="flex items-center gap-1 shrink-0 text-[11px] font-bold text-slate-500 hover:text-slate-800 transition active:scale-95"
              >
                <Settings className="w-3.5 h-3.5" />
                Ajustes
              </button>
            ) : (
              <button
                onClick={handleRequestPermission}
                className="shrink-0 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[11px] rounded-xl shadow-sm shadow-indigo-500/25 transition active:scale-95"
              >
                Activar
              </button>
            )          )}
        </footer>

        {confirmClear && (
          <div
            className="absolute inset-0 z-20 bg-slate-950/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-4 animate-in fade-in duration-150"
            onClick={() => setConfirmClear(false)}
          >
            <div
              role="alertdialog"
              aria-labelledby="confirm-clear-title"
              aria-describedby="confirm-clear-desc"
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:max-w-xs bg-white rounded-2xl p-4 shadow-2xl border border-slate-200 animate-in slide-in-from-bottom-2 sm:zoom-in-95 duration-150"
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-red-50 border border-red-100 text-red-600 flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h4 id="confirm-clear-title" className="text-sm font-bold text-slate-900">
                    ¿Vaciar el historial?
                  </h4>
                  <p
                    id="confirm-clear-desc"
                    className="text-[11.5px] text-slate-500 leading-relaxed mt-1"
                  >
                    Se borrarán las notificaciones de este dispositivo. No se puede deshacer.
                  </p>
                </div>
              </div>
              <div className="mt-4 flex items-center justify-end gap-2">
                <button
                  autoFocus
                  onClick={() => setConfirmClear(false)}
                  className="px-3.5 py-2 rounded-xl text-[11.5px] font-bold text-slate-500 hover:bg-slate-100 transition active:scale-95"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleClear}
                  className="px-3.5 py-2 rounded-xl text-[11.5px] font-bold bg-red-600 hover:bg-red-500 text-white shadow-sm shadow-red-500/25 transition active:scale-95"
                >
                  Sí, vaciar
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
