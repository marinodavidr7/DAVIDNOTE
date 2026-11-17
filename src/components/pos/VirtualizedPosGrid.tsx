import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Scale } from 'lucide-react';
import type { ErpProducto } from './ProductFormModal';
import { esProductoPorPeso } from './BalanzaDigitalModal';

export function getCategoryPillInfo(cat?: string, subcat?: string) {
  const combined = ((cat || '') + ' ' + (subcat || '')).toUpperCase();
  if (combined.includes('COMBO') || combined.includes('KIT')) {
    return { icon: '🍱', label: 'KIT / COMBO' };
  }
  if (combined.includes('BEBIDA') || combined.includes('BATIDO') || combined.includes('JUGO') || combined.includes('NECTAR')) {
    return { icon: '🧃', label: (cat || 'BEBIDAS').toUpperCase() };
  }
  if (combined.includes('HAMBURGUESA') || combined.includes('BURGER')) {
    return { icon: '🍔', label: (cat || 'HAMBURGUESA').toUpperCase() };
  }
  if (combined.includes('HOT DOG') || combined.includes('PERRO')) {
    return { icon: '🌭', label: (cat || 'HOT DOGS').toUpperCase() };
  }
  return { icon: '🏷️', label: (cat || 'PRODUCTO').toUpperCase() };
}

const fmt = (n: number) =>
  'RD$ ' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const fmtUnitPrice = (n: number) => {
  const num = Number(n || 0);
  const hasLongDecimals = (num * 100) % 1 !== 0;
  return (
    'RD$ ' +
    num.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: hasLongDecimals ? 4 : 2,
    })
  );
};

interface PosProductCardProps {
  product: ErpProducto;
  isFlashing: boolean;
  imgHeight: number;
  showDescriptions: boolean;
  defaultBoxImg: string;
  onSelect: (product: ErpProducto) => void;
}

