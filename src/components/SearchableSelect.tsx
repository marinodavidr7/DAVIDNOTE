import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent
} from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';

export interface SearchableSelectOption {
  value: string;
  label: string;
  meta?: string;
  keywords?: string;
}

type Accent = 'blue' | 'emerald' | 'purple' | 'indigo';

interface SearchableSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SearchableSelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  accent?: Accent;
  ariaLabel?: string;
}

const ACCENTS: Record<
  Accent,
  { border: string; ring: string; icon: string; active: string; check: string; hover: string }
> = {
  blue: {
    border: 'border-blue-500',
    ring: 'focus:ring-blue-100',
    icon: 'text-blue-500',
    active: 'bg-blue-50 text-blue-900',
    check: 'text-blue-600',
    hover: 'hover:bg-blue-50/60'
  },
  emerald: {
    border: 'border-emerald-500',
    ring: 'focus:ring-emerald-100',
    icon: 'text-emerald-500',
    active: 'bg-emerald-50 text-emerald-900',
    check: 'text-emerald-600',
    hover: 'hover:bg-emerald-50/60'
  },
  purple: {
    border: 'border-purple-500',
    ring: 'focus:ring-purple-100',
    icon: 'text-purple-500',
    active: 'bg-purple-50 text-purple-900',
    check: 'text-purple-600',
    hover: 'hover:bg-purple-50/60'
  },
  indigo: {
    border: 'border-indigo-500',
    ring: 'focus:ring-indigo-100',
    icon: 'text-indigo-500',
    active: 'bg-indigo-50 text-indigo-900',
    check: 'text-indigo-600',
    hover: 'hover:bg-indigo-50/60'
  }
};

