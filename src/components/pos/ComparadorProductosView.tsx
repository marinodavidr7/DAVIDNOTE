import React, { useMemo, useState } from 'react';
import { ErpProducto, ErpProveedor } from './ProductFormModal';
import { ErpStockMovement } from './RegistrarMovimientoView';
import { ProductPickerInput } from './ProductPickerInput';

interface ComparadorProductosViewProps {
  products: ErpProducto[];
  proveedores: ErpProveedor[];
}

export const ComparadorProductosView: React.FC<ComparadorProductosViewProps> = ({ products, proveedores }) => {
  const [compMode, setCompMode] = useState<'producto' | 'marca' | 'proveedor'>('producto');
  const [compItemA, setCompItemA] = useState<string>(() => (products[0] ? String(products[0].id) : ''));
  const [compItemB, setCompItemB] = useState<string>(() => (products[1] ? String(products[1].id) : ''));
  const [compEntradasProd, setCompEntradasProd] = useState<string>('');

  // Historial de compras / entradas reales
  const stockMovements: ErpStockMovement[] = useMemo(() => {
    try {
      const raw = localStorage.getItem('mdr_stock_movements_tsx');
      if (raw) return JSON.parse(raw);
    } catch {}
    return [];
  }, []);

  const allBrands = useMemo(
    () => Array.from(new Set(products.map((p) => p.marca).filter(Boolean) as string[])).sort(),
    [products]
  );

  const getStatsForItem = (itemKey: string) => {
    if (!itemKey) return null;
    let matched: ErpProducto[] = [];
    let label = itemKey;
    let img = '';
    if (compMode === 'producto') {
      const p = products.find((x) => String(x.id) === itemKey);
      if (!p) return null;
      matched = [p];
      label = p.nombre;
      img = p.imagen || '';
    } else if (compMode === 'marca') {
      matched = products.filter((x) => (x.marca || '') === itemKey);
      label = `Marca: ${itemKey}`;
    } else {
      const prov = proveedores.find((pr) => String(pr.id) === itemKey || pr.nombre === itemKey);
      matched = products.filter(
        (x) =>
          String(x.proveedor_default) === itemKey ||
          (prov && String(x.proveedor_default) === String(prov.id))
      );
      label = prov ? `Proveedor: ${prov.nombre}` : `Proveedor: ${itemKey}`;
    }
    if (matched.length === 0) {
      return { label, img, count: 0, precioProm: 0, costoProm: 0, ganancia: 0, margen: 0, stockTotal: 0 };
    }
    const count = matched.length;
    const precioProm = matched.reduce((acc, p) => acc + Number(p.precio || 0), 0) / count;
    const costoProm = matched.reduce((acc, p) => acc + Number(p.costo || 0), 0) / count;
    const ganancia = precioProm - costoProm;
    const margen = precioProm > 0 ? ((precioProm - costoProm) / precioProm) * 100 : 0;
    const stockTotal = matched.reduce((acc, p) => acc + Number(p.stock || 0), 0);
    return { label, img, count, precioProm, costoProm, ganancia, margen, stockTotal };
  };

  const statsA = getStatsForItem(compItemA);
  const statsB = getStatsForItem(compItemB);

  const productsById = useMemo(() => {
    const map = new Map<number, ErpProducto>();
    for (let i = 0; i < products.length; i++) {
      map.set(products[i].id, products[i]);
    }
    return map;
  }, [products]);

  const optionsList = useMemo(
    () =>
      compMode === 'marca'
        ? allBrands.map((b) => ({ val: b, text: b }))
        : compMode === 'proveedor'
        ? proveedores.map((pr) => ({ val: String(pr.id), text: pr.nombre }))
        : [],
    [compMode, allBrands, proveedores]
  );

  const entradasFiltradas = useMemo(
    () =>
      stockMovements.filter((h) => {
        if (h.tipo.toLowerCase() !== 'entrada') return false;
        if (!compEntradasProd) return true;
        return String(h.producto_id) === compEntradasProd;
      }),
    [stockMovements, compEntradasProd]
  );

  return (
    <div className="tsx-page-wrap" style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column' }}>
      {/* Topbar Fiel a ERP_MDRPOST_TSX */}
      <header className="inv-topbar-tsx">
        <div className="inv-topbar-left">
          <div className="inv-module-heading">
            <span className="inv-module-icon">⚖️</span>
            <div>
              <h1>Comparador de Productos</h1>
              <p>Comparativo dinámico de Productos, Marcas, Proveedores y precios de compra</p>
            </div>
          </div>
        </div>
      </header>

      {/* Contenido con scroll 100% responsivo para PC y teléfono */}
      <div className="inv-content-scroll-tsx">
        <div className="tab-panel-tsx">
          {/* Card Superior: Selector de Modo, Controles VS y Tarjetas Frente a Frente */}
          <div className="pf-section-card">
            <div className="pf-section-title">
              ⚖️ Comparativo Dinámico de Productos, Marcas y Proveedores
            </div>

            {/* Píldoras / Modos con scroll táctil en móvil */}
            <div className="status-pills-row-tsx">
              <button
                type="button"
                className={`status-pill-tsx ${compMode === 'producto' ? 'active' : ''}`}
                onClick={() => {
                  setCompMode('producto');
                  setCompItemA(products[0] ? String(products[0].id) : '');
                  setCompItemB(products[1] ? String(products[1].id) : '');
                }}
              >
                📦 Producto vs Producto
              </button>
              <button
                type="button"
                className={`status-pill-tsx ${compMode === 'marca' ? 'active' : ''}`}
                onClick={() => {
                  setCompMode('marca');
                  setCompItemA(allBrands[0] || '');
                  setCompItemB(allBrands[1] || allBrands[0] || '');
                }}
              >
                📌 Marca vs Marca
              </button>
              <button
                type="button"
                className={`status-pill-tsx ${compMode === 'proveedor' ? 'active' : ''}`}
                onClick={() => {
                  setCompMode('proveedor');
                  setCompItemA(proveedores[0] ? String(proveedores[0].id) : '');
                  setCompItemB(proveedores[1] ? String(proveedores[1].id) : '');
                }}
              >
                🏢 Proveedor vs Proveedor
              </button>
            </div>

            {/* Fila de Selección con VS (apilado vertical fluido en móvil, paralelo en PC) */}
            <div className="cmp-selection-row-tsx">
              {compMode === 'producto' ? (
                <ProductPickerInput
                  products={products}
                  value={compItemA}
                  onSelect={(p) => setCompItemA(String(p.id))}
                  placeholder="Seleccione Elemento A..."
                  formatMeta={(p) => `RD$ ${Number(p.precio || 0).toFixed(2)} • Stock: ${p.stock ?? 0}`}
                />
              ) : (
                <select
                  className="floating-input"
                  value={compItemA}
                  onChange={(e) => setCompItemA(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '11px 14px',
                    borderRadius: 10,
                    background: 'var(--surface2, #0f172a)',
                    border: '1px solid var(--border, rgba(255,255,255,0.08))',
                    color: '#fff',
                    fontSize: '0.9rem',
                  }}
                >
                  <option value="">Seleccione Elemento A...</option>
                  {optionsList.map((o) => (
                    <option key={o.val} value={o.val}>
                      {o.text}
                    </option>
                  ))}
                </select>
              )}

              <div className="cmp-vs-circle-tsx">
                VS
              </div>

              {compMode === 'producto' ? (
                <ProductPickerInput
                  products={products}
                  value={compItemB}
                  onSelect={(p) => setCompItemB(String(p.id))}
                  placeholder="Seleccione Elemento B..."
                  formatMeta={(p) => `RD$ ${Number(p.precio || 0).toFixed(2)} • Stock: ${p.stock ?? 0}`}
                />
              ) : (
                <select
                  className="floating-input"
                  value={compItemB}
                  onChange={(e) => setCompItemB(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '11px 14px',
                    borderRadius: 10,
                    background: 'var(--surface2, #0f172a)',
                    border: '1px solid var(--border, rgba(255,255,255,0.08))',
                    color: '#fff',
                    fontSize: '0.9rem',
                  }}
                >
                  <option value="">Seleccione Elemento B...</option>
                  {optionsList.map((o) => (
                    <option key={o.val} value={o.val}>
                      {o.text}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Tarjetas Frente a Frente (1 columna en teléfono, 2 en PC) */}
            {(statsA || statsB) && (
              <div className="cmp-cards-grid-tsx">
                {[
                  { s: statsA, other: statsB, tag: 'ELEMENTO A' },
                  { s: statsB, other: statsA, tag: 'ELEMENTO B' },
                ].map(({ s, other, tag }, idx) => {
                  if (!s) {
                    return (
                      <div key={idx} className="cmp-empty-card-tsx">
                        Selecciona {tag} para comparar
                      </div>
                    );
                  }
                  const isWinner = other && s.margen > other.margen;
                  return (
                    <div
                      key={idx}
                      className={`cmp-card-tsx ${isWinner ? 'winner' : ''}`}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
                        {compMode === 'producto' && (
                          <div className="cmp-card-img-wrap">
                            {s.img ? (
                              <img
                                src={s.img}
                                alt={s.label}
                                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                              />
                            ) : (
                              <span style={{ fontSize: '1.6rem' }}>📦</span>
                            )}
                          </div>
                        )}
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 700 }}>{tag}</div>
                          <strong style={{ fontSize: '1.02rem', color: '#f8fafc', wordBreak: 'break-word', display: 'block' }}>
                            {s.label}
                          </strong>
                          {isWinner && (
                            <span className="cmp-winner-badge">
                              🏆 Mayor Margen
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="summary-details-tsx">
                        <div className="summary-row">
                          <span>Precio Venta {compMode !== 'producto' ? '(Prom.)' : ''}:</span>
                          <strong>RD$ {s.precioProm.toFixed(2)}</strong>
                        </div>
                        <div className="summary-row">
                          <span>Costo {compMode !== 'producto' ? '(Prom.)' : ''}:</span>
                          <strong style={{ color: '#94a3b8' }}>RD$ {s.costoProm.toFixed(2)}</strong>
                        </div>
                        <div className="summary-row">
                          <span>Ganancia Neta:</span>
                          <strong style={{ color: '#10b981' }}>RD$ {s.ganancia.toFixed(2)}</strong>
                        </div>
                        <div className="summary-row">
                          <span>Margen de Rentabilidad:</span>
                          <strong style={{ color: s.margen >= 20 ? '#10b981' : '#f59e0b' }}>
                            {s.margen.toFixed(1)}%
                          </strong>
                        </div>
                        <div className="summary-row">
                          <span>Stock Total Disponible:</span>
                          <strong>{s.stockTotal.toFixed(2)} unds</strong>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Tabla Inferior: Comparativa de Entradas por Producto y Distribuidor */}
          <div className="pf-section-card" style={{ background: '#121727', border: '1px solid #222d47', borderRadius: 14, padding: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
              <div>
                <div className="pf-section-title" style={{ fontSize: '1rem', fontWeight: 800, color: '#f8fafc' }}>
                  📜 Comparativa de Entradas por Producto y Distribuidor (Precios Reales de Compra)
                </div>
                <div style={{ fontSize: '0.8rem', color: '#94a3b8', marginTop: 3 }}>
                  Historial de compras registradas en almacén. Muestra cada lote ingresado, su costo real y el distribuidor.
                </div>
              </div>

              {compMode === 'producto' && compItemA && compItemB && (
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    onClick={() => setCompEntradasProd('')}
                    style={{
                      background: compEntradasProd === '' ? '#3b82f6' : '#1a2238',
                      color: '#ffffff',
                      border: '1px solid #2e3d5e',
                      borderRadius: 6,
                      padding: '5px 10px',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Ver Todos
                  </button>
                  <button
                    type="button"
                    onClick={() => setCompEntradasProd(compItemA)}
                    style={{
                      background: compEntradasProd === compItemA ? '#10b981' : '#1a2238',
                      color: '#ffffff',
                      border: '1px solid #2e3d5e',
                      borderRadius: 6,
                      padding: '5px 10px',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Solo {statsA?.label?.slice(0, 15) || 'Elemento A'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCompEntradasProd(compItemB)}
                    style={{
                      background: compEntradasProd === compItemB ? '#f59e0b' : '#1a2238',
                      color: '#ffffff',
                      border: '1px solid #2e3d5e',
                      borderRadius: 6,
                      padding: '5px 10px',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Solo {statsB?.label?.slice(0, 15) || 'Elemento B'}
                  </button>
                </div>
              )}
            </div>

            <div style={{ marginBottom: 14 }}>
              <ProductPickerInput
                products={products}
                value={compEntradasProd}
                onSelect={(p) => setCompEntradasProd(String(p.id))}
                onClear={() => setCompEntradasProd('')}
                placeholder="📦 Todos los productos con entradas registradas (filtrar...)"
              />
            </div>

            <div className="table-scroll-wrap-tsx tsx-table-card" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', width: '100%', background: '#0d1322', border: '1px solid #1e293b', borderRadius: 10 }}>
              <table className="tsx-table" style={{ width: '100%', minWidth: 640, borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #1e293b', background: '#121727' }}>
                    <th style={{ padding: '12px 14px', fontSize: '0.76rem', color: '#94a3b8', textAlign: 'left' }}>FECHA</th>
                    <th style={{ padding: '12px 14px', fontSize: '0.76rem', color: '#94a3b8', textAlign: 'left' }}>PRODUCTO</th>
                    <th style={{ padding: '12px 14px', fontSize: '0.76rem', color: '#94a3b8', textAlign: 'left' }}>PROVEEDOR / DISTRIBUIDOR</th>
                    <th style={{ padding: '12px 14px', fontSize: '0.76rem', color: '#94a3b8', textAlign: 'center' }}>CANTIDAD</th>
                    <th style={{ padding: '12px 14px', fontSize: '0.76rem', color: '#94a3b8', textAlign: 'right' }}>COSTO COMPRA</th>
                    <th style={{ padding: '12px 14px', fontSize: '0.76rem', color: '#94a3b8', textAlign: 'right' }}>PRECIO VENTA</th>
                    <th style={{ padding: '12px 14px', fontSize: '0.76rem', color: '#94a3b8', textAlign: 'center' }}>MARGEN</th>
                  </tr>
                </thead>
                <tbody>
                  {entradasFiltradas.map((h) => {
                    const prod = productsById.get(h.producto_id);
                    const costo = Number(h.costo_unitario ?? prod?.costo ?? 0);
                    const precio = Number(h.precio_unitario ?? prod?.precio ?? 0);
                    const marg = precio > 0 ? Math.round(((precio - costo) / precio) * 100) : 0;
                    return (
                      <tr
                        key={h.id}
                        style={{ borderBottom: '1px solid #182238', transition: 'background 0.12s' }}
                        onMouseEnter={(e) => (e.currentTarget.style.background = '#151d33')}
                        onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                      >
                        <td style={{ padding: '12px 14px', fontSize: '0.82rem', color: '#94a3b8', whiteSpace: 'nowrap' }}>
                          {h.fecha ? new Date(h.fecha).toLocaleDateString('es-DO') : '-'}
                        </td>
                        <td style={{ padding: '12px 14px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <img
                              src={prod?.imagen || '/assets/products/caja-placeholder.svg'}
                              alt=""
                              onError={(e) => {
                                e.currentTarget.onerror = null;
                                e.currentTarget.src = '/assets/products/caja-placeholder.svg';
                              }}
                              style={{ width: 28, height: 28, borderRadius: 6, objectFit: 'contain', background: '#fff', padding: 2 }}
                            />
                            <strong style={{ color: '#ffffff', fontSize: '0.88rem' }}>
                              {h.producto_nombre || prod?.nombre || `#${h.producto_id}`}
                            </strong>
                          </div>
                        </td>
                        <td style={{ padding: '12px 14px' }}>
                          <span
                            style={{
                              background: h.proveedor && h.proveedor !== 'Compra Directa' ? 'rgba(56, 189, 248, 0.15)' : 'rgba(148, 163, 184, 0.12)',
                              color: h.proveedor && h.proveedor !== 'Compra Directa' ? '#38bdf8' : '#94a3b8',
                              border: `1px solid ${h.proveedor && h.proveedor !== 'Compra Directa' ? 'rgba(56, 189, 248, 0.3)' : 'rgba(148, 163, 184, 0.25)'}`,
                              padding: '3px 8px',
                              borderRadius: 6,
                              fontSize: '0.78rem',
                              fontWeight: 700,
                            }}
                          >
                            {h.proveedor || 'Compra Directa'}
                          </span>
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'center', fontWeight: 800, color: '#34d399', fontSize: '0.88rem' }}>
                          +{Number(h.cantidad || 0).toFixed(2)}
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 700, color: '#f8fafc', fontSize: '0.88rem' }}>
                          RD$ {costo.toFixed(2)}
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 700, color: '#cbd5e1', fontSize: '0.88rem' }}>
                          RD$ {precio.toFixed(2)}
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                          <span
                            style={{
                              padding: '3px 9px',
                              borderRadius: 999,
                              fontSize: '0.74rem',
                              fontWeight: 800,
                              background: marg >= 20 ? 'rgba(16, 185, 129, 0.18)' : 'rgba(245, 158, 11, 0.18)',
                              color: marg >= 20 ? '#34d399' : '#fbbf24',
                              border: `1px solid ${marg >= 20 ? 'rgba(16, 185, 129, 0.3)' : 'rgba(245, 158, 11, 0.3)'}`,
                            }}
                          >
                            {marg}%
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                  {entradasFiltradas.length === 0 && (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: '35px 20px', color: '#64748b', fontSize: '0.9rem' }}>
                        No hay entradas de compra registradas para este filtro.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
