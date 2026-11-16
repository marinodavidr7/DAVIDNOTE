import React, { useState, useMemo, useEffect, useRef } from 'react';
import { normalizarUrlImagen } from '../../utils/imageUtils.ts';
import {
  Boxes,
  Plus,
  Trash2,
  Edit2,
  Search,
  Sparkles,
  CheckCircle2,
  Tag,
  DollarSign,
  TrendingDown,
  ShoppingBag,
  Percent,
  X,
  Check,
  Package,
  Layers,
  ArrowRight,
  ShieldAlert,
  AlertTriangle,
  RotateCcw
} from 'lucide-react';
import { ErpProducto, ErpCategoriaConfig } from './ProductFormModal';

export interface ComboItemComponente {
  productoId: number;
  productoNombre: string;
  cantidad: number;
  precioUnitario: number;
  costoUnitario: number;
  unidadMedida?: string;
  orden?: number;
}

export interface ErpCombo {
  id: string | number;
  codigo: string;
  nombre: string;
  descripcion?: string;
  imagen?: string;
  categoria?: string;
  categoria_id?: string | number;
  items: ComboItemComponente[];
  precioRegular: number; // Suma de precios individuales (precio_regular)
  precioCombo: number; // Precio final del kit (precio_total)
  ahorroMonto: number; // precioRegular - precioCombo
  ahorroPorcentaje: number; // % de descuento
  costoTotal: number; // Suma de costos de componentes
  activo: boolean; // estado === 'Activo'
  stockMinimo?: number;
  stockMaximo?: number;
  usarLimiteStock?: boolean; // Si se limita la venta a un número específico de kits (ej. solo 10 kits)
  limiteStock?: number; // Cantidad máxima total asignada a la promoción
  stockDisponible?: number; // Kits restantes disponibles para venta
  creadoEn: string;
}

const DEFAULT_COMBOS: ErpCombo[] = [
  {
    id: 'combo-1',
    codigo: 'KIT-001',
    nombre: 'Combo Cervecero Fin de Semana',
    descripcion: '3 Cervezas Presidente Jumbo + 1 Funda de Hielo',
    categoria: 'Alimentos y Bebidas',
    usarLimiteStock: true,
    limiteStock: 10,
    stockDisponible: 10,
    items: [
      {
        productoId: 1,
        productoNombre: 'Cerveza Presidente Jumbo',
        cantidad: 3,
        precioUnitario: 150,
        costoUnitario: 115,
        unidadMedida: 'Botella',
        orden: 0,
      },
      {
        productoId: 10,
        productoNombre: 'Funda de Hielo 5lb',
        cantidad: 1,
        precioUnitario: 60,
        costoUnitario: 30,
        unidadMedida: 'Funda',
        orden: 1,
      },
    ],
    precioRegular: 510,
    precioCombo: 460,
    ahorroMonto: 50,
    ahorroPorcentaje: 9.8,
    costoTotal: 375,
    activo: true,
    creadoEn: '2026-10-31',
  },
  {
    id: 'combo-2',
    codigo: 'KIT-002',
    nombre: 'Pack Desayuno Dominicano',
    descripcion: '1 Pan de Agua + 1/2 lb Queso Geo + 1 Malta Morena',
    categoria: 'Abarrotes y Colmado',
    items: [
      {
        productoId: 2,
        productoNombre: 'Pan de Agua / Sobao',
        cantidad: 1,
        precioUnitario: 35,
        costoUnitario: 22,
        unidadMedida: 'Unidad',
        orden: 0,
      },
      {
        productoId: 3,
        productoNombre: 'Queso Geo Holandés (1/2 lb)',
        cantidad: 1,
        precioUnitario: 140,
        costoUnitario: 100,
        unidadMedida: 'Libra',
        orden: 1,
      },
      {
        productoId: 4,
        productoNombre: 'Malta Morena 12oz',
        cantidad: 1,
        precioUnitario: 45,
        costoUnitario: 32,
        unidadMedida: 'Botella',
        orden: 2,
      },
    ],
    precioRegular: 220,
    precioCombo: 195,
    ahorroMonto: 25,
    ahorroPorcentaje: 11.4,
    costoTotal: 154,
    activo: true,
    usarLimiteStock: true,
    limiteStock: 10,
    stockDisponible: 10,
    creadoEn: '2026-10-31',
  },
];

interface CombosManagerViewProps {
  products: ErpProducto[];
  categorias?: ErpCategoriaConfig[];
  onOpenMobileMenu?: () => void;
  showToast: (titulo: string, msj?: string, tipo?: 'success' | 'error' | 'info' | 'warning') => void;
}