const normalizar = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export const SearchableSelect = ({
  value,
  onChange,
  options,
  placeholder = 'Seleccione una opción...',
  searchPlaceholder = 'Escriba para buscar...',
  emptyText = 'No se encontraron resultados.',
  disabled = false,
  accent = 'blue',
  ariaLabel
}: SearchableSelectProps) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlighted, setHighlighted] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listboxId = useId();
  const colors = ACCENTS[accent];

  const selected = options.find(option => option.value === value) || null;

  const filtered = useMemo(() => {
    const queryLimpia = query.trim();
    if (!queryLimpia || (selected && queryLimpia === selected.label)) return options;

    const termino = normalizar(queryLimpia);
    return options.filter(option =>
      normalizar([option.label, option.meta, option.keywords].filter(Boolean).join(' ')).includes(termino)
    );
  }, [options, query, selected]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: Event) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const option = listRef.current?.querySelector<HTMLElement>(`[data-index="${highlighted}"]`);
    option?.scrollIntoView({ block: 'nearest' });
  }, [highlighted, open]);

  useEffect(() => {
    if (highlighted >= filtered.length) {
      setHighlighted(Math.max(0, filtered.length - 1));
    }
  }, [filtered.length, highlighted]);

  const abrirLista = () => {
    if (disabled || open) return;
    setQuery(selected?.label || '');
    setHighlighted(Math.max(0, options.findIndex(option => option.value === value)));
    setOpen(true);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
  };

  const cerrarLista = () => {
    setOpen(false);
    setQuery('');
  };

  const seleccionar = (option: SearchableSelectOption) => {
    onChange(option.value);
    setOpen(false);
    setQuery('');
    inputRef.current?.focus();
  };

  const limpiar = (event: ReactMouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    onChange('');
    setOpen(false);
    setQuery('');
    inputRef.current?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!open) {
        abrirLista();
      } else {
        setHighlighted(prev => Math.min(filtered.length - 1, prev + 1));
      }
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        abrirLista();
      } else {
        setHighlighted(prev => Math.max(0, prev - 1));
      }
      return;
    }

    if (event.key === 'Enter') {
      if (!open) return;
      event.preventDefault();
      const option = filtered[highlighted];
      if (option) seleccionar(option);
      return;
    }

    if (event.key === 'Escape') {
      if (!open) return;
      event.preventDefault();
      cerrarLista();
      return;
    }

    if (event.key === 'Tab') {
      setOpen(false);
    }
  };

  return (
    <div ref={rootRef} className="relative">
      <Search
        className={`pointer-events-none absolute left-4 top-1/2 z-10 h-4 w-4 -translate-y-1/2 ${colors.icon}`}
      />

      <input
        ref={inputRef}
        type="text"
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-controls={listboxId}
        aria-autocomplete="list"
        aria-activedescendant={open && filtered[highlighted] ? `${listboxId}-option-${highlighted}` : undefined}
        autoComplete="off"
        spellCheck={false}
        disabled={disabled}
        value={open ? query : selected?.label || ''}
        placeholder={open ? searchPlaceholder : placeholder}
        onFocus={abrirLista}
        onClick={() => {
          if (!open) abrirLista();
        }}
        onChange={event => {
          setQuery(event.target.value);
          setOpen(true);
          setHighlighted(0);
        }}
        onKeyDown={handleKeyDown}
        className={`w-full rounded-2xl border-2 bg-white py-3.5 pl-11 pr-20 text-sm font-semibold text-slate-800 outline-none transition focus:ring-4 ${
          open ? colors.border : 'border-slate-200'
        } ${colors.ring} ${disabled ? 'cursor-not-allowed bg-slate-50 text-slate-400' : 'cursor-text'}`}
      />

      <div className="absolute right-2 top-1/2 z-10 flex -translate-y-1/2 items-center gap-0.5">
        {selected && !disabled && (
          <button
            type="button"
            onMouseDown={event => event.preventDefault()}
            onClick={limpiar}
            className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition ${colors.hover} hover:text-slate-700`}
            title="Limpiar selección"
            aria-label="Limpiar selección"
          >
            <X className="h-4 w-4" />
          </button>
        )}
        <button
          type="button"
          onMouseDown={event => event.preventDefault()}
          onClick={() => {
            if (open) {
              cerrarLista();
            } else {
              abrirLista();
            }
          }}
          className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition ${colors.hover} hover:text-slate-700`}
          title={open ? 'Cerrar lista' : 'Abrir lista'}
          aria-label={open ? 'Cerrar lista' : 'Abrir lista'}
        >
          <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {open && (
        <div className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
          {filtered.length === 0 ? (
            <div className="px-4 py-5 text-center text-xs font-medium text-slate-500">
              {emptyText}
              {query.trim() && <span className="mt-1 block truncate font-bold text-slate-700">“{query.trim()}”</span>}
            </div>
          ) : (
            <>
              <ul ref={listRef} id={listboxId} role="listbox" className="max-h-64 overflow-y-auto p-1.5">
                {filtered.slice(0, 80).map((option, index) => {
                  const isSelected = option.value === value;
                  const isHighlighted = index === highlighted;

                  return (
                    <li
                      key={option.value}
                      id={`${listboxId}-option-${index}`}
                      data-index={index}
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setHighlighted(index)}
                      onClick={() => seleccionar(option)}
                      className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
                        isHighlighted ? colors.active : `text-slate-700 ${colors.hover}`
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold leading-snug">{option.label}</p>
                        {option.meta && (
                          <p
                            className={`text-xs font-semibold whitespace-nowrap tabular-nums mt-0.5 ${
                              isHighlighted ? 'text-current opacity-90' : 'text-slate-500'
                            }`}
                          >
                            {option.meta}
                          </p>
                        )}
                      </div>
                      {isSelected && <Check className={`h-4 w-4 shrink-0 ${colors.check}`} />}
                    </li>
                  );
                })}
              </ul>
              {filtered.length > 80 && (
                <div className="border-t border-slate-100 bg-slate-50 px-3 py-1.5 text-center text-[11px] font-semibold text-slate-500">
                  Mostrando 80 de {filtered.length} resultados — escribe para filtrar
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
