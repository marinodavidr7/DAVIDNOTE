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

const DEBOUNCE_MS = 600;
const DEBOUNCE_MAX_WAIT_MS = 5000;
const RECONNECT_BASE_DELAY_MS = 2000;
const RECONNECT_MAX_DELAY_MS = 60000;

let dbChannel: RealtimeChannel | null = null;
let broadcastChannel: RealtimeChannel | null = null;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let debounceMaxWaitTimer: ReturnType<typeof setTimeout> | null = null;
let fallbackPollingTimer: ReturnType<typeof setInterval> | null = null;
let currentHandler: (() => void) | null = null;
let isRealtimeActive = false;
let authListenerRegistered = false;
let restarting = false;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let reconnectAttempt = 0;

function programarNotificacion() {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    if (debounceMaxWaitTimer) {
      clearTimeout(debounceMaxWaitTimer);
      debounceMaxWaitTimer = null;
    }
    currentHandler?.();
  }, DEBOUNCE_MS);

  // Tope absoluto: una ráfaga continua de eventos no puede retrasar la actualización indefinidamente.
  if (!debounceMaxWaitTimer) {
    debounceMaxWaitTimer = setTimeout(() => {
      debounceMaxWaitTimer = null;
      if (debounceTimer) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      currentHandler?.();
    }, DEBOUNCE_MAX_WAIT_MS);
  }
}

function detenerDebounce() {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  if (debounceMaxWaitTimer) {
    clearTimeout(debounceMaxWaitTimer);
    debounceMaxWaitTimer = null;
  }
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

function detenerReconexion() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  reconnectAttempt = 0;
}

/** Reintenta la suscripción con espera creciente (2s, 4s, 8s, ..., tope 60s). */
function programarReconexion() {
  if (reconnectTimer) return;
  const delay = Math.min(RECONNECT_BASE_DELAY_MS * 2 ** reconnectAttempt, RECONNECT_MAX_DELAY_MS);
  reconnectAttempt += 1;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    if (isRealtimeActive) return;
    void restartSupabaseRealtime();
  }, delay);
}

/** Manejo unificado de cierre/error de la suscripción: sondeo de respaldo + reintento. */
function manejarConexionPerdida() {
  isRealtimeActive = false;
  iniciarSondeoRespaldo();
  programarReconexion();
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
        if (savedClientId && String(savedClientId) === String(payload.clienteId)) {
          // Registrar inmediatamente el idMov para que la sincronización posterior de la tabla no la duplique
          if (payload.idMov) {
            try {
              const storageKey = `colmado_notified_movs_${payload.clienteId}`;
              const raw = localStorage.getItem(storageKey);
              const set = raw ? new Set(JSON.parse(raw)) : new Set();
              set.add(payload.idMov);
              localStorage.setItem(storageKey, JSON.stringify(Array.from(set)));
            } catch {}
          }

          // Nunca datos sensibles en el payload: texto genérico; el detalle se ve al abrir la app.
          const titulo = payload.tipo === 'abono'
            ? '💵 Abono Registrado'
            : payload.tipo === 'limite-credito'
              ? '⚠️ Límite de Crédito'
              : '🛍️ Nuevo Consumo';
          const cuerpo = 'Se registró un movimiento en tu cuenta. Abre la app para ver el detalle.';
          import('./notificationService')
            .then(({ notificationService }) => {
              notificationService.sendNotification({
                tipo: payload.tipo || 'consumo',
                titulo,
                cuerpo,
                targetRol: 'cliente',
                clienteId: payload.clienteId,
                tag: payload.idMov ? `${payload.tipo || 'mov'}-${payload.clienteId}-${payload.idMov}` : undefined
              });
            })
            .catch(() => {
              // Si el módulo de notificaciones no carga, no es un error crítico.
            });
        }
      }
    );

    ch.subscribe();
    broadcastChannel = ch;
  } catch (e) {
    console.debug('[Colmapp Broadcast] Inicialización diferida:', e);
    broadcastChannel = null;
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
          void restartSupabaseRealtime();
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
        detenerReconexion();
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        manejarConexionPerdida();
      }
    });

    dbChannel = ch;
  } catch {
    manejarConexionPerdida();
  }
}

export async function restartSupabaseRealtime() {
  if (restarting) return;
  restarting = true;
  try {
    if (dbChannel) {
      const ch = dbChannel;
      dbChannel = null;
      try {
        await supabase.removeChannel(ch);
      } catch {}
    }
    if (broadcastChannel) {
      const ch = broadcastChannel;
      broadcastChannel = null;
      try {
        await supabase.removeChannel(ch);
      } catch {}
    }
    if (currentHandler) {
      startSupabaseRealtime(currentHandler);
    }
  } finally {
    restarting = false;
  }
}

export function isRealtimeConnected(): boolean {
  return isRealtimeActive;
}

// Emite una notificación "segura": solo un puntero, nunca nombre ni monto.
// El receptor muestra un texto genérico y consulta los datos con su propia sesión.
export function broadcastNotificacionCliente(payload: {
  clienteId: number;
  tipo: 'consumo' | 'abono' | 'limite-credito';
  idMov?: number;
}) {
  if (!isSupabaseConfigured) return;
  try {
    initBroadcastChannel();
    // Si no se pudo crear el canal (p. ej. webview sin soporte), salir sin crear uno suelto cada vez.
    if (!broadcastChannel) return;
    const ch = broadcastChannel;
    void Promise.resolve(
      ch.send({
        type: 'broadcast',
        event: 'notificacion_cliente',
        payload: {
          clienteId: payload.clienteId,
          tipo: payload.tipo,
          idMov: payload.idMov,
          emitidoEn: Date.now()
        }
      })
    ).catch(() => {});
  } catch (err) {
    console.debug('Error emitiendo broadcast a cliente:', err);
  }
}

export function stopSupabaseRealtime() {
  detenerDebounce();
  detenerSondeoRespaldo();
  detenerReconexion();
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
