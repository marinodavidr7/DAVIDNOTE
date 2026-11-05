import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
  TooltipProps,
} from 'recharts';
import {
  DollarSign,
  TrendingUp,
  AlertTriangle,
  Package,
  Layers,
  ArrowDownRight,
  Sparkles,
  ShoppingBag,
  ExternalLink,
  Filter,
  CheckCircle2,
  Clock,
  RotateCcw,
} from 'lucide-react';
import { ErpProducto } from './ProductFormModal';

interface InventoryVisualDashboardProps {
  products: ErpProducto[];
  onOpenProductModal?: (prod: ErpProducto) => void;
  onOpenRestock?: () => void;
}

export const InventoryVisualDashboard: React.FC<InventoryVisualDashboardProps> = ({
  products,
  onOpenProductModal,
  onOpenRestock,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('Todas');
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'out'>('all');

  // Categorías únicas
  const categoriesList = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => {
      if (p.categoria) set.add(p.categoria);
    });
    return Array.from(set).sort();
  }, [products]);

  // Métricas financieras y de stock del inventario
  const metrics = useMemo(() => {
    let valorCostoTotal = 0;
    let valorVentaTotal = 0;
    let unidadesTotales = 0;
    let productosAgotados = 0;
    let productosBajos = 0;
    let productosOptimos = 0;

    products.forEach((p) => {
      const stock = Math.max(0, Number(p.stock || 0));
      const costo = Math.max(0, Number(p.costo || 0));
      const precio = Math.max(0, Number(p.precio || 0));
      const stockMin = Number(p.stock_minimo ?? 5);

      valorCostoTotal += stock * costo;
      valorVentaTotal += stock * precio;
      unidadesTotales += stock;

      if (stock <= 0) {
        productosAgotados++;
      } else if (stock <= stockMin) {
        productosBajos++;
      } else {
        productosOptimos++;
      }
    });

    const gananciaPotencial = Math.max(0, valorVentaTotal - valorCostoTotal);
    const margenGlobalPct =
      valorVentaTotal > 0
        ? Number(((gananciaPotencial / valorVentaTotal) * 100).toFixed(1))
        : 0;

    return {
      valorCostoTotal,
      valorVentaTotal,
      gananciaPotencial,
      margenGlobalPct,
      unidadesTotales,
      productosAgotados,
      productosBajos,
      productosOptimos,
      totalProductos: products.length,
      totalAlertaBajos: productosAgotados + productosBajos,
    };
  }, [products]);

  // Datos para Gráfico 1: Valor de Stock por Categoría (a Costo y a Venta)
  const categoryValueData = useMemo(() => {
    const map = new Map<
      string,
      { categoria: string; valorCosto: number; valorVenta: number; unidades: number; cantidadProds: number }
    >();

    products.forEach((p) => {
      const cat = p.categoria?.trim() || 'General';
      const stock = Math.max(0, Number(p.stock || 0));
      const costo = Math.max(0, Number(p.costo || 0));
      const precio = Math.max(0, Number(p.precio || 0));

      const existing = map.get(cat) || {
        categoria: cat,
        valorCosto: 0,
        valorVenta: 0,
        unidades: 0,
        cantidadProds: 0,
      };

      existing.valorCosto += stock * costo;
      existing.valorVenta += stock * precio;
      existing.unidades += stock;
      existing.cantidadProds += 1;
      map.set(cat, existing);
    });

    return Array.from(map.values())
      .map((item) => ({
        ...item,
        valorCosto: Number(item.valorCosto.toFixed(2)),
        valorVenta: Number(item.valorVenta.toFixed(2)),
        ganancia: Number((item.valorVenta - item.valorCosto).toFixed(2)),
      }))
      .sort((a, b) => b.valorCosto - a.valorCosto);
  }, [products]);

  // Datos para Gráfico 2: Productos con Niveles Bajos de Existencia
  const lowStockChartData = useMemo(() => {
    const filtered = products.filter((p) => {
      if (selectedCategory !== 'Todas' && p.categoria !== selectedCategory) return false;
      const stock = Number(p.stock || 0);
      const stockMin = Number(p.stock_minimo ?? 5);

      if (stockFilter === 'out') return stock <= 0;
      if (stockFilter === 'low') return stock > 0 && stock <= stockMin;
      return stock <= stockMin;
    });

    return filtered
      .map((p) => {
        const stockActual = Number(p.stock || 0);
        const stockMinimo = Number(p.stock_minimo ?? 5);
        const deficit = Math.max(0, stockMinimo - stockActual);
        const costoUnit = Number(p.costo || 0);

        return {
          id: p.id,
          nombreCorto: p.nombre.length > 18 ? p.nombre.slice(0, 16) + '...' : p.nombre,
          nombreCompleto: p.nombre,
          categoria: p.categoria || 'General',
          stockActual: stockActual,
          stockMinimo: stockMinimo,
          deficit: deficit,
          costoReposicion: Number((deficit * costoUnit).toFixed(2)),
          unidad: p.unidad_medida || 'Und',
          estado: stockActual <= 0 ? 'Agotado' : 'Bajo',
          rawProduct: p,
        };
      })
      .sort((a, b) => a.stockActual - b.stockActual)
      .slice(0, 15); // Mostrar hasta top 15 más críticos para legibilidad
  }, [products, selectedCategory, stockFilter]);

  // Datos para Gráfico 3: Estado de la Salud del Inventario (Pie/Donut)
  const healthPieData = useMemo(() => {
    return [
      { name: 'Stock Óptimo', value: metrics.productosOptimos, color: '#10b981' },
      { name: 'Stock Bajo', value: metrics.productosBajos, color: '#f59e0b' },
      { name: 'Agotados', value: metrics.productosAgotados, color: '#ef4444' },
    ].filter((d) => d.value > 0);
  }, [metrics]);

  // Formateador dominicano RD$
  const formatMoney = (val: number) => {
    return `RD$ ${val.toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  return (
    <div className="inventory-visual-dashboard" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* ── SECCIÓN 1: TARJETAS DE KPIS SUPERIORES ── */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: 14,
        }}
      >
        {/* KPI 1: Valor Total a Costo */}
        <div
          style={{
            background: 'linear-gradient(135deg, #131d33 0%, #0e1526 100%)',
            border: '1px solid rgba(56, 189, 248, 0.3)',
            borderRadius: 14,
            padding: '16px 18px',
            position: 'relative',
            overflow: 'hidden',
            boxShadow: '0 4px 16px rgba(0,0,0,0.25)',
          }}
        >
          <div
            style={{
              position: 'absolute',
              top: -10,
              right: -10,
              width: 70,
              height: 70,
              borderRadius: '50%',
              background: 'rgba(56, 189, 248, 0.08)',
              pointerEvents: 'none',
            }}
          />
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#38bdf8', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Valor Total a Costo
            </span>
            <span
              style={{
                background: 'rgba(56, 189, 248, 0.15)',
                color: '#38bdf8',
                borderRadius: 8,
                padding: '4px 8px',
                fontSize: '0.75rem',
                fontWeight: 800,
              }}
            >
              Capital Neto
            </span>
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 900, color: '#ffffff', letterSpacing: '-0.5px', marginBottom: 4 }}>
            {formatMoney(metrics.valorCostoTotal)}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
            Inversión real en {metrics.unidadesTotales.toLocaleString('es-DO')} unidades físicas
          </div>
        </div>

        {/* KPI 2: Valor Total Comercial a Venta */}
        <div
          style={{
            background: 'linear-gradient(135deg, #10261f 0%, #0c1a16 100%)',
            border: '1px solid rgba(16, 185, 129, 0.3)',
            borderRadius: 14,
            padding: '16px 18px',
            position: 'relative',
            overflow: 'hidden',
            boxShadow: '0 4px 16px rgba(0,0,0,0.25)',
          }}
        >
          <div
            style={{
              position: 'absolute',
              top: -10,
              right: -10,
              width: 70,
              height: 70,
              borderRadius: '50%',
              background: 'rgba(16, 185, 129, 0.08)',
              pointerEvents: 'none',
            }}
          />
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#34d399', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Valor a Precio de Venta
            </span>
            <span
              style={{
                background: 'rgba(16, 185, 129, 0.15)',
                color: '#34d399',
                borderRadius: 8,
                padding: '4px 8px',
                fontSize: '0.75rem',
                fontWeight: 800,
              }}
            >
              Proyección
            </span>
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 900, color: '#ffffff', letterSpacing: '-0.5px', marginBottom: 4 }}>
            {formatMoney(metrics.valorVentaTotal)}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
            Ganancia bruta esperada: <strong style={{ color: '#34d399' }}>{formatMoney(metrics.gananciaPotencial)}</strong> ({metrics.margenGlobalPct}%)
          </div>
        </div>

        {/* KPI 3: Productos con Nivel Bajo de Existencia */}
        <div
          style={{
            background:
              metrics.totalAlertaBajos > 0
                ? 'linear-gradient(135deg, #2b1810 0%, #1c100c 100%)'
                : 'linear-gradient(135deg, #131d33 0%, #0e1526 100%)',
            border:
              metrics.totalAlertaBajos > 0
                ? '1px solid rgba(245, 158, 11, 0.4)'
                : '1px solid rgba(255, 255, 255, 0.1)',
            borderRadius: 14,
            padding: '16px 18px',
            position: 'relative',
            overflow: 'hidden',
            boxShadow: '0 4px 16px rgba(0,0,0,0.25)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#fbbf24', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Niveles Bajos / Agotados
            </span>
            <span
              style={{
                background: metrics.productosAgotados > 0 ? 'rgba(239, 68, 68, 0.2)' : 'rgba(245, 158, 11, 0.2)',
                color: metrics.productosAgotados > 0 ? '#f87171' : '#fbbf24',
                borderRadius: 8,
                padding: '4px 8px',
                fontSize: '0.75rem',
                fontWeight: 800,
              }}
            >
              {metrics.totalAlertaBajos} alertas
            </span>
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 900, color: metrics.totalAlertaBajos > 0 ? '#fbbf24' : '#ffffff', letterSpacing: '-0.5px', marginBottom: 4 }}>
            {metrics.totalAlertaBajos} <span style={{ fontSize: '0.95rem', fontWeight: 600, color: '#94a3b8' }}>de {metrics.totalProductos} prods</span>
          </div>
          <div style={{ fontSize: '0.75rem', color: '#fca5a5' }}>
            {metrics.productosAgotados} en CERO (0) · {metrics.productosBajos} cerca de agotarse
          </div>
        </div>

        {/* KPI 4: Estado de Salud del Inventario */}
        <div
          style={{
            background: 'linear-gradient(135deg, #1b1633 0%, #120e24 100%)',
            border: '1px solid rgba(167, 139, 250, 0.3)',
            borderRadius: 14,
            padding: '16px 18px',
            position: 'relative',
            overflow: 'hidden',
            boxShadow: '0 4px 16px rgba(0,0,0,0.25)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#c4b5fd', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Salud del Catálogo
            </span>
            <span
              style={{
                background: 'rgba(167, 139, 250, 0.2)',
                color: '#c4b5fd',
                borderRadius: 8,
                padding: '4px 8px',
                fontSize: '0.75rem',
                fontWeight: 800,
              }}
            >
              {metrics.totalProductos > 0
                ? Math.round((metrics.productosOptimos / metrics.totalProductos) * 100)
                : 0}
              % Óptimo
            </span>
          </div>
          <div style={{ fontSize: '1.65rem', fontWeight: 900, color: '#ffffff', letterSpacing: '-0.5px', marginBottom: 4 }}>
            {metrics.productosOptimos}{' '}
            <span style={{ fontSize: '0.95rem', fontWeight: 600, color: '#34d399' }}>abastecidos</span>
          </div>
          <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
            {metrics.productosBajos + metrics.productosAgotados} requieren reorden o compra
          </div>
        </div>
      </div>

      {/* ── SECCIÓN 2: GRÁFICO PRINCIPAL DE PRODUCTOS CON NIVELES BAJOS DE EXISTENCIA ── */}
      <div
        style={{
          background: '#121727',
          border: '1px solid #222d47',
          borderRadius: 14,
          padding: '18px 20px',
          boxShadow: '0 4px 16px rgba(0,0,0,0.25)',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            marginBottom: 16,
          }}
        >
          <div>
            <h3
              style={{
                margin: '0 0 4px 0',
                fontSize: '1.05rem',
                fontWeight: 800,
                color: '#f8fafc',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <AlertTriangle size={19} color="#fbbf24" />
              <span>Niveles Bajos de Existencia (Stock Crítico vs. Mínimo)</span>
            </h3>
            <p style={{ margin: 0, fontSize: '0.78rem', color: '#94a3b8' }}>
              Comparativa visual de existencia actual frente al stock mínimo configurado
            </p>
          </div>

          {/* Filtros para el gráfico de stock bajo */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              style={{
                background: '#1a2238',
                border: '1px solid #2e3d5e',
                borderRadius: 8,
                padding: '6px 12px',
                color: '#e2e8f0',
                fontSize: '0.78rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <option value="Todas">Todas las categorías</option>
              {categoriesList.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <div style={{ display: 'inline-flex', background: '#1a2238', borderRadius: 8, padding: 2 }}>
              <button
                type="button"
                onClick={() => setStockFilter('all')}
                style={{
                  background: stockFilter === 'all' ? '#6366f1' : 'transparent',
                  color: stockFilter === 'all' ? '#fff' : '#94a3b8',
                  border: 'none',
                  borderRadius: 6,
                  padding: '5px 10px',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Todos ({metrics.totalAlertaBajos})
              </button>
              <button
                type="button"
                onClick={() => setStockFilter('low')}
                style={{
                  background: stockFilter === 'low' ? '#f59e0b' : 'transparent',
                  color: stockFilter === 'low' ? '#fff' : '#94a3b8',
                  border: 'none',
                  borderRadius: 6,
                  padding: '5px 10px',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Stock Bajo ({metrics.productosBajos})
              </button>
              <button
                type="button"
                onClick={() => setStockFilter('out')}
                style={{
                  background: stockFilter === 'out' ? '#ef4444' : 'transparent',
                  color: stockFilter === 'out' ? '#fff' : '#94a3b8',
                  border: 'none',
                  borderRadius: 6,
                  padding: '5px 10px',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Agotados ({metrics.productosAgotados})
              </button>
            </div>
          </div>
        </div>

        {/* Contenedor del gráfico Recharts */}
        {lowStockChartData.length === 0 ? (
          <div
            style={{
              padding: '40px 20px',
              textAlign: 'center',
              background: 'rgba(16, 185, 129, 0.06)',
              border: '1px dashed rgba(16, 185, 129, 0.3)',
              borderRadius: 12,
              color: '#34d399',
            }}
          >
            <CheckCircle2 size={36} style={{ margin: '0 auto 10px auto', display: 'block' }} />
            <div style={{ fontWeight: 800, fontSize: '0.98rem' }}>
              ¡Excelente! No hay productos con nivel bajo o agotado en este filtro.
            </div>
            <div style={{ fontSize: '0.8rem', color: '#94a3b8', marginTop: 4 }}>
              Todo el inventario evaluado se encuentra por encima del stock mínimo establecido.
            </div>
          </div>
        ) : (
          <div style={{ width: '100%', height: 320 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={lowStockChartData}
                margin={{ top: 10, right: 20, left: -10, bottom: 45 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#222d47" vertical={false} />
                <XAxis
                  dataKey="nombreCorto"
                  stroke="#94a3b8"
                  fontSize={11}
                  interval={0}
                  angle={-30}
                  textAnchor="end"
                  tick={{ fill: '#cbd5e1' }}
                />
                <YAxis
                  stroke="#94a3b8"
                  fontSize={11}
                  tick={{ fill: '#94a3b8' }}
                  allowDecimals={false}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const data = payload[0].payload;
                      return (
                        <div
                          style={{
                            background: '#0d1322',
                            border: '1px solid #334155',
                            borderRadius: 10,
                            padding: '10px 14px',
                            boxShadow: '0 8px 24px rgba(0,0,0,0.6)',
                            color: '#fff',
                            fontSize: '0.8rem',
                          }}
                        >
                          <div style={{ fontWeight: 800, fontSize: '0.88rem', color: '#f8fafc', marginBottom: 4 }}>
                            {data.nombreCompleto}
                          </div>
                          <div style={{ fontSize: '0.74rem', color: '#94a3b8', marginBottom: 6 }}>
                            Categoría: {data.categoria}
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, marginBottom: 3 }}>
                            <span style={{ color: data.stockActual <= 0 ? '#ef4444' : '#fbbf24', fontWeight: 700 }}>
                              ● Stock Actual:
                            </span>
                            <span style={{ fontWeight: 800 }}>
                              {data.stockActual} {data.unidad}
                            </span>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, marginBottom: 3 }}>
                            <span style={{ color: '#6366f1', fontWeight: 700 }}>● Stock Mínimo:</span>
                            <span style={{ fontWeight: 800 }}>
                              {data.stockMinimo} {data.unidad}
                            </span>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, borderTop: '1px solid #222d47', paddingTop: 4, marginTop: 4 }}>
                            <span style={{ color: '#f87171' }}>Déficit a Reponer:</span>
                            <span style={{ fontWeight: 800, color: '#f87171' }}>
                              +{data.deficit} {data.unidad}
                            </span>
                          </div>
                          {data.costoReposicion > 0 && (
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, marginTop: 2 }}>
                              <span style={{ color: '#38bdf8' }}>Costo estimado:</span>
                              <span style={{ fontWeight: 800, color: '#38bdf8' }}>
                                RD$ {data.costoReposicion.toFixed(2)}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Legend
                  verticalAlign="top"
                  align="right"
                  wrapperStyle={{ paddingBottom: 10, fontSize: '0.78rem' }}
                />
                <Bar
                  dataKey="stockActual"
                  name="Stock Actual"
                  fill="#f59e0b"
                  radius={[4, 4, 0, 0]}
                >
                  {lowStockChartData.map((entry, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={entry.stockActual <= 0 ? '#ef4444' : '#f59e0b'}
                    />
                  ))}
                </Bar>
                <Bar
                  dataKey="stockMinimo"
                  name="Stock Mínimo Requerido"
                  fill="#6366f1"
                  opacity={0.7}
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* ── SECCIÓN 3: DOS COLUMNAS - VALOR POR CATEGORÍA & SALUD DEL INVENTARIO ── */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))',
          gap: 16,
        }}
      >
        {/* Gráfico 2: Valor Total del Stock por Categoría (Recharts BarChart) */}
        <div
          style={{
            background: '#121727',
            border: '1px solid #222d47',
            borderRadius: 14,
            padding: '18px 20px',
            boxShadow: '0 4px 16px rgba(0,0,0,0.25)',
          }}
        >
          <div style={{ marginBottom: 14 }}>
            <h3
              style={{
                margin: '0 0 4px 0',
                fontSize: '1rem',
                fontWeight: 800,
                color: '#f8fafc',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <DollarSign size={18} color="#38bdf8" />
              <span>Valor Monetario Invertido por Categoría (RD$)</span>
            </h3>
            <p style={{ margin: 0, fontSize: '0.76rem', color: '#94a3b8' }}>
              Concentración de capital a costo de compra vs. precio de venta proyectado
            </p>
          </div>

          <div style={{ width: '100%', height: 280 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={categoryValueData.slice(0, 7)}
                margin={{ top: 10, right: 15, left: 10, bottom: 25 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#222d47" vertical={false} />
                <XAxis
                  dataKey="categoria"
                  stroke="#94a3b8"
                  fontSize={11}
                  interval={0}
                  tick={{ fill: '#cbd5e1' }}
                />
                <YAxis
                  stroke="#94a3b8"
                  fontSize={10}
                  tick={{ fill: '#94a3b8' }}
                  tickFormatter={(val) => `$${(val / 1000).toFixed(0)}k`}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const data = payload[0].payload;
                      return (
                        <div
                          style={{
                            background: '#0d1322',
                            border: '1px solid #334155',
                            borderRadius: 10,
                            padding: '10px 14px',
                            color: '#fff',
                            fontSize: '0.8rem',
                          }}
                        >
                          <div style={{ fontWeight: 800, color: '#38bdf8', marginBottom: 4 }}>
                            {data.categoria}
                          </div>
                          <div style={{ color: '#94a3b8', fontSize: '0.74rem', marginBottom: 6 }}>
                            {data.cantidadProds} productos · {data.unidades.toFixed(0)} unidades
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14, marginBottom: 2 }}>
                            <span style={{ color: '#38bdf8' }}>Costo Total:</span>
                            <span style={{ fontWeight: 800 }}>RD$ {data.valorCosto.toLocaleString()}</span>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14, marginBottom: 2 }}>
                            <span style={{ color: '#34d399' }}>Venta Total:</span>
                            <span style={{ fontWeight: 800 }}>RD$ {data.valorVenta.toLocaleString()}</span>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 14, borderTop: '1px solid #222d47', paddingTop: 4 }}>
                            <span style={{ color: '#fbbf24' }}>Margen:</span>
                            <span style={{ fontWeight: 800, color: '#fbbf24' }}>
                              RD$ {data.ganancia.toLocaleString()}
                            </span>
                          </div>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
                <Legend
                  verticalAlign="top"
                  align="right"
                  wrapperStyle={{ paddingBottom: 6, fontSize: '0.76rem' }}
                />
                <Bar
                  dataKey="valorCosto"
                  name="Costo Invertido (RD$)"
                  fill="#38bdf8"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="valorVenta"
                  name="Venta Proyectada (RD$)"
                  fill="#10b981"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Gráfico 3: Salud del Catálogo (Recharts Donut PieChart) */}
        <div
          style={{
            background: '#121727',
            border: '1px solid #222d47',
            borderRadius: 14,
            padding: '18px 20px',
            boxShadow: '0 4px 16px rgba(0,0,0,0.25)',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <div style={{ marginBottom: 14 }}>
            <h3
              style={{
                margin: '0 0 4px 0',
                fontSize: '1rem',
                fontWeight: 800,
                color: '#f8fafc',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <Layers size={18} color="#a78bfa" />
              <span>Proporción de Existencias en Catálogo</span>
            </h3>
            <p style={{ margin: 0, fontSize: '0.76rem', color: '#94a3b8' }}>
              Relación entre productos abastecidos, en riesgo y agotados
            </p>
          </div>

          <div style={{ width: '100%', height: 210, position: 'relative' }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={healthPieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={85}
                  paddingAngle={4}
                  dataKey="value"
                >
                  {healthPieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const data = payload[0].payload;
                      const pct =
                        metrics.totalProductos > 0
                          ? Math.round((data.value / metrics.totalProductos) * 100)
                          : 0;
                      return (
                        <div
                          style={{
                            background: '#0d1322',
                            border: '1px solid #334155',
                            borderRadius: 8,
                            padding: '8px 12px',
                            color: '#fff',
                            fontSize: '0.78rem',
                          }}
                        >
                          <div style={{ fontWeight: 800, color: data.color }}>{data.name}</div>
                          <div>
                            {data.value} productos ({pct}%)
                          </div>
                        </div>
                      );
                    }
                    return null;
                  }}
                />
              </PieChart>
            </ResponsiveContainer>

            {/* Texto central del Donut */}
            <div
              style={{
                position: 'absolute',
                top: '50%',
                left: '50%',
                transform: 'translate(-50%, -50%)',
                textAlign: 'center',
                pointerEvents: 'none',
              }}
            >
              <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#f8fafc' }}>
                {metrics.totalProductos}
              </div>
              <div style={{ fontSize: '0.68rem', color: '#94a3b8', textTransform: 'uppercase' }}>
                Productos
              </div>
            </div>
          </div>

          {/* Leyenda y detalles */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: 8,
              marginTop: 'auto',
              paddingTop: 10,
              borderTop: '1px solid #1e2640',
            }}
          >
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '0.72rem', color: '#34d399', fontWeight: 700 }}>● Óptimos</div>
              <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#f8fafc' }}>
                {metrics.productosOptimos}
              </div>
            </div>
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '0.72rem', color: '#fbbf24', fontWeight: 700 }}>● Bajos</div>
              <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#f8fafc' }}>
                {metrics.productosBajos}
              </div>
            </div>
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '0.72rem', color: '#f87171', fontWeight: 700 }}>● Cero</div>
              <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#f8fafc' }}>
                {metrics.productosAgotados}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── SECCIÓN 4: TABLA RÁPIDA DE PRODUCTOS EN ALERTA CON ACCESO A EDITAR/REABASTECER ── */}
      {lowStockChartData.length > 0 && (
        <div
          style={{
            background: '#121727',
            border: '1px solid #222d47',
            borderRadius: 14,
            padding: '18px 20px',
            boxShadow: '0 4px 16px rgba(0,0,0,0.25)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 14,
            }}
          >
            <div>
              <h3
                style={{
                  margin: '0 0 2px 0',
                  fontSize: '0.98rem',
                  fontWeight: 800,
                  color: '#f8fafc',
                }}
              >
                📋 Resumen Operativo de Productos que Requieren Reorden
              </h3>
              <p style={{ margin: 0, fontSize: '0.76rem', color: '#94a3b8' }}>
                Haz clic en cualquier producto para ajustar su existencia o ficha de catálogo
              </p>
            </div>

            {onOpenRestock && (
              <button
                type="button"
                onClick={onOpenRestock}
                style={{
                  background: 'rgba(99, 102, 241, 0.18)',
                  border: '1px solid rgba(99, 102, 241, 0.4)',
                  color: '#a5b4fc',
                  borderRadius: 8,
                  padding: '7px 12px',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <span>📦 Ir a Reabastecimiento</span>
              </button>
            )}
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #222d47', textAlign: 'left', color: '#94a3b8' }}>
                  <th style={{ padding: '8px 10px' }}>Producto</th>
                  <th style={{ padding: '8px 10px' }}>Categoría</th>
                  <th style={{ padding: '8px 10px', textAlign: 'right' }}>Stock Actual</th>
                  <th style={{ padding: '8px 10px', textAlign: 'right' }}>Mínimo</th>
                  <th style={{ padding: '8px 10px', textAlign: 'right' }}>Déficit</th>
                  <th style={{ padding: '8px 10px', textAlign: 'right' }}>Inversión Requerida</th>
                  <th style={{ padding: '8px 10px', textAlign: 'center' }}>Acción</th>
                </tr>
              </thead>
              <tbody>
                {lowStockChartData.map((row) => (
                  <tr
                    key={row.id}
                    style={{
                      borderBottom: '1px solid rgba(34, 45, 71, 0.6)',
                      background: row.stockActual <= 0 ? 'rgba(239, 68, 68, 0.04)' : undefined,
                    }}
                  >
                    <td style={{ padding: '10px', fontWeight: 800, color: '#f8fafc' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: '50%',
                            background: row.stockActual <= 0 ? '#ef4444' : '#fbbf24',
                            flexShrink: 0,
                          }}
                        />
                        <span>{row.nombreCompleto}</span>
                      </div>
                    </td>
                    <td style={{ padding: '10px', color: '#cbd5e1' }}>{row.categoria}</td>
                    <td
                      style={{
                        padding: '10px',
                        textAlign: 'right',
                        fontWeight: 800,
                        color: row.stockActual <= 0 ? '#f87171' : '#fbbf24',
                      }}
                    >
                      {row.stockActual} {row.unidad}
                    </td>
                    <td style={{ padding: '10px', textAlign: 'right', color: '#94a3b8' }}>
                      {row.stockMinimo} {row.unidad}
                    </td>
                    <td style={{ padding: '10px', textAlign: 'right', color: '#f87171', fontWeight: 800 }}>
                      +{row.deficit} {row.unidad}
                    </td>
                    <td style={{ padding: '10px', textAlign: 'right', color: '#38bdf8', fontWeight: 700 }}>
                      RD$ {row.costoReposicion.toFixed(2)}
                    </td>
                    <td style={{ padding: '10px', textAlign: 'center' }}>
                      {onOpenProductModal && (
                        <button
                          type="button"
                          onClick={() => onOpenProductModal(row.rawProduct)}
                          style={{
                            background: '#1a2238',
                            border: '1px solid #2e3d5e',
                            color: '#e2e8f0',
                            borderRadius: 6,
                            padding: '4px 10px',
                            fontSize: '0.74rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          ✏️ Ficha
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
