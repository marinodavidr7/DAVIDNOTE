// src/services/timeSyncService.ts
// Servicio de Sincronización de Tiempo de Red para Súper Colmado DAVID
// Protege el registro de fiados y abonos garantizando fecha y hora precisas sin
// dependencias inestables de APIs externas ni desfases artificiales.

const STORAGE_KEY_OFFSET = 'colmado_network_clock_offset_ms';
const STORAGE_KEY_LAST_SYNC = 'colmado_last_synced_server_time';
const STORAGE_KEY_MAX_TIME = 'colmado_max_known_timestamp';

// Solo considerar desalineado si el desfase es real y significativo (> 15 minutos)
const SKEW_THRESHOLD_MS = 15 * 60 * 1000;

class TimeSyncService {
  private offsetMs = 0;
  private lastSyncAt = 0;
  private maxKnownTimestamp = 0;
  private isSyncing = false;
  private listeners: Set<() => void> = new Set();
  private syncInterval: any = null;

  constructor() {
    this.purgeCorruptedState();
    this.loadPersistedState();

    if (typeof window !== 'undefined') {
      // Sincronizar suavemente con el servidor propio (same-origin) al cargar
      void this.syncServerTime();

      window.addEventListener('online', () => {
        void this.syncServerTime();
      });

      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          void this.syncServerTime();
        }
      });

      // Verificación periódica cada 15 minutos
      this.syncInterval = setInterval(() => {
        void this.syncServerTime();
      }, 15 * 60 * 1000);
    }
  }

  /**
   * Elimina cualquier desfase corrupto o artificial heredado de versiones anteriores
   * (como el desfase de +16 horas o -6355 min generado por timeapi.io).
   */
  private purgeCorruptedState() {
    try {
      if (typeof localStorage === 'undefined') return;
      const savedOffset = localStorage.getItem(STORAGE_KEY_OFFSET);
      if (savedOffset !== null) {
        const val = Number(savedOffset);
        // Si el desfase guardado supera los 10 minutos o no es numérico, es artificial/corrupto: purgarlo
        if (isNaN(val) || Math.abs(val) > 10 * 60 * 1000) {
          localStorage.removeItem(STORAGE_KEY_OFFSET);
          localStorage.removeItem(STORAGE_KEY_LAST_SYNC);
          this.offsetMs = 0;
        }
      }
    } catch {
      // Ignorar errores de acceso
    }
  }

  private loadPersistedState() {
    try {
      if (typeof localStorage === 'undefined') return;
      const savedOffset = localStorage.getItem(STORAGE_KEY_OFFSET);
      if (savedOffset !== null) {
        const val = Number(savedOffset);
        // Descartar si es un valor anómalo
        if (!isNaN(val) && Math.abs(val) <= 10 * 60 * 1000) {
          this.offsetMs = val;
        } else {
          localStorage.removeItem(STORAGE_KEY_OFFSET);
          this.offsetMs = 0;
        }
      }
      const savedSync = localStorage.getItem(STORAGE_KEY_LAST_SYNC);
      if (savedSync !== null) {
        this.lastSyncAt = Number(savedSync) || 0;
      }
      const savedMax = localStorage.getItem(STORAGE_KEY_MAX_TIME);
      if (savedMax !== null) {
        const val = Number(savedMax) || 0;
        if (val > Date.now() + 86400000) {
          localStorage.removeItem(STORAGE_KEY_MAX_TIME);
          this.maxKnownTimestamp = 0;
        } else {
          this.maxKnownTimestamp = val;
        }
      }
    } catch {
      // Ignorar
    }
  }

  private savePersistedState() {
    try {
      if (typeof localStorage === 'undefined') return;
      if (Math.abs(this.offsetMs) > 0) {
        localStorage.setItem(STORAGE_KEY_OFFSET, String(this.offsetMs));
      } else {
        localStorage.removeItem(STORAGE_KEY_OFFSET);
      }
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

  /**
   * Restablece el desfase a cero de inmediato y limpia el almacenamiento persistente.
   */
  public resetOffset() {
    this.offsetMs = 0;
    this.lastSyncAt = Date.now();
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(STORAGE_KEY_OFFSET);
        localStorage.removeItem(STORAGE_KEY_LAST_SYNC);
      }
    } catch {}
    this.notifyListeners();
  }

  /**
   * Sincronización segura de tiempo mediante la cabecera 'Date' del servidor de origen (same-origin).
   * NO depende de servicios externos como timeapi.io que provocan desfases artificiales de +16h.
   */
  public async syncServerTime(): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    if (this.isSyncing) return false;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return false;

    // Si ya se sincronizó en los últimos 15 minutos, evitar peticiones innecesarias
    if (this.lastSyncAt > 0 && Date.now() - this.lastSyncAt < 15 * 60 * 1000) {
      return true;
    }

    this.isSyncing = true;
    try {
      const startTime = Date.now();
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
          const calculatedOffset = Math.round(accurateServerTime - endTime);

          // Si la diferencia es menor a 5 minutos, confiar en el reloj del sistema (offset 0)
          // para no añadir desfases innecesarios a los fiados.
          if (Math.abs(calculatedOffset) < 5 * 60 * 1000) {
            this.offsetMs = 0;
          } else if (Math.abs(calculatedOffset) < 12 * 60 * 60 * 1000) {
            // Solo registrar desfase si es razonable (< 12 horas) y comprobado
            this.offsetMs = calculatedOffset;
          } else {
            // Si el desfase es gigantesco (> 12h), descartarlo por ser anómalo
            this.offsetMs = 0;
          }

          this.lastSyncAt = Date.now();
          this.maxKnownTimestamp = Math.max(this.maxKnownTimestamp, accurateServerTime);
          this.savePersistedState();
          this.notifyListeners();
          return true;
        }
      }
    } catch {
      // En modo offline o si falla la petición HEAD, mantener la hora del dispositivo sin alterar
    } finally {
      this.isSyncing = false;
    }
    return false;
  }

  /**
   * Retorna true únicamente si el reloj del dispositivo tiene un desfase verificado y severo (> 15 min).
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
   * Obtiene la fecha y hora actual (Date).
   * Por defecto coincide exactamente con la hora real del dispositivo, evitando sumas artificiales.
   */
  public now(): Date {
    const rawNow = Date.now();
    let adjusted = rawNow + this.offsetMs;

    // Solo si el reloj local es anacrónico (< 2024, reseteado a 1970) y conocemos un timestamp previo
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
   * Retorna la fecha y hora actual formateada respetando la zona horaria del dispositivo
   */
  public nowLocaleString(): string {
    try {
      const tz = typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Santo_Domingo' : 'America/Santo_Domingo';
      return this.now().toLocaleString('es-DO', {
        timeZone: tz,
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
   * Registra timestamps conocidos de la base de datos sin contaminar con fechas futuras.
   */
  public registerKnownTimestamp(isoOrEpoch: string | number) {
    const ts = typeof isoOrEpoch === 'string' ? new Date(isoOrEpoch).getTime() : isoOrEpoch;
    if (!isNaN(ts) && ts > this.maxKnownTimestamp && ts < Date.now() + 60000) {
      this.maxKnownTimestamp = ts;
      this.savePersistedState();
    }
  }
}

export const timeSyncService = new TimeSyncService();
