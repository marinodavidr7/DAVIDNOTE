import React, { useState, useMemo, useEffect } from 'react';
import {
  TrendingUp,
  DollarSign,
  Package,
  BarChart3,
  Calendar,
  Plus,
  Trash2,
  Edit2,
  ArrowUpRight,
  ArrowDownRight,
  Sparkles,
  Target,
  Zap,
  Building2,
  Receipt,
  Users,
  Layers,
  X,
  Check,
  ChevronRight,
  RotateCcw
} from 'lucide-react';
import { ErpProducto } from './ProductFormModal';
import { ErpVenta } from '../AdminPosView';
import { ClienteCalculado } from '../../types';
import { store } from '../../services/storeService';
import { supabaseSync } from '../../services/supabaseSyncService';
import { supabaseCache } from '../../services/supabaseCacheService';

export interface GastoOperativo {
  id: string;
  fecha: string; // ISO string o YYYY-MM-DD
  categoria: 'luz' | 'alquiler' | 'empleados' | 'hielo_gas' | 'transporte' | 'mantenimiento' | 'otro';
  concepto: string;
  monto: number;
  metodoPago: 'Efectivo' | 'Transferencia';
}

const DEFAULT_GASTOS: GastoOperativo[] = [
  {
    id: 'gasto-1',
    fecha: new Date(Date.now() - 86400000 * 2).toISOString().split('T')[0],
    categoria: 'luz',
    concepto: 'Factura Eléctrica (Edenorte/Edesur) - Mes',
    monto: 7800,
    metodoPago: 'Transferencia',
  },
  {
    id: 'gasto-2',
    fecha: new Date(Date.now() - 86400000 * 5).toISOString().split('T')[0],
    categoria: 'alquiler',
    concepto: 'Alquiler local colmado quincenal',
    monto: 12500,
    metodoPago: 'Transferencia',
  },
  {
    id: 'gasto-3',
    fecha: new Date(Date.now() - 86400000 * 1).toISOString().split('T')[0],
    categoria: 'empleados',
    concepto: 'Pago semanal delivery / ayudante',
    monto: 3500,
    metodoPago: 'Efectivo',
  },
  {
    id: 'gasto-4',
    fecha: new Date(Date.now() - 86400000 * 3).toISOString().split('T')[0],
    categoria: 'hielo_gas',
    concepto: 'Recarga tanque de gas 50lb + Hielo',
    monto: 1650,
    metodoPago: 'Efectivo',
  },
];

interface FinanzasManagerViewProps {
  products: ErpProducto[];
  ventasHistory: ErpVenta[];
  clientes: ClienteCalculado[];
  onOpenMobileMenu?: () => void;
  showToast: (titulo: string, msj?: string, tipo?: 'success' | 'error' | 'info' | 'warning') => void;
}

