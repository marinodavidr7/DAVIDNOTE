/* Control accesible tipo "select con búsqueda" (combobox) — tema oscuro MDRPost.
   Dos modos:
   - por defecto: selecciona de opciones (Departamento, Categoría, Unidad)
   - allowFreeText: texto libre + sugerencias (Subcategoría, Marca)
*/

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check as LuCheck, ChevronDown as LuChevronDown, Search as LuSearch, Plus as LuPlus } from 'lucide-react';

export interface BuscaSelectProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
  placeholder?: string;
  required?: boolean;
  'aria-label'?: string;
  allowFreeText?: boolean;
}

const norm = (v: string) =>
  String(v || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim();

interface Item {
  id: string;
  value: string;
  label: string;
  isCreate: boolean;
}

export const BuscaSelect: React.FC<BuscaSelectProps> = ({
  id,
  value,
  onChange,
  options,
  placeholder = 'Seleccione…',
  required = false,
  'aria-label': ariaLabel,
  allowFreeText = false,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(allowFreeText ? value : '');
  const [highlight, setHighlight] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listId = `${id}-listbox`;

  // Modo texto libre: reflejar cambios externos del valor (p.ej. al editar un producto)
  useEffect(() => {
    if (allowFreeText) setQuery(value);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const q = query ? norm(query) : '';
  const filtered = useMemo(() => {
    if (!query.trim()) return options;
    return options.filter((o) => norm(o).includes(norm(query)));
  }, [query, options]);

  const items = useMemo<Item[]>(() => {
    const base = filtered.map((o) => ({ id: o, value: o, label: o, isCreate: false as const }));
    const trimmed = query.trim();
    const exact = filtered.some((o) => norm(o) === norm(trimmed));
    if (allowFreeText && trimmed && !exact) {
      return [{ id: '__create__', value: trimmed, label: `Crear «${trimmed}»`, isCreate: true as const }, ...base];
    }
    return base;
  }, [filtered, query, allowFreeText]);

  const selectedIndexInDisplay = useMemo(
    () => items.findIndex((it) => it.value === value),
    [items, value]
  );

  useEffect(() => {
    if (!open) return;
    if (allowFreeText) {
      setHighlight(selectedIndexInDisplay >= 0 ? selectedIndexInDisplay : 0);
    } else {
      setQuery('');
      setHighlight(0);
      requestAnimationFrame(() => searchRef.current?.focus());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDocMouseDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyGlobal = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDocMouseDown, true);
    window.addEventListener('keydown', onKeyGlobal);
    return () => {
      document.removeEventListener('mousedown', onDocMouseDown, true);
      window.removeEventListener('keydown', onKeyGlobal);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const el = listRef.current?.querySelector<HTMLElement>(`[data-index="${highlight}"]`);
    if (el) el.scrollIntoView({ block: 'nearest' });
  }, [highlight, open]);

  const openList = () => setOpen(true);
  const closeList = () => setOpen(false);

  const select = (item: Item) => {
    onChange(item.value);
    if (allowFreeText) setQuery(item.value);
    closeList();
  };

  const onButtonKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openList();
    } else if (e.key === 'Escape') {
      closeList();
    }
  };

  const onInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlight((h) => (items.length === 0 ? 0 : Math.min(h + 1, items.length - 1)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlight((h) => (items.length === 0 ? 0 : Math.max(h - 1, 0)));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (items[highlight]) select(items[highlight]);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setHighlight(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setHighlight(Math.max(0, items.length - 1));
    } else if (e.key === 'Escape') {
      closeList();
    }
  };

  const activeOptionId = items[highlight] !== undefined ? `${id}-opt-${highlight}` : undefined;

  const list = (
    <div className="bs-panel" role="presentation">
      {!allowFreeText && (
        <div className="bs-search">
          <LuSearch size={15} strokeWidth={2.4} aria-hidden="true" />
          <input
            ref={searchRef}
            type="text"
            className="bs-search-input"
            placeholder="Buscar…"
            aria-label="Buscar opción"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setHighlight(0);
            }}
            onKeyDown={onInputKeyDown}
            autoComplete="off"
            spellCheck={false}
          />
        </div>
      )}
      <div className="bs-list" role="listbox" id={listId} ref={listRef} aria-label={ariaLabel}>
        {items.length === 0 && <div className="bs-empty">Sin coincidencias</div>}
        {items.map((item, i) => {
          const selected = item.value === value;
          const hl = i === highlight;
          return (
            <div
              key={item.id}
              id={`${id}-opt-${i}`}
              data-index={i}
              role="option"
              aria-selected={selected}
              className={`bs-option${hl ? ' bs-option--hl' : ''}${selected ? ' bs-option--selected' : ''}${item.isCreate ? ' bs-option--create' : ''}`}
              onMouseEnter={() => setHighlight(i)}
              onClick={() => select(item)}
            >
              {item.isCreate && <LuPlus size={14} strokeWidth={2.6} className="bs-option-create-icon" aria-hidden="true" />}
              <span className="bs-option-text">{item.label}</span>
              {selected && !item.isCreate && <LuCheck size={15} strokeWidth={2.6} className="bs-option-check" aria-hidden="true" />}
            </div>
          );
        })}
      </div>
    </div>
  );

  if (allowFreeText) {
    return (
      <div className="bs-select" ref={rootRef}>
        <div className={`bs-trigger bs-free-wrap${open ? ' bs-trigger--open' : ''}`}>
          <input
            id={id}
            type="text"
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-activedescendant={open ? activeOptionId : undefined}
            aria-autocomplete="list"
            aria-required={required || undefined}
            aria-label={ariaLabel}
            className="bs-trigger-input"
            placeholder={placeholder}
            value={query}
            onChange={(e) => {
              const v = e.target.value;
              setQuery(v);
              onChange(v);
              setOpen(true);
              setHighlight(0);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={onInputKeyDown}
            autoComplete="off"
            spellCheck={false}
          />
          <button
            type="button"
            tabIndex={-1}
            aria-label={open ? 'Cerrar lista' : 'Abrir lista'}
            className="bs-chev-btn"
            onMouseDown={(e) => {
              e.preventDefault();
              setOpen((v) => !v);
            }}
          >
            <LuChevronDown size={18} strokeWidth={2.2} className={`bs-chevron${open ? ' bs-chevron--up' : ''}`} />
          </button>
        </div>
        {open && list}
      </div>
    );
  }

  return (
    <div className="bs-select" ref={rootRef}>
      <button
        type="button"
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? activeOptionId : undefined}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        aria-required={required || undefined}
        className={`bs-trigger${open ? ' bs-trigger--open' : ''}${required ? ' bs-trigger--required' : ''}`}
        onClick={() => (open ? closeList() : openList())}
        onKeyDown={onButtonKeyDown}
      >
        <span className={`bs-value${value ? '' : ' bs-value--placeholder'}`}>
          {value || placeholder}
        </span>
        <span className={`bs-chevron${open ? ' bs-chevron--up' : ''}`} aria-hidden="true">
          <LuChevronDown size={18} strokeWidth={2.2} />
        </span>
      </button>

      {open && list}
    </div>
  );
};

export default BuscaSelect;