const PosProductCard = React.memo<PosProductCardProps>(
  ({ product: p, isFlashing, imgHeight, showDescriptions, defaultBoxImg, onSelect }) => {
    const stock = Number(p.stock || 0);
    const isOut = stock <= 0;
    const isCombo = Boolean((p as any).es_combo);
    const pill = getCategoryPillInfo(p.categoria, p.subcategoria);
    const subtag = (p.subcategoria || p.categoria || p.marca || 'General').toUpperCase();
    const packQty = p.pack_cantidad ? Number(p.pack_cantidad) : 0;
    const packPrice = p.pack_precio ? Number(p.pack_precio) : 0;
    const isPesable = esProductoPorPeso(p);

    return (
      <div
        className={`product-card ${isOut ? 'out-of-stock' : ''} ${isFlashing ? 'product-card-added' : ''}`}
        onClick={() => {
          if (isOut) return;
          onSelect(p);
        }}
        style={{ cursor: isOut ? 'not-allowed' : 'pointer' }}
      >
        {isFlashing && (
          <span className="product-added-badge">
            {packQty > 1 && packPrice > 0 ? `+${packQty} ✓ (Oferta)` : '+1 ✓'}
          </span>
        )}

        <div className="product-img-box" style={{ height: `${imgHeight}px`, minHeight: `${imgHeight}px` }}>
          <div
            className="product-cat-pill"
            style={isCombo ? { background: 'linear-gradient(135deg, #10b981, #059669)', color: '#ffffff', fontWeight: 800 } : undefined}
          >
            <span>{isCombo ? '🍱' : pill.icon}</span>
            <span>{isCombo ? 'COMBO KIT' : pill.label}</span>
          </div>

          {isPesable && (
            <div
              style={{
                position: 'absolute',
                top: 8,
                right: 8,
                background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                color: '#ffffff',
                fontSize: '0.66rem',
                fontWeight: 900,
                padding: '3px 7px',
                borderRadius: 7,
                display: 'flex',
                alignItems: 'center',
                gap: 3,
                boxShadow: '0 2px 8px rgba(0,0,0,0.4)',
                zIndex: 2,
              }}
            >
              <Scale size={11} />
              <span>{p.unidad_medida || 'Libra'}</span>
            </div>
          )}

          {p.imagen ? (
            <img
              src={p.imagen}
              alt={p.nombre}
              loading="lazy"
              decoding="async"
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = defaultBoxImg;
              }}
            />
          ) : isCombo ? (
            <span style={{ fontSize: '3rem' }}>🍱</span>
          ) : (
            <img
              src={defaultBoxImg}
              alt={p.nombre}
              loading="lazy"
              decoding="async"
            />
          )}
        </div>

        <div className="product-body">
          <div className="product-name-label" title={p.nombre}>
            {p.nombre}
          </div>

          <div className="product-subtag-label">
            <span>•</span>
            <span>{isCombo ? 'KITS Y COMBOS' : subtag}</span>
          </div>

          {showDescriptions && p.descripcion && (
            <div
              style={{
                fontSize: '0.74rem',
                color: '#94a3b8',
                marginBottom: 6,
                whiteSpace: 'pre-line',
              }}
            >
              {p.descripcion}
            </div>
          )}

          <div className="product-bottom-row">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
              <span className="product-price-cyan" style={{ whiteSpace: 'nowrap' }}>
                {fmtUnitPrice(p.precio)}
                {isPesable && (
                  <span style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 700, marginLeft: 2 }}>
                    /{p.unidad_medida ? p.unidad_medida.slice(0, 3).toLowerCase() : 'lb'}
                  </span>
                )}
              </span>
              {Boolean(packQty && packPrice) && (
                <span
                  title={`Oferta: ${packQty} unidades por RD$ ${packPrice}`}
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 800,
                    color: '#7e22ce',
                    background: '#f3e8ff',
                    border: '1px solid #d8b4fe',
                    padding: '1px 5px',
                    borderRadius: '4px',
                    whiteSpace: 'nowrap',
                    width: 'fit-content',
                  }}
                >
                  🎁 {packQty} x {fmt(packPrice)}
                </span>
              )}
            </div>
            <span
              className="product-stock-pill"
              style={isCombo ? { background: '#0b101e', color: isOut ? '#ef4444' : '#34d399', border: '1px solid #1e293b' } : undefined}
            >
              {isCombo ? (isOut ? '0 kits (Agotado)' : `${stock} kits disponibles`) : stock}
            </span>
          </div>
        </div>
      </div>
    );
  }
);

PosProductCard.displayName = 'PosProductCard';

interface VirtualRowProps {
  rowIndex: number;
  top: number;
  columns: number;
  gap: number;
  observeRow: (el: HTMLDivElement, rowIndex: number) => () => void;
  children: React.ReactNode;
}

const VirtualRow: React.FC<VirtualRowProps> = ({
  rowIndex,
  top,
  columns,
  gap,
  observeRow,
  children,
}) => {
  const rowRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = rowRef.current;
    if (!el) return;
    return observeRow(el, rowIndex);
  }, [rowIndex, observeRow]);

  return (
    <div
      ref={rowRef}
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        width: '100%',
        transform: `translate3d(0, ${top}px, 0)`,
        display: 'grid',
        gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
        gap: `${gap}px`,
        paddingBottom: `${gap}px`,
        willChange: 'transform',
      }}
    >
      {children}
    </div>
  );
};

function findRowAtOffset(offsets: Float64Array, rowCount: number, targetOffset: number): number {
  if (rowCount <= 0) return 0;
  let low = 0;
  let high = rowCount - 1;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (offsets[mid + 1] <= targetOffset) {
      low = mid + 1;
    } else {
      high = mid;
    }
  }
  return low;
}

const OVERSCAN_ROWS = 3;

export interface VirtualizedPosGridProps {
  products: ErpProducto[];
  zoomLevel: number;
  showDescriptions: boolean;
  flashProductId: number | null;
  filterKey: string;
  defaultBoxImg: string;
  onProductClick: (product: ErpProducto) => void;
}

