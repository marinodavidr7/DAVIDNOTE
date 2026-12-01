// src/services/notificationService.ts
// Servicio de Notificaciones Push con Service Worker y registro local para Súper Colmado DAVID
import { Capacitor } from '@capacitor/core';
import { broadcastNotificacionCliente } from './supabaseRealtimeService';

export type NotificationType = 'nuevo-registro' | 'limite-credito' | 'consumo' | 'abono' | 'sistema';

export interface NotificationPreferences {
  recibirAlertasConsumo: boolean;   // Alertas y notificaciones de consumos / fiados
  recibirAlertasAbono: boolean;     // Alertas y notificaciones de abonos / pagos
  recibirAlertasLimite: boolean;    // Alertas de límite de crédito
  recibirAlertasClientes: boolean;  // Nuevos clientes y autorizados
  sonidoAlerta: boolean;            // Tono sonoro (chime)
  vibracionAlerta: boolean;         // Vibración háptica en móvil
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  recibirAlertasConsumo: true,
  recibirAlertasAbono: true,
  recibirAlertasLimite: true,
  recibirAlertasClientes: true,
  sonidoAlerta: true,
  vibracionAlerta: true
};

export interface ColmadoNotification {
  id: string;
  tipo: NotificationType;
  titulo: string;
  cuerpo: string;
  fechaHora: string;
  leida: boolean;
  targetRol: 'admin' | 'cliente' | 'todos';
  clienteId?: number;
  clienteNombre?: string;
  monto?: number;
  url?: string;
  data?: Record<string, any>;
}

const STORAGE_KEY = 'colmado_notifications_history';
const PREFS_STORAGE_KEY = 'colmado_notif_preferences';
const DEDUP_STORAGE_KEY = 'colmado_notif_dedup_v1';

class NotificationService {
  private notifications: ColmadoNotification[] = [];
  private preferences: NotificationPreferences = { ...DEFAULT_NOTIFICATION_PREFERENCES };
  private listeners: Set<() => void> = new Set();
  private audioCtx: AudioContext | null = null;
  private recentNotificationKeys: Map<string, number> = new Map();

  private getMovStorageKey(scope: 'admin' | 'cliente', clienteId?: number): string {
    return scope === 'admin'
      ? 'colmado_notified_movs_admin'
      : `colmado_notified_movs_cli_${Number(clienteId || 0)}`;
  }

  public hasInitializedMovs(scope: 'admin' | 'cliente', clienteId?: number): boolean {
    try {
      if (typeof localStorage === 'undefined') return false;
      return localStorage.getItem(this.getMovStorageKey(scope, clienteId)) !== null;
    } catch {
      return false;
    }
  }

