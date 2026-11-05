import React, { useState, useMemo } from 'react';
import { ErpProducto } from './ProductFormModal';
import { store, HistorialCambioPrecio } from '../../services/storeService';

interface HistorialPreciosModalProps {
  open: boolean;
  onClose: () => void;
  producto?: ErpProducto | null;
  allProducts?: ErpProducto[];
}

export const HistorialPreciosModal: React.FC<HistorialPreciosModalProps> = ({
  open,
  onClose,
  producto,
  allProducts = [],
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedProductId, setSelectedProductId] = useState<number | 'all'>(
    producto?.id ?? 'all'
  );

  // Cargar historial de precios desde storeService
  const historial = useMemo(() => {
    return store.getHistorialCambiosPrecios();
  }, [open]);

  // Filtrado reactivo
  const filteredHistorial = useMemo(() => {
    return historial.filter((item) => {
      if (selectedProductId !== 'all' && Number(item.producto_id) !== Number(selectedProductId)) {
        return false;
      }
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const matchesNombre = item.producto_nombre.toLowerCase().includes(q);
        const matchesUsuario = item.usuario.toLowerCase().includes(q);
        const matchesMotivo = (item.motivo || '').toLowerCase().includes(q);
        if (!matchesNombre && !matchesUsuario && !matchesMotivo) return false;
      }
      return true;
    });
  }, [historial, selectedProductId, searchTerm]);

  if (!open) return null;

  return (
    <div
      className="modal-overlay-tsx"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(5, 8, 18, 0.82)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 11000,
        padding: '16px',
        boxSizing: 'border-box',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-content-tsx"
        style={{
          background: '#0d1322',
          border: '1px solid #23314f',
          borderRadius: 16,
          width: '100%',
          maxWidth: 780,
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 20px 50px rgba(0, 0, 0, 0.65)',
          overflow: 'hidden',
        }}
      >
        {/* Cabecera del Modal */}
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid #1e293b',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'linear-gradient(180deg, #131b2e 0%, #0d1322 100%)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: '1.4rem' }}>🏷️</span>
            <div>
              <h3 style={{ margin: 0, color: '#f8fafc', fontSize: '1.05rem', fontWeight: 800 }}>
                Historial de Cambios de Precio
              </h3>
              <p style={{ margin: 0, color: '#94a3b8', fontSize: '0.78rem' }}>
                {producto
                  ? `Auditoría de ajustes para: ${producto.nombre}`
                  : 'Registro de quién y cuándo ajustó los precios o costos'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#94a3b8',
              fontSize: '1.3rem',
              cursor: 'pointer',
              lineHeight: 1,
              padding: 4,
            }}
          >
            ✕
          </button>
        </div>

        {/* Filtros de búsqueda */}
        <div
          style={{
            padding: '12px 20px',
            background: '#101728',
            borderBottom: '1px solid #1e293b',
            display: 'flex',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ flex: '1 1 200px' }}>
            <input
              type="text"
              placeholder="Buscar por producto, usuario o motivo..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{
                width: '100%',
                background: '#090d16',
                border: '1px solid #1f2b45',
                borderRadius: 8,
                padding: '8px 12px',
                color: '#fff',
                fontSize: '0.84rem',
                outline: 'none',
                boxSizing: 'border-box',
              }}
            />
          </div>

          {!producto && allProducts.length > 0 && (
            <div style={{ flex: '0 1 220px' }}>
              <select
                value={selectedProductId}
                onChange={(e) =>
                  setSelectedProductId(
                    e.target.value === 'all' ? 'all' : Number(e.target.value)
                  )
                }
                style={{
                  width: '100%',
                  background: '#090d16',
                  border: '1px solid #1f2b45',
                  borderRadius: 8,
                  padding: '8px 12px',
                  color: '#38bdf8',
                  fontSize: '0.84rem',
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              >
                <option value="all">Todos los productos ({historial.length})</option>
                {allProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Lista de Registros */}
        <div
          style={{
            padding: '16px 20px',
            overflowY: 'auto',
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          {filteredHistorial.length === 0 ? (
            <div
              style={{
                textAlign: 'center',
                padding: '40px 20px',
                color: '#64748b',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 10,
              }}
            >
              <span style={{ fontSize: '2.5rem' }}>📋</span>
              <div style={{ fontSize: '0.95rem', fontWeight: 600, color: '#94a3b8' }}>
                No hay registros de cambios de precio todavía
              </div>
              <div style={{ fontSize: '0.8rem', maxWidth: 360 }}>
                Cada vez que modifiques el precio o costo de un producto en el catálogo o al
                registrar movimientos de inventario, quedará registrado aquí automáticamente.
              </div>
            </div>
          ) : (
            filteredHistorial.map((reg) => {
              const diffPrecio = Number(reg.precio_nuevo || 0) - Number(reg.precio_anterior || 0);
              const precioSubio = diffPrecio > 0;
              const precioBajo = diffPrecio < 0;
              const pctPrecio =
                Number(reg.precio_anterior) > 0
                  ? Math.round((Math.abs(diffPrecio) / Number(reg.precio_anterior)) * 100)
                  : 0;

              const fechaObj = new Date(reg.fecha);
              const fechaFmt = !isNaN(fechaObj.getTime())
                ? fechaObj.toLocaleString('es-DO', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : reg.fecha;

              return (
                <div
                  key={reg.id}
                  style={{
                    background: '#121a2c',
                    border: '1px solid #1f2b45',
                    borderRadius: 12,
                    padding: '12px 16px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                    transition: 'all 0.15s ease',
                  }}
                >
                  {/* Fila superior: Producto + Usuario + Fecha */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: 6,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span
                        style={{
                          background: 'rgba(56, 189, 248, 0.15)',
                          color: '#38bdf8',
                          padding: '2px 7px',
                          borderRadius: 6,
                          fontSize: '0.72rem',
                          fontWeight: 700,
                        }}
                      >
                        #{reg.producto_id}
                      </span>
                      <strong style={{ color: '#f1f5f9', fontSize: '0.92rem' }}>
                        {reg.producto_nombre}
                      </strong>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '0.76rem', color: '#94a3b8' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        👤 <strong>{reg.usuario}</strong>
                        {reg.usuario_rol && (
                          <span
                            style={{
                              background: '#1e293b',
                              color: '#cbd5e1',
                              padding: '1px 6px',
                              borderRadius: 4,
                              fontSize: '0.68rem',
                            }}
                          >
                            {reg.usuario_rol}
                          </span>
                        )}
                      </span>
                      <span>•</span>
                      <span title={reg.fecha}>🕒 {fechaFmt}</span>
                    </div>
                  </div>

                  {/* Fila central: Variación de Precio y Costo */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 12,
                      background: '#090d16',
                      padding: '8px 12px',
                      borderRadius: 8,
                      border: '1px solid #19243a',
                    }}
                  >
                    {/* Precio de venta */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Precio:</span>
                      <span style={{ textDecoration: 'line-through', color: '#64748b', fontSize: '0.84rem' }}>
                        RD$ {Number(reg.precio_anterior).toFixed(2)}
                      </span>
                      <span style={{ color: '#94a3b8', fontSize: '0.8rem' }}>➔</span>
                      <span style={{ fontWeight: 800, color: '#38bdf8', fontSize: '0.94rem' }}>
                        RD$ {Number(reg.precio_nuevo).toFixed(2)}
                      </span>
                      {diffPrecio !== 0 && (
                        <span
                          style={{
                            background: precioSubio
                              ? 'rgba(16, 185, 129, 0.15)'
                              : 'rgba(239, 68, 68, 0.15)',
                            color: precioSubio ? '#34d399' : '#f87171',
                            padding: '1px 6px',
                            borderRadius: 4,
                            fontSize: '0.72rem',
                            fontWeight: 700,
                          }}
                        >
                          {precioSubio ? `+RD$ ${diffPrecio.toFixed(2)} (+${pctPrecio}%)` : `-RD$ ${Math.abs(diffPrecio).toFixed(2)} (-${pctPrecio}%)`}
                        </span>
                      )}
                    </div>

                    {/* Costo si existió ajuste */}
                    {reg.costo_anterior !== undefined && reg.costo_nuevo !== undefined && (
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          borderLeft: '1px solid #1e293b',
                          paddingLeft: 12,
                        }}
                      >
                        <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Costo:</span>
                        <span style={{ textDecoration: 'line-through', color: '#64748b', fontSize: '0.82rem' }}>
                          RD$ {Number(reg.costo_anterior).toFixed(2)}
                        </span>
                        <span style={{ color: '#94a3b8', fontSize: '0.8rem' }}>➔</span>
                        <span style={{ fontWeight: 700, color: '#e2e8f0', fontSize: '0.88rem' }}>
                          RD$ {Number(reg.costo_nuevo).toFixed(2)}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Fila inferior: Motivo */}
                  {reg.motivo && (
                    <div style={{ fontSize: '0.76rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span>📝 Motivo:</span>
                      <span style={{ color: '#94a3b8' }}>{reg.motivo}</span>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Pie del modal */}
        <div
          style={{
            padding: '12px 20px',
            borderTop: '1px solid #1e293b',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: '#0a0e18',
          }}
        >
          <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
            {filteredHistorial.length} ajuste(s) registrado(s)
          </span>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: '#1e293b',
              color: '#f8fafc',
              border: 'none',
              borderRadius: 8,
              padding: '8px 16px',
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
