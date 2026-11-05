import React, { useState, useEffect } from 'react';
import {
  Download,
  Smartphone,
  Check,
  Copy,
  ExternalLink,
  X,
  ShieldAlert,
  Sparkles,
  Layers,
  Wifi,
  WifiOff,
  Bell,
  BellRing,
  RefreshCw,
  Activity,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle
} from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface ApkGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ApkGuideModal: React.FC<ApkGuideModalProps> = ({ isOpen, onClose }) => {
  const { isInstallable, install, isInstalled } = usePWAInstall();
  const [copiedUrl, setCopiedUrl] = useState(false);
  const currentUrl = typeof window !== 'undefined' ? window.location.origin : '';

  // Diagnóstico nativo Capacitor y permisos
  const isNative = Capacitor.isNativePlatform();
  const platform = Capacitor.getPlatform();
  const [isOnline, setIsOnline] = useState<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [notifPermission, setNotifPermission] = useState<string>('cargando...');
  const [checkingDiagnostics, setCheckingDiagnostics] = useState(false);

  const checkDiagnostics = async () => {
    setCheckingDiagnostics(true);
    if (typeof navigator !== 'undefined') {
      setIsOnline(navigator.onLine);
    }

    try {
      if (Capacitor.isNativePlatform()) {
        const status = await PushNotifications.checkPermissions();
        setNotifPermission(status.receive || 'desconocido');
      } else if (typeof window !== 'undefined' && 'Notification' in window) {
        setNotifPermission(Notification.permission);
      } else {
        setNotifPermission('no_soportado');
      }
    } catch (e: any) {
      setNotifPermission('error: ' + (e?.message || 'falló'));
    } finally {
      setTimeout(() => setCheckingDiagnostics(false), 300);
    }
  };

  useEffect(() => {
    if (isOpen) {
      checkDiagnostics();
      const handleOnline = () => setIsOnline(true);
      const handleOffline = () => setIsOnline(false);
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
      return () => {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      };
    }
  }, [isOpen]);

  const handleRequestNotification = async () => {
    try {
      if (Capacitor.isNativePlatform()) {
        const res = await PushNotifications.requestPermissions();
        setNotifPermission(res.receive || 'desconocido');
      } else if (typeof window !== 'undefined' && 'Notification' in window) {
        const perm = await Notification.requestPermission();
        setNotifPermission(perm);
      }
    } catch (err: any) {
      console.warn('Error solicitando permisos:', err);
    }
  };

  if (!isOpen) return null;

  const handleCopyUrl = () => {
    navigator.clipboard.writeText(currentUrl);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 my-8">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-700 via-blue-600 to-indigo-700 p-6 text-white relative">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center transition"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-3 mb-2">
            <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center">
              <Smartphone className="w-6 h-6 text-yellow-300" />
            </div>
            <div>
              <h3 className="text-xl font-black">Cómo crear la APK</h3>
              <p className="text-blue-100 text-xs">Instala en Android o compila tu archivo .APK</p>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
          {/* Sección de Depuración y Diagnóstico Nativo */}
          <div className="border border-slate-700 bg-slate-900 text-white rounded-2xl p-4 shadow-md">
            <div className="flex items-center justify-between mb-3 border-b border-slate-800 pb-2.5">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-blue-500/20 text-blue-400 flex items-center justify-center">
                  <Activity className="w-4 h-4 text-blue-400" />
                </div>
                <div>
                  <h4 className="font-bold text-white text-xs sm:text-sm">Diagnóstico y Depuración Nativa</h4>
                  <p className="text-[10px] text-slate-400">Estado de Capacitor, conectividad y permisos</p>
                </div>
              </div>
              <button
                onClick={checkDiagnostics}
                disabled={checkingDiagnostics}
                title="Actualizar estado"
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checkingDiagnostics ? 'animate-spin text-blue-400' : ''}`} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              {/* Entorno Nativo */}
              <div className="bg-slate-800/80 rounded-xl p-2.5 border border-slate-700/60 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-blue-400 shrink-0" />
                  <div>
                    <div className="text-[10px] text-slate-400 font-medium">Entorno de Ejecución</div>
                    <div className="font-bold text-white text-xs capitalize">
                      {isNative ? `Nativo ${platform}` : 'Navegador Web / PWA'}
                    </div>
                  </div>
                </div>
                <span className={`px-2 py-0.5 rounded-md text-[10px] font-black tracking-wide ${
                  isNative
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'bg-slate-700 text-slate-300'
                }`}>
                  {isNative ? 'APK NATIVA' : 'WEB PWA'}
                </span>
              </div>

              {/* Estado de Red */}
              <div className="bg-slate-800/80 rounded-xl p-2.5 border border-slate-700/60 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {isOnline ? (
                    <Wifi className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <WifiOff className="w-4 h-4 text-rose-400 shrink-0" />
                  )}
                  <div>
                    <div className="text-[10px] text-slate-400 font-medium">Permiso y Red</div>
                    <div className="font-bold text-white text-xs">
                      {isOnline ? 'Conexión activa' : 'Sin conexión'}
                    </div>
                  </div>
                </div>
                <span className={`px-2 py-0.5 rounded-md text-[10px] font-black tracking-wide ${
                  isOnline
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                }`}>
                  {isOnline ? 'ONLINE' : 'OFFLINE'}
                </span>
              </div>

              {/* Permiso de Notificaciones */}
              <div className="bg-slate-800/80 rounded-xl p-2.5 border border-slate-700/60 flex items-center justify-between sm:col-span-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Bell className="w-4 h-4 text-amber-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[10px] text-slate-400 font-medium">Permiso de Notificaciones Push</div>
                    <div className="font-bold text-white text-xs flex items-center gap-2 mt-0.5">
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                        notifPermission === 'granted'
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          : notifPermission === 'denied'
                          ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                          : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                      }`}>
                        {notifPermission === 'granted'
                          ? 'Concedido (Granted)'
                          : notifPermission === 'denied'
                          ? 'Denegado (Denied)'
                          : `Pendiente (${notifPermission})`}
                      </span>
                    </div>
                  </div>
                </div>

                {notifPermission !== 'granted' && (
                  <button
                    onClick={handleRequestNotification}
                    className="px-2.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-[11px] font-bold transition flex items-center gap-1 shrink-0 cursor-pointer shadow"
                  >
                    <BellRing className="w-3 h-3" />
                    Solicitar Permiso
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Direct APK Download from MediaFire */}
          <div className="border border-emerald-300 bg-emerald-50/80 rounded-2xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <span className="w-6 h-6 rounded-full bg-emerald-600 text-white text-xs font-bold flex items-center justify-center">★</span>
              <h4 className="font-bold text-slate-900 text-sm">Descarga Directa: Colmapp.apk</h4>
            </div>
            <p className="text-xs text-slate-600 mb-3 leading-relaxed">
              Descarga el archivo instalador oficial <strong>Colmapp.apk</strong> directamente en tu celular Android:
            </p>
            <a
              href="https://www.mediafire.com/file/8vtf8wmbz361r2o/Colmapp.apk/file"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-md transition cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Descargar Colmapp.apk (MediaFire)
            </a>
          </div>

          {/* Method 1: Direct Android Install (WebAPK) */}
          <div className="border border-blue-200 bg-blue-50/60 rounded-2xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <span className="w-6 h-6 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center">1</span>
              <h4 className="font-bold text-slate-900 text-sm">Método Rápido: Instalar directo en Android (WebAPK)</h4>
            </div>
            <p className="text-xs text-slate-600 mb-3 leading-relaxed">
              Android genera automáticamente una <strong>APK nativa</strong> en el teléfono sin necesidad de descargar archivos externos. Funciona con icono propio, pantalla completa y acceso offline.
            </p>
            {isInstallable ? (
              <button
                onClick={install}
                className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-md transition"
              >
                <Download className="w-4 h-4" />
                Instalar ahora en este celular
              </button>
            ) : isInstalled ? (
              <div className="bg-emerald-100 text-emerald-800 text-xs font-semibold px-3 py-2 rounded-xl flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-600" />
                ¡Esta app ya está instalada en tu dispositivo!
              </div>
            ) : (
              <div className="text-xs text-slate-500 bg-white border border-slate-200 rounded-xl p-3">
                👉 En Chrome para Android: Pulsa los <strong>3 puntos (⋮)</strong> en la esquina superior y selecciona <strong>"Instalar aplicación"</strong> o <strong>"Añadir a pantalla de inicio"</strong>.
              </div>
            )}
          </div>

          {/* Method 2: Generate standalone .APK with PWABuilder */}
          <div className="border border-amber-200 bg-amber-50/50 rounded-2xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <span className="w-6 h-6 rounded-full bg-amber-600 text-white text-xs font-bold flex items-center justify-center">2</span>
              <h4 className="font-bold text-slate-900 text-sm">Método Oficial: Descargar archivo .APK listo</h4>
            </div>
            <p className="text-xs text-slate-600 mb-3 leading-relaxed">
              Usa la herramienta oficial gratuita de Microsoft/Google <strong>PWABuilder</strong> para empaquetar esta web en un instalador <strong>.APK</strong> o <strong>.AAB</strong> para Google Play:
            </p>

            <ol className="text-xs text-slate-700 space-y-2 list-decimal list-inside bg-white p-3.5 rounded-xl border border-amber-200/80 mb-3">
              <li>
                Copia la URL de tu aplicación:
                <div className="flex items-center gap-2 mt-1.5 mb-1.5">
                  <input
                    type="text"
                    readOnly
                    value={currentUrl}
                    className="flex-1 bg-slate-100 border border-slate-300 rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-slate-700"
                  />
                  <button
                    onClick={handleCopyUrl}
                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 transition"
                  >
                    {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedUrl ? 'Copiado' : 'Copiar'}
                  </button>
                </div>
              </li>
              <li>Abre <strong>PWABuilder.com</strong> y pega el enlace copiado.</li>
              <li>Haz clic en <strong>"Start"</strong> y luego en <strong>"Package for Android"</strong>.</li>
              <li>¡Listo! Descarga el archivo <strong>.apk</strong> e instálalo en cualquier teléfono Android.</li>
            </ol>

            <a
              href="https://www.pwabuilder.com"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition"
            >
              <ExternalLink className="w-4 h-4" />
              Abrir PWABuilder.com en una nueva pestaña
            </a>
          </div>

          {/* Method 3: Capacitor / Android Studio */}
          <div className="border border-slate-200 bg-slate-50 rounded-2xl p-4 text-xs text-slate-600">
            <div className="flex items-center gap-2 mb-1.5">
              <span className="w-6 h-6 rounded-full bg-slate-700 text-white text-xs font-bold flex items-center justify-center">3</span>
              <h4 className="font-bold text-slate-900 text-sm">Método Desarrollador (Capacitor / Android Studio)</h4>
            </div>
            <p className="leading-relaxed">
              Si prefieres compilar con código nativo en tu computadora:
              <br />
              <code className="bg-slate-200 text-slate-800 px-2 py-0.5 rounded text-[11px] font-mono mt-1 inline-block">
                npx cap init "Colmado DAVID" com.colmado.david
              </code>
              <br />
              <code className="bg-slate-200 text-slate-800 px-2 py-0.5 rounded text-[11px] font-mono mt-1 inline-block">
                npx cap add android && npx cap open android
              </code>
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end">
          <button
            onClick={onClose}
            className="px-6 py-2.5 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-xl text-sm transition"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