export const FinanzasManagerView: React.FC<FinanzasManagerViewProps> = ({
  products,
  ventasHistory,
  clientes,
  onOpenMobileMenu,
  showToast,
}) => {
  // Detección responsiva de móvil
  const [isMobile, setIsMobile] = useState<boolean>(() => typeof window !== 'undefined' && window.innerWidth < 640);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 640);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Tick para refrescar si se registran fiados o abonos en vivo
  const [storeTick, setStoreTick] = useState(0);
  useEffect(() => {
    const handleStoreChange = () => setStoreTick((prev) => prev + 1);
    window.addEventListener('colmado_store_updated', handleStoreChange);
    window.addEventListener('storage', handleStoreChange);
    return () => {
      window.removeEventListener('colmado_store_updated', handleStoreChange);
      window.removeEventListener('storage', handleStoreChange);
    };
  }, []);

  // Tabs de navegación interna
  const [activeTab, setActiveTab] = useState<'resumen' | 'almacen' | 'gastos' | 'proyecciones'>('resumen');

  // Filtro de período para análisis de ventas
  const [periodo, setPeriodo] = useState<'hoy' | '7dias' | '15dias' | '30dias' | 'todo'>('30dias');

  // Gastos operativos persistidos
  const [gastos, setGastos] = useState<GastoOperativo[]>(() => {
    try {
      const saved = localStorage.getItem('colmapp_gastos_operativos');
      if (saved) return JSON.parse(saved);
    } catch {}
    return DEFAULT_GASTOS;
  });

  // Sincronización automática de gastos con Supabase (Cache-First + SWR)
  useEffect(() => {
    let activo = true;
    void supabaseCache.getGastos().then((cached) => {
      if (!activo || !cached || cached.length === 0) return;
      setGastos(cached);
    });

    supabaseSync.fetchGastosOperativosFromSupabase().then((remotos) => {
      if (!activo) return;
      if (remotos && remotos.length > 0) {
        setGastos(remotos);
        void supabaseCache.setGastos(remotos);
      } else {
        const locales = gastos.length > 0 ? gastos : DEFAULT_GASTOS;
        void supabaseSync.syncAllGastosOperativosToSupabase(locales);
      }
    }).catch(() => {});

    return () => {
      activo = false;
    };
  }, []);

  // Modal de registro de gasto
  const [modalGastoOpen, setModalGastoOpen] = useState(false);
  const [editingGastoId, setEditingGastoId] = useState<string | null>(null);
  const [confirmDeleteGastoId, setConfirmDeleteGastoId] = useState<string | null>(null);
  const [gastoCategoria, setGastoCategoria] = useState<GastoOperativo['categoria']>('luz');
  const [gastoConcepto, setGastoConcepto] = useState('');
  const [gastoMonto, setGastoMonto] = useState<number>(0);
  const [gastoMetodo, setGastoMetodo] = useState<'Efectivo' | 'Transferencia'>('Efectivo');
  const [gastoFecha, setGastoFecha] = useState(() => new Date().toISOString().split('T')[0]);

  // Guardar gastos en localStorage y sincronizar con Supabase
  const saveGastos = (newGastos: GastoOperativo[]) => {
    setGastos(newGastos);
    try {
      localStorage.setItem('colmapp_gastos_operativos', JSON.stringify(newGastos));
    } catch {}
    void supabaseSync.syncAllGastosOperativosToSupabase(newGastos);
  };

  // ══════════════════════════════════════════════════════════════════════════
  // CÁLCULOS 1: INVERSIÓN TOTAL EN ALMACÉN (Stock × Costo vs Precio)
  // ══════════════════════════════════════════════════════════════════════════
  const almacenMetrics = useMemo(() => {
    let totalCostoInvertido = 0;
    let totalValorVenta = 0;
    let totalUnidades = 0;
    const porCategoria: Record<string, { categoria: string; costo: number; valorVenta: number; unidades: number; skus: number }> = {};

    products.forEach((p) => {
      const st = Math.max(0, Number(p.stock) || 0);
      const co = Math.max(0, Number(p.costo) || 0);
      const pr = Math.max(0, Number(p.precio) || 0);

      const costoTotalItem = st * co;
      const valorVentaTotalItem = st * pr;

      totalCostoInvertido += costoTotalItem;
      totalValorVenta += valorVentaTotalItem;
      totalUnidades += st;

      const catName = p.categoria?.trim() || 'General';
      if (!porCategoria[catName]) {
        porCategoria[catName] = { categoria: catName, costo: 0, valorVenta: 0, unidades: 0, skus: 0 };
      }
      porCategoria[catName].costo += costoTotalItem;
      porCategoria[catName].valorVenta += valorVentaTotalItem;
      porCategoria[catName].unidades += st;
      porCategoria[catName].skus += 1;
    });

    const gananciaLatente = Math.max(0, totalValorVenta - totalCostoInvertido);
    const margenLatentePct = totalValorVenta > 0 ? (gananciaLatente / totalValorVenta) * 100 : 0;

    // Clasificación ABC de Almacén (por capital invertido)
    const productosOrdenados = [...products]
      .map((p) => ({
        ...p,
        capitalInvertido: (Math.max(0, Number(p.stock) || 0)) * (Math.max(0, Number(p.costo) || 0)),
        valorMercado: (Math.max(0, Number(p.stock) || 0)) * (Math.max(0, Number(p.precio) || 0)),
      }))
      .sort((a, b) => b.capitalInvertido - a.capitalInvertido);

    return {
      totalCostoInvertido,
      totalValorVenta,
      gananciaLatente,
      margenLatentePct,
      totalUnidades,
      totalSkus: products.length,
      categoriasList: Object.values(porCategoria).sort((a, b) => b.costo - a.costo),
      topArticulos: productosOrdenados.slice(0, 5),
    };
  }, [products]);

  // ══════════════════════════════════════════════════════════════════════════
  // CÁLCULOS 2: VENTAS, COSTO DE VENTA (COGS) Y GANANCIA BRUTA REAL
  // Consolida tanto las ventas de tickets POS como los Fiados Directos (sin productos)
  // ══════════════════════════════════════════════════════════════════════════
  const todasLasVentas = useMemo(() => {
    const lista: ErpVenta[] = [...ventasHistory];
    const ticketsPosSet = new Set(ventasHistory.map((v) => v.numero_ticket).filter(Boolean));

    try {
      const movs = store.getMovimientosRaw ? store.getMovimientosRaw() : [];
      movs.forEach((m) => {
        const esFiado = (m.tipo || '').toLowerCase() === 'fiado';
        const yaRegistrado = m.ticketNumero && ticketsPosSet.has(m.ticketNumero);

        if (esFiado && !yaRegistrado) {
          lista.push({
            id: m.idMov || Date.now(),
            numero_ticket: m.ticketNumero || `FIA-${m.idMov}`,
            fecha: m.fechaHora,
            cliente_id: m.idCliente || null,
            cliente_nombre: m.nombreCliente || 'Cliente (Fiado Directo)',
            metodo_pago: 'Crédito',
            subtotal: m.monto,
            impuesto: 0,
            descuento: 0,
            total: m.monto,
            monto_recibido: 0,
            cambio: 0,
            items:
              m.itemsCompra && m.itemsCompra.length > 0
                ? m.itemsCompra.map((it) => ({
                    producto_id: it.producto_id ?? 0,
                    nombre: it.nombre || 'Producto',
                    cantidad: Number(it.cantidad || 1),
                    precio_unitario: Number(it.precio_unitario || 0),
                  }))
                : [],
          });
        }
      });
    } catch {}

    return lista;
  }, [ventasHistory, storeTick]);

  const ventasFiltradas = useMemo(() => {
    const ahora = Date.now();
    let diasLimite = 3650;
    if (periodo === 'hoy') diasLimite = 1;
    else if (periodo === '7dias') diasLimite = 7;
    else if (periodo === '15dias') diasLimite = 15;
    else if (periodo === '30dias') diasLimite = 30;

    const limiteMs = diasLimite * 86400000;
    return todasLasVentas.filter((v) => {
      const fechaVenta = new Date(v.fecha).getTime();
      return ahora - fechaVenta <= limiteMs;
    });
  }, [todasLasVentas, periodo]);

  // Total de abonos cobrados en el período (recuperación de liquidez de fiados)
  const abonosRecibidosPeriodo = useMemo(() => {
    const ahora = Date.now();
    let diasLimite = 3650;
    if (periodo === 'hoy') diasLimite = 1;
    else if (periodo === '7dias') diasLimite = 7;
    else if (periodo === '15dias') diasLimite = 15;
    else if (periodo === '30dias') diasLimite = 30;

    const limiteMs = diasLimite * 86400000;
    try {
      const movs = store.getMovimientosRaw ? store.getMovimientosRaw() : [];
      return movs
        .filter((m) => (m.tipo || '').toLowerCase() === 'abono' && ahora - new Date(m.fechaHora).getTime() <= limiteMs)
        .reduce((sum, m) => sum + (Number(m.monto) || 0), 0);
    } catch {
      return 0;
    }
  }, [periodo, storeTick]);

  // Mapa rápido de costos de producto para COGS exacto
  const productCostMap = useMemo(() => {
    const map = new Map<number, number>();
    products.forEach((p) => map.set(p.id, Number(p.costo) || 0));
    return map;
  }, [products]);

  const financialMetrics = useMemo(() => {
    let ingresosVentas = 0;
    let costoMercanciaVendida = 0; // COGS
    let totalItemsVendidos = 0;
    let ventasEfectivo = 0;
    let ventasTarjeta = 0;
    let ventasTransferencia = 0;
    let ventasFiadas = 0;

    // Desglose diario para el gráfico
    const ventasPorDiaMap: Record<string, { fecha: string; ventas: number; ganancia: number; costo: number }> = {};

    ventasFiltradas.forEach((v) => {
      ingresosVentas += v.total;

      // Calcular COGS de esta venta
      let costoVenta = 0;
      if (v.items && v.items.length > 0) {
        v.items.forEach((item) => {
          const costoUnit = productCostMap.get(item.producto_id) || item.precio_unitario * 0.7; // Fallback prudente 70%
          costoVenta += item.cantidad * costoUnit;
          totalItemsVendidos += item.cantidad;
        });
      } else {
        costoVenta = v.total * 0.72; // Estimado estándar de colmado si no hay desglose
      }
      costoMercanciaVendida += costoVenta;

      const mp = (v.metodo_pago || '').toLowerCase();
      if (mp.includes('efectivo')) ventasEfectivo += v.total;
      else if (mp.includes('tarjeta')) ventasTarjeta += v.total;
      else if (mp.includes('transferencia')) ventasTransferencia += v.total;
      else if (mp.includes('crédito') || mp.includes('fiado')) ventasFiadas += v.total;
      else ventasEfectivo += v.total;

      // Agrupar fecha YYYY-MM-DD
      const fechaClave = v.fecha ? v.fecha.split('T')[0] : 'Hoy';
      if (!ventasPorDiaMap[fechaClave]) {
        ventasPorDiaMap[fechaClave] = { fecha: fechaClave, ventas: 0, ganancia: 0, costo: 0 };
      }
      const gananciaVenta = Math.max(0, v.total - costoVenta);
      ventasPorDiaMap[fechaClave].ventas += v.total;
      ventasPorDiaMap[fechaClave].costo += costoVenta;
      ventasPorDiaMap[fechaClave].ganancia += gananciaVenta;
    });

    const gananciaBruta = Math.max(0, ingresosVentas - costoMercanciaVendida);
    const margenBrutoPct = ingresosVentas > 0 ? (gananciaBruta / ingresosVentas) * 100 : 0;

    // Gastos operativos acumulados en el período
    const ahora = Date.now();
    let diasLimite = 30;
    if (periodo === 'hoy') diasLimite = 1;
    else if (periodo === '7dias') diasLimite = 7;
    else if (periodo === '15dias') diasLimite = 15;
    else if (periodo === '30dias') diasLimite = 30;
    else diasLimite = 365;

    const limiteMs = diasLimite * 86400000;
    const gastosPeriodo = gastos
      .filter((g) => ahora - new Date(g.fecha).getTime() <= limiteMs)
      .reduce((sum, g) => sum + g.monto, 0);

    const gananciaNetaReal = gananciaBruta - gastosPeriodo;
    const margenNetoPct = ingresosVentas > 0 ? (gananciaNetaReal / ingresosVentas) * 100 : 0;

    // Días de venta ordenados para el gráfico
    const chartData = Object.values(ventasPorDiaMap).sort((a, b) => a.fecha.localeCompare(b.fecha));

    return {
      ingresosVentas,
      costoMercanciaVendida,
      gananciaBruta,
      margenBrutoPct,
      gastosPeriodo,
      gananciaNetaReal,
      margenNetoPct,
      totalTickets: ventasFiltradas.length,
      ticketPromedio: ventasFiltradas.length > 0 ? ingresosVentas / ventasFiltradas.length : 0,
      totalItemsVendidos,
      ventasEfectivo,
      ventasTarjeta,
      ventasTransferencia,
      ventasFiadas,
      abonosRecibidosPeriodo,
      chartData,
    };
  }, [ventasFiltradas, productCostMap, gastos, periodo, abonosRecibidosPeriodo]);

  // ══════════════════════════════════════════════════════════════════════════
  // CÁLCULOS 3: PROYECCIONES FINANCIERAS (A 15 DÍAS Y 30 DÍAS)
  // ══════════════════════════════════════════════════════════════════════════
  const proyecciones = useMemo(() => {
    // Tomar ventas de los últimos 14 días para sacar el ritmo de venta diaria (run-rate)
    const ahora = Date.now();
    const ventasUltimos14 = todasLasVentas.filter((v) => ahora - new Date(v.fecha).getTime() <= 14 * 86400000);
    const diasBase = Math.max(1, Math.min(14, ventasUltimos14.length > 0 ? 14 : 1));
    const totalVentas14 = ventasUltimos14.reduce((acc, v) => acc + v.total, 0);

    // Si no hay ventas suficientes en 14 días, usar ticket promedio o fallback sensato
    const ventaDiariaPromedio = totalVentas14 > 0 ? totalVentas14 / diasBase : Math.max(1200, financialMetrics.ingresosVentas / 30);
    const margenEstimadoPct = financialMetrics.margenBrutoPct > 0 ? financialMetrics.margenBrutoPct : 24;

    // Gastos fijos mensuales aproximados
    const totalGastosMes = gastos.reduce((acc, g) => acc + g.monto, 0) || 25000;
    const gastosFijosDiarios = totalGastosMes / 30;

    // 1. Proyección a 15 días (Ciclo Quincenal Dominicano)
    const proy15Ventas = ventaDiariaPromedio * 15;
    const proy15GananciaBruta = proy15Ventas * (margenEstimadoPct / 100);
    const proy15Gastos = gastosFijosDiarios * 15;
    const proy15GananciaNeta = proy15GananciaBruta - proy15Gastos;

    // 2. Proyección a 30 días (Mes Completo)
    const proy30Ventas = ventaDiariaPromedio * 30;
    const proy30GananciaBruta = proy30Ventas * (margenEstimadoPct / 100);
    const proy30Gastos = totalGastosMes;
    const proy30GananciaNeta = proy30GananciaBruta - proy30Gastos;

    // 3. Punto de Equilibrio (Break-Even) mensual
    // Ventas mínimas necesarias para pagar los gastos fijos
    const puntoEquilibrioMensual = margenEstimadoPct > 0 ? totalGastosMes / (margenEstimadoPct / 100) : 0;
    const puntoEquilibrioDiario = puntoEquilibrioMensual / 30;

    // 4. Runway del Inventario (Días de mercancía disponible al ritmo de venta actual)
    const diasInventarioDisponible = ventaDiariaPromedio > 0 ? Math.round(almacenMetrics.totalValorVenta / ventaDiariaPromedio) : 30;

    // 5. Cuentas por cobrar de clientes (Fiados en la calle)
    const totalCarteraFiados = clientes.reduce((acc, c) => acc + (c.saldo || 0), 0);

    return {
      ventaDiariaPromedio,
      proy15Ventas,
      proy15GananciaBruta,
      proy15GananciaNeta,
      proy30Ventas,
      proy30GananciaBruta,
      proy30GananciaNeta,
      puntoEquilibrioMensual,
      puntoEquilibrioDiario,
      diasInventarioDisponible,
      totalCarteraFiados,
      totalGastosMes,
    };
  }, [ventasHistory, financialMetrics, gastos, almacenMetrics, clientes]);

  // Manejadores del modal de Gastos
  const handleOpenNuevoGasto = () => {
    setEditingGastoId(null);
    setGastoConcepto('');
    setGastoMonto(0);
    setGastoCategoria('luz');
    setGastoMetodo('Efectivo');
    setGastoFecha(new Date().toISOString().split('T')[0]);
    setModalGastoOpen(true);
  };

  const handleOpenEditarGasto = (g: GastoOperativo) => {
    setEditingGastoId(g.id);
    setGastoConcepto(g.concepto);
    setGastoMonto(g.monto);
    setGastoCategoria(g.categoria);
    setGastoMetodo(g.metodoPago);
    setGastoFecha(g.fecha);
    setModalGastoOpen(true);
  };

  const handleSaveGasto = (e: React.FormEvent) => {
    e.preventDefault();
    if (gastoMonto <= 0) {
      showToast('Monto inválido', 'Ingresa un valor mayor a RD$ 0', 'warning');
      return;
    }
    if (!gastoConcepto.trim()) {
      showToast('Concepto requerido', 'Indica el detalle del gasto', 'warning');
      return;
    }

    if (editingGastoId) {
      const previo = gastos.find((g) => g.id === editingGastoId);
      const updated = gastos.map((g) =>
        g.id === editingGastoId
          ? {
              ...g,
              concepto: gastoConcepto.trim(),
              monto: gastoMonto,
              categoria: gastoCategoria,
              metodoPago: gastoMetodo,
              fecha: gastoFecha,
            }
          : g
      );
      saveGastos(updated);
      if (!store.isDeveloperSession()) {
        store.registrarLog(
          store.getActiveAdminUser().nombre,
          'Admin',
          'Editar Gasto Operativo',
          `${gastoConcepto.trim()} | Monto: RD$ ${Number(previo?.monto || 0).toFixed(2)} -> RD$ ${gastoMonto.toFixed(2)} | Cat: ${gastoCategoria}`
        );
      }
      showToast('Gasto actualizado', `RD$ ${gastoMonto.toLocaleString('es-DO')}`, 'success');
    } else {
      const nuevo: GastoOperativo = {
        id: `gasto-${Date.now()}`,
        concepto: gastoConcepto.trim(),
        monto: gastoMonto,
        categoria: gastoCategoria,
        metodoPago: gastoMetodo,
        fecha: gastoFecha,
      };
      saveGastos([nuevo, ...gastos]);
      if (!store.isDeveloperSession()) {
        store.registrarLog(
          store.getActiveAdminUser().nombre,
          'Admin',
          'Registrar Gasto Operativo',
          `${nuevo.concepto} | Monto: RD$ ${nuevo.monto.toFixed(2)} | Método: ${nuevo.metodoPago}`
        );
      }
      showToast('Gasto registrado', `RD$ ${gastoMonto.toLocaleString('es-DO')}`, 'success');
    }

    setModalGastoOpen(false);
  };

  const handleDeleteGasto = (id: string, concepto: string) => {
    const objetivo = gastos.find((g) => g.id === id);
    const updated = gastos.filter((g) => g.id !== id);
    saveGastos(updated);
    if (!store.isDeveloperSession()) {
      store.registrarLog(
        store.getActiveAdminUser().nombre,
        'Admin',
        'Eliminar Gasto Operativo',
        `Eliminó gasto "${concepto}" por RD$ ${Number(objetivo?.monto || 0).toFixed(2)}`
      );
    }
    setConfirmDeleteGastoId(null);
    void supabaseSync.deleteGastoOperativoFromSupabase(id);
    showToast('Gasto eliminado', concepto, 'info');
  };

  return (
    <div className="tsx-page-wrap" style={{ width: '100%', maxWidth: '100%', minHeight: '100%', display: 'flex', flexDirection: 'column', boxSizing: 'border-box' }}>
      {/* ── TOPBAR SUPERIOR RESPONSIVO ── */}
      <header
        className="inv-topbar-tsx"
        style={{
          display: 'flex',
          flexDirection: isMobile ? 'column' : 'row',
          alignItems: isMobile ? 'stretch' : 'center',
          justifyContent: 'space-between',
          gap: isMobile ? 12 : 16,
          padding: isMobile ? '12px 14px' : '14px 20px',
        }}
      >
        <div className="inv-topbar-left" style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
          <div className="inv-module-heading" style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <span className="inv-module-icon" style={{ fontSize: isMobile ? '1.35rem' : '1.5rem', flexShrink: 0 }}>📈</span>
            <div style={{ minWidth: 0 }}>
              <h1 className="inv-module-title" style={{ fontSize: isMobile ? '1.05rem' : '1.3rem', lineHeight: 1.25, margin: 0 }}>
                Finanzas & Rentabilidad de Almacén
              </h1>
              <p
                className="inv-module-subtitle page-subtitle-responsive"
                style={{
                  margin: '2px 0 0',
                  fontSize: isMobile ? '0.74rem' : '0.8rem',
                  color: '#94a3b8',
                  display: isMobile ? 'none' : 'block',
                }}
              >
                Capital invertido, costo de ventas (COGS), ganancias netas y proyecciones a 15 y 30 días
              </p>
            </div>
          </div>
        </div>

        {/* Acciones del Topbar */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, width: isMobile ? '100%' : 'auto' }}>
          <button
            type="button"
            onClick={handleOpenNuevoGasto}
            style={{
              flex: isMobile ? 1 : 'initial',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              background: '#182035',
              border: '1px solid #2e3d5e',
              color: '#38bdf8',
              borderRadius: 10,
              padding: isMobile ? '10px 12px' : '8px 14px',
              fontWeight: 700,
              fontSize: isMobile ? '0.78rem' : '0.82rem',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              transition: 'all 0.15s',
            }}
          >
            <Plus size={15} />
            <span>+ Registrar Gasto</span>
          </button>
        </div>
      </header>

      {/* ── CONTENIDO PRINCIPAL SCROLLEABLE ── */}
      <div
        className="inv-content-scroll-tsx"
        style={{
          padding: isMobile ? '12px 10px 80px' : '18px 20px',
          width: '100%',
          boxSizing: 'border-box',
        }}
      >
        {/* Barra de Pestañas de Navegación Financiera */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            overflowX: 'auto',
            paddingBottom: 8,
            borderBottom: '1px solid #1e293b',
            marginBottom: 16,
          }}
        >
          <button
            type="button"
            onClick={() => setActiveTab('resumen')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: isMobile ? '7px 12px' : '8px 16px',
              borderRadius: 8,
              fontSize: isMobile ? '0.78rem' : '0.84rem',
              fontWeight: 800,
              cursor: 'pointer',
              border: 'none',
              background: activeTab === 'resumen' ? '#2563eb' : '#182035',
              color: activeTab === 'resumen' ? '#fff' : '#94a3b8',
              whiteSpace: 'nowrap',
            }}
          >
            <TrendingUp size={15} />
            <span>Ventas & Ganancias</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('almacen')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: isMobile ? '7px 12px' : '8px 16px',
              borderRadius: 8,
              fontSize: isMobile ? '0.78rem' : '0.84rem',
              fontWeight: 800,
              cursor: 'pointer',
              border: 'none',
              background: activeTab === 'almacen' ? '#2563eb' : '#182035',
              color: activeTab === 'almacen' ? '#fff' : '#94a3b8',
              whiteSpace: 'nowrap',
            }}
          >
            <Package size={15} />
            <span>Inversión en Almacén</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('gastos')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: isMobile ? '7px 12px' : '8px 16px',
              borderRadius: 8,
              fontSize: isMobile ? '0.78rem' : '0.84rem',
              fontWeight: 800,
              cursor: 'pointer',
              border: 'none',
              background: activeTab === 'gastos' ? '#2563eb' : '#182035',
              color: activeTab === 'gastos' ? '#fff' : '#94a3b8',
              whiteSpace: 'nowrap',
            }}
          >
            <Building2 size={15} />
            <span>Gastos Fijos ({gastos.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('proyecciones')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: isMobile ? '7px 12px' : '8px 16px',
              borderRadius: 8,
              fontSize: isMobile ? '0.78rem' : '0.84rem',
              fontWeight: 800,
              cursor: 'pointer',
              border: 'none',
              background: activeTab === 'proyecciones' ? '#2563eb' : '#182035',
              color: activeTab === 'proyecciones' ? '#fff' : '#94a3b8',
              whiteSpace: 'nowrap',
            }}
          >
            <Sparkles size={15} />
            <span>Proyecciones 15/30d</span>
          </button>
        </div>

        {/* ══════════════════════════════════════════════════════════════════════
            PESTAÑA 1: RESUMEN FINANCIERO Y GANANCIAS REALES
            ══════════════════════════════════════════════════════════════════════ */}
        {activeTab === 'resumen' && (
          <div>
            {/* Selector de Período */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 8,
                marginBottom: 14,
              }}
            >
              <span style={{ fontSize: '0.8rem', color: '#94a3b8', fontWeight: 700 }}>
                Periodo de Análisis de Ventas:
              </span>
              <div style={{ display: 'flex', background: '#0b101e', border: '1px solid #1e293b', borderRadius: 8, padding: 3, gap: 4 }}>
                {(['hoy', '7dias', '15dias', '30dias', 'todo'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPeriodo(p)}
                    style={{
                      background: periodo === p ? '#2563eb' : 'transparent',
                      color: periodo === p ? '#fff' : '#94a3b8',
                      border: 'none',
                      borderRadius: 6,
                      padding: '4px 10px',
                      fontSize: '0.75rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    {p === 'hoy'
                      ? 'Hoy'
                      : p === '7dias'
                      ? '7 Días'
                      : p === '15dias'
                      ? '15 Días (Quincena)'
                      : p === '30dias'
                      ? '30 Días (Mes)'
                      : 'Todo'}
                  </button>
                ))}
              </div>
            </div>

            {/* 3 KPIs Principales de Rentabilidad (Compactos en Móvil) */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: isMobile ? 'repeat(3, 1fr)' : 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: isMobile ? 8 : 12,
                marginBottom: 16,
              }}
            >
              {/* KPI 1: Ingresos Totales */}
              <div
                style={{
                  background: '#121727',
                  border: '1px solid #1e293b',
                  borderRadius: 12,
                  padding: isMobile ? '8px 8px' : '14px 16px',
                  display: 'flex',
                  flexDirection: isMobile ? 'column' : 'row',
                  alignItems: isMobile ? 'flex-start' : 'center',
                  gap: isMobile ? 6 : 12,
                }}
              >
                <div
                  style={{
                    width: isMobile ? 32 : 44,
                    height: isMobile ? 32 : 44,
                    borderRadius: 10,
                    background: 'rgba(56,189,248,0.15)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#38bdf8',
                    flexShrink: 0,
                  }}
                >
                  <DollarSign size={isMobile ? 18 : 22} />
                </div>
                <div style={{ minWidth: 0, width: '100%' }}>
                  <div style={{ fontSize: isMobile ? '0.66rem' : '0.75rem', color: '#94a3b8', fontWeight: 600, whiteSpace: 'nowrap' }}>
                    {isMobile ? 'Ventas' : 'Ventas Totales'}
                  </div>
                  <div style={{ fontSize: isMobile ? '1.0rem' : '1.35rem', fontWeight: 900, color: '#f8fafc', lineHeight: 1.15, whiteSpace: 'nowrap' }}>
                    RD$ {isMobile && financialMetrics.ingresosVentas >= 1000 ? `${(financialMetrics.ingresosVentas / 1000).toFixed(financialMetrics.ingresosVentas % 1000 === 0 ? 0 : 1)}k` : financialMetrics.ingresosVentas.toLocaleString('es-DO')}
                  </div>
                  <div style={{ fontSize: isMobile ? '0.62rem' : '0.72rem', color: '#38bdf8', fontWeight: 700, marginTop: 2, whiteSpace: 'nowrap' }}>
                    {financialMetrics.totalTickets} tickets cobrados
                  </div>
                </div>
              </div>

              {/* KPI 2: Ganancia Bruta Real */}
              <div
                style={{
                  background: '#121727',
                  border: '1px solid #1e293b',
                  borderRadius: 12,
                  padding: isMobile ? '8px 8px' : '14px 16px',
                  display: 'flex',
                  flexDirection: isMobile ? 'column' : 'row',
                  alignItems: isMobile ? 'flex-start' : 'center',
                  gap: isMobile ? 6 : 12,
                }}
              >
                <div
                  style={{
                    width: isMobile ? 32 : 44,
                    height: isMobile ? 32 : 44,
                    borderRadius: 10,
                    background: 'rgba(16,185,129,0.15)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#34d399',
                    flexShrink: 0,
                  }}
                >
                  <TrendingUp size={isMobile ? 18 : 22} />
                </div>
                <div style={{ minWidth: 0, width: '100%' }}>
                  <div style={{ fontSize: isMobile ? '0.66rem' : '0.75rem', color: '#94a3b8', fontWeight: 600, whiteSpace: 'nowrap' }}>
                    {isMobile ? 'Ganancia Bruta' : 'Ganancia Bruta Real'}
                  </div>
                  <div style={{ fontSize: isMobile ? '1.0rem' : '1.35rem', fontWeight: 900, color: '#34d399', lineHeight: 1.15, whiteSpace: 'nowrap' }}>
                    RD$ {isMobile && financialMetrics.gananciaBruta >= 1000 ? `${(financialMetrics.gananciaBruta / 1000).toFixed(financialMetrics.gananciaBruta % 1000 === 0 ? 0 : 1)}k` : financialMetrics.gananciaBruta.toLocaleString('es-DO')}
                  </div>
                  <div style={{ fontSize: isMobile ? '0.62rem' : '0.72rem', color: '#10b981', fontWeight: 700, marginTop: 2, whiteSpace: 'nowrap' }}>
                    Margen: {financialMetrics.margenBrutoPct.toFixed(1)}%
                  </div>
                </div>
              </div>

              {/* KPI 3: Ganancia Neta (Deduciendo Gastos Fijos) */}
              <div
                style={{
                  background: '#121727',
                  border: '1px solid #1e293b',
                  borderRadius: 12,
                  padding: isMobile ? '8px 8px' : '14px 16px',
                  display: 'flex',
                  flexDirection: isMobile ? 'column' : 'row',
                  alignItems: isMobile ? 'flex-start' : 'center',
                  gap: isMobile ? 6 : 12,
                }}
              >
                <div
                  style={{
                    width: isMobile ? 32 : 44,
                    height: isMobile ? 32 : 44,
                    borderRadius: 10,
                    background: financialMetrics.gananciaNetaReal >= 0 ? 'rgba(245,158,11,0.15)' : 'rgba(239,68,68,0.15)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: financialMetrics.gananciaNetaReal >= 0 ? '#fbbf24' : '#ef4444',
                    flexShrink: 0,
                  }}
                >
                  <Target size={isMobile ? 18 : 22} />
                </div>
                <div style={{ minWidth: 0, width: '100%' }}>
                  <div style={{ fontSize: isMobile ? '0.66rem' : '0.75rem', color: '#94a3b8', fontWeight: 600, whiteSpace: 'nowrap' }}>
                    {isMobile ? 'Ganancia Neta' : 'Ganancia Neta Real'}
                  </div>
                  <div style={{ fontSize: isMobile ? '1.0rem' : '1.35rem', fontWeight: 900, color: financialMetrics.gananciaNetaReal >= 0 ? '#fbbf24' : '#ef4444', lineHeight: 1.15, whiteSpace: 'nowrap' }}>
                    RD$ {isMobile && Math.abs(financialMetrics.gananciaNetaReal) >= 1000 ? `${(financialMetrics.gananciaNetaReal / 1000).toFixed(1)}k` : financialMetrics.gananciaNetaReal.toLocaleString('es-DO')}
                  </div>
                  <div style={{ fontSize: isMobile ? '0.62rem' : '0.72rem', color: '#94a3b8', fontWeight: 700, marginTop: 2, whiteSpace: 'nowrap' }}>
                    Gastos: RD$ {financialMetrics.gastosPeriodo.toLocaleString('es-DO')}
                  </div>
                </div>
              </div>
            </div>

            {/* Gráfico de Evolución de Ventas vs Ganancias (SVG Nativo y Responsivo) */}
            <div
              style={{
                background: '#121727',
                border: '1px solid #1e293b',
                borderRadius: 14,
                padding: isMobile ? '14px 12px' : 18,
                marginBottom: 16,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 800, color: '#f8fafc' }}>
                    Evolución Diaria: Ventas vs Ganancia Bruta
                  </h3>
                  <p style={{ margin: '2px 0 0', fontSize: '0.74rem', color: '#94a3b8' }}>
                    Visualiza cómo se convierte cada peso vendido en beneficio líquido
                  </p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: '0.74rem', fontWeight: 700 }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#38bdf8' }}>
                    <span style={{ width: 10, height: 10, borderRadius: 3, background: '#38bdf8' }} />
                    Venta
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#34d399' }}>
                    <span style={{ width: 10, height: 10, borderRadius: 3, background: '#34d399' }} />
                    Ganancia
                  </span>
                </div>
              </div>

              {/* Render de Barras SVG */}
              {financialMetrics.chartData.length === 0 ? (
                <div style={{ padding: '36px 12px', textAlign: 'center', color: '#94a3b8', fontSize: '0.85rem' }}>
                  No hay ventas registradas en este período. Realiza ventas en el POS para ver la curva de rentabilidad.
                </div>
              ) : (
                <div style={{ width: '100%', overflowX: 'auto', paddingBottom: 6 }}>
                  <div style={{ minWidth: isMobile ? 320 : 500, height: 160, display: 'flex', alignItems: 'flex-end', gap: 8, padding: '10px 4px', borderBottom: '1px solid #222d47' }}>
                    {(() => {
                      const maxVenta = Math.max(...financialMetrics.chartData.map((d) => d.ventas), 1);
                      return financialMetrics.chartData.map((d) => {
                        const hVentaPct = Math.max(8, (d.ventas / maxVenta) * 100);
                        const hGananciaPct = Math.max(4, (d.ganancia / maxVenta) * 100);
                        const fechaFormateada = d.fecha.slice(5); // MM-DD
                        return (
                          <div
                            key={d.fecha}
                            style={{
                              flex: 1,
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              gap: 4,
                              height: '100%',
                              justifyContent: 'flex-end',
                            }}
                            title={`${d.fecha}: Venta RD$ ${d.ventas.toLocaleString('es-DO')} | Ganancia RD$ ${d.ganancia.toLocaleString('es-DO')}`}
                          >
                            <div style={{ width: '100%', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: 2, height: '100%' }}>
                              {/* Barra Venta */}
                              <div
                                style={{
                                  width: '45%',
                                  height: `${hVentaPct}%`,
                                  background: 'linear-gradient(180deg, #38bdf8 0%, #0284c7 100%)',
                                  borderRadius: '4px 4px 0 0',
                                  transition: 'height 0.2s',
                                }}
                              />
                              {/* Barra Ganancia */}
                              <div
                                style={{
                                  width: '45%',
                                  height: `${hGananciaPct}%`,
                                  background: 'linear-gradient(180deg, #34d399 0%, #059669 100%)',
                                  borderRadius: '4px 4px 0 0',
                                  transition: 'height 0.2s',
                                }}
                              />
                            </div>
                            <span style={{ fontSize: '0.65rem', color: '#64748b', fontWeight: 700, whiteSpace: 'nowrap' }}>
                              {fechaFormateada}
                            </span>
                          </div>
                        );
                      });
                    })()}
                  </div>
                </div>
              )}
            </div>

            {/* Desglose de Estado de Resultados Simplificado */}
            <div
              style={{
                background: '#0b101e',
                border: '1px solid #1e293b',
                borderRadius: 12,
                padding: isMobile ? '12px 10px' : 16,
              }}
            >
              <h4 style={{ margin: '0 0 10px', fontSize: '0.86rem', fontWeight: 800, color: '#cbd5e1' }}>
                ESTADO DE RESULTADOS OPERATIVO ({periodo.toUpperCase()})
              </h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.82rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#f8fafc' }}>
                  <span>(+) Ingresos Brutos por Ventas (Contado + Fiados):</span>
                  <strong style={{ color: '#38bdf8' }}>RD$ {financialMetrics.ingresosVentas.toLocaleString('es-DO')}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#94a3b8', fontSize: '0.74rem', paddingLeft: 12 }}>
                  <span>• Contado (Efectivo / Banco):</span>
                  <span>RD$ {(financialMetrics.ventasEfectivo + financialMetrics.ventasTarjeta + financialMetrics.ventasTransferencia).toLocaleString('es-DO')}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#f59e0b', fontSize: '0.74rem', paddingLeft: 12 }}>
                  <span>• Fiados Registrados (con o sin productos):</span>
                  <span>RD$ {financialMetrics.ventasFiadas.toLocaleString('es-DO')}</span>
                </div>
                {financialMetrics.abonosRecibidosPeriodo > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#34d399', fontSize: '0.74rem', paddingLeft: 12 }}>
                    <span>• Cobros de Cartera (Abonos de Fiados recibidos):</span>
                    <span>RD$ {financialMetrics.abonosRecibidosPeriodo.toLocaleString('es-DO')}</span>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#f87171' }}>
                  <span>(-) Costo de Mercancía Vendida (COGS):</span>
                  <strong>- RD$ {financialMetrics.costoMercanciaVendida.toLocaleString('es-DO')}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #1e293b', paddingTop: 6, color: '#34d399', fontWeight: 800 }}>
                  <span>(=) Ganancia Bruta Comercial ({financialMetrics.margenBrutoPct.toFixed(1)}%):</span>
                  <span>RD$ {financialMetrics.gananciaBruta.toLocaleString('es-DO')}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#fbbf24' }}>
                  <span>(-) Gastos Fijos y Operativos del Periodo:</span>
                  <strong>- RD$ {financialMetrics.gastosPeriodo.toLocaleString('es-DO')}</strong>
                </div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    borderTop: '2px solid #2e3d5e',
                    paddingTop: 8,
                    fontSize: '0.92rem',
                    fontWeight: 900,
                    color: financialMetrics.gananciaNetaReal >= 0 ? '#34d399' : '#ef4444',
                  }}
                >
                  <span>(=) UTILIDAD NETA REAL EN BOLSILLO:</span>
                  <span>RD$ {financialMetrics.gananciaNetaReal.toLocaleString('es-DO')}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════════
            PESTAÑA 2: INVERSIÓN TOTAL EN ALMACÉN Y VALORIZACIÓN
            ══════════════════════════════════════════════════════════════════════ */}
        {activeTab === 'almacen' && (
          <div>
            {/* 3 KPIs de Almacén */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: isMobile ? 'repeat(3, 1fr)' : 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: isMobile ? 8 : 12,
                marginBottom: 16,
              }}
            >
              {/* Capital Invertido */}
              <div
                style={{
                  background: '#121727',
                  border: '1px solid #1e293b',
                  borderRadius: 12,
                  padding: isMobile ? '8px 8px' : '14px 16px',
                  display: 'flex',
                  flexDirection: isMobile ? 'column' : 'row',
                  alignItems: isMobile ? 'flex-start' : 'center',
                  gap: isMobile ? 6 : 12,
                }}
              >
                <div
                  style={{
                    width: isMobile ? 32 : 44,
                    height: isMobile ? 32 : 44,
                    borderRadius: 10,
                    background: 'rgba(56,189,248,0.15)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#38bdf8',
                    flexShrink: 0,
                  }}
                >
                  <Package size={isMobile ? 18 : 22} />
                </div>
                <div style={{ minWidth: 0, width: '100%' }}>
                  <div style={{ fontSize: isMobile ? '0.66rem' : '0.75rem', color: '#94a3b8', fontWeight: 600, whiteSpace: 'nowrap' }}>
                    {isMobile ? 'Inversión' : 'Capital en Almacén'}
                  </div>
                  <div style={{ fontSize: isMobile ? '1.0rem' : '1.35rem', fontWeight: 900, color: '#38bdf8', lineHeight: 1.15, whiteSpace: 'nowrap' }}>
                    RD$ {isMobile && almacenMetrics.totalCostoInvertido >= 1000 ? `${(almacenMetrics.totalCostoInvertido / 1000).toFixed(0)}k` : almacenMetrics.totalCostoInvertido.toLocaleString('es-DO')}
                  </div>
                  <div style={{ fontSize: isMobile ? '0.62rem' : '0.72rem', color: '#94a3b8', fontWeight: 700, marginTop: 2, whiteSpace: 'nowrap' }}>
                    {almacenMetrics.totalSkus} productos ({almacenMetrics.totalUnidades} uds)
                  </div>
                </div>
              </div>

              {/* Valor Comercial de Venta */}
              <div
                style={{
                  background: '#121727',
                  border: '1px solid #1e293b',
                  borderRadius: 12,
                  padding: isMobile ? '8px 8px' : '14px 16px',
                  display: 'flex',
                  flexDirection: isMobile ? 'column' : 'row',
                  alignItems: isMobile ? 'flex-start' : 'center',
                  gap: isMobile ? 6 : 12,
                }}
              >
                <div
                  style={{
                    width: isMobile ? 32 : 44,
                    height: isMobile ? 32 : 44,
                    borderRadius: 10,
                    background: 'rgba(16,185,129,0.15)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#34d399',
                    flexShrink: 0,
                  }}
                >
                  <DollarSign size={isMobile ? 18 : 22} />
                </div>
                <div style={{ minWidth: 0, width: '100%' }}>
                  <div style={{ fontSize: isMobile ? '0.66rem' : '0.75rem', color: '#94a3b8', fontWeight: 600, whiteSpace: 'nowrap' }}>
                    {isMobile ? 'Valor Venta' : 'Valor Venta Total'}
                  </div>
                  <div style={{ fontSize: isMobile ? '1.0rem' : '1.35rem', fontWeight: 900, color: '#34d399', lineHeight: 1.15, whiteSpace: 'nowrap' }}>
                    RD$ {isMobile && almacenMetrics.totalValorVenta >= 1000 ? `${(almacenMetrics.totalValorVenta / 1000).toFixed(0)}k` : almacenMetrics.totalValorVenta.toLocaleString('es-DO')}
                  </div>
                  <div style={{ fontSize: isMobile ? '0.62rem' : '0.72rem', color: '#10b981', fontWeight: 700, marginTop: 2, whiteSpace: 'nowrap' }}>
                    A precio de mostrador
                  </div>
                </div>
              </div>

              {/* Margen Latente en Estanterías */}
              <div
                style={{
                  background: '#121727',
                  border: '1px solid #1e293b',
                  borderRadius: 12,
                  padding: isMobile ? '8px 8px' : '14px 16px',
                  display: 'flex',
                  flexDirection: isMobile ? 'column' : 'row',
                  alignItems: isMobile ? 'flex-start' : 'center',
                  gap: isMobile ? 6 : 12,
                }}
              >
                <div
                  style={{
                    width: isMobile ? 32 : 44,
                    height: isMobile ? 32 : 44,
                    borderRadius: 10,
                    background: 'rgba(245,158,11,0.15)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#fbbf24',
                    flexShrink: 0,
                  }}
                >
                  <Sparkles size={isMobile ? 18 : 22} />
                </div>
                <div style={{ minWidth: 0, width: '100%' }}>
                  <div style={{ fontSize: isMobile ? '0.66rem' : '0.75rem', color: '#94a3b8', fontWeight: 600, whiteSpace: 'nowrap' }}>
                    {isMobile ? 'Beneficio Pot.' : 'Beneficio en Estante'}
                  </div>
                  <div style={{ fontSize: isMobile ? '1.0rem' : '1.35rem', fontWeight: 900, color: '#fbbf24', lineHeight: 1.15, whiteSpace: 'nowrap' }}>
                    RD$ {isMobile && almacenMetrics.gananciaLatente >= 1000 ? `${(almacenMetrics.gananciaLatente / 1000).toFixed(0)}k` : almacenMetrics.gananciaLatente.toLocaleString('es-DO')}
                  </div>
                  <div style={{ fontSize: isMobile ? '0.62rem' : '0.72rem', color: '#f59e0b', fontWeight: 700, marginTop: 2, whiteSpace: 'nowrap' }}>
                    Margen: {almacenMetrics.margenLatentePct.toFixed(1)}%
                  </div>
                </div>
              </div>
            </div>

            {/* Desglose de Inversión por Categoría */}
            <div
              style={{
                background: '#121727',
                border: '1px solid #1e293b',
                borderRadius: 14,
                padding: isMobile ? '14px 12px' : 18,
                marginBottom: 16,
              }}
            >
              <h3 style={{ margin: '0 0 12px', fontSize: '0.98rem', fontWeight: 800, color: '#f8fafc' }}>
                Distribución del Dinero por Categoría de Almacén
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {almacenMetrics.categoriasList.map((cat) => {
                  const pct = almacenMetrics.totalCostoInvertido > 0 ? (cat.costo / almacenMetrics.totalCostoInvertido) * 100 : 0;
                  return (
                    <div key={cat.categoria} style={{ background: '#0b101e', border: '1px solid #1e293b', borderRadius: 8, padding: '10px 12px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4, fontSize: '0.85rem' }}>
                        <span style={{ fontWeight: 800, color: '#f8fafc' }}>{cat.categoria}</span>
                        <span style={{ fontWeight: 800, color: '#38bdf8' }}>RD$ {cat.costo.toLocaleString('es-DO')} ({pct.toFixed(1)}%)</span>
                      </div>
                      {/* Barra de progreso */}
                      <div style={{ width: '100%', height: 6, background: '#1e293b', borderRadius: 4, overflow: 'hidden' }}>
                        <div style={{ width: `${pct}%`, height: '100%', background: 'linear-gradient(90deg, #38bdf8 0%, #10b981 100%)' }} />
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: '#94a3b8', marginTop: 4 }}>
                        <span>{cat.unidades} unidades · {cat.skus} productos</span>
                        <span>Venta estimada: RD$ {cat.valorVenta.toLocaleString('es-DO')}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Top 5 Artículos con Mayor Capital Inmovilizado */}
            <div style={{ background: '#121727', border: '1px solid #1e293b', borderRadius: 14, padding: isMobile ? '14px 12px' : 18 }}>
              <h3 style={{ margin: '0 0 4px', fontSize: '0.98rem', fontWeight: 800, color: '#f8fafc' }}>
                Top Artículos con Mayor Capital Invertido
              </h3>
              <p style={{ margin: '0 0 12px', fontSize: '0.74rem', color: '#94a3b8' }}>
                Productos donde tienes más dinero comprometido actualmente
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {almacenMetrics.topArticulos.map((art, idx) => (
                  <div key={art.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 10px', background: '#0b101e', borderRadius: 8, border: '1px solid #1e293b', fontSize: '0.82rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      <span style={{ fontWeight: 900, color: '#94a3b8', width: 18 }}>#{idx + 1}</span>
                      <div style={{ minWidth: 0, overflow: 'hidden' }}>
                        <div style={{ color: '#f8fafc', fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {art.nombre}
                        </div>
                        <div style={{ fontSize: '0.7rem', color: '#64748b' }}>
                          Stock: {art.stock} uds · Costo: RD$ {art.costo}
                        </div>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <strong style={{ color: '#38bdf8' }}>RD$ {art.capitalInvertido.toLocaleString('es-DO')}</strong>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════════
            PESTAÑA 3: GASTOS FIJOS Y OPERATIVOS (CONTROL DE FUGAS)
            ══════════════════════════════════════════════════════════════════════ */}
        {activeTab === 'gastos' && (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 800, color: '#f8fafc' }}>
                  Registro de Gastos Operativos (Fijos y Variables)
                </h3>
                <p style={{ margin: '2px 0 0', fontSize: '0.74rem', color: '#94a3b8' }}>
                  Luz, alquiler, empleados, gas y transporte para calcular la ganancia neta real
                </p>
              </div>
              <button
                type="button"
                onClick={handleOpenNuevoGasto}
                style={{
                  background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 8,
                  padding: '8px 14px',
                  fontWeight: 800,
                  fontSize: '0.8rem',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  whiteSpace: 'nowrap',
                }}
              >
                <Plus size={15} />
                <span>+ Nuevo Gasto</span>
              </button>
            </div>

            {/* Lista de Gastos */}
            {gastos.length === 0 ? (
              <div style={{ background: '#121727', border: '1px dashed #2e3d5e', borderRadius: 12, padding: 30, textAlign: 'center', color: '#94a3b8' }}>
                <Building2 size={36} color="#38bdf8" style={{ margin: '0 auto 8px' }} />
                <h4 style={{ margin: '0 0 4px', color: '#f8fafc' }}>No hay gastos registrados</h4>
                <p style={{ margin: 0, fontSize: '0.82rem' }}>Registra tus pagos de luz, alquiler y personal para saber tu utilidad neta.</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {gastos.map((g) => (
                  <div
                    key={g.id}
                    style={{
                      background: '#121727',
                      border: '1px solid #1e293b',
                      borderRadius: 10,
                      padding: '12px 14px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                        <span
                          style={{
                            fontSize: '0.68rem',
                            fontWeight: 800,
                            padding: '2px 6px',
                            borderRadius: 4,
                            textTransform: 'uppercase',
                            background:
                              g.categoria === 'luz'
                                ? 'rgba(245,158,11,0.15)'
                                : g.categoria === 'alquiler'
                                ? 'rgba(56,189,248,0.15)'
                                : g.categoria === 'empleados'
                                ? 'rgba(168,85,247,0.15)'
                                : 'rgba(16,185,129,0.15)',
                            color:
                              g.categoria === 'luz'
                                ? '#fbbf24'
                                : g.categoria === 'alquiler'
                                ? '#38bdf8'
                                : g.categoria === 'empleados'
                                ? '#c084fc'
                                : '#34d399',
                          }}
                        >
                          {g.categoria === 'hielo_gas' ? 'Hielo / Gas' : g.categoria}
                        </span>
                        <span style={{ fontSize: '0.72rem', color: '#64748b' }}>{g.fecha} · {g.metodoPago}</span>
                      </div>
                      <div style={{ fontWeight: 800, color: '#f8fafc', fontSize: '0.88rem' }}>
                        {g.concepto}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
                      <strong style={{ color: '#f87171', fontSize: '1rem' }}>
                        RD$ {g.monto.toLocaleString('es-DO')}
                      </strong>
                      <button
                        type="button"
                        onClick={() => handleOpenEditarGasto(g)}
                        style={{ background: 'transparent', border: 'none', color: '#38bdf8', cursor: 'pointer', padding: 4 }}
                        title="Editar gasto (queda registro en Auditoría)"
                      >
                        <Edit2 size={15} />
                      </button>
                      {confirmDeleteGastoId === g.id ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          <span style={{ fontSize: '0.7rem', color: '#fca5a5', fontWeight: 700 }}>¿Borrar?</span>
                          <button
                            type="button"
                            onClick={() => handleDeleteGasto(g.id, g.concepto)}
                            style={{
                              background: '#dc2626',
                              border: 'none',
                              color: '#fff',
                              borderRadius: 6,
                              padding: '3px 7px',
                              fontSize: '0.7rem',
                              fontWeight: 800,
                              cursor: 'pointer',
                            }}
                          >
                            Sí
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteGastoId(null)}
                            style={{
                              background: '#334155',
                              border: 'none',
                              color: '#e2e8f0',
                              borderRadius: 6,
                              padding: '3px 7px',
                              fontSize: '0.7rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteGastoId(g.id)}
                          style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', padding: 4 }}
                          title="Eliminar gasto (queda registro en Auditoría)"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════════
            PESTAÑA 4: PROYECCIONES FINANCIERAS Y PUNTO DE EQUILIBRIO
            ══════════════════════════════════════════════════════════════════════ */}
        {activeTab === 'proyecciones' && (
          <div>
            <div style={{ marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 800, color: '#f8fafc' }}>
                Proyecciones Financieras & Punto de Equilibrio
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: '0.74rem', color: '#94a3b8' }}>
                Modelado matemático basado en el ritmo diario de ventas y estructura de costos fijos
              </p>
            </div>

            {/* Comparativa 15 Días (Quincena) vs 30 Días (Mes) */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr',
                gap: 12,
                marginBottom: 16,
              }}
            >
              {/* Tarjeta Quincenal (15 días) */}
              <div style={{ background: '#121727', border: '1px solid #1e293b', borderRadius: 12, padding: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                  <Calendar size={18} color="#38bdf8" />
                  <h4 style={{ margin: 0, color: '#f8fafc', fontSize: '0.95rem', fontWeight: 800 }}>
                    Proyección Quincenal (15 Días)
                  </h4>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.82rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#94a3b8' }}>Ventas esperadas en 15 días:</span>
                    <strong style={{ color: '#38bdf8' }}>RD$ {Math.round(proyecciones.proy15Ventas).toLocaleString('es-DO')}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#94a3b8' }}>Ganancia Bruta estimada:</span>
                    <strong style={{ color: '#34d399' }}>RD$ {Math.round(proyecciones.proy15GananciaBruta).toLocaleString('es-DO')}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #1e293b', paddingTop: 6, fontWeight: 900 }}>
                    <span style={{ color: '#fbbf24' }}>Ganancia Neta Quincenal:</span>
                    <span style={{ color: proyecciones.proy15GananciaNeta >= 0 ? '#34d399' : '#ef4444' }}>
                      RD$ {Math.round(proyecciones.proy15GananciaNeta).toLocaleString('es-DO')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Tarjeta Mensual (30 días) */}
              <div style={{ background: '#121727', border: '1px solid #1e293b', borderRadius: 12, padding: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                  <TrendingUp size={18} color="#34d399" />
                  <h4 style={{ margin: 0, color: '#f8fafc', fontSize: '0.95rem', fontWeight: 800 }}>
                    Proyección Mensual (30 Días)
                  </h4>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.82rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#94a3b8' }}>Ventas esperadas a fin de mes:</span>
                    <strong style={{ color: '#38bdf8' }}>RD$ {Math.round(proyecciones.proy30Ventas).toLocaleString('es-DO')}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#94a3b8' }}>Ganancia Bruta estimada:</span>
                    <strong style={{ color: '#34d399' }}>RD$ {Math.round(proyecciones.proy30GananciaBruta).toLocaleString('es-DO')}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #1e293b', paddingTop: 6, fontWeight: 900 }}>
                    <span style={{ color: '#fbbf24' }}>Ganancia Neta Mensual:</span>
                    <span style={{ color: proyecciones.proy30GananciaNeta >= 0 ? '#34d399' : '#ef4444' }}>
                      RD$ {Math.round(proyecciones.proy30GananciaNeta).toLocaleString('es-DO')}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Tarjeta de Punto de Equilibrio (Break-Even Point) */}
            <div style={{ background: '#0b101e', border: '1px solid #2e3d5e', borderRadius: 14, padding: isMobile ? 14 : 18, marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <Target size={20} color="#fbbf24" />
                <h4 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 800, color: '#f8fafc' }}>
                  Punto de Equilibrio: ¿Cuánto necesitas vender para no perder?
                </h4>
              </div>
              <p style={{ margin: '0 0 12px', fontSize: '0.78rem', color: '#94a3b8', lineHeight: 1.4 }}>
                Para cubrir exactamente tus gastos fijos mensuales de <strong>RD$ {proyecciones.totalGastosMes.toLocaleString('es-DO')}</strong> (luz, alquiler, personal), tu colmado debe facturar:
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, background: '#121727', padding: '12px 16px', borderRadius: 10, border: '1px solid #1e293b' }}>
                <div>
                  <div style={{ fontSize: '0.7rem', color: '#94a3b8', fontWeight: 700 }}>VENTA MÍNIMA MENSUAL:</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#fbbf24' }}>
                    RD$ {Math.round(proyecciones.puntoEquilibrioMensual).toLocaleString('es-DO')}
                  </div>
                </div>
                <div style={{ borderLeft: isMobile ? 'none' : '1px solid #222d47', paddingLeft: isMobile ? 0 : 14 }}>
                  <div style={{ fontSize: '0.7rem', color: '#94a3b8', fontWeight: 700 }}>META DIARIA MÍNIMA:</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#38bdf8' }}>
                    RD$ {Math.round(proyecciones.puntoEquilibrioDiario).toLocaleString('es-DO')} / día
                  </div>
                </div>
                <div style={{ borderLeft: isMobile ? 'none' : '1px solid #222d47', paddingLeft: isMobile ? 0 : 14 }}>
                  <div style={{ fontSize: '0.7rem', color: '#94a3b8', fontWeight: 700 }}>RITMO ACTUAL (RUN-RATE):</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 900, color: proyecciones.ventaDiariaPromedio >= proyecciones.puntoEquilibrioDiario ? '#34d399' : '#ef4444' }}>
                    RD$ {Math.round(proyecciones.ventaDiariaPromedio).toLocaleString('es-DO')} / día
                  </div>
                </div>
              </div>
            </div>

            {/* Salud de Cartera y Cobertura de Almacén */}
            <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 12 }}>
              <div style={{ background: '#121727', border: '1px solid #1e293b', borderRadius: 12, padding: 14 }}>
                <div style={{ fontSize: '0.75rem', color: '#94a3b8', fontWeight: 700 }}>DIAS DE MERCANCÍA RESTANTE:</div>
                <div style={{ fontSize: '1.3rem', fontWeight: 900, color: '#38bdf8', margin: '4px 0' }}>
                  {proyecciones.diasInventarioDisponible} días de cobertura
                </div>
                <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                  Tiempo antes de agotar almacén sin reabastecer
                </div>
              </div>

              <div style={{ background: '#121727', border: '1px solid #1e293b', borderRadius: 12, padding: 14 }}>
                <div style={{ fontSize: '0.75rem', color: '#94a3b8', fontWeight: 700 }}>FIADOS PENDIENTES DE COBRO:</div>
                <div style={{ fontSize: '1.3rem', fontWeight: 900, color: '#f59e0b', margin: '4px 0' }}>
                  RD$ {proyecciones.totalCarteraFiados.toLocaleString('es-DO')}
                </div>
                <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                  Capital en la calle a recuperar en quincenas (15 y 30)
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ══════════════════════════════════════════════════════════════════════
          MODAL: REGISTRAR / EDITAR GASTO OPERATIVO
          ══════════════════════════════════════════════════════════════════════ */}
      {modalGastoOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(5, 9, 20, 0.85)',
            backdropFilter: 'blur(6px)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: isMobile ? 10 : 16,
          }}
          onClick={() => setModalGastoOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#0d1322',
              border: '1px solid #1e293b',
              borderRadius: isMobile ? 14 : 16,
              width: '100%',
              maxWidth: 480,
              maxHeight: '92vh',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              boxShadow: '0 20px 40px rgba(0,0,0,0.6)',
            }}
          >
            {/* Header del Modal */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '14px 18px',
                borderBottom: '1px solid #1e293b',
                background: '#121727',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Building2 size={20} color="#38bdf8" />
                <h3 style={{ margin: 0, color: '#f8fafc', fontSize: '1.02rem', fontWeight: 800 }}>
                  {editingGastoId ? 'Editar Gasto' : 'Registrar Gasto Operativo'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalGastoOpen(false)}
                style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 4 }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Formulario */}
            <form onSubmit={handleSaveGasto} style={{ padding: isMobile ? '14px 12px' : 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Concepto */}
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#cbd5e1', marginBottom: 6 }}>
                  Concepto o Detalle del Gasto *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Factura eléctrica, Alquiler, Hielo, etc."
                  value={gastoConcepto}
                  onChange={(e) => setGastoConcepto(e.target.value)}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    background: '#121727',
                    border: '1px solid #1e293b',
                    borderRadius: 8,
                    padding: '10px 12px',
                    color: '#fff',
                    fontSize: '0.88rem',
                    outline: 'none',
                  }}
                />
              </div>

              {/* Categoría y Monto */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#cbd5e1', marginBottom: 6 }}>
                    Categoría:
                  </label>
                  <select
                    value={gastoCategoria}
                    onChange={(e) => setGastoCategoria(e.target.value as any)}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      background: '#121727',
                      border: '1px solid #1e293b',
                      borderRadius: 8,
                      padding: '10px',
                      color: '#fff',
                      fontSize: '0.84rem',
                      outline: 'none',
                      colorScheme: 'dark',
                    }}
                  >
                    <option value="luz">💡 Luz / Electricidad</option>
                    <option value="alquiler">🏢 Alquiler Local</option>
                    <option value="empleados">👥 Empleados / Ayudantes</option>
                    <option value="hielo_gas">🧊 Hielo y Tanque de Gas</option>
                    <option value="transporte">🛵 Transporte / Flete</option>
                    <option value="mantenimiento">🔧 Mantenimiento</option>
                    <option value="otro">🏷️ Otro Gasto</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#f87171', marginBottom: 6 }}>
                    Monto (RD$) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={gastoMonto || ''}
                    onChange={(e) => setGastoMonto(Math.max(0, parseFloat(e.target.value) || 0))}
                    placeholder="RD$ 0"
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      background: '#121727',
                      border: '1px solid rgba(239, 68, 68, 0.4)',
                      borderRadius: 8,
                      padding: '10px',
                      color: '#f87171',
                      fontSize: '1rem',
                      fontWeight: 900,
                      outline: 'none',
                    }}
                  />
                </div>
              </div>

              {/* Fecha y Método de Pago */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#cbd5e1', marginBottom: 6 }}>
                    Fecha del Pago:
                  </label>
                  <input
                    type="date"
                    value={gastoFecha}
                    onChange={(e) => setGastoFecha(e.target.value)}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      background: '#121727',
                      border: '1px solid #1e293b',
                      borderRadius: 8,
                      padding: '8px 10px',
                      color: '#fff',
                      fontSize: '0.82rem',
                      outline: 'none',
                      colorScheme: 'dark',
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#cbd5e1', marginBottom: 6 }}>
                    Método de Pago:
                  </label>
                  <select
                    value={gastoMetodo}
                    onChange={(e) => setGastoMetodo(e.target.value as any)}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      background: '#121727',
                      border: '1px solid #1e293b',
                      borderRadius: 8,
                      padding: '8px 10px',
                      color: '#fff',
                      fontSize: '0.84rem',
                      outline: 'none',
                      colorScheme: 'dark',
                    }}
                  >
                    <option value="Efectivo">💵 Efectivo (Caja)</option>
                    <option value="Transferencia">🏦 Transferencia Bancaria</option>
                  </select>
                </div>
              </div>

              {/* Botones del Modal */}
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 10 }}>
                <button
                  type="button"
                  onClick={() => setModalGastoOpen(false)}
                  style={{
                    flex: isMobile ? 1 : 'initial',
                    background: '#182035',
                    border: '1px solid #2e3d5e',
                    color: '#cbd5e1',
                    borderRadius: 8,
                    padding: '10px 16px',
                    fontWeight: 700,
                    fontSize: '0.82rem',
                    cursor: 'pointer',
                  }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  style={{
                    flex: isMobile ? 1 : 'initial',
                    background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                    border: 'none',
                    color: '#fff',
                    borderRadius: 8,
                    padding: '10px 20px',
                    fontWeight: 800,
                    fontSize: '0.82rem',
                    cursor: 'pointer',
                    boxShadow: '0 2px 8px rgba(16, 185, 129, 0.3)',
                  }}
                >
                  {editingGastoId ? 'Guardar Cambios' : 'Registrar Gasto'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