export const CombosManagerView: React.FC<CombosManagerViewProps> = ({
  products,
  categorias = [],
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

  // Estado de Combos con persistencia segura en localStorage
  const [combos, setCombos] = useState<ErpCombo[]>(() => {
    try {
      const saved = localStorage.getItem('mdr_combos_catalogo');
      if (saved) return JSON.parse(saved);
    } catch {}
    return DEFAULT_COMBOS;
  });

  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingComboId, setEditingComboId] = useState<string | number | null>(null);

  // Modal para Validar Stock de Kit
  const [validarStockModal, setValidarStockModal] = useState<ErpCombo | null>(null);

  // Modal nativo para Recargar Cupo de Kits
  const [recargarModalCombo, setRecargarModalCombo] = useState<ErpCombo | null>(null);
  const [cantidadARecargar, setCantidadARecargar] = useState<number>(10);

  // Formulario de Combo (Fiel a ERP_MDRPOST: kf_nombre, kf_codigo, kf_descripcion, etc.)
  const [nombre, setNombre] = useState('');
  const [codigo, setCodigo] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [categoria, setCategoria] = useState('');
  const [imagen, setImagen] = useState('');
  const [uploadingImg, setUploadingImg] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [precioCombo, setPrecioCombo] = useState<number>(0);
  const [stockMinimo, setStockMinimo] = useState<number>(0);
  const [stockMaximo, setStockMaximo] = useState<number>(0);
  const [usarLimiteStock, setUsarLimiteStock] = useState(true);
  const [limiteStock, setLimiteStock] = useState<number>(10);
  const [stockDisponible, setStockDisponible] = useState<number>(10);
  const [activo, setActivo] = useState(true);
  const [items, setItems] = useState<ComboItemComponente[]>([]);

  // Recargar cupo de kits (por ejemplo: poner 10 más cuando se acaben)
  const handleRecargarKits = (comboId: string | number, cantidadAgregar: number) => {
    setCombos((prev) =>
      prev.map((c) => {
        if (c.id === comboId) {
          const currentDisp = c.stockDisponible ?? 0;
          const currentLimit = c.limiteStock ?? 0;
          const newDisp = Math.max(0, currentDisp + cantidadAgregar);
          const newLimit = Math.max(newDisp, currentLimit + cantidadAgregar);
          showToast(
            'Cupo Actualizado',
            `Se agregaron +${cantidadAgregar} kits a "${c.nombre}". Disponibles ahora: ${newDisp} kits`,
            'success'
          );
          return {
            ...c,
            usarLimiteStock: true,
            stockDisponible: newDisp,
            limiteStock: newLimit,
          };
        }
        return c;
      })
    );
  };

  // Búsqueda interactiva de productos para componentes (con autocompletado flotante)
  const [productQuery, setProductQuery] = useState('');
  const [searchResultsOpen, setSearchResultsOpen] = useState(false);
  const searchWrapperRef = useRef<HTMLDivElement>(null);

  // Subir imagen desde dispositivo o cámara
  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingImg(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      if (dataUrl) {
        setImagen(dataUrl);
      }
    } catch {
      showToast('Error', 'No se pudo procesar la imagen', 'error');
    } finally {
      setUploadingImg(false);
    }
  };

  // Guardar en localStorage y notificar al POS
  useEffect(() => {
    try {
      localStorage.setItem('mdr_combos_catalogo', JSON.stringify(combos));
      window.dispatchEvent(new Event('mdr_combos_updated'));
    } catch {}
  }, [combos]);

  // Cerrar dropdown al hacer clic fuera
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchWrapperRef.current && !searchWrapperRef.current.contains(e.target as Node)) {
        setSearchResultsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Cálculos automáticos en tiempo real del combo
  const { precioRegularTotal, costoTotal, ahorroMonto, ahorroPorcentaje } = useMemo(() => {
    let regular = 0;
    let costo = 0;
    items.forEach((it) => {
      regular += (it.precioUnitario || 0) * (it.cantidad || 1);
      costo += (it.costoUnitario || 0) * (it.cantidad || 1);
    });

    const ahorro = Math.max(0, regular - precioCombo);
    const porcentaje = regular > 0 ? (ahorro / regular) * 100 : 0;

    return {
      precioRegularTotal: regular,
      costoTotal: costo,
      ahorroMonto: ahorro,
      ahorroPorcentaje: Math.round(porcentaje * 10) / 10,
    };
  }, [items, precioCombo]);

  // Cálculo de stock disponible dinámico para un combo según sus componentes y su cupo/límite asignado
  const getComboAvailableStock = (combo: ErpCombo): number => {
    if (!combo.items || combo.items.length === 0) return 0;
    let minPossible = Infinity;
    for (const it of combo.items) {
      const prod = products.find((p) => p.id === it.productoId);
      const stock = prod ? Number(prod.stock || 0) : 0;
      const cant = Number(it.cantidad || 1);
      if (cant <= 0) continue;
      const possible = Math.floor(stock / cant);
      if (possible < minPossible) {
        minPossible = possible;
      }
    }
    const stockComponentes = minPossible === Infinity ? 0 : Math.max(0, minPossible);
    // Si tiene activado un límite o cupo de kits para la venta
    if (combo.usarLimiteStock && combo.stockDisponible !== undefined) {
      return Math.min(stockComponentes, Math.max(0, combo.stockDisponible));
    }
    return stockComponentes;
  };

  // KPIs
  const kpis = useMemo(() => {
    const total = combos.length;
    const activosCount = combos.filter((c) => c.activo).length;
    let sumDescuentos = 0;
    combos.forEach((c) => {
      sumDescuentos += c.ahorroPorcentaje;
    });
    const avgDescuento = total > 0 ? Math.round((sumDescuentos / total) * 10) / 10 : 0;

    return { total, activosCount, avgDescuento };
  }, [combos]);

  // Combos filtrados
  const filteredCombos = useMemo(() => {
    if (!search.trim()) return combos;
    const q = search.toLowerCase();
    return combos.filter(
      (c) =>
        c.nombre.toLowerCase().includes(q) ||
        c.codigo.toLowerCase().includes(q) ||
        (c.descripcion && c.descripcion.toLowerCase().includes(q)) ||
        (c.categoria && c.categoria.toLowerCase().includes(q))
    );
  }, [combos, search]);

  // Resultados de búsqueda predictiva de productos (estilo ERP_MDRPOST searchKitProduct)
  const matchedProducts = useMemo(() => {
    if (!productQuery.trim()) return [];
    const q = productQuery.toLowerCase();
    return products
      .filter((p) => p.nombre.toLowerCase().includes(q) || (p.codigo_barras && p.codigo_barras.toLowerCase().includes(q)))
      .slice(0, 8);
  }, [products, productQuery]);

  // Abrir modal para crear combo
  const handleOpenNuevoCombo = () => {
    setEditingComboId(null);
    setNombre('');
    setCodigo(`KIT-${String(Math.floor(100 + Math.random() * 900))}`);
    setDescripcion('');
    setCategoria(categorias[0]?.nombre || 'General');
    setImagen('');
    setPrecioCombo(0);
    setStockMinimo(0);
    setStockMaximo(0);
    setUsarLimiteStock(true);
    setLimiteStock(10);
    setStockDisponible(10);
    setActivo(true);
    setItems([]);
    setProductQuery('');
    setSearchResultsOpen(false);
    setModalOpen(true);
  };

  // Abrir modal para editar combo existente
  const handleOpenEditarCombo = (combo: ErpCombo) => {
    setEditingComboId(combo.id);
    setNombre(combo.nombre);
    setCodigo(combo.codigo);
    setDescripcion(combo.descripcion || '');
    setCategoria(combo.categoria || 'General');
    setImagen(combo.imagen || '');
    setPrecioCombo(combo.precioCombo);
    setStockMinimo(combo.stockMinimo || 0);
    setStockMaximo(combo.stockMaximo || 0);
    setUsarLimiteStock(combo.usarLimiteStock ?? false);
    setLimiteStock(combo.limiteStock ?? 10);
    setStockDisponible(combo.stockDisponible ?? combo.limiteStock ?? 10);
    setActivo(combo.activo);
    setItems([...combo.items]);
    setProductQuery('');
    setSearchResultsOpen(false);
    setModalOpen(true);
  };

  // Agregar producto al kit (Fiel a ERP_MDRPOST addKitProduct)
  const handleAddProduct = (prod: ErpProducto) => {
    setItems((prev) => {
      const existing = prev.find((it) => it.productoId === prod.id);
      if (existing) {
        return prev.map((it) => (it.productoId === prod.id ? { ...it, cantidad: it.cantidad + 1 } : it));
      }
      return [
        ...prev,
        {
          productoId: prod.id,
          productoNombre: prod.nombre,
          cantidad: 1,
          precioUnitario: prod.precio || 0,
          costoUnitario: prod.costo || 0,
          unidadMedida: prod.unidad_medida || 'Unidad',
          orden: prev.length,
        },
      ];
    });

    setProductQuery('');
    setSearchResultsOpen(false);
  };

  // Modificar componente del kit (cantidad o precio unitario)
  const handleUpdateComponent = (index: number, field: 'cantidad' | 'precioUnitario', value: number) => {
    setItems((prev) => {
      const copy = [...prev];
      if (field === 'cantidad') {
        const cant = Math.max(1, value);
        copy[index] = { ...copy[index], cantidad: cant };
      } else if (field === 'precioUnitario') {
        copy[index] = { ...copy[index], precioUnitario: Math.max(0, value) };
      }
      return copy;
    });
  };

  // Quitar componente del kit
  const handleRemoveComponent = (index: number) => {
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  // Guardar kit (submitKitForm)
  const handleSaveCombo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombre.trim() || precioCombo <= 0) {
      showToast('Campos requeridos', 'Nombre y precio total son obligatorios', 'warning');
      return;
    }
    if (items.length === 0) {
      showToast('Kit vacío', 'Agrega al menos un producto componente al kit', 'warning');
      return;
    }

    const nuevoCombo: ErpCombo = {
      id: editingComboId || `combo-${Date.now()}`,
      codigo: codigo.trim() || `KIT-${Date.now().toString().slice(-4)}`,
      nombre: nombre.trim(),
      descripcion: descripcion.trim() || undefined,
      imagen: imagen.trim() || undefined,
      categoria: categoria || 'General',
      items,
      precioRegular: precioRegularTotal,
      precioCombo,
      ahorroMonto,
      ahorroPorcentaje,
      costoTotal,
      activo,
      stockMinimo,
      stockMaximo,
      usarLimiteStock,
      limiteStock: usarLimiteStock ? Math.max(0, Number(limiteStock || 0)) : undefined,
      stockDisponible: usarLimiteStock ? Math.max(0, Number(stockDisponible || 0)) : undefined,
      creadoEn: new Date().toISOString().slice(0, 10),
    };

    if (editingComboId) {
      setCombos((prev) => prev.map((c) => (c.id === editingComboId ? nuevoCombo : c)));
      showToast('Kit actualizado', nuevoCombo.nombre, 'success');
    } else {
      setCombos((prev) => [nuevoCombo, ...prev]);
      showToast('Kit creado con éxito', nuevoCombo.nombre, 'success');
    }

    setModalOpen(false);
  };

  // Eliminar kit
  const handleDeleteCombo = (id: string | number) => {
    const target = combos.find((c) => c.id === id);
    if (!target) return;
    if (window.confirm(`¿Seguro que deseas eliminar el kit "${target.nombre}"?`)) {
      setCombos((prev) => prev.filter((c) => c.id !== id));
      showToast('Kit eliminado', target.nombre, 'info');
    }
  };

  // Alternar estado activo / inactivo
  const handleToggleActivo = (id: string | number) => {
    setCombos((prev) =>
      prev.map((c) => {
        if (c.id === id) {
          const next = !c.activo;
          showToast(next ? 'Kit Activado en POS' : 'Kit Desactivado (oculto en POS)', c.nombre, 'info');
          return { ...c, activo: next };
        }
        return c;
      })
    );
  };

  return (
    <div className="tsx-page-wrap" style={{ width: '100%', boxSizing: 'border-box' }}>
      {/* Topbar Superior con Layout Responsivo */}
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
          {onOpenMobileMenu && (
            <button type="button" className="btn-modules-tsx" onClick={onOpenMobileMenu}>
              <span>☰</span>
              <span>Módulos</span>
            </button>
          )}
          <div className="inv-module-heading" style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <span className="inv-module-icon" style={{ fontSize: isMobile ? '1.35rem' : '1.5rem', flexShrink: 0 }}>🍱</span>
            <div style={{ minWidth: 0 }}>
              <h1
                className="inv-module-title"
                style={{
                  fontSize: isMobile ? '1.05rem' : '1.3rem',
                  lineHeight: 1.25,
                  margin: 0,
                  whiteSpace: isMobile ? 'normal' : 'nowrap',
                }}
              >
                Kits y Combos Promocionales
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
                Agrupación de productos con descuento y validación de stock en tiempo real
              </p>
            </div>
          </div>
        </div>

        <div
          className="inv-topbar-right"
          style={{
            display: 'flex',
            alignItems: 'center',
            width: isMobile ? '100%' : 'auto',
            flexShrink: 0,
          }}
        >
          <button
            type="button"
            onClick={handleOpenNuevoCombo}
            className="erp-btn-save-top"
            style={{
              width: isMobile ? '100%' : 'auto',
              flex: isMobile ? 1 : 'initial',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              background: 'linear-gradient(135deg, #10b981, #059669)',
              color: '#fff',
              border: 'none',
              borderRadius: 10,
              padding: isMobile ? '10px 14px' : '10px 18px',
              fontWeight: 800,
              fontSize: isMobile ? '0.84rem' : '0.88rem',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              boxShadow: '0 4px 12px rgba(16,185,129,0.35)',
              transition: 'all 0.15s',
            }}
          >
            <Plus size={18} />
            <span>Nuevo Kit</span>
          </button>
        </div>
      </header>

      {/* Contenido scrolleable - Ocupa ancho completo sin bordes vacíos en desktop */}
      <div
        className="inv-content-scroll-tsx"
        style={{
          padding: isMobile ? '12px 10px 80px' : '18px 20px',
          width: '100%',
          boxSizing: 'border-box',
        }}
      >
        {/* Métricas Principales (KPIs) - Compactas en móvil */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: isMobile ? 'repeat(3, 1fr)' : 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: isMobile ? 8 : 12,
            marginBottom: 16,
          }}
        >
          {/* KPI 1: Total Kits */}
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
              <Boxes size={isMobile ? 18 : 22} />
            </div>
            <div style={{ minWidth: 0, width: '100%' }}>
              <div
                style={{
                  fontSize: isMobile ? '0.66rem' : '0.75rem',
                  color: '#94a3b8',
                  fontWeight: 600,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {isMobile ? 'Total Kits' : 'Total de Kits'}
              </div>
              <div
                style={{
                  fontSize: isMobile ? '1.05rem' : '1.4rem',
                  fontWeight: 900,
                  color: '#f8fafc',
                  lineHeight: 1.15,
                }}
              >
                {kpis.total}{' '}
                <span style={{ fontSize: isMobile ? '0.68rem' : '0.8rem', color: '#94a3b8', fontWeight: 500 }}>kits</span>
              </div>
              <div
                style={{
                  fontSize: isMobile ? '0.62rem' : '0.72rem',
                  color: '#38bdf8',
                  fontWeight: 700,
                  marginTop: 2,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {kpis.activosCount} activos
              </div>
            </div>
          </div>

          {/* KPI 2: Descuento Promedio */}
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
              <Percent size={isMobile ? 18 : 22} />
            </div>
            <div style={{ minWidth: 0, width: '100%' }}>
              <div
                style={{
                  fontSize: isMobile ? '0.66rem' : '0.75rem',
                  color: '#94a3b8',
                  fontWeight: 600,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {isMobile ? 'Descuento' : 'Descuento Promedio'}
              </div>
              <div
                style={{
                  fontSize: isMobile ? '1.05rem' : '1.4rem',
                  fontWeight: 900,
                  color: '#34d399',
                  lineHeight: 1.15,
                }}
              >
                {kpis.avgDescuento}%{' '}
                <span style={{ fontSize: isMobile ? '0.68rem' : '0.8rem', color: '#94a3b8', fontWeight: 500 }}>ahorro</span>
              </div>
              <div
                style={{
                  fontSize: isMobile ? '0.62rem' : '0.72rem',
                  color: '#10b981',
                  fontWeight: 700,
                  marginTop: 2,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {isMobile ? 'Incentivo venta' : 'Rotación e incentivo de compra'}
              </div>
            </div>
          </div>

          {/* KPI 3: Stock Dinámico */}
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
                background: 'rgba(168,85,247,0.15)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#c084fc',
                flexShrink: 0,
              }}
            >
              <ShoppingBag size={isMobile ? 18 : 22} />
            </div>
            <div style={{ minWidth: 0, width: '100%' }}>
              <div
                style={{
                  fontSize: isMobile ? '0.66rem' : '0.75rem',
                  color: '#94a3b8',
                  fontWeight: 600,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {isMobile ? 'Stock' : 'Stock Dinámico'}
              </div>
              <div
                style={{
                  fontSize: isMobile ? '0.92rem' : '1.1rem',
                  fontWeight: 900,
                  color: '#c084fc',
                  lineHeight: 1.15,
                  whiteSpace: 'nowrap',
                }}
              >
                En Vivo
              </div>
              <div
                style={{
                  fontSize: isMobile ? '0.62rem' : '0.72rem',
                  color: '#94a3b8',
                  fontWeight: 600,
                  marginTop: 2,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {isMobile ? 'Automático' : 'Calculado por partes'}
              </div>
            </div>
          </div>
        </div>

        {/* Buscador */}
        <div style={{ position: 'relative', marginBottom: 16 }}>
          <Search
            size={18}
            style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#64748b' }}
          />
          <input
            type="text"
            placeholder="Buscar kit por nombre, código o descripción..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              width: '100%',
              boxSizing: 'border-box',
              background: '#121727',
              border: '1px solid #1e293b',
              borderRadius: 10,
              padding: '12px 14px 12px 42px',
              color: '#fff',
              fontSize: '0.9rem',
              outline: 'none',
            }}
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              style={{
                position: 'absolute',
                right: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'transparent',
                border: 'none',
                color: '#94a3b8',
                cursor: 'pointer',
              }}
            >
              <X size={16} />
            </button>
          )}
        </div>

        {/* Grid de Kits y Combos */}
        {filteredCombos.length === 0 ? (
          <div
            style={{
              background: '#121727',
              border: '1px solid #1e293b',
              borderRadius: 12,
              padding: '40px 20px',
              textAlign: 'center',
              color: '#94a3b8',
            }}
          >
            <Boxes size={40} color="#38bdf8" style={{ margin: '0 auto 12px' }} />
            <h3 style={{ color: '#fff', margin: '0 0 6px' }}>No hay kits registrados</h3>
            <p style={{ margin: '0 0 16px', fontSize: '0.85rem' }}>
              Crea tu primer kit promocional con sus productos componentes.
            </p>
            <button
              type="button"
              onClick={handleOpenNuevoCombo}
              style={{
                background: '#10b981',
                color: '#fff',
                border: 'none',
                borderRadius: 8,
                padding: '10px 18px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              ➕ Nuevo Kit
            </button>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 14 }}>
            {filteredCombos.map((combo) => {
              const stockDisponible = getComboAvailableStock(combo);
              const isOutOfStock = stockDisponible <= 0;
              return (
                <div
                  key={combo.id}
                  style={{
                    background: '#121727',
                    border: combo.activo ? '1px solid #222d47' : '1px dashed #334155',
                    borderRadius: 14,
                    padding: isMobile ? '14px 12px' : 16,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    opacity: combo.activo ? 1 : 0.65,
                    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.2)',
                  }}
                >
                  <div>
                    {/* Encabezado: Código, Estado y Stock disponible */}
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                          <span
                            style={{
                              background: '#0b101e',
                              color: '#38bdf8',
                              fontSize: '0.72rem',
                              fontWeight: 800,
                              padding: '2px 6px',
                              borderRadius: 4,
                              border: '1px solid #1e293b',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {combo.codigo}
                          </span>
                          <span
                            style={{
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              color: combo.activo ? '#34d399' : '#94a3b8',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {combo.activo ? '● Activo en POS' : '○ Pausado'}
                          </span>
                        </div>
                        <h3 style={{ margin: '0 0 4px', color: '#f8fafc', fontSize: '1.05rem', fontWeight: 800, lineHeight: 1.3 }}>
                          {combo.nombre}
                        </h3>
                        {combo.descripcion && (
                          <p style={{ margin: 0, fontSize: '0.78rem', color: '#94a3b8' }}>{combo.descripcion}</p>
                        )}
                      </div>

                      {combo.imagen ? (
                        <img
                          src={combo.imagen}
                          alt={combo.nombre}
                          style={{
                            width: 58,
                            height: 58,
                            borderRadius: 10,
                            objectFit: 'cover',
                            border: '1px solid #334155',
                            flexShrink: 0,
                          }}
                        />
                      ) : (
                        <span style={{ fontSize: '2rem', flexShrink: 0 }}>🍱</span>
                      )}
                    </div>

                    {/* Sección de Límite y Cupo de Stock */}
                    {combo.usarLimiteStock ? (
                      <div
                        style={{
                          marginTop: 10,
                          padding: '10px 12px',
                          background: (combo.stockDisponible ?? 0) <= 0 ? 'rgba(239, 68, 68, 0.12)' : '#0b101e',
                          border: (combo.stockDisponible ?? 0) <= 0 ? '1px solid rgba(239, 68, 68, 0.35)' : '1px solid #1e293b',
                          borderRadius: 10,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 8,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                          <div>
                            <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase' }}>
                              🎯 CUPO ASIGNADO: {combo.limiteStock ?? 10} KITS
                            </div>
                            <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 2 }}>
                              <span style={{ fontSize: '1.2rem', fontWeight: 900, color: (combo.stockDisponible ?? 0) <= 0 ? '#ef4444' : '#38bdf8' }}>
                                {combo.stockDisponible ?? 0}
                              </span>
                              <span style={{ fontSize: '0.76rem', color: '#cbd5e1' }}>
                                kits disponibles para venta
                              </span>
                            </div>
                          </div>

                          {/* Botón de acción rápida: "+10 Kits" */}
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              onClick={() => handleRecargarKits(combo.id, 10)}
                              title="Poner 10 kits más para vender"
                              style={{
                                background: 'linear-gradient(135deg, #10b981, #059669)',
                                color: '#fff',
                                border: 'none',
                                borderRadius: 8,
                                padding: '6px 12px',
                                fontSize: '0.78rem',
                                fontWeight: 800,
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                whiteSpace: 'nowrap',
                                boxShadow: '0 2px 6px rgba(16, 185, 129, 0.3)',
                              }}
                            >
                              <span>⚡ +10 Kits</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setCantidadARecargar(10);
                                setRecargarModalCombo(combo);
                              }}
                              title="Personalizar cantidad de kits a agregar"
                              style={{
                                background: '#1e293b',
                                color: '#cbd5e1',
                                border: '1px solid #334155',
                                borderRadius: 8,
                                padding: '6px 10px',
                                fontSize: '0.78rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              <span>+ Otra cant.</span>
                            </button>
                          </div>
                        </div>

                        {/* Alerta de agotado o estado de componentes */}
                        {(combo.stockDisponible ?? 0) <= 0 ? (
                          <div style={{ fontSize: '0.74rem', color: '#f87171', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 4 }}>
                            <span>⚠️</span>
                            <span>Cupo agotado en el POS. Presiona <strong>"+10 Kits"</strong> para permitir vender más.</span>
                          </div>
                        ) : isOutOfStock ? (
                          <div style={{ fontSize: '0.74rem', color: '#f59e0b', fontWeight: 600 }}>
                            ⚠️ Cupo disponible ({combo.stockDisponible}), pero faltan componentes en el almacén.
                          </div>
                        ) : null}
                      </div>
                    ) : (
                      <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, flexWrap: 'wrap' }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            padding: '3px 8px',
                            borderRadius: 6,
                            fontSize: '0.74rem',
                            fontWeight: 800,
                            background: isOutOfStock ? 'rgba(239,68,68,0.15)' : 'rgba(16,185,129,0.15)',
                            color: isOutOfStock ? '#ef4444' : '#34d399',
                          }}
                        >
                          {isOutOfStock ? '⚠️ Agotado (Falta stock de componentes)' : `✅ Stock disponible: ${stockDisponible} kits (Ilimitado)`}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRecargarKits(combo.id, 10)}
                          style={{
                            background: 'transparent',
                            border: '1px solid #3b82f6',
                            color: '#60a5fa',
                            borderRadius: 6,
                            padding: '4px 10px',
                            fontSize: '0.74rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          🎯 Limitar a 10 kits
                        </button>
                      </div>
                    )}

                    {/* Lista de productos componentes */}
                    <div style={{ margin: '14px 0', background: '#0b101e', borderRadius: 8, padding: '10px 12px' }}>
                      <div style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 700, marginBottom: 6 }}>
                        COMPONENTES DEL KIT ({combo.items.length}):
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {combo.items.map((it, idx) => {
                          const prod = products.find((p) => p.id === it.productoId);
                          const prodStock = prod ? Number(prod.stock || 0) : 0;
                          return (
                            <div
                              key={idx}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                fontSize: '0.8rem',
                                color: '#cbd5e1',
                              }}
                            >
                              <div style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', paddingRight: 6 }}>
                                <strong style={{ color: '#38bdf8' }}>{it.cantidad}x</strong> {it.productoNombre}
                                <span style={{ fontSize: '0.7rem', color: '#64748b', marginLeft: 6 }}>
                                  (Stock: {prodStock})
                                </span>
                              </div>
                              <span style={{ color: '#94a3b8', fontSize: '0.75rem', fontWeight: 600, flexShrink: 0 }}>
                                RD$ {(it.precioUnitario * it.cantidad).toLocaleString('es-DO')}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Comparativa de Precios y Ahorro */}
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        background: 'rgba(16,185,129,0.1)',
                        border: '1px solid rgba(16,185,129,0.25)',
                        borderRadius: 10,
                        padding: '10px 12px',
                        marginBottom: 14,
                      }}
                    >
                      <div>
                        <div style={{ fontSize: '0.7rem', color: '#94a3b8', textDecoration: 'line-through' }}>
                          Regular: RD$ {combo.precioRegular.toLocaleString('es-DO')}
                        </div>
                        <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#34d399' }}>
                          RD$ {combo.precioCombo.toLocaleString('es-DO')}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <span
                          style={{
                            background: '#10b981',
                            color: '#fff',
                            borderRadius: 6,
                            padding: '3px 8px',
                            fontSize: '0.75rem',
                            fontWeight: 800,
                            whiteSpace: 'nowrap',
                          }}
                        >
                          Ahorro {combo.ahorroPorcentaje}%
                        </span>
                        <div style={{ fontSize: '0.7rem', color: '#34d399', fontWeight: 700, marginTop: 3, whiteSpace: 'nowrap' }}>
                          Ahorras RD$ {combo.ahorroMonto}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Botones de Acción (Fiel a ERP_MDRPOST: Validar Stock, Pausar/Activar, Editar, Eliminar) */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, borderTop: '1px solid #1e293b', paddingTop: 12 }}>
                    <button
                      type="button"
                      onClick={() => setValidarStockModal(combo)}
                      title="Verificar stock de componentes requeridos"
                      style={{
                        flex: 1,
                        background: '#182035',
                        border: '1px solid #2e3d5e',
                        color: '#38bdf8',
                        borderRadius: 8,
                        padding: '8px',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 4,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      <CheckCircle2 size={13} />
                      <span>Validar Stock</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleToggleActivo(combo.id)}
                      style={{
                        background: combo.activo ? '#182035' : '#1e3a5f',
                        border: '1px solid #2e3d5e',
                        color: combo.activo ? '#cbd5e1' : '#38bdf8',
                        borderRadius: 8,
                        padding: '8px 12px',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {combo.activo ? 'Pausar' : 'Activar'}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenEditarCombo(combo)}
                      style={{
                        background: '#182035',
                        border: '1px solid #2e3d5e',
                        color: '#cbd5e1',
                        borderRadius: 8,
                        padding: '8px 12px',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      <Edit2 size={13} />
                      <span>Editar</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteCombo(combo.id)}
                      style={{
                        background: 'rgba(239,68,68,0.15)',
                        border: '1px solid rgba(239,68,68,0.3)',
                        color: '#ef4444',
                        borderRadius: 8,
                        padding: '8px 10px',
                        fontSize: '0.75rem',
                        cursor: 'pointer',
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ══════════════════════════════════════════════════════════════════════
          MODAL: VALIDAR STOCK DEL KIT (Fiel a ERP_MDRPOST validarStockKit)
          ══════════════════════════════════════════════════════════════════════ */}
      {validarStockModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(5, 9, 20, 0.85)',
            backdropFilter: 'blur(5px)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            style={{
              background: '#0d1322',
              border: '1px solid #1e293b',
              borderRadius: 16,
              width: '100%',
              maxWidth: 520,
              overflow: 'hidden',
              boxShadow: '0 20px 40px rgba(0,0,0,0.6)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '16px 20px',
                borderBottom: '1px solid #1e293b',
                background: '#121727',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <CheckCircle2 size={20} color="#38bdf8" />
                <h3 style={{ margin: 0, color: '#f8fafc', fontSize: '1.05rem', fontWeight: 800 }}>
                  Validación de Stock: {validarStockModal.nombre}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setValidarStockModal(null)}
                style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ padding: 20 }}>
              <div style={{ fontSize: '0.82rem', color: '#94a3b8', marginBottom: 14 }}>
                Desglose de disponibilidad en almacén por cada componente del kit:
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 20 }}>
                {validarStockModal.items.map((it, idx) => {
                  const prod = products.find((p) => p.id === it.productoId);
                  const disponible = prod ? Number(prod.stock || 0) : 0;
                  const necesario = it.cantidad;
                  const isSuficiente = disponible >= necesario;

                  return (
                    <div
                      key={idx}
                      style={{
                        background: '#121727',
                        border: `1px solid ${isSuficiente ? '#1e293b' : 'rgba(239,68,68,0.4)'}`,
                        borderRadius: 10,
                        padding: '10px 14px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 800, color: '#f8fafc', fontSize: '0.88rem' }}>
                          {it.productoNombre}
                        </div>
                        <div style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
                          Requiere: <strong style={{ color: '#fff' }}>{necesario} uds</strong> · Disponible en almacén:{' '}
                          <strong style={{ color: isSuficiente ? '#34d399' : '#ef4444' }}>{disponible} uds</strong>
                        </div>
                      </div>

                      <span
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: 800,
                          padding: '3px 8px',
                          borderRadius: 6,
                          background: isSuficiente ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)',
                          color: isSuficiente ? '#34d399' : '#ef4444',
                        }}
                      >
                        {isSuficiente ? '✅ DISPONIBLE' : '❌ INSUFICIENTE'}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div
                style={{
                  background: '#0b101e',
                  border: '1px solid #1e293b',
                  borderRadius: 10,
                  padding: 12,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <span style={{ fontSize: '0.85rem', color: '#94a3b8', fontWeight: 600 }}>
                  Kits que se pueden armar ahora:
                </span>
                <span style={{ fontSize: '1.25rem', fontWeight: 900, color: '#38bdf8' }}>
                  {getComboAvailableStock(validarStockModal)} unidades
                </span>
              </div>
            </div>

            <div style={{ padding: '14px 20px', borderTop: '1px solid #1e293b', display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setValidarStockModal(null)}
                style={{
                  background: '#10b981',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 8,
                  padding: '9px 18px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          MODAL: CREAR / EDITAR KIT (Fiel a ERP_MDRPOST kitFormModal)
          ══════════════════════════════════════════════════════════════════════ */}
      {modalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(5, 9, 20, 0.85)',
            backdropFilter: 'blur(5px)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: isMobile ? 10 : 16,
          }}
        >
          <div
            style={{
              background: '#0d1322',
              border: '1px solid #1e293b',
              borderRadius: isMobile ? 14 : 16,
              width: '100%',
              maxWidth: 640,
              maxHeight: isMobile ? '95vh' : '92vh',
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
                padding: isMobile ? '12px 16px' : '16px 20px',
                borderBottom: '1px solid #1e293b',
                background: '#121727',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: '1.4rem' }}>🍱</span>
                <h3 style={{ margin: 0, color: '#f8fafc', fontSize: isMobile ? '1.02rem' : '1.1rem', fontWeight: 800 }}>
                  {editingComboId ? '✏️ Editar Kit' : '➕ Nuevo Kit'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 4 }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Contenido scrolleable del formulario */}
            <form onSubmit={handleSaveCombo} style={{ overflowY: 'auto', padding: isMobile ? '14px 12px' : 20, flex: 1 }}>
              {/* Nombre y Código */}
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 150px', gap: 12, marginBottom: 14 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#94a3b8', marginBottom: 6 }}>
                    Nombre del Kit:*
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Combo Desayuno Dominicano"
                    value={nombre}
                    onChange={(e) => setNombre(e.target.value)}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      background: '#121727',
                      border: '1px solid #1e293b',
                      borderRadius: 8,
                      padding: '10px 14px',
                      color: '#fff',
                      fontSize: '0.88rem',
                      outline: 'none',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#94a3b8', marginBottom: 6 }}>
                    Código / SKU:
                  </label>
                  <input
                    type="text"
                    value={codigo}
                    onChange={(e) => setCodigo(e.target.value)}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      background: '#121727',
                      border: '1px solid #1e293b',
                      borderRadius: 8,
                      padding: '10px 14px',
                      color: '#38bdf8',
                      fontWeight: 700,
                      fontSize: '0.88rem',
                      outline: 'none',
                    }}
                  />
                </div>
              </div>

              {/* Categoría y Descripción */}
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '180px 1fr', gap: 12, marginBottom: 16 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#94a3b8', marginBottom: 6 }}>
                    Categoría:
                  </label>
                  <select
                    value={categoria}
                    onChange={(e) => setCategoria(e.target.value)}
                    style={{
                      width: '100%',
                      background: '#121727',
                      border: '1px solid #1e293b',
                      borderRadius: 8,
                      padding: '10px 12px',
                      color: '#fff',
                      fontSize: '0.85rem',
                      outline: 'none',
                      colorScheme: 'dark',
                    }}
                  >
                    <option value="General">General / Combos</option>
                    {categorias.map((c) => (
                      <option key={c.id || c.nombre} value={c.nombre}>
                        {c.nombre}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#94a3b8', marginBottom: 6 }}>
                    Descripción:
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. Válido fines de semana"
                    value={descripcion}
                    onChange={(e) => setDescripcion(e.target.value)}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      background: '#121727',
                      border: '1px solid #1e293b',
                      borderRadius: 8,
                      padding: '10px 14px',
                      color: '#fff',
                      fontSize: '0.85rem',
                      outline: 'none',
                    }}
                  />
                </div>
              </div>

              {/* Fotografía / Imagen del Combo */}
              <div
                style={{
                  background: '#101524',
                  border: '1px solid #1e293b',
                  borderRadius: 10,
                  padding: 12,
                  marginBottom: 16,
                }}
              >
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#94a3b8', marginBottom: 8 }}>
                  Fotografía / Imagen del Combo:
                </label>
                <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', alignItems: isMobile ? 'stretch' : 'center', gap: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div
                      style={{
                        width: 58,
                        height: 58,
                        borderRadius: 10,
                        background: '#0b101e',
                        border: '1px dashed #334155',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        overflow: 'hidden',
                        flexShrink: 0,
                      }}
                    >
                      {imagen ? (
                        <img
                          src={imagen}
                          alt="Preview"
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      ) : (
                        <span style={{ fontSize: '1.8rem' }}>🍱</span>
                      )}
                    </div>

                    <div style={{ display: 'flex', gap: 8, flex: 1, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploadingImg}
                        style={{
                          flex: isMobile ? 1 : 'initial',
                          background: '#1e293b',
                          border: '1px solid #334155',
                          borderRadius: 8,
                          padding: '8px 12px',
                          color: '#38bdf8',
                          fontSize: '0.8rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 6,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        <span>📷</span>
                        <span>{uploadingImg ? 'Cargando foto...' : 'Subir desde Dispositivo'}</span>
                      </button>

                      {imagen && (
                        <button
                          type="button"
                          onClick={() => setImagen('')}
                          style={{
                            background: 'rgba(239, 68, 68, 0.15)',
                            border: '1px solid rgba(239, 68, 68, 0.3)',
                            borderRadius: 8,
                            padding: '8px 12px',
                            color: '#ef4444',
                            fontSize: '0.8rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          Quitar Foto
                        </button>
                      )}
                    </div>
                  </div>

                  <input
                    type="text"
                    placeholder="O pega URL o enlace de Google Drive / Dropbox..."
                    value={imagen}
                    onChange={(e) => setImagen(normalizarUrlImagen(e.target.value))}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      background: '#0a0d18',
                      border: '1px solid #1e293b',
                      borderRadius: 6,
                      padding: '8px 10px',
                      color: '#cbd5e1',
                      fontSize: '0.78rem',
                      outline: 'none',
                    }}
                  />

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={handleUploadFile}
                  />
                </div>
              </div>

              {/* ══════════════════════════════════════════════════════════════
                  SECCIÓN: COMPONENTES DEL KIT (Fiel a ERP_MDRPOST)
                  ══════════════════════════════════════════════════════════════ */}
              <div style={{ borderTop: '1px solid #1e293b', paddingTop: 14, marginBottom: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                  <h4 style={{ margin: 0, fontSize: '0.88rem', fontWeight: 800, color: '#f8fafc' }}>
                    Componentes del Kit:*
                  </h4>
                  <span style={{ fontSize: '0.75rem', color: '#38bdf8', fontWeight: 600 }}>
                    {items.length} productos agregados
                  </span>
                </div>

                {/* Búsqueda predictiva con autocompletado flotante (searchKitProduct) */}
                <div ref={searchWrapperRef} style={{ position: 'relative', marginBottom: 12 }}>
                  <Search
                    size={16}
                    style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#64748b' }}
                  />
                  <input
                    type="text"
                    placeholder="🔍 Buscar producto por nombre o código de barras..."
                    value={productQuery}
                    onChange={(e) => {
                      setProductQuery(e.target.value);
                      setSearchResultsOpen(true);
                    }}
                    onFocus={() => setSearchResultsOpen(true)}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      background: '#0b101e',
                      border: '1px solid #2e3d5e',
                      borderRadius: 8,
                      padding: '10px 14px 10px 38px',
                      color: '#fff',
                      fontSize: '0.85rem',
                      outline: 'none',
                    }}
                  />

                  {/* Dropdown de resultados predictivos */}
                  {searchResultsOpen && productQuery.trim() && (
                    <div
                      style={{
                        position: 'absolute',
                        top: '100%',
                        left: 0,
                        right: 0,
                        maxHeight: 220,
                        overflowY: 'auto',
                        background: '#121727',
                        border: '1px solid #3b82f6',
                        borderRadius: 8,
                        zIndex: 100,
                        marginTop: 4,
                        boxShadow: '0 8px 24px rgba(0,0,0,0.6)',
                      }}
                    >
                      {matchedProducts.length === 0 ? (
                        <div style={{ padding: '12px', color: '#94a3b8', fontSize: '0.82rem', textAlign: 'center' }}>
                          No se encontraron productos coincidentes
                        </div>
                      ) : (
                        matchedProducts.map((p) => {
                          const isOutOfStock = Number(p.stock || 0) <= 0;
                          return (
                            <div
                              key={p.id}
                              onClick={() => handleAddProduct(p)}
                              style={{
                                padding: '10px 14px',
                                borderBottom: '1px solid #1e293b',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                background: isOutOfStock ? 'rgba(0,0,0,0.2)' : 'transparent',
                              }}
                              onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(255,255,255,0.06)')}
                              onMouseLeave={(e) =>
                                (e.currentTarget.style.background = isOutOfStock ? 'rgba(0,0,0,0.2)' : 'transparent')
                              }
                            >
                              <div>
                                <span style={{ fontWeight: 700, color: '#f8fafc', fontSize: '0.85rem' }}>{p.nombre}</span>
                                {p.codigo_barras && (
                                  <span style={{ fontSize: '0.75rem', color: '#64748b', marginLeft: 6 }}>
                                    | {p.codigo_barras}
                                  </span>
                                )}
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <span style={{ fontWeight: 800, color: '#38bdf8', fontSize: '0.85rem' }}>
                                  RD$ {p.precio}
                                </span>
                                <span
                                  style={{
                                    fontSize: '0.7rem',
                                    padding: '2px 6px',
                                    borderRadius: 6,
                                    background: isOutOfStock ? 'rgba(239,68,68,0.15)' : 'rgba(16,185,129,0.15)',
                                    color: isOutOfStock ? '#ef4444' : '#34d399',
                                    fontWeight: 700,
                                  }}
                                >
                                  Stock: {p.stock}
                                </span>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>

                {/* Lista Responsiva de Componentes del Kit */}
                {items.length === 0 ? (
                  <div
                    style={{
                      background: '#121727',
                      border: '1px dashed #2e3d5e',
                      borderRadius: 8,
                      padding: 16,
                      textAlign: 'center',
                      color: '#94a3b8',
                      fontSize: '0.82rem',
                    }}
                  >
                    No hay componentes agregados. Busca productos arriba para añadirlos.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
                    {items.map((comp, idx) => {
                      const prod = products.find((p) => p.id === comp.productoId);
                      const maxStock = prod ? Number(prod.stock || 0) : 0;
                      return (
                        <div
                          key={comp.productoId}
                          style={{
                            background: '#121727',
                            border: '1px solid #1e293b',
                            borderRadius: 10,
                            padding: '10px 12px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 8,
                          }}
                        >
                          {/* Fila 1: Nombre del Producto + Stock + Botón Eliminar */}
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                              <span style={{ fontSize: '1rem', flexShrink: 0 }}>📦</span>
                              <div style={{ minWidth: 0, overflow: 'hidden' }}>
                                <div
                                  style={{
                                    fontSize: '0.88rem',
                                    fontWeight: 800,
                                    color: '#f8fafc',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                  }}
                                  title={comp.productoNombre}
                                >
                                  {comp.productoNombre}
                                </div>
                                {prod && (
                                  <div style={{ fontSize: '0.7rem', color: '#64748b', marginTop: 1 }}>
                                    Stock en almacén: {maxStock}
                                  </div>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleRemoveComponent(idx)}
                              title="Quitar producto del kit"
                              style={{
                                background: 'rgba(239, 68, 68, 0.12)',
                                border: '1px solid rgba(239, 68, 68, 0.25)',
                                color: '#ef4444',
                                borderRadius: 6,
                                padding: '5px 8px',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 4,
                                flexShrink: 0,
                              }}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>

                          {/* Fila 2: Inputs de Cantidad, Precio Unitario y Subtotal con Etiquetas Claras */}
                          <div
                            style={{
                              display: 'grid',
                              gridTemplateColumns: '1fr 1fr 1fr',
                              gap: 8,
                              alignItems: 'center',
                              background: '#0b101e',
                              borderRadius: 8,
                              padding: '8px 10px',
                            }}
                          >
                            {/* Cantidad */}
                            <div>
                              <label style={{ display: 'block', fontSize: '0.68rem', color: '#94a3b8', fontWeight: 700, marginBottom: 3 }}>
                                Cantidad:
                              </label>
                              <input
                                type="number"
                                min="1"
                                title="Cantidad requerida para el kit"
                                value={comp.cantidad}
                                onChange={(e) => handleUpdateComponent(idx, 'cantidad', parseInt(e.target.value) || 1)}
                                style={{
                                  width: '100%',
                                  boxSizing: 'border-box',
                                  background: '#121727',
                                  border: '1px solid #2e3d5e',
                                  borderRadius: 6,
                                  padding: '6px 8px',
                                  color: '#fff',
                                  fontSize: '0.88rem',
                                  fontWeight: 800,
                                  textAlign: 'center',
                                  outline: 'none',
                                }}
                              />
                            </div>

                            {/* Precio Unitario */}
                            <div>
                              <label style={{ display: 'block', fontSize: '0.68rem', color: '#94a3b8', fontWeight: 700, marginBottom: 3 }}>
                                P. Unit (RD$):
                              </label>
                              <input
                                type="number"
                                min="0"
                                title="Precio unitario asignado en el kit"
                                value={comp.precioUnitario}
                                onChange={(e) => handleUpdateComponent(idx, 'precioUnitario', parseFloat(e.target.value) || 0)}
                                style={{
                                  width: '100%',
                                  boxSizing: 'border-box',
                                  background: '#121727',
                                  border: '1px solid #2e3d5e',
                                  borderRadius: 6,
                                  padding: '6px 8px',
                                  color: '#38bdf8',
                                  fontSize: '0.88rem',
                                  fontWeight: 800,
                                  textAlign: 'right',
                                  outline: 'none',
                                }}
                              />
                            </div>

                            {/* Subtotal */}
                            <div style={{ textAlign: 'right' }}>
                              <label style={{ display: 'block', fontSize: '0.68rem', color: '#94a3b8', fontWeight: 700, marginBottom: 3 }}>
                                Subtotal:
                              </label>
                              <div style={{ fontWeight: 900, fontSize: '0.9rem', color: '#34d399', padding: '5px 0' }}>
                                RD$ {(comp.precioUnitario * comp.cantidad).toLocaleString('es-DO')}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* ══════════════════════════════════════════════════════════════
                  RESUMEN DE PRECIOS: Precio Regular vs Precio Final del Kit
                  ══════════════════════════════════════════════════════════════ */}
              <div
                style={{
                  background: '#0b101e',
                  border: '1px solid #1e293b',
                  borderRadius: 10,
                  padding: 14,
                  marginBottom: 16,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', color: '#94a3b8', marginBottom: 8 }}>
                  <span>Precio Regular (Suma de Componentes):</span>
                  <strong style={{ color: '#fff' }}>RD$ {precioRegularTotal.toLocaleString('es-DO')}</strong>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                  <label style={{ fontSize: '0.9rem', fontWeight: 800, color: '#34d399' }}>
                    Precio Final del Kit:*
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span style={{ color: '#34d399', fontWeight: 800 }}>RD$</span>
                    <input
                      type="number"
                      min="1"
                      required
                      value={precioCombo}
                      onChange={(e) => setPrecioCombo(parseFloat(e.target.value) || 0)}
                      style={{
                        width: 130,
                        background: '#121727',
                        border: '1px solid #10b981',
                        borderRadius: 6,
                        padding: '8px 10px',
                        color: '#34d399',
                        fontSize: '1.15rem',
                        fontWeight: 900,
                        textAlign: 'right',
                        outline: 'none',
                      }}
                    />
                  </div>
                </div>

                {/* Cálculo automático de ahorro */}
                {precioRegularTotal > 0 && precioCombo > 0 && (
                  <div
                    style={{
                      marginTop: 10,
                      paddingTop: 8,
                      borderTop: '1px solid #1a233a',
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '0.82rem',
                    }}
                  >
                    <span style={{ color: '#94a3b8' }}>Ahorro estimado para el cliente:</span>
                    <strong style={{ color: ahorroMonto > 0 ? '#10b981' : '#f59e0b' }}>
                      RD$ {ahorroMonto} ({ahorroPorcentaje}%)
                    </strong>
                  </div>
                )}
              </div>

              {/* ══════════════════════════════════════════════════════════════
                  CONFIGURACIÓN DE LÍMITE DE STOCK Y CUPO DE KITS
                  ══════════════════════════════════════════════════════════════ */}
              <div
                style={{
                  background: '#0b101e',
                  border: '1px solid #1e293b',
                  borderRadius: 10,
                  padding: 14,
                  marginBottom: 16,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: usarLimiteStock ? 12 : 0 }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', margin: 0 }}>
                    <input
                      type="checkbox"
                      checked={usarLimiteStock}
                      onChange={(e) => setUsarLimiteStock(e.target.checked)}
                      style={{ width: 18, height: 18, accentColor: '#10b981', cursor: 'pointer' }}
                    />
                    <div>
                      <span style={{ fontSize: '0.88rem', fontWeight: 800, color: '#f8fafc' }}>
                        🎯 Establecer límite de stock / cupo a este combo
                      </span>
                      <p style={{ margin: '2px 0 0', fontSize: '0.74rem', color: '#94a3b8' }}>
                        Por ejemplo: Solo vender 10 kits. Cuando se acaben en el POS, decides si pones 10 más.
                      </p>
                    </div>
                  </label>
                </div>

                {usarLimiteStock && (
                  <div style={{ paddingTop: 12, borderTop: '1px solid #1e293b', display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                      <div>
                        <span style={{ fontSize: '0.84rem', fontWeight: 700, color: '#cbd5e1' }}>
                          Kits disponibles para venta:
                        </span>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                          Cupo actual disponible para cobrar en el POS
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <input
                          type="number"
                          min="0"
                          value={stockDisponible}
                          onChange={(e) => {
                            const val = parseInt(e.target.value, 10) || 0;
                            setStockDisponible(val);
                            if (val > limiteStock) setLimiteStock(val);
                          }}
                          style={{
                            width: 90,
                            background: '#121727',
                            border: '1px solid #38bdf8',
                            borderRadius: 6,
                            padding: '6px 10px',
                            color: '#38bdf8',
                            fontSize: '1.05rem',
                            fontWeight: 800,
                            textAlign: 'right',
                            outline: 'none',
                          }}
                        />
                        <span style={{ fontSize: '0.82rem', color: '#94a3b8', fontWeight: 700 }}>kits</span>
                      </div>
                    </div>

                    {/* Botones de recarga rápida de cupo */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.74rem', color: '#94a3b8', marginRight: 4 }}>Añadir kits al cupo:</span>
                      {[5, 10, 20].map((cant) => (
                        <button
                          key={cant}
                          type="button"
                          onClick={() => {
                            setStockDisponible((prev) => prev + cant);
                            setLimiteStock((prev) => Math.max(prev, stockDisponible + cant));
                          }}
                          style={{
                            background: '#1e293b',
                            border: '1px solid #334155',
                            borderRadius: 6,
                            padding: '4px 10px',
                            fontSize: '0.76rem',
                            fontWeight: 800,
                            color: '#38bdf8',
                            cursor: 'pointer',
                          }}
                        >
                          +{cant} kits
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          setStockDisponible(10);
                          setLimiteStock(10);
                        }}
                        style={{
                          background: 'transparent',
                          border: '1px solid #475569',
                          borderRadius: 6,
                          padding: '4px 8px',
                          fontSize: '0.72rem',
                          color: '#94a3b8',
                          cursor: 'pointer',
                        }}
                      >
                        Reiniciar a 10
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Botones de acción del modal */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 10 }}>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  style={{
                    flex: isMobile ? 1 : 'initial',
                    background: '#182035',
                    border: '1px solid #2e3d5e',
                    color: '#cbd5e1',
                    borderRadius: 8,
                    padding: '11px 16px',
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  style={{
                    flex: isMobile ? 1 : 'initial',
                    background: 'linear-gradient(135deg, #10b981, #059669)',
                    border: 'none',
                    color: '#fff',
                    borderRadius: 8,
                    padding: '11px 22px',
                    fontWeight: 800,
                    fontSize: '0.85rem',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    boxShadow: '0 2px 10px rgba(16, 185, 129, 0.3)',
                  }}
                >
                  {editingComboId ? 'Guardar Cambios' : 'Guardar Kit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          MODAL NATIVO: RECARGAR CUPO DE KITS (Sustituye al prompt del navegador)
          ══════════════════════════════════════════════════════════════════════ */}
      {recargarModalCombo && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(5, 8, 16, 0.85)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: 16,
          }}
          onClick={() => setRecargarModalCombo(null)}
        >
          <div
            style={{
              background: 'linear-gradient(180deg, #161d31 0%, #0d1222 100%)',
              border: '1px solid #28334e',
              borderRadius: 16,
              width: '100%',
              maxWidth: 420,
              padding: 24,
              boxShadow: '0 20px 50px rgba(0, 0, 0, 0.7)',
              color: '#f8fafc',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Encabezado */}
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 12,
                    background: 'rgba(16, 185, 129, 0.15)',
                    border: '1px solid rgba(16, 185, 129, 0.3)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1.4rem',
                  }}
                >
                  ⚡
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 900, color: '#f8fafc' }}>
                    Recargar Cupo de Kits
                  </h3>
                  <div style={{ fontSize: '0.8rem', color: '#94a3b8', marginTop: 2 }}>
                    {recargarModalCombo.nombre}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRecargarModalCombo(null)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#94a3b8',
                  cursor: 'pointer',
                  padding: 4,
                  display: 'flex',
                }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Estado actual */}
            <div
              style={{
                background: '#0b101e',
                border: '1px solid #1e293b',
                borderRadius: 12,
                padding: '12px 14px',
                marginBottom: 16,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <div>
                <span style={{ fontSize: '0.74rem', color: '#94a3b8', display: 'block', fontWeight: 700 }}>
                  Cupo disponible actualmente:
                </span>
                <span style={{ fontSize: '1.35rem', fontWeight: 900, color: (recargarModalCombo.stockDisponible ?? 0) <= 0 ? '#ef4444' : '#38bdf8' }}>
                  {recargarModalCombo.stockDisponible ?? 0} kits
                </span>
              </div>
              <div style={{ textAlign: 'right' }}>
                <span style={{ fontSize: '0.74rem', color: '#94a3b8', display: 'block', fontWeight: 700 }}>
                  Nuevo cupo total:
                </span>
                <span style={{ fontSize: '1.35rem', fontWeight: 900, color: '#34d399' }}>
                  {(recargarModalCombo.stockDisponible ?? 0) + (cantidadARecargar || 0)} kits
                </span>
              </div>
            </div>

            {/* Selector de cantidad / chips rápidos */}
            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 800, color: '#cbd5e1', marginBottom: 8 }}>
                ¿Cuántos kits deseas agregar?
              </label>

              {/* Botones de incremento rápido */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginBottom: 12 }}>
                {[5, 10, 20, 50].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setCantidadARecargar(num)}
                    style={{
                      background: cantidadARecargar === num ? 'linear-gradient(135deg, #10b981, #059669)' : '#121727',
                      color: cantidadARecargar === num ? '#ffffff' : '#cbd5e1',
                      border: cantidadARecargar === num ? 'none' : '1px solid #28334e',
                      borderRadius: 10,
                      padding: '10px 0',
                      fontSize: '0.88rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                      boxShadow: cantidadARecargar === num ? '0 4px 12px rgba(16, 185, 129, 0.35)' : 'none',
                    }}
                  >
                    +{num}
                  </button>
                ))}
              </div>

              {/* Stepper manual */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button
                  type="button"
                  onClick={() => setCantidadARecargar((v) => Math.max(1, v - 1))}
                  style={{
                    width: 44,
                    height: 44,
                    background: '#121727',
                    border: '1px solid #28334e',
                    borderRadius: 10,
                    color: '#cbd5e1',
                    fontSize: '1.2rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  −
                </button>

                <input
                  type="number"
                  min={1}
                  value={cantidadARecargar}
                  onChange={(e) => setCantidadARecargar(Math.max(1, parseInt(e.target.value, 10) || 1))}
                  style={{
                    flex: 1,
                    height: 44,
                    boxSizing: 'border-box',
                    background: '#0b101e',
                    border: '1px solid #38bdf8',
                    borderRadius: 10,
                    color: '#38bdf8',
                    fontSize: '1.25rem',
                    fontWeight: 900,
                    textAlign: 'center',
                    outline: 'none',
                  }}
                />

                <button
                  type="button"
                  onClick={() => setCantidadARecargar((v) => v + 1)}
                  style={{
                    width: 44,
                    height: 44,
                    background: '#121727',
                    border: '1px solid #28334e',
                    borderRadius: 10,
                    color: '#cbd5e1',
                    fontSize: '1.2rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  +
                </button>
              </div>
            </div>

            {/* Botones de acción */}
            <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
              <button
                type="button"
                onClick={() => setRecargarModalCombo(null)}
                style={{
                  flex: 1,
                  background: '#182035',
                  border: '1px solid #2e3d5e',
                  color: '#cbd5e1',
                  borderRadius: 10,
                  padding: '12px 16px',
                  fontWeight: 700,
                  fontSize: '0.9rem',
                  cursor: 'pointer',
                }}
              >
                Cancelar
              </button>

              <button
                type="button"
                onClick={() => {
                  if (cantidadARecargar > 0) {
                    handleRecargarKits(recargarModalCombo.id, cantidadARecargar);
                    setRecargarModalCombo(null);
                  }
                }}
                style={{
                  flex: 1.5,
                  background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                  border: 'none',
                  color: '#ffffff',
                  borderRadius: 10,
                  padding: '12px 18px',
                  fontWeight: 900,
                  fontSize: '0.92rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  boxShadow: '0 4px 14px rgba(16, 185, 129, 0.4)',
                }}
              >
                <span>Confirmar (+{cantidadARecargar})</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