export const VirtualizedPosGrid: React.FC<VirtualizedPosGridProps> = ({
  products,
  zoomLevel,
  showDescriptions,
  flashProductId,
  filterKey,
  defaultBoxImg,
  onProductClick,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const measuredHeightsRef = useRef<Map<number, number>>(new Map());
  const rowResizeObserverRef = useRef<ResizeObserver | null>(null);
  const observedRowsRef = useRef<Map<HTMLDivElement, number>>(new Map());
  const scrollRafRef = useRef<number | null>(null);
  const measureRafRef = useRef<number | null>(null);

  const [scrollTop, setScrollTop] = useState(0);
  const [measureVersion, setMeasureVersion] = useState(0);
  const [viewport, setViewport] = useState<{ width: number; height: number; isMobile: boolean }>(() => {
    const w = typeof window !== 'undefined' ? window.innerWidth : 1200;
    const h = typeof window !== 'undefined' ? window.innerHeight : 800;
    return {
      width: w > 991 ? Math.round(w * 0.56) : w - 16,
      height: Math.max(420, h - 240),
      isMobile: w <= 991,
    };
  });

  // Medir tamaño real del contenedor de scroll
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const updateSize = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      const isMobile = typeof window !== 'undefined' ? window.innerWidth <= 991 : false;
      if (w > 0 && h > 0) {
        setViewport((prev) =>
          prev.width === w && prev.height === h && prev.isMobile === isMobile
            ? prev
            : { width: w, height: h, isMobile }
        );
      } else {
        setViewport((prev) => (prev.isMobile === isMobile ? prev : { ...prev, isMobile }));
      }
    };

    updateSize();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(updateSize);
      ro.observe(el);
    }
    window.addEventListener('resize', updateSize);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, []);

  const recordRowHeight = useCallback((rowIndex: number, height: number) => {
    if (height <= 0) return;
    const prev = measuredHeightsRef.current.get(rowIndex);
    if (prev === undefined || Math.abs(prev - height) > 0.5) {
      measuredHeightsRef.current.set(rowIndex, height);
      if (measureRafRef.current === null) {
        measureRafRef.current = requestAnimationFrame(() => {
          measureRafRef.current = null;
          setMeasureVersion((v) => v + 1);
        });
      }
    }
  }, []);

  // ResizeObserver compartido para medir alturas reales de filas visibles
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        const target = entry.target as HTMLDivElement;
        const rowIndex = observedRowsRef.current.get(target);
        if (rowIndex === undefined) continue;
        const height = entry.borderBoxSize?.[0]?.blockSize ?? target.getBoundingClientRect().height;
        recordRowHeight(rowIndex, height);
      }
    });
    rowResizeObserverRef.current = ro;

    observedRowsRef.current.forEach((_, el) => {
      ro.observe(el);
    });

    return () => {
      ro.disconnect();
      rowResizeObserverRef.current = null;
      if (measureRafRef.current !== null) {
        cancelAnimationFrame(measureRafRef.current);
        measureRafRef.current = null;
      }
    };
  }, [recordRowHeight]);

  const observeRow = useCallback(
    (el: HTMLDivElement, rowIndex: number) => {
      observedRowsRef.current.set(el, rowIndex);
      rowResizeObserverRef.current?.observe(el);
      recordRowHeight(rowIndex, el.getBoundingClientRect().height);

      return () => {
        rowResizeObserverRef.current?.unobserve(el);
        observedRowsRef.current.delete(el);
      };
    },
    [recordRowHeight]
  );

  const gap = viewport.isMobile ? 8 : 12;
  const columns = useMemo(() => {
    if (viewport.isMobile) return 2;
    const minCardWidth = Math.round(180 * (zoomLevel / 100));
    const availableWidth = Math.max(200, viewport.width - 4);
    return Math.max(1, Math.floor((availableWidth + gap) / (minCardWidth + gap)));
  }, [viewport.isMobile, viewport.width, zoomLevel, gap]);

  const imgHeight = Math.round(165 * (zoomLevel / 100));
  const effectiveImgHeight = viewport.isMobile ? Math.max(150, imgHeight) : imgHeight;
  const estimatedRowHeight = effectiveImgHeight + 112 + (showDescriptions ? 38 : 0) + gap;

  // Volver arriba cuando cambian la búsqueda o filtros
  useEffect(() => {
    measuredHeightsRef.current.clear();
    setScrollTop(0);
    setMeasureVersion((v) => v + 1);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [filterKey]);

  // Limpiar caché de medidas si cambia geometría de filas o el tamaño de lista
  useEffect(() => {
    measuredHeightsRef.current.clear();
    setMeasureVersion((v) => v + 1);
  }, [columns, zoomLevel, showDescriptions, products.length]);

  const handleScroll = useCallback(() => {
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const el = scrollContainerRef.current;
      if (el) {
        setScrollTop(el.scrollTop);
      }
    });
  }, []);

  useEffect(() => {
    return () => {
      if (scrollRafRef.current !== null) {
        cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, []);

  const rowCount = Math.ceil(products.length / columns);

  const rowOffsets = useMemo(() => {
    const offsets = new Float64Array(rowCount + 1);
    offsets[0] = 0;
    const measured = measuredHeightsRef.current;
    for (let r = 0; r < rowCount; r++) {
      offsets[r + 1] = offsets[r] + (measured.get(r) ?? estimatedRowHeight);
    }
    return offsets;
  }, [rowCount, estimatedRowHeight, measureVersion]);

  const totalHeight = rowCount > 0 ? rowOffsets[rowCount] : 0;

  const { startRow, endRow } = useMemo(() => {
    if (rowCount === 0) return { startRow: 0, endRow: -1 };
    const firstVisible = findRowAtOffset(rowOffsets, rowCount, scrollTop);
    const lastVisible = findRowAtOffset(rowOffsets, rowCount, scrollTop + viewport.height);
    return {
      startRow: Math.max(0, firstVisible - OVERSCAN_ROWS),
      endRow: Math.min(rowCount - 1, lastVisible + OVERSCAN_ROWS),
    };
  }, [rowCount, rowOffsets, scrollTop, viewport.height]);

  const visibleRows = useMemo(() => {
    if (endRow < startRow || rowCount === 0) return [];
    const rows: Array<{ rowIndex: number; top: number; items: ErpProducto[] }> = [];
    for (let r = startRow; r <= endRow; r++) {
      const startIdx = r * columns;
      rows.push({
        rowIndex: r,
        top: rowOffsets[r],
        items: products.slice(startIdx, startIdx + columns),
      });
    }
    return rows;
  }, [startRow, endRow, rowCount, columns, rowOffsets, products]);

  return (
    <div
      ref={scrollContainerRef}
      onScroll={handleScroll}
      className="products-grid products-grid-virtual"
      id="productsGrid"
    >
      {products.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">📦</div>
          <p>No se encontraron productos con esos filtros</p>
        </div>
      ) : (
        <div
          style={{
            position: 'relative',
            width: '100%',
            height: `${totalHeight}px`,
          }}
        >
          {visibleRows.map(({ rowIndex, top, items }) => (
            <VirtualRow
              key={rowIndex}
              rowIndex={rowIndex}
              top={top}
              columns={columns}
              gap={gap}
              observeRow={observeRow}
            >
              {items.map((p) => (
                <PosProductCard
                  key={p.id}
                  product={p}
                  isFlashing={flashProductId === p.id}
                  imgHeight={imgHeight}
                  showDescriptions={showDescriptions}
                  defaultBoxImg={defaultBoxImg}
                  onSelect={onProductClick}
                />
              ))}
            </VirtualRow>
          ))}
        </div>
      )}
    </div>
  );
};
