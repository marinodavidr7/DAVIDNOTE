import React, { useMemo, useState, useEffect } from 'react';
import { ErpProducto, ErpProveedor } from './ProductFormModal';
import { inventoryService } from '../../services/inventoryService.ts';
import { store, resolverMultiplicadorUnidad } from '../../services/storeService.ts';

export type TipoMovimiento = 'entrada' | 'salida' | 'devolucion' | 'ajuste' | 'merma' | 'Entrada' | 'Salida' | 'Devolucion' | 'Ajuste' | 'Merma';

export interface ErpStockMovement {
  id: number;
  tipo: TipoMovimiento;
  producto_id: number;
  producto_nombre: string;
  producto_imagen?: string;
  cantidad: number;
  costo_unitario: number;
  precio_unitario: number;
  proveedor?: string;
  factura_referencia?: string;
  notas?: string;
  fecha: string;
  stock_anterior: number;
  stock_nuevo: number;
  lote_codigo?: string;
  factor_compra?: number;
}

interface RegistrarMovimientoViewProps {
  products: ErpProducto[];
  proveedores: ErpProveedor[];
  onUpdateProductStock: (
    productoId: number,
    nuevoStock: number,
    nuevoCosto?: number,
    nuevoPrecio?: number,
    nuevoFactorCompra?: number,
    nuevaUnidadCompra?: string
  ) => void;
  onOpenScanner?: (callback: (code: string) => void) => void;
  onOpenMobileMenu?: () => void;
  showToast: (titulo: string, msj?: string, tipo?: 'success' | 'error' | 'info' | 'warning') => void;
}

