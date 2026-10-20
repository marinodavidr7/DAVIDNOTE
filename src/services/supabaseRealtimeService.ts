import { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../lib/supabaseClient';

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
  if (channel) return;

  channel = supabase.channel('colmado-realtime');

  for (const table of TABLES) {
    channel = channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table },
      () => programarNotificacion()
    );
  }

  channel.subscribe(status => {
    if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
      console.warn('Supabase Realtime no disponible:', status);
    }
  });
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
