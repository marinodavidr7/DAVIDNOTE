import React, { useState, useMemo, useEffect, useDeferredValue } from 'react';
import {
  RefreshCw,
  Truck,
  AlertTriangle,
  CheckCircle2,
  Package,
  TrendingDown,
  Clock,
  Send,
  Plus,
  Minus,
  Check,
  Search,
  Filter,
  DollarSign,
  ChevronDown,
  ChevronUp,
  Layers,
  Settings2,
  Calendar,
  Sparkles,
  Info,
  Copy,
  ExternalLink
} from 'lucide-react';
import { ErpProducto, ErpProveedor } from './ProductFormModal';
import { ErpVenta } from '../AdminPosView';

export interface LeadTimeConfig {
  proveedor: string;
  leadTimeDias: number; // Días que tarda el pedido en llegar
  frecuenciaVisitas: string; // ej: "1 vez por semana", "2 veces por semana"
  diasEntrega: string; // ej: "Lunes", "Martes y Viernes"
  telefonoWhatsApp?: string;
}

export interface ReorderItem {
  producto: ErpProducto;
  demandaDiaria: number;
  leadTimeDias: number;
  frecuenciaVisitas: string;
  stockSeguridad: number;
  rop: number; // Reorder Point
  diasCobertura: number;
  estado: 'critico' | 'reorden' | 'optimo' | 'exceso';
  cantidadSugerida: number;
  cantidadAjustada: number;
  costoUnitario: number;
  costoTotalPedido: number;
  proveedorNombre: string;
}

interface ReabastecimientoManagerViewProps {
  products: ErpProducto[];
  ventasHistory: ErpVenta[];
  proveedores?: ErpProveedor[];
  onOpenMobileMenu?: () => void;
  onUpdateProductStock?: (productoId: number, nuevoStock: number, nuevoCosto?: number, nuevoPrecio?: number) => void;
  showToast: (titulo: string, msj?: string, tipo?: 'success' | 'error' | 'info' | 'warning') => void;
}

// Configuración por defecto de lead times dominicanos
const DEFAULT_LEAD_TIMES: Record<string, LeadTimeConfig> = {
  cerveceria: {
    proveedor: 'Cervecería Nacional',
    leadTimeDias: 7,
    frecuenciaVisitas: '1 vez por semana',
    diasEntrega: 'Lunes o Jueves (Camión CND)',
    telefonoWhatsApp: '',
  },
  kolareal: {
    proveedor: 'Kola Real / San Miguel',
    leadTimeDias: 3.5,
    frecuenciaVisitas: '2 veces por semana',
    diasEntrega: 'Martes y Viernes (Camión ISM)',
    telefonoWhatsApp: '',
  },
  mercasid: {
    proveedor: 'Mercasid / Induveca',
    leadTimeDias: 4,
    frecuenciaVisitas: '1-2 veces por semana',
    diasEntrega: 'Miércoles',
    telefonoWhatsApp: '',
  },
  rica: {
    proveedor: 'Pasteurizadora Rica',
    leadTimeDias: 3,
    frecuenciaVisitas: '2 veces por semana',
    diasEntrega: 'Lunes y Jueves',
    telefonoWhatsApp: '',
  },
  general: {
    proveedor: 'Distribuidor General / Otros',
    leadTimeDias: 4,
    frecuenciaVisitas: '1 vez por semana',
    diasEntrega: 'Semanal',
    telefonoWhatsApp: '',
  },
};

