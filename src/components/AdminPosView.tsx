import React, { useEffect, useMemo, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  ShoppingCart,
  Package,
  ArrowDownUp,
  Tags,
  Truck,
  Scale,
  FileText,
  Receipt,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Menu,
  LogOut,
  Store as StoreIcon,
  Gift,
  Wine,
  Boxes,
  RefreshCw,
  Palette,
  Settings,
  TrendingUp,
  Trash2,
  X,
  FileSpreadsheet,
} from 'lucide-react';
import { ClienteCalculado, DatosColmado, generarNumeroCuentaCliente } from '../types';
import { obtenerFechaLocalIso } from '../utils/paymentCycle';
import { store } from '../services/storeService';
import { supabaseSync } from '../services/supabaseSyncService';
import { notificationService } from '../services/notificationService';
import { isNfcAvailable, startNfcRead, type NfcReader } from '../services/nfcService';
import { BarcodeScannerModal } from './pos/BarcodeScannerModal';
import {
  ProductFormModal,
  ErpProducto,
  ErpCategoriaConfig,
  ErpProveedor,
} from './pos/ProductFormModal';
import '../styles/mdrpost-pos.css';
import { RegistrarMovimientoView } from './pos/RegistrarMovimientoView';
import { ProveedoresManagerView } from './pos/ProveedoresManagerView';
import { ComparadorProductosView } from './pos/ComparadorProductosView';
import { CategoriasManagerView } from './pos/CategoriasManagerView';
import { TemaSettingsView } from './pos/TemaSettingsView';
import { AjustesConfigView } from './pos/AjustesConfigView';
import { EnvasesManagerView } from './pos/EnvasesManagerView';
import { CombosManagerView, ErpCombo, ComboItemComponente } from './pos/CombosManagerView';
import { FinanzasManagerView } from './pos/FinanzasManagerView';
import { ReabastecimientoManagerView } from './pos/ReabastecimientoManagerView';
import { HistorialPreciosModal } from './pos/HistorialPreciosModal';
import { InventarioDashboardVisual } from './pos/InventarioDashboardVisual';
import { ExcelImportExportModal } from './pos/ExcelImportExportModal';
import { cloudBackupService } from '../services/cloudBackupService';
import { PistolaReceiverModal } from './pos/PistolaReceiverModal';
import {
  pistolaService,
  PistolaStatus,
  PistolaScanPayload,
  PistolaScanAck,
} from '../services/pistolaRemoteService';

export interface CartItem {
  producto: ErpProducto;
  cantidad: number;
  precioUnitario: number;
  descuento?: number;
}

export interface HeldTicket {
  id: string;
  fecha: string;
  cliente?: ClienteCalculado | null;
  items: CartItem[];
  nota?: string;
}

export interface ErpCotizacion {
  id: number;
  numero?: string;
  fecha: string;
  cliente_id?: number | null;
  cliente_nombre: string;
  subtotal: number;
  impuesto: number;
  descuento: number;
  total: number;
  estado: string;
  items: Array<{
    producto_id: number;
    nombre: string;
    cantidad: number;
    precio: number;
  }>;
}

export interface ErpVenta {
  id: number;
  numero_ticket: string;
  fecha: string;
  cliente_id?: number | null;
  cliente_nombre: string;
  metodo_pago: string;
  subtotal: number;
  impuesto: number;
  descuento: number;
  total: number;
  monto_recibido: number;
  cambio: number;
  items: Array<{
    producto_id: number;
    nombre: string;
    cantidad: number;
    precio_unitario: number;
  }>;
}

export type PosModuleTab =
  | 'pos'
  | 'movimientos'
  | 'productos'
  | 'historial'
  | 'cotizaciones'
  | 'proveedores'
  | 'comparador'
  | 'categorias'
  | 'fidelidad'
  | 'envases'
  | 'combos'
  | 'reabastecimiento'
  | 'finanzas'
  | 'stockbajo'
  | 'ajustes';

const DEFAULT_DEPARTAMENTOS: string[] = [
  'Alimentos y Bebidas',
  'Abarrotes y Colmado',
  'Lácteos y Embutidos',
  'Cuidado Personal',
  'General',
];

const DEFAULT_CATEGORIAS: ErpCategoriaConfig[] = [
  {
    id: 1,
    nombre: 'Batidos',
    departamento: 'Alimentos y Bebidas',
    subcategorias: ['Frutas Naturales', 'Con Leche'],
    marcas: ['MDRPost', 'Natural'],
  },
  {
    id: 2,
    nombre: 'Comidas',
    departamento: 'Alimentos y Bebidas',
    subcategorias: ['Hamburguesas', 'Hot Dogs', 'Combos'],
    marcas: ['MDRPost', 'Artesanal'],
  },
  {
    id: 3,
    nombre: 'Bebidas',
    departamento: 'Alimentos y Bebidas',
    subcategorias: ['Jugos y Néctares', 'Refrescos', 'Agua'],
    marcas: ['Petit', 'Country Club', 'Presidente'],
  },
  {
    id: 4,
    nombre: 'Granos y Cereales',
    departamento: 'Abarrotes y Colmado',
    subcategorias: ['Arroz', 'Habichuelas', 'Azúcar'],
    marcas: ['Selecto', 'Rica', 'Cesar Iglesias'],
  },
  {
    id: 5,
    nombre: 'Aceites y Grasas',
    departamento: 'Abarrotes y Colmado',
    subcategorias: ['Aceite Vegetal'],
    marcas: ['Crisol', 'Diamante'],
  },
  {
    id: 6,
    nombre: 'Lácteos',
    departamento: 'Lácteos y Embutidos',
    subcategorias: ['Leche', 'Quesos', 'Huevos'],
    marcas: ['Carnation', 'Rica', 'Mallita'],
  },
];

const DEFAULT_PROVEEDORES: ErpProveedor[] = [
  { id: 1, nombre: 'Distribuidora Principal', rnc: '101-00000-1', telefono: '809-555-0101', estado: 'Activo' },
  { id: 2, nombre: 'Mercasid / Induveca', rnc: '101-00000-2', telefono: '809-555-0102', estado: 'Activo' },
  { id: 3, nombre: 'Cervecería Nacional', rnc: '101-00000-3', telefono: '809-555-0103', estado: 'Activo' },
];

const DEFAULT_ERP_PRODUCTS: ErpProducto[] = [
  {
    id: 0,
    nombre: 'Batida de Guineo',
    codigo_barras: '746000000000',
    descripcion: 'Batida cremosa de guineo natural con leche evaporada',
    departamento: 'Alimentos y Bebidas',
    categoria: 'Bebidas',
    subcategoria: 'Guineo',
    marca: 'MDRPost',
    precio: 50,
    costo: 20,
    stock: 100,
    stock_minimo: 10,
    unidad_medida: 'Unidad',
    estado: 'Activo',
    imagen: '/assets/products/batida-guineo.jpg',
  },
  {
    id: 1,
    nombre: 'Batido de Lechosa',
    codigo_barras: '746000000001',
    descripcion: 'Batido natural de lechosa fría 16oz',
    departamento: 'Alimentos y Bebidas',
    categoria: 'Bebidas',
    subcategoria: 'Lechosa',
    marca: 'MDRPost',
    precio: 75,
    costo: 35,
    stock: 100,
    stock_minimo: 10,
    unidad_medida: 'Unidad',
    estado: 'Activo',
    imagen: '/assets/products/batido-lechosa.jpg',
  },
  {
    id: 2,
    nombre: 'Batido de Mango',
    codigo_barras: '746000000002',
    descripcion: 'Batido cremoso de mango maduro 16oz',
    departamento: 'Alimentos y Bebidas',
    categoria: 'Bebidas',
    subcategoria: 'Mango',
    marca: 'MDRPost',
    precio: 75,
    costo: 35,
    stock: 100,
    stock_minimo: 10,
    unidad_medida: 'Unidad',
    estado: 'Activo',
    imagen: '/assets/products/batido-mango.jpg',
  },
  {
    id: 3,
    nombre: 'Hamburguesa Clasica',
    codigo_barras: '746000000003',
    descripcion: 'Carne de res a la plancha, queso cheddar, lechuga y tomate',
    departamento: 'Alimentos y Bebidas',
    categoria: 'Hamburguesa',
    subcategoria: 'Clasica',
    marca: 'MDRPost',
    precio: 100,
    costo: 55,
    stock: 100,
    stock_minimo: 10,
    unidad_medida: 'Unidad',
    estado: 'Activo',
    imagen: '/assets/products/hamburguesa-clasica.jpg',
  },
  {
    id: 4,
    nombre: 'Hamburguesa con Huevo',
    codigo_barras: '746000000004',
    descripcion: 'Hamburguesa con huevo frito, tocineta y queso',
    departamento: 'Alimentos y Bebidas',
    categoria: 'Hamburguesa',
    subcategoria: 'Con Huevo',
    marca: 'MDRPost',
    precio: 100,
    costo: 55,
    stock: 100,
    stock_minimo: 10,
    unidad_medida: 'Unidad',
    estado: 'Activo',
    imagen: '/assets/products/hamburguesa-huevo.jpg',
  },
  {
    id: 5,
    nombre: 'Hamburguesa Doble',
    codigo_barras: '746000000005',
    descripcion: 'Doble carne de res con doble queso y salsa especial',
    departamento: 'Alimentos y Bebidas',
    categoria: 'Hamburguesa',
    subcategoria: 'Doble',
    marca: 'MDRPost',
    precio: 100,
    costo: 60,
    stock: 100,
    stock_minimo: 10,
    unidad_medida: 'Unidad',
    estado: 'Activo',
    imagen: '/assets/products/hamburguesa-doble.jpg',
  },
  {
    id: 6,
    nombre: 'Hamburguesa Doble Especial',
    codigo_barras: '746000000006',
    descripcion: 'Doble carne premium con tocineta, queso y papas',
    departamento: 'Alimentos y Bebidas',
    categoria: 'Hamburguesa',
    subcategoria: 'Doble Especial',
    marca: 'MDRPost',
    precio: 150,
    costo: 85,
    stock: 100,
    stock_minimo: 10,
    unidad_medida: 'Unidad',
    estado: 'Activo',
    imagen: '/assets/products/hamburguesa-especial.jpg',
  },
  {
    id: 7,
    nombre: 'Hot dog Brasileño',
    codigo_barras: '746000000007',
    descripcion: 'Salchicha premium con maíz, papitas, queso y salsas',
    departamento: 'Alimentos y Bebidas',
    categoria: 'Hot Dogs',
    subcategoria: 'Brasileño',
    marca: 'MDRPost',
    precio: 60,
    costo: 30,
    stock: 107,
    stock_minimo: 10,
    unidad_medida: 'Unidad',
    estado: 'Activo',
    imagen: '/assets/products/hotdog-brasileno.jpg',
  },
  {
    id: 8,
    nombre: 'Hot dog Clasico',
    codigo_barras: '746000000008',
    descripcion: 'Hot dog tradicional con repollo, ketchup y mayonesa',
    departamento: 'Alimentos y Bebidas',
    categoria: 'Hot Dogs',
    subcategoria: 'Clasico',
    marca: 'MDRPost',
    precio: 50,
    costo: 25,
    stock: 100,
    stock_minimo: 10,
    unidad_medida: 'Unidad',
    estado: 'Activo',
    imagen: '/assets/products/hotdog-clasico.jpg',
  },
  {
    id: 9,
    nombre: 'Nectar Sabor Pera Petit 330 Ml',
    codigo_barras: '746000000009',
    descripcion: 'Jugo néctar de pera en lata de 330ml',
    departamento: 'Alimentos y Bebidas',
    categoria: 'Bebidas',
    subcategoria: 'Néctar Pera',
    marca: 'Petit',
    precio: 45,
    costo: 25,
    stock: 100,
    stock_minimo: 10,
    unidad_medida: 'Unidad',
    estado: 'Activo',
    imagen: '/assets/products/nectar-pera.jpg',
  },
];

function sanitizarImagenesPos(prods: ErpProducto[]): ErpProducto[] {
  const localMap: Record<string, string> = {
    'batida de guineo': '/assets/products/batida-guineo.jpg',
    'batido de lechosa': '/assets/products/batido-lechosa.jpg',
    'batido de mango': '/assets/products/batido-mango.jpg',
    'hamburguesa clasica': '/assets/products/hamburguesa-clasica.jpg',
    'hamburguesa con huevo': '/assets/products/hamburguesa-huevo.jpg',
    'hamburguesa doble': '/assets/products/hamburguesa-doble.jpg',
    'hamburguesa doble especial': '/assets/products/hamburguesa-especial.jpg',
    'hot dog brasileño': '/assets/products/hotdog-brasileno.jpg',
    'hot dog clasico': '/assets/products/hotdog-clasico.jpg',
    'nectar sabor pera petit 330 ml': '/assets/products/nectar-pera.jpg',
  };
  return prods.map(p => {
    const key = (p.nombre || '').trim().toLowerCase();
    let img = localMap[key] || p.imagen;
    if (!img || img.includes('unsplash.com')) {
      for (const [k, v] of Object.entries(localMap)) {
        if (key.includes(k) || k.includes(key)) {
          img = v;
          break;
        }
      }
    }
    return { ...p, imagen: img };
  });
}

function loadSavedProducts(isDemo: boolean): ErpProducto[] {
  if (isDemo) {
    try {
      const rawDemo = localStorage.getItem('mdr_pos_demo_products');
      if (rawDemo) {
        const parsed = JSON.parse(rawDemo);
        if (Array.isArray(parsed) && parsed.length > 0) return sanitizarImagenesPos(parsed);
      }
    } catch {}
    return DEFAULT_ERP_PRODUCTS;
  }

  // MODO REAL:
  // Regla estricta: "SI no es en la demo no deben aparecer productos si no estan en la base de datos."
  try {
    const rawReal = localStorage.getItem('mdr_pos_real_products');
    if (rawReal) {
      const parsed = JSON.parse(rawReal);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const demoNames = new Set(DEFAULT_ERP_PRODUCTS.map((p) => (p.nombre || '').toLowerCase().trim()));
        const clean = parsed.filter((p) => !demoNames.has((p.nombre || '').toLowerCase().trim()));
        return sanitizarImagenesPos(clean);
      }
    }
  } catch {}
  return [];
}