export const RegistrarMovimientoView: React.FC<RegistrarMovimientoViewProps> = ({
  products,
  proveedores,
  onUpdateProductStock,
  onOpenScanner,
  onOpenMobileMenu,
  showToast,
}) => {
  const [movTipo, setMovTipo] = useState<TipoMovimiento>('entrada');
  const [movSearch, setMovSearch] = useState('');
  const [selectedProd, setSelectedProd] = useState<ErpProducto | null>(null);
  const [movCantidad, setMovCantidad] = useState<number>(1);
  const [modoCantidadEntrada, setModoCantidadEntrada] = useState<'paquete' | 'unidad'>('paquete');
  const [movCosto, setMovCosto] = useState<string>('0.00');
  const [modoCostoEntrada, setModoCostoEntrada] = useState<'por_empaque' | 'por_unidad'>('por_empaque');
  const [movFactorCompra, setMovFactorCompra] = useState<string>('1');
  const [movPrecio, setMovPrecio] = useState<string>('0.00');
  const [movProveedor, setMovProveedor] = useState<string>('');
  const [movReferencia, setMovReferencia] = useState<string>('FAC-000001');
  const [movNotas, setMovNotas] = useState<string>('');
  const [submittingMov, setSubmittingMov] = useState(false);
  const [siguienteLote, setSiguienteLote] = useState<string>(() => inventoryService.getSiguienteCodigoLote());

  // Autocompletado de producto en Registrar Movimiento (100% fiel a ERP_MDRPOST_TSX)
  const searchDropdownMatches = useMemo(() => {
    const q = movSearch.trim().toLowerCase();
    if (!q || (selectedProd && selectedProd.nombre.toLowerCase() === q)) return [];
    return products
      .filter(
        (p) =>
          p.nombre.toLowerCase().includes(q) ||
          String(p.id) === q ||
          (p.codigo_barras && p.codigo_barras.toLowerCase().includes(q))
      )
      .slice(0, 8);
  }, [movSearch, products, selectedProd]);

  const handleSelectMovProduct = (p: ErpProducto) => {
    setSelectedProd(p);
    setMovSearch(p.nombre);
    const mult = resolverMultiplicadorUnidad(p);
    const fc = mult > 1 ? mult : (p.factor_compra && p.factor_compra > 0 ? p.factor_compra : 1);
    setMovFactorCompra(String(fc));
    if (fc > 1) {
      setModoCantidadEntrada('paquete');
    }

    // Si tiene costo bruto por empaque configurado
    if (p.costo_bruto && p.costo_bruto > 0) {
      setMovCosto(Number(p.costo_bruto).toFixed(2));
      setModoCostoEntrada('por_empaque');
    } else if (p.costo && p.costo > 0) {
      // Si solo tiene costo unitario y factor > 1
      if (fc > 1) {
        setMovCosto(Number(p.costo * fc).toFixed(2));
        setModoCostoEntrada('por_empaque');
      } else {
        setMovCosto(Number(p.costo).toFixed(2));
        setModoCostoEntrada('por_unidad');
      }
    } else {
      setMovCosto('0.00');
      setModoCostoEntrada('por_empaque');
    }

    setMovPrecio(Number(p.precio || 0).toFixed(2));
    if (p.proveedor_default) {
      const prov = proveedores.find((pr) => pr.id === p.proveedor_default || pr.nombre === p.proveedor_default);
      if (prov) setMovProveedor(prov.nombre);
    }
  };

  const handleScanForMov = (code: string, qty = 1) => {
    const clean = String(code).trim();
    setMovSearch(clean);
    const found = products.find(
      (p) => String(p.codigo_barras || '').trim() === clean || String(p.id) === clean
    );
    if (found) {
      handleSelectMovProduct(found);
      if (qty > 1) {
        setMovCantidad(qty);
      }
      showToast('Producto seleccionado', `${found.nombre} (x${qty})`, 'success');
    } else {
      showToast('No encontrado', `Código ${clean} no registrado`, 'warning');
    }
  };

  // Listener para escaneos desde la Pistola Móvil en la vista de Registrar Movimiento
  useEffect(() => {
    const handleRemoteScan = (e: any) => {
      const code = e?.detail?.code;
      const qty = e?.detail?.cantidad || 1;
      if (code) {
        handleScanForMov(code, qty);
      }
    };
    window.addEventListener('colmapp_movimiento_scan', handleRemoteScan);
    return () => window.removeEventListener('colmapp_movimiento_scan', handleRemoteScan);
  }, [products, proveedores]);

  const handleClear = () => {
    setSelectedProd(null);
    setMovSearch('');
    setMovCantidad(1);
    setMovCosto('0.00');
    setMovFactorCompra('1');
    setMovPrecio('0.00');
    setMovProveedor('');
    setMovReferencia('');
    setMovNotas('');
    setSiguienteLote(inventoryService.getSiguienteCodigoLote());
  };

  // Cálculos A, B, C, D del impacto en stock, costos y finanzas
  const currentStock = selectedProd ? Number(selectedProd.stock ?? 0) : 0;
  const multiplicadorUnidad = selectedProd ? resolverMultiplicadorUnidad(selectedProd) : 1;
  const factorNum = Math.max(1, parseFloat(movFactorCompra) || multiplicadorUnidad || 1);
  const costInput = parseFloat(movCosto) || 0;

  // Unidades calculadas según el modo (por presentación/paquete/caja o por unidad suelta)
  // Si la unidad es 32 (caja) y el usuario ingresa 1, se registran 32 unidades
  const esModoPresentacion = modoCantidadEntrada === 'paquete' && factorNum > 1;
  const unidadesCalculadas = esModoPresentacion ? movCantidad * factorNum : movCantidad;
  const unidadesEntrantes = unidadesCalculadas;

  // A. Conversión y Costo Unitario
  let costoUnitarioCalculado = 0;
  let costoEmpaqueCalculado = 0;

  if (movTipo === 'entrada') {
    if (modoCostoEntrada === 'por_unidad') {
      costoUnitarioCalculado = costInput > 0 ? costInput : Number(selectedProd?.costo || 0);
      costoEmpaqueCalculado = Math.round(costoUnitarioCalculado * factorNum * 100) / 100;
    } else {
      costoEmpaqueCalculado = costInput;
      costoUnitarioCalculado = costInput > 0 ? Math.round((costInput / factorNum) * 100) / 100 : Number(selectedProd?.costo || 0);
    }
  } else {
    costoUnitarioCalculado = costInput || Number(selectedProd?.costo || 0);
  }

  // B. Cálculo del nuevo stock: stockNuevo según el tipo de movimiento
  let nextStock = currentStock;
  if (selectedProd) {
    if (movTipo === 'salida' || movTipo === 'merma') {
      nextStock = Math.max(0, currentStock - unidadesCalculadas);
    } else if (movTipo === 'ajuste') {
      nextStock = unidadesCalculadas;
    } else {
      nextStock = currentStock + unidadesCalculadas;
    }
  }

  // D. Integración Financiera: totalGasto = costoUnitario * unidadesEntrantes
  const totalGastoCalculado = movTipo === 'entrada'
    ? Math.round(costoUnitarioCalculado * unidadesCalculadas * 100) / 100
    : 0;

  const handleRegisterMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProd) {
      showToast('Selecciona un producto', 'Debes seleccionar o escanear un producto primero', 'warning');
      return;
    }
    if (movCantidad <= 0 && movTipo !== 'ajuste') {
      showToast('Cantidad inválida', 'La cantidad debe ser mayor a 0', 'warning');
      return;
    }

    setSubmittingMov(true);
    try {
      const priceNum = parseFloat(movPrecio) || Number(selectedProd.precio || 0);

      if (movTipo === 'entrada') {
        // Enviar parámetros normalizados a inventario (costo total de compra por empaque y factor)
        const resEntrada = await inventoryService.registrarEntrada({
          producto_id: selectedProd.id,
          producto_nombre: selectedProd.nombre,
          cantidad: modoCantidadEntrada === 'paquete' && factorNum > 1 ? movCantidad : (unidadesEntrantes / factorNum),
          costo: modoCostoEntrada === 'por_empaque' ? costInput : costoEmpaqueCalculado,
          factor_compra: factorNum,
          factura_referencia: movReferencia || undefined,
          proveedor_id: movProveedor ? proveedores.find((pr) => pr.nombre === movProveedor)?.id : undefined,
          notas: movNotas || undefined,
          stock_actual: currentStock,
          cuenta_nombre: 'Caja General',
          categoria_gasto: 'Compra de Inventario',
        });

        nextStock = resEntrada.stock_nuevo;
        const cantEntranteReal = resEntrada.unidades_entrantes || resEntrada.cantidad || unidadesEntrantes;

        // Actualizar producto en inventario y catálogo con el nuevo stock resultante
        onUpdateProductStock(
          selectedProd.id,
          resEntrada.stock_nuevo,
          resEntrada.costo_unitario,
          priceNum,
          factorNum
        );

        // Guardar movimiento de inventario en storeService con validación de multiplicador
        store.registrarMovimientoInventario({
          productoId: selectedProd.id,
          tipo: 'entrada',
          cantidad: movCantidad,
          costoUnitario: resEntrada.costo_unitario,
          precioUnitario: priceNum,
          proveedor: movProveedor,
          facturaReferencia: movReferencia,
          notas: movNotas,
          modoPresentacion: esModoPresentacion,
        });

        // Si varió el precio o costo, registrar auditoría en historial de precios
        const precioAnt = Number(selectedProd.precio || 0);
        const costoAnt = Number(selectedProd.costo || 0);
        if ((priceNum > 0 && priceNum !== precioAnt) || (resEntrada.costo_unitario > 0 && resEntrada.costo_unitario !== costoAnt)) {
          store.registrarCambioPrecio({
            producto_id: selectedProd.id,
            producto_nombre: selectedProd.nombre,
            precio_anterior: precioAnt,
            precio_nuevo: priceNum > 0 ? priceNum : precioAnt,
            costo_anterior: costoAnt,
            costo_nuevo: resEntrada.costo_unitario > 0 ? resEntrada.costo_unitario : costoAnt,
            usuario: store.getActiveAdminUser().nombre,
            motivo: `Entrada Lote ${resEntrada.lote_codigo} (${cantEntranteReal} unds)`
          });
        }

        // Guardar en almacenamiento de movimientos de stock con las unidades reales que entran
        const mov: ErpStockMovement = {
          id: Date.now(),
          tipo: 'entrada',
          producto_id: selectedProd.id,
          producto_nombre: selectedProd.nombre,
          producto_imagen: selectedProd.imagen,
          cantidad: cantEntranteReal,
          costo_unitario: resEntrada.costo_unitario,
          precio_unitario: priceNum,
          proveedor: movProveedor || undefined,
          factura_referencia: movReferencia || undefined,
          lote_codigo: resEntrada.lote_codigo,
          factor_compra: factorNum,
          notas: movNotas || undefined,
          fecha: new Date().toISOString(),
          stock_anterior: resEntrada.stock_anterior,
          stock_nuevo: resEntrada.stock_nuevo,
        };

        try {
          const raw = localStorage.getItem('mdr_stock_movements_tsx') || '[]';
          const parsed: ErpStockMovement[] = JSON.parse(raw);
          parsed.unshift(mov);
          localStorage.setItem('mdr_stock_movements_tsx', JSON.stringify(parsed));
        } catch {}

        const msjGasto = resEntrada.total_gasto > 0
          ? ` Descontados RD$ ${resEntrada.total_gasto.toFixed(2)} de Caja General.`
          : '';

        showToast(
          `Lote ${resEntrada.lote_codigo} generado`,
          `Entrada registrada: +${cantEntranteReal} unds a RD$ ${resEntrada.costo_unitario.toFixed(2)}/u. Stock: ${resEntrada.stock_nuevo}.${msjGasto}`,
          'success'
        );
      } else {
        // Ejecutar movimiento en storeService (aplica multiplicador según unidad_venta)
        const resMov = store.registrarMovimientoInventario({
          productoId: selectedProd.id,
          tipo: movTipo,
          cantidad: movCantidad,
          costoUnitario: costoUnitarioCalculado,
          precioUnitario: priceNum,
          proveedor: movProveedor,
          facturaReferencia: movReferencia,
          notas: movNotas,
          modoPresentacion: esModoPresentacion,
        });

        nextStock = resMov.stockNuevo;

        const mov: ErpStockMovement = {
          id: Date.now(),
          tipo: movTipo,
          producto_id: selectedProd.id,
          producto_nombre: selectedProd.nombre,
          producto_imagen: selectedProd.imagen,
          cantidad: unidadesCalculadas,
          costo_unitario: costoUnitarioCalculado,
          precio_unitario: priceNum,
          proveedor: movProveedor || undefined,
          factura_referencia: movReferencia || undefined,
          factor_compra: factorNum,
          notas: movNotas || undefined,
          fecha: new Date().toISOString(),
          stock_anterior: currentStock,
          stock_nuevo: nextStock,
        };

        try {
          const raw = localStorage.getItem('mdr_stock_movements_tsx') || '[]';
          const parsed: ErpStockMovement[] = JSON.parse(raw);
          parsed.unshift(mov);
          localStorage.setItem('mdr_stock_movements_tsx', JSON.stringify(parsed));
        } catch {}

        onUpdateProductStock(selectedProd.id, nextStock, costoUnitarioCalculado, priceNum);

        showToast(
          'Movimiento registrado',
          `Movimiento de ${movTipo} registrado: ${unidadesCalculadas} unidades efectivas. Stock: ${nextStock}.`,
          'success'
        );
      }

      handleClear();
    } catch {
      showToast('Error', 'No se pudo registrar el movimiento', 'error');
    } finally {
      setSubmittingMov(false);
    }
  };

  return (
    <div className="tsx-page-wrap registrar-mov-page">
      {/* Topbar de Módulo Fiel a ERP_MDRPOST_TSX */}
      <header className="inv-topbar-tsx">
        <div className="inv-topbar-left" style={{ minWidth: 0, flex: 1 }}>
          {onOpenMobileMenu && (
            <button
              type="button"
              className="btn-modules-tsx"
              onClick={onOpenMobileMenu}
            >
              <span>☰</span>
              <span>Módulos</span>
            </button>
          )}
          <div className="inv-module-heading" style={{ minWidth: 0, flex: 1 }}>
            <span className="inv-module-icon">📥</span>
            <div style={{ minWidth: 0, flex: 1, overflow: 'hidden' }}>
              <h1 className="inv-module-title">Registrar Movimiento</h1>
              <p className="inv-module-subtitle page-subtitle-responsive">
                Entradas, salidas, devoluciones y ajustes de stock
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Contenido sin scroll en la página: el scroll es exclusivo de las pestañas */}
      <div className="inv-content-scroll-tsx registrar-mov-content">
        <div className="entry-layout-tsx">
          {/* Panel Izquierdo: Formulario */}
          <form className="entry-form-card-tsx" onSubmit={handleRegisterMovement}>
            {/* Pestañas de tipo de movimiento con scroll horizontal suave */}
            <div className="mov-type-tabs-tsx">
              {(['entrada', 'salida', 'devolucion', 'ajuste', 'merma'] as TipoMovimiento[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`mov-type-btn ${movTipo === t ? 'active' : ''}`}
                  onClick={() => setMovTipo(t)}
                >
                  {t.charAt(0).toUpperCase() + t.slice(1)}
                </button>
              ))}
            </div>

            {/* Selector de Producto con Escáner y Autocompletado */}
            <div className="form-field-tsx">
              <label>PRODUCTO *</label>
              <div className="search-with-scanner-tsx" style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <span
                  className="search-prefix-icon"
                  style={{
                    position: 'absolute',
                    left: 12,
                    pointerEvents: 'none',
                    zIndex: 2,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  🔍
                </span>
                <input
                  type="text"
                  placeholder="Buscar producto por nombre, código o ID..."
                  value={movSearch}
                  style={{
                    paddingLeft: '38px',
                    paddingRight: onOpenScanner ? '46px' : '12px',
                    boxSizing: 'border-box',
                    width: '100%',
                  }}
                  onChange={(e) => {
                    setMovSearch(e.target.value);
                    if (selectedProd && e.target.value !== selectedProd.nombre) {
                      setSelectedProd(null);
                    }
                  }}
                />
                {onOpenScanner && (
                  <button
                    type="button"
                    className="scanner-trigger-btn"
                    title="Escanear código con cámara"
                    onClick={() => onOpenScanner(handleScanForMov)}
                  >
                    📷
                  </button>
                )}

                {searchDropdownMatches.length > 0 && (
                  <div className="autocomplete-dropdown-tsx">
                    {searchDropdownMatches.map((p) => (
                      <div
                        key={p.id}
                        className="autocomplete-item-tsx"
                        onClick={() => handleSelectMovProduct(p)}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <div
                            style={{
                              width: 38,
                              height: 38,
                              borderRadius: 8,
                              background: '#ffffff',
                              border: '1px solid rgba(255,255,255,0.12)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              overflow: 'hidden',
                              flexShrink: 0,
                              padding: 2,
                            }}
                          >
                            {p.imagen ? (
                              <img
                                src={p.imagen}
                                alt={p.nombre}
                                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                              />
                            ) : (
                              <span style={{ fontSize: '1.1rem' }}>📦</span>
                            )}
                          </div>
                          <div>
                            <strong style={{ color: '#fff', fontSize: '0.88rem' }}>{p.nombre}</strong>
                            <small style={{ display: 'block', color: '#94a3b8' }}>
                              ID: {p.id} · Cód: {p.codigo_barras || '-'}
                            </small>
                          </div>
                        </div>
                        <span className="stock-pill-sm">Stock: {p.stock ?? 0}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Ficha del Producto Seleccionado con su Imagen (100% ERP_MDRPOST_TSX) */}
              {selectedProd && (
                <div
                  style={{
                    marginTop: 10,
                    padding: 12,
                    borderRadius: 12,
                    background: 'rgba(99, 102, 241, 0.08)',
                    border: '1px solid rgba(99, 102, 241, 0.35)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 14,
                  }}
                >
                  <div
                    style={{
                      width: 64,
                      height: 64,
                      borderRadius: 10,
                      background: '#ffffff',
                      border: '1px solid rgba(255,255,255,0.2)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'hidden',
                      flexShrink: 0,
                      padding: 4,
                    }}
                  >
                    {selectedProd.imagen ? (
                      <img
                        src={selectedProd.imagen}
                        alt={selectedProd.nombre}
                        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                      />
                    ) : (
                      <span style={{ fontSize: '1.8rem' }}>📦</span>
                    )}
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 800, fontSize: '0.96rem', color: '#f8fafc', marginBottom: 2 }}>
                      {selectedProd.nombre}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: '#94a3b8', marginBottom: 6 }}>
                      📷 {selectedProd.codigo_barras || `ID #${selectedProd.id}`}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      <span
                        style={{
                          fontSize: '0.74rem',
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: 999,
                          background: 'rgba(16, 185, 129, 0.15)',
                          color: '#34d399',
                        }}
                      >
                        Stock: {Number(selectedProd.stock ?? 0).toFixed(2)} {selectedProd.unidad_medida || 'Und'}
                      </span>
                      <span
                        style={{
                          fontSize: '0.74rem',
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: 999,
                          background: 'rgba(99, 102, 241, 0.18)',
                          color: '#a5b4fc',
                        }}
                      >
                        {selectedProd.categoria || 'General'}
                      </span>
                      <span
                        style={{
                          fontSize: '0.74rem',
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: 999,
                          background: 'rgba(245, 158, 11, 0.16)',
                          color: '#fbbf24',
                        }}
                      >
                        RD$ {Number(selectedProd.precio || 0).toFixed(2)}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedProd(null);
                      setMovSearch('');
                    }}
                    title="Quitar selección"
                    style={{
                      background: 'rgba(239, 68, 68, 0.15)',
                      color: '#f87171',
                      border: '1px solid rgba(239, 68, 68, 0.3)',
                      borderRadius: 8,
                      width: 30,
                      height: 30,
                      cursor: 'pointer',
                      fontWeight: 800,
                      flexShrink: 0,
                    }}
                  >
                    ✕
                  </button>
                </div>
              )}
            </div>

            {/* Cantidad con Selector de Modo (Presentación/Caja vs Unidad) y Stepper */}
            <div className="form-field-tsx">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <label style={{ margin: 0 }}>
                  CANTIDAD {factorNum > 1 ? `(${esModoPresentacion ? (selectedProd?.unidad_venta || selectedProd?.unidad_compra || 'CAJAS / PAQUETES').toUpperCase() : 'UNIDADES SUELTAS'})` : ''} *
                </label>
                {factorNum > 1 && (
                  <div style={{ display: 'flex', gap: 4, background: 'rgba(255,255,255,0.06)', borderRadius: 6, padding: 2 }}>
                    <button
                      type="button"
                      onClick={() => setModoCantidadEntrada('paquete')}
                      style={{
                        padding: '2px 8px',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        borderRadius: 4,
                        border: 'none',
                        cursor: 'pointer',
                        background: modoCantidadEntrada === 'paquete' ? '#6366f1' : 'transparent',
                        color: '#fff',
                      }}
                    >
                      📦 Por {selectedProd?.unidad_venta || selectedProd?.unidad_compra || 'Caja'} ({factorNum} unds)
                    </button>
                    <button
                      type="button"
                      onClick={() => setModoCantidadEntrada('unidad')}
                      style={{
                        padding: '2px 8px',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        borderRadius: 4,
                        border: 'none',
                        cursor: 'pointer',
                        background: modoCantidadEntrada === 'unidad' ? '#6366f1' : 'transparent',
                        color: '#fff',
                      }}
                    >
                      낱 Por Unidad
                    </button>
                  </div>
                )}
              </div>

              <div
                className="qty-stepper-tsx"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '3px 6px',
                  height: '44px',
                  borderRadius: '10px',
                  background: 'var(--surface2, #0f172a)',
                  border: '1px solid var(--border, rgba(255, 255, 255, 0.12))',
                }}
              >
                <button
                  type="button"
                  style={{
                    width: '38px',
                    height: '36px',
                    fontSize: '1.35rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    borderRadius: '8px',
                    background: 'rgba(255, 255, 255, 0.06)',
                    border: '1px solid rgba(255, 255, 255, 0.08)',
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    transition: 'all 0.15s ease',
                  }}
                  onClick={() => setMovCantidad((c) => Math.max(1, Number(c) - 1))}
                  title="Disminuir cantidad"
                >
                  −
                </button>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, flex: 1, minWidth: 0, padding: '0 8px' }}>
                  <input
                    type="number"
                    min="0.01"
                    step="any"
                    value={movCantidad}
                    style={{
                      textAlign: 'center',
                      fontWeight: 800,
                      fontSize: '1.2rem',
                      width: '140px',
                      height: '34px',
                      borderRadius: '8px',
                      background: 'rgba(255, 255, 255, 0.08)',
                      border: '1px solid rgba(99, 102, 241, 0.45)',
                      color: '#ffffff',
                      boxSizing: 'border-box',
                      padding: '2px 8px',
                      outline: 'none',
                    }}
                    onChange={(e) => setMovCantidad(Math.max(0, parseFloat(e.target.value) || 0))}
                  />

                  {factorNum > 1 && (
                    <span
                      style={{
                        fontSize: '0.82rem',
                        color: '#c7d2fe',
                        background: 'rgba(99, 102, 241, 0.18)',
                        border: '1px solid rgba(99, 102, 241, 0.3)',
                        padding: '4px 10px',
                        borderRadius: '6px',
                        fontWeight: 700,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {esModoPresentacion
                        ? `${selectedProd?.unidad_venta || selectedProd?.unidad_compra || 'Caja'}(s) (${unidadesCalculadas.toFixed(0)} unds)`
                        : `${unidadesCalculadas.toFixed(0)} unds`}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  style={{
                    width: '38px',
                    height: '36px',
                    fontSize: '1.35rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    borderRadius: '8px',
                    background: 'rgba(255, 255, 255, 0.06)',
                    border: '1px solid rgba(255, 255, 255, 0.08)',
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    transition: 'all 0.15s ease',
                  }}
                  onClick={() => setMovCantidad((c) => Number(c) + 1)}
                  title="Aumentar cantidad"
                >
                  +
                </button>
              </div>
            </div>

            {/* Costo y Factor de Empaque en caso de entrada */}
            {movTipo === 'entrada' ? (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, marginBottom: 4 }}>
                  <span style={{ fontSize: '0.74rem', color: '#94a3b8', fontWeight: 700 }}>
                    MODALIDAD DE COSTO:
                  </span>
                  {factorNum > 1 && (
                    <div style={{ display: 'flex', gap: 4, background: 'rgba(255,255,255,0.06)', borderRadius: 6, padding: 2 }}>
                      <button
                        type="button"
                        onClick={() => setModoCostoEntrada('por_empaque')}
                        style={{
                          padding: '2px 8px',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          borderRadius: 4,
                          border: 'none',
                          cursor: 'pointer',
                          background: modoCostoEntrada === 'por_empaque' ? '#0ea5e9' : 'transparent',
                          color: '#fff',
                        }}
                      >
                        Por {selectedProd?.unidad_compra || 'Paquete'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setModoCostoEntrada('por_unidad')}
                        style={{
                          padding: '2px 8px',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          borderRadius: 4,
                          border: 'none',
                          cursor: 'pointer',
                          background: modoCostoEntrada === 'por_unidad' ? '#0ea5e9' : 'transparent',
                          color: '#fff',
                        }}
                      >
                        Por Unidad individual
                      </button>
                    </div>
                  )}
                </div>

                <div className="two-col-fields-tsx">
                  <div className="form-field-tsx">
                    <label>
                      {modoCostoEntrada === 'por_empaque' && factorNum > 1
                        ? `COSTO POR ${ (selectedProd?.unidad_compra || 'PAQUETE').toUpperCase()} (RD$) *`
                        : 'COSTO UNITARIO POR PIEZA (RD$) *'}
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={movCosto}
                      onChange={(e) => setMovCosto(e.target.value)}
                    />
                  </div>
                  <div className="form-field-tsx">
                    <label>FACTOR EMPAQUE (UDS / CAJA) *</label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={movFactorCompra}
                      onChange={(e) => setMovFactorCompra(e.target.value)}
                    />
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="two-col-fields-tsx">
                  <div className="form-field-tsx">
                    <label>COSTO UNITARIO ($)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={movCosto}
                      onChange={(e) => setMovCosto(e.target.value)}
                    />
                  </div>
                  <div className="form-field-tsx">
                    <label>PRECIO UNITARIO ($)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={movPrecio}
                      onChange={(e) => setMovPrecio(e.target.value)}
                    />
                  </div>
                </div>
              </>
            )}

            {/* Proveedor si es entrada */}
            {movTipo === 'entrada' && (
              <div className="form-field-tsx">
                <label>PROVEEDOR</label>
                <select value={movProveedor} onChange={(e) => setMovProveedor(e.target.value)}>
                  <option value="">Seleccione proveedor...</option>
                  {proveedores.map((pr) => (
                    <option key={pr.id} value={pr.nombre}>
                      {pr.nombre}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Factura / Referencia */}
            <div className="form-field-tsx">
              <label>FACTURA / REFERENCIA</label>
              <input
                type="text"
                placeholder="FAC-000000"
                value={movReferencia}
                onChange={(e) => setMovReferencia(e.target.value)}
              />
            </div>

            {/* Notas opcionales */}
            <div className="form-field-tsx">
              <label>NOTAS (OPCIONAL)</label>
              <input
                type="text"
                placeholder="Notas adicionales"
                value={movNotas}
                onChange={(e) => setMovNotas(e.target.value)}
              />
            </div>

            {/* Botones de acción */}
            <div className="entry-actions-tsx">
              <button type="submit" className="btn-primary-tsx full-width" disabled={submittingMov}>
                {submittingMov ? 'Registrando...' : '✓ Registrar movimiento'}
              </button>
              <button
                type="button"
                className="btn-secondary-tsx full-width"
                onClick={handleClear}
              >
                Limpiar Formulario
              </button>
            </div>
          </form>

          {/* Panel Derecho: Resumen del Movimiento (100% ERP_MDRPOST_TSX) */}
          <div className="entry-summary-card-tsx">
            <h3>📊 Resumen del Movimiento</h3>
            {selectedProd ? (
              <div className="summary-details-tsx">
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    paddingBottom: 12,
                    marginBottom: 8,
                    borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
                  }}
                >
                  <div
                    style={{
                      width: 72,
                      height: 72,
                      borderRadius: 10,
                      background: '#ffffff',
                      border: '1px solid rgba(255,255,255,0.18)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'hidden',
                      flexShrink: 0,
                      padding: 4,
                    }}
                  >
                    {selectedProd.imagen ? (
                      <img
                        src={selectedProd.imagen}
                        alt={selectedProd.nombre}
                        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                      />
                    ) : (
                      <span style={{ fontSize: '2rem' }}>📦</span>
                    )}
                  </div>
                  <div>
                    <strong style={{ display: 'block', fontSize: '0.96rem', color: '#f8fafc' }}>
                      {selectedProd.nombre}
                    </strong>
                    <small style={{ color: '#94a3b8' }}>
                      {selectedProd.categoria || 'General'} · {selectedProd.codigo_barras || `#${selectedProd.id}`}
                    </small>
                  </div>
                </div>

                <div className="summary-row">
                  <span>Stock actual:</span>
                  <strong>{selectedProd.stock ?? 0}</strong>
                </div>

                <div className="summary-row">
                  <span>Stock resultante:</span>
                  <strong style={{ color: '#10b981' }}>
                    {nextStock.toFixed(2)}
                  </strong>
                </div>

                {movTipo === 'entrada' && (
                  <>
                    <div className="summary-row">
                      <span>Unidades entrantes:</span>
                      <strong style={{ color: '#34d399' }}>
                        +{unidadesEntrantes.toFixed(2)} unds ({movCantidad} × {factorNum})
                      </strong>
                    </div>

                    <div className="summary-row">
                      <span>Lote correlativo FIFO:</span>
                      <strong style={{ color: '#fbbf24' }}>{siguienteLote}</strong>
                    </div>

                    <div className="summary-row">
                      <span>Costo unitario:</span>
                      <strong style={{ color: '#38bdf8' }}>
                        RD$ {costoUnitarioCalculado.toFixed(2)}
                      </strong>
                    </div>

                    {totalGastoCalculado > 0 && (
                      <div className="summary-row">
                        <span>Desembolso Caja General:</span>
                        <strong style={{ color: '#f87171' }}>
                          RD$ {totalGastoCalculado.toFixed(2)}
                        </strong>
                      </div>
                    )}
                  </>
                )}

                <div className="summary-row">
                  <span>Importe total:</span>
                  <strong style={{ color: '#a78bfa', fontSize: '1.05rem' }}>
                    RD$ {(movTipo === 'entrada' ? totalGastoCalculado : ((parseFloat(movCosto) || parseFloat(movPrecio) || 0) * movCantidad)).toFixed(2)}
                  </strong>
                </div>
              </div>
            ) : (
              <p style={{ color: '#94a3b8', fontSize: '0.9rem', lineHeight: 1.5, margin: 0 }}>
                Selecciona o escanea un producto para previsualizar su imagen, el impacto en stock y costos.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
