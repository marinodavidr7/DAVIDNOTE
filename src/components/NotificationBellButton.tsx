import React, { useState, useEffect } from 'react';
import { Bell } from 'lucide-react';
import { notificationService } from '../services/notificationService';

interface NotificationBellButtonProps {
  rol: 'admin' | 'cliente';
  clienteId?: number;
  onClick: () => void;
  className?: string;
}

export const NotificationBellButton: React.FC<NotificationBellButtonProps> = ({
  rol,
  clienteId,
  onClick,
  className = ''
}) => {
  const [unreadCount, setUnreadCount] = useState(0);
  const [hasPermission, setHasPermission] = useState(false);

  useEffect(() => {
    const update = () => {
      setUnreadCount(notificationService.getUnreadCount(rol, clienteId));
      setHasPermission(notificationService.getPermissionStatus() === 'granted');
    };

    update();
    const unsub = notificationService.subscribe(update);
    return () => unsub();
  }, [rol, clienteId]);

  const defaultStyles =
    unreadCount > 0
      ? 'bg-blue-600/15 hover:bg-blue-600/25 text-blue-600 border-blue-500/30'
      : 'bg-blue-50 hover:bg-blue-100 text-blue-700 border-blue-200/80';

  return (
    <button
      type="button"
      onClick={onClick}
      title={unreadCount > 0 ? `${unreadCount} notificaciones pendientes` : 'Centro de notificaciones'}
      aria-label={unreadCount > 0 ? `${unreadCount} notificaciones pendientes` : 'Centro de notificaciones'}
      className={`relative shrink-0 transition flex items-center justify-center cursor-pointer active:scale-95 ${
        className ? className : `p-2.5 rounded-2xl border ${defaultStyles}`
      }`}
    >
      <Bell className="w-5 h-5 shrink-0" />

      {/* Unread Counter Badge */}
      {unreadCount > 0 ? (
        <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-[20px] px-1 bg-red-600 text-white text-[10px] font-black leading-none whitespace-nowrap rounded-full flex items-center justify-center shadow-lg border-2 border-slate-900 animate-pulse">
          {unreadCount > 9 ? '9+' : unreadCount}
        </span>
      ) : !hasPermission ? (
        /* Dot indicating permission can be enabled */
        <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-amber-400 rounded-full border border-slate-900" />
      ) : null}
    </button>
  );
};
