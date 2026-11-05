import React, { useState, useMemo, useEffect } from 'react';
import {
  Wine,
  Plus,
  ArrowDownLeft,
  ArrowUpRight,
  RefreshCw,
  Search,
  Users,
  Package,
  Layers,
  History,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  Phone,
  DollarSign,
  Truck,
  Filter,
  Check,
  X,
  Edit2,
  Trash2
} from 'lucide-react';
import { ClienteCalculado } from '../../types';
import { ErpProducto, ErpProveedor } from './ProductFormModal';

export interface TipoEnvase {
  id: string;
  nombre: string;
  categoria: 'cerveza' | 'refresco' | 'agua' | 'huacal' | 'otro';
  capacidad: string;
  costoGarantia: number; // RD$ de depósito
  stockLlenos: number; // Listos para vender
  stockVacios: number; // Vacíos en colmado
  prestados: number; // En poder de clientes
}

export interface MovimientoEnvase {
  id: string;
  fecha: string;
  tipo: 'prestamo' | 'devolucion' | 'canje_proveedor' | 'ajuste';
  envaseId: string;
  envaseNombre: string;
  cantidad: number;
  clienteId?: number;
  clienteNombre?: string;
  proveedorId?: number;
  proveedorNombre?: string;
  garantiaCobrada?: number;
  garantiaDevuelta?: number;
  nota?: string;
}

const DEFAULT_ENVASES: TipoEnvase[] = [
  {
    id: 'env-1',
    nombre: 'Botella Cerveza Grande / Jumbo',
    categoria: 'cerveza',
    capacidad: 'Grande 650ml / 1L',
    costoGarantia: 40,
    stockLlenos: 84,
    stockVacios: 36,
    prestados: 22,
  },
  {
    id: 'env-2',
    nombre: 'Botella Cerveza Regular / Pequeña',
    categoria: 'cerveza',
    capacidad: '12oz / 355ml',
    costoGarantia: 30,
    stockLlenos: 120,
    stockVacios: 48,
    prestados: 18,
  },
  {
    id: 'env-3',
    nombre: 'Botella Refresco de Vidrio',
    categoria: 'refresco',
    capacidad: '10oz - 16oz',
    costoGarantia: 25,
    stockLlenos: 60,
    stockVacios: 24,
    prestados: 14,
  },
  {
    id: 'env-4',
    nombre: 'Huacal Completo Cervecería',
    categoria: 'huacal',
    capacidad: '16 botellas',
    costoGarantia: 400,
    stockLlenos: 8,
    stockVacios: 5,
    prestados: 3,
  },
  {
    id: 'env-5',
    nombre: 'Botellón de Agua de 5 Galones',
    categoria: 'agua',
    capacidad: '5 Galones (19L)',
    costoGarantia: 350,
    stockLlenos: 26,
    stockVacios: 12,
    prestados: 9,
  },
];

const DEFAULT_MOVIMIENTOS: MovimientoEnvase[] = [
  {
    id: 'mov-1',
    fecha: new Date(Date.now() - 3600000 * 3).toLocaleString('es-DO', { dateStyle: 'short', timeStyle: 'short' }),
    tipo: 'prestamo',
    envaseId: 'env-1',
    envaseNombre: 'Botella Cerveza Grande / Jumbo',
    cantidad: 2,
    clienteId: 1,
    clienteNombre: 'Juan Pérez (El Rubio)',
    garantiaCobrada: 0,
    nota: 'Fiado de envase, devuelve mañana domingo',
  },
  {
    id: 'mov-2',
    fecha: new Date(Date.now() - 3600000 * 6).toLocaleString('es-DO', { dateStyle: 'short', timeStyle: 'short' }),
    tipo: 'devolucion',
    envaseId: 'env-5',
    envaseNombre: 'Botellón de Agua de 5 Galones',
    cantidad: 1,
    clienteId: 2,
    clienteNombre: 'María Rodríguez',
    garantiaDevuelta: 350,
    nota: 'Devolvió botellón vacío, se reembolsó depósito',
  },
  {
    id: 'mov-3',
    fecha: new Date(Date.now() - 3600000 * 18).toLocaleString('es-DO', { dateStyle: 'short', timeStyle: 'short' }),
    tipo: 'canje_proveedor',
    envaseId: 'env-4',
    envaseNombre: 'Huacal Completo Cervecería',
    cantidad: 4,
    proveedorId: 1,
    proveedorNombre: 'Cervecería Nacional Dominicana',
    nota: 'Canje de vacíos con el camión de reparto',
  },
];

interface EnvasesManagerViewProps {
  clientes: ClienteCalculado[];
  proveedores: ErpProveedor[];
  onOpenMobileMenu?: () => void;
  showToast: (titulo: string, msj?: string, tipo?: 'success' | 'error' | 'info' | 'warning') => void;
}

