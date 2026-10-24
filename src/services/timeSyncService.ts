// src/services/timeSyncService.ts
// Servicio de Sincronización de Tiempo de Red para Súper Colmado DAVID
// Protege el registro de fiados y abonos incluso si el teléfono, tablet o PC del colmadero
// tiene la hora/fecha del dispositivo adelantada, atrasada o incorrecta.

const STORAGE_KEY_OFFSET = 'colmado_network_clock_offset_ms';
const STORAGE_KEY_LAST_SYNC = 'colmado_last_synced_server_time';
const STORAGE_KEY_MAX_TIME = 'colmado_max_known_timestamp';

// 2 minutos de desfase considerado desalineado
const SKEW_THRESHOLD_MS = 2 * 60 * 1000;

class TimeSyncService {
  private offsetMs = 0;
  private lastSyncAt = 0;
  private maxKnownTimestamp = 0;
  private isSyncing = false;
  private listeners: Set<() => void> = new Set();
  private syncInterval: any = null;

  constructor() {
    this.loadPersistedState();
    if (typeof window !== 'undefined') {
      // Sincronizar inmediatamente al cargar la app
      void this.syncServerTime();

      // Sincronizar cuando el dispositivo recupera conexión
      window.addEventListener('online', () => {
        void this.syncServerTime();
      });

      // Sincronizar cuando la app vuelve a primer plano
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          void this.syncServerTime();
        }
      });

      // Sincronizar periódicamente cada 5 minutos
      this.syncInterval = setInterval(() => {
        void this.syncServerTime();
      }, 5 * 60 * 1000);
    }
  }

  private loadPersistedState() {
    try {
      if (typeof localStorage === 'undefined') return;
      const savedOffset = localStorage.getItem(STORAGE_KEY_OFFSET);
      if (savedOffset !== null) {
        this.offsetMs = Number(savedOffset) || 0;
      }
      const savedSync = localStorage.getItem(STORAGE_KEY_LAST_SYNC);
      if (savedSync !== null) {
        this.lastSyncAt = Number(savedSync) || 0;
      }
      const savedMax = localStorage.getItem(STORAGE_KEY_MAX_TIME);
      if (savedMax !== null) {
        const val = Number(savedMax) || 0;
        // Si el valor guardado es sospechosamente futuro (más de 1 día respecto a la hora local), resetearlo
        if (val > Date.now() + 86400000) {
          localStorage.removeItem(STORAGE_KEY_MAX_TIME);
          this.maxKnownTimestamp = 0;
        } else {
          this.maxKnownTimestamp = val;
        }
      }
    } catch {
      // Ignorar fallos de acceso a localStorage
    }
  }

  private savePersistedState() {
    try {
      if (typeof localStorage === 'undefined') return;
      localStorage.setItem(STORAGE_KEY_OFFSET, String(this.offsetMs));
      localStorage.setItem(STORAGE_KEY_LAST_SYNC, String(this.lastSyncAt));
      if (this.maxKnownTimestamp > 0) {
        localStorage.setItem(STORAGE_KEY_MAX_TIME, String(this.maxKnownTimestamp));
      }
    } catch {
      // Ignorar
    }
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notifyListeners() {
    this.listeners.forEach((fn) => {
      try {
        fn();
      } catch {}
    });
  }

  private applyServerTime(accurateServerTime: number, deviceEndTime: number) {
    this.offsetMs = Math.round(accurateServerTime - deviceEndTime);
    this.lastSyncAt = Date.now();
    this.maxKnownTimestamp = accurateServerTime;
    this.savePersistedState();
    this.notifyListeners();
  }

  /**
   * Consulta la hora atómica oficial de la red mediante múltiples fuentes con fallback:
   * 1. timeapi.io (Hora oficial de República Dominicana en JSON, CORS abierto *)
   * 2. Petición same-origin (sin restricción CORS, encabezado 'Date' del servidor de la app)
   */
  public async syncServerTime(): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    if (this.isSyncing) return false;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return false;

    this.isSyncing = true;
    try {
      const startTime = Date.now();

      // Fuente 1: timeapi.io para zona horaria de República Dominicana (America/Santo_Domingo)
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 4000);
        const res = await fetch('https://timeapi.io/api/time/current/zone?timeZone=America%2FSanto_Domingo', {
          signal: controller.signal,
          cache: 'no-store'
        });
        clearTimeout(timeoutId);

        if (res.ok) {
          const data = await res.json();
          if (data && data.year && data.month && data.day) {
            // Construir fecha ISO en zona horaria GMT-4 (República Dominicana)
            const iso = `${data.year}-${String(data.month).padStart(2, '0')}-${String(data.day).padStart(2, '0')}T${String(data.hour).padStart(2, '0')}:${String(data.minute).padStart(2, '0')}:${String(data.seconds).padStart(2, '0')}.${String(data.milliSeconds || 0).padStart(3, '0')}-04:00`;
            const serverEpoch = new Date(iso).getTime();
            const endTime = Date.now();
            if (!isNaN(serverEpoch) && serverEpoch > 1700000000000) {
              const latency = Math.max(0, (endTime - startTime) / 2);
              const accurateServerTime = serverEpoch + latency;
              this.applyServerTime(accurateServerTime, endTime);
              return true;
            }
          }
        }
      } catch (errApi) {
        console.warn('[TimeSyncService] Fallback de timeapi.io:', errApi);
      }

      // Fuente 2: Servidor de la aplicación (Same-origin para leer encabezado 'date' sin restricción CORS)
      try {
        const originUrl = window.location.origin || window.location.href;
        const res = await fetch(originUrl, {
          method: 'HEAD',
          cache: 'no-store'
        });
        const endTime = Date.now();
        const dateHeader = res.headers.get('date');
        if (dateHeader) {
          const serverEpoch = new Date(dateHeader).getTime();
          if (!isNaN(serverEpoch) && serverEpoch > 1700000000000) {
            const latency = Math.max(0, (endTime - startTime) / 2);
            const accurateServerTime = serverEpoch + latency;
            this.applyServerTime(accurateServerTime, endTime);
            return true;
          }
        }
      } catch (errOrigin) {
        console.warn('[TimeSyncService] Fallback de origen local:', errOrigin);
      }
    } catch (err) {
      console.warn('[TimeSyncService] Error general sincronizando hora:', err);
    } finally {
      this.isSyncing = false;
    }
    return false;
  }

  /**
   * Retorna si el reloj del dispositivo tiene un desfase notable (> 2 minutos) respecto a la hora real.
   */
  public isClockSkewed(): boolean {
    return Math.abs(this.offsetMs) >= SKEW_THRESHOLD_MS;
  }

  public getOffsetMs(): number {
    return this.offsetMs;
  }

  public getOffsetMinutes(): number {
    return Math.round(this.offsetMs / 60000);
  }

  public getOffsetDays(): number {
    return Math.round(this.offsetMs / (86400000));
  }

  /**
   * Obtiene la fecha y hora oficial actual (Date), corregida con el desfase atómico de la red.
   */
  public now(): Date {
    const rawNow = Date.now();
    let adjusted = rawNow + this.offsetMs;

    // Solo si el dispositivo no tiene sincronización y la fecha local es anacrónica (< 2024, reseteo a 1970)
    if (this.lastSyncAt === 0 && rawNow < 1704067200000 && this.maxKnownTimestamp > 0) {
      adjusted = this.maxKnownTimestamp + 1000;
    }

    return new Date(adjusted);
  }

  /**
   * Retorna la fecha y hora actual oficial en formato ISO-8601 (ej. '2026-10-24T19:10:00.000Z')
   */
  public nowIso(): string {
    return this.now().toISOString();
  }

  /**
   * Retorna la fecha y hora actual oficial formateada para República Dominicana (es-DO)
   */
  public nowLocaleString(): string {
    try {
      return this.now().toLocaleString('es-DO', {
        timeZone: 'America/Santo_Domingo',
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
        second: 'numeric',
        hour12: true
      });
    } catch {
      return this.now().toLocaleString('es-DO');
    }
  }

  /**
   * Permite registrar timestamps conocidos de la base de datos sin contaminar con fechas del futuro
   */
  public registerKnownTimestamp(isoOrEpoch: string | number) {
    if (this.lastSyncAt > 0 && Date.now() - this.lastSyncAt < 3600000) {
      return;
    }
    const ts = typeof isoOrEpoch === 'string' ? new Date(isoOrEpoch).getTime() : isoOrEpoch;
    if (!isNaN(ts) && ts > this.maxKnownTimestamp && ts < Date.now() + 86400000) {
      this.maxKnownTimestamp = ts;
      this.savePersistedState();
    }
  }
}

export const timeSyncService = new TimeSyncService();
