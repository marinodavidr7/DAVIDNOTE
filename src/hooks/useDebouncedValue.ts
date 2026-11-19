import { useEffect, useState } from 'react';

/**
 * Devuelve una versión diferida de `value` que solo se actualiza tras `delayMs`
 * sin cambios. Ideal para disparar búsquedas remotas sin consultar por tecla.
 */
export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}
