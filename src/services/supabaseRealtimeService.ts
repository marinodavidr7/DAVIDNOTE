import { RealtimeChannel } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient';

const TABLES = [
  'clientes',
  'movimientos',
  'autorizados',
  'cuentas',
  'identificadores_cliente',
  'datos_colmado'
] as const;

let dbChannel: RealtimeChannel | null = null;
let broadcastChannel: RealtimeChannel | null = null;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let fallbackPollingTimer: ReturnType<typeof setInterval> | null = null;
let currentHandler: (() => void) | null = null;
let isRealtimeActive = false;
let authListenerRegistered = false;
let restarting = false;

function programarNotificacion() {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    currentHandler?.();
  }, 600);
}

function iniciarSondeoRespaldo() {
  if (fallbackPollingTimer) return;
  // Sondeo adaptativo cada 15s si los WebSockets de Realtime no están disponibles
  fallbackPollingTimer = setInterval(() => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    currentHandler?.();
  }, 15000);
}

function detenerSondeoRespaldo() {
  if (fallbackPollingTimer) {
    clearInterval(fallbackPollingTimer);
    fallbackPollingTimer = null;
  }
}

function initBroadcastChannel() {
  if (!isSupabaseConfigured || broadcastChannel) return;

  try {
    const ch = supabase.channel('colmado-broadcast');
    ch.on(
      'broadcast',
      { event: 'notificacion_cliente' },
      ({ payload }) => {
        if (!payload || !payload.clienteId) return;
        if (typeof localStorage === 'undefined') return;
        const savedClientId = localStorage.getItem('colmado_current_client_id');
        if (savedClientId && Number(savedClientId) === Number(payload.clienteId)) {
          // Registrar inmediatamente el idMov para que la sincronización posterior de la tabla no la duplique
          if (payload.data?.idMov) {
            try {
              const storageKey = `colmado_notified_movs_${payload.clienteId}`;
              const raw = localStorage.getItem(storageKey);
              const set = raw ? new Set(JSON.parse(raw)) : new Set();
              set.add(payload.data.idMov);
              localStorage.setItem(storageKey, JSON.stringify(Array.from(set)));
            } catch {}
          }

          import('./notificationService').then(({ notificationService }) => {
            notificationService.sendNotification({
              tipo: payload.tipo || 'consumo',
              titulo: payload.titulo,
              cuerpo: payload.cuerpo,
              targetRol: 'cliente',
              clienteId: payload.clienteId,
              clienteNombre: payload.clienteNombre,
              monto: payload.monto,
              tag: payload.data?.idMov ? `${payload.tipo || 'mov'}-${payload.clienteId}-${payload.data.idMov}` : undefined,
              data: payload.data
            });
          });
        }
      }
    );

    ch.subscribe();
    broadcastChannel = ch;
  } catch (e) {
    console.debug('[Colmapp Broadcast] Inicialización diferida:', e);
  }
}

/**
 * Escucha cambios en las tablas del colmado y avisa (con debounce) para que
 * la app vuelva a descargar el estado desde Supabase.
 */
export function startSupabaseRealtime(onChange: () => void) {
  currentHandler = onChange;
  if (!isSupabaseConfigured) return;

  initBroadcastChannel();

  if (dbChannel) return;

  // Escuchar cambios de sesión de Supabase Auth para re-suscribir con credenciales autenticadas
  if (!authListenerRegistered) {
    authListenerRegistered = true;
    try {
      let lastUserId: string | null | undefined = undefined;
      supabase.auth.onAuthStateChange((_event, session) => {
        const currentUserId = session?.user?.id || null;
        if (lastUserId === undefined) {
          lastUserId = currentUserId;
          return;
        }
        if (currentUserId !== lastUserId) {
          lastUserId = currentUserId;
          restartSupabaseRealtime();
        }
      });
    } catch {}
  }

  try {
    const ch = supabase.channel('colmado-db-sync');

    for (const table of TABLES) {
      ch.on(
        'postgres_changes',
        { event: '*', schema: 'public', table },
        () => programarNotificacion()
      );
    }

    ch.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        isRealtimeActive = true;
        detenerSondeoRespaldo();
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        isRealtimeActive = false;
        iniciarSondeoRespaldo();
      } else if (status === 'CLOSED') {
        isRealtimeActive = false;
      }
    });

    dbChannel = ch;
  } catch {
    isRealtimeActive = false;
    iniciarSondeoRespaldo();
  }
}

export function restartSupabaseRealtime() {
  if (restarting) return;
  restarting = true;
  setTimeout(() => {
    restarting = false;
    if (dbChannel) {
      const ch = dbChannel;
      dbChannel = null;
      try {
        void supabase.removeChannel(ch);
      } catch {}
    }
    if (currentHandler) {
      startSupabaseRealtime(currentHandler);
    }
  }, 100);
}

export function isRealtimeConnected(): boolean {
  return isRealtimeActive;
}

/**
 * Emite una notificación push/en-app instantánea a los clientes conectados vía Supabase
 */
export function broadcastNotificacionCliente(payload: {
  clienteId: number;
  tipo: 'consumo' | 'abono' | 'limite-credito';
  titulo: string;
  cuerpo: string;
  clienteNombre?: string;
  monto?: number;
  data?: Record<string, any>;
}) {
  if (!isSupabaseConfigured) return;
  try {
    initBroadcastChannel();
    const ch = broadcastChannel || supabase.channel('colmado-broadcast');
    ch.send({
      type: 'broadcast',
      event: 'notificacion_cliente',
      payload
    }).catch?.(() => {});
  } catch (err) {
    console.debug('Error emitiendo broadcast a cliente:', err);
  }
}

export function stopSupabaseRealtime() {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  detenerSondeoRespaldo();
  currentHandler = null;
  isRealtimeActive = false;

  if (dbChannel) {
    const ch = dbChannel;
    dbChannel = null;
    try {
      void supabase.removeChannel(ch);
    } catch {}
  }
  if (broadcastChannel) {
    const ch = broadcastChannel;
    broadcastChannel = null;
    try {
      void supabase.removeChannel(ch);
    } catch {}
  }
}