  public isMovimientoNotificado(params: {
    scope: 'admin' | 'cliente';
    clienteId?: number;
    idMov?: number;
    uuid?: string;
  }): boolean {
    try {
      if (typeof localStorage === 'undefined') return false;
      const raw = localStorage.getItem(this.getMovStorageKey(params.scope, params.clienteId));
      if (!raw) return false;
      const list = JSON.parse(raw);
      if (!Array.isArray(list)) return false;
      const set = new Set<string>(list.map((v) => String(v)));
      if (params.idMov !== undefined && params.idMov !== null && set.has(String(params.idMov))) {
        return true;
      }
      if (params.uuid && set.has(`uuid:${params.uuid}`)) {
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  public markMovimientoNotificado(params: {
    scope: 'admin' | 'cliente';
    clienteId?: number;
    idMov?: number;
    uuid?: string;
  }): void {
    try {
      if (typeof localStorage === 'undefined') return;
      const key = this.getMovStorageKey(params.scope, params.clienteId);
      const raw = localStorage.getItem(key);
      const list = raw ? JSON.parse(raw) : [];
      const set = new Set<string>(Array.isArray(list) ? list.map((v) => String(v)) : []);
      if (params.idMov !== undefined && params.idMov !== null) {
        set.add(String(params.idMov));
      }
      if (params.uuid) {
        set.add(`uuid:${params.uuid}`);
      }
      localStorage.setItem(key, JSON.stringify(Array.from(set).slice(-1000)));
    } catch {}
  }

  public markMovimientosConocidos(
    scope: 'admin' | 'cliente',
    clienteId: number | undefined,
    movs: Array<{ idMov?: number; uuid?: string }>
  ): void {
    try {
      if (typeof localStorage === 'undefined') return;
      const key = this.getMovStorageKey(scope, clienteId);
      const raw = localStorage.getItem(key);
      const list = raw ? JSON.parse(raw) : [];
      const set = new Set<string>(Array.isArray(list) ? list.map((v) => String(v)) : []);
      for (const m of movs) {
        if (m.idMov !== undefined && m.idMov !== null) set.add(String(m.idMov));
        if (m.uuid) set.add(`uuid:${m.uuid}`);
      }
      localStorage.setItem(key, JSON.stringify(Array.from(set).slice(-1000)));
    } catch {}
  }

  private wasRecentlyEmittedCrossTab(keys: string[], windowMs: number): boolean {
    const nowTs = Date.now();
    for (const k of keys) {
      const memTs = this.recentNotificationKeys.get(k);
      if (memTs && nowTs - memTs < windowMs) return true;
    }
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(DEDUP_STORAGE_KEY);
        const mapObj: Record<string, number> = raw ? JSON.parse(raw) : {};
        for (const k of keys) {
          const storedTs = Number(mapObj[k] || 0);
          if (storedTs > 0 && nowTs - storedTs < windowMs) {
            return true;
          }
        }
        // Registrar claves actuales y podar antiguas (> 10 min)
        const nextMap: Record<string, number> = {};
        for (const [k, ts] of Object.entries(mapObj)) {
          if (nowTs - Number(ts) < 10 * 60 * 1000) {
            nextMap[k] = Number(ts);
          }
        }
        for (const k of keys) {
          nextMap[k] = nowTs;
        }
        localStorage.setItem(DEDUP_STORAGE_KEY, JSON.stringify(nextMap));
      }
    } catch {}
    for (const k of keys) {
      this.recentNotificationKeys.set(k, nowTs);
    }
    return false;
  }

  constructor() {
    this.loadPreferences();
    this.loadNotifications();
  }

  public getPreferences(): NotificationPreferences {
    return { ...this.preferences };
  }

  public updatePreferences(newPrefs: Partial<NotificationPreferences>): NotificationPreferences {
    this.preferences = { ...this.preferences, ...newPrefs };
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(this.preferences));
      }
    } catch (e) {
      console.warn('Error saving notification preferences:', e);
    }
    this.notifyListeners();
    return { ...this.preferences };
  }

  private loadPreferences() {
    try {
      if (typeof localStorage !== 'undefined') {
        const saved = localStorage.getItem(PREFS_STORAGE_KEY);
        if (saved) {
          this.preferences = { ...DEFAULT_NOTIFICATION_PREFERENCES, ...JSON.parse(saved) };
          return;
        }
      }
    } catch {
      // fallback a defaults
    }
    this.preferences = { ...DEFAULT_NOTIFICATION_PREFERENCES };
  }

  private loadNotifications() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed: ColmadoNotification[] = JSON.parse(saved);
        const ahora = Date.now();
        // Mantener notificaciones válidas de los últimos 7 días y descartar más antiguas
        this.notifications = parsed.filter(n => {
          if (!n.fechaHora) return false;
          const ts = new Date(n.fechaHora).getTime();
          return !isNaN(ts) && (ahora - ts <= 7 * 24 * 60 * 60 * 1000);
        });
      } else {
        // Inicializar con bienvenida si no hay notificaciones
        this.notifications = [
          {
            id: 'init-1',
            tipo: 'sistema',
            titulo: '🔔 Sistema de Notificaciones Activo',
            cuerpo: 'Ahora recibirás alertas de nuevos clientes, límites de crédito alcanzados y consumos registrados.',
            fechaHora: new Date().toISOString(),
            leida: true,
            targetRol: 'todos'
          }
        ];
        this.saveNotifications();
      }
    } catch {
      this.notifications = [];
    }
  }

  private saveNotifications() {
    try {
      // Guardar máximo las últimas 50 notificaciones para no saturar memoria
      const toSave = this.notifications.slice(0, 50);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(toSave));
    } catch (e) {
      console.warn('Error saving notifications:', e);
    }
    this.notifyListeners();
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notifyListeners() {
    this.listeners.forEach((listener) => {
      try {
        listener();
      } catch (err) {
        console.error('Notification listener error:', err);
      }
    });
  }

  // Verificar compatibilidad del dispositivo/navegador
  public isPushSupported(): boolean {
    if (typeof window === 'undefined') return false;
    return 'Notification' in window || Capacitor.isNativePlatform();
  }

  public isServiceWorkerSupported(): boolean {
    return typeof window !== 'undefined' && 'serviceWorker' in navigator;
  }

  // Obtener estado actual del permiso
  public getPermissionStatus(): NotificationPermission {
    // Si el usuario ya activó explícitamente las notificaciones en la app/APK
    if (typeof localStorage !== 'undefined' && localStorage.getItem('colmado_notif_user_enabled') === 'true') {
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'denied') {
        return 'denied';
      }
      return 'granted';
    }

    if (typeof window !== 'undefined' && 'Notification' in window) {
      return Notification.permission;
    }

    return 'default';
  }

  // Solicitar permiso de notificaciones push al usuario
  public async requestPermission(): Promise<NotificationPermission> {
    let result: NotificationPermission = 'granted';

    // 1. Guardar siempre en localStorage la preferencia del usuario para persistencia entre cierres de la APK
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('colmado_notif_user_enabled', 'true');
        localStorage.setItem('colmado_notif_banner_dismissed_admin', 'true');
        localStorage.setItem('colmado_notif_banner_dismissed_cliente', 'true');
      }
    } catch (e) {
      console.warn('Error saving notif permission to localStorage:', e);
    }

    // 2. Si estamos en Capacitor / APK nativo, solicitar permisos nativos al sistema Android
    try {
      if (Capacitor.isNativePlatform()) {
        try {
          const { LocalNotifications } = await import('@capacitor/local-notifications');
          const localPerm = await LocalNotifications.requestPermissions();
          if (localPerm.display === 'granted') {
            result = 'granted';
            // Crear canal Android con alta prioridad y visibilidad en pantalla de bloqueo
            await LocalNotifications.createChannel({
              id: 'colmapp_alertas',
              name: 'Alertas y Ventas Colmapp',
              description: 'Notificaciones prioritarias para ventas, fiados, abonos y límites de crédito',
              importance: 5, // IMPORTANCE_HIGH (muestra banner emergente con sonido)
              visibility: 1, // VISIBILITY_PUBLIC (visible en pantalla de bloqueo con detalle completo)
              vibration: true,
              lights: true,
              lightColor: '#3B82F6'
            }).catch(() => {});
          }
        } catch (localErr) {
          console.warn('LocalNotifications permission request:', localErr);
        }

        const { PushNotifications } = await import('@capacitor/push-notifications');
        const perm = await PushNotifications.requestPermissions();
        if (perm.receive === 'granted') {
          await PushNotifications.register().catch(() => {});
          result = 'granted';
        } else if (perm.receive === 'denied' && result !== 'granted') {
          result = 'denied';
          try {
            localStorage.removeItem('colmado_notif_user_enabled');
          } catch {}
        }
      }
    } catch (e) {
      console.warn('Native push permission request:', e);
    }

    // 3. Si el entorno soporta Notification.requestPermission() (Web/PWA/WebView)
    if (typeof window !== 'undefined' && 'Notification' in window && typeof Notification.requestPermission === 'function') {
      try {
        const browserPerm = await Notification.requestPermission();
        if (browserPerm === 'denied') {
          result = 'denied';
          try {
            localStorage.removeItem('colmado_notif_user_enabled');
          } catch {}
        } else if (browserPerm === 'granted') {
          result = 'granted';
        }
      } catch (error) {
        console.warn('Error requesting browser notification permission:', error);
      }
    }

    this.notifyListeners();
    return result;
  }

  // Sonido suave y amigable de alerta con Web Audio API
  public playChime() {
    try {
      if (!this.preferences.sonidoAlerta) return;
      if (typeof window === 'undefined') return;
      const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextClass) return;

      if (!this.audioCtx) {
        this.audioCtx = new AudioContextClass();
      }
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume();
      }

      const now = this.audioCtx.currentTime;
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();

      osc.type = 'sine';
      // Tono de dos notas suave: 587.33 Hz (D5) -> 880 Hz (A5)
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.12);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.25, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

      osc.connect(gain);
      gain.connect(this.audioCtx.destination);

      osc.start(now);
      osc.stop(now + 0.35);
    } catch {
      // Ignorar si el audio está bloqueado por interacción previa
    }
  }

  // Enviar notificación Push mediante Service Worker con fallback
  public async sendNotification(params: {
    tipo: NotificationType;
    titulo: string;
    cuerpo: string;
    targetRol: 'admin' | 'cliente' | 'todos';
    clienteId?: number;
    clienteNombre?: string;
    monto?: number;
    url?: string;
    tag?: string;
    data?: Record<string, any>;
  }): Promise<boolean> {
    const { tipo, titulo, cuerpo, targetRol, clienteId, clienteNombre, monto, url = '/', tag, data } = params;

    // Verificar si el usuario ha desactivado esta categoría de alertas en Ajustes
    const prefs = this.preferences;
    const alertCategoryAllowed = (() => {
      if (tipo === 'consumo') return prefs.recibirAlertasConsumo;
      if (tipo === 'abono') return prefs.recibirAlertasAbono;
      if (tipo === 'limite-credito') return prefs.recibirAlertasLimite;
      if (tipo === 'nuevo-registro') return prefs.recibirAlertasClientes;
      return true;
    })();

    // Si viene fechaHora y el movimiento ocurrió hace más de 5 minutos, es un consumo/abono viejo -> descartar
    if (data?.fechaHora) {
      const fechaTs = new Date(data.fechaHora).getTime();
      const ahora = Date.now();
      if (!isNaN(fechaTs) && (ahora - fechaTs > 5 * 60 * 1000 || ahora - fechaTs < -60 * 1000)) {
        return false;
      }
    }

    // Deduplicación inteligente (en memoria + localStorage entre pestañas):
    // evita duplicados cuando cambia el idMov temporal tras sincronizar con Supabase o hay varias pestañas abiertas.
    const dedupKeys: string[] = [];
    if (data?.uuid) {
      dedupKeys.push(`uuid:${tipo}:${clienteId || 0}:${data.uuid}`);
    } else {
      const dedupMovId = data?.idMov || data?.m_id;
      if (dedupMovId) {
        dedupKeys.push(`id:${tipo}:${clienteId || 0}:${dedupMovId}`);
      }
      if (tipo === 'consumo' || tipo === 'abono') {
        dedupKeys.push(`sig:${tipo}:${clienteId || 0}:${Math.round((monto || 0) * 100)}`);
      } else if (dedupKeys.length === 0) {
        dedupKeys.push(`msg:${tipo}:${clienteId || 0}:${Math.round((monto || 0) * 100)}:${titulo.trim()}`);
      }
    }

    const dedupWindowMs = data?.uuid ? 300000 : tipo === 'consumo' || tipo === 'abono' ? 120000 : 15000;
    if (this.wasRecentlyEmittedCrossTab(dedupKeys, dedupWindowMs)) {
      return true;
    }

    // Limpiar claves antiguas en memoria
    const nowTs = Date.now();
    if (this.recentNotificationKeys.size > 100) {
      for (const [k, ts] of this.recentNotificationKeys.entries()) {
        if (nowTs - ts > 180000) this.recentNotificationKeys.delete(k);
      }
    }

    // 1. Guardar en historial local siempre para visibilidad en el centro de notificaciones
    const nuevaNotificacion: ColmadoNotification = {
      id: `notif-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      tipo,
      titulo,
      cuerpo,
      fechaHora: new Date().toISOString(),
      leida: !alertCategoryAllowed, // Si el usuario desactivó esta categoría, marcar como leída
      targetRol,
      clienteId,
      clienteNombre,
      monto,
      url,
      data
    };

    this.notifications.unshift(nuevaNotificacion);
    this.saveNotifications();

    // Si el usuario desactivó esta alerta en ajustes, no emitir sonido, vibración ni push
    if (!alertCategoryAllowed) {
      return true;
    }

    // Determinar si este dispositivo debe sonar y mostrar push del navegador
    // Las alertas de consumo, abono, límites de crédito y nuevo registro deben alertar
    // inmediatamente al colmadero/administrador, y también al cliente en caso de tener sesión abierta.
    const savedClientId = typeof localStorage !== 'undefined' ? localStorage.getItem('colmado_current_client_id') : null;
    const esParaEsteCliente = !clienteId || (!!savedClientId && String(savedClientId) === String(clienteId));
    const esAdminSession = typeof localStorage !== 'undefined' && !!localStorage.getItem('colmado_current_admin_user');

    const debeAlertarLocalmente = (() => {
      if (targetRol === 'todos') return true;
      if (targetRol === 'admin') return esAdminSession;
      if (tipo === 'consumo' || tipo === 'abono' || tipo === 'limite-credito') {
        // Alertas comerciales clave: alertar al administrador y también al cliente destinatario
        return esAdminSession || esParaEsteCliente;
      }
      if (targetRol === 'cliente') return !!esParaEsteCliente;
      return true;
    })();

    if (!debeAlertarLocalmente) {
      return true;
    }

    // 2. Reproducir tono suave si está habilitado en ajustes
    if (prefs.sonidoAlerta) {
      this.playChime();
    }

    // 3. Vibración si está habilitada en ajustes
    if (prefs.vibracionAlerta && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate([150, 75, 150]);
      } catch {
        // Ignorar si no está soportado
      }
    }

    // 3.5. Si estamos en APK nativo (Capacitor Android), emitir mediante LocalNotifications
    // para que la alerta suene, vibre y se muestre en la pantalla de bloqueo
    if (Capacitor.isNativePlatform()) {
      try {
        const { LocalNotifications } = await import('@capacitor/local-notifications');
        await LocalNotifications.createChannel({
          id: 'colmapp_alertas',
          name: 'Alertas y Ventas Colmapp',
          description: 'Notificaciones prioritarias para ventas, fiados, abonos y límites de crédito',
          importance: 5,
          visibility: 1, // VISIBILITY_PUBLIC (visible en pantalla de bloqueo)
          vibration: true,
          lights: true,
          lightColor: '#3B82F6'
        }).catch(() => {});

        await LocalNotifications.schedule({
          notifications: [
            {
              id: Math.floor(Math.random() * 2147483647),
              title: titulo,
              body: cuerpo,
              channelId: 'colmapp_alertas',
              smallIcon: 'ic_stat_icon_config_sample',
              iconColor: '#3B82F6',
              extra: data || {}
            }
          ]
        });
        return true;
      } catch (localNotifErr) {
        console.warn('[NotificationService] Error enviando alerta nativa local:', localNotifErr);
      }
    }

    // 4. Si no hay soporte o permiso para Push del navegador, termina aquí (ya quedó en historial)
    if (!this.isPushSupported() || Notification.permission !== 'granted') {
      return false;
    }

    // 4. Intentar mostrar notificación del navegador a través del Service Worker
    const options: any = {
      body: cuerpo,
      icon: '/pwa-192x192.png',
      badge: '/icon.svg',
      tag: tag || `colmado-${tipo}-${Date.now()}`,
      vibrate: [200, 100, 200],
      data: {
        url,
        tipo,
        clienteId,
        timestamp: Date.now()
      },
      renotify: !tag
    };

    try {
      if ('serviceWorker' in navigator) {
        const registration = await navigator.serviceWorker.ready;
        if (registration && 'showNotification' in registration) {
          await registration.showNotification(titulo, options);
          return true;
        }
      }
    } catch (swErr) {
      console.warn('[NotificationService] Fallback to standard Notification API:', swErr);
    }

    // 5. Fallback a constructor directo de Notification si SW aún no está listo
    try {
      const n = new Notification(titulo, options);
      n.onclick = () => {
        window.focus();
        n.close();
      };
      return true;
    } catch (e) {
      console.warn('[NotificationService] Could not trigger browser notification:', e);
      return false;
    }
  }

  // --- DISPARADORES ESPECÍFICOS SOLICITADOS ---

  // 1. Alerta al Administrador: Nuevo Cliente Registrado
  public async notifyNuevoRegistroCliente(cliente: {
    id: number;
    nombre: string;
    limite: number;
    telefono: string;
  }) {
    const limiteFormateado = cliente.limite > 0
      ? `RD$ ${cliente.limite.toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      : 'Sin límite';

    return this.sendNotification({
      tipo: 'nuevo-registro',
      titulo: '🎉 Nuevo Cliente Registrado',
      cuerpo: `${cliente.nombre} fue registrado con cupo de crédito ${limiteFormateado}. Tel: ${cliente.telefono}`,
      targetRol: 'admin',
      clienteId: cliente.id,
      clienteNombre: cliente.nombre,
      tag: `nuevo-cliente-${cliente.id}`,
      url: '/#admin-clientes'
    });
  }

  // Alerta al Administrador: Nuevo Autorizado añadido
  public async notifyNuevoAutorizado(clienteNombre: string, autorizadoNombre: string, parentesco: string, clienteId?: number) {
    return this.sendNotification({
      tipo: 'nuevo-registro',
      titulo: '👤 Nuevo Autorizado Añadido',
      cuerpo: `${autorizadoNombre} (${parentesco}) fue registrado como autorizado a fiar para ${clienteNombre}.`,
      targetRol: 'admin',
      clienteId,
      clienteNombre,
      tag: `nuevo-aut-${Date.now()}`,
      url: '/#admin-clientes'
    });
  }

  // 2. Alerta al Administrador (y cliente): Cliente alcanza o supera su límite de crédito
  public async notifyLimiteCreditoAlcanzado(info: {
    clienteId?: number;
    clienteNombre: string;
    saldo: number;
    limite: number;
    montoIntentado?: number;
    bloqueado?: boolean;
  }) {
    const saldoFormateado = `RD$ ${info.saldo.toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const limiteFormateado = `RD$ ${info.limite.toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    let mensaje = `${info.clienteNombre} ha alcanzado su límite de crédito de ${limiteFormateado} (Deuda actual: ${saldoFormateado}).`;
    if (info.bloqueado && info.montoIntentado) {
      const intentoFormateado = `RD$ ${info.montoIntentado.toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      mensaje = `Se intentó fiar ${intentoFormateado} a ${info.clienteNombre}, pero superaría su límite de ${limiteFormateado} (Deuda actual: ${saldoFormateado}).`;
    }

    return this.sendNotification({
      tipo: 'limite-credito',
      titulo: info.bloqueado ? '🚫 Fiado Bloqueado: Límite Superado' : '⚠️ Límite de Crédito Alcanzado',
      cuerpo: mensaje,
      targetRol: 'todos',
      clienteId: info.clienteId,
      clienteNombre: info.clienteNombre,
      monto: info.bloqueado && info.montoIntentado ? info.montoIntentado : info.saldo,
      data: {
        saldo: info.saldo,
        limite: info.limite,
        montoIntentado: info.montoIntentado,
        bloqueado: !!info.bloqueado
      },
      tag: `limite-${info.clienteNombre}-${Date.now()}`,
      url: '/#admin-clientes'
    });
  }

  // 3. Alerta de Consumo (fiado): para el colmadero/admin y el cliente
  public async notifyConsumoCliente(info: {
    clienteId: number;
    clienteNombre: string;
    monto: number;
    quienCompro: string;
    nuevoSaldo: number;
    limite: number;
    idMov?: number;
    uuid?: string;
    fechaHora?: string;
    skipBroadcast?: boolean;
  }) {
    // Si se proporciona fechaHora y el movimiento ocurrió hace más de 5 minutos, es un consumo viejo -> DESCARTAR
    if (info.fechaHora) {
      const fechaTs = new Date(info.fechaHora).getTime();
      const ahora = Date.now();
      if (!isNaN(fechaTs) && (ahora - fechaTs > 5 * 60 * 1000 || ahora - fechaTs < -60 * 1000)) {
        return false;
      }
    }

    // Marcar inmediatamente como notificado para admin (tanto por idMov como por uuid)
    this.markMovimientoNotificado({
      scope: 'admin',
      clienteId: info.clienteId,
      idMov: info.idMov,
      uuid: info.uuid
    });

    const montoFormateado = `RD$ ${info.monto.toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const nuevoSaldoFormateado = `RD$ ${info.nuevoSaldo.toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const disponible = info.limite > 0 ? Math.max(0, info.limite - info.nuevoSaldo) : null;
    const disponibleTexto = disponible !== null
      ? ` • Cupo disponible: RD$ ${disponible.toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      : '';
    const limiteAlcanzadoTexto =
      info.limite > 0 && info.nuevoSaldo >= info.limite
        ? ' • ⚠️ Límite de crédito alcanzado'
        : '';

    const quienExtra = info.quienCompro && info.quienCompro !== info.clienteNombre
      ? ` (por ${info.quienCompro})`
      : '';

    const titulo = '🛍️ Nuevo Consumo Registrado';
    const cuerpo = `Se anotó una compra de ${montoFormateado} a ${info.clienteNombre}${quienExtra}. Saldo actual: ${nuevoSaldoFormateado}${disponibleTexto}${limiteAlcanzadoTexto}.`;

    // Difundir en tiempo real para el dispositivo del cliente conectado solo si no se omite
    if (!info.skipBroadcast) {
      broadcastNotificacionCliente({
        clienteId: info.clienteId,
        tipo: 'consumo',
        idMov: info.idMov,
        uuid: info.uuid
      });
    }

    const tagSuffix = info.uuid || info.idMov || Date.now();
    return this.sendNotification({
      tipo: 'consumo',
      titulo,
      cuerpo,
      targetRol: 'todos',
      clienteId: info.clienteId,
      clienteNombre: info.clienteNombre,
      monto: info.monto,
      data: {
        idMov: info.idMov,
        uuid: info.uuid,
        fechaHora: info.fechaHora,
        nuevoSaldo: info.nuevoSaldo,
        limite: info.limite,
        quienCompro: info.quienCompro
      },
      tag: `consumo-${info.clienteId}-${tagSuffix}`,
      url: '/#admin-historial'
    });
  }

  // Alerta de Abono/Pago: para el colmadero/admin y el cliente
  public async notifyAbonoCliente(info: {
    clienteId: number;
    clienteNombre: string;
    monto: number;
    nuevoSaldo: number;
    idMov?: number;
    uuid?: string;
    fechaHora?: string;
    skipBroadcast?: boolean;
  }) {
    // Si el abono tiene más de 5 minutos, es un abono viejo -> DESCARTAR
    if (info.fechaHora) {
      const fechaTs = new Date(info.fechaHora).getTime();
      const ahora = Date.now();
      if (!isNaN(fechaTs) && (ahora - fechaTs > 5 * 60 * 1000 || ahora - fechaTs < -60 * 1000)) {
        return false;
      }
    }

    // Marcar inmediatamente como notificado para admin (tanto por idMov como por uuid)
    this.markMovimientoNotificado({
      scope: 'admin',
      clienteId: info.clienteId,
      idMov: info.idMov,
      uuid: info.uuid
    });

    const montoFormateado = `RD$ ${info.monto.toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const nuevoSaldoFormateado = `RD$ ${info.nuevoSaldo.toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    const titulo = '💵 Abono Recibido';
    const cuerpo = `Se acreditó un pago de ${montoFormateado} de ${info.clienteNombre}. Saldo restante: ${nuevoSaldoFormateado}.`;

    // Difundir en tiempo real para el dispositivo del cliente conectado solo si no se omite
    if (!info.skipBroadcast) {
      broadcastNotificacionCliente({
        clienteId: info.clienteId,
        tipo: 'abono',
        idMov: info.idMov,
        uuid: info.uuid
      });
    }

    const tagSuffix = info.uuid || info.idMov || Date.now();
    return this.sendNotification({
      tipo: 'abono',
      titulo,
      cuerpo,
      targetRol: 'todos',
      clienteId: info.clienteId,
      clienteNombre: info.clienteNombre,
      monto: info.monto,
      data: {
        idMov: info.idMov,
        uuid: info.uuid,
        nuevoSaldo: info.nuevoSaldo
      },
      tag: `abono-${info.clienteId}-${tagSuffix}`,
      url: '/#admin-historial'
    });
  }

  // Notificación de prueba para verificar funcionamiento
  public async testNotification(rol: 'admin' | 'cliente' = 'admin') {
    if (rol === 'admin') {
      return this.sendNotification({
        tipo: 'consumo',
        titulo: '🛍️ Prueba de Alerta de Consumo',
        cuerpo: 'Ejemplo: Se anotó una compra de fiado de RD$ 350.00 para Juan Pérez. Saldo actual: RD$ 1,850.00.',
        targetRol: 'todos',
        clienteNombre: 'Juan Pérez',
        monto: 350,
        tag: `test-admin-${Date.now()}`
      });
    } else {
      return this.sendNotification({
        tipo: 'consumo',
        titulo: '🛍️ Prueba de Notificación a Cliente',
        cuerpo: 'Ejemplo de alerta: Se anotó una compra de RD$ 250.00 en tu cuenta de fiado. Saldo actual: RD$ 1,250.00.',
        targetRol: 'cliente',
        tag: `test-cliente-${Date.now()}`
      });
    }
  }

  // GESTIÓN DEL HISTORIAL EN PANTALLA

  public getNotifications(rol?: 'admin' | 'cliente', clienteId?: number): ColmadoNotification[] {
    let list = [...this.notifications];
    if (rol === 'admin') {
      // El administrador tiene visibilidad completa del negocio:
      // fiados/consumos, abonos, límites de crédito, nuevos clientes y avisos
      list = list.filter((n) => n.targetRol === 'admin' || n.targetRol === 'todos' || n.tipo === 'consumo' || n.tipo === 'abono');
    } else if (rol === 'cliente') {
      // El cliente solo debe ver notificaciones dirigidas a él o a todos (filtradas por su ID)
      list = list.filter((n) => {
        if (n.targetRol === 'admin') return false;
        if (clienteId && n.clienteId && n.clienteId !== clienteId) return false;
        return true;
      });
    }
    return list;
  }

  public getUnreadCount(rol?: 'admin' | 'cliente', clienteId?: number): number {
    return this.getNotifications(rol, clienteId).filter((n) => !n.leida).length;
  }

  public markAsRead(id: string) {
    const item = this.notifications.find((n) => n.id === id);
    if (item) {
      item.leida = true;
      this.saveNotifications();
    }
  }

  public markAllAsRead(rol?: 'admin' | 'cliente', clienteId?: number) {
    const visible = this.getNotifications(rol, clienteId);
    visible.forEach((v) => {
      v.leida = true;
    });
    this.saveNotifications();
  }

  public clearNotifications(rol?: 'admin' | 'cliente', clienteId?: number) {
    if (!rol) {
      this.notifications = [];
      this.saveNotifications();
      return;
    }
    const visibleIds = new Set(this.getNotifications(rol, clienteId).map((n) => n.id));
    this.notifications = this.notifications.filter((n) => !visibleIds.has(n.id));
    this.saveNotifications();
  }

  // --- ALERTAS DE AUTOMATIZACIÓN QUINCENAL DE REPORTES DE DEUDA A CLIENTES ---

  public async notifyProgramacionReportesClientes(info: {
    activa: boolean;
    frecuenciaLabel: string;
    clientesConCorreo: number;
    googleSheetsConectado: boolean;
    horaEnvio: string;
  }) {
    const estadoTexto = info.activa ? 'activada' : 'pausada';
    const canalTexto = info.googleSheetsConectado
      ? 'Google Sheets (Apps Script)'
      : 'Modo local (pendiente de conectar Google Sheets)';

    return this.sendNotification({
      tipo: 'sistema',
      titulo: info.activa
        ? '📧 Programación Quincenal Activada'
        : '⏸️ Programación Quincenal Pausada',
      cuerpo: `Envío automático de reportes de deuda ${estadoTexto} (${info.frecuenciaLabel} · ${info.horaEnvio}). ${info.clientesConCorreo} cliente(s) con correo registrado. Canal: ${canalTexto}.`,
      targetRol: 'admin',
      data: info,
      tag: `prog-clientes-${Date.now()}`,
      url: '/#admin-analitica'
    });
  }

  public async notifyEnvioReportesClientesResultado(info: {
    quincenaNombre: string;
    enviados: number;
    omitidos: number;
    fallidos: number;
    montoTotalNotificado: number;
    canal: 'Google Sheets (Apps Script)' | 'Gmail Directo';
    detalle?: string;
  }) {
    const montoFmt = `RD$ ${info.montoTotalNotificado.toLocaleString('es-DO', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })}`;
    const titulo =
      info.fallidos > 0 && info.enviados === 0
        ? '⚠️ Error al Enviar Reportes a Clientes'
        : '✅ Reportes de Deuda Enviados a Clientes';

    return this.sendNotification({
      tipo: 'sistema',
      titulo,
      cuerpo: `${info.quincenaNombre} (${info.canal}): ${info.enviados} enviado(s), ${info.omitidos} omitido(s), ${info.fallidos} con error. Cartera notificada: ${montoFmt}.${info.detalle ? ` ${info.detalle}` : ''}`,
      targetRol: 'admin',
      monto: info.montoTotalNotificado,
      data: info,
      tag: `envio-clientes-${Date.now()}`,
      url: '/#admin-analitica'
    });
  }

  public async notifyRecordatorioCorteQuincenalClientes(info: {
    quincenaKey: string;
    quincenaNombre: string;
    clientesConCorreoYDeuda: number;
    montoTotalDeuda: number;
    motivo: string;
  }): Promise<boolean> {
    const storageKey = 'colmado_notif_corte_clientes_v1';
    try {
      if (typeof localStorage !== 'undefined') {
        const lastKey = localStorage.getItem(storageKey);
        if (lastKey === info.quincenaKey) return false;
        localStorage.setItem(storageKey, info.quincenaKey);
      }
    } catch {}

    const montoFmt = `RD$ ${info.montoTotalDeuda.toLocaleString('es-DO', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })}`;

    return this.sendNotification({
      tipo: 'sistema',
      titulo: '📅 Corte Quincenal: Reportes a Clientes',
      cuerpo: `${info.motivo} ${info.clientesConCorreoYDeuda} cliente(s) con correo registrado suman ${montoFmt}. Revisa la pestaña Envío Quincenal en Análisis del Negocio.`,
      targetRol: 'admin',
      monto: info.montoTotalDeuda,
      data: info,
      tag: `corte-clientes-${info.quincenaKey}`,
      url: '/#admin-analitica'
    });
  }
}

export const notificationService = new NotificationService();
