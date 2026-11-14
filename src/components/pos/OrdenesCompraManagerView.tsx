import React, { useState, useMemo, useEffect } from 'react';
import {
  FileText,
  Plus,
  Trash2,
  CheckCircle2,
  Lock,
  AlertTriangle,
  Eye,
  Edit3,
  ArrowLeft,
  Search,
  Filter,
  Gift,
  Truck,
  DollarSign,
  Calendar,
  Layers,
  ShieldCheck,
  Package,
  Info,
  RefreshCw,
  Printer,
  ChevronRight,
  TrendingUp,
  Sparkles,
} from 'lucide-react';
import { ErpProducto, ErpProveedor } from './ProductFormModal';
import {
  purchaseOrderService,
  OrdenCompra,
  LineaOrdenCompra,
  EstadoOrdenCompra,
  TipoLineaOrden,
  ComparativaPreciosProducto,
} from '../../services/purchaseOrderService';
import { inventoryService, LoteFIFO } from '../../services/inventoryService';
import { store } from '../../services/storeService';

interface OrdenesCompraManagerViewProps {
  products: ErpProducto[];
  proveedores: ErpProveedor[];
  onOpenMobileMenu?: () => void;
  onProductsUpdated?: () => void;
  showToast: (titulo: string, msj?: string, tipo?: 'success' | 'error' | 'info' | 'warning') => void;
}

