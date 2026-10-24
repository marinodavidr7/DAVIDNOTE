// src/services/notificationService.ts
// Servicio de Notificaciones Push con Service Worker y registro local para Súper Colmado DAVID
import { Capacitor } from '@capacitor/core';

export type NotificationType = 'nuevo-registro' | 'limite-credito' | 'consumo' | 'abono' | 'sistema';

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

class NotificationService {
  private notifications: ColmadoNotification[] = [];
  private listeners: Set<() => void> = new Set();
  private audioCtx: AudioContext | null = null;
  private recentNotificationKeys: Map<string, number> = new Map();

  constructor() {
    this.loadNotifications();
  }

  private loadNotifications() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        this.notifications = JSON.parse(saved);
      } else {
        // Inicializar con bienvenida si no hay notificaciones
        this.notifications = [
          {
            id: 'init-1',
            tipo: 'sistema',
            titulo: '🔔 Sistema de Notificaciones Activo',
            cuerpo: 'Ahora recibirás alertas de nuevos clientes, límites de crédito alcanzados y consumos registrados.',
            fechaHora: new Date().toISOString(),
            leida: false,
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
        const { PushNotifications } = await import('@capacitor/push-notifications');
        const perm = await PushNotifications.requestPermissions();
        if (perm.receive === 'granted') {
          await PushNotifications.register().catch(() => {});
          result = 'granted';
        } else if (perm.receive === 'denied') {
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

    // Deduplicación inteligente: descartar notificaciones idénticas dentro de una ventana de 15 segundos
    const dedupMovId = data?.idMov || data?.m_id || (tag && tag.includes('-') ? tag : null);
    const dedupKey = dedupMovId
      ? `${tipo}-${clienteId || 0}-${dedupMovId}`
      : `${tipo}-${clienteId || 0}-${Math.round((monto || 0) * 100)}-${titulo.trim()}`;

    const nowTs = Date.now();
    const lastEmitted = this.recentNotificationKeys.get(dedupKey);
    if (lastEmitted && nowTs - lastEmitted < 15000) {
      // Duplicado exacto recibido en los últimos 15 segundos: descartar silenciosamente
      return true;
    }
    this.recentNotificationKeys.set(dedupKey, nowTs);

    // Limpiar claves antiguas
    if (this.recentNotificationKeys.size > 80) {
      for (const [k, ts] of this.recentNotificationKeys.entries()) {
        if (nowTs - ts > 45000) this.recentNotificationKeys.delete(k);
      }
    }

    // 1. Guardar en historial local siempre para visibilidad en la app
    const nuevaNotificacion: ColmadoNotification = {
      id: `notif-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      tipo,
      titulo,
      cuerpo,
      fechaHora: new Date().toISOString(),
      leida: false,
      targetRol,
      clienteId,
      clienteNombre,
      monto,
      url,
      data
    };

    this.notifications.unshift(nuevaNotificacion);
    this.saveNotifications();

    // Determinar si este dispositivo debe sonar y mostrar push del navegador
    // Si la alerta está dirigida a 'cliente', solo debe sonar/mostrar push
    // en el dispositivo donde el cliente destinatario tenga su sesión activa.
    const savedClientId = typeof localStorage !== 'undefined' ? localStorage.getItem('colmado_current_client_id') : null;
    const esParaEsteCliente = !clienteId || (savedClientId && Number(savedClientId) === clienteId);
    const esAdminSession = typeof localStorage !== 'undefined' && !!localStorage.getItem('colmado_current_admin_user');

    const debeAlertarLocalmente = (() => {
      if (targetRol === 'todos') return true;
      if (targetRol === 'admin') return esAdminSession;
      if (targetRol === 'cliente') return !!esParaEsteCliente;
      return true;
    })();

    if (!debeAlertarLocalmente) {
      // No disparar sonido ni push emergente en el dispositivo del colmadero para alertas de clientes
      return true;
    }

    // 2. Reproducir tono suave y vibración en el dispositivo
    this.playChime();
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate([150, 75, 150]);
      } catch {
        // Ignorar si no está soportado
      }
    }

    // 3. Si no hay soporte o permiso para Push del navegador, termina aquí (ya quedó en historial)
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
      renotify: true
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

  // 3. Alerta al Cliente: Cuando se realiza un consumo (fiado)
  public async notifyConsumoCliente(info: {
    clienteId: number;
    clienteNombre: string;
    monto: number;
    quienCompro: string;
    nuevoSaldo: number;
    limite: number;
    idMov?: number;
  }) {
    const montoFormateado = `RD$ ${info.monto.toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const nuevoSaldoFormateado = `RD$ ${info.nuevoSaldo.toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const disponible = info.limite > 0 ? Math.max(0, info.limite - info.nuevoSaldo) : null;
    const disponibleTexto = disponible !== null
      ? ` • Cupo disponible: RD$ ${disponible.toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      : '';

    const quien = info.quienCompro && info.quienCompro !== info.clienteNombre
      ? `por ${info.quienCompro}`
      : 'en tu cuenta';

    const titulo = '🛍️ Nuevo Consumo Registrado';
    const cuerpo = `Se anotó una compra de ${montoFormateado} ${quien}. Tu saldo pendiente actual es ${nuevoSaldoFormateado}${disponibleTexto}. ¡Gracias por preferirnos!`;

    // Difundir en tiempo real para el dispositivo del cliente conectado
    import('./supabaseRealtimeService')
      .then(m => m.broadcastNotificacionCliente({
        clienteId: info.clienteId,
        tipo: 'consumo',
        titulo,
        cuerpo,
        clienteNombre: info.clienteNombre,
        monto: info.monto,
        data: {
          idMov: info.idMov,
          nuevoSaldo: info.nuevoSaldo,
          limite: info.limite,
          quienCompro: info.quienCompro
        }
      }))
      .catch(() => {});

    return this.sendNotification({
      tipo: 'consumo',
      titulo,
      cuerpo,
      targetRol: 'cliente',
      clienteId: info.clienteId,
      clienteNombre: info.clienteNombre,
      monto: info.monto,
      data: {
        idMov: info.idMov,
        nuevoSaldo: info.nuevoSaldo,
        limite: info.limite,
        quienCompro: info.quienCompro
      },
      tag: info.idMov ? `consumo-${info.clienteId}-${info.idMov}` : `consumo-${info.clienteId}-${Date.now()}`,
      url: '/#client-dashboard'
    });
  }

  // Alerta al Cliente: Cuando realiza un abono/pago
  public async notifyAbonoCliente(info: {
    clienteId: number;
    clienteNombre: string;
    monto: number;
    nuevoSaldo: number;
    idMov?: number;
  }) {
    const montoFormateado = `RD$ ${info.monto.toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const nuevoSaldoFormateado = `RD$ ${info.nuevoSaldo.toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    const titulo = '💵 Abono Recibido';
    const cuerpo = `Se acreditó tu pago de ${montoFormateado}. Tu saldo pendiente restante es ${nuevoSaldoFormateado}. ¡Muchas gracias!`;

    // Difundir en tiempo real para el dispositivo del cliente conectado
    import('./supabaseRealtimeService')
      .then(m => m.broadcastNotificacionCliente({
        clienteId: info.clienteId,
        tipo: 'abono',
        titulo,
        cuerpo,
        clienteNombre: info.clienteNombre,
        monto: info.monto,
        data: {
          idMov: info.idMov,
          nuevoSaldo: info.nuevoSaldo
        }
      }))
      .catch(() => {});

    return this.sendNotification({
      tipo: 'abono',
      titulo,
      cuerpo,
      targetRol: 'cliente',
      clienteId: info.clienteId,
      clienteNombre: info.clienteNombre,
      monto: info.monto,
      data: {
        idMov: info.idMov,
        nuevoSaldo: info.nuevoSaldo
      },
      tag: info.idMov ? `abono-${info.clienteId}-${info.idMov}` : `abono-${info.clienteId}-${Date.now()}`,
      url: '/#client-dashboard'
    });
  }

  // Notificación de prueba para verificar funcionamiento
  public async testNotification(rol: 'admin' | 'cliente' = 'admin') {
    if (rol === 'admin') {
      return this.sendNotification({
        tipo: 'sistema',
        titulo: '🔔 Prueba de Notificación Push Admin',
        cuerpo: '¡Las notificaciones del Service Worker están configuradas y funcionando perfectamente en Súper Colmado DAVID!',
        targetRol: 'admin',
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
      list = list.filter((n) => n.targetRol === 'admin' || n.targetRol === 'todos');
    } else if (rol === 'cliente') {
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
}

export const notificationService = new NotificationService();
