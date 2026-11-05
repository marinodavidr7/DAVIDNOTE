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

let channel: RealtimeChannel | null = null;
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
let currentHandler: (() => void) | null = null;

function programarNotificacion() {
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    currentHandler?.();
  }, 600);
}

/**
 * Escucha cambios en las tablas del colmado y avisa (con debounce) para que
 * la app vuelva a descargar el estado desde Supabase.
 */
export function startSupabaseRealtime(onChange: () => void) {
  currentHandler = onChange;
  if (!isSupabaseConfigured) return;
  if (channel) return;

  channel = supabase.channel('colmado-realtime');

  for (const table of TABLES) {
    channel = channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table },
      () => programarNotificacion()
    );
  }

  // Escuchar difusiones en tiempo real para clientes conectados
  channel = channel.on(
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

  channel.subscribe(status => {
    if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
      console.warn('Supabase Realtime no disponible:', status);
    }
  });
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
    const ch = channel || supabase.channel('colmado-realtime');
    ch.send({
      type: 'broadcast',
      event: 'notificacion_cliente',
      payload
    }).catch?.(() => {});
  } catch (err) {
    console.warn('Error emitiendo broadcast a cliente:', err);
  }
}

export function stopSupabaseRealtime() {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  currentHandler = null;
  if (channel) {
    void supabase.removeChannel(channel);
    channel = null;
  }
}
