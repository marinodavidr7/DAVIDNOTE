import React, { useState, useMemo, useEffect } from 'react';
import {
  History,
  TrendingUp,
  TrendingDown,
  User,
  Clock,
  Calendar,
  X,
  Search,
  Filter,
  ArrowRight,
  Tag,
  DollarSign,
  AlertCircle
} from 'lucide-react';
import { ErpPriceHistoryEntry, store } from '@/src/services/storeService';
import { ErpProducto } from './ProductFormModal';

interface PriceHistoryModalProps {
  open: boolean;
  onClose: () => void;
  producto?: ErpProducto | null;
  allProducts?: ErpProducto[];
}

export const PriceHistoryModal: React.FC<PriceHistoryModalProps> = ({
  open,
  onClose,
  producto,
  allProducts = [],
}) => {
  const [filterSearch, setFilterSearch] = useState('');
  const [selectedProductId, setSelectedProductId] = useState<number | 'all'>(
    producto ? producto.id : 'all'
  );
  const [historyList, setHistoryList] = useState<ErpPriceHistoryEntry[]>([]);

  useEffect(() => {
    if (producto) {
      setSelectedProductId(producto.id);
    } else {
      setSelectedProductId('all');
    }
  }, [producto]);

  const loadHistory = () => {
    const list = store.getHistorialPrecios(
      selectedProductId !== 'all' ? selectedProductId : undefined
    );
    setHistoryList(list);
  };

  useEffect(() => {
    if (!open) return;
    loadHistory();

    const handleUpdate = () => {
      loadHistory();
    };

    window.addEventListener('mdr_price_history_updated', handleUpdate);
    window.addEventListener('storage', handleUpdate);
    return () => {
      window.removeEventListener('mdr_price_history_updated', handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, [open, selectedProductId]);

  const filteredHistory = useMemo(() => {
    const q = filterSearch.toLowerCase().trim();
    if (!q) return historyList;
    return historyList.filter(
      (h) =>
        h.productoNombre.toLowerCase().includes(q) ||
        h.usuarioNombre.toLowerCase().includes(q) ||
        (h.usuarioRol && h.usuarioRol.toLowerCase().includes(q)) ||
        (h.motivo && h.motivo.toLowerCase().includes(q))
    );
  }, [historyList, filterSearch]);

  const activeProduct = useMemo(() => {
    if (selectedProductId === 'all') return null;
    return (
      producto ||
      allProducts.find((p) => Number(p.id) === Number(selectedProductId)) ||
      null
    );
  }, [selectedProductId, producto, allProducts]);

  if (!open) return null;

  const formatDate = (isoStr: string) => {
    try {
      const d = new Date(isoStr);
      return d.toLocaleString('es-DO', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
    } catch {
      return isoStr;
    }
  };

  const formatRelativeTime = (isoStr: string) => {
    try {
      const diffMs = Date.now() - new Date(isoStr).getTime();
      const mins = Math.floor(diffMs / 60000);
      if (mins < 1) return 'Hace un momento';
      if (mins < 60) return `Hace ${mins} min`;
      const hours = Math.floor(mins / 60);
      if (hours < 24) return `Hace ${hours} h`;
      const days = Math.floor(hours / 24);
      return `Hace ${days} d`;
    } catch {
      return '';
    }
  };

  return (
    <div
      className="modal show"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(5, 8, 20, 0.8)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        zIndex: 12500,
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          background: '#0f172a',
          border: '1px solid #1e293b',
          borderRadius: 20,
          width: '100%',
          maxWidth: 750,
          maxHeight: '90dvh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.75), 0 0 25px rgba(99, 102, 241, 0.15)',
          overflow: 'hidden',
          animation: 'modalSlideUp 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header con gradiente elegante */}
        <div
          style={{
            background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.18) 0%, rgba(30, 41, 59, 0.7) 100%)',
            borderBottom: '1px solid #1e293b',
            padding: '16px 22px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 12,
                background: 'rgba(99, 102, 241, 0.2)',
                border: '1px solid rgba(99, 102, 241, 0.4)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#818cf8',
              }}
            >
              <History size={22} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.12rem', fontWeight: 800, color: '#f8fafc', display: 'flex', alignItems: 'center', gap: 8 }}>
                Historial de Cambios de Precio
                {activeProduct && (
                  <span style={{ fontSize: '0.8rem', background: 'rgba(99, 102, 241, 0.25)', color: '#c7d2fe', padding: '2px 8px', borderRadius: 999, fontWeight: 700 }}>
                    #{activeProduct.id}
                  </span>
                )}
              </h2>
              <p style={{ margin: '2px 0 0 0', fontSize: '0.78rem', color: '#94a3b8' }}>
                {activeProduct
                  ? `${activeProduct.nombre} · Auditoría de precios y costos`
                  : 'Registro de quién y cuándo se realizaron ajustes de precio en inventario'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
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
            <X size={18} />
          </button>
        </div>

        {/* Ficha resumen del producto activo si está seleccionado */}
        {activeProduct && (
          <div
            style={{
              padding: '12px 22px',
              background: '#090d1a',
              borderBottom: '1px solid #1e293b',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 12,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {activeProduct.imagen ? (
                <img
                  src={activeProduct.imagen}
                  alt={activeProduct.nombre}
                  style={{ width: 36, height: 36, borderRadius: 8, objectFit: 'contain', background: '#fff', padding: 2 }}
                />
              ) : (
                <span style={{ fontSize: '1.4rem' }}>📦</span>
              )}
              <div>
                <strong style={{ fontSize: '0.92rem', color: '#ffffff' }}>{activeProduct.nombre}</strong>
                <small style={{ display: 'block', color: '#94a3b8', fontSize: '0.74rem' }}>
                  {activeProduct.categoria || 'General'} · Stock actual: {Number(activeProduct.stock || 0).toFixed(1)}
                </small>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
              <div style={{ textAlign: 'right' }}>
                <span style={{ fontSize: '0.72rem', color: '#94a3b8', display: 'block' }}>PRECIO VENTA ACTUAL</span>
                <strong style={{ fontSize: '1.05rem', color: '#38bdf8' }}>
                  RD$ {Number(activeProduct.precio || 0).toFixed(2)}
                </strong>
              </div>
              <div style={{ textAlign: 'right' }}>
                <span style={{ fontSize: '0.72rem', color: '#94a3b8', display: 'block' }}>COSTO ACTUAL</span>
                <strong style={{ fontSize: '0.95rem', color: '#cbd5e1' }}>
                  RD$ {Number(activeProduct.costo || 0).toFixed(2)}
                </strong>
              </div>
            </div>
          </div>
        )}

        {/* Barra de filtros y selector */}
        <div
          style={{
            padding: '12px 22px',
            background: '#111827',
            borderBottom: '1px solid #1e293b',
            display: 'flex',
            gap: 10,
            alignItems: 'center',
            flexWrap: 'wrap',
          }}
        >
          {/* Selector de producto si no vino fijo */}
          {!producto && allProducts.length > 0 && (
            <div style={{ minWidth: 200, flex: 1 }}>
              <select
                value={selectedProductId}
                onChange={(e) => setSelectedProductId(e.target.value === 'all' ? 'all' : Number(e.target.value))}
                style={{
                  width: '100%',
                  background: '#1e293b',
                  border: '1px solid #334155',
                  color: '#ffffff',
                  borderRadius: 10,
                  padding: '8px 12px',
                  fontSize: '0.84rem',
                  outline: 'none',
                }}
              >
                <option value="all">📦 Todos los productos ({historyList.length} ajustes)</option>
                {allProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    #{p.id} · {p.nombre} (RD$ {Number(p.precio || 0).toFixed(2)})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Búsqueda por texto (usuario, motivo) */}
          <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
            <Search
              size={15}
              style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#64748b' }}
            />
            <input
              type="text"
              placeholder="Buscar por usuario o motivo..."
              value={filterSearch}
              onChange={(e) => setFilterSearch(e.target.value)}
              style={{
                width: '100%',
                background: '#1e293b',
                border: '1px solid #334155',
                color: '#ffffff',
                borderRadius: 10,
                padding: '8px 12px 8px 32px',
                fontSize: '0.84rem',
                outline: 'none',
                boxSizing: 'border-box',
              }}
            />
          </div>

          <span style={{ fontSize: '0.78rem', color: '#94a3b8', fontWeight: 700 }}>
            {filteredHistory.length} {filteredHistory.length === 1 ? 'registro' : 'registros'}
          </span>
        </div>

        {/* Lista de Registros con Scroll */}
        <div
          style={{
            padding: '16px 22px',
            overflowY: 'auto',
            maxHeight: '60dvh',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          {filteredHistory.length === 0 ? (
            <div
              style={{
                padding: '40px 20px',
                textAlign: 'center',
                color: '#64748b',
                background: 'rgba(255, 255, 255, 0.02)',
                borderRadius: 14,
                border: '1px dashed #222d47',
              }}
            >
              <div style={{ fontSize: '2.5rem', marginBottom: 8 }}>🏷️</div>
              <h3 style={{ margin: '0 0 6px 0', fontSize: '0.98rem', color: '#e2e8f0', fontWeight: 700 }}>
                Sin cambios de precio registrados
              </h3>
              <p style={{ margin: 0, fontSize: '0.82rem', color: '#94a3b8', maxWidth: 420, marginInline: 'auto' }}>
                Cada vez que un administrador, supervisor o cajero ajuste el precio de venta o costo en inventario, se registrará aquí automáticamente quién lo hizo y la fecha exacta.
              </p>
            </div>
          ) : (
            filteredHistory.map((entry) => {
              const subio = entry.diferenciaPrecio > 0;
              const bajo = entry.diferenciaPrecio < 0;
              const igual = entry.diferenciaPrecio === 0;

              return (
                <div
                  key={entry.id}
                  style={{
                    background: '#141d30',
                    border: '1px solid #222f4b',
                    borderRadius: 14,
                    padding: '14px 16px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                    transition: 'all 0.15s ease',
                  }}
                >
                  {/* Fila superior: Producto + Usuario + Fecha */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span
                        style={{
                          width: 32,
                          height: 32,
                          borderRadius: 8,
                          background: subio ? 'rgba(34, 197, 94, 0.15)' : bajo ? 'rgba(239, 68, 68, 0.15)' : 'rgba(99, 102, 241, 0.15)',
                          color: subio ? '#4ade80' : bajo ? '#f87171' : '#818cf8',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 800,
                        }}
                      >
                        {subio ? <TrendingUp size={16} /> : bajo ? <TrendingDown size={16} /> : <Tag size={16} />}
                      </span>
                      <div>
                        <div style={{ fontWeight: 800, fontSize: '0.92rem', color: '#ffffff' }}>
                          {entry.productoNombre}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.74rem', color: '#94a3b8' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#c7d2fe', fontWeight: 600 }}>
                            <User size={12} />
                            {entry.usuarioNombre}
                          </span>
                          {entry.usuarioRol && (
                            <span
                              style={{
                                padding: '1px 6px',
                                borderRadius: 4,
                                background: 'rgba(99, 102, 241, 0.2)',
                                color: '#a5b4fc',
                                fontSize: '0.68rem',
                                fontWeight: 700,
                              }}
                            >
                              {entry.usuarioRol}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Fecha y Tiempo relativo */}
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.76rem', color: '#cbd5e1', fontWeight: 700 }}>
                        <Clock size={12} style={{ color: '#6366f1' }} />
                        {formatDate(entry.fecha)}
                      </div>
                      <small style={{ display: 'block', fontSize: '0.7rem', color: '#64748b' }}>
                        {formatRelativeTime(entry.fecha)}
                      </small>
                    </div>
                  </div>

                  {/* Fila central: Transición de Precio y Diferencia */}
                  <div
                    style={{
                      background: '#090d1a',
                      borderRadius: 10,
                      padding: '10px 14px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: 12,
                      border: '1px solid #1a2236',
                    }}
                  >
                    {/* Precio de Venta */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div>
                        <span style={{ fontSize: '0.7rem', color: '#64748b', display: 'block', textTransform: 'uppercase' }}>
                          Precio Anterior
                        </span>
                        <strong style={{ fontSize: '0.92rem', color: '#94a3b8' }}>
                          RD$ {Number(entry.precioAnterior || 0).toFixed(2)}
                        </strong>
                      </div>

                      <ArrowRight size={16} style={{ color: '#475569' }} />

                      <div>
                        <span style={{ fontSize: '0.7rem', color: '#64748b', display: 'block', textTransform: 'uppercase' }}>
                          Precio Nuevo
                        </span>
                        <strong style={{ fontSize: '1rem', color: '#ffffff' }}>
                          RD$ {Number(entry.precioNuevo || 0).toFixed(2)}
                        </strong>
                      </div>
                    </div>

                    {/* Badge de Variación */}
                    <div>
                      {!igual && (
                        <span
                          style={{
                            padding: '4px 10px',
                            borderRadius: 999,
                            background: subio ? 'rgba(34, 197, 94, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                            border: subio ? '1px solid rgba(34, 197, 94, 0.35)' : '1px solid rgba(239, 68, 68, 0.35)',
                            color: subio ? '#4ade80' : '#f87171',
                            fontSize: '0.78rem',
                            fontWeight: 800,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                          }}
                        >
                          {subio ? '+' : ''}RD$ {entry.diferenciaPrecio.toFixed(2)} ({entry.porcentajeVariacion >= 0 ? '+' : ''}{entry.porcentajeVariacion}%)
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Fila inferior: Costo (si cambió) y Motivo */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, fontSize: '0.74rem' }}>
                    <div style={{ color: '#94a3b8', fontStyle: 'italic' }}>
                      💬 {entry.motivo || 'Ajuste manual'}
                    </div>

                    {entry.costoNuevo !== undefined && entry.costoAnterior !== undefined && Math.abs(entry.costoNuevo - entry.costoAnterior) >= 0.01 && (
                      <div style={{ color: '#cbd5e1' }}>
                        <span>Costo: </span>
                        <span style={{ textDecoration: 'line-through', color: '#64748b' }}>
                          RD$ {entry.costoAnterior.toFixed(2)}
                        </span>
                        <span> ➔ </span>
                        <strong style={{ color: '#38bdf8' }}>RD$ {entry.costoNuevo.toFixed(2)}</strong>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '12px 22px',
            background: '#090d1a',
            borderTop: '1px solid #1e293b',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.74rem', color: '#64748b' }}>
            <AlertCircle size={14} />
            <span>Los cambios de precio quedan auditados con firma del operador y fecha</span>
          </div>

          <button
            type="button"
            onClick={onClose}
            style={{
              padding: '8px 18px',
              borderRadius: 10,
              background: '#1e293b',
              border: '1px solid #334155',
              color: '#ffffff',
              fontSize: '0.84rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
