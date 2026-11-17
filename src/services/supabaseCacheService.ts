/**
 * supabaseCacheService.ts
 * Capa de caché persistente (IndexedDB + fallback/espejo seguro en localStorage)
 * para consultas a Supabase con patrón Stale-While-Revalidate:
 * permite hidratación instantánea (<10ms) mientras se refresca en segundo plano.
 */

const DB_NAME = 'colmapp_supabase_cache_v1';
const STORE_NAME = 'cache_entries';
const DB_VERSION = 1;

export interface CacheEntry<T = any> {
  key: string;
  data: T;
  updatedAt: number;
}

const CACHE_KEYS = {
  PRODUCTOS_REAL: 'productos_real',
  PRODUCTOS_DEMO: 'productos_demo',
  VENTAS_REAL: 'ventas_real',
  GASTOS_REAL: 'gastos_real',
  CORE_PULL: 'core_pull_snapshot',
} as const;

export interface CorePullSnapshot {
  clientes: any[];
  autorizados: any[];
  movimientos: any[];
  usuarios: any[];
  datosColmado?: any;
  updatedAt: number;
}

class SupabaseCacheService {
  private dbPromise: Promise<IDBDatabase | null> | null = null;
  private memoryCache = new Map<string, CacheEntry<any>>();

  private getDb(): Promise<IDBDatabase | null> {
    if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
      return Promise.resolve(null);
    }
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise<IDBDatabase | null>((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'key' });
          }
        };
        req.onsuccess = () => {
          const db = req.result;
          db.onversionchange = () => {
            try {
              db.close();
            } catch {}
            this.dbPromise = null;
          };
          resolve(db);
        };
        req.onerror = () => {
          this.dbPromise = null;
          resolve(null);
        };
        req.onblocked = () => {
          resolve(null);
        };
      } catch {
        this.dbPromise = null;
        resolve(null);
      }
    });

    return this.dbPromise;
  }

  public async getEntry<T>(key: string): Promise<CacheEntry<T> | null> {
    const mem = this.memoryCache.get(key);
    if (mem) return mem as CacheEntry<T>;

    const db = await this.getDb();
    if (!db) return null;

    return new Promise<CacheEntry<T> | null>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(key);
        req.onsuccess = () => {
          const res = req.result as CacheEntry<T> | undefined;
          if (res && res.data !== undefined) {
            this.memoryCache.set(key, res);
            resolve(res);
          } else {
            resolve(null);
          }
        };
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  public async setEntry<T>(key: string, data: T): Promise<void> {
    const entry: CacheEntry<T> = {
      key,
      data,
      updatedAt: Date.now(),
    };
    this.memoryCache.set(key, entry);

    const db = await this.getDb();
    if (!db) return;

    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.put(entry);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  public async removeEntry(key: string): Promise<void> {
    this.memoryCache.delete(key);
    const db = await this.getDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  /**
   * Escritura tolerante a cuota en localStorage para productos:
   * si las imágenes Base64 exceden los 5MB de localStorage, guarda el catálogo ligero en localStorage
   * mientras IndexedDB conserva 100% del catálogo con imágenes.
   */
  public writeProductosLocalStorageSafe(productos: any[], isDemo: boolean): void {
    if (typeof localStorage === 'undefined') return;
    const storageKey = isDemo ? 'mdr_pos_demo_products' : 'mdr_pos_real_products';
    const compactIfNeeded = () =>
      productos.map((p) => {
        if (typeof p?.imagen === 'string' && p.imagen.startsWith('data:image/') && p.imagen.length > 2048) {
          return { ...p, imagen: '' };
        }
        return p;
      });
    try {
      if (productos.length > 1500) {
        localStorage.setItem(storageKey, JSON.stringify(compactIfNeeded()));
      } else {
        localStorage.setItem(storageKey, JSON.stringify(productos));
      }
    } catch {
      try {
        localStorage.setItem(storageKey, JSON.stringify(compactIfNeeded()));
      } catch {}
    }
  }

  public async getProductos(isDemo = false): Promise<any[] | null> {
    const key = isDemo ? CACHE_KEYS.PRODUCTOS_DEMO : CACHE_KEYS.PRODUCTOS_REAL;
    const entry = await this.getEntry<any[]>(key);
    if (entry && Array.isArray(entry.data) && entry.data.length > 0) {
      return entry.data;
    }

    if (typeof localStorage !== 'undefined') {
      const storageKey = isDemo ? 'mdr_pos_demo_products' : 'mdr_pos_real_products';
      try {
        const raw = localStorage.getItem(storageKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > 0) {
            return parsed;
          }
        }
      } catch {}
    }

    return null;
  }

  public async setProductos(productos: any[], isDemo = false): Promise<void> {
    if (!Array.isArray(productos)) return;
    const key = isDemo ? CACHE_KEYS.PRODUCTOS_DEMO : CACHE_KEYS.PRODUCTOS_REAL;
    this.writeProductosLocalStorageSafe(productos, isDemo);
    await this.setEntry(key, productos);
  }

  public async upsertProducto(producto: any, isDemo = false): Promise<void> {
    if (!producto || producto.id === undefined) return;
    const actuales = (await this.getProductos(isDemo)) || [];
    const idx = actuales.findIndex((p) => Number(p.id) === Number(producto.id));
    const siguiente =
      idx >= 0
        ? actuales.map((p, i) => (i === idx ? { ...p, ...producto } : p))
        : [producto, ...actuales];
    await this.setProductos(siguiente, isDemo);
  }

  public async removeProducto(productoId: number, isDemo = false): Promise<void> {
    const actuales = await this.getProductos(isDemo);
    if (!actuales) return;
    const filtrados = actuales.filter((p) => Number(p.id) !== Number(productoId));
    await this.setProductos(filtrados, isDemo);
  }

  public async getVentas(): Promise<any[] | null> {
    const entry = await this.getEntry<any[]>(CACHE_KEYS.VENTAS_REAL);
    if (entry && Array.isArray(entry.data)) {
      return entry.data;
    }
    if (typeof localStorage !== 'undefined') {
      try {
        const raw = localStorage.getItem('mdr_ventas_history_tsx');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {}
    }
    return null;
  }

  public async setVentas(ventas: any[]): Promise<void> {
    if (!Array.isArray(ventas)) return;
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem('mdr_ventas_history_tsx', JSON.stringify(ventas));
      } catch {}
    }
    await this.setEntry(CACHE_KEYS.VENTAS_REAL, ventas);
  }

  public async getGastos(): Promise<any[] | null> {
    const entry = await this.getEntry<any[]>(CACHE_KEYS.GASTOS_REAL);
    if (entry && Array.isArray(entry.data)) {
      return entry.data;
    }
    if (typeof localStorage !== 'undefined') {
      try {
        const raw = localStorage.getItem('colmapp_gastos_operativos');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch {}
    }
    return null;
  }

  public async setGastos(gastos: any[]): Promise<void> {
    if (!Array.isArray(gastos)) return;
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem('colmapp_gastos_operativos', JSON.stringify(gastos));
      } catch {}
    }
    await this.setEntry(CACHE_KEYS.GASTOS_REAL, gastos);
  }

  public async getCorePullSnapshot(): Promise<CorePullSnapshot | null> {
    const entry = await this.getEntry<CorePullSnapshot>(CACHE_KEYS.CORE_PULL);
    return entry?.data || null;
  }

  public async setCorePullSnapshot(snapshot: CorePullSnapshot): Promise<void> {
    await this.setEntry(CACHE_KEYS.CORE_PULL, snapshot);
  }

  /**
   * Huella ligera para detectar si el catálogo remoto difiere del actual y evitar re-renders innecesarios.
   */
  public calcularHuellaProductos(productos: any[]): string {
    if (!Array.isArray(productos) || productos.length === 0) return '0';
    let sumIds = 0;
    let sumPrecios = 0;
    let sumStock = 0;
    let maxUpdated = '';
    let conImg = 0;
    for (let i = 0; i < productos.length; i++) {
      const p = productos[i];
      sumIds += Number(p?.id) || 0;
      sumPrecios += Math.round((Number(p?.precio) || 0) * 100);
      sumStock += Math.round((Number(p?.stock) || 0) * 100);
      if (p?.imagen) conImg++;
      const upd = String(p?.updated_at || '');
      if (upd > maxUpdated) maxUpdated = upd;
    }
    return `${productos.length}:${sumIds}:${sumPrecios}:${sumStock}:${conImg}:${maxUpdated}`;
  }
}

export const supabaseCache = new SupabaseCacheService();
