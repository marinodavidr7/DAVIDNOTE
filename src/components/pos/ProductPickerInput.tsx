import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import { ErpProducto } from './ProductFormModal';

interface ProductPickerInputProps {
  products: ErpProducto[];
  value: string | number;
  onSelect: (producto: ErpProducto) => void;
  onClear?: () => void;
  placeholder?: string;
  searchPlaceholder?: string;
  disabled?: boolean;
  formatMeta?: (p: ErpProducto) => string;
  maxResults?: number;
  compact?: boolean;
}

export const ProductPickerInput: React.FC<ProductPickerInputProps> = ({
  products,
  value,
  onSelect,
  onClear,
  placeholder = 'Seleccionar producto...',
  searchPlaceholder = 'Buscar por nombre, código o ID...',
  disabled = false,
  formatMeta,
  maxResults = 60,
  compact = false,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedProduct = useMemo(
    () => products.find((p) => String(p.id) === String(value)) || null,
    [products, value]
  );

  const { visible, totalMatches } = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    if (!q) {
      return {
        visible: products.slice(0, maxResults),
        totalMatches: products.length,
      };
    }
    const matched: ErpProducto[] = [];
    for (let i = 0; i < products.length; i++) {
      const p = products[i];
      if (
        (p.nombre || '').toLowerCase().includes(q) ||
        String(p.codigo_barras || '').toLowerCase().includes(q) ||
        String(p.id) === q
      ) {
        matched.push(p);
      }
    }
    return {
      visible: matched.slice(0, maxResults),
      totalMatches: matched.length,
    };
  }, [products, deferredQuery, maxResults]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: Event) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [open]);

  const handleOpen = () => {
    if (disabled) return;
    setOpen(true);
    setQuery('');
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  return (
    <div ref={rootRef} style={{ position: 'relative', width: '100%' }}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : handleOpen())}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          padding: compact ? '7px 10px' : '10px 12px',
          borderRadius: compact ? 8 : 10,
          background: '#0f172a',
          border: open ? '1px solid #38bdf8' : '1px solid #334155',
          color: selectedProduct ? '#f8fafc' : '#94a3b8',
          fontSize: compact ? '0.78rem' : '0.86rem',
          fontWeight: 700,
          cursor: disabled ? 'not-allowed' : 'pointer',
          opacity: disabled ? 0.6 : 1,
          textAlign: 'left',
          boxSizing: 'border-box',
        }}
      >
        <span
          style={{
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            flex: 1,
            minWidth: 0,
          }}
        >
          {selectedProduct
            ? `${selectedProduct.nombre}${formatMeta ? ` (${formatMeta(selectedProduct)})` : ''}`
            : placeholder}
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
          {selectedProduct && onClear && !disabled && (
            <span
              role="button"
              tabIndex={-1}
              onClick={(e) => {
                e.stopPropagation();
                onClear();
              }}
              style={{ color: '#94a3b8', display: 'inline-flex', padding: 2 }}
              title="Limpiar"
            >
              <X size={13} />
            </span>
          )}
          <ChevronDown
            size={15}
            style={{
              color: '#94a3b8',
              transform: open ? 'rotate(180deg)' : 'none',
              transition: 'transform 0.15s ease',
            }}
          />
        </span>
      </button>

      {open && (
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 'calc(100% + 4px)',
            zIndex: 9999,
            background: '#0f172a',
            border: '1px solid #3b82f6',
            borderRadius: 10,
            boxShadow: '0 14px 35px rgba(0, 0, 0, 0.75)',
            overflow: 'hidden',
            minWidth: compact ? 260 : undefined,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 10px',
              borderBottom: '1px solid #1e293b',
              background: '#090e1a',
            }}
          >
            <Search size={14} style={{ color: '#64748b', flexShrink: 0 }} />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholder}
              style={{
                width: '100%',
                background: 'transparent',
                border: 'none',
                outline: 'none',
                color: '#f8fafc',
                fontSize: '0.82rem',
                fontWeight: 600,
              }}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#94a3b8',
                  cursor: 'pointer',
                  padding: 2,
                  display: 'flex',
                }}
              >
                <X size={13} />
              </button>
            )}
          </div>

          <div style={{ maxHeight: 240, overflowY: 'auto' }}>
            {visible.length === 0 ? (
              <div style={{ padding: '14px 12px', textAlign: 'center', color: '#94a3b8', fontSize: '0.78rem' }}>
                No se encontraron productos
              </div>
            ) : (
              visible.map((p) => {
                const isSelected = String(p.id) === String(value);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      onSelect(p);
                      setOpen(false);
                      setQuery('');
                    }}
                    style={{
                      width: '100%',
                      textAlign: 'left',
                      padding: '8px 12px',
                      border: 'none',
                      borderBottom: '1px solid rgba(255,255,255,0.05)',
                      background: isSelected ? 'rgba(59, 130, 246, 0.2)' : 'transparent',
                      color: isSelected ? '#93c5fd' : '#f1f5f9',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 2,
                    }}
                  >
                    <span style={{ fontSize: '0.82rem', fontWeight: 700, lineHeight: 1.25 }}>
                      {p.nombre}
                    </span>
                    <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>
                      {formatMeta
                        ? formatMeta(p)
                        : `ID #${p.id}${p.codigo_barras ? ` • ${p.codigo_barras}` : ''} • Stock: ${p.stock ?? 0}`}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          {totalMatches > maxResults && (
            <div
              style={{
                padding: '6px 10px',
                background: '#090e1a',
                borderTop: '1px solid #1e293b',
                fontSize: '0.7rem',
                color: '#64748b',
                textAlign: 'center',
                fontWeight: 600,
              }}
            >
              Mostrando {maxResults} de {totalMatches} productos — escribe para filtrar
            </div>
          )}
        </div>
      )}
    </div>
  );
};
