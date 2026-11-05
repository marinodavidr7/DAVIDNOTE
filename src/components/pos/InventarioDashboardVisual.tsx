import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  Cell,
  CartesianGrid,
  PieChart,
  Pie,
  Legend,
} from 'recharts';
import {
  TrendingUp,
  AlertTriangle,
  DollarSign,
  Package,
  Layers,
  ChevronDown,
  ChevronUp,
  Boxes,
  PieChart as PieIcon,
  BarChart3,
  ShieldAlert,
} from 'lucide-react';
import { ErpProducto } from './ProductFormModal';

interface InventarioDashboardVisualProps {
  products: ErpProducto[];
  onOpenRestock?: (producto: ErpProducto) => void;
  onSelectCategory?: (categoria: string) => void;
}

const PALETA_CATEGORIAS = [
  '#38bdf8', // Celeste
  '#10b981', // Verde esmeralda
  '#818cf8', // Índigo
  '#f59e0b', // Ámbar
  '#ec4899', // Rosa
  '#8b5cf6', // Púrpura
  '#14b8a6', // Teal
];

export const InventarioDashboardVisual: React.FC<InventarioDashboardVisualProps> = ({
  products,
  onOpenRestock,
  onSelectCategory,
}) => {
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('colmapp_inv_dash_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const [activeTab, setActiveTab] = useState<'stockBajo' | 'valorCategorias'>('stockBajo');

  const toggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('colmapp_inv_dash_collapsed', String(next));
      } catch {}
      return next;
    });
  };

  // 1. Cálculos de Valor Total del Stock y Métricas Globales
  const {
    totalValorCosto,
    totalValorPrecio,
    gananciaPotencial,
    margenPromedio,
    totalUnidades,
    productosBajos,
    productosAgotados,
  } = useMemo(() => {
    let costoTotal = 0;
    let precioTotal = 0;
    let unidadesTotales = 0;
    const bajos: ErpProducto[] = [];
    const agotados: ErpProducto[] = [];

    products.forEach((p) => {
      const st = Math.max(0, Number(p.stock || 0));
      const c = Math.max(0, Number(p.costo || 0));
      const pr = Math.max(0, Number(p.precio || 0));
      const sMin = Number(p.stock_minimo ?? 5);

      costoTotal += st * c;
      precioTotal += st * pr;
      unidadesTotales += st;

      if (p.estado !== 'Inactivo') {
        if (st <= 0) {
          agotados.push(p);
          bajos.push(p);
        } else if (st <= sMin) {
          bajos.push(p);
        }
      }
    });

    const ganancia = precioTotal - costoTotal;
    const margen = precioTotal > 0 ? (ganancia / precioTotal) * 100 : 0;

    // Ordenar los productos con stock bajo de menor a mayor existencia
    bajos.sort((a, b) => Number(a.stock || 0) - Number(b.stock || 0));

    return {
      totalValorCosto: costoTotal,
      totalValorPrecio: precioTotal,
      gananciaPotencial: ganancia,
      margenPromedio: Math.round(margen),
      totalUnidades: unidadesTotales,
      productosBajos: bajos,
      productosAgotados: agotados,
    };
  }, [products]);

  // 2. Datos para el gráfico Recharts de Productos con Niveles Bajos
  const datosStockBajo = useMemo(() => {
    return productosBajos.slice(0, 8).map((p) => {
      const stock = Number(p.stock || 0);
      const stockMinimo = Number(p.stock_minimo ?? 5);
      return {
        id: p.id,
        nombre: p.nombre.length > 15 ? p.nombre.slice(0, 14) + '…' : p.nombre,
        nombreCompleto: p.nombre,
        stock,
        stockMinimo,
        deficit: Math.max(0, stockMinimo - stock),
        agotado: stock <= 0,
        unidad: p.unidad_medida || 'Und',
        categoria: p.categoria || 'General',
        raw: p,
      };
    });
  }, [productosBajos]);

  // 3. Datos para el gráfico Recharts de Valor por Categoría
  const datosPorCategoria = useMemo(() => {
    const map: Record<string, { valorCosto: number; valorVenta: number; unidades: number; cantidad: number }> = {};
    products.forEach((p) => {
      const cat = p.categoria || 'General';
      if (!map[cat]) {
        map[cat] = { valorCosto: 0, valorVenta: 0, unidades: 0, cantidad: 0 };
      }
      const st = Math.max(0, Number(p.stock || 0));
      map[cat].valorCosto += st * Math.max(0, Number(p.costo || 0));
      map[cat].valorVenta += st * Math.max(0, Number(p.precio || 0));
      map[cat].unidades += st;
      map[cat].cantidad += 1;
    });

    return Object.entries(map)
      .map(([categoria, vals]) => ({
        name: categoria.length > 14 ? categoria.slice(0, 13) + '…' : categoria,
        categoriaCompleta: categoria,
        value: Math.round(vals.valorCosto * 100) / 100,
        valorVenta: Math.round(vals.valorVenta * 100) / 100,
        unidades: vals.unidades,
        cantidad: vals.cantidad,
      }))
      .filter((c) => c.value > 0)
      .sort((a, b) => b.value - a.value)
      .slice(0, 7);
  }, [products]);

  // Formateador de moneda en RD$
  const fmt = (n: number) =>
    `RD$ ${Number(n || 0).toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  return (
    <div
      style={{
        background: 'linear-gradient(180deg, #0e1526 0%, #0b101d 100%)',
        border: '1px solid #1f2b45',
        borderRadius: 16,
        padding: '16px 18px',
        marginBottom: 16,
        boxShadow: '0 8px 30px rgba(0, 0, 0, 0.4)',
        boxSizing: 'border-box',
        width: '100%',
      }}
    >
      {/* Cabecera del Dashboard con Botón de Colapsar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
          paddingBottom: collapsed ? 0 : 14,
          borderBottom: collapsed ? 'none' : '1px solid rgba(255, 255, 255, 0.08)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: 10,
              background: 'rgba(56, 189, 248, 0.15)',
              border: '1px solid rgba(56, 189, 248, 0.3)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.2rem',
              color: '#38bdf8',
            }}
          >
            📊
          </div>
          <div>
            <h3 style={{ margin: 0, color: '#f8fafc', fontSize: '1.05rem', fontWeight: 800 }}>
              Dashboard de Inventario & Capital en Stock
            </h3>
            <p style={{ margin: 0, color: '#94a3b8', fontSize: '0.78rem' }}>
              Monitoreo analítico en tiempo real del valor del almacén y alertas de existencia
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            onClick={toggleCollapse}
            style={{
              background: '#151d30',
              border: '1px solid #263554',
              color: '#cbd5e1',
              borderRadius: 8,
              padding: '6px 12px',
              fontSize: '0.8rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              transition: 'all 0.15s ease',
            }}
            title={collapsed ? 'Mostrar gráficos de inventario' : 'Ocultar panel'}
          >
            {collapsed ? (
              <>
                <ChevronDown size={15} />
                <span>Mostrar Dashboard</span>
              </>
            ) : (
              <>
                <ChevronUp size={15} />
                <span>Minimizar</span>
              </>
            )}
          </button>
        </div>
      </div>

      {!collapsed && (
        <>
          {/* Tarjetas KPI de Valor Total de Stock y Niveles */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
              gap: 12,
              marginTop: 14,
              marginBottom: 16,
            }}
          >
            {/* KPI 1: Valor Total del Stock (Costo) */}
            <div
              style={{
                background: 'linear-gradient(135deg, rgba(56, 189, 248, 0.12) 0%, rgba(14, 21, 38, 0.7) 100%)',
                border: '1px solid rgba(56, 189, 248, 0.28)',
                borderRadius: 14,
                padding: '14px',
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: '#38bdf8' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Valor Stock (Costo)
                </span>
                <DollarSign size={16} />
              </div>
              <div style={{ fontSize: '1.45rem', fontWeight: 900, color: '#f8fafc', marginTop: 2 }}>
                {fmt(totalValorCosto)}
              </div>
              <div style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
                Inversión actual en {totalUnidades.toFixed(0)} unidades
              </div>
            </div>

            {/* KPI 2: Valor Estimado de Venta */}
            <div
              style={{
                background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.12) 0%, rgba(14, 21, 38, 0.7) 100%)',
                border: '1px solid rgba(16, 185, 129, 0.28)',
                borderRadius: 14,
                padding: '14px',
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: '#34d399' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Valor Estimado de Venta
                </span>
                <TrendingUp size={16} />
              </div>
              <div style={{ fontSize: '1.45rem', fontWeight: 900, color: '#f8fafc', marginTop: 2 }}>
                {fmt(totalValorPrecio)}
              </div>
              <div style={{ fontSize: '0.74rem', color: '#10b981', fontWeight: 700 }}>
                Ganancia estimada: +{fmt(gananciaPotencial)} ({margenPromedio}%)
              </div>
            </div>

            {/* KPI 3: Productos con Stock Bajo */}
            <div
              style={{
                background:
                  productosBajos.length > 0
                    ? 'linear-gradient(135deg, rgba(245, 158, 11, 0.14) 0%, rgba(14, 21, 38, 0.7) 100%)'
                    : 'linear-gradient(135deg, rgba(34, 197, 94, 0.1) 0%, rgba(14, 21, 38, 0.7) 100%)',
                border: `1px solid ${productosBajos.length > 0 ? 'rgba(245, 158, 11, 0.35)' : 'rgba(34, 197, 94, 0.25)'}`,
                borderRadius: 14,
                padding: '14px',
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  color: productosBajos.length > 0 ? '#fbbf24' : '#4ade80',
                }}
              >
                <span style={{ fontSize: '0.72rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Nivel Bajo / Crítico
                </span>
                <AlertTriangle size={16} />
              </div>
              <div style={{ fontSize: '1.45rem', fontWeight: 900, color: '#f8fafc', marginTop: 2 }}>
                {productosBajos.length}{' '}
                <span style={{ fontSize: '0.86rem', fontWeight: 600, color: '#94a3b8' }}>artículo(s)</span>
              </div>
              <div
                style={{
                  fontSize: '0.74rem',
                  color: productosAgotados.length > 0 ? '#f87171' : '#94a3b8',
                  fontWeight: productosAgotados.length > 0 ? 700 : 500,
                }}
              >
                {productosAgotados.length > 0
                  ? `⚠️ ${productosAgotados.length} producto(s) en cero stock (Agotados)`
                  : 'Todos con existencia activa'}
              </div>
            </div>

            {/* KPI 4: Total de Artículos en Catálogo */}
            <div
              style={{
                background: 'linear-gradient(135deg, rgba(129, 140, 248, 0.12) 0%, rgba(14, 21, 38, 0.7) 100%)',
                border: '1px solid rgba(129, 140, 248, 0.28)',
                borderRadius: 14,
                padding: '14px',
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: '#a5b4fc' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Artículos Registrados
                </span>
                <Boxes size={16} />
              </div>
              <div style={{ fontSize: '1.45rem', fontWeight: 900, color: '#f8fafc', marginTop: 2 }}>
                {products.length}
              </div>
              <div style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
                En {datosPorCategoria.length} categorías activas
              </div>
            </div>
          </div>

          {/* Selector de Pestañas para Gráficos Recharts */}
          <div
            style={{
              display: 'flex',
              gap: 8,
              borderBottom: '1px solid #1f2b45',
              paddingBottom: 8,
              marginBottom: 14,
              flexWrap: 'wrap',
            }}
          >
            <button
              type="button"
              onClick={() => setActiveTab('stockBajo')}
              style={{
                background: activeTab === 'stockBajo' ? 'rgba(239, 68, 68, 0.18)' : '#121828',
                border: `1px solid ${activeTab === 'stockBajo' ? 'rgba(239, 68, 68, 0.45)' : '#222d47'}`,
                color: activeTab === 'stockBajo' ? '#fca5a5' : '#cbd5e1',
                borderRadius: 8,
                padding: '8px 14px',
                fontSize: '0.82rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                transition: 'all 0.15s ease',
              }}
            >
              <BarChart3 size={15} />
              <span>Niveles Bajos de Existencia ({productosBajos.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('valorCategorias')}
              style={{
                background: activeTab === 'valorCategorias' ? 'rgba(56, 189, 248, 0.18)' : '#121828',
                border: `1px solid ${activeTab === 'valorCategorias' ? 'rgba(56, 189, 248, 0.45)' : '#222d47'}`,
                color: activeTab === 'valorCategorias' ? '#38bdf8' : '#cbd5e1',
                borderRadius: 8,
                padding: '8px 14px',
                fontSize: '0.82rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                transition: 'all 0.15s ease',
              }}
            >
              <PieIcon size={15} />
              <span>Distribución de Capital por Categoría</span>
            </button>
          </div>

          {/* Gráfico 1: Productos con Niveles Bajos de Existencia (Recharts BarChart) */}
          {activeTab === 'stockBajo' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <span style={{ fontSize: '0.82rem', color: '#94a3b8', fontWeight: 600 }}>
                  Comparativa de Stock Actual vs Stock Mínimo Requerido
                </span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: '0.74rem' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 5, color: '#ef4444' }}>
                    <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#ef4444' }} />
                    Agotado (0 stock)
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 5, color: '#f59e0b' }}>
                    <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#f59e0b' }} />
                    Stock Bajo (≤ Mínimo)
                  </span>
                </div>
              </div>

              {datosStockBajo.length === 0 ? (
                <div
                  style={{
                    padding: '30px 20px',
                    textAlign: 'center',
                    background: 'rgba(16, 185, 129, 0.06)',
                    borderRadius: 12,
                    border: '1px solid rgba(16, 185, 129, 0.2)',
                    color: '#34d399',
                  }}
                >
                  <p style={{ margin: 0, fontWeight: 700, fontSize: '0.94rem' }}>
                    ✅ ¡Excelente! No tienes productos con nivel bajo o agotados en este momento.
                  </p>
                  <p style={{ margin: '4px 0 0', fontSize: '0.78rem', color: '#94a3b8' }}>
                    Todos los productos del colmado cuentan con existencias superiores a su stock mínimo.
                  </p>
                </div>
              ) : (
                <div style={{ width: '100%', height: 260, minWidth: 0 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={datosStockBajo}
                      margin={{ top: 10, right: 10, left: -20, bottom: 25 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#1f2b45" vertical={false} />
                      <XAxis
                        dataKey="nombre"
                        stroke="#64748b"
                        fontSize={11}
                        interval={0}
                        angle={-20}
                        textAnchor="end"
                      />
                      <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} />
                      <Tooltip
                        cursor={{ fill: 'rgba(255, 255, 255, 0.04)' }}
                        content={({ active, payload }) => {
                          if (active && payload && payload.length) {
                            const data = payload[0].payload;
                            return (
                              <div
                                style={{
                                  background: '#0d1322',
                                  border: `1px solid ${data.agotado ? '#ef4444' : '#f59e0b'}`,
                                  borderRadius: 8,
                                  padding: '8px 12px',
                                  boxShadow: '0 6px 20px rgba(0, 0, 0, 0.6)',
                                  fontSize: '0.8rem',
                                }}
                              >
                                <strong style={{ color: '#fff', display: 'block', marginBottom: 4 }}>
                                  {data.nombreCompleto}
                                </strong>
                                <div style={{ color: data.agotado ? '#f87171' : '#fbbf24', fontWeight: 700 }}>
                                  {data.agotado ? '🔴 AGOTADO' : `⚠️ Stock Actual: ${data.stock} ${data.unidad}`}
                                </div>
                                <div style={{ color: '#94a3b8' }}>
                                  Stock Mínimo: {data.stockMinimo} {data.unidad}
                                </div>
                                <div style={{ color: '#38bdf8', marginTop: 2 }}>
                                  Déficit a reponer: +{data.deficit} {data.unidad}
                                </div>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Bar dataKey="stock" radius={[6, 6, 0, 0]} name="Stock Actual">
                        {datosStockBajo.map((entry, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={entry.agotado ? '#ef4444' : '#f59e0b'}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          )}

          {/* Gráfico 2: Composición del Capital por Categoría (Recharts PieChart / BarChart) */}
          {activeTab === 'valorCategorias' && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <span style={{ fontSize: '0.82rem', color: '#94a3b8', fontWeight: 600 }}>
                  Capital Invertido por Departamento y Categoría (Costo de Adquisición)
                </span>
                <span style={{ fontSize: '0.78rem', color: '#38bdf8', fontWeight: 700 }}>
                  Total: {fmt(totalValorCosto)}
                </span>
              </div>

              {datosPorCategoria.length === 0 ? (
                <div
                  style={{
                    padding: '30px 20px',
                    textAlign: 'center',
                    background: 'rgba(56, 189, 248, 0.06)',
                    borderRadius: 12,
                    border: '1px solid rgba(56, 189, 248, 0.2)',
                    color: '#94a3b8',
                  }}
                >
                  No hay productos con stock y costo asignado para graficar categorías.
                </div>
              ) : (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                    gap: 16,
                    alignItems: 'center',
                  }}
                >
                  {/* Gráfico de Pastel / Donut */}
                  <div style={{ width: '100%', height: 240, minWidth: 0 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={datosPorCategoria}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={50}
                          outerRadius={80}
                          paddingAngle={3}
                        >
                          {datosPorCategoria.map((entry, index) => (
                            <Cell
                              key={`cell-pie-${index}`}
                              fill={PALETA_CATEGORIAS[index % PALETA_CATEGORIAS.length]}
                            />
                          ))}
                        </Pie>
                        <Tooltip
                          content={({ active, payload }) => {
                            if (active && payload && payload.length) {
                              const d = payload[0].payload;
                              const pct = totalValorCosto > 0 ? ((d.value / totalValorCosto) * 100).toFixed(1) : 0;
                              return (
                                <div
                                  style={{
                                    background: '#0d1322',
                                    border: '1px solid #1f2b45',
                                    borderRadius: 8,
                                    padding: '8px 12px',
                                    boxShadow: '0 6px 20px rgba(0, 0, 0, 0.6)',
                                    fontSize: '0.8rem',
                                  }}
                                >
                                  <strong style={{ color: '#fff', display: 'block', marginBottom: 3 }}>
                                    {d.categoriaCompleta}
                                  </strong>
                                  <div style={{ color: '#38bdf8', fontWeight: 700 }}>
                                    Capital: {fmt(d.value)} ({pct}%)
                                  </div>
                                  <div style={{ color: '#94a3b8' }}>
                                    {d.unidades} unidades • {d.cantidad} productos
                                  </div>
                                </div>
                              );
                            }
                            return null;
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>

                  {/* Leyenda y Desglose por Categoría */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {datosPorCategoria.map((cat, idx) => {
                      const color = PALETA_CATEGORIAS[idx % PALETA_CATEGORIAS.length];
                      const pct = totalValorCosto > 0 ? Math.round((cat.value / totalValorCosto) * 100) : 0;
                      return (
                        <div
                          key={cat.categoriaCompleta}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            background: '#0f172a',
                            padding: '6px 10px',
                            borderRadius: 8,
                            border: '1px solid #1e293b',
                            fontSize: '0.8rem',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                            <span
                              style={{
                                width: 10,
                                height: 10,
                                borderRadius: '50%',
                                background: color,
                                flexShrink: 0,
                              }}
                            />
                            <span
                              style={{
                                color: '#e2e8f0',
                                fontWeight: 600,
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {cat.categoriaCompleta}
                            </span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                            <strong style={{ color: '#38bdf8' }}>{fmt(cat.value)}</strong>
                            <span
                              style={{
                                background: 'rgba(255, 255, 255, 0.08)',
                                color: '#94a3b8',
                                padding: '1px 6px',
                                borderRadius: 4,
                                fontSize: '0.7rem',
                                fontWeight: 700,
                              }}
                            >
                              {pct}%
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
