/**
 * Utilidad para deduplicar peticiones/promesas concurrentes por clave.
 * Si ya hay una ejecución en vuelo para la misma clave, reutiliza su promesa
 * (evita llamadas duplicadas por doble clic, re-renders, eventos múltiples, etc.).
 */

export interface DedupeOptions {
  /** Si es true, ignora la petición en vuelo y fuerza una nueva ejecución. */
  force?: boolean;
}

export type AsyncTask<T> = () => Promise<T>;

export interface InFlightDedupe {
  run<T>(key: string, task: AsyncTask<T>, options?: DedupeOptions): Promise<T>;
  has(key: string): boolean;
  clear(key?: string): void;
}

export function createInFlightDedupe(): InFlightDedupe {
  const inFlight = new Map<string, Promise<unknown>>();

  return {
    run<T>(key: string, task: AsyncTask<T>, options?: DedupeOptions): Promise<T> {
      if (!options?.force) {
        const existing = inFlight.get(key) as Promise<T> | undefined;
        if (existing) return existing;
      }

      const promise = Promise.resolve()
        .then(task)
        .finally(() => {
          // Solo elimina si sigue siendo la misma promesa (evita borrar una forzada posterior).
          if (inFlight.get(key) === promise) {
            inFlight.delete(key);
          }
        });

      inFlight.set(key, promise as Promise<unknown>);
      return promise;
    },

    has(key: string): boolean {
      return inFlight.has(key);
    },

    clear(key?: string): void {
      if (typeof key === 'string') {
        inFlight.delete(key);
      } else {
        inFlight.clear();
      }
    },
  };
}

/** Instancia compartida para deduplicación global ad-hoc. */
export const globalRequestDedupe = createInFlightDedupe();
