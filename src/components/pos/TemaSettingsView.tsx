import React, { useState, useEffect, useRef } from 'react';
import { normalizarUrlImagen } from '../../utils/imageUtils.ts';
import {
  Palette,
  Gift,
  Check,
  Moon,
  Sparkles,
  Plus,
  Trash2,
  Edit2,
  Package,
  X,
  Camera,
  ShoppingBag,
  Star,
  Award,
  AlertTriangle
} from 'lucide-react';
import { ErpProducto } from './ProductFormModal';

export interface PremioFidelidad {
  id: string;
  nombre: string;
  puntosRequeridos: number;
  stock: number;
  imagen?: string;
  descripcion?: string;
  valorEstimado?: number; // RD$ equivalente
  activo: boolean;
}

const DEFAULT_PREMIOS: PremioFidelidad[] = [
  {
    id: 'premio-1',
    nombre: 'Aceite Crisol 16oz',
    puntosRequeridos: 50,
    stock: 12,
    imagen: 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=300&auto=format&fit=crop&q=80',
    descripcion: 'Botella de aceite vegetal 16oz',
    valorEstimado: 65,
    activo: true,
  },
  {
    id: 'premio-2',
    nombre: 'Sardina Pica Pica en Salsa',
    puntosRequeridos: 35,
    stock: 20,
    imagen: 'https://images.unsplash.com/photo-1544943910-4c1dc44a04d5?w=300&auto=format&fit=crop&q=80',
    descripcion: 'Lata de sardina picapica tradicional',
    valorEstimado: 45,
    activo: true,
  },
  {
    id: 'premio-3',
    nombre: 'Funda de Arroz Selecto 5lb',
    puntosRequeridos: 120,
    stock: 6,
    imagen: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=300&auto=format&fit=crop&q=80',
    descripcion: 'Arroz premium grano largo 5 libras',
    valorEstimado: 175,
    activo: true,
  },
];

interface TemaSettingsViewProps {
  products?: ErpProducto[];
  onOpenMobileMenu?: () => void;
  showToast: (titulo: string, msj?: string, tipo?: 'success' | 'error' | 'info' | 'warning') => void;
}