function getCategoryPillInfo(cat?: string, subcat?: string) {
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

interface AdminPosViewProps {
  clientes: ClienteCalculado[];
  datosColmado: DatosColmado;
  initialModule?: PosModuleTab;
  initialClienteId?: number | null;
  onVolver: () => void;
  vibrate: (ms?: number) => void;
  showToast: (titulo: string, msj?: string, tipo?: 'success' | 'error' | 'info' | 'warning') => void;
  onVentaCompletada?: () => void;
}

export const AdminPosView: React.FC<AdminPosViewProps> = ({
  clientes,
  datosColmado,
  initialModule = 'pos',
  initialClienteId,
  onVolver,
  vibrate,
  showToast,
  onVentaCompletada,
}) => {
  // Navegación lateral del ERP POS (estilo MDRPost TSX)
  const [activeModule, setActiveModule] = useState<PosModuleTab>(initialModule);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Barra lateral desplegable (en POS) y fija permanente (en Productos y demás módulos)
  const [posSidebarCollapsed, setPosSidebarCollapsed] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('colmapp_pos_sidebar_collapsed');
      return saved !== null ? saved === 'true' : true;
    } catch {
      return true;
    }
  });

  const [isMobile, setIsMobile] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth <= 900
  );

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth <= 900);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const togglePosSidebar = () => {
    vibrate(10);
    if (isMobile || mobileMenuOpen) {
      setMobileMenuOpen(false);
      return;
    }
    setPosSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('colmapp_pos_sidebar_collapsed', String(next));
      } catch {}
      return next;
    });
  };

  // Regla estricta solicitada:
  // "La barra la quiero lateral y desplegable. CUANDO ESTE EN PRODUCTOS Y LOS DEMAS QUIERO QUE NO SEA DESPLEGABLE"
  // En móvil/tablet, el sidebar es un drawer deslizable que nunca colapsa a 66px.
  const isFixedPermanent = activeModule !== 'pos';
  const isEffectiveCollapsed = !isMobile && !isFixedPermanent && posSidebarCollapsed;

  useEffect(() => {
    setActiveModule(initialModule);
  }, [initialModule]);

  // Catálogos del POS
  const [products, setProducts] = useState<ErpProducto[]>(() => loadSavedProducts(store.isDemoSession()));
  const [categorias, setCategorias] = useState<ErpCategoriaConfig[]>(() => {
    try {
      const raw = localStorage.getItem('mdr_categorias_tsx');
      if (raw) return JSON.parse(raw);
    } catch {}
    return DEFAULT_CATEGORIAS;
  });
  const [departamentos, setDepartamentos] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('mdr_departamentos_tsx');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return DEFAULT_DEPARTAMENTOS;
  });

  const handleSaveDepartamentos = (deptos: string[]) => {
    setDepartamentos(deptos);
    try {
      localStorage.setItem('mdr_departamentos_tsx', JSON.stringify(deptos));
    } catch {}
  };
  const [proveedores, setProveedores] = useState<ErpProveedor[]>(() => {
    try {
      const raw = localStorage.getItem('mdr_proveedores_tsx');
      if (raw) return JSON.parse(raw);
    } catch {}
    return DEFAULT_PROVEEDORES;
  });

  const [combosCatalogo, setCombosCatalogo] = useState<ErpCombo[]>(() => {
    try {
      const raw = localStorage.getItem('mdr_combos_catalogo');
      if (raw) return JSON.parse(raw);
    } catch {}
    return [];
  });

  // Escuchar sincronización y creación de kits y combos en tiempo real
  useEffect(() => {
    const handleCombosUpdated = () => {
      try {
        const raw = localStorage.getItem('mdr_combos_catalogo');
        if (raw) setCombosCatalogo(JSON.parse(raw));
      } catch {}
    };
    window.addEventListener('mdr_combos_updated', handleCombosUpdated);
    window.addEventListener('storage', handleCombosUpdated);
    return () => {
      window.removeEventListener('mdr_combos_updated', handleCombosUpdated);
      window.removeEventListener('storage', handleCombosUpdated);
    };
  }, []);

  // Sincronización automática con Supabase para Almacén, Productos y Ventas
  useEffect(() => {
    const isDemo = store.isDemoSession();
    if (isDemo) {
      // En modo demostración usamos catálogo local de demo
      return;
    }

    // MODO REAL:
    // Regla estricta: "SI no es en la demo no deben aparecer productos si no estan en la base de datos."
    // Purgar claves antiguas que pudieran tener mock products cacheados
    try {
      localStorage.removeItem('mdr_pos_products_tsx');
      localStorage.removeItem('colmapp_pos_productos');
    } catch {}

    supabaseSync.fetchProductosFromSupabase().then((remotos) => {
      if (remotos !== null) {
        if (remotos.length > 0) {
          const clean = sanitizarImagenesPos(remotos);
          setProducts(clean);
          try {
            localStorage.setItem('mdr_pos_real_products', JSON.stringify(clean));
          } catch {}
        } else {
          // Si Supabase devuelve 0 productos pero en local ya tenemos productos creados,
          // no los borramos con []; intentamos subirlos a Supabase automáticamente.
          const rawLocal = localStorage.getItem('mdr_pos_real_products');
          if (rawLocal) {
            try {
              const parsed = JSON.parse(rawLocal);
              if (Array.isArray(parsed) && parsed.length > 0) {
                console.log(`[AdminPosView] Subiendo ${parsed.length} productos locales a Supabase...`);
                void supabaseSync.syncAllProductsToSupabase(parsed);
              }
            } catch {}
          }
        }
      }
    }).catch(() => {});

    supabaseSync.fetchVentasFromSupabase().then((remotas) => {
      if (remotas && remotas.length > 0) {
        setVentasHistory(remotas);
        try {
          localStorage.setItem('mdr_ventas_history_tsx', JSON.stringify(remotas));
        } catch {}
      }
    }).catch(() => {});
  }, []);

  const handleUpdateProductStock = (
    productoId: number,
    nuevoStock: number,
    nuevoCosto?: number,
    nuevoPrecio?: number,
    nuevoFactorCompra?: number,
    nuevaUnidadCompra?: string
  ) => {
    const pTarget = products.find((p) => p.id === productoId);
    if (pTarget) {
      const precioAnterior = Number(pTarget.precio || 0);
      const costoAnterior = Number(pTarget.costo || 0);
      const precioNuevo = nuevoPrecio !== undefined ? Number(nuevoPrecio) : precioAnterior;
      const costoNuevo = nuevoCosto !== undefined ? Number(nuevoCosto) : costoAnterior;

      if ((nuevoPrecio !== undefined && precioNuevo !== precioAnterior) ||
          (nuevoCosto !== undefined && costoNuevo !== costoAnterior)) {
        store.registrarCambioPrecio({
          producto_id: pTarget.id,
          producto_nombre: pTarget.nombre,
          precio_anterior: precioAnterior,
          precio_nuevo: precioNuevo,
          costo_anterior: costoAnterior,
          costo_nuevo: costoNuevo,
          usuario: store.getActiveAdminUser().nombre,
          motivo: 'Ajuste de inventario/stock'
        });
      }

      if (!store.isDemoSession()) {
        void supabaseSync.syncProductToSupabase({
          ...pTarget,
          stock: nuevoStock,
          costo: nuevoCosto !== undefined ? nuevoCosto : pTarget.costo,
          costo_bruto: nuevoCosto !== undefined && (nuevoFactorCompra || pTarget.factor_compra)
            ? nuevoCosto * (nuevoFactorCompra || pTarget.factor_compra || 1)
            : pTarget.costo_bruto,
          precio: nuevoPrecio !== undefined ? nuevoPrecio : pTarget.precio,
          factor_compra: nuevoFactorCompra !== undefined ? nuevoFactorCompra : pTarget.factor_compra,
          unidad_compra: nuevaUnidadCompra !== undefined ? nuevaUnidadCompra : pTarget.unidad_compra,
        });
      }
    }
    setProducts((prev) => {
      const updated = prev.map((p) => {
        if (p.id === productoId) {
          return {
            ...p,
            stock: nuevoStock,
            costo: nuevoCosto !== undefined ? nuevoCosto : p.costo,
            costo_bruto: nuevoCosto !== undefined && (nuevoFactorCompra || p.factor_compra)
              ? nuevoCosto * (nuevoFactorCompra || p.factor_compra || 1)
              : p.costo_bruto,
            precio: nuevoPrecio !== undefined ? nuevoPrecio : p.precio,
            factor_compra: nuevoFactorCompra !== undefined ? nuevoFactorCompra : p.factor_compra,
            unidad_compra: nuevaUnidadCompra !== undefined ? nuevaUnidadCompra : p.unidad_compra,
          };
        }
        return p;
      });
      try {
        const storageKey = store.isDemoSession() ? 'mdr_pos_demo_products' : 'mdr_pos_real_products';
        localStorage.setItem(storageKey, JSON.stringify(updated));
      } catch {}
      return updated;
    });
  };

  const handleSaveProveedor = (prov: ErpProveedor) => {
    setProveedores((prev) => {
      const exists = prev.some((p) => p.id === prov.id);
      const updated = exists ? prev.map((p) => (p.id === prov.id ? prov : p)) : [prov, ...prev];
      try {
        localStorage.setItem('mdr_proveedores_tsx', JSON.stringify(updated));
      } catch {}
      return updated;
    });
  };

  const handleDeleteProveedor = (id: number) => {
    setProveedores((prev) => {
      const updated = prev.filter((p) => p.id !== id);
      try {
        localStorage.setItem('mdr_proveedores_tsx', JSON.stringify(updated));
      } catch {}
      return updated;
    });
  };

  const handleSaveCategorias = (cats: ErpCategoriaConfig[]) => {
    setCategorias(cats);
    try {
      localStorage.setItem('mdr_categorias_tsx', JSON.stringify(cats));
    } catch {}
  };

  const openFormScanner = (callback: (code: string) => void) => {
    setScannerTarget('form');
    setFormScannerCallback(() => callback);
    setScannerOpen(true);
  };

  // Sincronización de Productos con Google Sheets (.gs)
  const [sheetsModalOpen, setSheetsModalOpen] = useState(false);
  const [sheetsUrl, setSheetsUrl] = useState<string>(() => {
    return localStorage.getItem('colmapp_pos_sheets_url') || store.getWebAppUrl() || '';
  });
  const [sheetsSyncing, setSheetsSyncing] = useState(false);

  const callPosSheetsApi = async (action: string, payload: Record<string, any> = {}, customUrl?: string) => {
    const targetUrl = (customUrl ?? sheetsUrl).trim();
    if (!targetUrl) return null;
    try {
      if (action === 'getProductos') {
        const sep = targetUrl.includes('?') ? '&' : '?';
        const res = await fetch(`${targetUrl}${sep}action=getProductos&_t=${Date.now()}`, {
          method: 'GET',
          redirect: 'follow',
        });
        return await res.json();
      }
      const res = await fetch(targetUrl, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action, ...payload }),
      });
      return await res.json();
    } catch (err) {
      console.warn('Error sincronizando productos con Google Sheets:', err);
      return null;
    }
  };

  useEffect(() => {
    try {
      const storageKey = store.isDemoSession() ? 'mdr_pos_demo_products' : 'mdr_pos_real_products';
      localStorage.setItem(storageKey, JSON.stringify(products));
    } catch {}
  }, [products]);

  // Al iniciar, si hay URL de Google Sheets configurada, descarga el catálogo actualizado
  useEffect(() => {
    const url = (localStorage.getItem('colmapp_pos_sheets_url') || store.getWebAppUrl() || '').trim();
    if (!url) return;
    callPosSheetsApi('getProductos', {}, url).then((res) => {
      if (res && res.success && Array.isArray(res.productos) && res.productos.length > 0) {
        setProducts(res.productos);
        if (!store.isDemoSession()) {
          void supabaseSync.syncAllProductsToSupabase(res.productos);
        }
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Verificador periódico de respaldos automáticos en la nube (Google Drive / Dropbox)
  useEffect(() => {
    if (!products || products.length === 0) return;

    const checkBackup = () => {
      void cloudBackupService.checkAndRunScheduledBackup(products).then((res) => {
        if (res.executed && res.success) {
          triggerPosToast(res.mensaje || '☁️ Respaldo automático en la nube completado', 'success');
        }
      });
    };

    const initialTimer = setTimeout(checkBackup, 8000);
    const intervalTimer = setInterval(checkBackup, 10 * 60 * 1000);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(intervalTimer);
    };
  }, [products]);

  // Filtros 2x2 desplegables (idénticos a PosView.tsx de ERP_MDRPOST_TSX)
  const [search, setSearch] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [deptoFilter, setDeptoFilter] = useState('all');
  const [catFilter, setCatFilter] = useState('all');
  const [marcaFilter, setMarcaFilter] = useState('all');
  const [subFilter, setSubFilter] = useState('all');
  const [showDescriptions, setShowDescriptions] = useState(false);
  const [zoomLevel, setZoomLevel] = useState<number>(100);
  const [flashProductId, setFlashProductId] = useState<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);

  const activeFiltersCount =
    (deptoFilter !== 'all' ? 1 : 0) +
    (catFilter !== 'all' ? 1 : 0) +
    (marcaFilter !== 'all' ? 1 : 0) +
    (subFilter !== 'all' ? 1 : 0);

  // Mobile Tab: 'productos' | 'ticket'
  const [mobileTab, setMobileTab] = useState<'productos' | 'ticket'>('productos');

  // Carrito y Ticket
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedClient, setSelectedClient] = useState<ClienteCalculado | null>(() => {
    if (initialClienteId) {
      return clientes.find((c) => c.id === initialClienteId) || null;
    }
    return null;
  });
  const [discountVal, setDiscountVal] = useState<number>(0);
  const [discountType, setDiscountType] = useState<'pct' | 'fixed'>('pct');
  const [itbisEnabled, setItbisEnabled] = useState<boolean>(() => {
    try {
      const v = localStorage.getItem('colmapp_itbis_enabled');
      return v === null ? true : v === 'true';
    } catch {
      return true;
    }
  });

  const [itbisRate, setItbisRate] = useState<number>(() => {
    try {
      const v = localStorage.getItem('colmapp_itbis_rate');
      return v !== null ? Number(v) : 18;
    } catch {
      return 18;
    }
  });

  const taxRate = itbisEnabled ? itbisRate : 0;
  const setTaxRate = (val: number | ((prev: number) => number)) => {
    const next = typeof val === 'function' ? val(taxRate) : val;
    if (next <= 0) {
      setItbisEnabled(false);
      try { localStorage.setItem('colmapp_itbis_enabled', 'false'); } catch {}
    } else {
      setItbisEnabled(true);
      setItbisRate(next);
      try {
        localStorage.setItem('colmapp_itbis_enabled', 'true');
        localStorage.setItem('colmapp_itbis_rate', String(next));
      } catch {}
    }
  };
  const [ticketNum, setTicketNum] = useState<number>(() => {
    const seq = parseInt(localStorage.getItem('colmapp_pos_ticket_seq') || '1', 10);
    return isNaN(seq) ? 1 : seq;
  });

  // Tickets en pausa (idéntico a mdr_held_tickets_tsx)
  const [heldTickets, setHeldTickets] = useState<HeldTicket[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('mdr_held_tickets_tsx') || '[]');
    } catch {
      return [];
    }
  });
  const [showHeldModal, setShowHeldModal] = useState(false);

  // Cotizaciones y Ventas guardadas localmente
  const [cotizaciones, setCotizaciones] = useState<ErpCotizacion[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('mdr_cotizaciones_tsx') || '[]');
    } catch {
      return [];
    }
  });
  const [ventasHistory, setVentasHistory] = useState<ErpVenta[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('mdr_ventas_history_tsx') || '[]');
    } catch {
      return [];
    }
  });

  // Modales del POS
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerTarget, setScannerTarget] = useState<'pos' | 'form'>('pos');
  const [formScannerCallback, setFormScannerCallback] = useState<(code: string) => void>(() => () => {});

  const [clientModalOpen, setClientModalOpen] = useState(false);
  const [clientModalMode, setClientModalMode] = useState<'nombre' | 'qr' | 'nfc'>('nombre');
  const [clientSearch, setClientSearch] = useState('');
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [payMethod, setPayMethod] = useState<'Efectivo' | 'Tarjeta' | 'Transferencia' | 'Crédito'>('Efectivo');
  const [cashReceived, setCashReceived] = useState<string>('');
  const [processingSale, setProcessingSale] = useState(false);

  // Estados y referencias para Escáner QR de Clientes y Lector NFC en POS
  const [qrCameraActive, setQrCameraActive] = useState(false);
  const [qrCameraError, setQrCameraError] = useState<string | null>(null);
  const [manualQrInput, setManualQrInput] = useState('');
  const qrVideoRef = useRef<HTMLVideoElement | null>(null);
  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const qrAnimRef = useRef<number | null>(null);
  const qrFileInputRef = useRef<HTMLInputElement | null>(null);

  const [nfcReading, setNfcReading] = useState(false);
  const [nfcError, setNfcError] = useState<string | null>(null);
  const [nfcSupported, setNfcSupported] = useState(false);
  const [manualNfcInput, setManualNfcInput] = useState('');
  const nfcReaderRef = useRef<NfcReader | null>(null);
  const clientesRef = useRef<ClienteCalculado[]>(clientes);
  useEffect(() => {
    clientesRef.current = clientes;
  }, [clientes]);

  // Modal de Crear / Editar Producto (ProductFormModal de ERP_MDRPOST_TSX)
  const [productModalOpen, setProductModalOpen] = useState(false);
  const productModalOpenRef = useRef(false);
  useEffect(() => {
    productModalOpenRef.current = productModalOpen;
  }, [productModalOpen]);
  const [editingProduct, setEditingProduct] = useState<ErpProducto | null>(null);
  const [productToDelete, setProductToDelete] = useState<ErpProducto | null>(null);
  const [supabaseProductSyncing, setSupabaseProductSyncing] = useState(false);
  const [priceHistoryModalOpen, setPriceHistoryModalOpen] = useState(false);
  const [priceHistoryProduct, setPriceHistoryProduct] = useState<ErpProducto | null>(null);
  const [excelModalOpen, setExcelModalOpen] = useState(false);

  // Modo Pistola Móvil (Receptor Inalámbrico)
  const [pistolaModalOpen, setPistolaModalOpen] = useState(false);
  const [pistolaCode, setPistolaCode] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('colmapp_pistola_pin');
      return saved || pistolaService.generatePairingCode();
    } catch {
      return pistolaService.generatePairingCode();
    }
  });
  const [pistolaStatus, setPistolaStatus] = useState<PistolaStatus>({
    paired: false,
    pairingCode: null,
    role: 'receptor',
  });

  const activeModuleRef = useRef(activeModule);
  useEffect(() => {
    activeModuleRef.current = activeModule;
  }, [activeModule]);

  const productsRef = useRef(products);
  useEffect(() => {
    productsRef.current = products;
  }, [products]);

  const handleGenerateNewPistolaCode = () => {
    const nuevo = pistolaService.generatePairingCode();
    setPistolaCode(nuevo);
    try {
      localStorage.setItem('colmapp_pistola_pin', nuevo);
    } catch {}
  };

  const handleSyncAllProductsSupabase = async () => {
    if (store.isDemoSession()) {
      triggerPosToast('En modo demostración no se sincroniza con la nube', 'info');
      return;
    }
    if (products.length === 0) {
      triggerPosToast('No hay productos para sincronizar con Supabase', 'info');
      return;
    }
    setSupabaseProductSyncing(true);
    try {
      const res = await supabaseSync.syncAllProductsToSupabase(products);
      if (res.success) {
        triggerPosToast(`☁️ ¡${res.count} productos sincronizados con Supabase!`, 'success');
      } else {
        triggerPosToast(`❌ Error al sincronizar con Supabase: ${res.error || 'Acceso denegado (RLS)'}`, 'error');
      }
    } catch (e: any) {
      triggerPosToast(`❌ Error: ${e?.message || e}`, 'error');
    } finally {
      setSupabaseProductSyncing(false);
    }
  };

  // Filtros en vistas secundarias (Productos, Cotizaciones, Historial)
  const [prodTableSearch, setProdTableSearch] = useState('');
  const [prodCatFilter, setProdCatFilter] = useState('Todas');
  const [prodSubCatFilter, setProdSubCatFilter] = useState('Todas');
  const [prodMarcaFilter, setProdMarcaFilter] = useState('Todas');
  const [prodEstadoFilter, setProdEstadoFilter] = useState<'Todos' | 'Activo' | 'Inactivo'>('Todos');

  const allSubcategorias = useMemo(() => {
    const set = new Set<string>();
    categorias.forEach((c) => (c.subcategorias || []).forEach((s) => set.add(s)));
    return Array.from(set);
  }, [categorias]);

  const allTableMarcas = useMemo(() => {
    const set = new Set<string>();
    categorias.forEach((c) => (c.marcas || []).forEach((m) => set.add(m)));
    products.forEach((p) => {
      if (p.marca) set.add(p.marca);
    });
    return Array.from(set);
  }, [categorias, products]);

  const filteredTableProducts = useMemo(() => {
    const q = prodTableSearch.toLowerCase().trim();
    return products.filter((p) => {
      if (prodCatFilter !== 'Todas' && p.categoria !== prodCatFilter) return false;
      if (prodSubCatFilter !== 'Todas' && p.subcategoria !== prodSubCatFilter) return false;
      if (prodMarcaFilter !== 'Todas' && p.marca !== prodMarcaFilter) return false;
      if (prodEstadoFilter === 'Activo' && p.estado === 'Inactivo') return false;
      if (prodEstadoFilter === 'Inactivo' && p.estado !== 'Inactivo') return false;
      if (!q) return true;
      return (
        p.nombre.toLowerCase().includes(q) ||
        String(p.codigo_barras || '').toLowerCase().includes(q) ||
        String(p.categoria || '').toLowerCase().includes(q) ||
        String(p.marca || '').toLowerCase().includes(q) ||
        String(p.id) === q
      );
    });
  }, [products, prodTableSearch, prodCatFilter, prodSubCatFilter, prodMarcaFilter, prodEstadoFilter]);
  const [cotSearch, setCotSearch] = useState('');
  const [histSearch, setHistSearch] = useState('');
  const [histDesde, setHistDesde] = useState('');
  const [histHasta, setHistHasta] = useState(() => obtenerFechaLocalIso());
  const [selectedVentaModal, setSelectedVentaModal] = useState<ErpVenta | null>(null);

  // Toast propio de PosView.tsx
  const [toastMsg, setToastMsg] = useState<{ text: string; type: 'success' | 'error' | 'info' } | null>(null);
  const triggerPosToast = (text: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg(null), 2800);
  };

  // Pre-cargar cliente si se navegó desde el detalle del cliente
  useEffect(() => {
    if (initialClienteId) {
      const cli = clientes.find((c) => c.id === initialClienteId);
      if (cli) {
        setSelectedClient(cli);
        setPayMethod('Crédito');
        setActiveModule('pos');
        triggerPosToast(`👤 Cliente cargado: ${cli.nombre}`, 'success');
      }
    }
  }, [initialClienteId, clientes]);

  // Asignar cliente identificado por QR o NFC
  const handleAssignDetectedClient = (cli: ClienteCalculado, source: 'qr' | 'nfc') => {
    vibrate(40);
    setSelectedClient(cli);
    setPayMethod('Crédito');
    setClientModalOpen(false);
    setQrCameraError(null);
    setNfcError(null);
    triggerPosToast(
      `${source === 'nfc' ? '📡' : '📷'} Cliente asignado (${source.toUpperCase()}): ${cli.nombre}`,
      'success'
    );
  };

  // Buscar cliente por código QR (cuenta, JSON, ID, teléfono, código QR, nombre o apodo)
  const processClientQrCode = (rawQr: string) => {
    const clean = (rawQr || '').trim();
    if (!clean) return;
    const pool = clientesRef.current;
    const normCuenta = (s: string) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const cuentaDe = (c: ClienteCalculado) => c.numeroCuenta || generarNumeroCuentaCliente(c.id);

    let encontrado: ClienteCalculado | undefined;

    try {
      const parsed = JSON.parse(clean);
      const cuentaJson = parsed?.numeroCuenta || parsed?.numero_cuenta || parsed?.cuenta;
      if (cuentaJson) {
        const normC = normCuenta(String(cuentaJson));
        encontrado = pool.find((c) => normCuenta(cuentaDe(c)) === normC);
      }
      if (!encontrado && parsed?.id) {
        encontrado = pool.find((c) => c.id === Number(parsed.id));
      }
      if (!encontrado && parsed?.telefono) {
        const tel = String(parsed.telefono).replace(/[^0-9]/g, '');
        encontrado = pool.find((c) => c.telefono.replace(/[^0-9]/g, '') === tel);
      }
    } catch {
      // Texto plano
    }

    if (!encontrado) {
      const cleanNorm = normCuenta(clean);
      encontrado = pool.find((c) => {
        const cuenta = normCuenta(cuentaDe(c));
        return !!cuenta && (cleanNorm === cuenta || (cuenta.length >= 6 && cleanNorm.includes(cuenta)));
      });
    }

    if (!encontrado) {
      encontrado = pool.find((c) => {
        const idStr = String(c.id);
        const telLimpio = (c.telefono || '').replace(/[^0-9]/g, '');
        return (
          clean === idStr ||
          clean === `#${idStr}` ||
          clean.toUpperCase() === `CLIENTE:${idStr}` ||
          clean.toUpperCase().includes(`QR-${idStr}`) ||
          clean.toUpperCase().includes(`CLIENTE-${idStr}`) ||
          (c.codigoQR && clean.toLowerCase() === c.codigoQR.toLowerCase()) ||
          (telLimpio.length >= 7 && clean.includes(telLimpio)) ||
          clean.toLowerCase() === c.nombre.toLowerCase() ||
          (c.apodo && clean.toLowerCase() === c.apodo.toLowerCase())
        );
      });
    }

    if (encontrado) {
      stopClientQrCamera();
      handleAssignDetectedClient(encontrado, 'qr');
    } else {
      setQrCameraError(`QR leído ("${clean.slice(0, 28)}"), pero no coincide con ningún cliente.`);
      triggerPosToast('Código QR no corresponde a ningún cliente', 'error');
    }
  };

  // Buscar cliente por lectura NFC (UID, cuenta, identificadores, teléfono, ID)
  const processClientNfcPayload = (payload: string, serialNumber?: string) => {
    const cleanPayload = (payload || '').trim().toLowerCase();
    const cleanSerial = (serialNumber || '').trim().toLowerCase();
    if (!cleanPayload && !cleanSerial) return;

    const pool = clientesRef.current;
    const norm = (s: string) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const normPayload = norm(cleanPayload);
    const normSerial = norm(cleanSerial);
    const cuentaDe = (c: ClienteCalculado) => norm(c.numeroCuenta || generarNumeroCuentaCliente(c.id));

    let encontrado = pool.find((c) => {
      const cuenta = cuentaDe(c);
      return cuenta.length >= 6 && (normPayload === cuenta || normPayload.includes(cuenta));
    });

    if (!encontrado) {
      encontrado = pool.find((c) => {
        const idStr = String(c.id);
        const tel = (c.telefono || '').replace(/[^0-9]/g, '');
        const uid = (c.nfcUid || '').toLowerCase();
        const normUid = norm(c.nfcUid || '');
        const tieneNfcIdent = c.identificadores?.some(
          (idItem) =>
            idItem.tipo === 'NFC' &&
            norm(idItem.valor) &&
            (normPayload.includes(norm(idItem.valor)) || normSerial.includes(norm(idItem.valor)))
        );

        return (
          tieneNfcIdent ||
          (normUid &&
            (normPayload === normUid ||
              normSerial === normUid ||
              normPayload.includes(normUid) ||
              normSerial.includes(normUid))) ||
          (uid && (cleanPayload.includes(uid) || cleanSerial.includes(uid))) ||
          cleanPayload.includes(`cliente:${idStr}`) ||
          cleanPayload.includes(`nfc-${idStr}`) ||
          cleanPayload === idStr ||
          (norm(idStr) && normPayload === norm(idStr)) ||
          (tel.length >= 7 && (cleanPayload.includes(tel) || normPayload.includes(tel))) ||
          cleanPayload.includes(c.nombre.toLowerCase()) ||
          (c.apodo && cleanPayload.includes(c.apodo.toLowerCase()))
        );
      });
    }

    if (encontrado) {
      handleAssignDetectedClient(encontrado, 'nfc');
    } else {
      const tagDisplay = (serialNumber || payload).slice(0, 22);
      setNfcError(`Tag NFC (${tagDisplay}) no está vinculado a ningún cliente.`);
      triggerPosToast(`Tag NFC (${tagDisplay}) sin cliente asignado`, 'error');
    }
  };

  // Cámara QR de clientes
  const stopClientQrCamera = () => {
    if (qrAnimRef.current) {
      cancelAnimationFrame(qrAnimRef.current);
      qrAnimRef.current = null;
    }
    if (qrVideoRef.current && qrVideoRef.current.srcObject) {
      const stream = qrVideoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((t) => t.stop());
      qrVideoRef.current.srcObject = null;
    }
    setQrCameraActive(false);
  };

  const scanClientQrLoop = () => {
    if (
      !qrVideoRef.current ||
      !qrCanvasRef.current ||
      qrVideoRef.current.readyState !== qrVideoRef.current.HAVE_ENOUGH_DATA
    ) {
      qrAnimRef.current = requestAnimationFrame(scanClientQrLoop);
      return;
    }
    const video = qrVideoRef.current;
    const canvas = qrCanvasRef.current;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: 'dontInvert',
      });
      if (code && code.data) {
        processClientQrCode(code.data);
        return;
      }
    }
    qrAnimRef.current = requestAnimationFrame(scanClientQrLoop);
  };

  const startClientQrCamera = async () => {
    setQrCameraError(null);
    stopClientQrCamera();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
      });
      if (qrVideoRef.current) {
        qrVideoRef.current.srcObject = stream;
        qrVideoRef.current.setAttribute('playsinline', 'true');
        await qrVideoRef.current.play();
        setQrCameraActive(true);
        scanClientQrLoop();
      }
    } catch {
      setQrCameraError('No se pudo acceder a la cámara. Puedes subir una imagen QR o escribir el código.');
      setQrCameraActive(false);
    }
  };

  const handleClientQrFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0);
          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(imgData.data, imgData.width, imgData.height);
          if (code && code.data) {
            processClientQrCode(code.data);
          } else {
            setQrCameraError('No se detectó un código QR legible en la imagen seleccionada.');
          }
        }
      };
      img.src = ev.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  // Iniciar / Reiniciar Lector NFC en POS
  const startPosNfcReader = async () => {
    setNfcError(null);
    setNfcReading(true);
    nfcReaderRef.current?.stop();
    nfcReaderRef.current = null;

    if (isNfcAvailable()) {
      try {
        nfcReaderRef.current = await startNfcRead(
          (uid, raw) => {
            const combined = [uid, raw].filter(Boolean).join(' ').trim();
            processClientNfcPayload(combined || uid, uid);
          },
          (errMsg) => {
            setNfcError(errMsg);
          }
        );
      } catch {}
    }
  };

  // Mantener NFC activo en el POS (especialmente en Finalizar Venta y Asignar Cliente)
  useEffect(() => {
    setNfcSupported(isNfcAvailable());
    void startPosNfcReader();

    const onGlobalPosNfc = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail?.cliente) {
        handleAssignDetectedClient(detail.cliente as ClienteCalculado, 'nfc');
      } else if (detail?.payload || detail?.serial) {
        processClientNfcPayload(detail.payload || '', detail.serial || '');
      }
    };

    window.addEventListener('colmapp_pos_nfc_client', onGlobalPosNfc);
    return () => {
      window.removeEventListener('colmapp_pos_nfc_client', onGlobalPosNfc);
      nfcReaderRef.current?.stop();
      nfcReaderRef.current = null;
      stopClientQrCamera();
    };
  }, []);

  // Activar cámara QR automáticamente cuando se abre el modal de cliente en modo 'qr', y asegurar NFC en 'paymentModalOpen' o 'clientModalOpen'
  useEffect(() => {
    if (clientModalOpen && clientModalMode === 'qr') {
      void startClientQrCamera();
    } else {
      stopClientQrCamera();
    }
    if (clientModalOpen || paymentModalOpen) {
      setNfcReading(true);
      void startPosNfcReader();
    }
    return () => {
      stopClientQrCamera();
    };
  }, [clientModalOpen, clientModalMode, paymentModalOpen]);

  const saveHeldToStorage = (list: HeldTicket[]) => {
    setHeldTickets(list);
    try {
      localStorage.setItem('mdr_held_tickets_tsx', JSON.stringify(list));
    } catch {}
  };

  const fmt = (n: number) =>
    'RD$ ' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  // Generar productos POS para los kits y combos activos con validación dinámica de stock según sus componentes
  const comboProducts = useMemo(() => {
    return combosCatalogo
      .filter((combo) => combo.activo !== false)
      .map((combo) => {
        // Cálculo del stock disponible dinámico según los productos componentes
        let minPossible = Infinity;
        if (!combo.items || combo.items.length === 0) {
          minPossible = 0;
        } else {
          for (const it of combo.items) {
            const compProd = products.find((p) => p.id === it.productoId);
            const compStock = compProd ? Number(compProd.stock || 0) : 0;
            const required = Number(it.cantidad || 1);
            if (required <= 0) continue;
            const possible = Math.floor(compStock / required);
            if (possible < minPossible) {
              minPossible = possible;
            }
          }
        }
        if (minPossible === Infinity) minPossible = 0;

        // Si el combo tiene límite / cupo configurado, el stock final no puede superar el cupo disponible restante
        let stockFinal = Math.max(0, minPossible);
        if (combo.usarLimiteStock && combo.stockDisponible !== undefined) {
          stockFinal = Math.min(stockFinal, Math.max(0, combo.stockDisponible));
        }

        // ID numérico único seguro para el combo (> 9000000)
        let numId: number;
        if (typeof combo.id === 'number') {
          numId = combo.id > 9000000 ? combo.id : 9000000 + combo.id;
        } else {
          const digits = String(combo.id).replace(/\D/g, '');
          if (digits.length > 0) {
            numId = 9000000 + parseInt(digits.slice(-6), 10);
          } else {
            let hash = 0;
            for (let i = 0; i < combo.id.length; i++) {
              hash = ((hash << 5) - hash) + combo.id.charCodeAt(i);
              hash |= 0;
            }
            numId = 9000000 + Math.abs(hash % 900000);
          }
        }

        const prodCombo: ErpProducto & {
          es_combo?: boolean;
          combo_id?: string | number;
          combo_items?: ComboItemComponente[];
        } = {
          id: numId,
          nombre: combo.nombre,
          codigo_barras: combo.codigo,
          descripcion:
            combo.descripcion ||
            `Kit con ${combo.items.length} productos: ${combo.items.map((it) => `${it.cantidad}x ${it.productoNombre}`).join(', ')}`,
          departamento: 'Kits y Combos',
          categoria: combo.categoria || 'Combos',
          subcategoria: 'Combos',
          marca: 'Kit / Combo',
          precio: combo.precioCombo,
          costo: combo.costoTotal,
          stock: stockFinal,
          estado: 'Activo',
          imagen: combo.imagen || '',
          es_combo: true,
          combo_id: combo.id,
          combo_items: combo.items,
        };
        return prodCombo;
      });
  }, [combosCatalogo, products]);

  // Listas únicas para selectores (incluye combos activos en primer plano y productos regulares)
  const activeProducts = useMemo(() => {
    const regular = products.filter((p) => p.estado !== 'Inactivo');
    return [...comboProducts, ...regular];
  }, [products, comboProducts]);

  const inactiveCategoryNames = useMemo(() => {
    const set = new Set<string>();
    categorias.forEach((c) => {
      if ((c as any).activa === false || (c as any).estado === 'Inactivo') {
        if (c.nombre) set.add(c.nombre.trim().toLowerCase());
      }
    });
    return set;
  }, [categorias]);

  const activeCategorias = useMemo(() => {
    return categorias.filter((c) => (c as any).activa !== false && (c as any).estado !== 'Inactivo');
  }, [categorias]);

  const allMarcas = useMemo(
    () => Array.from(new Set(activeProducts.map((p) => p.marca).filter(Boolean) as string[])).sort(),
    [activeProducts]
  );
  const allSubcats = useMemo(
    () => Array.from(new Set(activeProducts.map((p) => p.subcategoria).filter(Boolean) as string[])).sort(),
    [activeProducts]
  );
  const allCategoriasNames = useMemo(() => {
    const set = new Set<string>();
    activeCategorias.forEach((c) => {
      if (c.nombre) set.add(c.nombre);
    });
    activeProducts.forEach((p) => {
      const catName = (p.categoria || '').trim();
      if (catName && !inactiveCategoryNames.has(catName.toLowerCase())) {
        set.add(p.categoria!);
      }
    });
    return Array.from(set).sort();
  }, [activeCategorias, activeProducts, inactiveCategoryNames]);

  // Productos filtrados para la grilla POS (oculta automáticamente productos de categorías inactivas)
  const filteredProducts = useMemo(() => {
    return activeProducts.filter((p) => {
      const catName = (p.categoria || '').trim().toLowerCase();
      if (catName && inactiveCategoryNames.has(catName)) {
        return false;
      }
      if (deptoFilter !== 'all' && (p.departamento || '') !== deptoFilter) return false;
      if (catFilter !== 'all' && (p.categoria || '') !== catFilter) return false;
      if (marcaFilter !== 'all' && (p.marca || '') !== marcaFilter) return false;
      if (subFilter !== 'all' && (p.subcategoria || '') !== subFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase().trim();
        const matchName = (p.nombre || '').toLowerCase().includes(q);
        const matchCode = String(p.codigo_barras || '').toLowerCase().includes(q);
        const matchDesc = (p.descripcion || '').toLowerCase().includes(q);
        if (!matchName && !matchCode && !matchDesc) return false;
      }
      return true;
    });
  }, [activeProducts, inactiveCategoryNames, deptoFilter, catFilter, marcaFilter, subFilter, search]);

  // Agregar al carrito (Soporta cantidad personalizada desde Pistola Móvil)
  const addToCart = (prod: ErpProducto, qtyToAdd = 1) => {
    const qToAdd = Math.max(1, qtyToAdd);
    if (Number(prod.stock || 0) <= 0) {
      triggerPosToast(`"${prod.nombre}" sin stock disponible`, 'error');
      return;
    }
    vibrate(10);
    setCart((prev) => {
      const idx = prev.findIndex((item) => item.producto.id === prod.id);
      if (idx >= 0) {
        const currentQty = prev[idx].cantidad;
        if (currentQty + qToAdd > Number(prod.stock || 0)) {
          triggerPosToast(`Stock máximo alcanzado (${prod.stock})`, 'error');
          return prev;
        }
        const copy = [...prev];
        copy[idx] = { ...copy[idx], cantidad: currentQty + qToAdd };
        return copy;
      }
      const initialQty = Math.min(qToAdd, Number(prod.stock || 0));
      return [...prev, { producto: prod, cantidad: initialQty, precioUnitario: Number(prod.precio || 0) }];
    });
  };

  const updateCartQty = (productId: number, delta: number) => {
    vibrate(8);
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.producto.id !== productId) return item;
          const nextQty = item.cantidad + delta;
          if (nextQty <= 0) return null;
          if (nextQty > Number(item.producto.stock || 0)) {
            triggerPosToast(`Stock máximo: ${item.producto.stock}`, 'error');
            return item;
          }
          return { ...item, cantidad: nextQty };
        })
        .filter(Boolean) as CartItem[]
    );
  };

  const removeFromCart = (productId: number) => {
    vibrate(12);
    setCart((prev) => prev.filter((i) => i.producto.id !== productId));
  };

  // Totales financieros
  const subtotal = useMemo(
    () => cart.reduce((acc, item) => acc + item.cantidad * item.precioUnitario, 0),
    [cart]
  );

  const discountAmount = useMemo(() => {
    if (!discountVal || discountVal <= 0) return 0;
    if (discountType === 'pct') {
      return Math.min(subtotal, subtotal * (Math.min(100, discountVal) / 100));
    }
    return Math.min(subtotal, discountVal);
  }, [subtotal, discountVal, discountType]);

  const taxableBase = Math.max(0, subtotal - discountAmount);
  const taxAmount = taxableBase * (taxRate / 100);
  const grandTotal = taxableBase + taxAmount;
  const totalItemsCount = cart.reduce((acc, i) => acc + i.cantidad, 0);

  // Escanear código de barras en POS (Modo continuo: no se cierra salvo que sea para el formulario)
  const handleBarcodeScan = (code: string) => {
    const clean = code.trim();
    if (scannerTarget === 'form') {
      setScannerOpen(false);
      formScannerCallback(clean);
      return;
    }
    const match = activeProducts.find(
      (p) => String(p.codigo_barras || '').trim() === clean || String(p.id) === clean
    );
    if (match) {
      addToCart(match);
      triggerPosToast(`+1 ${match.nombre} agregado`, 'success');
    } else {
      setSearch(clean);
      triggerPosToast(`Código "${clean}" no encontrado en catálogo`, 'info');
    }
  };

  // Receptor Inalámbrico de Pistola Móvil (Supabase Realtime + BroadcastChannel)
  useEffect(() => {
    pistolaService.setContext(activeModule === 'pos' ? 'pos' : 'inventario');
  }, [activeModule]);

  useEffect(() => {
    pistolaService.initReceiver(
      pistolaCode,
      async (scan: PistolaScanPayload): Promise<PistolaScanAck> => {
        const cleanCode = (scan.code || '').trim();
        const qty = Math.max(1, scan.cantidad || 1);
        const currentModule = activeModuleRef.current;
        const currentProducts = productsRef.current;

        // 1. PRIORIDAD: Si la ficha de Crear o Editar Producto está abierta en pantalla,
        // rellenar únicamente el código de barras sin borrar los datos ya escritos
        if (productModalOpenRef.current) {
          window.dispatchEvent(
            new CustomEvent('colmapp_set_barcode', { detail: { code: cleanCode } })
          );
          if (typeof formScannerCallback === 'function') {
            try {
              formScannerCallback(cleanCode);
            } catch {}
          }
          triggerPosToast(`🔫 [Pistola] Código "${cleanCode}" asignado a la ficha del producto`, 'success');
          return {
            scanId: scan.scanId,
            success: true,
            code: cleanCode,
            cantidad: qty,
            contexto: 'inventario',
            mensaje: `Código ${cleanCode} asignado a la ficha`,
          };
        }

        const match = currentProducts.find(
          (p) => String(p.codigo_barras || '').trim() === cleanCode || String(p.id) === cleanCode
        );

        // 2. CONTEXTO: Punto de Venta (Ventas en caja)
        if (currentModule === 'pos') {
          if (match) {
            addToCart(match, qty);
            const unitPrice = Number(match.precio) || 0;
            const totalItem = unitPrice * qty;
            triggerPosToast(`🔫 [Pistola] +${qty} ${match.nombre} agregado ($${totalItem.toLocaleString()})`, 'success');
            return {
              scanId: scan.scanId,
              success: true,
              code: cleanCode,
              cantidad: qty,
              productoNombre: match.nombre,
              precioUnitario: unitPrice,
              total: totalItem,
              contexto: 'pos',
              mensaje: 'Agregado al ticket de venta',
            };
          } else {
            triggerPosToast(`🔫 [Pistola] Código "${cleanCode}" no encontrado`, 'error');
            return {
              scanId: scan.scanId,
              success: false,
              code: cleanCode,
              cantidad: qty,
              contexto: 'pos',
              mensaje: 'Producto no encontrado en catálogo',
            };
          }
        }

        // 3. CONTEXTO: Registrar Movimientos de Inventario (Entradas, Salidas, Ajustes)
        if (currentModule === 'movimientos') {
          window.dispatchEvent(
            new CustomEvent('colmapp_movimiento_scan', {
              detail: { code: cleanCode, cantidad: qty },
            })
          );
          if (match) {
            triggerPosToast(`🔫 [Pistola] Movimiento: ${match.nombre} seleccionado (x${qty})`, 'success');
            const unitPrice = Number(match.precio) || 0;
            return {
              scanId: scan.scanId,
              success: true,
              code: cleanCode,
              cantidad: qty,
              productoNombre: match.nombre,
              precioUnitario: unitPrice,
              total: unitPrice * qty,
              contexto: 'inventario',
              mensaje: `Seleccionado en movimiento: ${match.nombre}`,
            };
          } else {
            triggerPosToast(`🔫 [Pistola] Código "${cleanCode}" no registrado en inventario`, 'error');
            return {
              scanId: scan.scanId,
              success: false,
              code: cleanCode,
              cantidad: qty,
              contexto: 'inventario',
              mensaje: `Código ${cleanCode} no registrado`,
            };
          }
        }

        // 4. CONTEXTO: Gestión de Productos y otros submódulos
        if (match) {
          setProdTableSearch(cleanCode);
          triggerPosToast(`🔫 [Pistola] Producto localizado: ${match.nombre}`, 'info');
          const unitPrice = Number(match.precio) || 0;
          return {
            scanId: scan.scanId,
            success: true,
            code: cleanCode,
            cantidad: qty,
            productoNombre: match.nombre,
            precioUnitario: unitPrice,
            total: unitPrice * qty,
            contexto: 'inventario',
            mensaje: 'Producto localizado en el catálogo',
          };
        } else {
          // Abrir automáticamente el modal de creación de producto con el código ya puesto
          setEditingProduct({
            id: 0,
            nombre: '',
            codigo_barras: cleanCode,
            categoria: '',
            precio: 0,
            costo: 0,
            stock: 0,
            stock_minimo: 5,
            estado: 'Activo',
          } as any);
          setProductModalOpen(true);
          triggerPosToast(`🔫 [Pistola] Código nuevo "${cleanCode}": abriendo ficha para crearlo`, 'info');
          return {
            scanId: scan.scanId,
            success: true,
            code: cleanCode,
            cantidad: qty,
            contexto: 'inventario',
            mensaje: 'Ficha abierta en PC para registrar nuevo producto',
          };
        }
      },
      (status) => {
        setPistolaStatus(status);
        if (status.paired) {
          triggerPosToast(`🔫 Teléfono conectado como Pistola Móvil (${status.connectedDevice || 'Móvil'})`, 'success');
        }
      }
    );

    return () => {
      pistolaService.disconnect();
    };
  }, [pistolaCode]);

  // Pausar ticket
  const handleHoldTicket = () => {
    if (cart.length === 0) {
      if (heldTickets.length > 0) setShowHeldModal(true);
      else triggerPosToast('El carrito está vacío', 'info');
      return;
    }
    const newHeld: HeldTicket = {
      id: 'T-' + Date.now().toString().slice(-4),
      fecha: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      cliente: selectedClient,
      items: cart,
    };
    saveHeldToStorage([newHeld, ...heldTickets]);
    setCart([]);
    setSelectedClient(null);
    setDiscountVal(0);
    triggerPosToast(`Ticket ${newHeld.id} puesto en espera`, 'info');
  };

  const restoreHeldTicket = (t: HeldTicket) => {
    setCart(t.items);
    setSelectedClient(t.cliente || null);
    saveHeldToStorage(heldTickets.filter((h) => h.id !== t.id));
    setShowHeldModal(false);
    triggerPosToast(`Ticket ${t.id} restaurado`, 'success');
  };

  // Guardar Cotización
  const handleSaveCotizacion = () => {
    if (cart.length === 0) return;
    const nuevaCot: ErpCotizacion = {
      id: Date.now(),
      fecha: new Date().toISOString(),
      cliente_id: selectedClient?.id || null,
      cliente_nombre: selectedClient?.nombre || 'Cliente General',
      subtotal,
      impuesto: taxAmount,
      descuento: discountAmount,
      total: grandTotal,
      estado: 'Activa',
      items: cart.map((c) => ({
        producto_id: c.producto.id,
        nombre: c.producto.nombre,
        precio: c.precioUnitario,
        cantidad: c.cantidad,
      })),
    };
    const nextList = [nuevaCot, ...cotizaciones];
    setCotizaciones(nextList);
    try {
      localStorage.setItem('mdr_cotizaciones_tsx', JSON.stringify(nextList));
    } catch {}
    triggerPosToast('✅ Cotización guardada correctamente', 'success');
    setCart([]);
    setDiscountVal(0);
  };

  // Cargar Cotización en POS
  const handleLoadCotizacionInPos = (cot: ErpCotizacion) => {
    const loadedItems: CartItem[] = (cot.items || []).map((it) => {
      const found = products.find((p) => p.id === it.producto_id);
      return {
        producto: found || {
          id: it.producto_id || Date.now(),
          nombre: it.nombre || 'Producto Cotizado',
          precio: Number(it.precio || 0),
          costo: 0,
          stock: 999,
          categoria: 'General',
        },
        cantidad: Number(it.cantidad || 1),
        precioUnitario: Number(it.precio || 0),
      };
    });
    if (loadedItems.length > 0) {
      setCart(loadedItems);
      if (cot.cliente_id) {
        const cli = clientes.find((c) => c.id === cot.cliente_id) || null;
        setSelectedClient(cli);
      }
      setActiveModule('pos');
      triggerPosToast('Cotización cargada en el carrito', 'info');
    }
  };

  // Finalizar Cobro (Integrado con Colmapp para ventas a Crédito / Fiado)
  const handleFinalizeSale = async () => {
    if (cart.length === 0) return;
    const received = cashReceived ? Number(cashReceived) : grandTotal;
    if (payMethod === 'Efectivo' && received < grandTotal) {
      triggerPosToast('El monto recibido es menor al total', 'error');
      return;
    }
    if (payMethod === 'Crédito') {
      if (!selectedClient) {
        triggerPosToast('Debes asignar un cliente para ventas a Crédito', 'error');
        setClientModalOpen(true);
        return;
      }
      if (selectedClient.bloqueada) {
        triggerPosToast('El cliente seleccionado tiene la cuenta bloqueada', 'error');
        return;
      }
      if (selectedClient.limite > 0 && selectedClient.saldo + grandTotal > selectedClient.limite) {
        triggerPosToast(
          `Supera el límite de crédito disponible (${fmt(selectedClient.disponible)})`,
          'error'
        );
        return;
      }
    }

    setProcessingSale(true);
    try {
      const numTicketStr = `T-${String(ticketNum).padStart(4, '0')}`;
      const detalleProductos = cart
        .map((i) => `${i.cantidad}x ${i.producto.nombre} (${fmt(i.cantidad * i.precioUnitario)})`)
        .join(', ');

      const itemsCompra = cart.map((c) => ({
        producto_id: c.producto.id,
        nombre: c.producto.nombre,
        cantidad: c.cantidad,
        precio_unitario: c.precioUnitario,
      }));

      const posMeta = {
        ticketNumero: numTicketStr,
        metodoPago: payMethod,
        subtotal,
        impuesto: taxAmount,
        descuento: discountAmount,
        montoRecibido: received,
        cambio: Math.max(0, received - grandTotal),
        itemsCompra,
      };

      // Si hay un cliente asignado en la venta, registrarla en su cuenta/historial con su recibo detallado
      if (selectedClient) {
        const obs = `POS [${numTicketStr}] (${payMethod}) - ${detalleProductos}`;
        if (payMethod === 'Crédito') {
          const res = await store.registrarFiado(selectedClient.id, 0, grandTotal, obs, posMeta);
          if (!res.success) {
            triggerPosToast(res.message || 'No se pudo registrar el fiado', 'error');
            setProcessingSale(false);
            return;
          }
          // Notificación al cliente y al colmadero
          void notificationService
            .notifyConsumoCliente({
              clienteId: selectedClient.id,
              clienteNombre: selectedClient.nombre,
              monto: grandTotal,
              quienCompro: `${selectedClient.nombre} (POS #${numTicketStr})`,
              nuevoSaldo: (selectedClient.saldo || 0) + grandTotal,
              limite: selectedClient.limite || 0,
              idMov: res.idMov,
            })
            .catch(() => {});
        } else {
          // Venta de contado (Efectivo, Tarjeta, Transferencia) asignada a un cliente:
          // se guarda en sus movimientos como pagada con su recibo sin aumentar su deuda
          await store.registrarCompraContadoPos(selectedClient.id, grandTotal, obs, posMeta);
        }
      }

      // Descontar inventario tanto de productos regulares como de componentes de kits y combos
      setProducts((prev) => {
        const updated = prev.map((prod) => {
          let totalDeduction = 0;
          cart.forEach((c) => {
            const pAny = c.producto as any;
            if (pAny.es_combo && Array.isArray(pAny.combo_items)) {
              // Descontar componente según la cantidad configurada en el combo * cantidad de combos vendidos
              const comp = pAny.combo_items.find((it: any) => it.productoId === prod.id);
              if (comp) {
                totalDeduction += Number(comp.cantidad || 1) * c.cantidad;
              }
            } else if (c.producto.id === prod.id) {
              totalDeduction += c.cantidad;
            }
          });
          if (totalDeduction === 0) return prod;
          return {
            ...prod,
            stock: Math.max(0, Number(prod.stock || 0) - totalDeduction),
          };
        });
        try {
          const storageKey = store.isDemoSession() ? 'mdr_pos_demo_products' : 'mdr_pos_real_products';
          localStorage.setItem(storageKey, JSON.stringify(updated));
        } catch {}
        return updated;
      });

      const combosVendidos = cart.filter((c) => (c.producto as any).es_combo);
      if (combosVendidos.length > 0) {
        // Descontar además el cupo/stock restante configurado del combo
        try {
          const rawCombos = localStorage.getItem('mdr_combos_catalogo');
          if (rawCombos) {
            const combosArr: ErpCombo[] = JSON.parse(rawCombos);
            let comboUpdated = false;
            let agotadosAviso: string[] = [];
            const updatedCombosArr = combosArr.map((cmb) => {
              const soldItem = combosVendidos.find(
                (c) =>
                  String((c.producto as any).combo_id) === String(cmb.id) ||
                  String((c.producto as any).codigo_barras) === String(cmb.codigo) ||
                  (c.producto as any).id === cmb.id
              );
              if (soldItem && cmb.usarLimiteStock && cmb.stockDisponible !== undefined) {
                comboUpdated = true;
                const remaining = Math.max(0, cmb.stockDisponible - soldItem.cantidad);
                if (remaining === 0) {
                  agotadosAviso.push(cmb.nombre);
                }
                return { ...cmb, stockDisponible: remaining };
              }
              return cmb;
            });
            if (comboUpdated) {
              localStorage.setItem('mdr_combos_catalogo', JSON.stringify(updatedCombosArr));
              setCombosCatalogo(updatedCombosArr);
              window.dispatchEvent(new Event('mdr_combos_updated'));
            }
            if (agotadosAviso.length > 0) {
              triggerPosToast(`⚠️ Cupo agotado para: ${agotadosAviso.join(', ')}. Puedes añadir +10 kits en Kits y Combos`, 'info');
            }
          }
        } catch {}

        triggerPosToast(`Venta finalizada: Stock y cupo de ${combosVendidos.length} kit(s) descontados`, 'success');
      }

      // Registrar en Historial de Ventas POS
      const nuevaVenta: ErpVenta = {
        id: Date.now(),
        numero_ticket: numTicketStr,
        fecha: new Date().toISOString(),
        cliente_id: selectedClient?.id || null,
        cliente_nombre: selectedClient?.nombre || 'Consumidor Final',
        metodo_pago: payMethod,
        subtotal,
        impuesto: taxAmount,
        descuento: discountAmount,
        total: grandTotal,
        monto_recibido: received,
        cambio: Math.max(0, received - grandTotal),
        items: cart.map((c) => ({
          producto_id: c.producto.id,
          nombre: c.producto.nombre,
          cantidad: c.cantidad,
          precio_unitario: c.precioUnitario,
        })),
      };
      const updatedVentas = [nuevaVenta, ...ventasHistory];
      setVentasHistory(updatedVentas);
      try {
        localStorage.setItem('mdr_ventas_history_tsx', JSON.stringify(updatedVentas));
      } catch {}

      // Sincronizar venta a Supabase
      void supabaseSync.syncVentaToSupabase(nuevaVenta);

      // Descontar stock y registrar venta en Google Sheets si está conectado
      void callPosSheetsApi('descontarStockVenta', {
        items: nuevaVenta.items,
        venta: nuevaVenta,
      });

      const nextSeq = ticketNum + 1;
      setTicketNum(nextSeq);
      localStorage.setItem('colmapp_pos_ticket_seq', String(nextSeq));

      triggerPosToast(`✅ Venta completada (${fmt(grandTotal)})`, 'success');
      setPaymentModalOpen(false);
      setCart([]);
      setSelectedClient(null);
      setDiscountVal(0);
      setCashReceived('');
      setSelectedVentaModal(nuevaVenta);

      if (onVentaCompletada) onVentaCompletada();
    } catch {
      triggerPosToast('Error al procesar la venta', 'error');
    } finally {
      setProcessingSale(false);
    }
  };

  // Guardar Producto desde ProductFormModal y sincronizar con Google Sheets
  const handleSaveProduct = async (data: Partial<ErpProducto>) => {
    if (data.id) {
      const existing = products.find((p) => p.id === data.id);
      if (existing) {
        const precioAnterior = Number(existing.precio || 0);
        const costoAnterior = Number(existing.costo || 0);
        const precioNuevo = data.precio !== undefined ? Number(data.precio) : precioAnterior;
        const costoNuevo = data.costo !== undefined ? Number(data.costo) : costoAnterior;
        if (precioNuevo !== precioAnterior || costoNuevo !== costoAnterior) {
          store.registrarCambioPrecio({
            producto_id: existing.id,
            producto_nombre: data.nombre || existing.nombre,
            precio_anterior: precioAnterior,
            precio_nuevo: precioNuevo,
            costo_anterior: costoAnterior,
            costo_nuevo: costoNuevo,
            usuario: store.getActiveAdminUser().nombre,
            motivo: 'Edición en catálogo de productos'
          });
        }
      }
      const actualizado = ({ ...(existing || {}), ...data } as ErpProducto);
      setProducts((prev) =>
        prev.map((p) => (p.id === data.id ? actualizado : p))
      );
      if (!store.isDemoSession()) {
        const ok = await supabaseSync.syncProductToSupabase(actualizado);
        if (!ok) {
          triggerPosToast(`⚠️ Guardado localmente, pero Supabase lo rechazó (ejecuta el script SQL de RLS)`, 'error');
        }
      }
      void callPosSheetsApi('saveProducto', { producto: actualizado });
      triggerPosToast(`✅ Producto "${data.nombre}" actualizado`, 'success');
    } else {
      const nextId = products.reduce((max, p) => Math.max(max, Number(p.id) || 0), 0) + 1;
      const nuevo: ErpProducto = {
        id: nextId,
        nombre: data.nombre || 'Nuevo Producto',
        estado: data.estado || 'Activo',
        codigo_barras: data.codigo_barras || '',
        descripcion: data.descripcion || '',
        departamento: data.departamento || 'Alimentos y Bebidas',
        categoria: data.categoria || 'General',
        subcategoria: data.subcategoria || '',
        marca: data.marca || '',
        unidad_medida: data.unidad_medida || 'Unidad',
        usa_envase: data.usa_envase || 0,
        botellas_por_huacal: data.botellas_por_huacal || 0,
        costo_huacal: data.costo_huacal || 0,
        costo_botella: data.costo_botella || 0,
        unidad_compra: data.unidad_compra || 'Unidad',
        factor_compra: data.factor_compra || 1,
        unidad_venta: data.unidad_venta || 'Unidad',
        factor_venta: data.factor_venta || 1,
        stock: Number(data.stock ?? 0),
        stock_minimo: Number(data.stock_minimo ?? 5),
        stock_maximo: Number(data.stock_maximo ?? 0),
        ubicacion: data.ubicacion || '',
        proveedor_default: data.proveedor_default ?? null,
        costo_bruto: Number(data.costo_bruto ?? 0),
        costo: Number(data.costo ?? 0),
        precio: Number(data.precio ?? 0),
        precio_mayorista: Number(data.precio_mayorista ?? 0),
        imagen: data.imagen || '',
      };
      setProducts((prev) => [nuevo, ...prev]);

      store.registrarCambioPrecio({
        producto_id: nuevo.id,
        producto_nombre: nuevo.nombre,
        precio_anterior: 0,
        precio_nuevo: nuevo.precio,
        costo_anterior: 0,
        costo_nuevo: nuevo.costo,
        usuario: store.getActiveAdminUser().nombre,
        motivo: 'Creación de producto nuevo'
      });

      if (!store.isDemoSession()) {
        const ok = await supabaseSync.syncProductToSupabase(nuevo);
        if (!ok) {
          triggerPosToast(`⚠️ Guardado localmente, pero Supabase lo rechazó (ejecuta el script SQL de RLS)`, 'error');
        }
      }
      void callPosSheetsApi('saveProducto', { producto: nuevo });
      triggerPosToast(`✅ Producto "${nuevo.nombre}" creado`, 'success');
    }
    return true;
  };

  const handleToggleProductStatus = (prod: ErpProducto) => {
    vibrate(20);
    const nuevoEstado = prod.estado === 'Inactivo' ? 'Activo' : 'Inactivo';
    const actualizado: ErpProducto = {
      ...prod,
      estado: nuevoEstado,
    };

    setProducts((prev) =>
      prev.map((p) => (p.id === prod.id ? actualizado : p))
    );

    if (!store.isDemoSession()) {
      void supabaseSync.syncProductToSupabase(actualizado);
    }
    void callPosSheetsApi('saveProducto', { producto: actualizado });

    triggerPosToast(
      nuevoEstado === 'Activo'
        ? `🟢 "${prod.nombre}" activado`
        : `⚪ "${prod.nombre}" desactivado`,
      'info'
    );
  };

  const lowStockProducts = useMemo(
    () => products.filter((p) => p.estado !== 'Inactivo' && Number(p.stock || 0) <= Number(p.stock_minimo ?? 5)),
    [products]
  );

  const filteredVentasHistory = useMemo(() => {
    const q = histSearch.toLowerCase().trim();
    return ventasHistory.filter((v) => {
      if (histDesde && v.fecha.slice(0, 10) < histDesde) return false;
      if (histHasta && v.fecha.slice(0, 10) > histHasta) return false;
      if (!q) return true;
      return (
        v.numero_ticket.toLowerCase().includes(q) ||
        v.cliente_nombre.toLowerCase().includes(q) ||
        v.metodo_pago.toLowerCase().includes(q)
      );
    });
  }, [ventasHistory, histSearch, histDesde, histHasta]);

  const totalPeriodoVentas = useMemo(
    () => filteredVentasHistory.reduce((acc, v) => acc + Number(v.total || 0), 0),
    [filteredVentasHistory]
  );

  const posNavItems = [
    {
      key: 'pos' as PosModuleTab,
      label: 'Punto de Venta',
      icon: ShoppingCart,
      highlight: false,
    },
    {
      key: 'movimientos' as PosModuleTab,
      label: 'Registrar Movimiento',
      icon: ArrowDownUp,
      highlight: false,
    },
    {
      key: 'productos' as PosModuleTab,
      label: 'Gestión de Productos',
      icon: Package,
      highlight: false,
    },
    {
      key: 'categorias' as PosModuleTab,
      label: 'Categorías',
      icon: Tags,
      highlight: false,
    },
    {
      key: 'historial' as PosModuleTab,
      label: 'Historial de Movimientos',
      icon: Receipt,
      highlight: false,
    },
    {
      key: 'cotizaciones' as PosModuleTab,
      label: 'Órdenes de Compra',
      icon: ShoppingCart,
      highlight: false,
    },
    {
      key: 'proveedores' as PosModuleTab,
      label: 'Proveedores',
      icon: Truck,
      highlight: false,
    },
    {
      key: 'comparador' as PosModuleTab,
      label: 'Comparador de Productos',
      icon: Scale,
      highlight: false,
    },
    {
      key: 'fidelidad' as PosModuleTab,
      label: 'Tema y Fidelidad',
      icon: Palette,
      highlight: false,
    },
    {
      key: 'envases' as PosModuleTab,
      label: 'Envases Retornables',
      icon: Wine,
      highlight: false,
    },
    {
      key: 'combos' as PosModuleTab,
      label: 'Kits y Combos',
      icon: Boxes,
      highlight: false,
    },
    {
      key: 'reabastecimiento' as PosModuleTab,
      label: 'Reabastecimiento Automático',
      icon: RefreshCw,
      highlight: false,
    },
    {
      key: 'finanzas' as PosModuleTab,
      label: 'Finanzas y Rentabilidad',
      icon: TrendingUp,
      highlight: false,
    },
    {
      key: 'stockbajo' as PosModuleTab,
      label: 'Stock Bajo',
      icon: AlertTriangle,
      highlight: lowStockProducts.length > 0,
    },
    {
      key: 'ajustes' as PosModuleTab,
      label: 'Ajustes del Sistema',
      icon: Settings,
      highlight: false,
    },
  ];

  return (
    <div className="mdrpost-pos-scope erp-global-shell">
      {/* ── BARRA LATERAL (SIDEBAR) DEL ERP POS ── */}
      {/* Desplegable en POS ('pos'); fija y permanente en Productos y demás módulos */}
      <aside
        className={`erp-pos-sidebar ${isEffectiveCollapsed ? 'collapsed' : 'expanded'} ${
          isFixedPermanent ? 'is-fixed-permanent' : 'is-collapsible'
        } ${mobileMenuOpen ? 'mobile-open' : ''}`}
      >
        {/* Cabecera del Sidebar */}
        <div className="erp-sidebar-header">
          {!isEffectiveCollapsed ? (
            <>
              <div
                className="erp-sidebar-brand"
                onClick={() => {
                  vibrate(10);
                  setActiveModule('pos');
                }}
                title="Colmapp Post"
              >
                <div className="erp-brand-badge">⚡</div>
                <div className="erp-brand-info">
                  <span className="erp-brand-title">Colmapp Post</span>
                  <span className="erp-brand-subtitle">
                    {isFixedPermanent ? 'Módulo Fijo' : 'Punto de Venta'}
                  </span>
                </div>
              </div>
              {(!isFixedPermanent || isMobile || mobileMenuOpen) && (
                <button
                  type="button"
                  className="erp-sidebar-toggle-btn"
                  onClick={() => {
                    if (isMobile || mobileMenuOpen) {
                      setMobileMenuOpen(false);
                    } else {
                      togglePosSidebar();
                    }
                  }}
                  title={isMobile || mobileMenuOpen ? 'Cerrar menú' : 'Plegar barra lateral (más espacio de venta)'}
                  aria-label={isMobile || mobileMenuOpen ? 'Cerrar menú' : 'Plegar barra lateral'}
                >
                  <ChevronLeft size={18} />
                </button>
              )}
            </>
          ) : (
            <div className="erp-sidebar-header-collapsed">
              <button
                type="button"
                className="erp-brand-badge-collapsed"
                onClick={togglePosSidebar}
                title="Desplegar barra lateral (Colmapp Post)"
                aria-label="Desplegar barra lateral"
              >
                <span>⚡</span>
                <span className="collapsed-chevron-indicator">
                  <ChevronRight size={10} strokeWidth={3} />
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Lista de Navegación Vertical (Exacta a Capturas 1 y 2) */}
        <nav className="erp-sidebar-nav">
          {posNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeModule === item.key;
            return (
              <button
                key={item.key}
                type="button"
                className={`erp-sidebar-item ${isActive ? 'active' : ''} ${item.highlight ? 'warning' : ''}`}
                onClick={() => {
                  vibrate(10);
                  setActiveModule(item.key);
                  setMobileMenuOpen(false);
                }}
                title={isEffectiveCollapsed ? item.label : undefined}
              >
                <div className="erp-sidebar-icon-wrap">
                  <Icon size={18} />
                </div>

                {!isEffectiveCollapsed && (
                  <span className="erp-sidebar-item-label">{item.label}</span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Footer del Sidebar con info de usuario y Cerrar sesión (Exacto a Capturas 1 y 2) */}
        <div className="erp-sidebar-footer">
          {!isEffectiveCollapsed ? (
            <>
              <div className="erp-sidebar-store-info">
                <span style={{ fontSize: '0.85rem' }}>👤</span>
                <div className="min-w-0 flex-1">
                  <div className="erp-sidebar-store-name truncate">
                    {datosColmado.nombre ? `${datosColmado.nombre} (Sistema)` : 'Marino David Rincon (Sistema)'}
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="erp-sidebar-logout-btn"
                onClick={onVolver}
                title="Cerrar sesión / Salir al panel"
              >
                <span>🚪</span>
                <span>Cerrar sesión</span>
              </button>
            </>
          ) : (
            <div className="erp-sidebar-footer-collapsed">
              <button
                type="button"
                className="erp-sidebar-logout-btn-mini"
                onClick={onVolver}
                title="Cerrar sesión"
              >
                <LogOut size={18} />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Backdrop móvil cuando se abre el menú deslizable en pantallas pequeñas */}
      {mobileMenuOpen && (
        <div
          className="erp-sidebar-mobile-backdrop"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* TOAST FLOTANTE DE POSVIEW.TSX */}
      {toastMsg && (
        <div
          style={{
            position: 'fixed',
            bottom: 20,
            right: 20,
            zIndex: 99999,
            background:
              toastMsg.type === 'error' ? '#ef4444' : toastMsg.type === 'info' ? '#3b82f6' : '#10b981',
            color: '#fff',
            padding: '12px 20px',
            borderRadius: 12,
            fontWeight: 700,
            boxShadow: '0 10px 25px rgba(0,0,0,0.4)',
          }}
        >
          {toastMsg.text}
        </div>
      )}

      <div className="erp-global-body">
        {/* Cabecera Móvil (solo visible en pantallas <= 900px) */}
        <div className="erp-mobile-topbar">
          <button
            type="button"
            className="erp-sidebar-toggle-btn"
            onClick={() => setMobileMenuOpen(true)}
            title="Abrir menú de módulos"
          >
            <Menu size={20} />
          </button>
          <span className="erp-brand-title">⚡ Colmapp Post</span>
          <button
            type="button"
            className="erp-sidebar-logout-btn-mini"
            onClick={onVolver}
            title="Regresar al panel"
          >
            <LogOut size={16} />
          </button>
        </div>
        {/* ══════════════════════════════════════════════════════════════════
            VISTA 1: PUNTO DE VENTA (PosView.tsx de ERP_MDRPOST_TSX)
            ══════════════════════════════════════════════════════════════════ */}
        {activeModule === 'pos' && (
          <div className="main-container">
            {/* Pestañas Móviles */}
            <div className="mobile-tabs" id="mobileTabs">
              <button
                className={`mobile-tab ${mobileTab === 'productos' ? 'active' : ''}`}
                onClick={() => setMobileTab('productos')}
              >
                🛍️ Productos
              </button>
              <button
                className={`mobile-tab ${mobileTab === 'ticket' ? 'active' : ''}`}
                onClick={() => setMobileTab('ticket')}
              >
                🎫 Ticket (<span>{totalItemsCount}</span>)
              </button>
            </div>

            {/* PANEL IZQUIERDO: Catálogo de Productos */}
            <div className={`left-panel ${mobileTab === 'ticket' ? 'mobile-hidden' : ''}`}>
              <div className="search-section">
                <div className="search-row" style={{ display: 'flex', gap: 6 }}>
                  <div className="search-input-wrap" style={{ flex: 1, display: 'flex', alignItems: 'center' }}>
                    <input
                      type="text"
                      id="searchInput"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && search.trim()) {
                          handleBarcodeScan(search);
                        }
                      }}
                      placeholder="Buscar producto o escanear código..."
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setFiltersOpen((v) => !v)}
                    title="Mostrar u ocultar filtros"
                    style={{
                      padding: '0 12px',
                      borderRadius: 10,
                      border:
                        filtersOpen || activeFiltersCount > 0
                          ? '1px solid #818cf8'
                          : '1px solid rgba(255,255,255,0.14)',
                      background:
                        filtersOpen || activeFiltersCount > 0
                          ? 'rgba(99,102,241,0.25)'
                          : 'rgba(255,255,255,0.05)',
                      color: filtersOpen || activeFiltersCount > 0 ? '#c7d2fe' : '#cbd5e1',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 5,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <span>⚡ Filtros</span>
                    {activeFiltersCount > 0 && (
                      <span
                        style={{
                          background: '#6366f1',
                          color: '#fff',
                          borderRadius: 999,
                          padding: '1px 6px',
                          fontSize: '0.7rem',
                          fontWeight: 800,
                        }}
                      >
                        {activeFiltersCount}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setScannerTarget('pos');
                      setScannerOpen(true);
                    }}
                    title="Escanear código con cámara de la PC"
                    style={{
                      padding: '0 13px',
                      borderRadius: 10,
                      border: '1px solid rgba(99,102,241,0.4)',
                      background: 'rgba(99,102,241,0.18)',
                      color: '#a5b4fc',
                      fontSize: '1.1rem',
                      cursor: 'pointer',
                    }}
                  >
                    📷
                  </button>

                  {/* Botón Pistola Móvil Remota */}
                  <button
                    type="button"
                    onClick={() => setPistolaModalOpen(true)}
                    title={
                      pistolaStatus.paired
                        ? `Pistola Móvil conectada (${pistolaStatus.connectedDevice || 'Móvil'}) - Clic para ver estado o cambiar PIN`
                        : 'Emparejar teléfono como Pistola Inalámbrica'
                    }
                    style={{
                      padding: '0 11px',
                      borderRadius: 10,
                      border: pistolaStatus.paired
                        ? '1px solid #10b981'
                        : '1px solid rgba(245, 158, 11, 0.45)',
                      background: pistolaStatus.paired
                        ? 'rgba(16, 185, 129, 0.22)'
                        : 'rgba(245, 158, 11, 0.15)',
                      color: pistolaStatus.paired ? '#34d399' : '#fbbf24',
                      fontSize: '0.84rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 5,
                      transition: 'all 0.15s ease',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <span>🔫</span>
                    <span className="hidden sm:inline">
                      {pistolaStatus.paired ? 'Pistola ON' : 'Pistola'}
                    </span>
                    {pistolaStatus.paired && (
                      <span
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: '50%',
                          background: '#10b981',
                          display: 'inline-block',
                          boxShadow: '0 0 8px #10b981',
                        }}
                      />
                    )}
                  </button>
                </div>

                {/* PANEL DESPLEGABLE DE FILTROS 2x2 (Fiel a PosView.tsx) */}
                {filtersOpen && (
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                      paddingTop: 4,
                      animation: 'fadeIn 0.18s ease',
                    }}
                  >
                    <div className="universal-filter-row">
                      <select
                        value={deptoFilter}
                        onChange={(e) => setDeptoFilter(e.target.value)}
                        className="filter-select"
                      >
                        <option value="all">Todos los Departamentos</option>
                        {departamentos.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>

                      <select
                        value={catFilter}
                        onChange={(e) => setCatFilter(e.target.value)}
                        className="filter-select"
                      >
                        <option value="all">Todas las Categorías</option>
                        {allCategoriasNames.map((cName) => (
                          <option key={cName} value={cName}>
                            {cName}
                          </option>
                        ))}
                      </select>

                      <select
                        value={marcaFilter}
                        onChange={(e) => setMarcaFilter(e.target.value)}
                        className="filter-select"
                      >
                        <option value="all">Todas las Marcas</option>
                        {allMarcas.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>

                      <select
                        value={subFilter}
                        onChange={(e) => setSubFilter(e.target.value)}
                        className="filter-select"
                      >
                        <option value="all">Todas las Subcategorías</option>
                        {allSubcats.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="quick-row" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                      <button
                        type="button"
                        className="btn-quick"
                        onClick={() => {
                          setDeptoFilter('all');
                          setCatFilter('all');
                          setMarcaFilter('all');
                          setSubFilter('all');
                          setSearch('');
                        }}
                      >
                        🔄 Todos
                      </button>
                      <button
                        type="button"
                        className="btn-quick"
                        onClick={() => {
                          setDeptoFilter('all');
                          setCatFilter('all');
                          setMarcaFilter('all');
                          setSubFilter('all');
                          setSearch('');
                          setFiltersOpen(false);
                        }}
                      >
                        🧹 Limpiar
                      </button>
                      <button
                        type="button"
                        className="btn-quick"
                        onClick={() => setActiveModule('stockbajo')}
                      >
                        ⚠️ Stock Bajo
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="products-section">
                <div className="products-header">
                  <div className="products-header-left" style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    <h3 className="products-header-title" style={{ whiteSpace: 'nowrap', margin: 0 }}>
                      PRODUCTOS DISPONIBLES
                    </h3>
                    <button
                      type="button"
                      className="btn-eye-header"
                      onClick={() => setShowDescriptions((v) => !v)}
                      title="Ver/Ocultar descripciones de productos"
                      style={{
                        background: '#161d31',
                        border: '1px solid #28334e',
                        borderRadius: 8,
                        width: 32,
                        height: 32,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        fontSize: '0.9rem',
                        color: '#ffffff',
                        flexShrink: 0,
                      }}
                    >
                      👁️
                    </button>
                    <span className="products-count">{filteredProducts.length}</span>
                  </div>

                  {/* Stepper de Zoom: [ - ] 100% [ + ] (oculto en móvil para priorizar espacio) */}
                  <div className="zoom-stepper zoom-stepper-desktop">
                    <button
                      type="button"
                      className="btn-zoom-step"
                      onClick={() => setZoomLevel((z) => Math.max(80, z - 10))}
                      disabled={zoomLevel <= 80}
                      title="Reducir tamaño"
                    >
                      −
                    </button>
                    <span className="zoom-val-text">{zoomLevel}%</span>
                    <button
                      type="button"
                      className="btn-zoom-step"
                      onClick={() => setZoomLevel((z) => Math.min(140, z + 10))}
                      disabled={zoomLevel >= 140}
                      title="Aumentar tamaño"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div
                  className="products-grid"
                  id="productsGrid"
                  style={{
                    gridTemplateColumns: window.innerWidth > 991
                      ? `repeat(auto-fill, minmax(${Math.round(180 * (zoomLevel / 100))}px, 1fr))`
                      : undefined
                  }}
                >
                  {filteredProducts.length === 0 ? (
                    <div className="empty-state" style={{ gridColumn: '1 / -1' }}>
                      <div className="empty-state-icon">📦</div>
                      <p>No se encontraron productos con esos filtros</p>
                    </div>
                  ) : (
                    filteredProducts.map((p) => {
                      const stock = Number(p.stock || 0);
                      const isOut = stock <= 0;
                      const pill = getCategoryPillInfo(p.categoria, p.subcategoria);
                      const subtag = (p.subcategoria || p.categoria || p.marca || 'General').toUpperCase();
                      const imgHeight = Math.round(165 * (zoomLevel / 100));

                      return (
                        <div
                          key={p.id}
                          className={`product-card ${isOut ? 'out-of-stock' : ''} ${flashProductId === p.id ? 'product-card-added' : ''}`}
                          onClick={() => {
                            if (!isOut) {
                              setFlashProductId(null);
                              requestAnimationFrame(() => setFlashProductId(p.id));
                              if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
                              flashTimerRef.current = window.setTimeout(() => setFlashProductId(null), 650);
                              try { navigator.vibrate?.(25); } catch {}
                            }
                            addToCart(p);
                          }}
                          style={{ cursor: isOut ? 'not-allowed' : 'pointer' }}
                        >
                          {flashProductId === p.id && <span className="product-added-badge">+1 ✓</span>}
                          {/* Contenedor blanco con imagen amplia y pastillas */}
                          <div className="product-img-box" style={{ height: `${imgHeight}px`, minHeight: `${imgHeight}px` }}>
                            {/* Pastilla superior izquierda: [ 🧃 BEBIDAS ] o [ 🍱 KIT / COMBO ] */}
                            <div
                              className="product-cat-pill"
                              style={(p as any).es_combo ? { background: 'linear-gradient(135deg, #10b981, #059669)', color: '#ffffff', fontWeight: 800 } : undefined}
                            >
                              <span>{(p as any).es_combo ? '🍱' : pill.icon}</span>
                              <span>{(p as any).es_combo ? 'COMBO KIT' : pill.label}</span>
                            </div>

                            {/* Imagen que llena naturalmente el fondo blanco */}
                            {p.imagen ? (
                              <img
                                src={p.imagen}
                                alt={p.nombre}
                                loading="lazy"
                                onError={(e) => {
                                  e.currentTarget.onerror = null;
                                  e.currentTarget.src = '/assets/products/hamburguesa-clasica.jpg';
                                }}
                              />
                            ) : (
                              <span style={{ fontSize: '3rem' }}>{(p as any).es_combo ? '🍱' : '📦'}</span>
                            )}
                          </div>

                          {/* Cuerpo de la tarjeta exactamente idéntico al diseño de referencia */}
                          <div className="product-body">
                            <div className="product-name-label" title={p.nombre}>
                              {p.nombre}
                            </div>

                            <div className="product-subtag-label">
                              <span>•</span>
                              <span>{(p as any).es_combo ? 'KITS Y COMBOS' : subtag}</span>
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
                              <span className="product-price-cyan" style={{ whiteSpace: 'nowrap' }}>
                                RD${'\u00A0'}{p.precio.toFixed(2)}
                              </span>
                              <span
                                className="product-stock-pill"
                                style={(p as any).es_combo ? { background: '#0b101e', color: isOut ? '#ef4444' : '#34d399', border: '1px solid #1e293b' } : undefined}
                              >
                                {(p as any).es_combo ? (isOut ? '0 kits (Agotado)' : `${stock} kits disponibles`) : stock}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            {/* PANEL DERECHO: Ticket de Venta */}
            <div className={`right-panel ${mobileTab === 'productos' ? 'mobile-hidden' : ''}`}>
              <div className="ticket-header">
                <h2>🎫 Ticket de Venta</h2>
                <button
                  type="button"
                  onClick={() => setShowHeldModal(true)}
                  style={{
                    background: 'rgba(167,139,250,0.1)',
                    border: '1px solid rgba(167,139,250,0.3)',
                    color: '#a78bfa',
                    padding: '4px 10px',
                    borderRadius: 8,
                    fontSize: '0.75rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  📋 En Pausa ({heldTickets.length})
                </button>
                <span className="ticket-num">T-{String(ticketNum).padStart(4, '0')}</span>
              </div>

              <div className="cart-container">
                <div className="cart-table-head">
                  <span>Producto</span>
                  <span style={{ textAlign: 'center' }}>Cant.</span>
                  <span style={{ textAlign: 'right' }}>Importe</span>
                  <span></span>
                </div>
                <div className="cart-items">
                  {cart.length === 0 ? (
                    <div className="cart-empty">
                      <div className="cart-empty-icon">🛒</div>
                      <p>Agrega productos al carrito</p>
                    </div>
                  ) : (
                    cart.map((item) => (
                      <div key={item.producto.id} className="cart-item-row">
                        <div className="cart-item-info">
                          <div className="cart-item-thumb">
                            {item.producto.imagen ? (
                              <img
                                src={item.producto.imagen}
                                alt={item.producto.nombre}
                              />
                            ) : (
                              <span>📦</span>
                            )}
                          </div>
                          <div className="cart-item-details">
                            <div className="cart-item-title" title={item.producto.nombre}>
                              {item.producto.nombre}
                            </div>
                            <div className="cart-item-unit">
                              {fmt(item.precioUnitario)} c/u
                            </div>
                          </div>
                        </div>

                        <div className="cart-item-actions-group">
                          <div className="cart-item-qty">
                            <button
                              type="button"
                              className="cart-qty-btn"
                              onClick={() => updateCartQty(item.producto.id, -1)}
                              title="Disminuir cantidad"
                            >
                              -
                            </button>
                            <span className="cart-qty-val">{item.cantidad}</span>
                            <button
                              type="button"
                              className="cart-qty-btn"
                              onClick={() => updateCartQty(item.producto.id, 1)}
                              title="Aumentar cantidad"
                            >
                              +
                            </button>
                          </div>

                          <div className="cart-item-total">
                            {fmt(item.cantidad * item.precioUnitario)}
                          </div>

                          <button
                            type="button"
                            className="cart-item-del"
                            onClick={() => removeFromCart(item.producto.id)}
                            title="Eliminar del ticket"
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Selector de Cliente (con acceso directo a Nombre, QR y NFC) */}
              <div
                className="customer-card"
                onClick={() => {
                  setClientModalMode('nombre');
                  setClientModalOpen(true);
                }}
              >
                <div className="customer-card-avatar">👤</div>
                <div className="customer-card-info">
                  <span className="customer-card-title">
                    {selectedClient ? selectedClient.nombre : 'Asignar Cliente'}
                  </span>
                  <span className="customer-card-sub">
                    {selectedClient
                      ? `Tel: ${selectedClient.telefono || 'N/A'} · Disp: ${fmt(selectedClient.disponible)}`
                      : 'Nombre, QR o Tarjeta NFC activa'}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                  <button
                    type="button"
                    title="Buscar cliente por Código QR"
                    onClick={(e) => {
                      e.stopPropagation();
                      setClientModalMode('qr');
                      setClientModalOpen(true);
                    }}
                    style={{
                      padding: '4px 8px',
                      borderRadius: 7,
                      border: '1px solid rgba(59,130,246,0.45)',
                      background: 'rgba(59,130,246,0.18)',
                      color: '#93c5fd',
                      fontSize: '0.72rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    📷 QR
                  </button>
                  <button
                    type="button"
                    title="Identificar cliente con Tarjeta NFC"
                    onClick={(e) => {
                      e.stopPropagation();
                      setClientModalMode('nfc');
                      setClientModalOpen(true);
                    }}
                    style={{
                      padding: '4px 8px',
                      borderRadius: 7,
                      border: '1px solid rgba(124,92,255,0.45)',
                      background: 'rgba(124,92,255,0.18)',
                      color: '#c4b5fd',
                      fontSize: '0.72rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    📡 NFC
                  </button>
                  {selectedClient ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedClient(null);
                      }}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#f87171',
                        cursor: 'pointer',
                        fontWeight: 700,
                        fontSize: '0.78rem',
                      }}
                    >
                      ✕
                    </button>
                  ) : (
                    <span className="customer-card-chevron">›</span>
                  )}
                </div>
              </div>

              {/* Totales */}
              <div className="totals-section">
                <div className="total-row">
                  <span>Subtotal:</span>
                  <span className="tv">{fmt(subtotal)}</span>
                </div>
                {discountAmount > 0 && (
                  <div className="total-row discount-row-total">
                    <span>Descuento:</span>
                    <span className="tv" style={{ color: '#f59e0b' }}>
                      -{fmt(discountAmount)}
                    </span>
                  </div>
                )}
                <div className="total-row">
                  <span
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}
                    onClick={() => {
                      const next = !itbisEnabled;
                      setItbisEnabled(next);
                      localStorage.setItem('colmapp_itbis_enabled', String(next));
                      triggerPosToast(
                        next ? `ITBIS Activado (${itbisRate}%)` : 'ITBIS Desactivado (0%)',
                        'info'
                      );
                    }}
                    title="Clic para activar/desactivar ITBIS rápidamente"
                  >
                    ITBIS / IVA ({taxRate}%):
                  </span>
                  <span className="tv">{fmt(taxAmount)}</span>
                </div>
                <div className="total-row final">
                  <span className="total-label">TOTAL:</span>
                  <span className="total-big">{fmt(grandTotal)}</span>
                </div>
              </div>

              {/* Descuento */}
              <div className="discount-row-wrap">
                <span className="discount-label">Descuento:</span>
                <div className="discount-wrap">
                  <input
                    type="number"
                    className="discount-input"
                    min={0}
                    value={discountVal || ''}
                    placeholder="0"
                    onChange={(e) => setDiscountVal(Number(e.target.value || 0))}
                  />
                  <button
                    type="button"
                    className={`discount-type-btn ${discountType === 'pct' ? 'active' : ''}`}
                    onClick={() => setDiscountType('pct')}
                  >
                    %
                  </button>
                  <button
                    type="button"
                    className={`discount-type-btn ${discountType === 'fixed' ? 'active' : ''}`}
                    onClick={() => setDiscountType('fixed')}
                  >
                    $
                  </button>
                </div>
              </div>

              {/* Botones de Acción (1 fila de 3 botones + botón COBRAR) */}
              <div className="action-buttons-new">
                <div className="action-row-top">
                  <button type="button" className="btn-action-sec" onClick={() => setCart([])}>
                    🧹 LIMPIAR
                  </button>
                  <button type="button" className="btn-action-sec" onClick={handleHoldTicket}>
                    ⏸ PAUSAR
                  </button>
                  <button
                    type="button"
                    className="btn-action-sec"
                    onClick={handleSaveCotizacion}
                    disabled={cart.length === 0}
                  >
                    🗒️ COTIZAR
                  </button>
                </div>
                <button
                  type="button"
                  className="btn-cobrar-new"
                  disabled={cart.length === 0}
                  onClick={() => {
                    setCashReceived(String(grandTotal.toFixed(2)));
                    setPaymentModalOpen(true);
                  }}
                >
                  🧧 COBRAR {cart.length > 0 ? fmt(grandTotal) : ''}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            VISTA 2: GESTIÓN DE PRODUCTOS (Fiel a Captura 2)
            ══════════════════════════════════════════════════════════════════ */}
        {activeModule === 'productos' && (
          <div className="tsx-page-wrap" style={{ width: '100%', maxWidth: '100%', height: '100%', display: 'flex', flexDirection: 'column', boxSizing: 'border-box', overflowX: 'hidden' }}>
            {/* Topbar Fiel a ERP_MDRPOST_TSX */}
            <header className="inv-topbar-tsx">
              <div className="inv-topbar-left" style={{ minWidth: 0, flex: 1 }}>
                {isMobile && (
                  <button
                    type="button"
                    className="btn-modules-tsx"
                    onClick={() => setMobileMenuOpen(true)}
                  >
                    <span>☰</span>
                    <span>Módulos</span>
                  </button>
                )}
                <div className="inv-module-heading" style={{ minWidth: 0, flex: 1 }}>
                  <span className="inv-module-icon">📦</span>
                  <div style={{ minWidth: 0, flex: 1, overflow: 'hidden' }}>
                    <h1 className="inv-module-title">Gestión de Productos</h1>
                    <p className="inv-module-subtitle page-subtitle-responsive">
                      Administración de catálogo, precios, costos, stock y códigos de barra
                    </p>
                  </div>
                </div>
              </div>
            </header>

            {/* Contenido con scroll 100% ERP_MDRPOST_TSX */}
            <div className="inv-content-scroll-tsx">

              {/* Dashboard Visual de Inventario con Recharts (Valor Total de Stock & Niveles Críticos) */}
              <InventarioDashboardVisual products={products} />

              {/* Barra de Búsqueda con Escáner */}
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <div style={{ flex: 1, position: 'relative' }}>
                <input
                  type="text"
                  placeholder="🔍 Buscar por nombre, código o marca..."
                  value={prodTableSearch}
                  onChange={(e) => setProdTableSearch(e.target.value)}
                  style={{
                    width: '100%',
                    background: '#121727',
                    border: '1px solid #222d47',
                    borderRadius: 10,
                    padding: '12px 48px 12px 16px',
                    color: '#fff',
                    fontSize: '0.92rem',
                    boxSizing: 'border-box',
                  }}
                />
                <button
                  type="button"
                  onClick={() => openFormScanner((c) => setProdTableSearch(c))}
                  style={{
                    position: 'absolute',
                    right: 8,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: '#1e2640',
                    border: '1px solid #2e3d5e',
                    borderRadius: 8,
                    width: 34,
                    height: 34,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#94a3b8',
                    cursor: 'pointer',
                  }}
                  title="Escanear código de barras"
                >
                  📷
                </button>
              </div>
            </div>

            {/* Selectores de Filtro Responsivos */}
            <div className="productos-filters-grid" style={{ marginTop: 12 }}>
              <select
                value={prodCatFilter}
                onChange={(e) => setProdCatFilter(e.target.value)}
                style={{
                  background: '#121727',
                  border: '1px solid #222d47',
                  borderRadius: 8,
                  padding: '10px 14px',
                  color: prodCatFilter !== 'Todas' ? '#38bdf8' : '#cbd5e1',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  width: '100%',
                  boxSizing: 'border-box',
                }}
              >
                <option value="Todas">Todas las categorías</option>
                {categorias.map((c) => (
                  <option key={c.id} value={c.nombre}>
                    {c.nombre}
                  </option>
                ))}
              </select>

              <select
                value={prodSubCatFilter}
                onChange={(e) => setProdSubCatFilter(e.target.value)}
                style={{
                  background: '#121727',
                  border: '1px solid #222d47',
                  borderRadius: 8,
                  padding: '10px 14px',
                  color: prodSubCatFilter !== 'Todas' ? '#38bdf8' : '#cbd5e1',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  width: '100%',
                  boxSizing: 'border-box',
                }}
              >
                <option value="Todas">Todas las subcategorías</option>
                {allSubcategorias.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              <select
                value={prodMarcaFilter}
                onChange={(e) => setProdMarcaFilter(e.target.value)}
                style={{
                  background: '#121727',
                  border: '1px solid #222d47',
                  borderRadius: 8,
                  padding: '10px 14px',
                  color: prodMarcaFilter !== 'Todas' ? '#38bdf8' : '#cbd5e1',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  width: '100%',
                  boxSizing: 'border-box',
                }}
              >
                <option value="Todas">Todas las marcas</option>
                {allTableMarcas.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>

              <select
                value={prodEstadoFilter}
                onChange={(e) => setProdEstadoFilter(e.target.value as 'Todos' | 'Activo' | 'Inactivo')}
                style={{
                  background: '#121727',
                  border: '1px solid #222d47',
                  borderRadius: 8,
                  padding: '10px 14px',
                  color: prodEstadoFilter !== 'Todos' ? '#38bdf8' : '#cbd5e1',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  width: '100%',
                  boxSizing: 'border-box',
                }}
              >
                <option value="Todos">Todos los estados</option>
                <option value="Activo">🟢 Solo Activos</option>
                <option value="Inactivo">⚪ Solo Inactivos</option>
              </select>
            </div>

            {/* Botones de acción del catálogo: Nuevo Producto + Sincronización Supabase + Sheets */}
            <div style={{ display: 'flex', gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => {
                  setEditingProduct(null);
                  setProductModalOpen(true);
                }}
                style={{
                  flex: '1 1 200px',
                  background: '#10b981',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: 10,
                  padding: '13px 18px',
                  fontWeight: 800,
                  fontSize: '0.96rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  cursor: 'pointer',
                  boxShadow: '0 4px 15px rgba(16,185,129,0.3)',
                  transition: 'all 0.15s ease',
                  boxSizing: 'border-box',
                }}
              >
                <span style={{ fontSize: '1.2rem', fontWeight: 900 }}>+</span> Nuevo Producto
              </button>

              {/* Botón Excel (.xlsx) - SOLO PARA COMPUTADORA */}
              <button
                type="button"
                className="excel-desktop-only"
                onClick={() => setExcelModalOpen(true)}
                title="Importar y Exportar Catálogo en formato Excel (.xlsx) - Solo para Computadora"
                style={{
                  background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.22) 0%, rgba(5, 150, 105, 0.15) 100%)',
                  border: '1px solid rgba(16, 185, 129, 0.45)',
                  color: '#34d399',
                  borderRadius: 10,
                  padding: '13px 16px',
                  fontWeight: 800,
                  fontSize: '0.88rem',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 7,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  boxShadow: '0 2px 10px rgba(16, 185, 129, 0.15)',
                  transition: 'all 0.15s ease',
                }}
              >
                <FileSpreadsheet size={18} />
                <span>Excel (.xlsx)</span>
              </button>

              {/* Botón Modo Pistola Móvil */}
              <button
                type="button"
                onClick={() => setPistolaModalOpen(true)}
                title="Conectar smartphone como pistola lectora de código de barras"
                style={{
                  background: pistolaStatus.paired
                    ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.25) 0%, rgba(5, 150, 105, 0.18) 100%)'
                    : 'linear-gradient(135deg, rgba(245, 158, 11, 0.22) 0%, rgba(217, 119, 6, 0.15) 100%)',
                  border: pistolaStatus.paired
                    ? '1px solid rgba(16, 185, 129, 0.5)'
                    : '1px solid rgba(245, 158, 11, 0.45)',
                  color: pistolaStatus.paired ? '#34d399' : '#fbbf24',
                  borderRadius: 10,
                  padding: '13px 16px',
                  fontWeight: 800,
                  fontSize: '0.88rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 7,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  boxShadow: pistolaStatus.paired
                    ? '0 2px 10px rgba(16, 185, 129, 0.2)'
                    : '0 2px 10px rgba(245, 158, 11, 0.15)',
                  transition: 'all 0.15s ease',
                }}
              >
                <span>🔫</span>
                <span>{pistolaStatus.paired ? 'Pistola Conectada' : 'Pistola Móvil'}</span>
                {pistolaStatus.paired && (
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: '#10b981',
                      display: 'inline-block',
                      boxShadow: '0 0 8px #10b981',
                    }}
                  />
                )}
              </button>

              <button
                type="button"
                onClick={handleSyncAllProductsSupabase}
                disabled={supabaseProductSyncing}
                title="Sincronizar todo el catálogo local con Supabase"
                style={{
                  background: 'rgba(56, 189, 248, 0.15)',
                  border: '1px solid rgba(56, 189, 248, 0.35)',
                  color: '#38bdf8',
                  borderRadius: 10,
                  padding: '13px 16px',
                  fontWeight: 700,
                  fontSize: '0.88rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  cursor: supabaseProductSyncing ? 'not-allowed' : 'pointer',
                  opacity: supabaseProductSyncing ? 0.6 : 1,
                  transition: 'all 0.15s ease',
                  whiteSpace: 'nowrap',
                }}
              >
                ☁️ {supabaseProductSyncing ? 'Sincronizando...' : 'Subir a Supabase'}
              </button>

              <button
                type="button"
                onClick={() => setSheetsModalOpen(true)}
                title="Configurar conexión con Google Sheets"
                style={{
                  background: 'rgba(34, 197, 94, 0.15)',
                  border: '1px solid rgba(34, 197, 94, 0.35)',
                  color: '#4ade80',
                  borderRadius: 10,
                  padding: '13px 14px',
                  fontWeight: 700,
                  fontSize: '0.88rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                📊 Sheets
              </button>

              <button
                type="button"
                onClick={() => {
                  setPriceHistoryProduct(null);
                  setPriceHistoryModalOpen(true);
                }}
                title="Ver registro de ajustes de precios y costos"
                style={{
                  background: 'rgba(234, 179, 8, 0.15)',
                  border: '1px solid rgba(234, 179, 8, 0.35)',
                  color: '#facc15',
                  borderRadius: 10,
                  padding: '13px 14px',
                  fontWeight: 700,
                  fontSize: '0.88rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                🏷️ Historial Precios
              </button>
            </div>

            {/* ══════════════════════════════════════════════════════════════════
                VISTA MÓVIL: CARD LIST RESPONSIVA (Oculta en Escritorio)
                ══════════════════════════════════════════════════════════════════ */}
            <div className="productos-mobile-cards" style={{ marginTop: 16 }}>
              {filteredTableProducts.map((p) => {
                const precioNum = Number(p.precio || 0);
                const costoNum = Number(p.costo || 0);
                const gananciaNum = precioNum - costoNum;
                const margen = precioNum > 0 ? Math.round((gananciaNum / precioNum) * 100) : 0;
                const stockNum = Number(p.stock || 0);

                return (
                  <div
                    key={p.id}
                    style={{
                      background: '#121727',
                      border: '1px solid #222d47',
                      borderRadius: 14,
                      padding: '14px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 12,
                      boxSizing: 'border-box',
                      width: '100%',
                      boxShadow: '0 2px 8px rgba(0, 0, 0, 0.25)',
                      opacity: p.estado === 'Inactivo' ? 0.65 : 1,
                      transition: 'opacity 0.15s ease',
                    }}
                  >
                    {/* Encabezado de la Tarjeta: Thumbnail + Título + Stock Badge */}
                    <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                      <div
                        style={{
                          width: 50,
                          height: 50,
                          borderRadius: 10,
                          background: '#ffffff',
                          border: '1px solid #2e3d5e',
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
                          <span style={{ fontSize: '1.5rem' }}>📦</span>
                        )}
                      </div>

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
                          <h4
                            style={{
                              margin: 0,
                              fontSize: '0.98rem',
                              fontWeight: 800,
                              color: '#ffffff',
                              lineHeight: 1.25,
                              wordBreak: 'break-word',
                            }}
                          >
                            {p.nombre}
                          </h4>
                          <span
                            style={{
                              fontSize: '0.72rem',
                              fontWeight: 800,
                              padding: '3px 8px',
                              borderRadius: 6,
                              whiteSpace: 'nowrap',
                              flexShrink: 0,
                              background:
                                stockNum <= 0
                                  ? 'rgba(239, 68, 68, 0.2)'
                                  : stockNum <= 5
                                  ? 'rgba(245, 158, 11, 0.2)'
                                  : 'rgba(34, 197, 94, 0.2)',
                              color:
                                stockNum <= 0
                                  ? '#f87171'
                                  : stockNum <= 5
                                  ? '#fbbf24'
                                  : '#4ade80',
                              border: `1px solid ${
                                stockNum <= 0
                                  ? 'rgba(239, 68, 68, 0.35)'
                                  : stockNum <= 5
                                  ? 'rgba(245, 158, 11, 0.35)'
                                  : 'rgba(34, 197, 94, 0.35)'
                              }`,
                            }}
                          >
                            {stockNum <= 0
                              ? '🔴 Agotado'
                              : stockNum <= 5
                              ? `⚠️ Stock: ${stockNum.toFixed(1)}`
                              : `🟢 Stock: ${stockNum.toFixed(1)}`}
                          </span>
                        </div>

                        <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 4, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 700 }}>
                            ID #{p.id}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleToggleProductStatus(p)}
                            title={p.estado === 'Inactivo' ? 'Clic para Activar producto' : 'Clic para Desactivar producto'}
                            style={{
                              background: p.estado === 'Inactivo' ? 'rgba(148, 163, 184, 0.12)' : 'rgba(34, 197, 94, 0.14)',
                              border: `1px solid ${p.estado === 'Inactivo' ? 'rgba(148, 163, 184, 0.35)' : 'rgba(34, 197, 94, 0.4)'}`,
                              color: p.estado === 'Inactivo' ? '#94a3b8' : '#4ade80',
                              borderRadius: 20,
                              padding: '2px 8px',
                              fontSize: '0.72rem',
                              fontWeight: 800,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                            }}
                          >
                            <span
                              style={{
                                width: 7,
                                height: 7,
                                borderRadius: '50%',
                                background: p.estado === 'Inactivo' ? '#94a3b8' : '#22c55e',
                              }}
                            />
                            {p.estado === 'Inactivo' ? 'Inactivo' : 'Activo'}
                          </button>
                          {p.codigo_barras && (
                            <span
                              style={{
                                fontSize: '0.72rem',
                                color: '#94a3b8',
                                background: '#1a2238',
                                padding: '1px 6px',
                                borderRadius: 4,
                                fontFamily: 'monospace',
                              }}
                            >
                              🏷️ {p.codigo_barras}
                            </span>
                          )}
                          <span
                            style={{
                              fontSize: '0.72rem',
                              color: '#38bdf8',
                              background: 'rgba(56, 189, 248, 0.12)',
                              padding: '1px 6px',
                              borderRadius: 4,
                              fontWeight: 700,
                            }}
                          >
                            {p.categoria || 'General'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Precios, Costos y Métricas en Cuadrícula 2x2 */}
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 1fr',
                        gap: 8,
                        background: 'rgba(15, 23, 42, 0.6)',
                        padding: '10px 12px',
                        borderRadius: 10,
                        border: '1px solid rgba(255, 255, 255, 0.05)',
                      }}
                    >
                      <div>
                        <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase' }}>
                          Precio Venta
                        </div>
                        <div style={{ fontSize: '1.05rem', fontWeight: 900, color: '#38bdf8', marginTop: 2 }}>
                          RD$ {precioNum.toFixed(2)}
                        </div>
                      </div>

                      <div>
                        <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase' }}>
                          Costo
                        </div>
                        <div style={{ fontSize: '0.92rem', fontWeight: 700, color: '#cbd5e1', marginTop: 2 }}>
                          RD$ {costoNum.toFixed(2)}
                        </div>
                      </div>

                      <div>
                        <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase' }}>
                          Ganancia ({margen}%)
                        </div>
                        <div
                          style={{
                            fontSize: '0.86rem',
                            fontWeight: 800,
                            color: gananciaNum >= 0 ? '#22c55e' : '#ef4444',
                            marginTop: 2,
                          }}
                        >
                          +RD$ {gananciaNum.toFixed(2)}
                        </div>
                      </div>

                      <div>
                        <div style={{ fontSize: '0.68rem', fontWeight: 800, color: '#94a3b8', textTransform: 'uppercase' }}>
                          Marca / Subcat
                        </div>
                        <div
                          style={{
                            fontSize: '0.82rem',
                            fontWeight: 700,
                            color: '#e2e8f0',
                            marginTop: 2,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {p.marca || p.subcategoria || '—'}
                        </div>
                      </div>
                    </div>

                    {/* Botones de Acción Táctiles (mínimo 42px) */}
                    <div style={{ display: 'flex', gap: 8, marginTop: 2 }}>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingProduct(p);
                          setProductModalOpen(true);
                        }}
                        style={{
                          flex: 1,
                          minHeight: 42,
                          background: '#1a2238',
                          border: '1px solid #2e3d5e',
                          color: '#f8fafc',
                          borderRadius: 8,
                          fontWeight: 800,
                          fontSize: '0.88rem',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 6,
                          boxShadow: '0 2px 4px rgba(0, 0, 0, 0.2)',
                        }}
                      >
                        ✏️ Editar Producto
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPriceHistoryProduct(p);
                          setPriceHistoryModalOpen(true);
                        }}
                        style={{
                          width: 44,
                          minHeight: 42,
                          background: 'rgba(234, 179, 8, 0.14)',
                          border: '1px solid rgba(234, 179, 8, 0.3)',
                          color: '#facc15',
                          borderRadius: 8,
                          fontWeight: 800,
                          fontSize: '0.95rem',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                        title="Ver historial de precios"
                      >
                        🏷️
                      </button>
                      <button
                        type="button"
                        onClick={() => setProductToDelete(p)}
                        style={{
                          width: 44,
                          minHeight: 42,
                          background: 'rgba(239, 68, 68, 0.14)',
                          border: '1px solid rgba(239, 68, 68, 0.3)',
                          color: '#f87171',
                          borderRadius: 8,
                          fontWeight: 800,
                          fontSize: '0.95rem',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                        title="Eliminar producto"
                      >
                        <Trash2 size={18} />
                      </button>
                    </div>
                  </div>
                );
              })}

              {filteredTableProducts.length === 0 && (
                <div
                  style={{
                    background: '#121727',
                    border: '1px solid #222d47',
                    borderRadius: 12,
                    padding: '30px 20px',
                    textAlign: 'center',
                    color: '#64748b',
                  }}
                >
                  No se encontraron productos con los filtros aplicados.
                </div>
              )}
            </div>

            {/* ══════════════════════════════════════════════════════════════════
                VISTA ESCRITORIO: TABLA COMPLETA (Oculta en Móvil)
                ══════════════════════════════════════════════════════════════════ */}
            <div
              className="productos-desktop-table tsx-table-card"
              style={{
                marginTop: 18,
                background: '#121727',
                border: '1px solid #222d47',
                borderRadius: 12,
                overflowX: 'auto',
              }}
            >
              <table className="tsx-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #222d47' }}>
                    <th style={{ padding: '14px', fontSize: '0.78rem', color: '#94a3b8', textAlign: 'left' }}>ID</th>
                    <th style={{ padding: '14px', fontSize: '0.78rem', color: '#94a3b8', textAlign: 'left' }}>IMG</th>
                    <th style={{ padding: '14px', fontSize: '0.78rem', color: '#94a3b8', textAlign: 'left' }}>PRODUCTO</th>
                    <th style={{ padding: '14px', fontSize: '0.78rem', color: '#94a3b8', textAlign: 'left' }}>CLASIFICACIÓN</th>
                    <th style={{ padding: '14px', fontSize: '0.78rem', color: '#94a3b8', textAlign: 'left' }}>PRECIO</th>
                    <th style={{ padding: '14px', fontSize: '0.78rem', color: '#94a3b8', textAlign: 'left' }}>COSTO</th>
                    <th style={{ padding: '14px', fontSize: '0.78rem', color: '#94a3b8', textAlign: 'left' }}>STOCK</th>
                    <th style={{ padding: '14px', fontSize: '0.78rem', color: '#94a3b8', textAlign: 'center' }}>ESTADO</th>
                    <th style={{ padding: '14px', fontSize: '0.78rem', color: '#94a3b8', textAlign: 'left' }}>ACCIONES</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTableProducts.map((p) => (
                    <tr
                      key={p.id}
                      style={{
                        borderBottom: '1px solid #1c2438',
                        transition: 'background 0.12s, opacity 0.15s',
                        opacity: p.estado === 'Inactivo' ? 0.6 : 1,
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = '#182035';
                        if (p.estado === 'Inactivo') e.currentTarget.style.opacity = '0.9';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = 'transparent';
                        if (p.estado === 'Inactivo') e.currentTarget.style.opacity = '0.6';
                      }}
                    >
                      <td style={{ padding: '12px 14px', fontWeight: 800, color: '#f1f5f9', fontSize: '0.88rem' }}>
                        {p.id}
                      </td>
                      <td style={{ padding: '10px 14px' }}>
                        <div
                          style={{
                            width: 44,
                            height: 44,
                            borderRadius: 8,
                            background: '#fff',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            overflow: 'hidden',
                            border: '1px solid #2e3d5e',
                          }}
                        >
                          {p.imagen ? (
                            <img
                              src={p.imagen}
                              alt={p.nombre}
                              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                            />
                          ) : (
                            <span style={{ fontSize: '1.25rem' }}>📦</span>
                          )}
                        </div>
                      </td>
                      <td style={{ padding: '12px 14px', fontWeight: 800, color: '#ffffff', fontSize: '0.9rem' }}>
                        {p.nombre}
                      </td>
                      <td style={{ padding: '12px 14px', fontWeight: 700, color: '#cbd5e1', fontSize: '0.82rem' }}>
                        {(p.categoria || 'BEBIDAS').toUpperCase()}
                      </td>
                      <td style={{ padding: '12px 14px', fontWeight: 800, color: '#ffffff', fontSize: '0.88rem' }}>
                        RD$ {Number(p.precio || 0).toFixed(2)}
                      </td>
                      <td style={{ padding: '12px 14px', fontWeight: 600, color: '#cbd5e1', fontSize: '0.88rem' }}>
                        RD$ {Number(p.costo || 0).toFixed(2)}
                      </td>
                      <td style={{ padding: '12px 14px', fontWeight: 800, color: '#22c55e', fontSize: '0.92rem' }}>
                        {Number(p.stock || 0).toFixed(2)}
                      </td>
                      <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                        <button
                          type="button"
                          onClick={() => handleToggleProductStatus(p)}
                          title={p.estado === 'Inactivo' ? 'Clic para Activar producto' : 'Clic para Desactivar producto'}
                          style={{
                            background: p.estado === 'Inactivo' ? 'rgba(148, 163, 184, 0.12)' : 'rgba(34, 197, 94, 0.14)',
                            border: `1px solid ${p.estado === 'Inactivo' ? 'rgba(148, 163, 184, 0.35)' : 'rgba(34, 197, 94, 0.4)'}`,
                            color: p.estado === 'Inactivo' ? '#94a3b8' : '#4ade80',
                            borderRadius: 20,
                            padding: '5px 12px',
                            fontSize: '0.78rem',
                            fontWeight: 800,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            transition: 'all 0.15s ease',
                          }}
                        >
                          <span
                            style={{
                              width: 8,
                              height: 8,
                              borderRadius: '50%',
                              background: p.estado === 'Inactivo' ? '#94a3b8' : '#22c55e',
                              boxShadow: p.estado === 'Inactivo' ? 'none' : '0 0 6px #22c55e',
                            }}
                          />
                          {p.estado === 'Inactivo' ? 'Inactivo' : 'Activo'}
                        </button>
                      </td>
                      <td style={{ padding: '12px 14px' }}>
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProduct(p);
                              setProductModalOpen(true);
                            }}
                            style={{
                              background: '#1a2238',
                              border: '1px solid #2e3d5e',
                              color: '#cbd5e1',
                              borderRadius: 6,
                              padding: '6px 12px',
                              fontSize: '0.78rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 4,
                            }}
                          >
                            ✏️ Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPriceHistoryProduct(p);
                              setPriceHistoryModalOpen(true);
                            }}
                            style={{
                              background: 'rgba(234, 179, 8, 0.15)',
                              border: '1px solid rgba(234, 179, 8, 0.35)',
                              color: '#facc15',
                              borderRadius: 6,
                              padding: '6px 10px',
                              fontSize: '0.78rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: 4,
                            }}
                            title="Historial de cambios de precio"
                          >
                            🏷️ Precios
                          </button>
                          <button
                            type="button"
                            onClick={() => setProductToDelete(p)}
                            style={{
                              background: 'rgba(239,68,68,0.18)',
                              border: '1px solid rgba(239,68,68,0.3)',
                              color: '#f87171',
                              borderRadius: 6,
                              padding: '6px 10px',
                              fontSize: '0.78rem',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                            title="Eliminar producto"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredTableProducts.length === 0 && (
                    <tr>
                      <td colSpan={9} style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
                        No se encontraron productos con los filtros aplicados.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

        {/* ══════════════════════════════════════════════════════════════════
            VISTA 3: COTIZACIONES (CotizacionesView.tsx de ERP_MDRPOST_TSX)
            ══════════════════════════════════════════════════════════════════ */}
        {activeModule === 'cotizaciones' && (
          <div className="tsx-page-wrap">
            <header className="inv-topbar-tsx">
              <div className="inv-topbar-left" style={{ minWidth: 0, flex: 1 }}>
                {isMobile && (
                  <button
                    type="button"
                    className="btn-modules-tsx"
                    onClick={() => setMobileMenuOpen(true)}
                  >
                    <span>☰</span>
                    <span>Módulos</span>
                  </button>
                )}
                <div className="inv-module-heading" style={{ minWidth: 0, flex: 1 }}>
                  <span className="inv-module-icon">📝</span>
                  <div style={{ minWidth: 0, flex: 1, overflow: 'hidden' }}>
                    <h1 className="inv-module-title">Gestión de Cotizaciones</h1>
                    <p className="inv-module-subtitle page-subtitle-responsive">
                      Presupuestos guardados listos para convertir en factura en el Punto de Venta
                    </p>
                  </div>
                </div>
              </div>
            </header>

            <div className="inv-content-scroll-tsx">
              <div className="tsx-toolbar" style={{ width: '100%', marginBottom: 14 }}>
                <input
                  type="text"
                  className="tsx-search-input"
                  style={{ width: '100%', boxSizing: 'border-box' }}
                  placeholder="🔍 Buscar por # de cotización o nombre de cliente..."
                  value={cotSearch}
                  onChange={(e) => setCotSearch(e.target.value)}
                />
              </div>

              {/* ── VISTA MÓVIL / TABLET: CARD LIST (Cero desbordamiento) ── */}
              <div className="cotizaciones-mobile-cards">
                {cotizaciones.filter((c) => {
                  const q = cotSearch.toLowerCase().trim();
                  if (!q) return true;
                  return (
                    String(c.id).includes(q) ||
                    (c.cliente_nombre || '').toLowerCase().includes(q) ||
                    (c.estado || '').toLowerCase().includes(q)
                  );
                }).length === 0 ? (
                  <div style={{ background: '#121727', border: '1px solid #222d47', borderRadius: 14, padding: 28, textAlign: 'center', color: '#64748b', width: '100%', boxSizing: 'border-box' }}>
                    No hay cotizaciones registradas
                  </div>
                ) : (
                  cotizaciones
                    .filter((c) => {
                      const q = cotSearch.toLowerCase().trim();
                      if (!q) return true;
                      return (
                        String(c.id).includes(q) ||
                        (c.cliente_nombre || '').toLowerCase().includes(q) ||
                        (c.estado || '').toLowerCase().includes(q)
                      );
                    })
                    .map((c) => (
                      <div
                        key={c.id}
                        style={{
                          background: '#121727',
                          border: '1px solid #222d47',
                          borderRadius: 14,
                          padding: '14px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 10,
                          width: '100%',
                          boxSizing: 'border-box',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                          <div>
                            <div style={{ fontSize: '0.98rem', fontWeight: 800, color: '#f8fafc' }}>
                              COT-{String(c.id).slice(-4)}
                            </div>
                            <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: 2 }}>
                              {c.fecha ? new Date(c.fecha).toLocaleString() : '—'}
                            </div>
                          </div>
                          <span className="tsx-status-pill">{c.estado || 'Activa'}</span>
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: 8 }}>
                          <span style={{ fontSize: '0.85rem', color: '#94a3b8' }}>{c.cliente_nombre || 'Cliente General'}</span>
                          <span style={{ fontSize: '1.05rem', fontWeight: 900, color: '#10b981' }}>{fmt(c.total)}</span>
                        </div>

                        <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                          <button
                            type="button"
                            className="tsx-btn-sm"
                            style={{ flex: 1, minHeight: 38, justifyContent: 'center' }}
                            onClick={() => handleLoadCotizacionInPos(c)}
                          >
                            🛒 Cargar en POS
                          </button>
                          <button
                            type="button"
                            className="tsx-btn-sm"
                            style={{ background: 'rgba(239,68,68,0.18)', color: '#f87171', minHeight: 38, minWidth: 44, justifyContent: 'center' }}
                            onClick={() => {
                              const next = cotizaciones.filter((item) => item.id !== c.id);
                              setCotizaciones(next);
                              localStorage.setItem('mdr_cotizaciones_tsx', JSON.stringify(next));
                            }}
                          >
                            🗑️
                          </button>
                        </div>
                      </div>
                    ))
                )}
              </div>

              {/* ── VISTA ESCRITORIO: TABLA (oculta en móvil <= 768px vía CSS) ── */}
              <div className="cotizaciones-desktop-table tsx-table-card">
                <table className="tsx-table">
                  <thead>
                    <tr>
                      <th># ID</th>
                      <th>Fecha</th>
                      <th>Cliente</th>
                      <th>Total</th>
                      <th>Estado</th>
                      <th>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cotizaciones.length === 0 ? (
                      <tr>
                        <td colSpan={6} style={{ textAlign: 'center', padding: 28, color: '#94a3b8' }}>
                          No hay cotizaciones registradas
                        </td>
                      </tr>
                    ) : (
                      cotizaciones
                        .filter((c) => {
                          const q = cotSearch.toLowerCase().trim();
                          if (!q) return true;
                          return (
                            String(c.id).includes(q) ||
                            (c.cliente_nombre || '').toLowerCase().includes(q) ||
                            (c.estado || '').toLowerCase().includes(q)
                          );
                        })
                        .map((c) => (
                          <tr key={c.id}>
                            <td style={{ fontWeight: 800 }}>COT-{String(c.id).slice(-4)}</td>
                            <td>{c.fecha ? new Date(c.fecha).toLocaleString() : '—'}</td>
                            <td style={{ fontWeight: 700 }}>{c.cliente_nombre || 'Cliente General'}</td>
                            <td style={{ fontWeight: 800, color: '#10b981' }}>{fmt(c.total)}</td>
                            <td>
                              <span className="tsx-status-pill">{c.estado || 'Activa'}</span>
                            </td>
                            <td>
                              <div style={{ display: 'flex', gap: 8 }}>
                                <button
                                  type="button"
                                  className="tsx-btn-sm"
                                  onClick={() => handleLoadCotizacionInPos(c)}
                                >
                                  🛒 Cargar en POS
                                </button>
                                <button
                                  type="button"
                                  className="tsx-btn-sm"
                                  style={{ background: 'rgba(239,68,68,0.18)', color: '#f87171' }}
                                  onClick={() => {
                                    const next = cotizaciones.filter((item) => item.id !== c.id);
                                    setCotizaciones(next);
                                    localStorage.setItem('mdr_cotizaciones_tsx', JSON.stringify(next));
                                  }}
                                >
                                  🗑️ Eliminar
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            VISTA 4: HISTORIAL DE VENTAS (HistorialVentasView.tsx de ERP_MDRPOST_TSX)
            ══════════════════════════════════════════════════════════════════ */}
        {activeModule === 'historial' && (
          <div className="tsx-page-wrap">
            <header className="inv-topbar-tsx">
              <div className="inv-topbar-left" style={{ minWidth: 0, flex: 1 }}>
                {isMobile && (
                  <button
                    type="button"
                    className="btn-modules-tsx"
                    onClick={() => setMobileMenuOpen(true)}
                  >
                    <span>☰</span>
                    <span>Módulos</span>
                  </button>
                )}
                <div className="inv-module-heading" style={{ minWidth: 0, flex: 1 }}>
                  <span className="inv-module-icon">🧾</span>
                  <div style={{ minWidth: 0, flex: 1, overflow: 'hidden' }}>
                    <h1 className="inv-module-title">Historial de Ventas y Facturas</h1>
                    <p className="inv-module-subtitle page-subtitle-responsive">
                      Consulta de transacciones emitidas, métodos de pago y detalle de tickets
                    </p>
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <button
                  type="button"
                  className="tsx-btn-secondary"
                  onClick={() => {
                    setHistDesde('');
                    setHistHasta(obtenerFechaLocalIso());
                    setHistSearch('');
                  }}
                >
                  🔄 Limpiar Filtro
                </button>
              </div>
            </header>

            <div className="inv-content-scroll-tsx">
              <div className="tsx-kpi-grid" style={{ marginBottom: 18 }}>
              <div className="tsx-kpi-card">
                <span className="tsx-kpi-label">🧾 Transacciones</span>
                <strong className="tsx-kpi-val" style={{ color: '#60a5fa' }}>
                  {filteredVentasHistory.length}
                </strong>
              </div>
              <div className="tsx-kpi-card">
                <span className="tsx-kpi-label">💵 Total Facturado</span>
                <strong className="tsx-kpi-val" style={{ color: '#10b981' }}>
                  {fmt(totalPeriodoVentas)}
                </strong>
              </div>
              <div className="tsx-kpi-card">
                <span className="tsx-kpi-label">📈 Ticket Promedio</span>
                <strong className="tsx-kpi-val" style={{ color: '#c084fc' }}>
                  {fmt(filteredVentasHistory.length ? totalPeriodoVentas / filteredVentasHistory.length : 0)}
                </strong>
              </div>
            </div>

            <div className="tsx-toolbar" style={{ flexWrap: 'wrap' }}>
              <input
                type="text"
                className="tsx-search-input"
                placeholder="🔍 Buscar por # ticket, cliente o método de pago..."
                value={histSearch}
                onChange={(e) => setHistSearch(e.target.value)}
              />
              <input
                type="date"
                className="tsx-input"
                style={{ width: 'auto' }}
                value={histDesde}
                onChange={(e) => setHistDesde(e.target.value)}
              />
              <input
                type="date"
                className="tsx-input"
                style={{ width: 'auto' }}
                value={histHasta}
                onChange={(e) => setHistHasta(e.target.value)}
              />
            </div>

            <div className="tsx-table-card">
              <table className="tsx-table">
                <thead>
                  <tr>
                    <th>Ticket</th>
                    <th>Fecha</th>
                    <th>Cliente</th>
                    <th>Método Pago</th>
                    <th>Total</th>
                    <th>Detalle</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredVentasHistory.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', padding: 28, color: '#94a3b8' }}>
                        No se encontraron ventas en este rango
                      </td>
                    </tr>
                  ) : (
                    filteredVentasHistory.map((v) => (
                      <tr key={v.id}>
                        <td style={{ fontWeight: 800 }}>#{v.numero_ticket}</td>
                        <td>{v.fecha ? new Date(v.fecha).toLocaleString() : '—'}</td>
                        <td>{v.cliente_nombre || 'Consumidor Final'}</td>
                        <td>
                          <span className="tsx-status-pill">{v.metodo_pago || 'Efectivo'}</span>
                        </td>
                        <td style={{ fontWeight: 800, color: '#10b981' }}>{fmt(v.total)}</td>
                        <td>
                          <button type="button" className="tsx-btn-sm" onClick={() => setSelectedVentaModal(v)}>
                            👁️ Ver Ticket
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

        {/* ══════════════════════════════════════════════════════════════════
            VISTA 5: STOCK BAJO
            ══════════════════════════════════════════════════════════════════ */}
        {activeModule === 'stockbajo' && (
          <div className="tsx-page-wrap">
            <header className="inv-topbar-tsx">
              <div className="inv-topbar-left" style={{ minWidth: 0, flex: 1 }}>
                {isMobile && (
                  <button
                    type="button"
                    className="btn-modules-tsx"
                    onClick={() => setMobileMenuOpen(true)}
                  >
                    <span>☰</span>
                    <span>Módulos</span>
                  </button>
                )}
                <div className="inv-module-heading" style={{ minWidth: 0, flex: 1 }}>
                  <span className="inv-module-icon">⚠️</span>
                  <div style={{ minWidth: 0, flex: 1, overflow: 'hidden' }}>
                    <h1 className="inv-module-title">Productos con Stock Bajo o Agotados</h1>
                    <p className="inv-module-subtitle page-subtitle-responsive">
                      Artículos cuyo inventario actual está en o por debajo del stock mínimo configurado
                    </p>
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <button type="button" className="tsx-btn-secondary" onClick={() => setActiveModule('pos')}>
                  🛒 Volver al POS
                </button>
              </div>
            </header>

            <div className="inv-content-scroll-tsx">
              {/* Dashboard Visual de Alertas con Recharts */}
              <InventarioDashboardVisual products={products} />

              {/* VISTA MÓVIL: Tarjetas apiladas (Fiel a Captura 8) */}
              <div className="stockbajo-mobile-cards">
              {lowStockProducts.length === 0 ? (
                <div style={{ background: '#121727', border: '1px solid #222d47', borderRadius: 14, padding: 28, textAlign: 'center', color: '#94a3b8' }}>
                  ✅ Todos los productos tienen buen nivel de stock
                </div>
              ) : (
                lowStockProducts.map((p) => (
                  <div
                    key={p.id}
                    style={{
                      background: '#121727',
                      border: '1px solid #222d47',
                      borderRadius: 14,
                      padding: '14px 14px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                      boxSizing: 'border-box',
                      width: '100%',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                      <div style={{ fontWeight: 800, fontSize: '0.98rem', color: '#f8fafc', lineHeight: 1.25 }}>
                        {p.nombre}
                      </div>
                      <span
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: 800,
                          padding: '2px 8px',
                          borderRadius: 6,
                          background: 'rgba(99, 102, 241, 0.15)',
                          color: '#a5b4fc',
                          flexShrink: 0,
                        }}
                      >
                        {p.categoria || 'General'}
                      </span>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        background: 'rgba(239, 68, 68, 0.08)',
                        border: '1px solid rgba(239, 68, 68, 0.25)',
                        borderRadius: 10,
                        padding: '10px 12px',
                      }}
                    >
                      <div>
                        <div style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase' }}>
                          STOCK ACTUAL
                        </div>
                        <div style={{ fontSize: '1.3rem', fontWeight: 900, color: p.stock <= 0 ? '#ef4444' : '#fbbf24' }}>
                          {p.stock} {p.unidad_medida || 'Und'}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '0.74rem', color: '#94a3b8' }}>Mínimo: {p.stock_minimo ?? 5}</div>
                        <div style={{ fontSize: '0.88rem', fontWeight: 800, color: '#38bdf8' }}>{fmt(p.precio)}</div>
                      </div>
                    </div>

                    <button
                      type="button"
                      style={{
                        minHeight: 42,
                        width: '100%',
                        background: '#1a2238',
                        border: '1px solid #2e3d5e',
                        color: '#f8fafc',
                        borderRadius: 8,
                        fontWeight: 800,
                        cursor: 'pointer',
                        fontSize: '0.88rem',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 6,
                      }}
                      onClick={() => {
                        setEditingProduct(p);
                        setProductModalOpen(true);
                      }}
                    >
                      📦 Abastecer / Editar
                    </button>
                  </div>
                ))
              )}
            </div>

            {/* VISTA ESCRITORIO: Tabla (Oculta en móvil vía CSS) */}
            <div className="stockbajo-desktop-table tsx-table-card">
              <table className="tsx-table">
                <thead>
                  <tr>
                    <th>Producto</th>
                    <th>Categoría</th>
                    <th>Stock Actual</th>
                    <th>Stock Mínimo</th>
                    <th>Precio</th>
                    <th>Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {lowStockProducts.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', padding: 28, color: '#94a3b8' }}>
                        ✅ Todos los productos tienen buen nivel de stock
                      </td>
                    </tr>
                  ) : (
                    lowStockProducts.map((p) => (
                      <tr key={p.id}>
                        <td style={{ fontWeight: 700 }}>{p.nombre}</td>
                        <td>{p.categoria || 'General'}</td>
                        <td style={{ fontWeight: 800, color: p.stock <= 0 ? '#ef4444' : '#fbbf24' }}>
                          {p.stock} {p.unidad_medida || 'Und'}
                        </td>
                        <td>{p.stock_minimo ?? 5}</td>
                        <td>{fmt(p.precio)}</td>
                        <td>
                          <button
                            type="button"
                            className="tsx-btn-sm"
                            onClick={() => {
                              setEditingProduct(p);
                              setProductModalOpen(true);
                            }}
                          >
                            📦 Abastecer / Editar
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

        {/* ══════════════════════════════════════════════════════════════════
            VISTA: REGISTRAR MOVIMIENTO (Entradas, salidas, devoluciones, ajustes)
            ══════════════════════════════════════════════════════════════════ */}
        {activeModule === 'movimientos' && (
          <RegistrarMovimientoView
            products={products}
            proveedores={proveedores}
            onUpdateProductStock={handleUpdateProductStock}
            onOpenScanner={openFormScanner}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            showToast={(tit, msj, t) => triggerPosToast(`${tit}${msj ? ': ' + msj : ''}`, t === 'error' ? 'error' : t === 'info' ? 'info' : 'success')}
          />
        )}

        {/* ══════════════════════════════════════════════════════════════════
            VISTA: PROVEEDORES (Contactos, RNC, teléfonos)
            ══════════════════════════════════════════════════════════════════ */}
        {activeModule === 'proveedores' && (
          <div className="tsx-page-wrap">
            <ProveedoresManagerView
              proveedores={proveedores}
              products={products}
              onSaveProveedor={handleSaveProveedor}
              onDeleteProveedor={handleDeleteProveedor}
              showToast={(tit, msj, t) => triggerPosToast(`${tit}${msj ? ': ' + msj : ''}`, t === 'error' ? 'error' : t === 'info' ? 'info' : 'success')}
            />
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            VISTA: COMPARADOR DE PRODUCTOS (Márgenes, rentabilidad, stock)
            ══════════════════════════════════════════════════════════════════ */}
        {activeModule === 'comparador' && (
          <ComparadorProductosView
            products={products}
            proveedores={proveedores}
          />
        )}

        {/* ══════════════════════════════════════════════════════════════════
            VISTA: EDITOR DE CATEGORÍAS (Categorías, subcategorías y marcas)
            ══════════════════════════════════════════════════════════════════ */}
        {activeModule === 'categorias' && (
          <div className="tsx-page-wrap">
            <CategoriasManagerView
              categorias={categorias}
              departamentos={departamentos}
              onSaveCategorias={handleSaveCategorias}
              onSaveDepartamentos={handleSaveDepartamentos}
              showToast={(tit, msj, t) => triggerPosToast(`${tit}${msj ? ': ' + msj : ''}`, t === 'error' ? 'error' : t === 'info' ? 'info' : 'success')}
            />
          </div>
        )}

        {/* ══════════════════════════════════════════════════════════════════
            VISTAS ADICIONALES DEL ERP
            ══════════════════════════════════════════════════════════════════ */}
        {activeModule === 'fidelidad' && (
          <TemaSettingsView
            products={products}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            showToast={(tit, msj, t) => triggerPosToast(`${tit}${msj ? ': ' + msj : ''}`, t === 'error' ? 'error' : t === 'info' ? 'info' : 'success')}
          />
        )}

        {/* ══════════════════════════════════════════════════════════════════
            VISTA: CONTROL DE ENVASES RETORNABLES (Botellas, botellones, huacales)
            ══════════════════════════════════════════════════════════════════ */}
        {activeModule === 'envases' && (
          <EnvasesManagerView
            clientes={clientes}
            proveedores={proveedores}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            showToast={(tit, msj, t) =>
              triggerPosToast(
                `${tit}${msj ? ': ' + msj : ''}`,
                t === 'error' ? 'error' : t === 'info' ? 'info' : 'success'
              )
            }
          />
        )}

        {/* ══════════════════════════════════════════════════════════════════
            VISTA: KITS Y COMBOS PROMOCIONALES (Agrupación de productos)
            ══════════════════════════════════════════════════════════════════ */}
        {activeModule === 'combos' && (
          <CombosManagerView
            products={products}
            categorias={categorias}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            showToast={(tit, msj, t) =>
              triggerPosToast(
                `${tit}${msj ? ': ' + msj : ''}`,
                t === 'error' ? 'error' : t === 'info' ? 'info' : 'success'
              )
            }
          />
        )}

        {/* ══════════════════════════════════════════════════════════════════
            VISTA: REABASTECIMIENTO Y LOGÍSTICA (ROP, LEAD TIME, WHATSAPP)
            ══════════════════════════════════════════════════════════════════ */}
        {activeModule === 'reabastecimiento' && (
          <ReabastecimientoManagerView
            products={products}
            ventasHistory={ventasHistory}
            proveedores={proveedores}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            onUpdateProductStock={handleUpdateProductStock}
            showToast={(tit, msj, t) =>
              triggerPosToast(
                `${tit}${msj ? ': ' + msj : ''}`,
                t === 'error' ? 'error' : t === 'info' ? 'info' : 'success'
              )
            }
          />
        )}

        {/* ══════════════════════════════════════════════════════════════════
            VISTA: FINANZAS, GRÁFICOS, CAPITAL EN ALMACÉN Y PROYECCIONES
            ══════════════════════════════════════════════════════════════════ */}
        {activeModule === 'finanzas' && (
          <FinanzasManagerView
            products={products}
            ventasHistory={ventasHistory}
            clientes={clientes}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            showToast={(tit, msj, t) =>
              triggerPosToast(
                `${tit}${msj ? ': ' + msj : ''}`,
                t === 'error' ? 'error' : t === 'info' ? 'info' : 'success'
              )
            }
          />
        )}

        {/* ══════════════════════════════════════════════════════════════════
            VISTA: AJUSTES GENERALES DEL SISTEMA Y POS (ITBIS, Datos, etc.)
            ══════════════════════════════════════════════════════════════════ */}
        {activeModule === 'ajustes' && (
          <AjustesConfigView
            itbisEnabled={itbisEnabled}
            itbisRate={itbisRate}
            onUpdateItbis={(enabled, rate) => {
              setItbisEnabled(enabled);
              setItbisRate(rate);
            }}
            showToast={(tit, msj, t) => triggerPosToast(`${tit}${msj ? ': ' + msj : ''}`, t === 'error' ? 'error' : t === 'info' ? 'info' : 'success')}
            onOpenCloudBackup={() => setExcelModalOpen(true)}
          />
        )}
      </div>

      {/* Modal Escáner de Cámara (Fiel a ERP_MDRPOST_TSX) */}
      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={handleBarcodeScan}
      />

      {/* Modal Crear / Editar Producto (Fiel a ProductFormModal.tsx de ERP_MDRPOST_TSX) */}
      <ProductFormModal
        open={productModalOpen}
        initialProduct={editingProduct}
        categorias={categorias}
        departamentos={departamentos}
        proveedores={proveedores}
        onClose={() => {
          setProductModalOpen(false);
          setEditingProduct(null);
        }}
        onSave={handleSaveProduct}
        onOpenScanner={(cb) => {
          setScannerTarget('form');
          setFormScannerCallback(() => cb);
          setScannerOpen(true);
        }}
      />

      {/* Modal Nativo de Confirmación para Eliminar Producto */}
      {productToDelete && (
        <div
          className="modal show"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(5, 8, 20, 0.78)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
            zIndex: 12000,
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setProductToDelete(null);
          }}
        >
          <div
            style={{
              background: '#151b2e',
              border: '1px solid rgba(239, 68, 68, 0.35)',
              borderRadius: 20,
              width: '100%',
              maxWidth: 420,
              overflow: 'hidden',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.7), 0 0 25px rgba(239, 68, 68, 0.15)',
              animation: 'modalSlideUp 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          >
            {/* Header con advertencia roja */}
            <div
              style={{
                background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.2) 0%, rgba(185, 28, 28, 0.1) 100%)',
                borderBottom: '1px solid rgba(239, 68, 68, 0.25)',
                padding: '16px 20px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 12,
                    background: 'rgba(239, 68, 68, 0.2)',
                    border: '1px solid rgba(239, 68, 68, 0.4)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#f87171',
                  }}
                >
                  <Trash2 size={20} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#f8fafc' }}>
                    Eliminar Producto
                  </h3>
                  <p style={{ margin: 0, fontSize: '0.75rem', color: '#fca5a5' }}>
                    Acción permanente e irreversible
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setProductToDelete(null)}
                style={{
                  background: 'rgba(255, 255, 255, 0.08)',
                  border: 'none',
                  borderRadius: '50%',
                  width: 32,
                  height: 32,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#94a3b8',
                  cursor: 'pointer',
                  transition: 'background 0.2s',
                }}
              >
                <X size={16} />
              </button>
            </div>

            {/* Cuerpo del modal */}
            <div style={{ padding: '20px' }}>
              <p style={{ margin: '0 0 16px 0', fontSize: '0.88rem', color: '#cbd5e1', lineHeight: 1.5 }}>
                ¿Estás seguro de que deseas eliminar permanentemente este producto del catálogo?
              </p>

              {/* Ficha resumen del producto */}
              <div
                style={{
                  background: '#0d121f',
                  border: '1px solid rgba(255, 255, 255, 0.08)',
                  borderRadius: 14,
                  padding: '12px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  marginBottom: 16,
                }}
              >
                {productToDelete.imagen ? (
                  <div
                    style={{
                      width: 50,
                      height: 50,
                      borderRadius: 10,
                      background: '#ffffff',
                      border: '1px solid rgba(255, 255, 255, 0.1)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'hidden',
                      flexShrink: 0,
                      padding: 2,
                    }}
                  >
                    <img
                      src={productToDelete.imagen}
                      alt={productToDelete.nombre}
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'contain',
                      }}
                    />
                  </div>
                ) : (
                  <div
                    style={{
                      width: 50,
                      height: 50,
                      borderRadius: 10,
                      background: 'rgba(124, 92, 255, 0.15)',
                      border: '1px solid rgba(124, 92, 255, 0.3)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '1.4rem',
                      flexShrink: 0,
                    }}
                  >
                    📦
                  </div>
                )}
                <div style={{ minWidth: 0, flex: 1 }}>
                  <h4
                    style={{
                      margin: '0 0 4px 0',
                      fontSize: '0.96rem',
                      fontWeight: 800,
                      color: '#f8fafc',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {productToDelete.nombre}
                  </h4>
                  <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6, fontSize: '0.78rem', color: '#94a3b8' }}>
                    <span>ID #{productToDelete.id}</span>
                    <span>•</span>
                    <span style={{ color: '#10b981', fontWeight: 700 }}>
                      Stock: {Number(productToDelete.stock || 0).toFixed(1)}
                    </span>
                    <span>•</span>
                    <span style={{ color: '#38bdf8', fontWeight: 700 }}>
                      RD$ {Number(productToDelete.precio || 0).toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Nota de advertencia */}
              <div
                style={{
                  background: 'rgba(239, 68, 68, 0.1)',
                  border: '1px solid rgba(239, 68, 68, 0.25)',
                  borderRadius: 10,
                  padding: '10px 12px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  marginBottom: 20,
                  fontSize: '0.78rem',
                  color: '#fca5a5',
                }}
              >
                <AlertTriangle size={16} style={{ flexShrink: 0, color: '#f87171' }} />
                <span>El producto ya no estará disponible para ventas en el POS ni en el inventario.</span>
              </div>

              {/* Botones de acción ergonómicos */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <button
                  type="button"
                  onClick={() => setProductToDelete(null)}
                  style={{
                    padding: '12px',
                    minHeight: 44,
                    borderRadius: 12,
                    background: '#1e293b',
                    border: '1px solid rgba(255, 255, 255, 0.1)',
                    color: '#cbd5e1',
                    fontWeight: 700,
                    fontSize: '0.88rem',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    transition: 'all 0.15s ease',
                  }}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const p = productToDelete;
                    setProducts((prev) => prev.filter((item) => item.id !== p.id));
                    void callPosSheetsApi('deleteProducto', { id: p.id });
                    if (!store.isDemoSession()) {
                      void supabaseSync.deleteProductFromSupabase(p.id);
                    }
                    triggerPosToast(`Producto "${p.nombre}" eliminado`, 'info');
                    setProductToDelete(null);
                  }}
                  style={{
                    padding: '12px',
                    minHeight: 44,
                    borderRadius: 12,
                    background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
                    border: 'none',
                    color: '#ffffff',
                    fontWeight: 800,
                    fontSize: '0.88rem',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    boxShadow: '0 4px 14px rgba(239, 68, 68, 0.4)',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <Trash2 size={16} />
                  Sí, Eliminar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Seleccionar / Asignar Cliente (con Nombre, Cámara QR y Lector NFC Activo) */}
      {clientModalOpen && (
        <div className="modal show" style={{ display: 'flex', zIndex: 11000 }}>
          <div className="modal-content" style={{ maxWidth: 500, width: '94%', padding: 18, maxHeight: '90dvh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <h3 style={{ margin: 0, fontSize: '1.05rem' }}>👤 Asignar Cliente</h3>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    padding: '2px 8px',
                    borderRadius: 999,
                    background: 'rgba(16,185,129,0.16)',
                    border: '1px solid rgba(16,185,129,0.35)',
                    color: '#34d399',
                    fontSize: '0.68rem',
                    fontWeight: 800,
                  }}
                >
                  <span
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: '50%',
                      background: '#10b981',
                      boxShadow: '0 0 6px #10b981',
                    }}
                  />
                  NFC Activo
                </span>
              </div>
              <button
                type="button"
                onClick={() => setClientModalOpen(false)}
                style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: '1.3rem', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            {/* Pestañas de Modo: [ 👤 Nombre ] [ 📷 Código QR ] [ 📡 Tarjeta NFC ] */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: 6,
                background: '#0b1020',
                padding: 4,
                borderRadius: 10,
                border: '1px solid rgba(255,255,255,0.1)',
                marginBottom: 12,
              }}
            >
              <button
                type="button"
                onClick={() => setClientModalMode('nombre')}
                style={{
                  padding: '8px 6px',
                  borderRadius: 8,
                  border: 'none',
                  background: clientModalMode === 'nombre' ? '#6366f1' : 'transparent',
                  color: clientModalMode === 'nombre' ? '#fff' : '#94a3b8',
                  fontWeight: 800,
                  fontSize: '0.78rem',
                  cursor: 'pointer',
                }}
              >
                👤 Nombre
              </button>
              <button
                type="button"
                onClick={() => {
                  if (clientModalMode === 'qr') void startClientQrCamera();
                  else setClientModalMode('qr');
                }}
                style={{
                  padding: '8px 6px',
                  borderRadius: 8,
                  border: 'none',
                  background: clientModalMode === 'qr' ? '#3b82f6' : 'transparent',
                  color: clientModalMode === 'qr' ? '#fff' : '#94a3b8',
                  fontWeight: 800,
                  fontSize: '0.78rem',
                  cursor: 'pointer',
                }}
              >
                📷 Escanear QR
              </button>
              <button
                type="button"
                onClick={() => {
                  setClientModalMode('nfc');
                  void startPosNfcReader();
                }}
                style={{
                  padding: '8px 6px',
                  borderRadius: 8,
                  border: 'none',
                  background: clientModalMode === 'nfc' ? '#7c5cff' : 'transparent',
                  color: clientModalMode === 'nfc' ? '#fff' : '#94a3b8',
                  fontWeight: 800,
                  fontSize: '0.78rem',
                  cursor: 'pointer',
                }}
              >
                📡 Tarjeta NFC
              </button>
            </div>

            {/* MODO 1: BÚSQUEDA POR NOMBRE / APODO / TELÉFONO */}
            {clientModalMode === 'nombre' && (
              <>
                <input
                  type="text"
                  placeholder="Buscar por nombre, apodo, teléfono, QR o NFC..."
                  value={clientSearch}
                  onChange={(e) => setClientSearch(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: 8,
                    border: '1px solid #334155',
                    background: '#0f172a',
                    color: '#fff',
                    marginBottom: 10,
                  }}
                />
                <div style={{ maxHeight: 300, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {clientes
                    .filter((c) =>
                      (
                        c.nombre +
                        ' ' +
                        (c.apodo || '') +
                        ' ' +
                        (c.telefono || '') +
                        ' ' +
                        (c.numeroCuenta || '') +
                        ' ' +
                        (c.codigoQR || '') +
                        ' ' +
                        (c.nfcUid || '')
                      )
                        .toLowerCase()
                        .includes(clientSearch.toLowerCase())
                    )
                    .map((c) => (
                      <div
                        key={c.id}
                        onClick={() => {
                          setSelectedClient(c);
                          setPayMethod('Crédito');
                          setClientModalOpen(false);
                          triggerPosToast(`👤 Cliente asignado: ${c.nombre}`, 'success');
                        }}
                        style={{
                          padding: '10px 12px',
                          borderRadius: 8,
                          background: 'rgba(255,255,255,0.04)',
                          border: '1px solid rgba(255,255,255,0.08)',
                          cursor: 'pointer',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 700 }}>
                            {c.nombre} {c.apodo ? `(${c.apodo})` : ''}
                          </div>
                          <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                            {c.telefono || 'Sin Tel.'} · Disp: {fmt(c.disponible)}
                          </div>
                        </div>
                        <span style={{ color: '#60a5fa', fontWeight: 700 }}>Elegir</span>
                      </div>
                    ))}
                </div>
              </>
            )}

            {/* MODO 2: ESCÁNER DE CÓDIGO QR DE CLIENTE */}
            {clientModalMode === 'qr' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div
                  style={{
                    position: 'relative',
                    borderRadius: 12,
                    overflow: 'hidden',
                    background: '#050814',
                    aspectRatio: '4 / 3',
                    maxHeight: 230,
                    border: '2px solid rgba(59,130,246,0.45)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <video ref={qrVideoRef} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  <canvas ref={qrCanvasRef} style={{ display: 'none' }} />

                  {qrCameraActive ? (
                    <>
                      <div
                        style={{
                          position: 'absolute',
                          width: 150,
                          height: 150,
                          border: '2px solid #10b981',
                          borderRadius: 14,
                          boxShadow: '0 0 20px rgba(16,185,129,0.35)',
                          pointerEvents: 'none',
                        }}
                      />
                      <div
                        style={{
                          position: 'absolute',
                          bottom: 8,
                          background: 'rgba(0,0,0,0.75)',
                          color: '#34d399',
                          fontSize: '0.72rem',
                          fontWeight: 800,
                          padding: '3px 10px',
                          borderRadius: 999,
                        }}
                      >
                        📷 Apunta al código QR de la tarjeta del cliente...
                      </div>
                    </>
                  ) : (
                    <div style={{ textAlign: 'center', padding: 16 }}>
                      <div style={{ fontSize: '2rem', marginBottom: 6 }}>📷</div>
                      <div style={{ fontSize: '0.78rem', color: '#cbd5e1', marginBottom: 10 }}>
                        {qrCameraError || 'Cámara en pausa o esperando permiso'}
                      </div>
                      <button
                        type="button"
                        onClick={() => void startClientQrCamera()}
                        style={{
                          padding: '8px 14px',
                          borderRadius: 8,
                          border: 'none',
                          background: '#3b82f6',
                          color: '#fff',
                          fontWeight: 800,
                          fontSize: '0.78rem',
                          cursor: 'pointer',
                        }}
                      >
                        Activar Cámara QR
                      </button>
                    </div>
                  )}
                </div>

                {qrCameraError && qrCameraActive && (
                  <div
                    style={{
                      padding: '8px 10px',
                      borderRadius: 8,
                      background: 'rgba(239,68,68,0.16)',
                      border: '1px solid rgba(239,68,68,0.35)',
                      color: '#fca5a5',
                      fontSize: '0.75rem',
                    }}
                  >
                    {qrCameraError}
                  </div>
                )}

                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    onClick={() => (qrCameraActive ? stopClientQrCamera() : void startClientQrCamera())}
                    style={{
                      flex: 1,
                      padding: '8px 10px',
                      borderRadius: 8,
                      border: '1px solid rgba(255,255,255,0.14)',
                      background: 'rgba(255,255,255,0.06)',
                      color: '#e2e8f0',
                      fontWeight: 700,
                      fontSize: '0.76rem',
                      cursor: 'pointer',
                    }}
                  >
                    {qrCameraActive ? '⏸ Pausar Cámara' : '▶️ Iniciar Cámara'}
                  </button>
                  <button
                    type="button"
                    onClick={() => qrFileInputRef.current?.click()}
                    style={{
                      padding: '8px 12px',
                      borderRadius: 8,
                      border: '1px solid rgba(59,130,246,0.45)',
                      background: 'rgba(59,130,246,0.18)',
                      color: '#93c5fd',
                      fontWeight: 700,
                      fontSize: '0.76rem',
                      cursor: 'pointer',
                    }}
                  >
                    📤 Subir Foto QR
                  </button>
                  <input
                    ref={qrFileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleClientQrFileUpload}
                    style={{ display: 'none' }}
                  />
                </div>

                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    type="text"
                    placeholder="O escribe código QR / N° de cuenta / ID..."
                    value={manualQrInput}
                    onChange={(e) => setManualQrInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && manualQrInput.trim()) {
                        processClientQrCode(manualQrInput.trim());
                        setManualQrInput('');
                      }
                    }}
                    style={{
                      flex: 1,
                      padding: '8px 10px',
                      borderRadius: 8,
                      border: '1px solid #334155',
                      background: '#0f172a',
                      color: '#fff',
                      fontSize: '0.8rem',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (manualQrInput.trim()) {
                        processClientQrCode(manualQrInput.trim());
                        setManualQrInput('');
                      }
                    }}
                    style={{
                      padding: '8px 12px',
                      borderRadius: 8,
                      border: 'none',
                      background: '#3b82f6',
                      color: '#fff',
                      fontWeight: 800,
                      fontSize: '0.78rem',
                      cursor: 'pointer',
                    }}
                  >
                    Buscar QR
                  </button>
                </div>
              </div>
            )}

            {/* MODO 3: LECTOR DE TARJETA / LLAVERO NFC */}
            {clientModalMode === 'nfc' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div
                  style={{
                    padding: '20px 16px',
                    borderRadius: 14,
                    background: 'linear-gradient(180deg, rgba(79,70,229,0.28) 0%, rgba(15,23,42,0.95) 100%)',
                    border: '1px solid rgba(124,92,255,0.45)',
                    textAlign: 'center',
                  }}
                >
                  <div style={{ fontSize: '2.2rem', marginBottom: 6 }}>📡</div>
                  <div style={{ fontWeight: 900, fontSize: '0.95rem', color: '#fff' }}>
                    Lector NFC Escuchando
                  </div>
                  <div style={{ fontSize: '0.76rem', color: '#c4b5fd', marginTop: 4 }}>
                    {nfcSupported
                      ? 'Sensor NFC activo. Acerca la tarjeta, llavero o celular del cliente al dispositivo.'
                      : 'Acerca un tag NFC compatible o ingresa el UID manualmente debajo.'}
                  </div>
                  <div
                    style={{
                      marginTop: 10,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '4px 12px',
                      borderRadius: 999,
                      background: 'rgba(16,185,129,0.16)',
                      border: '1px solid rgba(16,185,129,0.4)',
                      color: '#34d399',
                      fontSize: '0.72rem',
                      fontWeight: 800,
                    }}
                  >
                    <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#10b981' }} />
                    {nfcReading ? 'Sensor Activo y Listo' : 'Listo para Lectura'}
                  </div>
                </div>

                {nfcError && (
                  <div
                    style={{
                      padding: '8px 10px',
                      borderRadius: 8,
                      background: 'rgba(239,68,68,0.16)',
                      border: '1px solid rgba(239,68,68,0.35)',
                      color: '#fca5a5',
                      fontSize: '0.75rem',
                    }}
                  >
                    {nfcError}
                  </div>
                )}

                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    type="text"
                    placeholder="Ingresar UID NFC o N° de cuenta manualmente..."
                    value={manualNfcInput}
                    onChange={(e) => setManualNfcInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && manualNfcInput.trim()) {
                        processClientNfcPayload(manualNfcInput.trim(), manualNfcInput.trim());
                        setManualNfcInput('');
                      }
                    }}
                    style={{
                      flex: 1,
                      padding: '8px 10px',
                      borderRadius: 8,
                      border: '1px solid #334155',
                      background: '#0f172a',
                      color: '#fff',
                      fontSize: '0.8rem',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (manualNfcInput.trim()) {
                        processClientNfcPayload(manualNfcInput.trim(), manualNfcInput.trim());
                        setManualNfcInput('');
                      }
                    }}
                    style={{
                      padding: '8px 12px',
                      borderRadius: 8,
                      border: 'none',
                      background: '#7c5cff',
                      color: '#fff',
                      fontWeight: 800,
                      fontSize: '0.78rem',
                      cursor: 'pointer',
                    }}
                  >
                    Validar NFC
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Tickets en Pausa */}
      {showHeldModal && (
        <div className="modal show" style={{ display: 'flex', zIndex: 10000 }}>
          <div className="modal-content" style={{ maxWidth: 480, width: '92%', padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0 }}>📋 Tickets en Espera ({heldTickets.length})</h3>
              <button
                type="button"
                onClick={() => setShowHeldModal(false)}
                style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: '1.3rem', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>
            {heldTickets.length === 0 ? (
              <p style={{ color: '#94a3b8', textAlign: 'center', padding: 20 }}>No hay tickets pausados</p>
            ) : (
              heldTickets.map((t) => (
                <div
                  key={t.id}
                  style={{
                    padding: 12,
                    borderRadius: 10,
                    background: 'rgba(255,255,255,0.04)',
                    border: '1px solid rgba(255,255,255,0.08)',
                    marginBottom: 8,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 800 }}>
                      {t.id} · {t.cliente?.nombre || 'Cliente General'}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                      Hora: {t.fecha} · {t.items.length} productos
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      onClick={() => restoreHeldTicket(t)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: 8,
                        border: 'none',
                        background: '#10b981',
                        color: '#fff',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Restaurar
                    </button>
                    <button
                      type="button"
                      onClick={() => saveHeldToStorage(heldTickets.filter((h) => h.id !== t.id))}
                      style={{
                        padding: '6px 10px',
                        borderRadius: 8,
                        border: 'none',
                        background: 'rgba(239,68,68,0.2)',
                        color: '#f87171',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      ✕
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Modal de Pago / Cobro (Fiel a PosView.tsx de ERP_MDRPOST_TSX + NFC Activo y Búsqueda QR de Clientes) */}
      {paymentModalOpen && (
        <div className="modal show" style={{ display: 'flex', zIndex: 10000 }}>
          <div className="modal-content" style={{ maxWidth: 480, width: '94%', padding: 20, maxHeight: '92dvh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <h3 style={{ margin: 0 }}>🧧 Finalizar Venta</h3>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    padding: '3px 9px',
                    borderRadius: 999,
                    background: 'rgba(16,185,129,0.16)',
                    border: '1px solid rgba(16,185,129,0.4)',
                    color: '#34d399',
                    fontSize: '0.7rem',
                    fontWeight: 800,
                  }}
                  title="El lector NFC está activo: acerca la tarjeta del cliente en cualquier momento"
                >
                  <span
                    style={{
                      width: 7,
                      height: 7,
                      borderRadius: '50%',
                      background: '#10b981',
                      boxShadow: '0 0 8px #10b981',
                    }}
                  />
                  📡 NFC Activo
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPaymentModalOpen(false)}
                style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: '1.3rem', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            <div
              style={{
                background: 'rgba(16,185,129,0.12)',
                border: '1px solid rgba(16,185,129,0.3)',
                borderRadius: 12,
                padding: 12,
                textAlign: 'center',
                marginBottom: 12,
              }}
            >
              <div style={{ fontSize: '0.76rem', color: '#94a3b8' }}>TOTAL A PAGAR</div>
              <div style={{ fontSize: '1.75rem', fontWeight: 900, color: '#10b981' }}>{fmt(grandTotal)}</div>
            </div>

            {/* SECCIÓN DE CLIENTE EN FINALIZAR VENTA (CON BÚSQUEDA POR NOMBRE, QR Y NFC ACTIVO) */}
            <div
              style={{
                marginBottom: 12,
                padding: 12,
                borderRadius: 12,
                background:
                  payMethod === 'Crédito' && !selectedClient
                    ? 'rgba(245,158,11,0.12)'
                    : 'rgba(255,255,255,0.04)',
                border:
                  payMethod === 'Crédito' && !selectedClient
                    ? '1px solid rgba(245,158,11,0.4)'
                    : '1px solid rgba(255,255,255,0.1)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <div>
                  <div style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 700 }}>
                    {payMethod === 'Crédito' ? 'CLIENTE PARA CRÉDITO / FIADO *' : 'CLIENTE DE LA VENTA'}
                  </div>
                  <div style={{ fontWeight: 800, fontSize: '0.94rem', color: '#fff', marginTop: 2 }}>
                    {selectedClient
                      ? `👤 ${selectedClient.nombre}${selectedClient.apodo ? ` (${selectedClient.apodo})` : ''}`
                      : '👤 Consumidor Final (Sin asignar)'}
                  </div>
                  {selectedClient ? (
                    <div style={{ fontSize: '0.75rem', color: '#34d399', fontWeight: 700, marginTop: 2 }}>
                      Tel: {selectedClient.telefono || 'N/A'} · Crédito Disp: {fmt(selectedClient.disponible)}
                    </div>
                  ) : (
                    <div style={{ fontSize: '0.72rem', color: '#a5b4fc', marginTop: 2 }}>
                      📡 Acerca su tarjeta NFC ahora o búscalo por QR / Nombre
                    </div>
                  )}
                </div>
                {selectedClient && (
                  <button
                    type="button"
                    onClick={() => setSelectedClient(null)}
                    style={{
                      padding: '4px 8px',
                      borderRadius: 6,
                      border: '1px solid rgba(248,113,113,0.35)',
                      background: 'rgba(248,113,113,0.12)',
                      color: '#f87171',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Quitar
                  </button>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                <button
                  type="button"
                  onClick={() => {
                    setClientModalMode('nombre');
                    setClientModalOpen(true);
                  }}
                  style={{
                    padding: '7px 6px',
                    borderRadius: 8,
                    border: '1px solid rgba(255,255,255,0.14)',
                    background: 'rgba(255,255,255,0.06)',
                    color: '#e2e8f0',
                    fontSize: '0.74rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  🔍 Nombre
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setClientModalMode('qr');
                    setClientModalOpen(true);
                  }}
                  style={{
                    padding: '7px 6px',
                    borderRadius: 8,
                    border: '1px solid rgba(59,130,246,0.45)',
                    background: 'rgba(59,130,246,0.18)',
                    color: '#93c5fd',
                    fontSize: '0.74rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  📷 Buscar QR
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setClientModalMode('nfc');
                    setClientModalOpen(true);
                  }}
                  style={{
                    padding: '7px 6px',
                    borderRadius: 8,
                    border: '1px solid rgba(124,92,255,0.45)',
                    background: 'rgba(124,92,255,0.18)',
                    color: '#c4b5fd',
                    fontSize: '0.74rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  📡 Lector NFC
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8, marginBottom: 14 }}>
              {(['Efectivo', 'Tarjeta', 'Transferencia', 'Crédito'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPayMethod(m)}
                  style={{
                    padding: '10px',
                    borderRadius: 10,
                    border: payMethod === m ? '2px solid #6366f1' : '1px solid rgba(255,255,255,0.12)',
                    background: payMethod === m ? 'rgba(99,102,241,0.22)' : 'rgba(255,255,255,0.04)',
                    color: '#fff',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {m === 'Efectivo' && '💵 '}
                  {m === 'Tarjeta' && '💳 '}
                  {m === 'Transferencia' && '🏦 '}
                  {m === 'Crédito' && '📝 '}
                  {m}
                </button>
              ))}
            </div>

            {payMethod === 'Efectivo' && (
              <div style={{ marginBottom: 14 }}>
                <label style={{ display: 'block', fontSize: '0.82rem', color: '#94a3b8', marginBottom: 6 }}>
                  Monto Recibido (RD$):
                </label>
                <input
                  type="number"
                  value={cashReceived}
                  onChange={(e) => setCashReceived(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '11px',
                    borderRadius: 10,
                    border: '1px solid #334155',
                    background: '#0f172a',
                    color: '#fff',
                    fontSize: '1.15rem',
                    fontWeight: 800,
                  }}
                />
                <div
                  style={{
                    marginTop: 8,
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '0.96rem',
                    fontWeight: 800,
                    color: '#fbbf24',
                  }}
                >
                  <span>Cambio a devolver:</span>
                  <span>{fmt(Math.max(0, Number(cashReceived || 0) - grandTotal))}</span>
                </div>
              </div>
            )}

            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                onClick={() => setPaymentModalOpen(false)}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: 10,
                  border: '1px solid rgba(255,255,255,0.15)',
                  background: 'transparent',
                  color: '#cbd5e1',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={processingSale}
                onClick={handleFinalizeSale}
                style={{
                  flex: 2,
                  padding: '12px',
                  borderRadius: 10,
                  border: 'none',
                  background: 'linear-gradient(135deg, #10b981, #059669)',
                  color: '#fff',
                  fontWeight: 900,
                  fontSize: '1rem',
                  cursor: 'pointer',
                }}
              >
                {processingSale ? 'Procesando...' : '✅ Confirmar Cobro'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Detalle / Comprobante de Ticket Emitido (Fiel a HistorialVentasView.tsx) */}
      {selectedVentaModal && (
        <div className="modal show" style={{ display: 'flex', zIndex: 10000 }}>
          <div className="modal-content" style={{ maxWidth: 460, width: '92%', padding: 22 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0 }}>🧾 Ticket #{selectedVentaModal.numero_ticket}</h3>
              <button
                type="button"
                onClick={() => setSelectedVentaModal(null)}
                style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: '1.3rem', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>
            <p style={{ margin: '4px 0', color: '#cbd5e1', fontSize: '0.88rem' }}>
              <strong>Empresa:</strong> {datosColmado.nombre || 'Colmapp Post'}
            </p>
            <p style={{ margin: '4px 0', color: '#cbd5e1', fontSize: '0.88rem' }}>
              <strong>Cliente:</strong> {selectedVentaModal.cliente_nombre || 'Consumidor Final'}
            </p>
            <p style={{ margin: '4px 0', color: '#cbd5e1', fontSize: '0.88rem' }}>
              <strong>Fecha:</strong> {new Date(selectedVentaModal.fecha).toLocaleString()}
            </p>
            <p style={{ margin: '4px 0 14px', color: '#cbd5e1', fontSize: '0.88rem' }}>
              <strong>Método de Pago:</strong> {selectedVentaModal.metodo_pago}
            </p>
            <div
              style={{
                borderTop: '1px solid rgba(255,255,255,0.1)',
                borderBottom: '1px solid rgba(255,255,255,0.1)',
                padding: '10px 0',
                marginBottom: 14,
              }}
            >
              {selectedVentaModal.items.map((it, idx) => (
                <div
                  key={idx}
                  style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, fontSize: '0.86rem' }}
                >
                  <span>
                    {it.cantidad}x {it.nombre}
                  </span>
                  <strong>{fmt(it.precio_unitario * it.cantidad)}</strong>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', color: '#94a3b8' }}>
              <span>Subtotal:</span>
              <span>{fmt(selectedVentaModal.subtotal)}</span>
            </div>
            {selectedVentaModal.descuento > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', color: '#fbbf24' }}>
                <span>Descuento:</span>
                <span>-{fmt(selectedVentaModal.descuento)}</span>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', color: '#94a3b8', marginBottom: 8 }}>
              <span>ITBIS:</span>
              <span>{fmt(selectedVentaModal.impuesto)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '1.2rem', fontWeight: 900 }}>
              <span>TOTAL:</span>
              <span style={{ color: '#10b981' }}>{fmt(selectedVentaModal.total)}</span>
            </div>
            <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
              <button
                type="button"
                className="btn-secondary-tsx"
                style={{ flex: 1 }}
                onClick={() => window.print()}
              >
                🖨️ Imprimir
              </button>
              <button
                type="button"
                className="btn-primary-tsx"
                style={{ flex: 1 }}
                onClick={() => setSelectedVentaModal(null)}
              >
                Aceptar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Configuración y Sincronización de Productos con Google Sheets (.gs) */}
      {sheetsModalOpen && (
        <div className="modal show" style={{ display: 'flex', zIndex: 10000 }}>
          <div className="modal-content" style={{ maxWidth: 500, width: '92%', padding: 22 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
                📊 Productos en Google Sheets
              </h3>
              <button
                type="button"
                onClick={() => setSheetsModalOpen(false)}
                style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: '1.3rem', cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>

            <p style={{ margin: '0 0 12px', color: '#94a3b8', fontSize: '0.84rem', lineHeight: 1.45 }}>
              Pega la URL de la aplicación web (terminada en <code>/exec</code>) de tu Google Apps Script (<code>database/productos_google_sheet.gs</code>) para alojar y sincronizar automáticamente todos tus productos y su stock en Google Sheets.
            </p>

            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#cbd5e1', marginBottom: 6 }}>
              URL del Web App de Google Apps Script (/exec):
            </label>
            <input
              type="url"
              placeholder="https://script.google.com/macros/s/AKfycb.../exec"
              value={sheetsUrl}
              onChange={(e) => setSheetsUrl(e.target.value)}
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: 10,
                border: '1px solid #334155',
                background: '#0f172a',
                color: '#fff',
                fontSize: '0.85rem',
                marginBottom: 14,
              }}
            />

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
              <button
                type="button"
                className="btn-primary-tsx"
                style={{ flex: 1 }}
                disabled={sheetsSyncing}
                onClick={() => {
                  const clean = sheetsUrl.trim();
                  localStorage.setItem('colmapp_pos_sheets_url', clean);
                  if (clean) store.setWebAppUrl(clean);
                  triggerPosToast('✅ URL de Google Sheets guardada', 'success');
                }}
              >
                💾 Guardar URL
              </button>

              <button
                type="button"
                className="btn-secondary-tsx"
                style={{ flex: 1 }}
                disabled={sheetsSyncing || !sheetsUrl.trim()}
                onClick={async () => {
                  const clean = sheetsUrl.trim();
                  if (!clean) return;
                  localStorage.setItem('colmapp_pos_sheets_url', clean);
                  setSheetsSyncing(true);
                  try {
                    const res = await callPosSheetsApi('getProductos', {}, clean);
                    if (res && res.success && Array.isArray(res.productos)) {
                      if (res.productos.length > 0) {
                        setProducts(res.productos);
                        if (!store.isDemoSession()) {
                          void supabaseSync.syncAllProductsToSupabase(res.productos);
                        }
                        triggerPosToast(`📥 ${res.productos.length} productos cargados de Google Sheet y respaldados`, 'success');
                      } else {
                        triggerPosToast('La hoja Productos está vacía en Google Sheet', 'info');
                      }
                    } else {
                      triggerPosToast('No se pudo leer la hoja Productos. Verifica la URL /exec', 'error');
                    }
                  } finally {
                    setSheetsSyncing(false);
                  }
                }}
              >
                {sheetsSyncing ? '⏳ Sincronizando...' : '📥 Descargar de Sheet'}
              </button>
            </div>

            <button
              type="button"
              style={{
                width: '100%',
                padding: '11px 14px',
                borderRadius: 10,
                border: '1px solid rgba(16,185,129,0.4)',
                background: 'rgba(16,185,129,0.16)',
                color: '#34d399',
                fontWeight: 800,
                fontSize: '0.86rem',
                cursor: sheetsSyncing || !sheetsUrl.trim() ? 'not-allowed' : 'pointer',
              }}
              disabled={sheetsSyncing || !sheetsUrl.trim()}
              onClick={async () => {
                const clean = sheetsUrl.trim();
                if (!clean) return;
                localStorage.setItem('colmapp_pos_sheets_url', clean);
                setSheetsSyncing(true);
                try {
                  const res = await callPosSheetsApi('syncProductosMasivo', { productos: products }, clean);
                  if (res && res.success) {
                    triggerPosToast(`📤 ${products.length} productos subidos a Google Sheet`, 'success');
                  } else {
                    triggerPosToast('Error al subir productos a Google Sheet', 'error');
                  }
                } finally {
                  setSheetsSyncing(false);
                }
              }}
            >
              📤 Subir mis {products.length} productos actuales a Google Sheet
            </button>
          </div>
        </div>
      )}

      {/* Modal Historial de Cambios de Precio */}
      <HistorialPreciosModal
        open={priceHistoryModalOpen}
        onClose={() => setPriceHistoryModalOpen(false)}
        producto={priceHistoryProduct}
        allProducts={products}
      />

      {/* Modal de Importación y Exportación Excel (.xlsx) - Solo para Computadora */}
      <ExcelImportExportModal
        open={excelModalOpen}
        onClose={() => setExcelModalOpen(false)}
        products={products}
        onProductsUpdated={(nuevos) => {
          setProducts(nuevos);
          try {
            const rawCats = localStorage.getItem('mdr_categorias_tsx');
            if (rawCats) setCategorias(JSON.parse(rawCats));
            const rawDeptos = localStorage.getItem('mdr_departamentos_tsx');
            if (rawDeptos) setDepartamentos(JSON.parse(rawDeptos));
          } catch {}
        }}
        onToast={(msg, tipo) => triggerPosToast(msg, tipo)}
      />

      {/* Modal de Receptor de Pistola Móvil Remota (Lector de Código de Barras) */}
      <PistolaReceiverModal
        open={pistolaModalOpen}
        onClose={() => setPistolaModalOpen(false)}
        pairingCode={pistolaCode}
        onGenerateNewCode={handleGenerateNewPistolaCode}
        pistolaStatus={pistolaStatus}
      />
    </div>
  );
};
