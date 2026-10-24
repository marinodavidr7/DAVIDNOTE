import React, { useState, useEffect } from 'react';
import { Bell, X, CheckCircle2, Shield } from 'lucide-react';
import { notificationService } from '../services/notificationService';

interface NotificationPermissionBannerProps {
  rol: 'admin' | 'cliente';
  onActivated?: () => void;
}

export const NotificationPermissionBanner: React.FC<NotificationPermissionBannerProps> = ({
  rol,
  onActivated
}) => {
  const [show, setShow] = useState(false);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    // Si el usuario ya activó las notificaciones en la app o las descartó, no volver a mostrar
    try {
      const alreadyActivated =
        localStorage.getItem('colmado_notif_user_enabled') === 'true' ||
        localStorage.getItem(`colmado_notif_activated_${rol}`) === 'true';

      if (alreadyActivated) {
        setShow(false);
        return;
      }

      const dismissed = localStorage.getItem(`colmado_notif_banner_dismissed_${rol}`) === 'true';
      if (dismissed) {
        setShow(false);
        return;
      }
    } catch {
      // Ignorar fallos de localStorage si estuvieran bloqueados
    }

    // Verificar si el dispositivo soporta notificaciones
    if (!notificationService.isPushSupported()) {
      setShow(false);
      return;
    }

    const perm = notificationService.getPermissionStatus();
    // Solo mostrar si el permiso aún no se ha solicitado ('default')
    if (perm === 'default') {
      setShow(true);
    } else {
      setShow(false);
    }
  }, [rol]);

  if (!show) return null;

  const handleEnable = async () => {
    // Guardar inmediatamente en localStorage para que persista al cerrar y abrir la APK
    try {
      localStorage.setItem('colmado_notif_user_enabled', 'true');
      localStorage.setItem(`colmado_notif_activated_${rol}`, 'true');
      localStorage.setItem(`colmado_notif_banner_dismissed_${rol}`, 'true');
    } catch {}

    const res = await notificationService.requestPermission();
    if (res === 'granted' || res === 'default') {
      setSuccess(true);
      if (onActivated) onActivated();
      setTimeout(() => {
        setShow(false);
      }, 2000);
    } else {
      setShow(false);
    }
  };

  const handleDismiss = () => {
    try {
      localStorage.setItem(`colmado_notif_banner_dismissed_${rol}`, 'true');
    } catch {}
    setShow(false);
  };

  return (
    <div className="mb-4 p-3.5 sm:p-4 rounded-none lg:rounded-2xl bg-gradient-to-r from-blue-950/80 via-slate-900 to-indigo-950/80 border border-blue-500/30 shadow-lg relative overflow-hidden animate-in fade-in slide-in-from-top-2 duration-300">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-start lg:items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-blue-600/30 border border-blue-500/40 flex items-center justify-center text-blue-400 shrink-0">
            <Bell className="w-5 h-5 animate-bounce" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-bold text-white">
                {rol === 'admin'
                  ? 'Activar Notificaciones del Colmado'
                  : 'Recibe Alertas de tus Consumos al Instante'}
              </span>
              <span className="shrink-0 whitespace-nowrap px-2 py-0.5 text-[10px] font-bold rounded-full bg-blue-600/30 text-blue-300 border border-blue-500/30">
                Alertas en Vivo
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
              {rol === 'admin'
                ? 'Recibe alertas instantáneas en tu dispositivo sobre nuevos clientes registrados, límites de crédito alcanzados y fiados.'
                : 'Te avisaremos en tu teléfono cada vez que se anote un fiado o se registre un abono en tu cuenta.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-end lg:self-auto">
          <button
            onClick={handleEnable}
            className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs rounded-xl shadow-md transition flex items-center gap-1.5 cursor-pointer active:scale-95"
          >
            <Shield className="w-3.5 h-3.5" />
            Activar
          </button>
          <button
            onClick={handleDismiss}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition cursor-pointer"
            title="Descartar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {success && (
        <div className="mt-2.5 pt-2 border-t border-blue-500/20 text-xs text-emerald-400 flex items-center gap-1.5 font-medium">
          <CheckCircle2 className="w-4 h-4" />
          ¡Notificaciones activadas! Te avisaremos de cada movimiento.
        </div>
      )}
    </div>
  );
};