export const TemaSettingsView: React.FC<TemaSettingsViewProps> = ({
  products = [],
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

  const [loyaltyEnabled, setLoyaltyEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('mdr_loyalty_enabled') === 'true';
    } catch {
      return false;
    }
  });

  const [loyaltyAmount, setLoyaltyAmount] = useState<number>(() => {
    try {
      const v = Number(localStorage.getItem('mdr_loyalty_amount'));
      return v > 0 ? v : 100;
    } catch {
      return 100;
    }
  });

  const [loyaltyPoints, setLoyaltyPoints] = useState<number>(() => {
    try {
      const v = Number(localStorage.getItem('mdr_loyalty_points'));
      return v > 0 ? v : 1;
    } catch {
      return 1;
    }
  });

  const [darkTheme, setDarkTheme] = useState<boolean>(() => {
    try {
      const v = localStorage.getItem('mdr_dark_theme');
      return v !== 'false'; // default dark
    } catch {
      return true;
    }
  });

  // Catálogo de Premios Canjeables por Puntos (con foto y stock)
  const [premios, setPremios] = useState<PremioFidelidad[]>(() => {
    try {
      const saved = localStorage.getItem('mdr_loyalty_rewards');
      if (saved) return JSON.parse(saved);
    } catch {}
    return DEFAULT_PREMIOS;
  });

  const [saving, setSaving] = useState(false);

  // Estado del Modal de Crear / Editar Premio
  const [modalPremioOpen, setModalPremioOpen] = useState(false);
  const [editingPremioId, setEditingPremioId] = useState<string | null>(null);
  const [premioNombre, setPremioNombre] = useState('');
  const [premioPuntos, setPremioPuntos] = useState<number>(50);
  const [premioStock, setPremioStock] = useState<number>(10);
  const [premioImagen, setPremioImagen] = useState('');
  const [premioDescripcion, setPremioDescripcion] = useState('');
  const [premioValor, setPremioValor] = useState<number>(0);
  const [uploadingImg, setUploadingImg] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Guardar configuración general
  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      localStorage.setItem('mdr_loyalty_enabled', String(loyaltyEnabled));
      localStorage.setItem('mdr_loyalty_amount', String(loyaltyAmount || 100));
      localStorage.setItem('mdr_loyalty_points', String(loyaltyPoints || 1));
      localStorage.setItem('mdr_dark_theme', String(darkTheme));
      localStorage.setItem('mdr_loyalty_rewards', JSON.stringify(premios));

      showToast(
        'Configuración guardada',
        'Los parámetros de Fidelidad, Premios y Tema se actualizaron correctamente',
        'success'
      );
    } catch {
      showToast('Error', 'No se pudo guardar la configuración', 'error');
    } finally {
      setSaving(false);
    }
  };

  // Abrir modal para crear premio
  const handleOpenNuevoPremio = () => {
    setEditingPremioId(null);
    setPremioNombre('');
    setPremioPuntos(50);
    setPremioStock(10);
    setPremioImagen('');
    setPremioDescripcion('');
    setPremioValor(0);
    setModalPremioOpen(true);
  };

  // Abrir modal para editar premio
  const handleOpenEditarPremio = (premio: PremioFidelidad) => {
    setEditingPremioId(premio.id);
    setPremioNombre(premio.nombre);
    setPremioPuntos(premio.puntosRequeridos);
    setPremioStock(premio.stock);
    setPremioImagen(premio.imagen || '');
    setPremioDescripcion(premio.descripcion || '');
    setPremioValor(premio.valorEstimado || 0);
    setModalPremioOpen(true);
  };

  // Guardar premio (crear o actualizar)
  const handleSavePremio = (e: React.FormEvent) => {
    e.preventDefault();
    if (!premioNombre.trim()) {
      showToast('Nombre requerido', 'Ingresa el nombre del producto o premio', 'warning');
      return;
    }
    if (premioPuntos <= 0) {
      showToast('Puntos inválidos', 'El premio debe requerir al menos 1 punto', 'warning');
      return;
    }

    if (editingPremioId) {
      const updated = premios.map((p) =>
        p.id === editingPremioId
          ? {
              ...p,
              nombre: premioNombre.trim(),
              puntosRequeridos: premioPuntos,
              stock: Math.max(0, premioStock),
              imagen: premioImagen.trim() || undefined,
              descripcion: premioDescripcion.trim() || undefined,
              valorEstimado: premioValor > 0 ? premioValor : undefined,
            }
          : p
      );
      setPremios(updated);
      try {
        localStorage.setItem('mdr_loyalty_rewards', JSON.stringify(updated));
      } catch {}
      showToast('Premio actualizado', `${premioNombre} guardado con éxito`, 'success');
    } else {
      const nuevo: PremioFidelidad = {
        id: `premio-${Date.now()}`,
        nombre: premioNombre.trim(),
        puntosRequeridos: premioPuntos,
        stock: Math.max(0, premioStock),
        imagen: premioImagen.trim() || undefined,
        descripcion: premioDescripcion.trim() || undefined,
        valorEstimado: premioValor > 0 ? premioValor : undefined,
        activo: true,
      };
      const updated = [nuevo, ...premios];
      setPremios(updated);
      try {
        localStorage.setItem('mdr_loyalty_rewards', JSON.stringify(updated));
      } catch {}
      showToast('Premio agregado', `${premioNombre} añadido al catálogo`, 'success');
    }

    setModalPremioOpen(false);
  };

  // Eliminar premio
  const handleDeletePremio = (id: string, nombre: string) => {
    if (window.confirm(`¿Seguro que deseas eliminar "${nombre}" del catálogo de premios?`)) {
      const updated = premios.filter((p) => p.id !== id);
      setPremios(updated);
      try {
        localStorage.setItem('mdr_loyalty_rewards', JSON.stringify(updated));
      } catch {}
      showToast('Premio eliminado', `Se quitó "${nombre}"`, 'info');
    }
  };

  // Ajuste rápido de stock (+1 / -1)
  const handleQuickStockChange = (premioId: string, delta: number) => {
    setPremios((prev) => {
      const updated = prev.map((p) => {
        if (p.id === premioId) {
          const newStock = Math.max(0, p.stock + delta);
          return { ...p, stock: newStock };
        }
        return p;
      });
      try {
        localStorage.setItem('mdr_loyalty_rewards', JSON.stringify(updated));
      } catch {}
      return updated;
    });
  };

  // Subir imagen desde dispositivo
  const handleUploadFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 3 * 1024 * 1024) {
      showToast('Imagen muy pesada', 'Selecciona una foto menor a 3MB', 'warning');
      return;
    }

    setUploadingImg(true);
    const reader = new FileReader();
    reader.onload = () => {
      setPremioImagen(reader.result as string);
      setUploadingImg(false);
      showToast('Foto cargada', 'Se añadió la fotografía del producto', 'success');
    };
    reader.onerror = () => {
      setUploadingImg(false);
      showToast('Error', 'No se pudo leer el archivo', 'error');
    };
    reader.readAsDataURL(file);
  };

  // Vincular con producto del inventario existente
  const handleSelectInventoryProduct = (prodIdStr: string) => {
    if (!prodIdStr) return;
    const prod = products.find((p) => String(p.id) === prodIdStr);
    if (prod) {
      setPremioNombre(prod.nombre);
      if (prod.stock !== undefined) setPremioStock(Number(prod.stock) || 0);
      if (prod.imagen) setPremioImagen(prod.imagen);
      if (prod.precio) {
        setPremioValor(Number(prod.precio) || 0);
        // Sugerir puntos proporcionales: ej. 1 punto por cada RD$2 del precio
        setPremioPuntos(Math.max(10, Math.round(Number(prod.precio))));
      }
    }
  };

  return (
    <div className="tsx-page-wrap" style={{ width: '100%', maxWidth: '100%', minHeight: '100%', display: 'flex', flexDirection: 'column', boxSizing: 'border-box' }}>
      {/* Topbar Superior */}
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
            <span className="inv-module-icon" style={{ fontSize: isMobile ? '1.35rem' : '1.5rem', flexShrink: 0 }}>🎨</span>
            <div style={{ minWidth: 0 }}>
              <h1 className="inv-module-title" style={{ fontSize: isMobile ? '1.05rem' : '1.3rem', lineHeight: 1.25, margin: 0 }}>
                Tema y Fidelización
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
                Personalización visual y catálogo de premios de fidelidad para clientes
              </p>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center', width: isMobile ? '100%' : 'auto' }}>
          <button
            type="submit"
            form="tema-fidelidad-form"
            disabled={saving}
            className="tsx-header-btn-save"
            style={{
              width: isMobile ? '100%' : 'auto',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              background: 'linear-gradient(135deg, #10b981, #059669)',
              color: '#fff',
              border: 'none',
              borderRadius: 8,
              padding: '9px 16px',
              fontWeight: 800,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            <Check size={16} />
            <span>{saving ? 'Guardando...' : 'Guardar Cambios'}</span>
          </button>
        </div>
      </header>

      {/* Contenido scrolleable sin bordes vacíos en desktop */}
      <div
        className="inv-content-scroll-tsx"
        style={{
          padding: isMobile ? '12px 10px 80px' : '18px 20px',
          width: '100%',
          boxSizing: 'border-box',
        }}
      >
        <form
          id="tema-fidelidad-form"
          onSubmit={handleSave}
          style={{ display: 'flex', flexDirection: 'column', gap: 18, width: '100%', boxSizing: 'border-box' }}
        >
          {/* TARJETA 1: Programa de Fidelización (Reglas de Puntos) */}
          <div
            style={{
              background: 'var(--surface, #121727)',
              border: '1px solid var(--border, #222d47)',
              borderRadius: 16,
              padding: isMobile ? '16px 14px' : '22px 20px',
              boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
              display: 'flex',
              flexDirection: 'column',
              gap: 16,
              boxSizing: 'border-box',
              width: '100%',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                borderBottom: '1px solid var(--border, #222d47)',
                paddingBottom: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Gift size={20} style={{ color: '#ec4899' }} />
                <h3 style={{ margin: 0, fontSize: isMobile ? '0.98rem' : '1.05rem', fontWeight: 800, color: '#f8fafc' }}>
                  Programa de Fidelización (Puntos para Clientes)
                </h3>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Toggle Activar Sistema de Puntos */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 14,
                  padding: '12px 14px',
                  borderRadius: 12,
                  background: loyaltyEnabled ? 'rgba(99, 102, 241, 0.12)' : 'rgba(255, 255, 255, 0.03)',
                  border: loyaltyEnabled ? '1px solid rgba(99, 102, 241, 0.35)' : '1px solid rgba(255, 255, 255, 0.06)',
                  cursor: 'pointer',
                }}
                onClick={() => setLoyaltyEnabled((v) => !v)}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                  <span style={{ fontWeight: 700, color: '#f8fafc', fontSize: '0.92rem' }}>
                    Activar sistema de puntos para clientes
                  </span>
                  <span style={{ color: '#94a3b8', fontSize: '0.8rem' }}>
                    Habilita la acumulación de puntos por compras y el canje de premios
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={loyaltyEnabled}
                  onChange={(e) => setLoyaltyEnabled(e.target.checked)}
                  onClick={(e) => e.stopPropagation()}
                  style={{ width: 22, height: 22, accentColor: '#6366f1', cursor: 'pointer', flexShrink: 0 }}
                />
              </div>

              {/* Regla de Conversión */}
              {loyaltyEnabled && (
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 12,
                    padding: 16,
                    borderRadius: 12,
                    background: 'rgba(30, 41, 59, 0.5)',
                    border: '1px dashed rgba(99, 102, 241, 0.3)',
                    boxSizing: 'border-box',
                  }}
                >
                  <div style={{ fontSize: '0.86rem', fontWeight: 700, color: '#c7d2fe' }}>
                    Regla de Conversión de Puntos:
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      gap: 10,
                      fontSize: '0.88rem',
                      color: '#e2e8f0',
                    }}
                  >
                    <span>Por cada</span>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <span style={{ color: '#94a3b8' }}>RD$</span>
                      <input
                        type="number"
                        min="1"
                        className="form-input"
                        value={loyaltyAmount}
                        onChange={(e) => setLoyaltyAmount(Math.max(1, Number(e.target.value) || 1))}
                        style={{
                          width: 90,
                          padding: '6px 10px',
                          background: '#0f172a',
                          border: '1px solid #334155',
                          borderRadius: 8,
                          textAlign: 'center',
                          color: '#f8fafc',
                          fontWeight: 700,
                          fontSize: '0.9rem',
                        }}
                      />
                    </div>
                    <span>de compra, otorgar</span>
                    <input
                      type="number"
                      min="1"
                      className="form-input"
                      value={loyaltyPoints}
                      onChange={(e) => setLoyaltyPoints(Math.max(1, Number(e.target.value) || 1))}
                      style={{
                        width: 70,
                        padding: '6px 10px',
                        background: '#0f172a',
                        border: '1px solid #334155',
                        borderRadius: 8,
                        textAlign: 'center',
                        color: '#f8fafc',
                        fontWeight: 700,
                        fontSize: '0.9rem',
                      }}
                    />
                    <span>punto(s).</span>
                  </div>

                  <div
                    style={{
                      marginTop: 4,
                      padding: '10px 14px',
                      borderRadius: 8,
                      background: 'rgba(16, 185, 129, 0.12)',
                      border: '1px solid rgba(16, 185, 129, 0.3)',
                      color: '#34d399',
                      fontSize: '0.84rem',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <Sparkles size={16} />
                    <span>
                      Regla activa: Por cada <strong>RD$ {loyaltyAmount}</strong> consumidos, el cliente gana{' '}
                      <strong>{loyaltyPoints} punto(s)</strong>.
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* TARJETA 2: CATÁLOGO DE PRODUCTOS Y PREMIOS DE FIDELIDAD (CON FOTO Y STOCK) */}
          {loyaltyEnabled && (
            <div
              style={{
                background: 'var(--surface, #121727)',
                border: '1px solid var(--border, #222d47)',
                borderRadius: 16,
                padding: isMobile ? '16px 14px' : '22px 20px',
                boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
                display: 'flex',
                flexDirection: 'column',
                gap: 16,
                boxSizing: 'border-box',
                width: '100%',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  flexDirection: isMobile ? 'column' : 'row',
                  alignItems: isMobile ? 'stretch' : 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  borderBottom: '1px solid var(--border, #222d47)',
                  paddingBottom: 14,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <Award size={22} style={{ color: '#fbbf24' }} />
                  <div>
                    <h3 style={{ margin: 0, fontSize: isMobile ? '1.02rem' : '1.1rem', fontWeight: 800, color: '#f8fafc' }}>
                      Productos y Premios de Canje por Puntos
                    </h3>
                    <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: '#94a3b8' }}>
                      Configura la foto del producto, puntos requeridos y stock disponible para entrega
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleOpenNuevoPremio}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                    color: '#fff',
                    border: 'none',
                    borderRadius: 10,
                    padding: isMobile ? '10px 14px' : '8px 16px',
                    fontWeight: 800,
                    fontSize: '0.84rem',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    boxShadow: '0 2px 10px rgba(245, 158, 11, 0.3)',
                    transition: 'all 0.15s',
                  }}
                >
                  <Plus size={16} />
                  <span>+ Agregar Producto / Premio</span>
                </button>
              </div>

              {/* Lista / Grid de Premios */}
              {premios.length === 0 ? (
                <div
                  style={{
                    background: '#0b101e',
                    border: '1px dashed #2e3d5e',
                    borderRadius: 12,
                    padding: '30px 16px',
                    textAlign: 'center',
                    color: '#94a3b8',
                  }}
                >
                  <Gift size={36} color="#fbbf24" style={{ margin: '0 auto 8px' }} />
                  <h4 style={{ margin: '0 0 4px', color: '#f8fafc' }}>No hay premios registrados</h4>
                  <p style={{ margin: 0, fontSize: '0.82rem' }}>
                    Agrega productos de tu inventario con su foto y stock para que tus clientes puedan canjear sus puntos.
                  </p>
                </div>
              ) : (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
                    gap: 12,
                  }}
                >
                  {premios.map((p) => {
                    const isOutOfStock = p.stock <= 0;
                    return (
                      <div
                        key={p.id}
                        style={{
                          background: '#0d1322',
                          border: isOutOfStock ? '1px solid rgba(239, 68, 68, 0.35)' : '1px solid #1e293b',
                          borderRadius: 12,
                          padding: 14,
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          gap: 12,
                          boxShadow: '0 2px 8px rgba(0, 0, 0, 0.2)',
                        }}
                      >
                        <div>
                          {/* Fila Superior: Foto del Producto + Información */}
                          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                            {/* Fotografía del Producto */}
                            <div
                              style={{
                                width: 68,
                                height: 68,
                                borderRadius: 10,
                                background: '#121829',
                                border: '1px solid #2e3d5e',
                                overflow: 'hidden',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                flexShrink: 0,
                              }}
                            >
                              {p.imagen ? (
                                <img
                                  src={p.imagen}
                                  alt={p.nombre}
                                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                />
                              ) : (
                                <span style={{ fontSize: '1.8rem' }}>🎁</span>
                              )}
                            </div>

                            <div style={{ flex: 1, minWidth: 0 }}>
                              <h4
                                style={{
                                  margin: '0 0 4px',
                                  fontSize: '0.96rem',
                                  fontWeight: 800,
                                  color: '#f8fafc',
                                  lineHeight: 1.3,
                                }}
                              >
                                {p.nombre}
                              </h4>
                              {p.descripcion && (
                                <p
                                  style={{
                                    margin: '0 0 6px',
                                    fontSize: '0.75rem',
                                    color: '#94a3b8',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  {p.descripcion}
                                </p>
                              )}

                              {/* Puntos Requeridos Badge */}
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                <span
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 4,
                                    background: 'rgba(245, 158, 11, 0.15)',
                                    color: '#fbbf24',
                                    borderRadius: 6,
                                    padding: '2px 8px',
                                    fontSize: '0.78rem',
                                    fontWeight: 900,
                                  }}
                                >
                                  <Star size={12} fill="#fbbf24" />
                                  <span>{p.puntosRequeridos} Puntos</span>
                                </span>

                                {p.valorEstimado && (
                                  <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                                    (≈ RD$ {p.valorEstimado})
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Sección de Stock con Ajuste Rápido */}
                          <div
                            style={{
                              marginTop: 10,
                              background: '#080c16',
                              border: '1px solid #1a2236',
                              borderRadius: 8,
                              padding: '8px 10px',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                            }}
                          >
                            <div>
                              <div style={{ fontSize: '0.68rem', color: '#94a3b8', fontWeight: 700 }}>
                                STOCK EN COLMADO:
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <span
                                  style={{
                                    fontSize: '1.05rem',
                                    fontWeight: 900,
                                    color: isOutOfStock ? '#ef4444' : '#34d399',
                                  }}
                                >
                                  {p.stock}
                                </span>
                                <span style={{ fontSize: '0.74rem', color: isOutOfStock ? '#ef4444' : '#94a3b8' }}>
                                  {isOutOfStock ? 'unidades (Agotado)' : 'unidades disponibles'}
                                </span>
                              </div>
                            </div>

                            {/* Controles de stock rápido */}
                            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                              <button
                                type="button"
                                onClick={() => handleQuickStockChange(p.id, -1)}
                                title="Descontar 1 unidad"
                                disabled={p.stock <= 0}
                                style={{
                                  background: '#182035',
                                  border: '1px solid #2e3d5e',
                                  color: '#cbd5e1',
                                  borderRadius: 6,
                                  width: 26,
                                  height: 26,
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  cursor: p.stock <= 0 ? 'not-allowed' : 'pointer',
                                  fontSize: '0.85rem',
                                  fontWeight: 800,
                                  opacity: p.stock <= 0 ? 0.4 : 1,
                                }}
                              >
                                -
                              </button>
                              <button
                                type="button"
                                onClick={() => handleQuickStockChange(p.id, 1)}
                                title="Agregar 1 unidad"
                                style={{
                                  background: '#182035',
                                  border: '1px solid #2e3d5e',
                                  color: '#38bdf8',
                                  borderRadius: 6,
                                  width: 26,
                                  height: 26,
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  cursor: 'pointer',
                                  fontSize: '0.85rem',
                                  fontWeight: 800,
                                }}
                              >
                                +
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Botones de Acción */}
                        <div style={{ display: 'flex', gap: 6, borderTop: '1px solid #1a2236', paddingTop: 10 }}>
                          <button
                            type="button"
                            onClick={() => handleOpenEditarPremio(p)}
                            style={{
                              flex: 1,
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: 5,
                              background: '#182035',
                              border: '1px solid #2e3d5e',
                              color: '#38bdf8',
                              borderRadius: 8,
                              padding: '7px 10px',
                              fontSize: '0.78rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            <Edit2 size={13} />
                            <span>Editar</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeletePremio(p.id, p.nombre)}
                            title="Eliminar premio"
                            style={{
                              background: 'rgba(239, 68, 68, 0.12)',
                              border: '1px solid rgba(239, 68, 68, 0.25)',
                              color: '#ef4444',
                              borderRadius: 8,
                              padding: '7px 10px',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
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
          )}

          {/* TARJETA 3: Apariencia Visual / Modo Oscuro */}
          <div
            style={{
              background: 'var(--surface, #121727)',
              border: '1px solid var(--border, #222d47)',
              borderRadius: 16,
              padding: isMobile ? '16px 14px' : '22px 20px',
              boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
              display: 'flex',
              flexDirection: 'column',
              gap: 16,
              boxSizing: 'border-box',
              width: '100%',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                borderBottom: '1px solid var(--border, #222d47)',
                paddingBottom: 12,
              }}
            >
              <Moon size={20} style={{ color: '#38bdf8' }} />
              <h3 style={{ margin: 0, fontSize: isMobile ? '0.98rem' : '1.05rem', fontWeight: 800, color: '#f8fafc' }}>
                Apariencia Visual y Tema
              </h3>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 14,
                padding: '12px 14px',
                borderRadius: 12,
                background: darkTheme ? 'rgba(56, 189, 248, 0.12)' : 'rgba(255, 255, 255, 0.03)',
                border: darkTheme ? '1px solid rgba(56, 189, 248, 0.35)' : '1px solid rgba(255, 255, 255, 0.06)',
                cursor: 'pointer',
              }}
              onClick={() => setDarkTheme((v) => !v)}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                <span style={{ fontWeight: 700, color: '#f8fafc', fontSize: '0.92rem' }}>
                  🌙 Modo Oscuro Ejecutivo (Recomendado)
                </span>
                <span style={{ color: '#94a3b8', fontSize: '0.8rem' }}>
                  Optimizado para pantallas táctiles y minimiza el cansancio visual en el colmado
                </span>
              </div>
              <input
                type="checkbox"
                checked={darkTheme}
                onChange={(e) => setDarkTheme(e.target.checked)}
                onClick={(e) => e.stopPropagation()}
                style={{ width: 22, height: 22, accentColor: '#38bdf8', cursor: 'pointer', flexShrink: 0 }}
              />
            </div>
          </div>
        </form>
      </div>

      {/* Footer / Barra de Acción Inferior Nativa Anclada */}
      <div className="erp-native-bottom-bar" style={{ zIndex: 30 }}>
        <button
          type="submit"
          form="tema-fidelidad-form"
          disabled={saving}
          className="erp-btn-save-full"
          style={{
            background: 'linear-gradient(135deg, #10b981, #059669)',
            color: '#fff',
            border: 'none',
            borderRadius: 10,
            padding: '12px',
            fontWeight: 800,
            fontSize: '0.95rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
          }}
        >
          <Check size={18} />
          <span>{saving ? 'Guardando...' : '💾 Guardar Cambios'}</span>
        </button>
      </div>

      {/* ══════════════════════════════════════════════════════════════════════
          MODAL: CREAR / EDITAR PRODUCTO O PREMIO DE FIDELIZACIÓN (CON FOTO Y STOCK)
          ══════════════════════════════════════════════════════════════════════ */}
      {modalPremioOpen && (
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
          onClick={() => setModalPremioOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#0d1322',
              border: '1px solid #1e293b',
              borderRadius: isMobile ? 14 : 16,
              width: '100%',
              maxWidth: 540,
              maxHeight: isMobile ? '95vh' : '90vh',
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
                <span style={{ fontSize: '1.4rem' }}>🎁</span>
                <div>
                  <h3 style={{ margin: 0, color: '#f8fafc', fontSize: isMobile ? '1.02rem' : '1.1rem', fontWeight: 800 }}>
                    {editingPremioId ? '✏️ Editar Producto de Recompensa' : '🎁 Nuevo Producto / Premio'}
                  </h3>
                  <p style={{ margin: 0, fontSize: '0.74rem', color: '#94a3b8' }}>
                    Asigna la foto, stock físico y puntos necesarios para el canje
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalPremioOpen(false)}
                style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 4 }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Formulario */}
            <form onSubmit={handleSavePremio} style={{ overflowY: 'auto', padding: isMobile ? '14px 12px' : 20, flex: 1, display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Opción rápida: Vincular con producto de almacén */}
              {products.length > 0 && !editingPremioId && (
                <div style={{ background: '#080c16', border: '1px solid #1a2236', borderRadius: 8, padding: '10px 12px' }}>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 800, color: '#38bdf8', marginBottom: 4 }}>
                    ⚡ Atajo: Seleccionar un producto de tu inventario
                  </label>
                  <select
                    onChange={(e) => handleSelectInventoryProduct(e.target.value)}
                    defaultValue=""
                    style={{
                      width: '100%',
                      background: '#121829',
                      border: '1px solid #2e3d5e',
                      borderRadius: 6,
                      padding: '8px 10px',
                      color: '#fff',
                      fontSize: '0.84rem',
                      outline: 'none',
                      colorScheme: 'dark',
                    }}
                  >
                    <option value="">-- Elige un producto para autocompletar --</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nombre} (Stock: {p.stock} | RD$ {p.precio})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Nombre del Producto */}
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#cbd5e1', marginBottom: 6 }}>
                  Nombre del Producto / Recompensa *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Aceite Crisol 16oz, Gorra Colmado, etc."
                  value={premioNombre}
                  onChange={(e) => setPremioNombre(e.target.value)}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    background: '#121727',
                    border: '1px solid #1e293b',
                    borderRadius: 8,
                    padding: '10px 12px',
                    color: '#fff',
                    fontSize: '0.9rem',
                    outline: 'none',
                  }}
                />
              </div>

              {/* FOTOGRAFÍA / IMAGEN DEL PRODUCTO (Requisito del usuario) */}
              <div
                style={{
                  background: '#101524',
                  border: '1px solid #1e293b',
                  borderRadius: 10,
                  padding: 12,
                }}
              >
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#38bdf8', marginBottom: 8 }}>
                  📷 Fotografía del Producto (con vista previa)
                </label>
                <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', alignItems: isMobile ? 'stretch' : 'center', gap: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    {/* Preview de la foto */}
                    <div
                      style={{
                        width: 70,
                        height: 70,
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
                      {premioImagen ? (
                        <img
                          src={premioImagen}
                          alt="Preview"
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      ) : (
                        <span style={{ fontSize: '2rem' }}>🎁</span>
                      )}
                    </div>

                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', flex: 1 }}>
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
                        <Camera size={15} />
                        <span>{uploadingImg ? 'Cargando foto...' : 'Subir Foto'}</span>
                      </button>

                      {premioImagen && (
                        <button
                          type="button"
                          onClick={() => setPremioImagen('')}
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

                  {/* Input de URL directa */}
                  <input
                    type="text"
                    placeholder="O pega link/URL o enlace de Google Drive / Dropbox..."
                    value={premioImagen}
                    onChange={(e) => setPremioImagen(normalizarUrlImagen(e.target.value))}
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

              {/* STOCK Y PUNTOS (Requisitos clave) */}
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 12 }}>
                {/* STOCK DEL PRODUCTO */}
                <div style={{ background: '#0b101e', border: '1px solid #1e293b', borderRadius: 8, padding: 12 }}>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#34d399', marginBottom: 6 }}>
                    📦 Stock Disponible en Colmado *
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <button
                      type="button"
                      onClick={() => setPremioStock((s) => Math.max(0, s - 1))}
                      style={{
                        background: '#182035',
                        border: '1px solid #2e3d5e',
                        color: '#cbd5e1',
                        borderRadius: 6,
                        width: 32,
                        height: 36,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        fontSize: '1.1rem',
                        fontWeight: 900,
                      }}
                    >
                      -
                    </button>
                    <input
                      type="number"
                      min="0"
                      required
                      value={premioStock}
                      onChange={(e) => setPremioStock(Math.max(0, parseInt(e.target.value) || 0))}
                      style={{
                        flex: 1,
                        background: '#121727',
                        border: '1px solid #10b981',
                        borderRadius: 6,
                        padding: '8px',
                        color: '#34d399',
                        fontSize: '1.1rem',
                        fontWeight: 900,
                        textAlign: 'center',
                        outline: 'none',
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setPremioStock((s) => s + 1)}
                      style={{
                        background: '#182035',
                        border: '1px solid #2e3d5e',
                        color: '#38bdf8',
                        borderRadius: 6,
                        width: 32,
                        height: 36,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        fontSize: '1.1rem',
                        fontWeight: 900,
                      }}
                    >
                      +
                    </button>
                  </div>
                  <span style={{ fontSize: '0.7rem', color: '#64748b', marginTop: 4, display: 'block' }}>
                    Unidades físicas para entregar
                  </span>
                </div>

                {/* PUNTOS REQUERIDOS */}
                <div style={{ background: '#0b101e', border: '1px solid #1e293b', borderRadius: 8, padding: 12 }}>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#fbbf24', marginBottom: 6 }}>
                    ⭐ Puntos Requeridos para Canje *
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={premioPuntos}
                    onChange={(e) => setPremioPuntos(Math.max(1, parseInt(e.target.value) || 1))}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      background: '#121727',
                      border: '1px solid #f59e0b',
                      borderRadius: 6,
                      padding: '8px',
                      color: '#fbbf24',
                      fontSize: '1.1rem',
                      fontWeight: 900,
                      textAlign: 'center',
                      outline: 'none',
                    }}
                  />
                  <span style={{ fontSize: '0.7rem', color: '#64748b', marginTop: 4, display: 'block' }}>
                    Puntos acumulados necesarios
                  </span>
                </div>
              </div>

              {/* Descripción y Valor Estimado */}
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '2fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#cbd5e1', marginBottom: 6 }}>
                    Descripción o Presentación:
                  </label>
                  <input
                    type="text"
                    placeholder="Ej. Paquete de 500g, Botella plástica..."
                    value={premioDescripcion}
                    onChange={(e) => setPremioDescripcion(e.target.value)}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      background: '#121727',
                      border: '1px solid #1e293b',
                      borderRadius: 6,
                      padding: '8px 10px',
                      color: '#fff',
                      fontSize: '0.85rem',
                      outline: 'none',
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#cbd5e1', marginBottom: 6 }}>
                    Valor en RD$ (opcional):
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="RD$"
                    value={premioValor || ''}
                    onChange={(e) => setPremioValor(Math.max(0, parseFloat(e.target.value) || 0))}
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      background: '#121727',
                      border: '1px solid #1e293b',
                      borderRadius: 6,
                      padding: '8px 10px',
                      color: '#fff',
                      fontSize: '0.85rem',
                      outline: 'none',
                    }}
                  />
                </div>
              </div>

              {/* Botones de acción del Modal */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
                <button
                  type="button"
                  onClick={() => setModalPremioOpen(false)}
                  style={{
                    flex: isMobile ? 1 : 'initial',
                    background: '#182035',
                    border: '1px solid #2e3d5e',
                    color: '#cbd5e1',
                    borderRadius: 8,
                    padding: '10px 16px',
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    cursor: 'pointer',
                  }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  style={{
                    flex: isMobile ? 1 : 'initial',
                    background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                    border: 'none',
                    color: '#fff',
                    borderRadius: 8,
                    padding: '10px 20px',
                    fontWeight: 800,
                    fontSize: '0.85rem',
                    cursor: 'pointer',
                    boxShadow: '0 2px 10px rgba(245, 158, 11, 0.3)',
                  }}
                >
                  {editingPremioId ? 'Guardar Cambios' : 'Guardar Premio'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