export const EnvasesManagerView: React.FC<EnvasesManagerViewProps> = ({
  clientes,
  proveedores,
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

  // Estado de Envases y Movimientos con persistencia segura en localStorage
  const [envases, setEnvases] = useState<TipoEnvase[]>(() => {
    try {
      const saved = localStorage.getItem('mdr_envases_catalogo');
      if (saved) return JSON.parse(saved);
    } catch {}
    return DEFAULT_ENVASES;
  });

  const [movimientos, setMovimientos] = useState<MovimientoEnvase[]>(() => {
    try {
      const saved = localStorage.getItem('mdr_envases_movimientos');
      if (saved) return JSON.parse(saved);
    } catch {}
    return DEFAULT_MOVIMIENTOS;
  });

  const [activeTab, setActiveTab] = useState<'balance' | 'clientes' | 'movimientos' | 'catalogo'>('balance');
  const [search, setSearch] = useState('');

  // Modales
  const [modalNuevoMov, setModalNuevoMov] = useState(false);
  const [modalEditarEnvase, setModalEditarEnvase] = useState(false);
  const [isCreatingEnvase, setIsCreatingEnvase] = useState(false);
  const [selectedEnvase, setSelectedEnvase] = useState<TipoEnvase | null>(null);

  // Formulario editar / crear envase
  const [editNombre, setEditNombre] = useState('');
  const [editCategoria, setEditCategoria] = useState<'cerveza' | 'refresco' | 'agua' | 'huacal' | 'otro'>('cerveza');
  const [editCapacidad, setEditCapacidad] = useState('');
  const [editCostoGarantia, setEditCostoGarantia] = useState<number>(30);
  const [editStockLlenos, setEditStockLlenos] = useState<number>(0);
  const [editStockVacios, setEditStockVacios] = useState<number>(0);
  const [editPrestados, setEditPrestados] = useState<number>(0);

  const handleOpenEditEnvase = (env: TipoEnvase) => {
    setSelectedEnvase(env);
    setIsCreatingEnvase(false);
    setEditNombre(env.nombre);
    setEditCategoria(env.categoria);
    setEditCapacidad(env.capacidad);
    setEditCostoGarantia(env.costoGarantia);
    setEditStockLlenos(env.stockLlenos);
    setEditStockVacios(env.stockVacios);
    setEditPrestados(env.prestados);
    setModalEditarEnvase(true);
  };

  const handleOpenCreateEnvase = () => {
    setSelectedEnvase(null);
    setIsCreatingEnvase(true);
    setEditNombre('');
    setEditCategoria('cerveza');
    setEditCapacidad('');
    setEditCostoGarantia(40);
    setEditStockLlenos(0);
    setEditStockVacios(0);
    setEditPrestados(0);
    setModalEditarEnvase(true);
  };

  const handleSaveEnvase = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNombre = editNombre.trim();
    if (!cleanNombre) {
      showToast('Nombre requerido', 'Ingresa el nombre del envase', 'warning');
      return;
    }

    if (isCreatingEnvase) {
      const nuevo: TipoEnvase = {
        id: `env-${Date.now()}`,
        nombre: cleanNombre,
        categoria: editCategoria,
        capacidad: editCapacidad.trim() || 'Estándar',
        costoGarantia: Math.max(0, Number(editCostoGarantia) || 0),
        stockLlenos: Math.max(0, Number(editStockLlenos) || 0),
        stockVacios: Math.max(0, Number(editStockVacios) || 0),
        prestados: Math.max(0, Number(editPrestados) || 0),
      };
      setEnvases((prev) => [...prev, nuevo]);
      showToast('Envase creado', `"${cleanNombre}" añadido al catálogo`, 'success');
    } else if (selectedEnvase) {
      setEnvases((prev) =>
        prev.map((e) =>
          e.id === selectedEnvase.id
            ? {
                ...e,
                nombre: cleanNombre,
                categoria: editCategoria,
                capacidad: editCapacidad.trim() || 'Estándar',
                costoGarantia: Math.max(0, Number(editCostoGarantia) || 0),
                stockLlenos: Math.max(0, Number(editStockLlenos) || 0),
                stockVacios: Math.max(0, Number(editStockVacios) || 0),
                prestados: Math.max(0, Number(editPrestados) || 0),
              }
            : e
        )
      );
      showToast('Envase actualizado', `"${cleanNombre}" guardado con éxito`, 'success');
    }

    setModalEditarEnvase(false);
    setSelectedEnvase(null);
  };

  const handleDeleteEnvase = (id: string, nombre: string) => {
    if (confirm(`¿Estás seguro de eliminar el envase "${nombre}"?`)) {
      setEnvases((prev) => prev.filter((e) => e.id !== id));
      setModalEditarEnvase(false);
      setSelectedEnvase(null);
      showToast('Envase eliminado', `"${nombre}" fue removido`, 'info');
    }
  };

  // Formulario nuevo movimiento
  const [formTipo, setFormTipo] = useState<'prestamo' | 'devolucion' | 'canje_proveedor' | 'ajuste'>('prestamo');
  const [formEnvaseId, setFormEnvaseId] = useState<string>(envases[0]?.id || '');
  const [formCantidad, setFormCantidad] = useState<number>(1);
  const [formClienteId, setFormClienteId] = useState<string>('');
  const [formProveedorId, setFormProveedorId] = useState<string>('');
  const [formGarantia, setFormGarantia] = useState<number>(0);
  const [formNota, setFormNota] = useState<string>('');

  // Guardar en localStorage
  useEffect(() => {
    try {
      localStorage.setItem('mdr_envases_catalogo', JSON.stringify(envases));
    } catch {}
  }, [envases]);

  useEffect(() => {
    try {
      localStorage.setItem('mdr_envases_movimientos', JSON.stringify(movimientos));
    } catch {}
  }, [movimientos]);

  // Actualizar garantía automática cuando cambia el envase seleccionado en el modal
  useEffect(() => {
    const cur = envases.find((e) => e.id === formEnvaseId);
    if (cur) {
      setFormGarantia(cur.costoGarantia * formCantidad);
    }
  }, [formEnvaseId, formCantidad, envases]);

  // KPIs Generales
  const kpis = useMemo(() => {
    let totalLlenos = 0;
    let totalVacios = 0;
    let totalPrestados = 0;
    let valorGarantiasCalle = 0;

    envases.forEach((e) => {
      totalLlenos += e.stockLlenos;
      totalVacios += e.stockVacios;
      totalPrestados += e.prestados;
      valorGarantiasCalle += e.prestados * e.costoGarantia;
    });

    return {
      totalEnTienda: totalLlenos + totalVacios,
      totalLlenos,
      totalVacios,
      totalPrestados,
      valorGarantiasCalle,
    };
  }, [envases]);

  // Clientes con Deuda de Envases (calculado a partir de movimientos)
  const clientesConDeuda = useMemo(() => {
    const balancePorCliente: Record<
      number,
      {
        clienteId: number;
        clienteNombre: string;
        clienteTelefono?: string;
        envases: Record<string, { envaseNombre: string; debidas: number; garantia: number }>;
        totalDebidas: number;
        ultimaFecha: string;
      }
    > = {};

    // Cargar clientes existentes del prop
    clientes.forEach((c) => {
      balancePorCliente[c.id] = {
        clienteId: c.id,
        clienteNombre: c.nombre + (c.apodo ? ` (${c.apodo})` : ''),
        clienteTelefono: c.telefono,
        envases: {},
        totalDebidas: 0,
        ultimaFecha: '',
      };
    });

    // Procesar historial de movimientos
    movimientos.forEach((m) => {
      if (!m.clienteId) return;
      if (!balancePorCliente[m.clienteId]) {
        balancePorCliente[m.clienteId] = {
          clienteId: m.clienteId,
          clienteNombre: m.clienteNombre || `Cliente #${m.clienteId}`,
          envases: {},
          totalDebidas: 0,
          ultimaFecha: m.fecha,
        };
      }

      const cli = balancePorCliente[m.clienteId];
      if (!cli.envases[m.envaseId]) {
        cli.envases[m.envaseId] = {
          envaseNombre: m.envaseNombre,
          debidas: 0,
          garantia: 0,
        };
      }

      if (m.tipo === 'prestamo') {
        cli.envases[m.envaseId].debidas += m.cantidad;
        cli.totalDebidas += m.cantidad;
        cli.envases[m.envaseId].garantia += m.garantiaCobrada || 0;
      } else if (m.tipo === 'devolucion') {
        cli.envases[m.envaseId].debidas = Math.max(0, cli.envases[m.envaseId].debidas - m.cantidad);
        cli.totalDebidas = Math.max(0, cli.totalDebidas - m.cantidad);
        cli.envases[m.envaseId].garantia = Math.max(0, cli.envases[m.envaseId].garantia - (m.garantiaDevuelta || 0));
      }
      cli.ultimaFecha = m.fecha;
    });

    return Object.values(balancePorCliente)
      .filter((c) => c.totalDebidas > 0)
      .filter((c) => {
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return c.clienteNombre.toLowerCase().includes(q) || (c.clienteTelefono && c.clienteTelefono.includes(q));
      })
      .sort((a, b) => b.totalDebidas - a.totalDebidas);
  }, [clientes, movimientos, search]);

  // Envases filtrados
  const filteredEnvases = useMemo(() => {
    if (!search.trim()) return envases;
    const q = search.toLowerCase();
    return envases.filter((e) => e.nombre.toLowerCase().includes(q) || e.capacidad.toLowerCase().includes(q));
  }, [envases, search]);

  // Movimientos filtrados
  const filteredMovimientos = useMemo(() => {
    if (!search.trim()) return movimientos;
    const q = search.toLowerCase();
    return movimientos.filter(
      (m) =>
        m.envaseNombre.toLowerCase().includes(q) ||
        (m.clienteNombre && m.clienteNombre.toLowerCase().includes(q)) ||
        (m.proveedorNombre && m.proveedorNombre.toLowerCase().includes(q)) ||
        (m.nota && m.nota.toLowerCase().includes(q))
    );
  }, [movimientos, search]);

  // Registrar nuevo movimiento
  const handleRegistrarMovimiento = (e: React.FormEvent) => {
    e.preventDefault();
    if (formCantidad <= 0) {
      showToast('Cantidad inválida', 'Debes ingresar al menos 1 envase', 'warning');
      return;
    }

    const targetEnvase = envases.find((item) => item.id === formEnvaseId);
    if (!targetEnvase) {
      showToast('Error', 'Selecciona un envase válido', 'error');
      return;
    }

    let cliNombre = '';
    if (formClienteId) {
      const cli = clientes.find((c) => String(c.id) === formClienteId);
      cliNombre = cli ? `${cli.nombre}${cli.apodo ? ' (' + cli.apodo + ')' : ''}` : `Cliente #${formClienteId}`;
    }

    let provNombre = '';
    if (formProveedorId) {
      const prov = proveedores.find((p) => String(p.id) === formProveedorId);
      provNombre = prov ? prov.nombre : `Proveedor #${formProveedorId}`;
    }

    const nuevoMov: MovimientoEnvase = {
      id: `mov-${Date.now()}`,
      fecha: new Date().toLocaleString('es-DO', { dateStyle: 'short', timeStyle: 'short' }),
      tipo: formTipo,
      envaseId: targetEnvase.id,
      envaseNombre: targetEnvase.nombre,
      cantidad: formCantidad,
      clienteId: formClienteId ? Number(formClienteId) : undefined,
      clienteNombre: cliNombre || undefined,
      proveedorId: formProveedorId ? Number(formProveedorId) : undefined,
      proveedorNombre: provNombre || undefined,
      garantiaCobrada: formTipo === 'prestamo' ? formGarantia : 0,
      garantiaDevuelta: formTipo === 'devolucion' ? formGarantia : 0,
      nota: formNota.trim() || undefined,
    };

    // Actualizar stock del envase según el movimiento
    setEnvases((prev) =>
      prev.map((item) => {
        if (item.id !== targetEnvase.id) return item;
        const updated = { ...item };
        if (formTipo === 'prestamo') {
          updated.stockLlenos = Math.max(0, updated.stockLlenos - formCantidad);
          updated.prestados += formCantidad;
        } else if (formTipo === 'devolucion') {
          updated.prestados = Math.max(0, updated.prestados - formCantidad);
          updated.stockVacios += formCantidad;
        } else if (formTipo === 'canje_proveedor') {
          // Salen vacíos y entran llenos
          updated.stockVacios = Math.max(0, updated.stockVacios - formCantidad);
          updated.stockLlenos += formCantidad;
        }
        return updated;
      })
    );

    setMovimientos((prev) => [nuevoMov, ...prev]);
    setModalNuevoMov(false);
    setFormNota('');
    showToast('Movimiento registrado', `${nuevoMov.envaseNombre} (${formCantidad} uds)`, 'success');
  };

  // Acción rápida: Registrar devolución de un cliente
  const handleQuickDevolucion = (clienteId: number, envaseId: string, maxCantidad: number) => {
    const targetEnvase = envases.find((e) => e.id === envaseId);
    const cli = clientes.find((c) => c.id === clienteId);
    if (!targetEnvase || !cli) return;

    const nuevoMov: MovimientoEnvase = {
      id: `mov-${Date.now()}`,
      fecha: new Date().toLocaleString('es-DO', { dateStyle: 'short', timeStyle: 'short' }),
      tipo: 'devolucion',
      envaseId: targetEnvase.id,
      envaseNombre: targetEnvase.nombre,
      cantidad: maxCantidad,
      clienteId: cli.id,
      clienteNombre: `${cli.nombre}${cli.apodo ? ' (' + cli.apodo + ')' : ''}`,
      garantiaDevuelta: targetEnvase.costoGarantia * maxCantidad,
      nota: 'Devolución rápida completada',
    };

    setEnvases((prev) =>
      prev.map((item) => {
        if (item.id !== targetEnvase.id) return item;
        return {
          ...item,
          prestados: Math.max(0, item.prestados - maxCantidad),
          stockVacios: item.stockVacios + maxCantidad,
        };
      })
    );

    setMovimientos((prev) => [nuevoMov, ...prev]);
    showToast('Envases devueltos', `${cli.nombre} devolvió ${maxCantidad} ${targetEnvase.nombre}`, 'success');
  };

  return (
    <div className="tsx-page-wrap" style={{ width: '100%', boxSizing: 'border-box' }}>
      {/* Barra Superior con Header Responsivo y Botón de Acción Principal */}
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
            <span className="inv-module-icon" style={{ fontSize: isMobile ? '1.35rem' : '1.5rem', flexShrink: 0 }}>🍾</span>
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
                Control de Envases Retornables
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
                Botellas, huacales y botellones de agua · Control de vacíos, préstamos y garantías
              </p>
            </div>
          </div>
        </div>

        <div
          className="inv-topbar-right"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            width: isMobile ? '100%' : 'auto',
            flexShrink: 0,
          }}
        >
          <button
            type="button"
            onClick={handleOpenCreateEnvase}
            title="Crear nuevo tipo de envase retornable"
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
              padding: isMobile ? '10px 10px' : '8px 14px',
              fontWeight: 700,
              fontSize: isMobile ? '0.78rem' : '0.8rem',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              transition: 'all 0.15s',
            }}
          >
            <Plus size={15} />
            <span>Nuevo Envase</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFormTipo('prestamo');
              setModalNuevoMov(true);
            }}
            title="Registrar préstamo o devolución de envases"
            style={{
              flex: isMobile ? 1 : 'initial',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
              color: '#fff',
              border: 'none',
              borderRadius: 10,
              padding: isMobile ? '10px 10px' : '8px 15px',
              fontWeight: 800,
              fontSize: isMobile ? '0.78rem' : '0.82rem',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              boxShadow: '0 2px 10px rgba(16, 185, 129, 0.3)',
              transition: 'all 0.15s',
            }}
          >
            <ArrowUpRight size={15} />
            <span>Registrar Movimiento</span>
          </button>
        </div>
      </header>

      {/* Contenedor scrolleable - Ocupa ancho completo sin bordes vacíos en desktop */}
      <div
        className="inv-content-scroll-tsx"
        style={{
          padding: isMobile ? '12px 10px 80px' : '18px 20px',
          width: '100%',
          boxSizing: 'border-box',
        }}
      >
        {/* Tarjetas de Métricas Principales (KPIs) - Compactas en móvil */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: isMobile ? 'repeat(3, 1fr)' : 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: isMobile ? 8 : 12,
            marginBottom: 16,
          }}
        >
          {/* KPI 1: Envases en Tienda */}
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
                {isMobile ? 'En Tienda' : 'En Colmado (Total)'}
              </div>
              <div
                style={{
                  fontSize: isMobile ? '1.05rem' : '1.4rem',
                  fontWeight: 900,
                  color: '#f8fafc',
                  lineHeight: 1.15,
                }}
              >
                {kpis.totalEnTienda}{' '}
                <span style={{ fontSize: isMobile ? '0.68rem' : '0.8rem', color: '#94a3b8', fontWeight: 500 }}>uds</span>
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
                {isMobile ? `${kpis.totalLlenos}ll · ${kpis.totalVacios}vc` : `${kpis.totalLlenos} llenos · ${kpis.totalVacios} vacíos`}
              </div>
            </div>
          </div>

          {/* KPI 2: Envases en la Calle (Clientes) */}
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
              <Users size={isMobile ? 18 : 22} />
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
                {isMobile ? 'En la Calle' : 'En la Calle (Fiados)'}
              </div>
              <div
                style={{
                  fontSize: isMobile ? '1.05rem' : '1.4rem',
                  fontWeight: 900,
                  color: '#fbbf24',
                  lineHeight: 1.15,
                }}
              >
                {kpis.totalPrestados}{' '}
                <span style={{ fontSize: isMobile ? '0.68rem' : '0.8rem', color: '#94a3b8', fontWeight: 500 }}>uds</span>
              </div>
              <div
                style={{
                  fontSize: isMobile ? '0.62rem' : '0.72rem',
                  color: '#f59e0b',
                  fontWeight: 700,
                  marginTop: 2,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {isMobile ? `${clientesConDeuda.length} clientes` : `${clientesConDeuda.length} clientes deben botellas`}
              </div>
            </div>
          </div>

          {/* KPI 3: Valor en Garantía */}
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
                {isMobile ? 'Garantía' : 'Valor en Garantía Calle'}
              </div>
              <div
                style={{
                  fontSize: isMobile ? '1.0rem' : '1.4rem',
                  fontWeight: 900,
                  color: '#34d399',
                  lineHeight: 1.15,
                  whiteSpace: 'nowrap',
                }}
              >
                RD$ {isMobile && kpis.valorGarantiasCalle >= 1000 ? `${(kpis.valorGarantiasCalle / 1000).toFixed(kpis.valorGarantiasCalle % 1000 === 0 ? 0 : 1)}k` : kpis.valorGarantiasCalle.toLocaleString('es-DO')}
              </div>
              <div
                style={{
                  fontSize: isMobile ? '0.62rem' : '0.72rem',
                  color: '#10b981',
                  fontWeight: 700,
                  marginTop: 2,
                  whiteSpace: 'nowrap',
                }}
              >
                {isMobile ? 'Respaldado' : 'Depósito respaldado'}
              </div>
            </div>
          </div>
        </div>

        {/* Barra de Navegación por Pestañas (Tabs) */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            overflowX: 'auto',
            paddingBottom: 8,
            borderBottom: '1px solid #1e293b',
            marginBottom: 16,
          }}
        >
          <button
            type="button"
            onClick={() => setActiveTab('balance')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 16px',
              borderRadius: 8,
              fontSize: '0.85rem',
              fontWeight: 700,
              cursor: 'pointer',
              border: 'none',
              background: activeTab === 'balance' ? '#2563eb' : '#182035',
              color: activeTab === 'balance' ? '#fff' : '#94a3b8',
              whiteSpace: 'nowrap',
            }}
          >
            <Layers size={16} />
            <span>Inventario de Envases</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('clientes')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 16px',
              borderRadius: 8,
              fontSize: '0.85rem',
              fontWeight: 700,
              cursor: 'pointer',
              border: 'none',
              background: activeTab === 'clientes' ? '#2563eb' : '#182035',
              color: activeTab === 'clientes' ? '#fff' : '#94a3b8',
              whiteSpace: 'nowrap',
            }}
          >
            <Users size={16} />
            <span>Clientes con Deuda ({clientesConDeuda.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('movimientos')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 16px',
              borderRadius: 8,
              fontSize: '0.85rem',
              fontWeight: 700,
              cursor: 'pointer',
              border: 'none',
              background: activeTab === 'movimientos' ? '#2563eb' : '#182035',
              color: activeTab === 'movimientos' ? '#fff' : '#94a3b8',
              whiteSpace: 'nowrap',
            }}
          >
            <History size={16} />
            <span>Historial de Movimientos ({movimientos.length})</span>
          </button>
        </div>

        {/* Buscador Rápido */}
        <div style={{ position: 'relative', marginBottom: 16 }}>
          <Search
            size={18}
            style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#64748b' }}
          />
          <input
            type="text"
            placeholder={
              activeTab === 'clientes'
                ? 'Buscar cliente por nombre o teléfono...'
                : 'Buscar envase o movimiento...'
            }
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

        {/* TAB 1: BALANCE DE ENVASES */}
        {activeTab === 'balance' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 14 }}>
            {filteredEnvases.map((env) => (
              <div
                key={env.id}
                style={{
                  background: '#121727',
                  border: '1px solid #1e293b',
                  borderRadius: 14,
                  padding: isMobile ? '14px 12px' : 16,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  boxShadow: '0 4px 14px rgba(0, 0, 0, 0.2)',
                }}
              >
                <div>
                  {/* Fila 1: Categoría + Emoji a la izquierda / Botón Editar (sin encogimiento) a la derecha */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      marginBottom: 8,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                      <span style={{ fontSize: '1.35rem', lineHeight: 1, flexShrink: 0 }}>
                        {env.categoria === 'cerveza'
                          ? '🍺'
                          : env.categoria === 'agua'
                          ? '💧'
                          : env.categoria === 'huacal'
                          ? '📦'
                          : '🍾'}
                      </span>
                      <span
                        style={{
                          fontSize: '0.7rem',
                          padding: '3px 8px',
                          borderRadius: 6,
                          fontWeight: 800,
                          textTransform: 'uppercase',
                          letterSpacing: '0.5px',
                          whiteSpace: 'nowrap',
                          background:
                            env.categoria === 'cerveza'
                              ? 'rgba(245,158,11,0.15)'
                              : env.categoria === 'agua'
                              ? 'rgba(56,189,248,0.15)'
                              : env.categoria === 'huacal'
                              ? 'rgba(168,85,247,0.15)'
                              : 'rgba(16,185,129,0.15)',
                          color:
                            env.categoria === 'cerveza'
                              ? '#fbbf24'
                              : env.categoria === 'agua'
                              ? '#38bdf8'
                              : env.categoria === 'huacal'
                              ? '#c084fc'
                              : '#34d399',
                        }}
                      >
                        {env.categoria}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleOpenEditEnvase(env)}
                      title="Editar información de este envase"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        background: 'rgba(56, 189, 248, 0.1)',
                        border: '1px solid rgba(56, 189, 248, 0.28)',
                        color: '#38bdf8',
                        borderRadius: 8,
                        padding: '5px 10px',
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                        flexShrink: 0,
                        transition: 'all 0.15s',
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = 'rgba(56, 189, 248, 0.2)';
                        e.currentTarget.style.borderColor = 'rgba(56, 189, 248, 0.6)';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = 'rgba(56, 189, 248, 0.1)';
                        e.currentTarget.style.borderColor = 'rgba(56, 189, 248, 0.28)';
                      }}
                    >
                      <Edit2 size={13} />
                      <span>Editar</span>
                    </button>
                  </div>

                  {/* Fila 2: Nombre y Capacidad en renglón propio con 100% de ancho */}
                  <div
                    onClick={() => handleOpenEditEnvase(env)}
                    title="Clic para editar envase"
                    style={{ cursor: 'pointer', margin: '4px 0 12px' }}
                  >
                    <h3
                      style={{
                        margin: 0,
                        fontSize: '1.02rem',
                        color: '#f8fafc',
                        fontWeight: 800,
                        lineHeight: 1.35,
                      }}
                    >
                      {env.nombre}
                    </h3>
                    <p style={{ margin: '3px 0 0', fontSize: '0.78rem', color: '#94a3b8' }}>
                      {env.capacidad}
                    </p>
                  </div>

                  {/* Detalle de Stocks */}
                  <div
                    onClick={() => handleOpenEditEnvase(env)}
                    title="Clic para editar inventario y stocks"
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr 1fr',
                      gap: 8,
                      margin: '12px 0',
                      background: '#0b101e',
                      borderRadius: 8,
                      padding: '10px 8px',
                      textAlign: 'center',
                      cursor: 'pointer',
                      border: '1px solid transparent',
                      transition: 'border-color 0.15s',
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.borderColor = 'rgba(56, 189, 248, 0.3)')}
                    onMouseLeave={(e) => (e.currentTarget.style.borderColor = 'transparent')}
                  >
                    <div>
                      <div style={{ fontSize: '0.7rem', color: '#10b981', fontWeight: 700 }}>Llenos</div>
                      <div style={{ fontSize: '1.1rem', fontWeight: 900, color: '#f8fafc' }}>{env.stockLlenos}</div>
                    </div>
                    <div style={{ borderLeft: '1px solid #1e293b', borderRight: '1px solid #1e293b' }}>
                      <div style={{ fontSize: '0.7rem', color: '#38bdf8', fontWeight: 700 }}>Vacíos</div>
                      <div style={{ fontSize: '1.1rem', fontWeight: 900, color: '#f8fafc' }}>{env.stockVacios}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: '0.7rem', color: '#f59e0b', fontWeight: 700 }}>Prestados</div>
                      <div style={{ fontSize: '1.1rem', fontWeight: 900, color: '#f59e0b' }}>{env.prestados}</div>
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      fontSize: '0.8rem',
                      color: '#94a3b8',
                      marginBottom: 12,
                    }}
                  >
                    <span>Garantía por unidad:</span>
                    <strong style={{ color: '#34d399' }}>RD$ {env.costoGarantia.toLocaleString('es-DO')}</strong>
                  </div>
                </div>

                {/* Acciones Rápidas */}
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    onClick={() => {
                      setFormTipo('prestamo');
                      setFormEnvaseId(env.id);
                      setModalNuevoMov(true);
                    }}
                    style={{
                      flex: 1,
                      background: '#182035',
                      border: '1px solid #2e3d5e',
                      color: '#cbd5e1',
                      borderRadius: 8,
                      padding: '8px',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 4,
                    }}
                  >
                    <ArrowUpRight size={14} color="#f59e0b" />
                    <span>Prestar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFormTipo('devolucion');
                      setFormEnvaseId(env.id);
                      setModalNuevoMov(true);
                    }}
                    style={{
                      flex: 1,
                      background: '#182035',
                      border: '1px solid #2e3d5e',
                      color: '#cbd5e1',
                      borderRadius: 8,
                      padding: '8px',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 4,
                    }}
                  >
                    <ArrowDownLeft size={14} color="#10b981" />
                    <span>Recibir</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFormTipo('canje_proveedor');
                      setFormEnvaseId(env.id);
                      setModalNuevoMov(true);
                    }}
                    title="Canje con camión distribuidor"
                    style={{
                      background: '#182035',
                      border: '1px solid #2e3d5e',
                      color: '#38bdf8',
                      borderRadius: 8,
                      padding: '8px 10px',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Truck size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* TAB 2: CLIENTES CON DEUDA DE ENVASES */}
        {activeTab === 'clientes' && (
          <div>
            {clientesConDeuda.length === 0 ? (
              <div
                style={{
                  background: '#121727',
                  border: '1px solid #1e293b',
                  borderRadius: 12,
                  padding: '36px 20px',
                  textAlign: 'center',
                  color: '#94a3b8',
                }}
              >
                <CheckCircle2 size={36} color="#10b981" style={{ margin: '0 auto 12px' }} />
                <h3 style={{ color: '#fff', margin: '0 0 6px' }}>¡Todo al día!</h3>
                <p style={{ margin: 0, fontSize: '0.85rem' }}>No hay clientes con saldo pendiente de botellas o huacales.</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {clientesConDeuda.map((cli) => (
                  <div
                    key={cli.clienteId}
                    style={{
                      background: '#121727',
                      border: '1px solid #1e293b',
                      borderRadius: 12,
                      padding: 16,
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                    }}
                  >
                    <div style={{ minWidth: 200 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <h4 style={{ margin: 0, color: '#f8fafc', fontSize: '0.98rem', fontWeight: 800 }}>
                          {cli.clienteNombre}
                        </h4>
                        <span
                          style={{
                            background: 'rgba(245,158,11,0.15)',
                            color: '#fbbf24',
                            borderRadius: 6,
                            padding: '2px 8px',
                            fontSize: '0.75rem',
                            fontWeight: 800,
                          }}
                        >
                          Debe {cli.totalDebidas} {cli.totalDebidas === 1 ? 'envase' : 'envases'}
                        </span>
                      </div>
                      {cli.clienteTelefono && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#94a3b8', fontSize: '0.78rem', marginTop: 4 }}>
                          <Phone size={12} />
                          <span>{cli.clienteTelefono}</span>
                        </div>
                      )}
                      <div style={{ color: '#64748b', fontSize: '0.72rem', marginTop: 2 }}>
                        Último movimiento: {cli.ultimaFecha}
                      </div>
                    </div>

                    {/* Desglose de envases debidos */}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, flex: 1, minWidth: 220 }}>
                      {Object.entries(cli.envases)
                        .filter(([_, data]) => data.debidas > 0)
                        .map(([envId, data]) => (
                          <div
                            key={envId}
                            style={{
                              background: '#0b101e',
                              border: '1px solid #1e293b',
                              borderRadius: 8,
                              padding: '6px 10px',
                              fontSize: '0.78rem',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 8,
                            }}
                          >
                            <span style={{ color: '#cbd5e1' }}>{data.envaseNombre}:</span>
                            <strong style={{ color: '#fbbf24' }}>{data.debidas} uds</strong>
                            <button
                              type="button"
                              onClick={() => handleQuickDevolucion(cli.clienteId, envId, data.debidas)}
                              style={{
                                background: '#10b981',
                                border: 'none',
                                color: '#fff',
                                borderRadius: 6,
                                padding: '3px 8px',
                                fontSize: '0.7rem',
                                fontWeight: 800,
                                cursor: 'pointer',
                              }}
                            >
                              Devolver todo
                            </button>
                          </div>
                        ))}
                    </div>

                    {/* Botón Acción manual */}
                    <button
                      type="button"
                      onClick={() => {
                        setFormTipo('devolucion');
                        setFormClienteId(String(cli.clienteId));
                        setModalNuevoMov(true);
                      }}
                      style={{
                        background: '#182035',
                        border: '1px solid #2e3d5e',
                        color: '#34d399',
                        borderRadius: 8,
                        padding: '8px 14px',
                        fontSize: '0.8rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      <ArrowDownLeft size={16} />
                      <span>Recibir Parcial</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: HISTORIAL DE MOVIMIENTOS */}
        {activeTab === 'movimientos' && (
          <div style={{ background: '#121727', border: '1px solid #1e293b', borderRadius: 12, overflow: 'hidden' }}>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
                <thead>
                  <tr style={{ background: '#0b101e', color: '#94a3b8', borderBottom: '1px solid #1e293b' }}>
                    <th style={{ padding: '12px 14px' }}>Fecha</th>
                    <th style={{ padding: '12px 14px' }}>Tipo</th>
                    <th style={{ padding: '12px 14px' }}>Envase</th>
                    <th style={{ padding: '12px 14px', textAlign: 'center' }}>Cantidad</th>
                    <th style={{ padding: '12px 14px' }}>Cliente / Proveedor</th>
                    <th style={{ padding: '12px 14px' }}>Garantía</th>
                    <th style={{ padding: '12px 14px' }}>Nota</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredMovimientos.map((m) => (
                    <tr key={m.id} style={{ borderBottom: '1px solid #1a2236', color: '#cbd5e1' }}>
                      <td style={{ padding: '10px 14px', whiteSpace: 'nowrap', fontSize: '0.78rem', color: '#94a3b8' }}>
                        {m.fecha}
                      </td>
                      <td style={{ padding: '10px 14px', whiteSpace: 'nowrap' }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            padding: '3px 8px',
                            borderRadius: 6,
                            fontSize: '0.72rem',
                            fontWeight: 800,
                            background:
                              m.tipo === 'prestamo'
                                ? 'rgba(245,158,11,0.15)'
                                : m.tipo === 'devolucion'
                                ? 'rgba(16,185,129,0.15)'
                                : 'rgba(56,189,248,0.15)',
                            color:
                              m.tipo === 'prestamo'
                                ? '#fbbf24'
                                : m.tipo === 'devolucion'
                                ? '#34d399'
                                : '#38bdf8',
                          }}
                        >
                          {m.tipo === 'prestamo' && <ArrowUpRight size={12} />}
                          {m.tipo === 'devolucion' && <ArrowDownLeft size={12} />}
                          {m.tipo === 'canje_proveedor' && <Truck size={12} />}
                          {m.tipo === 'prestamo' ? 'Préstamo' : m.tipo === 'devolucion' ? 'Devolución' : 'Canje Camión'}
                        </span>
                      </td>
                      <td style={{ padding: '10px 14px', fontWeight: 700, color: '#f8fafc' }}>{m.envaseNombre}</td>
                      <td style={{ padding: '10px 14px', textAlign: 'center', fontWeight: 900, color: '#f8fafc' }}>
                        {m.cantidad}
                      </td>
                      <td style={{ padding: '10px 14px' }}>
                        {m.clienteNombre ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#38bdf8' }}>
                            <Users size={12} />
                            <span>{m.clienteNombre}</span>
                          </div>
                        ) : m.proveedorNombre ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#a855f7' }}>
                            <Truck size={12} />
                            <span>{m.proveedorNombre}</span>
                          </div>
                        ) : (
                          <span style={{ color: '#64748b' }}>Ajuste local</span>
                        )}
                      </td>
                      <td style={{ padding: '10px 14px' }}>
                        {m.garantiaCobrada ? (
                          <span style={{ color: '#34d399', fontWeight: 700 }}>+RD$ {m.garantiaCobrada}</span>
                        ) : m.garantiaDevuelta ? (
                          <span style={{ color: '#fbbf24', fontWeight: 700 }}>-RD$ {m.garantiaDevuelta}</span>
                        ) : (
                          <span style={{ color: '#64748b' }}>RD$ 0</span>
                        )}
                      </td>
                      <td style={{ padding: '10px 14px', fontSize: '0.78rem', color: '#94a3b8' }}>{m.nota || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* MODAL: REGISTRAR MOVIMIENTO (Préstamo / Devolución / Canje Proveedor) */}
      {modalNuevoMov && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(5, 9, 20, 0.82)',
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
              maxWidth: 500,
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
                padding: '16px 20px',
                borderBottom: '1px solid #1e293b',
                background: '#121727',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: '1.4rem' }}>🍾</span>
                <h3 style={{ margin: 0, color: '#f8fafc', fontSize: '1.1rem', fontWeight: 800 }}>
                  Registrar Movimiento de Envases
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalNuevoMov(false)}
                style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Formulario */}
            <form onSubmit={handleRegistrarMovimiento} style={{ padding: 20 }}>
              {/* Tipo de Movimiento */}
              <div style={{ marginBottom: 14 }}>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#94a3b8', marginBottom: 6 }}>
                  Tipo de Operación:
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                  <button
                    type="button"
                    onClick={() => setFormTipo('prestamo')}
                    style={{
                      padding: '10px 8px',
                      borderRadius: 8,
                      border: 'none',
                      fontSize: '0.78rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                      background: formTipo === 'prestamo' ? '#f59e0b' : '#182035',
                      color: formTipo === 'prestamo' ? '#000' : '#cbd5e1',
                    }}
                  >
                    Préstamo / Venta
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormTipo('devolucion')}
                    style={{
                      padding: '10px 8px',
                      borderRadius: 8,
                      border: 'none',
                      fontSize: '0.78rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                      background: formTipo === 'devolucion' ? '#10b981' : '#182035',
                      color: formTipo === 'devolucion' ? '#fff' : '#cbd5e1',
                    }}
                  >
                    Devolución
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormTipo('canje_proveedor')}
                    style={{
                      padding: '10px 8px',
                      borderRadius: 8,
                      border: 'none',
                      fontSize: '0.78rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                      background: formTipo === 'canje_proveedor' ? '#38bdf8' : '#182035',
                      color: formTipo === 'canje_proveedor' ? '#000' : '#cbd5e1',
                    }}
                  >
                    Canje Camión
                  </button>
                </div>
              </div>

              {/* Selector de Envase */}
              <div style={{ marginBottom: 14 }}>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#94a3b8', marginBottom: 6 }}>
                  Envase Retornable:
                </label>
                <select
                  value={formEnvaseId}
                  onChange={(e) => setFormEnvaseId(e.target.value)}
                  style={{
                    width: '100%',
                    background: '#121727',
                    border: '1px solid #1e293b',
                    borderRadius: 8,
                    padding: '10px',
                    color: '#fff',
                    fontSize: '0.88rem',
                    outline: 'none',
                  }}
                >
                  {envases.map((env) => (
                    <option key={env.id} value={env.id}>
                      {env.nombre} ({env.capacidad}) - Garantía: RD$ {env.costoGarantia}
                    </option>
                  ))}
                </select>
              </div>

              {/* Cantidad */}
              <div style={{ marginBottom: 14 }}>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#94a3b8', marginBottom: 6 }}>
                  Cantidad de Envases:
                </label>
                <input
                  type="number"
                  min="1"
                  value={formCantidad}
                  onChange={(e) => setFormCantidad(Math.max(1, parseInt(e.target.value) || 1))}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    background: '#121727',
                    border: '1px solid #1e293b',
                    borderRadius: 8,
                    padding: '10px',
                    color: '#fff',
                    fontSize: '1.1rem',
                    fontWeight: 800,
                    outline: 'none',
                  }}
                />
              </div>

              {/* Cliente (para préstamo o devolución) */}
              {formTipo !== 'canje_proveedor' && (
                <div style={{ marginBottom: 14 }}>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#94a3b8', marginBottom: 6 }}>
                    Cliente Asignado:
                  </label>
                  <select
                    value={formClienteId}
                    onChange={(e) => setFormClienteId(e.target.value)}
                    style={{
                      width: '100%',
                      background: '#121727',
                      border: '1px solid #1e293b',
                      borderRadius: 8,
                      padding: '10px',
                      color: '#fff',
                      fontSize: '0.88rem',
                      outline: 'none',
                    }}
                  >
                    <option value="">-- Cliente de paso / Mostrador --</option>
                    {clientes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre} {c.apodo ? `(${c.apodo})` : ''} - Cuenta: {c.numeroCuenta || c.id}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Proveedor (para canje con camión) */}
              {formTipo === 'canje_proveedor' && (
                <div style={{ marginBottom: 14 }}>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#94a3b8', marginBottom: 6 }}>
                    Proveedor / Distribuidora:
                  </label>
                  <select
                    value={formProveedorId}
                    onChange={(e) => setFormProveedorId(e.target.value)}
                    style={{
                      width: '100%',
                      background: '#121727',
                      border: '1px solid #1e293b',
                      borderRadius: 8,
                      padding: '10px',
                      color: '#fff',
                      fontSize: '0.88rem',
                      outline: 'none',
                    }}
                  >
                    <option value="">-- Seleccionar Proveedor --</option>
                    {proveedores.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Garantía en Efectivo (Depósito) */}
              {formTipo !== 'canje_proveedor' && (
                <div style={{ marginBottom: 14 }}>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#94a3b8', marginBottom: 6 }}>
                    {formTipo === 'prestamo' ? 'Depósito de Garantía Cobrado (RD$):' : 'Garantía a Reembolsar (RD$):'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={formGarantia}
                    onChange={(e) => setFormGarantia(parseFloat(e.target.value) || 0)}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      background: '#121727',
                      border: '1px solid #1e293b',
                      borderRadius: 8,
                      padding: '10px',
                      color: '#34d399',
                      fontSize: '1rem',
                      fontWeight: 800,
                      outline: 'none',
                    }}
                  />
                  <div style={{ fontSize: '0.7rem', color: '#64748b', marginTop: 4 }}>
                    {formTipo === 'prestamo'
                      ? 'Si es un cliente de confianza y no deja depósito, puedes dejarlo en RD$ 0 (fiado de envase).'
                      : 'Monto en efectivo que se devuelve al cliente por entregar las botellas vacías.'}
                  </div>
                </div>
              )}

              {/* Nota opcional */}
              <div style={{ marginBottom: 20 }}>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#94a3b8', marginBottom: 6 }}>
                  Nota / Observación:
                </label>
                <input
                  type="text"
                  placeholder="Ej. Prometió traerlo mañana al mediodía"
                  value={formNota}
                  onChange={(e) => setFormNota(e.target.value)}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    background: '#121727',
                    border: '1px solid #1e293b',
                    borderRadius: 8,
                    padding: '10px',
                    color: '#fff',
                    fontSize: '0.85rem',
                    outline: 'none',
                  }}
                />
              </div>

              {/* Botones de acción del modal */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button
                  type="button"
                  onClick={() => setModalNuevoMov(false)}
                  style={{
                    background: '#182035',
                    border: '1px solid #2e3d5e',
                    color: '#cbd5e1',
                    borderRadius: 8,
                    padding: '10px 16px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  style={{
                    background: 'linear-gradient(135deg, #10b981, #059669)',
                    border: 'none',
                    color: '#fff',
                    borderRadius: 8,
                    padding: '10px 20px',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  Confirmar Movimiento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: EDITAR / CREAR ENVASE RETORNABLE */}
      {modalEditarEnvase && (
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
            padding: 16,
          }}
          onClick={() => setModalEditarEnvase(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#0d1322',
              border: '1px solid #1e293b',
              borderRadius: 18,
              width: '100%',
              maxWidth: 520,
              maxHeight: '90vh',
              overflowY: 'auto',
              boxShadow: '0 20px 40px rgba(0,0,0,0.6)',
            }}
          >
            {/* Header del Modal */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '16px 20px',
                borderBottom: '1px solid #1e293b',
                background: 'linear-gradient(180deg, #131b2e 0%, #0d1322 100%)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 10,
                    background: 'rgba(56, 189, 248, 0.12)',
                    border: '1px solid rgba(56, 189, 248, 0.25)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#38bdf8',
                  }}
                >
                  <Edit2 size={18} />
                </div>
                <div>
                  <h3 style={{ margin: 0, color: '#f8fafc', fontSize: '1.05rem', fontWeight: 800 }}>
                    {isCreatingEnvase ? 'Nuevo Envase Retornable' : 'Editar Envase'}
                  </h3>
                  <p style={{ margin: 0, color: '#94a3b8', fontSize: '0.75rem' }}>
                    {isCreatingEnvase ? 'Agrega un nuevo tipo de envase al catálogo' : `Modifica los datos de ${selectedEnvase?.nombre}`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalEditarEnvase(false)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#94a3b8',
                  cursor: 'pointer',
                  padding: 4,
                  borderRadius: 6,
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Formulario */}
            <form onSubmit={handleSaveEnvase} style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Nombre del Envase */}
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#cbd5e1', marginBottom: 6 }}>
                  Nombre del Envase *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Botella Cerveza Grande / Jumbo"
                  value={editNombre}
                  onChange={(e) => setEditNombre(e.target.value)}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    background: '#121829',
                    border: '1px solid #2e3d5e',
                    borderRadius: 8,
                    padding: '10px 12px',
                    color: '#f8fafc',
                    fontSize: '0.88rem',
                    outline: 'none',
                  }}
                />
              </div>

              {/* Categoría y Capacidad (2 columnas) */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#cbd5e1', marginBottom: 6 }}>
                    Categoría *
                  </label>
                  <select
                    value={editCategoria}
                    onChange={(e) => setEditCategoria(e.target.value as any)}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      background: '#121829',
                      border: '1px solid #2e3d5e',
                      borderRadius: 8,
                      padding: '10px 12px',
                      color: '#f8fafc',
                      fontSize: '0.85rem',
                      outline: 'none',
                      colorScheme: 'dark',
                    }}
                  >
                    <option value="cerveza">🍺 Cerveza</option>
                    <option value="refresco">🍾 Refresco</option>
                    <option value="agua">💧 Agua</option>
                    <option value="huacal">📦 Huacal / Caja</option>
                    <option value="otro">🏷️ Otro</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#cbd5e1', marginBottom: 6 }}>
                    Capacidad / Tamaño
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. 12oz / 355ml, 650ml..."
                    value={editCapacidad}
                    onChange={(e) => setEditCapacidad(e.target.value)}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      background: '#121829',
                      border: '1px solid #2e3d5e',
                      borderRadius: 8,
                      padding: '10px 12px',
                      color: '#f8fafc',
                      fontSize: '0.88rem',
                      outline: 'none',
                    }}
                  />
                </div>
              </div>

              {/* Garantía por Unidad (RD$) */}
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#cbd5e1', marginBottom: 6 }}>
                  Garantía por unidad (RD$ de depósito) *
                </label>
                <div style={{ position: 'relative' }}>
                  <span style={{ position: 'absolute', left: 12, top: 10, color: '#10b981', fontWeight: 800, fontSize: '0.85rem' }}>
                    RD$
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={editCostoGarantia}
                    onChange={(e) => setEditCostoGarantia(Math.max(0, Number(e.target.value)))}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      background: '#121829',
                      border: '1px solid #2e3d5e',
                      borderRadius: 8,
                      padding: '10px 12px 10px 48px',
                      color: '#34d399',
                      fontWeight: 800,
                      fontSize: '0.95rem',
                      outline: 'none',
                    }}
                  />
                </div>
                <span style={{ fontSize: '0.7rem', color: '#64748b', marginTop: 4, display: 'block' }}>
                  Monto que el cliente deja en prenda si fía o se lleva el envase sin entregar uno vacío
                </span>
              </div>

              {/* Inventario Inicial / Actual (3 Columnas) */}
              <div
                style={{
                  background: '#0b101e',
                  border: '1px solid #1e293b',
                  borderRadius: 12,
                  padding: '14px',
                }}
              >
                <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#94a3b8', marginBottom: 10 }}>
                  INVENTARIO DE UNIDADES (STOCK)
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 700, color: '#10b981', marginBottom: 4 }}>
                      Llenos (en colmado)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={editStockLlenos}
                      onChange={(e) => setEditStockLlenos(Math.max(0, parseInt(e.target.value) || 0))}
                      style={{
                        width: '100%',
                        boxSizing: 'border-box',
                        background: '#121829',
                        border: '1px solid rgba(16, 185, 129, 0.3)',
                        borderRadius: 6,
                        padding: '8px',
                        color: '#f8fafc',
                        fontWeight: 800,
                        fontSize: '0.9rem',
                        textAlign: 'center',
                        outline: 'none',
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 700, color: '#38bdf8', marginBottom: 4 }}>
                      Vacíos (en colmado)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={editStockVacios}
                      onChange={(e) => setEditStockVacios(Math.max(0, parseInt(e.target.value) || 0))}
                      style={{
                        width: '100%',
                        boxSizing: 'border-box',
                        background: '#121829',
                        border: '1px solid rgba(56, 189, 248, 0.3)',
                        borderRadius: 6,
                        padding: '8px',
                        color: '#f8fafc',
                        fontWeight: 800,
                        fontSize: '0.9rem',
                        textAlign: 'center',
                        outline: 'none',
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 700, color: '#f59e0b', marginBottom: 4 }}>
                      Prestados (clientes)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={editPrestados}
                      onChange={(e) => setEditPrestados(Math.max(0, parseInt(e.target.value) || 0))}
                      style={{
                        width: '100%',
                        boxSizing: 'border-box',
                        background: '#121829',
                        border: '1px solid rgba(245, 158, 11, 0.3)',
                        borderRadius: 6,
                        padding: '8px',
                        color: '#f59e0b',
                        fontWeight: 800,
                        fontSize: '0.9rem',
                        textAlign: 'center',
                        outline: 'none',
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Botones de acción del Modal */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 8 }}>
                {!isCreatingEnvase && selectedEnvase ? (
                  <button
                    type="button"
                    onClick={() => handleDeleteEnvase(selectedEnvase.id, selectedEnvase.nombre)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      background: 'rgba(239, 68, 68, 0.1)',
                      border: '1px solid rgba(239, 68, 68, 0.25)',
                      color: '#f87171',
                      borderRadius: 8,
                      padding: '9px 14px',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    <Trash2 size={14} />
                    <span>Eliminar</span>
                  </button>
                ) : <div />}

                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <button
                    type="button"
                    onClick={() => setModalEditarEnvase(false)}
                    style={{
                      background: '#182035',
                      border: '1px solid #2e3d5e',
                      color: '#cbd5e1',
                      borderRadius: 8,
                      padding: '9px 16px',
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
                      background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                      border: 'none',
                      color: '#fff',
                      borderRadius: 8,
                      padding: '9px 18px',
                      fontWeight: 800,
                      fontSize: '0.82rem',
                      cursor: 'pointer',
                      boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)',
                    }}
                  >
                    Guardar Cambios
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