export const OrdenesCompraManagerView: React.FC<OrdenesCompraManagerViewProps> = ({
  products,
  proveedores,
  onOpenMobileMenu,
  onProductsUpdated,
  showToast,
}) => {
  // Lista de órdenes
  const [ordenes, setOrdenes] = useState<OrdenCompra[]>(() => purchaseOrderService.getOrdenes());
  const [filtroEstado, setFiltroEstado] = useState<string>('todos');
  const [busqueda, setBusqueda] = useState<string>('');

  // Vista activa: 'lista' o 'formulario' o 'detalle_fifo'
  const [vista, setVista] = useState<'lista' | 'formulario' | 'detalle_fifo'>('lista');
  const [ordenActiva, setOrdenActiva] = useState<OrdenCompra | null>(null);

  // Producto enfocado para comparador de precios lateral
  const [productoComparadoId, setProductoComparadoId] = useState<number | null>(null);

  // Modal de confirmación para Registrar en Inventario
  const [modalRegistrarOpen, setModalRegistrarOpen] = useState(false);
  const [cuentaPagoSeleccionada, setCuentaPagoSeleccionada] = useState('Caja General');
  const [procesandoRegistro, setProcesandoRegistro] = useState(false);

  // Modal de visualización de capas FIFO registradas
  const [capasModalOpen, setCapasModalOpen] = useState(false);
  const [capasDeOrden, setCapasDeOrden] = useState<LoteFIFO[]>([]);

  // Recargar órdenes
  const recargarOrdenes = () => {
    setOrdenes(purchaseOrderService.getOrdenes());
  };

  // Formato monetario dominicano
  const fmt = (n: number) =>
    `RD$ ${Number(n || 0).toLocaleString('es-DO', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  // Formato con decimales extendidos si aplica
  const fmtCosto = (n: number) => {
    const val = Number(n || 0);
    const hasLongDecimals = (val * 100) % 1 !== 0;
    return `RD$ ${val.toLocaleString('es-DO', {
      minimumFractionDigits: 2,
      maximumFractionDigits: hasLongDecimals ? 4 : 2,
    })}`;
  };

  // Filtrado de la lista
  const ordenesFiltradas = useMemo(() => {
    return ordenes.filter((o) => {
      if (filtroEstado !== 'todos' && o.estado !== filtroEstado) return false;
      if (!busqueda) return true;
      const q = busqueda.toLowerCase().trim();
      return (
        o.id.toLowerCase().includes(q) ||
        o.proveedor_nombre.toLowerCase().includes(q) ||
        (o.factura_referencia || '').toLowerCase().includes(q)
      );
    });
  }, [ordenes, filtroEstado, busqueda]);

  // Métricas superiores
  const metricas = useMemo(() => {
    const total = ordenes.length;
    const borradores = ordenes.filter((o) => o.estado === 'Borrador').length;
    const confirmadas = ordenes.filter((o) => o.estado === 'Confirmada').length;
    const registradas = ordenes.filter((o) => o.estado === 'Registrada en Inventario').length;
    const montoTotal = ordenes
      .filter((o) => o.estado === 'Registrada en Inventario')
      .reduce((acc, o) => acc + (o.total_general || 0), 0);

    return { total, borradores, confirmadas, registradas, montoTotal };
  }, [ordenes]);

  // Comparativa de precios del producto enfocado
  const comparativaActiva = useMemo<ComparativaPreciosProducto | null>(() => {
    if (!productoComparadoId) return null;
    return purchaseOrderService.obtenerComparativaPrecios(productoComparadoId, products);
  }, [productoComparadoId, products]);

  // ──────────────────────────────────────────────────────────────────────────
  // ACCIONES DE FORMULARIO DE ORDEN
  // ──────────────────────────────────────────────────────────────────────────

  const handleNuevaOrden = () => {
    const nueva = purchaseOrderService.crearNuevaOrden(
      proveedores[0]?.id,
      proveedores
    );
    setOrdenActiva(nueva);
    setProductoComparadoId(null);
    setVista('formulario');
  };

  const handleEditarOrden = (o: OrdenCompra) => {
    setOrdenActiva(JSON.parse(JSON.stringify(o)));
    if (o.lineas && o.lineas[0]) {
      setProductoComparadoId(o.lineas[0].producto_id);
    } else {
      setProductoComparadoId(null);
    }
    setVista('formulario');
  };

  const handleCambiarProveedor = (provId: string) => {
    if (!ordenActiva || ordenActiva.registrada_en_inventario) return;
    const prov = proveedores.find((p) => String(p.id) === String(provId));
    setOrdenActiva({
      ...ordenActiva,
      proveedor_id: provId,
      proveedor_nombre: prov ? prov.nombre : 'Proveedor General',
      proveedor_rnc: prov?.rnc || '',
      proveedor_telefono: prov?.telefono || '',
    });
  };

  // Agregar línea (Compra regular o Bonificación)
  const handleAgregarLinea = (tipo: TipoLineaOrden = 'compra') => {
    if (!ordenActiva || ordenActiva.registrada_en_inventario) return;
    const primerProd = products[0];
    if (!primerProd) {
      showToast('Sin productos', 'No hay productos registrados en el catálogo.', 'warning');
      return;
    }

    const esBoni = tipo === 'bonificacion';
    const costoSugerido = esBoni ? 0 : Number(primerProd.costo || 0);

    const nuevaLinea: LineaOrdenCompra = {
      id: crypto.randomUUID ? crypto.randomUUID() : `linea-${Date.now()}-${Math.random()}`,
      producto_id: primerProd.id,
      producto_nombre: primerProd.nombre,
      codigo_barras: primerProd.codigo_barras,
      unidad_medida: primerProd.unidad_medida || 'Und',
      tipo,
      cantidad: 1,
      costo_unitario: costoSugerido,
      itbis_pct: esBoni ? 0 : 18,
      subtotal: esBoni ? 0 : costoSugerido,
      itbis_monto: esBoni ? 0 : Math.round(costoSugerido * 0.18 * 100) / 100,
      total: esBoni ? 0 : Math.round((costoSugerido + costoSugerido * 0.18) * 100) / 100,
    };

    const nuevasLineas = [...ordenActiva.lineas, nuevaLinea];
    const ordenActualizada = purchaseOrderService.normalizarOrden({
      ...ordenActiva,
      lineas: nuevasLineas,
    });
    setOrdenActiva(ordenActualizada);
    setProductoComparadoId(primerProd.id);
  };

  // Modificar línea de la orden
  const handleActualizarLinea = (index: number, cambios: Partial<LineaOrdenCompra>) => {
    if (!ordenActiva || ordenActiva.registrada_en_inventario) return;

    const copiaLineas = [...ordenActiva.lineas];
    const lineaActual = copiaLineas[index];
    if (!lineaActual) return;

    // Si cambió el producto, actualizar nombre y costo sugerido si es compra
    if (cambios.producto_id !== undefined && cambios.producto_id !== lineaActual.producto_id) {
      const prodNuevo = products.find((p) => p.id === cambios.producto_id);
      if (prodNuevo) {
        cambios.producto_nombre = prodNuevo.nombre;
        cambios.codigo_barras = prodNuevo.codigo_barras;
        cambios.unidad_medida = prodNuevo.unidad_medida || 'Und';
        if (lineaActual.tipo === 'compra' && cambios.costo_unitario === undefined) {
          cambios.costo_unitario = Number(prodNuevo.costo || 0);
        }
      }
      setProductoComparadoId(cambios.producto_id);
    }

    // Si cambió el tipo a bonificación, forzar costo 0 e ITBIS 0
    if (cambios.tipo === 'bonificacion') {
      cambios.costo_unitario = 0;
      cambios.itbis_pct = 0;
    } else if (cambios.tipo === 'compra' && lineaActual.tipo === 'bonificacion') {
      const p = products.find((x) => x.id === lineaActual.producto_id);
      cambios.costo_unitario = Number(p?.costo || 0);
      cambios.itbis_pct = 18;
    }

    const combinada = { ...lineaActual, ...cambios };
    copiaLineas[index] = combinada;

    const normalizada = purchaseOrderService.normalizarOrden({
      ...ordenActiva,
      lineas: copiaLineas,
    });
    setOrdenActiva(normalizada);
  };

  const handleEliminarLinea = (index: number) => {
    if (!ordenActiva || ordenActiva.registrada_en_inventario) return;
    const copia = ordenActiva.lineas.filter((_, idx) => idx !== index);
    const normalizada = purchaseOrderService.normalizarOrden({
      ...ordenActiva,
      lineas: copia,
    });
    setOrdenActiva(normalizada);
  };

  // Guardar como Borrador
  const handleGuardarBorrador = () => {
    if (!ordenActiva) return;
    try {
      const guardada = purchaseOrderService.guardarOrden({
        ...ordenActiva,
        estado: 'Borrador',
      });
      setOrdenActiva(guardada);
      recargarOrdenes();
      showToast('Orden guardada', `Orden ${guardada.id} guardada en estado Borrador.`, 'success');
    } catch (e: any) {
      showToast('Error', e.message || 'No se pudo guardar la orden', 'error');
    }
  };

  // Confirmar Orden
  const handleConfirmarOrden = () => {
    if (!ordenActiva) return;
    if (ordenActiva.lineas.length === 0) {
      showToast('Orden vacía', 'Agrega al menos un producto antes de confirmar la orden.', 'warning');
      return;
    }
    try {
      // Guardar primero los cambios actuales
      purchaseOrderService.guardarOrden(ordenActiva);
      const confirmada = purchaseOrderService.confirmarOrden(ordenActiva.id);
      setOrdenActiva(confirmada);
      recargarOrdenes();
      showToast('Orden Confirmada', `La orden ${confirmada.id} está confirmada y lista para ingresar a almacén.`, 'success');
    } catch (e: any) {
      showToast('Error', e.message || 'No se pudo confirmar la orden', 'error');
    }
  };

  // Revertir a Borrador
  const handleRevertirABorrador = () => {
    if (!ordenActiva) return;
    try {
      const revertida = purchaseOrderService.revertirABorrador(ordenActiva.id);
      setOrdenActiva(revertida);
      recargarOrdenes();
      showToast('Estado revertido', `Orden ${revertida.id} volvió a estado Borrador para edición.`, 'info');
    } catch (e: any) {
      showToast('Error', e.message || 'No se pudo revertir la orden', 'error');
    }
  };

  // Eliminar orden
  const handleEliminarOrden = (id: string) => {
    if (!window.confirm(`¿Estás seguro de eliminar la orden ${id}? Esta acción no se puede deshacer.`)) {
      return;
    }
    try {
      const ok = purchaseOrderService.eliminarOrden(id);
      if (ok) {
        recargarOrdenes();
        if (ordenActiva?.id === id) {
          setVista('lista');
          setOrdenActiva(null);
        }
        showToast('Orden eliminada', `Orden ${id} eliminada exitosamente.`, 'success');
      }
    } catch (e: any) {
      showToast('Error', e.message || 'No se pudo eliminar la orden', 'error');
    }
  };

  // ──────────────────────────────────────────────────────────────────────────
  // EJECUCIÓN DEL REGISTRO EN INVENTARIO (FIFO + STOCK + KARDEX)
  // ──────────────────────────────────────────────────────────────────────────

  const handleEjecutarRegistroEnInventario = () => {
    if (!ordenActiva) return;
    setProcesandoRegistro(true);

    try {
      const res = purchaseOrderService.registrarEnInventario(
        ordenActiva.id,
        store.getActiveAdminUser().nombre,
        cuentaPagoSeleccionada
      );

      if (!res.success) {
        showToast('Error al registrar', res.error || 'Ocurrió un error al procesar el inventario', 'error');
        setProcesandoRegistro(false);
        return;
      }

      setOrdenActiva(res.orden);
      recargarOrdenes();
      setModalRegistrarOpen(false);
      setProcesandoRegistro(false);

      if (onProductsUpdated) {
        onProductsUpdated();
      }

      showToast(
        '¡Registro Exitoso en Inventario!',
        `Se crearon ${res.capasFifoCreadas.length} capas FIFO y se ingresaron ${res.orden.unidades_totales} unidades físicas (${res.orden.unidades_pagadas} pagadas + ${res.orden.unidades_bonificadas} bonificadas). La orden ha sido bloqueada.`,
        'success'
      );
    } catch (err: any) {
      setProcesandoRegistro(false);
      showToast('Error', err.message || 'Fallo durante el registro en inventario', 'error');
    }
  };

  // Ver capas FIFO creadas para esta orden
  const handleVerCapasFifo = (orden: OrdenCompra) => {
    const todasCapas = inventoryService.getLotesFifo();
    const filtradas = todasCapas.filter((c) => c.orden_compra_id === orden.id);
    setCapasDeOrden(filtradas);
    setCapasModalOpen(true);
  };

  return (
    <div className="tsx-page-wrap">
      {/* ══════════════════════════════════════════════════════════════════════
          CABECERA DEL MÓDULO
          ══════════════════════════════════════════════════════════════════════ */}
      <header className="inv-topbar-tsx">
        <div className="inv-topbar-left" style={{ minWidth: 0, flex: 1 }}>
          {onOpenMobileMenu && (
            <button
              type="button"
              className="btn-modules-tsx"
              onClick={onOpenMobileMenu}
              title="Menú de Módulos"
            >
              <span>☰</span>
              <span>Módulos</span>
            </button>
          )}

          <div className="inv-module-heading" style={{ minWidth: 0, flex: 1 }}>
            <span className="inv-module-icon">📋</span>
            <div style={{ minWidth: 0, flex: 1, overflow: 'hidden' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <h1 className="inv-module-title">Órdenes de Compra</h1>
                <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  Facturas & FIFO
                </span>
              </div>
              <p className="inv-module-subtitle page-subtitle-responsive">
                Control de compras a proveedores, bonificaciones de regalo a costo 0 y trazabilidad FIFO
              </p>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {vista === 'formulario' ? (
            <button
              type="button"
              className="tsx-btn-sm"
              onClick={() => {
                recargarOrdenes();
                setVista('lista');
              }}
              style={{ background: '#1e293b', color: '#f8fafc' }}
            >
              <ArrowLeft size={16} />
              <span>Volver a la Lista</span>
            </button>
          ) : (
            <button
              type="button"
              className="tsx-btn-primary"
              onClick={handleNuevaOrden}
              style={{
                background: 'linear-gradient(135deg, #10b981, #059669)',
                color: '#ffffff',
                fontWeight: 800,
                padding: '8px 16px',
                borderRadius: 10,
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                boxShadow: '0 4px 14px rgba(16, 185, 129, 0.35)',
              }}
            >
              <Plus size={18} />
              <span>+ Nueva Orden de Compra</span>
            </button>
          )}
        </div>
      </header>

      <div className="inv-content-scroll-tsx">
        {/* ══════════════════════════════════════════════════════════════════════
            VISTA 1: LISTA GENERAL DE ÓRDENES
            ══════════════════════════════════════════════════════════════════════ */}
        {vista === 'lista' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Tarjetas de Métricas */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 bg-slate-900/80 border border-slate-800 rounded-2xl flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                    Total Órdenes
                  </span>
                  <span className="text-xl font-black text-white">{metricas.total}</span>
                </div>
                <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-400 flex items-center justify-center">
                  <FileText size={20} />
                </div>
              </div>

              <div className="p-3.5 bg-slate-900/80 border border-slate-800 rounded-2xl flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider block">
                    En Borrador
                  </span>
                  <span className="text-xl font-black text-amber-400">{metricas.borradores}</span>
                </div>
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-400 flex items-center justify-center">
                  <Edit3 size={20} />
                </div>
              </div>

              <div className="p-3.5 bg-slate-900/80 border border-slate-800 rounded-2xl flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold text-purple-400 uppercase tracking-wider block">
                    Confirmadas (Pendientes)
                  </span>
                  <span className="text-xl font-black text-purple-400">{metricas.confirmadas}</span>
                </div>
                <div className="w-10 h-10 rounded-xl bg-purple-500/10 text-purple-400 flex items-center justify-center">
                  <Layers size={20} />
                </div>
              </div>

              <div className="p-3.5 bg-slate-900/80 border border-slate-800 rounded-2xl flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider block">
                    En Almacén (FIFO)
                  </span>
                  <span className="text-xl font-black text-emerald-400">{metricas.registradas}</span>
                </div>
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center">
                  <ShieldCheck size={20} />
                </div>
              </div>
            </div>

            {/* Barra de Filtros y Búsqueda */}
            <div className="flex flex-col sm:flex-row gap-3 items-center justify-between bg-slate-900/60 p-3 rounded-2xl border border-slate-800">
              <div className="relative flex-1 w-full">
                <Search
                  size={16}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  placeholder="Buscar por # de orden (OC-0001), proveedor o factura..."
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 bg-slate-800/80 border border-slate-700 rounded-xl text-xs text-white focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
                {(['todos', 'Borrador', 'Confirmada', 'Registrada en Inventario'] as const).map(
                  (est) => (
                    <button
                      key={est}
                      type="button"
                      onClick={() => setFiltroEstado(est)}
                      className={`text-xs px-3 py-1.5 rounded-xl font-bold whitespace-nowrap transition-all ${
                        filtroEstado === est
                          ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/20'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {est === 'todos' ? 'Todas' : est}
                    </button>
                  )
                )}
              </div>
            </div>

            {/* Tabla de Órdenes */}
            <div className="tsx-table-card overflow-hidden">
              {ordenesFiltradas.length === 0 ? (
                <div className="text-center py-16 px-4">
                  <span className="text-4xl block mb-2">📋</span>
                  <h3 className="text-base font-bold text-white mb-1">
                    No hay órdenes de compra registradas
                  </h3>
                  <p className="text-xs text-slate-400 max-w-md mx-auto mb-4">
                    Crea tu primera orden de compra para ingresar productos al inventario con capas
                    FIFO, registrar bonificaciones de proveedores y mantener el costo exacto.
                  </p>
                  <button
                    type="button"
                    onClick={handleNuevaOrden}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all shadow-md inline-flex items-center gap-2"
                  >
                    <Plus size={16} />
                    <span>Crear Primera Orden</span>
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="tsx-table">
                    <thead>
                      <tr>
                        <th># Orden</th>
                        <th>Fecha</th>
                        <th>Proveedor</th>
                        <th>Factura / Ref</th>
                        <th>Unidades (Pagadas + Regalo)</th>
                        <th>Total Orden</th>
                        <th>Estado</th>
                        <th style={{ textAlign: 'right' }}>Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ordenesFiltradas.map((o) => {
                        const esRegistrada = o.estado === 'Registrada en Inventario';
                        const esConfirmada = o.estado === 'Confirmada';
                        const esBorrador = o.estado === 'Borrador';

                        return (
                          <tr key={o.id} className="hover:bg-slate-800/40">
                            <td>
                              <span className="font-extrabold text-white text-xs">{o.id}</span>
                            </td>
                            <td className="text-xs text-slate-300">{o.fecha}</td>
                            <td>
                              <div className="font-bold text-xs text-white">
                                {o.proveedor_nombre || 'Sin Proveedor'}
                              </div>
                              {o.proveedor_rnc && (
                                <div className="text-[10px] text-slate-400">
                                  RNC: {o.proveedor_rnc}
                                </div>
                              )}
                            </td>
                            <td className="text-xs text-slate-300">
                              {o.factura_referencia ? (
                                <span className="bg-slate-800 px-2 py-0.5 rounded font-mono text-[11px] text-slate-200">
                                  {o.factura_referencia}
                                </span>
                              ) : (
                                <span className="text-slate-500 italic">S/N</span>
                              )}
                            </td>
                            <td>
                              <div className="text-xs font-black text-white">
                                {o.unidades_totales || 0} unds
                              </div>
                              <div className="text-[10px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                                <span>{o.unidades_pagadas || 0} pagadas</span>
                                {Boolean(o.unidades_bonificadas) && (
                                  <span className="text-purple-400 font-bold bg-purple-500/10 px-1 rounded">
                                    +{o.unidades_bonificadas} regalo
                                  </span>
                                )}
                              </div>
                            </td>
                            <td>
                              <div className="text-xs font-black text-emerald-400">
                                {fmt(o.total_general)}
                              </div>
                              {o.total_itbis > 0 && (
                                <div className="text-[10px] text-slate-400">
                                  ITBIS: {fmt(o.total_itbis)}
                                </div>
                              )}
                            </td>
                            <td>
                              {esRegistrada && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-black px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                                  <Lock size={12} />
                                  <span>En Inventario</span>
                                </span>
                              )}
                              {esConfirmada && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-black px-2.5 py-1 rounded-full bg-purple-500/15 text-purple-400 border border-purple-500/30">
                                  <CheckCircle2 size={12} />
                                  <span>Confirmada</span>
                                </span>
                              )}
                              {esBorrador && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-black px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/30">
                                  <Edit3 size={12} />
                                  <span>Borrador</span>
                                </span>
                              )}
                            </td>
                            <td style={{ textAlign: 'right' }}>
                              <div className="flex items-center justify-end gap-1.5">
                                {esRegistrada ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleEditarOrden(o)}
                                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
                                      title="Ver Detalle (Solo Lectura)"
                                    >
                                      <Eye size={15} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleVerCapasFifo(o)}
                                      className="p-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 transition-colors"
                                      title="Ver Capas FIFO Creadas"
                                    >
                                      <Layers size={15} />
                                    </button>
                                  </>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleEditarOrden(o)}
                                      className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1 shadow-sm"
                                    >
                                      <Edit3 size={13} />
                                      <span>{esConfirmada ? 'Gestionar' : 'Editar'}</span>
                                    </button>
                                    {esBorrador && (
                                      <button
                                        type="button"
                                        onClick={() => handleEliminarOrden(o.id)}
                                        className="p-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 transition-colors"
                                        title="Eliminar Borrador"
                                      >
                                        <Trash2 size={15} />
                                      </button>
                                    )}
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════════
            VISTA 2: FORMULARIO Y GESTIÓN DE LA ORDEN DE COMPRA
            ══════════════════════════════════════════════════════════════════════ */}
        {vista === 'formulario' && ordenActiva && (
          <div className="flex flex-col lg:flex-row gap-5">
            {/* Panel Principal de la Orden */}
            <div className="flex-1 flex flex-col gap-4">
              {/* Banner de Estado Bloqueado */}
              {ordenActiva.registrada_en_inventario && (
                <div className="p-4 bg-emerald-950/50 border-2 border-emerald-500/40 rounded-2xl flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                      <Lock size={20} />
                    </div>
                    <div>
                      <h4 className="text-xs font-black text-emerald-300 uppercase tracking-wider">
                        ORDEN BLOQUEADA • REGISTRADA EN INVENTARIO
                      </h4>
                      <p className="text-[11px] text-emerald-200/80">
                        Esta compra ya ingresó al stock físico con capas FIFO independientes. Se
                        encuentra en modo solo lectura para proteger la integridad contable.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleVerCapasFifo(ordenActiva)}
                    className="px-3 py-1.5 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs hover:bg-emerald-400 transition-all shadow-md shrink-0 flex items-center gap-1.5"
                  >
                    <Layers size={14} />
                    <span>Ver Capas FIFO</span>
                  </button>
                </div>
              )}

              {/* Cabecera / Datos Generales de la Orden */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4.5">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-800">
                  <div className="flex items-center gap-3">
                    <span className="text-2xl">🧾</span>
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-lg font-black text-white">{ordenActiva.id}</h2>
                        <span
                          className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                            ordenActiva.estado === 'Registrada en Inventario'
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                              : ordenActiva.estado === 'Confirmada'
                              ? 'bg-purple-500/20 text-purple-400 border border-purple-500/30'
                              : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                          }`}
                        >
                          {ordenActiva.estado}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-400">
                        Factura de Proveedor y Recepción de Mercancía
                      </span>
                    </div>
                  </div>

                  {/* Acciones de Estado de la Orden */}
                  <div className="flex flex-wrap items-center gap-2">
                    {ordenActiva.estado === 'Borrador' && (
                      <>
                        <button
                          type="button"
                          onClick={handleGuardarBorrador}
                          className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold transition-all"
                        >
                          Guardar Borrador
                        </button>
                        <button
                          type="button"
                          onClick={handleConfirmarOrden}
                          className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-black transition-all shadow-md flex items-center gap-1.5"
                        >
                          <CheckCircle2 size={16} />
                          <span>Confirmar Orden</span>
                        </button>
                      </>
                    )}

                    {ordenActiva.estado === 'Confirmada' && !ordenActiva.registrada_en_inventario && (
                      <>
                        <button
                          type="button"
                          onClick={handleRevertirABorrador}
                          className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-amber-300 rounded-xl text-xs font-bold transition-all"
                        >
                          Volver a Borrador
                        </button>
                        <button
                          type="button"
                          onClick={() => setModalRegistrarOpen(true)}
                          className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-xs font-black transition-all shadow-lg shadow-emerald-600/30 flex items-center gap-2 animate-pulse"
                        >
                          <ShieldCheck size={18} />
                          <span>📥 REGISTRAR EN INVENTARIO (FIFO)</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Campos de la cabecera */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-[10px] font-black uppercase text-slate-400 mb-1">
                      Proveedor *
                    </label>
                    <select
                      value={String(ordenActiva.proveedor_id || '')}
                      onChange={(e) => handleCambiarProveedor(e.target.value)}
                      disabled={ordenActiva.registrada_en_inventario}
                      className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs text-white font-bold focus:outline-none focus:border-emerald-500 disabled:opacity-60"
                    >
                      <option value="">Selecciona un proveedor</option>
                      {proveedores.map((p) => (
                        <option key={p.id} value={String(p.id)}>
                          {p.nombre} {p.rnc ? `(RNC: ${p.rnc})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-black uppercase text-slate-400 mb-1">
                      Fecha de la Compra *
                    </label>
                    <input
                      type="date"
                      value={ordenActiva.fecha}
                      disabled={ordenActiva.registrada_en_inventario}
                      onChange={(e) =>
                        setOrdenActiva({ ...ordenActiva, fecha: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs text-white font-bold focus:outline-none focus:border-emerald-500 disabled:opacity-60"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-black uppercase text-slate-400 mb-1">
                      # Factura / NCF del Proveedor
                    </label>
                    <input
                      type="text"
                      placeholder="Ej: B01-00000045"
                      value={ordenActiva.factura_referencia || ''}
                      disabled={ordenActiva.registrada_en_inventario}
                      onChange={(e) =>
                        setOrdenActiva({ ...ordenActiva, factura_referencia: e.target.value })
                      }
                      className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs text-white font-bold focus:outline-none focus:border-emerald-500 disabled:opacity-60 font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Detalle de Productos y Bonificaciones */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4.5">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                  <div>
                    <h3 className="text-sm font-black text-white flex items-center gap-2">
                      <span>📦 Detalle de Líneas</span>
                      <span className="text-[11px] font-normal text-slate-400">
                        ({ordenActiva.lineas.length} productos)
                      </span>
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Agrega productos comprados y regalos/bonificaciones del suplidor
                    </p>
                  </div>

                  {!ordenActiva.registrada_en_inventario && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleAgregarLinea('compra')}
                        className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border border-slate-700"
                      >
                        <Plus size={14} />
                        <span>+ Producto Comprado</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleAgregarLinea('bonificacion')}
                        className="px-3.5 py-1.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white rounded-xl text-xs font-black transition-all shadow-md shadow-purple-600/25 flex items-center gap-1.5"
                      >
                        <Gift size={14} />
                        <span>🎁 + Agregar Bonificación</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Tabla de Líneas */}
                {ordenActiva.lineas.length === 0 ? (
                  <div className="p-8 text-center border-2 border-dashed border-slate-800 rounded-xl">
                    <span className="text-3xl block mb-2">📥</span>
                    <p className="text-xs font-bold text-slate-300 mb-1">
                      No has agregado líneas a esta orden
                    </p>
                    <p className="text-[11px] text-slate-400 mb-3">
                      Comienza agregando productos comprados o bonificaciones que te regaló el
                      proveedor.
                    </p>
                    <div className="flex justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleAgregarLinea('compra')}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl"
                      >
                        + Agregar Compra
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAgregarLinea('bonificacion')}
                        className="px-3 py-1.5 bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold rounded-xl flex items-center gap-1"
                      >
                        <Gift size={13} />
                        <span>+ Agregar Bonificación</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="overflow-x-auto -mx-2 pb-2">
                    <table className="w-full min-w-[940px] text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-800 text-[10px] font-black uppercase text-slate-400">
                          <th className="py-2.5 px-2 text-center" style={{ width: 110, minWidth: 110 }}>
                            Tipo
                          </th>
                          <th className="py-2.5 px-2" style={{ minWidth: 220 }}>
                            Producto
                          </th>
                          <th className="py-2.5 px-2 text-center" style={{ width: 95, minWidth: 95 }}>
                            Cant. Unds
                          </th>
                          <th className="py-2.5 px-2 text-right" style={{ width: 110, minWidth: 110 }}>
                            Costo Und.
                          </th>
                          <th className="py-2.5 px-2 text-center" style={{ width: 95, minWidth: 95 }}>
                            % ITBIS
                          </th>
                          <th className="py-2.5 px-2 text-right" style={{ width: 105, minWidth: 105 }}>
                            Subtotal
                          </th>
                          <th className="py-2.5 px-2 text-right" style={{ width: 95, minWidth: 95 }}>
                            ITBIS RD$
                          </th>
                          <th className="py-2.5 px-2 text-right" style={{ width: 110, minWidth: 110 }}>
                            Total Línea
                          </th>
                          {!ordenActiva.registrada_en_inventario && (
                            <th className="py-2.5 px-2 text-center" style={{ width: 45, minWidth: 45 }}></th>
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {ordenActiva.lineas.map((linea, idx) => {
                          const esBoni = linea.tipo === 'bonificacion';
                          const prodInfo = products.find((p) => p.id === linea.producto_id);
                          const compInfo = purchaseOrderService.obtenerComparativaPrecios(
                            linea.producto_id,
                            products
                          );
                          const costoMinimoHistorico = compInfo.costo_minimo;
                          const tieneSobreprecio =
                            !esBoni &&
                            costoMinimoHistorico > 0 &&
                            linea.costo_unitario > costoMinimoHistorico;

                          return (
                            <tr
                              key={linea.id || idx}
                              onClick={() => setProductoComparadoId(linea.producto_id)}
                              className={`border-b border-slate-800/60 hover:bg-slate-800/30 transition-colors cursor-pointer ${
                                productoComparadoId === linea.producto_id
                                  ? 'bg-slate-800/50'
                                  : ''
                              } ${esBoni ? 'bg-purple-950/20' : ''}`}
                            >
                              {/* Selector Tipo */}
                              <td className="py-2 px-2 align-middle text-center" style={{ width: 110, minWidth: 110 }}>
                                {ordenActiva.registrada_en_inventario ? (
                                  esBoni ? (
                                    <span className="inline-flex items-center justify-center gap-1.5 text-[10px] font-black px-2.5 py-1 rounded-lg bg-purple-500/20 text-purple-300 border border-purple-500/30 whitespace-nowrap w-full">
                                      <Gift size={12} className="shrink-0" />
                                      <span>Bonificación</span>
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center justify-center gap-1.5 text-[10px] font-bold px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 border border-slate-700 whitespace-nowrap w-full">
                                      <span className="shrink-0 text-xs">🛒</span>
                                      <span>Compra</span>
                                    </span>
                                  )
                                ) : (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleActualizarLinea(idx, {
                                        tipo: esBoni ? 'compra' : 'bonificacion',
                                      });
                                    }}
                                    title="Haz clic para alternar entre Compra Pagada y Bonificación"
                                    className={`inline-flex flex-row flex-nowrap items-center justify-center gap-1.5 text-[11px] font-black px-2.5 py-1.5 rounded-lg border transition-all whitespace-nowrap shrink-0 min-w-[96px] w-full shadow-sm cursor-pointer select-none ${
                                      esBoni
                                        ? 'bg-purple-500/20 border-purple-500/40 text-purple-300 hover:bg-purple-500/30'
                                        : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700 hover:text-white'
                                    }`}
                                  >
                                    {esBoni ? (
                                      <Gift size={13} className="shrink-0 text-purple-400" />
                                    ) : (
                                      <span className="shrink-0 text-xs">🛒</span>
                                    )}
                                    <span className="whitespace-nowrap tracking-wide">
                                      {esBoni ? 'Regalo' : 'Pagada'}
                                    </span>
                                  </button>
                                )}
                              </td>

                              {/* Selector Producto */}
                              <td className="py-2 px-2 align-middle">
                                {ordenActiva.registrada_en_inventario ? (
                                  <div>
                                    <div className="font-bold text-white">
                                      {linea.producto_nombre}
                                    </div>
                                    <div className="text-[10px] text-slate-400">
                                      {prodInfo?.unidad_medida || 'Und'}
                                    </div>
                                  </div>
                                ) : (
                                  <div>
                                    <select
                                      value={linea.producto_id}
                                      onChange={(e) =>
                                        handleActualizarLinea(idx, {
                                          producto_id: Number(e.target.value),
                                        })
                                      }
                                      className="w-full px-2 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-xs font-bold text-white focus:outline-none focus:border-emerald-500"
                                    >
                                      {products.map((p) => (
                                        <option key={p.id} value={p.id}>
                                          {p.nombre} (Stock: {p.stock} | Costo:{' '}
                                          {fmt(p.costo || 0)})
                                        </option>
                                      ))}
                                    </select>

                                    {/* Alerta de sobreprecio visual amarilla */}
                                    {tieneSobreprecio && (
                                      <div className="mt-1 flex items-center gap-1 text-[10px] font-bold text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20">
                                        <AlertTriangle size={11} />
                                        <span>
                                          Supera mínimo histórico ({fmt(costoMinimoHistorico)})
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </td>

                              {/* Cantidad Física */}
                              <td className="py-2 px-2 align-middle">
                                <input
                                  type="number"
                                  min="1"
                                  step="any"
                                  disabled={ordenActiva.registrada_en_inventario}
                                  value={linea.cantidad}
                                  onChange={(e) =>
                                    handleActualizarLinea(idx, {
                                      cantidad: parseFloat(e.target.value) || 0,
                                    })
                                  }
                                  className="w-full px-2 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-xs font-black text-white text-center focus:outline-none focus:border-emerald-500 disabled:opacity-60"
                                />
                              </td>

                              {/* Costo Unitario */}
                              <td className="py-2 px-2 align-middle">
                                {esBoni ? (
                                  <div className="px-2 py-1.5 bg-purple-500/10 border border-purple-500/20 rounded-lg text-center font-black text-purple-300 text-[11px]">
                                    RD$ 0.00
                                  </div>
                                ) : (
                                  <input
                                    type="text"
                                    inputMode="decimal"
                                    disabled={ordenActiva.registrada_en_inventario}
                                    value={linea.costo_unitario}
                                    onChange={(e) => {
                                      const clean = e.target.value
                                        .replace(/,/g, '.')
                                        .replace(/[^0-9.]/g, '');
                                      handleActualizarLinea(idx, {
                                        costo_unitario: parseFloat(clean) || 0,
                                      });
                                    }}
                                    className={`w-full px-2 py-1.5 bg-slate-800 border rounded-lg text-xs font-black text-right text-white focus:outline-none disabled:opacity-60 ${
                                      tieneSobreprecio
                                        ? 'border-amber-500/60 text-amber-300 bg-amber-950/20'
                                        : 'border-slate-700 focus:border-emerald-500'
                                    }`}
                                  />
                                )}
                              </td>

                              {/* ITBIS % */}
                              <td className="py-2 px-2 align-middle">
                                {esBoni ? (
                                  <div className="text-center text-slate-500 text-[11px] font-bold">
                                    0% Exento
                                  </div>
                                ) : (
                                  <select
                                    disabled={ordenActiva.registrada_en_inventario}
                                    value={linea.itbis_pct}
                                    onChange={(e) =>
                                      handleActualizarLinea(idx, {
                                        itbis_pct: Number(e.target.value),
                                      })
                                    }
                                    className="w-full px-1.5 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-[11px] font-bold text-white text-center focus:outline-none focus:border-emerald-500 disabled:opacity-60"
                                  >
                                    <option value="18">18%</option>
                                    <option value="16">16%</option>
                                    <option value="0">0% Exento</option>
                                  </select>
                                )}
                              </td>

                              {/* Subtotal Línea */}
                              <td className="py-2 px-2 align-middle text-right font-bold text-slate-300 whitespace-nowrap">
                                {fmt(linea.subtotal)}
                              </td>

                              {/* ITBIS Línea */}
                              <td className="py-2 px-2 align-middle text-right font-bold text-slate-400 whitespace-nowrap">
                                {fmt(linea.itbis_monto)}
                              </td>

                              {/* Total Línea */}
                              <td className="py-2 px-2 align-middle text-right font-black text-white whitespace-nowrap">
                                {esBoni ? (
                                  <span className="text-purple-400 font-extrabold text-[11px] whitespace-nowrap">
                                    RD$ 0.00
                                  </span>
                                ) : (
                                  <span className="text-emerald-400 font-black whitespace-nowrap">
                                    {fmt(linea.total)}
                                  </span>
                                )}
                              </td>

                              {/* Acción eliminar */}
                              {!ordenActiva.registrada_en_inventario && (
                                <td className="py-2 px-2 align-middle text-center">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleEliminarLinea(idx);
                                    }}
                                    className="p-1 rounded text-slate-500 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                                    title="Eliminar línea"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </td>
                              )}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Resumen Físico y Financiero */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Resumen Físico (Unidades reales a ingresar a inventario) */}
                <div className="bg-gradient-to-br from-slate-900 to-indigo-950/40 border border-slate-800 rounded-2xl p-4">
                  <div className="flex items-center gap-2 mb-3">
                    <span className="text-base">📦</span>
                    <h4 className="text-xs font-black uppercase text-indigo-300 tracking-wide">
                      Resumen de Unidades Físicas (Almacén)
                    </h4>
                  </div>
                  <p className="text-[11px] text-slate-400 mb-3 leading-snug">
                    Las bonificaciones de regalo entran con <strong>costo RD$ 0.00</strong> pero
                    suman como <strong>unidades físicas reales</strong> al stock del negocio y a las
                    capas FIFO.
                  </p>
                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between text-slate-300">
                      <span>Unidades compradas pagadas:</span>
                      <strong className="text-white">
                        {ordenActiva.unidades_pagadas || 0} unds
                      </strong>
                    </div>
                    <div className="flex justify-between text-purple-300">
                      <span>Unidades bonificadas (Regalos):</span>
                      <strong className="font-extrabold text-purple-300">
                        +{ordenActiva.unidades_bonificadas || 0} unds
                      </strong>
                    </div>
                    <div className="pt-2 border-t border-slate-800 flex justify-between items-center text-sm">
                      <span className="font-bold text-slate-200">Total Unidades a Ingresar:</span>
                      <span className="text-base font-black text-indigo-400">
                        {ordenActiva.unidades_totales || 0} unidades físicas
                      </span>
                    </div>
                  </div>
                </div>

                {/* Resumen Financiero de la Orden */}
                <div className="bg-gradient-to-br from-slate-900 to-emerald-950/40 border border-slate-800 rounded-2xl p-4">
                  <div className="flex items-center gap-2 mb-3">
                    <span className="text-base">💰</span>
                    <h4 className="text-xs font-black uppercase text-emerald-300 tracking-wide">
                      Resumen Monetario de la Factura
                    </h4>
                  </div>
                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between text-slate-400">
                      <span>Subtotal Neto:</span>
                      <span className="text-white font-bold">{fmt(ordenActiva.subtotal)}</span>
                    </div>
                    <div className="flex justify-between text-slate-400">
                      <span>Total ITBIS (Impuesto):</span>
                      <span className="text-white font-bold">{fmt(ordenActiva.total_itbis)}</span>
                    </div>
                    <div className="pt-2 border-t border-slate-800 flex justify-between items-center text-sm">
                      <span className="font-bold text-slate-200">TOTAL GENERAL:</span>
                      <span className="text-lg font-black text-emerald-400">
                        {fmt(ordenActiva.total_general)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Panel Lateral: Comparativa de Precios Histórica por Proveedor */}
            <div className="w-full lg:w-80 flex flex-col gap-4">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sticky top-4">
                <div className="flex items-center gap-2 mb-3 pb-2 border-b border-slate-800">
                  <span className="text-base">📊</span>
                  <h4 className="text-xs font-black uppercase text-white tracking-wide">
                    Comparador de Precios
                  </h4>
                </div>

                {comparativaActiva ? (
                  <div className="space-y-3.5">
                    <div>
                      <span className="text-[10px] text-slate-400 block uppercase">
                        Producto Seleccionado
                      </span>
                      <h5 className="text-xs font-black text-white leading-tight">
                        {comparativaActiva.producto_nombre}
                      </h5>
                    </div>

                    {/* Métricas históricas */}
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="p-2.5 bg-slate-800/60 rounded-xl border border-slate-700/60">
                        <span className="text-[10px] text-slate-400 block">Último Costo</span>
                        <strong className="text-white font-black text-xs">
                          {fmtCosto(comparativaActiva.ultimo_costo)}
                        </strong>
                      </div>

                      <div className="p-2.5 bg-slate-800/60 rounded-xl border border-slate-700/60">
                        <span className="text-[10px] text-slate-400 block">Promedio Histórico</span>
                        <strong className="text-indigo-300 font-black text-xs">
                          {fmtCosto(comparativaActiva.costo_promedio)}
                        </strong>
                        <span className="text-[9px] text-slate-500 block">Excluye bonificaciones</span>
                      </div>

                      <div className="p-2.5 bg-slate-800/60 rounded-xl border border-slate-700/60">
                        <span className="text-[10px] text-slate-400 block">Mínimo Histórico</span>
                        <strong className="text-emerald-400 font-black text-xs">
                          {fmtCosto(comparativaActiva.costo_minimo)}
                        </strong>
                      </div>

                      <div className="p-2.5 bg-slate-800/60 rounded-xl border border-slate-700/60">
                        <span className="text-[10px] text-slate-400 block">Máximo Pagado</span>
                        <strong className="text-amber-400 font-black text-xs">
                          {fmtCosto(comparativaActiva.costo_maximo)}
                        </strong>
                      </div>
                    </div>

                    {/* Comparativa por proveedor */}
                    <div>
                      <span className="text-[10px] font-black uppercase text-slate-400 block mb-2">
                        Precios por Proveedor
                      </span>
                      {comparativaActiva.precios_por_proveedor.length === 0 ? (
                        <p className="text-[11px] text-slate-500 italic">
                          No hay compras registradas de otros proveedores para este producto.
                        </p>
                      ) : (
                        <div className="space-y-1.5">
                          {comparativaActiva.precios_por_proveedor.map((item, idx) => (
                            <div
                              key={idx}
                              className="p-2 bg-slate-800/40 rounded-xl border border-slate-800 flex justify-between items-center text-xs"
                            >
                              <div className="min-w-0 flex-1 pr-2">
                                <span className="font-bold text-white block truncate">
                                  {item.proveedor_nombre}
                                </span>
                                <span className="text-[10px] text-slate-400 block">
                                  {item.fecha} {item.referencia ? `(${item.referencia})` : ''}
                                </span>
                              </div>
                              <span className="font-black text-emerald-400 whitespace-nowrap">
                                {fmtCosto(item.ultimo_costo)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Bonificaciones recibidas históricas */}
                    {comparativaActiva.total_bonificaciones_recibidas > 0 && (
                      <div className="p-2.5 bg-purple-950/30 border border-purple-500/30 rounded-xl flex items-center gap-2">
                        <Gift size={16} className="text-purple-400 shrink-0" />
                        <span className="text-[11px] text-purple-200">
                          Se han recibido{' '}
                          <strong>
                            {comparativaActiva.total_bonificaciones_recibidas} unidades
                          </strong>{' '}
                          en bonificaciones de regalo históricamente para este producto.
                        </span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-center py-8 px-2 text-slate-500 text-xs">
                    <span className="text-2xl block mb-1">👆</span>
                    <span>
                      Haz clic en cualquier línea del detalle de la orden para ver su comparativa
                      histórica de precios por proveedor y alertas de sobreprecio.
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ══════════════════════════════════════════════════════════════════════
          MODAL DE CONFIRMACIÓN: REGISTRAR EN INVENTARIO (FIFO)
          ══════════════════════════════════════════════════════════════════════ */}
      {modalRegistrarOpen && ordenActiva && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-lg w-full p-6 shadow-2xl animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                <ShieldCheck size={28} />
              </div>
              <div>
                <h3 className="text-base font-black text-white">
                  Registrar en Inventario ({ordenActiva.id})
                </h3>
                <span className="text-xs text-slate-400">
                  Ingreso de mercancía a almacén con trazabilidad FIFO pura
                </span>
              </div>
            </div>

            <div className="space-y-3.5 mb-6 text-xs text-slate-300">
              <div className="p-3 bg-slate-800/80 rounded-2xl space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-400">Proveedor:</span>
                  <strong className="text-white">{ordenActiva.proveedor_nombre}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Factura de Referencia:</span>
                  <span className="font-mono text-white">
                    {ordenActiva.factura_referencia || 'S/N'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Unidades Físicas Reales a Ingresar:</span>
                  <strong className="text-indigo-400 font-black">
                    {ordenActiva.unidades_totales} unds ({ordenActiva.unidades_pagadas} pagadas +{' '}
                    {ordenActiva.unidades_bonificadas} regalo)
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Monto Total de Compra:</span>
                  <strong className="text-emerald-400 font-black">
                    {fmt(ordenActiva.total_general)}
                  </strong>
                </div>
              </div>

              <div className="p-3 bg-indigo-950/40 border border-indigo-500/30 rounded-2xl">
                <span className="font-extrabold text-indigo-300 block mb-1">
                  Acciones automáticas que se ejecutarán:
                </span>
                <ul className="list-disc list-inside space-y-1 text-slate-300 text-[11px]">
                  <li>
                    Se crearán <strong>{ordenActiva.lineas.length} capas FIFO independientes</strong>,
                    incluyendo las bonificaciones a <strong>costo RD$ 0.00</strong>.
                  </li>
                  <li>
                    Se sumarán <strong>{ordenActiva.unidades_totales} unidades físicas</strong> al stock
                    real de tus productos.
                  </li>
                  <li>
                    Se registrarán movimientos de Kardex con tipo{' '}
                    <em>"Entrada por Compra"</em> y <em>"Entrada por Bonificación"</em>.
                  </li>
                  <li>
                    La orden quedará <strong>bloqueada en modo solo lectura</strong> permanente.
                  </li>
                </ul>
              </div>

              {ordenActiva.total_general > 0 && (
                <div>
                  <label className="block text-[10px] font-black uppercase text-slate-400 mb-1">
                    Cuenta Financiera para el Egreso del Pago
                  </label>
                  <select
                    value={cuentaPagoSeleccionada}
                    onChange={(e) => setCuentaPagoSeleccionada(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs text-white font-bold focus:outline-none focus:border-emerald-500"
                  >
                    <option value="Caja General">Caja General</option>
                    <option value="Banco / Cuenta Corriente">Banco / Cuenta Corriente</option>
                    <option value="Caja Chica">Caja Chica</option>
                  </select>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setModalRegistrarOpen(false)}
                disabled={procesandoRegistro}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold rounded-xl transition-all"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleEjecutarRegistroEnInventario}
                disabled={procesandoRegistro}
                className="px-5 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-black rounded-xl transition-all shadow-lg shadow-emerald-600/30 flex items-center gap-2"
              >
                {procesandoRegistro ? (
                  <>
                    <RefreshCw size={16} className="animate-spin" />
                    <span>Procesando FIFO...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck size={16} />
                    <span>Confirmar e Ingresar a Inventario</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          MODAL: VISUALIZACIÓN DE CAPAS FIFO DE LA ORDEN
          ══════════════════════════════════════════════════════════════════════ */}
      {capasModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-2xl w-full p-6 shadow-2xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                  <Layers size={22} />
                </div>
                <div>
                  <h3 className="text-base font-black text-white">Capas FIFO Registradas</h3>
                  <span className="text-xs text-slate-400">
                    Trazabilidad en tiempo real de unidades disponibles para consumo PEPS
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCapasModalOpen(false)}
                className="text-slate-400 hover:text-white text-sm p-1.5 rounded-lg"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
              {capasDeOrden.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-8">
                  No se encontraron capas registradas para esta orden.
                </p>
              ) : (
                capasDeOrden.map((capa) => {
                  const prod = products.find((p) => p.id === capa.producto_id);
                  const consumidas = (capa.cantidad || 0) - (capa.cantidad_restante || 0);

                  return (
                    <div
                      key={capa.id}
                      className={`p-3.5 rounded-2xl border text-xs flex items-center justify-between gap-3 ${
                        capa.es_bonificacion
                          ? 'bg-purple-950/20 border-purple-500/30'
                          : 'bg-slate-800/60 border-slate-700/60'
                      }`}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-black text-white text-xs bg-slate-900 px-2 py-0.5 rounded border border-slate-700">
                            {capa.lote_codigo}
                          </span>
                          <span className="font-bold text-white">
                            {prod?.nombre || `Producto #${capa.producto_id}`}
                          </span>
                          {capa.es_bonificacion && (
                            <span className="text-[10px] font-black bg-purple-500/20 text-purple-300 border border-purple-500/30 px-1.5 py-0.5 rounded-full flex items-center gap-1">
                              <Gift size={10} />
                              <span>Bonificación</span>
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-2">
                          <span>Fecha: {capa.fecha ? capa.fecha.slice(0, 10) : '—'}</span>
                          <span>•</span>
                          <span>Costo Unitario: {fmtCosto(capa.costo)}</span>
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="text-xs font-black text-white">
                          Disponibles:{' '}
                          <span className="text-emerald-400">{capa.cantidad_restante}</span> /{' '}
                          {capa.cantidad} unds
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {consumidas > 0 ? `${consumidas} unds consumidas` : 'Íntegra sin consumir'}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="mt-4 pt-3 border-t border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => setCapasModalOpen(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