export const ReabastecimientoManagerView: React.FC<ReabastecimientoManagerViewProps> = ({
  products,
  ventasHistory,
  proveedores = [],
  onOpenMobileMenu,
  onUpdateProductStock,
  showToast,
}) => {
  const [isMobile, setIsMobile] = useState<boolean>(() => typeof window !== 'undefined' && window.innerWidth < 640);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 640);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Configuraciones de lead time guardadas
  const [leadTimes, setLeadTimes] = useState<Record<string, LeadTimeConfig>>(() => {
    try {
      const saved = localStorage.getItem('colmapp_lead_times_config');
      if (saved) return JSON.parse(saved);
    } catch {}
    return DEFAULT_LEAD_TIMES;
  });

  const [filtroProveedor, setFiltroProveedor] = useState<string>('todos');
  const [filtroEstado, setFiltroEstado] = useState<'todos' | 'critico' | 'reorden' | 'optimo'>('reorden');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const deferredSearchTerm = useDeferredValue(searchTerm);
  const [reabPage, setReabPage] = useState<number>(1);
  const REAB_PAGE_SIZE = 50;
  const [mostrarConfigLeadTime, setMostrarConfigLeadTime] = useState<boolean>(false);
  const [mostrarModalRecepcion, setMostrarModalRecepcion] = useState<boolean>(false);

  // Cantidades modificadas temporalmente por el colmadero
  const [cantidadesManuales, setCantidadesManuales] = useState<Record<number, number>>({});

  // Calcular la demanda promedio diaria por producto (basada en el historial de ventas de los últimos 14 días)
  const demandasDiariasMap = useMemo(() => {
    const map = new Map<number, { totalVendido: number; diasActivos: number }>();
    const catorceDiasAtras = Date.now() - 14 * 86400000;

    (ventasHistory || []).forEach((v) => {
      const fechaVenta = new Date(v.fecha).getTime();
      if (fechaVenta >= catorceDiasAtras) {
        (v.items || []).forEach((it) => {
          const curr = map.get(it.producto_id) || { totalVendido: 0, diasActivos: 14 };
          curr.totalVendido += Number(it.cantidad || 0);
          map.set(it.producto_id, curr);
        });
      }
    });

    const resultado = new Map<number, number>();
    map.forEach((val, id) => {
      const diaria = val.totalVendido / 14;
      resultado.set(id, Math.max(0.2, Number(diaria.toFixed(2))));
    });
    return resultado;
  }, [ventasHistory]);

  // Resolver la configuración de lead time según el proveedor asignado al producto
  const obtenerLeadTimeProducto = (p: ErpProducto): LeadTimeConfig => {
    const provName = String(p.proveedor_default || '').toLowerCase();
    const nombreProd = String(p.nombre || '').toLowerCase();
    const marcaProd = String(p.marca || '').toLowerCase();

    // 1. Cervecería Nacional Dominicana
    if (
      provName.includes('cervecer') ||
      provName.includes('cnd') ||
      marcaProd.includes('presidente') ||
      marcaProd.includes('bohemia') ||
      nombreProd.includes('presidente') ||
      nombreProd.includes('bohemia') ||
      nombreProd.includes('cerveza')
    ) {
      return leadTimes.cerveceria || DEFAULT_LEAD_TIMES.cerveceria;
    }

    // 2. Kola Real / Industrias San Miguel
    if (
      provName.includes('kola') ||
      provName.includes('san miguel') ||
      provName.includes('ism') ||
      marcaProd.includes('kola real') ||
      marcaProd.includes('frutop') ||
      marcaProd.includes('cool heaven') ||
      nombreProd.includes('kola real') ||
      nombreProd.includes('frutop') ||
      nombreProd.includes('cool heaven') ||
      nombreProd.includes('generade')
    ) {
      return leadTimes.kolareal || DEFAULT_LEAD_TIMES.kolareal;
    }

    // 3. Mercasid / Induveca
    if (provName.includes('mercasid') || provName.includes('induveca') || marcaProd.includes('crisol') || nombreProd.includes('aceite')) {
      return leadTimes.mercasid || DEFAULT_LEAD_TIMES.mercasid;
    }

    // 4. Pasteurizadora Rica
    if (provName.includes('rica') || marcaProd.includes('rica') || nombreProd.includes('chocoric') || nombreProd.includes('jugo rica')) {
      return leadTimes.rica || DEFAULT_LEAD_TIMES.rica;
    }

    return leadTimes.general || DEFAULT_LEAD_TIMES.general;
  };

  // Modelado Logístico Avanzado ROP (Punto de Reorden)
  const itemsReorden: ReorderItem[] = useMemo(() => {
    return products.map((p) => {
      const configLead = obtenerLeadTimeProducto(p);
      const leadTimeDias = configLead.leadTimeDias;
      const frecuencia = configLead.frecuenciaVisitas;

      // Demanda diaria estimada (si no hay ventas registradas aún, usamos un baseline basado en stock mínimo)
      const demandaCalculada = demandasDiariasMap.get(p.id);
      const stockMin = Number(p.stock_minimo) || 5;
      const demandaDiaria = demandaCalculada || Math.max(0.5, Number((stockMin / 4).toFixed(1)));

      // Stock de seguridad logístico (Buffer de 2 días de demanda o el stock mínimo establecido)
      const stockSeguridad = Math.max(stockMin, Math.ceil(demandaDiaria * 2));

      // ROP = (Demanda diaria * Lead Time) + Stock de Seguridad
      const rop = Math.ceil(demandaDiaria * leadTimeDias + stockSeguridad);

      const stockActual = Number(p.stock) || 0;
      const stockMax = Number(p.stock_maximo) || Math.max(rop * 2, stockMin * 4, 30);

      // Determinación de estado
      let estado: ReorderItem['estado'] = 'optimo';
      if (stockActual <= stockSeguridad || stockActual === 0) {
        estado = 'critico';
      } else if (stockActual <= rop) {
        estado = 'reorden';
      } else if (stockActual > stockMax) {
        estado = 'exceso';
      }

      // Días de cobertura de inventario restante
      const diasCobertura = demandaDiaria > 0 ? Math.floor(stockActual / demandaDiaria) : 99;

      // Cantidad sugerida a pedir para llegar al nivel óptimo (Stock Máximo)
      const sugerida = Math.max(0, stockMax - stockActual);
      const ajustada = cantidadesManuales[p.id] !== undefined ? cantidadesManuales[p.id] : sugerida;

      const costoUnitario = Number(p.costo) || 0;
      const costoTotalPedido = ajustada * costoUnitario;

      return {
        producto: p,
        demandaDiaria,
        leadTimeDias,
        frecuenciaVisitas: frecuencia,
        stockSeguridad,
        rop,
        diasCobertura,
        estado,
        cantidadSugerida: sugerida,
        cantidadAjustada: ajustada,
        costoUnitario,
        costoTotalPedido,
        proveedorNombre: configLead.proveedor,
      };
    });
  }, [products, demandasDiariasMap, leadTimes, cantidadesManuales]);

  // Filtrado de items
  const itemsFiltrados = useMemo(() => {
    return itemsReorden.filter((item) => {
      // Filtro de proveedor
      if (filtroProveedor !== 'todos' && item.proveedorNombre !== filtroProveedor) {
        return false;
      }

      // Filtro de estado
      if (filtroEstado === 'critico' && item.estado !== 'critico') return false;
      if (filtroEstado === 'reorden' && item.estado !== 'critico' && item.estado !== 'reorden') return false;
      if (filtroEstado === 'optimo' && item.estado !== 'optimo' && item.estado !== 'exceso') return false;

      // Búsqueda por texto
      if (deferredSearchTerm.trim()) {
        const q = deferredSearchTerm.toLowerCase();
        const matchesName = String(item.producto.nombre || '').toLowerCase().includes(q);
        const matchesCode = String(item.producto.codigo_barras || '').toLowerCase().includes(q);
        const matchesCategory = String(item.producto.categoria || '').toLowerCase().includes(q);
        if (!matchesName && !matchesCode && !matchesCategory) return false;
      }

      return true;
    });
  }, [itemsReorden, filtroProveedor, filtroEstado, deferredSearchTerm]);

  useEffect(() => {
    setReabPage(1);
  }, [filtroProveedor, filtroEstado, deferredSearchTerm]);

  const totalReabPages = Math.max(1, Math.ceil(itemsFiltrados.length / REAB_PAGE_SIZE));
  const safeReabPage = Math.min(reabPage, totalReabPages);
  const paginatedItems = useMemo(() => {
    const start = (safeReabPage - 1) * REAB_PAGE_SIZE;
    return itemsFiltrados.slice(start, start + REAB_PAGE_SIZE);
  }, [itemsFiltrados, safeReabPage]);

  // Métricas logísticas globales
  const kpis = useMemo(() => {
    const criticos = itemsReorden.filter((i) => i.estado === 'critico');
    const requierenPedido = itemsReorden.filter((i) => i.estado === 'critico' || i.estado === 'reorden');
    const inversionEstimada = requierenPedido.reduce((acc, curr) => acc + curr.costoTotalPedido, 0);

    // Conteo por proveedor principal
    const proveedoresConPedido = new Set(requierenPedido.map((i) => i.proveedorNombre)).size;

    return {
      totalCriticos: criticos.length,
      totalReorden: requierenPedido.length,
      inversionEstimada,
      proveedoresConPedido,
    };
  }, [itemsReorden]);

  // Actualizar cantidad manual de un producto
  const handleModificarCantidad = (productoId: number, delta: number) => {
    setCantidadesManuales((prev) => {
      const actual = prev[productoId] !== undefined ? prev[productoId] : (itemsReorden.find((i) => i.producto.id === productoId)?.cantidadSugerida || 0);
      const nueva = Math.max(0, actual + delta);
      return { ...prev, [productoId]: nueva };
    });
  };

  const handleInputCantidad = (productoId: number, valStr: string) => {
    const val = parseInt(valStr, 10);
    setCantidadesManuales((prev) => ({
      ...prev,
      [productoId]: isNaN(val) ? 0 : Math.max(0, val),
    }));
  };

  // Generador de pedido por WhatsApp 1-tap formateado
  const handleGenerarWhatsApp = (proveedorFiltro?: string) => {
    const provTarget = proveedorFiltro || (filtroProveedor !== 'todos' ? filtroProveedor : 'Proveedor');
    const articulosApedir = itemsReorden.filter((i) => {
      const matchProv = filtroProveedor === 'todos' || i.proveedorNombre === provTarget;
      return matchProv && (i.estado === 'critico' || i.estado === 'reorden' || i.cantidadAjustada > 0) && i.cantidadAjustada > 0;
    });

    if (articulosApedir.length === 0) {
      showToast('Sin artículos', 'No hay productos con cantidades sugeridas para pedir a este proveedor.', 'info');
      return;
    }

    const fechaHoy = new Date().toLocaleDateString('es-DO', { weekday: 'long', year: 'numeric', month: 'short', day: 'numeric' });
    let totalCosto = 0;

    let mensaje = `📦 *ORDEN DE COMPRA - REABASTECIMIENTO COLMAPP*\n`;
    mensaje += `🏢 *Proveedor:* ${provTarget}\n`;
    mensaje += `📅 *Fecha:* ${fechaHoy}\n`;
    mensaje += `───────────────────────\n`;
    mensaje += `*ARTÍCULOS SOLICITADOS:*\n\n`;

    articulosApedir.forEach((item, idx) => {
      const sub = item.cantidadAjustada * item.costoUnitario;
      totalCosto += sub;
      mensaje += `${idx + 1}. *${item.producto.nombre}*\n`;
      mensaje += `   • *Cantidad:* ${item.cantidadAjustada} ${item.producto.unidad_medida || 'uds'}\n`;
      mensaje += `   • *Stock en bodega:* ${item.producto.stock} | *Ref:* RD$ ${item.costoUnitario.toFixed(2)}\n\n`;
    });

    mensaje += `───────────────────────\n`;
    mensaje += `💰 *INVERSIÓN ESTIMADA:* RD$ ${totalCosto.toLocaleString('es-DO', { minimumFractionDigits: 2 })}\n`;
    mensaje += `📍 *Favor confirmar disponibilidad y hora de entrega.*\n`;
    mensaje += `_Generado automáticamente por MDR Colmapp v2.2_`;

    const encoded = encodeURIComponent(mensaje);
    const url = `https://wa.me/?text=${encoded}`;
    window.open(url, '_blank');
    showToast('Pedido preparado', 'Abriendo WhatsApp con la lista de reabastecimiento lista para enviar.', 'success');
  };

  // Copiar lista de reabastecimiento al portapapeles
  const handleCopiarPortapapeles = () => {
    const articulosApedir = itemsReorden.filter((i) => i.cantidadAjustada > 0 && (i.estado === 'critico' || i.estado === 'reorden'));
    if (articulosApedir.length === 0) {
      showToast('Sin artículos', 'No hay productos con cantidades a pedir seleccionadas.', 'info');
      return;
    }

    let texto = `LISTA DE REABASTECIMIENTO:\n`;
    articulosApedir.forEach((it) => {
      texto += `- ${it.cantidadAjustada}x ${it.producto.nombre} (Proveedor: ${it.proveedorNombre}) - Est: RD$ ${(it.cantidadAjustada * it.costoUnitario).toFixed(2)}\n`;
    });

    navigator.clipboard.writeText(texto).then(() => {
      showToast('Copiado', 'Lista de compra copiada al portapapeles.', 'success');
    });
  };

  // Recepción de mercancía: Aumentar stock directamente cuando llega el camión
  const handleRecibirMercancia = () => {
    const articulosApedir = itemsFiltrados.filter((i) => i.cantidadAjustada > 0);
    if (articulosApedir.length === 0) {
      showToast('Sin cantidades', 'Debes tener al menos un producto con cantidad mayor a cero para recibir.', 'error');
      return;
    }

    let totalRecibidos = 0;
    articulosApedir.forEach((it) => {
      const nuevoStock = Number(it.producto.stock || 0) + it.cantidadAjustada;
      if (onUpdateProductStock) {
        onUpdateProductStock(it.producto.id, nuevoStock);
      }
      totalRecibidos += it.cantidadAjustada;
    });

    // Resetear las cantidades manuales de los productos recibidos
    setCantidadesManuales((prev) => {
      const copia = { ...prev };
      articulosApedir.forEach((it) => delete copia[it.producto.id]);
      return copia;
    });

    setMostrarModalRecepcion(false);
    showToast(
      'Mercancía Ingresada',
      `Se han recibido ${totalRecibidos} unidades y actualizado el inventario en almacén exitosamente.`,
      'success'
    );
  };

  // Guardar configuración de Lead Times
  const handleGuardarLeadTimes = (nuevaConf: Record<string, LeadTimeConfig>) => {
    setLeadTimes(nuevaConf);
    try {
      localStorage.setItem('colmapp_lead_times_config', JSON.stringify(nuevaConf));
      showToast('Guardado', 'Frecuencias de proveedores y lead times actualizados.', 'success');
    } catch {}
    setMostrarConfigLeadTime(false);
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        minHeight: '100%',
        width: '100%',
        background: '#090d16',
        color: '#f8fafc',
        boxSizing: 'border-box',
        padding: isMobile ? '12px 10px 90px 10px' : '20px 24px 80px 24px',
        overflowX: 'hidden',
      }}
    >
      {/* ── TOPBAR RESPONSIVA CON FEEL NATIVO ── */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 16,
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div
                style={{
                  background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                  padding: '6px 10px',
                  borderRadius: 8,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Truck size={20} color="#fff" />
              </div>
              <h1 style={{ fontSize: isMobile ? '1.25rem' : '1.5rem', fontWeight: 800, margin: 0, color: '#f8fafc' }}>
                Reabastecimiento Logístico
              </h1>
            </div>
            <p style={{ margin: '3px 0 0', fontSize: '0.82rem', color: '#94a3b8' }}>
              Punto de Reorden (ROP), lead time de CND (7d) y Kola Real (3.5d) con pedidos WhatsApp
            </p>
          </div>
        </div>

        {/* Botones de acción superior */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, width: isMobile ? '100%' : 'auto' }}>
          <button
            type="button"
            onClick={() => setMostrarConfigLeadTime(true)}
            style={{
              flex: isMobile ? 1 : 'none',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              background: '#1e293b',
              border: '1px solid #334155',
              color: '#cbd5e1',
              padding: '9px 14px',
              borderRadius: 10,
              fontSize: '0.84rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <Settings2 size={16} />
            <span>Frecuencias & Rutas</span>
          </button>

          <button
            type="button"
            onClick={() => handleGenerarWhatsApp()}
            style={{
              flex: isMobile ? 1 : 'none',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
              border: 'none',
              color: '#fff',
              padding: '9px 16px',
              borderRadius: 10,
              fontSize: '0.84rem',
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(16,185,129,0.3)',
            }}
          >
            <Send size={16} />
            <span>Pedir WhatsApp</span>
          </button>
        </div>
      </div>

      {/* ── KPI METRICS CARDS (EXPERTO EN LOGÍSTICA) ── */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)',
          gap: 10,
          marginBottom: 16,
        }}
      >
        {/* Card 1: Quiebre Crítico */}
        <div
          onClick={() => setFiltroEstado('critico')}
          style={{
            background: kpis.totalCriticos > 0 ? 'rgba(239, 68, 68, 0.1)' : '#131b2e',
            border: kpis.totalCriticos > 0 ? '1px solid rgba(239, 68, 68, 0.4)' : '1px solid #222f49',
            borderRadius: 12,
            padding: '12px 14px',
            cursor: 'pointer',
            transition: 'all 0.15s ease',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
            <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#f87171', textTransform: 'uppercase' }}>
              Quiebre Crítico
            </span>
            <AlertTriangle size={16} color="#ef4444" />
          </div>
          <div style={{ fontSize: isMobile ? '1.4rem' : '1.75rem', fontWeight: 900, color: '#fecaca' }}>
            {kpis.totalCriticos} <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#94a3b8' }}>SKUs</span>
          </div>
          <p style={{ margin: '2px 0 0', fontSize: '0.72rem', color: '#94a3b8' }}>
            Bajo Stock de Seguridad (Pérdida de venta inminente)
          </p>
        </div>

        {/* Card 2: Pedido Requerido (ROP) */}
        <div
          onClick={() => setFiltroEstado('reorden')}
          style={{
            background: kpis.totalReorden > 0 ? 'rgba(245, 158, 11, 0.1)' : '#131b2e',
            border: kpis.totalReorden > 0 ? '1px solid rgba(245, 158, 11, 0.4)' : '1px solid #222f49',
            borderRadius: 12,
            padding: '12px 14px',
            cursor: 'pointer',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
            <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#fbbf24', textTransform: 'uppercase' }}>
              Alcanzaron ROP
            </span>
            <RefreshCw size={16} color="#f59e0b" />
          </div>
          <div style={{ fontSize: isMobile ? '1.4rem' : '1.75rem', fontWeight: 900, color: '#fef3c7' }}>
            {kpis.totalReorden} <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#94a3b8' }}>SKUs</span>
          </div>
          <p style={{ margin: '2px 0 0', fontSize: '0.72rem', color: '#94a3b8' }}>
            Pedir antes de que llegue el camión repartidor
          </p>
        </div>

        {/* Card 3: Inversión Requerida */}
        <div
          style={{
            background: '#131b2e',
            border: '1px solid #222f49',
            borderRadius: 12,
            padding: '12px 14px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
            <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#38bdf8', textTransform: 'uppercase' }}>
              Inversión Reabasto
            </span>
            <DollarSign size={16} color="#38bdf8" />
          </div>
          <div style={{ fontSize: isMobile ? '1.15rem' : '1.5rem', fontWeight: 900, color: '#e0f2fe' }}>
            RD$ {kpis.inversionEstimada.toLocaleString('es-DO', { maximumFractionDigits: 0 })}
          </div>
          <p style={{ margin: '2px 0 0', fontSize: '0.72rem', color: '#94a3b8' }}>
            Capital para llenar hasta Stock Máximo
          </p>
        </div>

        {/* Card 4: Proveedores a contactar */}
        <div
          style={{
            background: '#131b2e',
            border: '1px solid #222f49',
            borderRadius: 12,
            padding: '12px 14px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
            <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#a78bfa', textTransform: 'uppercase' }}>
              Rutas y Proveedores
            </span>
            <Calendar size={16} color="#a78bfa" />
          </div>
          <div style={{ fontSize: isMobile ? '1.4rem' : '1.75rem', fontWeight: 900, color: '#ede9fe' }}>
            {kpis.proveedoresConPedido}{' '}
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#94a3b8' }}>Distribuidores</span>
          </div>
          <p style={{ margin: '2px 0 0', fontSize: '0.72rem', color: '#94a3b8' }}>
            Camiones programados para esta semana
          </p>
        </div>
      </div>

      {/* ── BARRA DE BÚSQUEDA Y FILTROS ── */}
      <div
        style={{
          display: 'flex',
          flexDirection: isMobile ? 'column' : 'row',
          gap: 10,
          background: '#131b2e',
          border: '1px solid #222f49',
          borderRadius: 12,
          padding: '12px',
          marginBottom: 16,
        }}
      >
        {/* Buscador */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            background: '#0a0f1d',
            border: '1px solid #293754',
            borderRadius: 8,
            padding: '6px 12px',
            flex: 1,
          }}
        >
          <Search size={16} color="#64748b" />
          <input
            type="text"
            placeholder="Buscar por nombre, código de barras o categoría..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{
              background: 'transparent',
              border: 'none',
              outline: 'none',
              color: '#fff',
              fontSize: '0.85rem',
              width: '100%',
            }}
          />
        </div>

        {/* Filtro por Proveedor */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <select
            value={filtroProveedor}
            onChange={(e) => setFiltroProveedor(e.target.value)}
            style={{
              background: '#0a0f1d',
              border: '1px solid #293754',
              borderRadius: 8,
              color: '#f8fafc',
              padding: '8px 12px',
              fontSize: '0.82rem',
              outline: 'none',
              cursor: 'pointer',
              flex: isMobile ? 1 : 'none',
            }}
          >
            <option value="todos">🚚 Todos los Proveedores</option>
            <option value="Cervecería Nacional">🍺 Cervecería Nacional (1x sem, 7d)</option>
            <option value="Kola Real / San Miguel">🥤 Kola Real / ISM (2x sem, 3.5d)</option>
            <option value="Mercasid / Induveca">🧈 Mercasid / Induveca (4d)</option>
            <option value="Pasteurizadora Rica">🥛 Pasteurizadora Rica (3d)</option>
            <option value="Distribuidor General / Otros">📦 Distribuidor General</option>
          </select>

          {/* Filtro por Estado */}
          <div style={{ display: 'inline-flex', background: '#0a0f1d', padding: 2, borderRadius: 8, border: '1px solid #293754' }}>
            <button
              type="button"
              onClick={() => setFiltroEstado('reorden')}
              style={{
                background: filtroEstado === 'reorden' ? '#2563eb' : 'transparent',
                color: filtroEstado === 'reorden' ? '#fff' : '#94a3b8',
                border: 'none',
                borderRadius: 6,
                padding: '6px 10px',
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Pedir Ya ({itemsReorden.filter((i) => i.estado === 'critico' || i.estado === 'reorden').length})
            </button>
            <button
              type="button"
              onClick={() => setFiltroEstado('critico')}
              style={{
                background: filtroEstado === 'critico' ? '#ef4444' : 'transparent',
                color: filtroEstado === 'critico' ? '#fff' : '#94a3b8',
                border: 'none',
                borderRadius: 6,
                padding: '6px 10px',
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Críticos ({itemsReorden.filter((i) => i.estado === 'critico').length})
            </button>
            <button
              type="button"
              onClick={() => setFiltroEstado('todos')}
              style={{
                background: filtroEstado === 'todos' ? '#334155' : 'transparent',
                color: filtroEstado === 'todos' ? '#fff' : '#94a3b8',
                border: 'none',
                borderRadius: 6,
                padding: '6px 10px',
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Todos ({itemsReorden.length})
            </button>
          </div>
        </div>
      </div>

      {/* ── LISTADO DE PRODUCTOS Y PEDIDO SUGERIDO (CARDS NATIVAS MÓVILES) ── */}
      {itemsFiltrados.length === 0 ? (
        <div
          style={{
            background: '#131b2e',
            border: '1px solid #222f49',
            borderRadius: 14,
            padding: '40px 20px',
            textAlign: 'center',
          }}
        >
          <CheckCircle2 size={44} color="#10b981" style={{ margin: '0 auto 12px' }} />
          <h3 style={{ margin: '0 0 6px', fontSize: '1.1rem', color: '#fff' }}>¡Inventario en Niveles Óptimos!</h3>
          <p style={{ margin: '0 auto', fontSize: '0.84rem', color: '#94a3b8', maxWidth: 420 }}>
            No hay productos que requieran pedido bajo el filtro seleccionado. El stock actual cubre holgadamente el Lead
            Time de tus proveedores.
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {paginatedItems.map((item) => {
            const p = item.producto;
            const stockActual = Number(p.stock) || 0;
            const rop = item.rop;
            const stockMax = p.stock_maximo || Math.max(rop * 2, 30);
            const porcentajeStock = Math.min(100, Math.round((stockActual / stockMax) * 100));

            return (
              <div
                key={p.id}
                style={{
                  background: item.estado === 'critico' ? 'rgba(239,68,68,0.04)' : '#121929',
                  border:
                    item.estado === 'critico'
                      ? '1px solid rgba(239,68,68,0.35)'
                      : item.estado === 'reorden'
                      ? '1px solid rgba(245,158,11,0.35)'
                      : '1px solid #202b42',
                  borderRadius: 14,
                  padding: isMobile ? '12px' : '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                  boxSizing: 'border-box',
                }}
              >
                {/* Fila Superior: Info Producto & Estado */}
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                    <img
                      src={p.imagen || '/assets/products/caja-placeholder.svg'}
                      alt={p.nombre}
                      loading="lazy"
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = '/assets/products/caja-placeholder.svg';
                      }}
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 10,
                        objectFit: 'contain',
                        background: '#ffffff',
                        padding: 2,
                        flexShrink: 0,
                      }}
                    />
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '0.94rem', fontWeight: 700, color: '#f8fafc' }}>{p.nombre}</span>
                        {p.marca && (
                          <span
                            style={{
                              fontSize: '0.68rem',
                              background: '#1e293b',
                              color: '#94a3b8',
                              padding: '2px 6px',
                              borderRadius: 4,
                            }}
                          >
                            {p.marca}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: 2 }}>
                        {p.categoria || 'General'} • {item.proveedorNombre} ({item.frecuenciaVisitas})
                      </div>
                    </div>
                  </div>

                  {/* Badge de Estado Logístico */}
                  <div>
                    {item.estado === 'critico' && (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          background: 'rgba(239, 68, 68, 0.2)',
                          color: '#f87171',
                          border: '1px solid rgba(239, 68, 68, 0.4)',
                          padding: '3px 8px',
                          borderRadius: 6,
                          fontSize: '0.72rem',
                          fontWeight: 800,
                          textTransform: 'uppercase',
                        }}
                      >
                        <AlertTriangle size={12} />
                        ¡Crítico!
                      </span>
                    )}
                    {item.estado === 'reorden' && (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          background: 'rgba(245, 158, 11, 0.2)',
                          color: '#fbbf24',
                          border: '1px solid rgba(245, 158, 11, 0.4)',
                          padding: '3px 8px',
                          borderRadius: 6,
                          fontSize: '0.72rem',
                          fontWeight: 800,
                          textTransform: 'uppercase',
                        }}
                      >
                        <RefreshCw size={12} />
                        Pedir Ya
                      </span>
                    )}
                    {item.estado === 'optimo' && (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          background: 'rgba(16, 185, 129, 0.15)',
                          color: '#34d399',
                          border: '1px solid rgba(16, 185, 129, 0.3)',
                          padding: '3px 8px',
                          borderRadius: 6,
                          fontSize: '0.72rem',
                          fontWeight: 700,
                        }}
                      >
                        <CheckCircle2 size={12} />
                        Óptimo
                      </span>
                    )}
                    {item.estado === 'exceso' && (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          background: 'rgba(56, 189, 248, 0.15)',
                          color: '#38bdf8',
                          border: '1px solid rgba(56, 189, 248, 0.3)',
                          padding: '3px 8px',
                          borderRadius: 6,
                          fontSize: '0.72rem',
                          fontWeight: 700,
                        }}
                      >
                        Sobre-stock
                      </span>
                    )}
                  </div>
                </div>

                {/* Métricas Logísticas Clave */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)',
                    gap: 8,
                    background: '#0a0f1d',
                    padding: '8px 12px',
                    borderRadius: 10,
                    border: '1px solid #1c273d',
                  }}
                >
                  <div>
                    <span style={{ fontSize: '0.68rem', color: '#64748b', display: 'block' }}>Stock en Almacén</span>
                    <span
                      style={{
                        fontSize: '0.9rem',
                        fontWeight: 800,
                        color: item.estado === 'critico' ? '#ef4444' : item.estado === 'reorden' ? '#f59e0b' : '#34d399',
                      }}
                    >
                      {stockActual} {p.unidad_medida || 'uds'}
                    </span>
                  </div>

                  <div>
                    <span style={{ fontSize: '0.68rem', color: '#64748b', display: 'block' }}>Punto Reorden (ROP)</span>
                    <span style={{ fontSize: '0.9rem', fontWeight: 700, color: '#f8fafc' }}>
                      {item.rop} {p.unidad_medida || 'uds'}
                    </span>
                  </div>

                  <div>
                    <span style={{ fontSize: '0.68rem', color: '#64748b', display: 'block' }}>Venta Diaria / Cobertura</span>
                    <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#cbd5e1' }}>
                      {item.demandaDiaria}/día ({item.diasCobertura}d rest.)
                    </span>
                  </div>

                  <div>
                    <span style={{ fontSize: '0.68rem', color: '#64748b', display: 'block' }}>Lead Time Camión</span>
                    <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#cbd5e1' }}>
                      {item.leadTimeDias} días
                    </span>
                  </div>
                </div>

                {/* Barra Visual de Nivel de Stock */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', color: '#64748b' }}>
                    <span>0 uds</span>
                    <span style={{ color: '#f59e0b' }}>ROP: {item.rop} uds</span>
                    <span>Máx: {stockMax} uds</span>
                  </div>
                  <div
                    style={{
                      height: 6,
                      width: '100%',
                      background: '#1e293b',
                      borderRadius: 999,
                      overflow: 'hidden',
                      position: 'relative',
                    }}
                  >
                    <div
                      style={{
                        height: '100%',
                        width: `${porcentajeStock}%`,
                        background:
                          item.estado === 'critico'
                            ? '#ef4444'
                            : item.estado === 'reorden'
                            ? '#f59e0b'
                            : '#10b981',
                        borderRadius: 999,
                        transition: 'width 0.3s ease',
                      }}
                    />
                  </div>
                </div>

                {/* Fila Inferior: Ajuste de Pedido & Costo */}
                <div
                  style={{
                    display: 'flex',
                    flexDirection: isMobile ? 'column' : 'row',
                    alignItems: isMobile ? 'stretch' : 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    paddingTop: 8,
                    borderTop: '1px solid #1c273d',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <span style={{ fontSize: '0.82rem', color: '#94a3b8' }}>Pedir a Distribuidor:</span>
                    <div
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        background: '#0a0f1d',
                        border: '1px solid #293754',
                        borderRadius: 8,
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => handleModificarCantidad(p.id, -1)}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: '#fff',
                          padding: '6px 10px',
                          cursor: 'pointer',
                        }}
                      >
                        <Minus size={14} />
                      </button>
                      <input
                        type="number"
                        min="0"
                        value={item.cantidadAjustada}
                        onChange={(e) => handleInputCantidad(p.id, e.target.value)}
                        style={{
                          width: 45,
                          background: 'transparent',
                          border: 'none',
                          color: '#fff',
                          textAlign: 'center',
                          fontSize: '0.88rem',
                          fontWeight: 700,
                          outline: 'none',
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => handleModificarCantidad(p.id, 1)}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: '#fff',
                          padding: '6px 10px',
                          cursor: 'pointer',
                        }}
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                    <div>
                      <span style={{ fontSize: '0.72rem', color: '#64748b', display: 'block' }}>Costo Estimado</span>
                      <span style={{ fontSize: '0.94rem', fontWeight: 800, color: '#38bdf8' }}>
                        RD$ {item.costoTotalPedido.toLocaleString('es-DO', { minimumFractionDigits: 2 })}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleGenerarWhatsApp(item.proveedorNombre)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        background: '#065f46',
                        color: '#6ee7b7',
                        border: '1px solid #047857',
                        padding: '6px 12px',
                        borderRadius: 8,
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      <Send size={13} />
                      <span>Pedir {item.proveedorNombre.split(' ')[0]}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
          {itemsFiltrados.length > REAB_PAGE_SIZE && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                padding: '12px 14px',
                background: '#131b2e',
                border: '1px solid #222f49',
                borderRadius: 12,
                flexWrap: 'wrap',
              }}
            >
              <span style={{ fontSize: '0.8rem', color: '#94a3b8', fontWeight: 600 }}>
                Mostrando {(safeReabPage - 1) * REAB_PAGE_SIZE + 1}–{Math.min(safeReabPage * REAB_PAGE_SIZE, itemsFiltrados.length)} de {itemsFiltrados.length} productos
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button
                  type="button"
                  disabled={safeReabPage <= 1}
                  onClick={() => setReabPage((p) => Math.max(1, p - 1))}
                  style={{
                    background: '#1e293b',
                    border: '1px solid #334155',
                    color: '#f8fafc',
                    padding: '6px 12px',
                    borderRadius: 8,
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    cursor: safeReabPage <= 1 ? 'not-allowed' : 'pointer',
                    opacity: safeReabPage <= 1 ? 0.5 : 1,
                  }}
                >
                  ← Anterior
                </button>
                <span style={{ fontSize: '0.8rem', color: '#e2e8f0', fontWeight: 700 }}>
                  Página {safeReabPage} / {totalReabPages}
                </span>
                <button
                  type="button"
                  disabled={safeReabPage >= totalReabPages}
                  onClick={() => setReabPage((p) => Math.min(totalReabPages, p + 1))}
                  style={{
                    background: '#1e293b',
                    border: '1px solid #334155',
                    color: '#f8fafc',
                    padding: '6px 12px',
                    borderRadius: 8,
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    cursor: safeReabPage >= totalReabPages ? 'not-allowed' : 'pointer',
                    opacity: safeReabPage >= totalReabPages ? 0.5 : 1,
                  }}
                >
                  Siguiente →
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── BARRA INFERIOR FLOTANTE (ESTILO NATIVO MÓVIL) ── */}
      <div
        style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          background: 'rgba(10, 15, 29, 0.95)',
          backdropFilter: 'blur(10px)',
          borderTop: '1px solid #1e293b',
          padding: '10px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          zIndex: 40,
          boxShadow: '0 -4px 20px rgba(0,0,0,0.5)',
        }}
      >
        <div>
          <span style={{ fontSize: '0.72rem', color: '#94a3b8', display: 'block' }}>Total Pedido Sugerido</span>
          <span style={{ fontSize: isMobile ? '1.05rem' : '1.25rem', fontWeight: 900, color: '#38bdf8' }}>
            RD${' '}
            {itemsFiltrados
              .reduce((acc, curr) => acc + curr.costoTotalPedido, 0)
              .toLocaleString('es-DO', { minimumFractionDigits: 2 })}
          </span>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            onClick={handleCopiarPortapapeles}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              background: '#1e293b',
              border: '1px solid #334155',
              color: '#cbd5e1',
              padding: '10px 14px',
              borderRadius: 10,
              fontSize: '0.84rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <Copy size={16} />
            {!isMobile && <span>Copiar Lista</span>}
          </button>

          <button
            type="button"
            onClick={() => setMostrarModalRecepcion(true)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
              border: 'none',
              color: '#fff',
              padding: '10px 16px',
              borderRadius: 10,
              fontSize: '0.84rem',
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(2,132,199,0.3)',
            }}
          >
            <Package size={16} />
            <span>Recibir Camión</span>
          </button>
        </div>
      </div>

      {/* ── MODAL: RECEPCIÓN DE MERCANCÍA (PUT-AWAY A BODEGA) ── */}
      {mostrarModalRecepcion && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.75)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 60,
            padding: 16,
          }}
        >
          <div
            style={{
              background: '#111827',
              border: '1px solid #283548',
              borderRadius: 16,
              width: '100%',
              maxWidth: 480,
              padding: 20,
              display: 'flex',
              flexDirection: 'column',
              gap: 16,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Package size={22} color="#38bdf8" />
                <h3 style={{ margin: 0, fontSize: '1.15rem', color: '#fff' }}>Dar Entrada a Almacén</h3>
              </div>
              <button
                type="button"
                onClick={() => setMostrarModalRecepcion(false)}
                style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            <p style={{ margin: 0, fontSize: '0.85rem', color: '#94a3b8' }}>
              ¿El camión del proveedor acaba de descargar la mercancía? Al confirmar, las siguientes unidades se sumarán
              automáticamente al stock activo de Colmapp:
            </p>

            <div
              style={{
                maxHeight: 220,
                overflowY: 'auto',
                background: '#090d16',
                border: '1px solid #1e293b',
                borderRadius: 10,
                padding: '8px 12px',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              {itemsFiltrados
                .filter((i) => i.cantidadAjustada > 0)
                .map((it) => (
                  <div
                    key={it.producto.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: '0.82rem',
                    }}
                  >
                    <span style={{ color: '#e2e8f0' }}>{it.producto.nombre}</span>
                    <span style={{ fontWeight: 800, color: '#34d399' }}>+{it.cantidadAjustada} uds</span>
                  </div>
                ))}
            </div>

            <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
              <button
                type="button"
                onClick={() => setMostrarModalRecepcion(false)}
                style={{
                  flex: 1,
                  background: '#1e293b',
                  border: '1px solid #334155',
                  color: '#94a3b8',
                  padding: '10px',
                  borderRadius: 8,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleRecibirMercancia}
                style={{
                  flex: 1,
                  background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                  border: 'none',
                  color: '#fff',
                  padding: '10px',
                  borderRadius: 8,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Confirmar e Ingresar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: CONFIGURACIÓN DE LEAD TIMES & FRECUENCIAS ── */}
      {mostrarConfigLeadTime && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.75)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 60,
            padding: 16,
          }}
        >
          <div
            style={{
              background: '#111827',
              border: '1px solid #283548',
              borderRadius: 16,
              width: '100%',
              maxWidth: 520,
              padding: 20,
              display: 'flex',
              flexDirection: 'column',
              gap: 16,
              maxHeight: '90vh',
              overflowY: 'auto',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Clock size={22} color="#38bdf8" />
                <h3 style={{ margin: 0, fontSize: '1.15rem', color: '#fff' }}>Frecuencias y Lead Times</h3>
              </div>
              <button
                type="button"
                onClick={() => setMostrarConfigLeadTime(false)}
                style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            <p style={{ margin: 0, fontSize: '0.82rem', color: '#94a3b8' }}>
              Ajusta cada cuánto pasa el camión repartidor para que la fórmula del Punto de Reorden (ROP) sea 100%
              exacta para tu colmado.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {/* CND */}
              <div style={{ background: '#0a0f1d', border: '1px solid #1e293b', borderRadius: 10, padding: 12 }}>
                <div style={{ fontWeight: 700, color: '#f8fafc', marginBottom: 4 }}>🍺 Cervecería Nacional Dominicana</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <div>
                    <label style={{ fontSize: '0.72rem', color: '#94a3b8' }}>Días de Lead Time:</label>
                    <input
                      type="number"
                      value={leadTimes.cerveceria.leadTimeDias}
                      onChange={(e) =>
                        setLeadTimes((prev) => ({
                          ...prev,
                          cerveceria: { ...prev.cerveceria, leadTimeDias: Number(e.target.value) },
                        }))
                      }
                      style={{
                        width: '100%',
                        background: '#1e293b',
                        border: '1px solid #334155',
                        color: '#fff',
                        padding: '6px 8px',
                        borderRadius: 6,
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.72rem', color: '#94a3b8' }}>Frecuencia de Camión:</label>
                    <input
                      type="text"
                      value={leadTimes.cerveceria.frecuenciaVisitas}
                      onChange={(e) =>
                        setLeadTimes((prev) => ({
                          ...prev,
                          cerveceria: { ...prev.cerveceria, frecuenciaVisitas: e.target.value },
                        }))
                      }
                      style={{
                        width: '100%',
                        background: '#1e293b',
                        border: '1px solid #334155',
                        color: '#fff',
                        padding: '6px 8px',
                        borderRadius: 6,
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Kola Real */}
              <div style={{ background: '#0a0f1d', border: '1px solid #1e293b', borderRadius: 10, padding: 12 }}>
                <div style={{ fontWeight: 700, color: '#f8fafc', marginBottom: 4 }}>🥤 Kola Real / Industrias San Miguel</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <div>
                    <label style={{ fontSize: '0.72rem', color: '#94a3b8' }}>Días de Lead Time:</label>
                    <input
                      type="number"
                      step="0.5"
                      value={leadTimes.kolareal.leadTimeDias}
                      onChange={(e) =>
                        setLeadTimes((prev) => ({
                          ...prev,
                          kolareal: { ...prev.kolareal, leadTimeDias: Number(e.target.value) },
                        }))
                      }
                      style={{
                        width: '100%',
                        background: '#1e293b',
                        border: '1px solid #334155',
                        color: '#fff',
                        padding: '6px 8px',
                        borderRadius: 6,
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.72rem', color: '#94a3b8' }}>Frecuencia de Camión:</label>
                    <input
                      type="text"
                      value={leadTimes.kolareal.frecuenciaVisitas}
                      onChange={(e) =>
                        setLeadTimes((prev) => ({
                          ...prev,
                          kolareal: { ...prev.kolareal, frecuenciaVisitas: e.target.value },
                        }))
                      }
                      style={{
                        width: '100%',
                        background: '#1e293b',
                        border: '1px solid #334155',
                        color: '#fff',
                        padding: '6px 8px',
                        borderRadius: 6,
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Mercasid */}
              <div style={{ background: '#0a0f1d', border: '1px solid #1e293b', borderRadius: 10, padding: 12 }}>
                <div style={{ fontWeight: 700, color: '#f8fafc', marginBottom: 4 }}>🧈 Mercasid / Induveca</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <div>
                    <label style={{ fontSize: '0.72rem', color: '#94a3b8' }}>Días de Lead Time:</label>
                    <input
                      type="number"
                      value={leadTimes.mercasid.leadTimeDias}
                      onChange={(e) =>
                        setLeadTimes((prev) => ({
                          ...prev,
                          mercasid: { ...prev.mercasid, leadTimeDias: Number(e.target.value) },
                        }))
                      }
                      style={{
                        width: '100%',
                        background: '#1e293b',
                        border: '1px solid #334155',
                        color: '#fff',
                        padding: '6px 8px',
                        borderRadius: 6,
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.72rem', color: '#94a3b8' }}>Frecuencia:</label>
                    <input
                      type="text"
                      value={leadTimes.mercasid.frecuenciaVisitas}
                      onChange={(e) =>
                        setLeadTimes((prev) => ({
                          ...prev,
                          mercasid: { ...prev.mercasid, frecuenciaVisitas: e.target.value },
                        }))
                      }
                      style={{
                        width: '100%',
                        background: '#1e293b',
                        border: '1px solid #334155',
                        color: '#fff',
                        padding: '6px 8px',
                        borderRadius: 6,
                        boxSizing: 'border-box',
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
              <button
                type="button"
                onClick={() => setMostrarConfigLeadTime(false)}
                style={{
                  flex: 1,
                  background: '#1e293b',
                  border: '1px solid #334155',
                  color: '#94a3b8',
                  padding: '10px',
                  borderRadius: 8,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => handleGuardarLeadTimes(leadTimes)}
                style={{
                  flex: 1,
                  background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                  border: 'none',
                  color: '#fff',
                  padding: '10px',
                  borderRadius: 8,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Guardar Frecuencias
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
