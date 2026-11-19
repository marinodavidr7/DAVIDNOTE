/**
 * Crea una función con retardo (debounce): ejecuta `fn` solo después de que
 * pasen `delayMs` sin nuevas invocaciones. Útil para evitar consultas por tecla.
 */
export interface DebouncedFunction<TArgs extends unknown[]> {
  (...args: TArgs): void;
  cancel: () => void;
  flush: (...args: TArgs) => void;
  pending: () => boolean;
}

export function debounce<TArgs extends unknown[]>(
  fn: (...args: TArgs) => void,
  delayMs: number
): DebouncedFunction<TArgs> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastArgs: TArgs | null = null;

  const debounced = ((...args: TArgs) => {
    lastArgs = args;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      const argsToUse = lastArgs;
      lastArgs = null;
      if (argsToUse) fn(...argsToUse);
    }, delayMs);
  }) as DebouncedFunction<TArgs>;

  debounced.cancel = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    lastArgs = null;
  };

  debounced.flush = (...args: TArgs) => {
    if (timer) clearTimeout(timer);
    timer = null;
    lastArgs = null;
    fn(...args);
  };

  debounced.pending = () => timer !== null;

  return debounced;
}
