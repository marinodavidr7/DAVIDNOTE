import React, { useState } from 'react';
import { ErpProducto, ErpProveedor } from './ProductFormModal';

interface ProveedoresManagerViewProps {
  proveedores: ErpProveedor[];
  products: ErpProducto[];
  onSaveProveedor: (prov: ErpProveedor) => void;
  onDeleteProveedor: (id: number) => void;
  showToast: (titulo: string, msj?: string, tipo?: 'success' | 'error' | 'info' | 'warning') => void;
}

export const ProveedoresManagerView: React.FC<ProveedoresManagerViewProps> = ({
  proveedores,
  products,
  onSaveProveedor,
  onDeleteProveedor,
  showToast,
}) => {
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProv, setEditingProv] = useState<ErpProveedor | null>(null);

  // Form states
  const [nombre, setNombre] = useState('');
  const [rnc, setRnc] = useState('');
  const [telefono, setTelefono] = useState('');
  const [email, setEmail] = useState('');
  const [direccion, setDireccion] = useState('');
  const [estado, setEstado] = useState<'Activo' | 'Inactivo'>('Activo');

  const openNew = () => {
    setEditingProv(null);
    setNombre('');
    setRnc('');
    setTelefono('');
    setEmail('');
    setDireccion('');
    setEstado('Activo');
    setModalOpen(true);
  };

  const openEdit = (p: ErpProveedor) => {
    setEditingProv(p);
    setNombre(p.nombre);
    setRnc(p.rnc || '');
    setTelefono(p.telefono || '');
    setEmail(p.email || '');
    setDireccion(p.direccion || '');
    setEstado((p.estado as 'Activo' | 'Inactivo') || 'Activo');
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombre.trim()) {
      showToast('Campo requerido', 'Ingresa el nombre del proveedor o empresa', 'warning');
      return;
    }

    const prov: ErpProveedor = {
      id: editingProv ? editingProv.id : Date.now(),
      nombre: nombre.trim(),
      rnc: rnc.trim() || undefined,
      telefono: telefono.trim() || undefined,
      email: email.trim() || undefined,
      direccion: direccion.trim() || undefined,
      estado,
    };

    onSaveProveedor(prov);
    showToast(
      editingProv ? 'Proveedor actualizado' : 'Proveedor registrado',
      `"${prov.nombre}" guardado con éxito.`,
      'success'
    );
    setModalOpen(false);
  };

  // Filtrado
  const filtered = proveedores.filter((p) => {
    const q = search.toLowerCase();
    return (
      p.nombre.toLowerCase().includes(q) ||
      (p.rnc && p.rnc.toLowerCase().includes(q)) ||
      (p.telefono && p.telefono.includes(q)) ||
      (p.email && p.email.toLowerCase().includes(q))
    );
  });

  // Métricas
  const totalProveedores = proveedores.length;
  const activos = proveedores.filter((p) => p.estado !== 'Inactivo').length;
  const productosVinculados = products.filter((prod) =>
    proveedores.some(
      (pr) => pr.id === prod.proveedor_default || pr.nombre.toLowerCase() === (prod.marca || '').toLowerCase()
    )
  ).length;

  return (
    <div className="tsx-page-wrap" style={{ width: '100%', maxWidth: '100%', height: '100%', display: 'flex', flexDirection: 'column', boxSizing: 'border-box', overflowX: 'hidden' }}>
      {/* Topbar Fiel a ERP_MDRPOST_TSX */}
      <header className="inv-topbar-tsx">
        <div className="inv-topbar-left" style={{ minWidth: 0, flex: 1 }}>
          <div className="inv-module-heading" style={{ minWidth: 0, flex: 1 }}>
            <span className="inv-module-icon">🚚</span>
            <div style={{ minWidth: 0, flex: 1, overflow: 'hidden' }}>
              <h1 className="inv-module-title">Proveedores</h1>
              <p className="inv-module-subtitle page-subtitle-responsive">
                Contactos, RNC, teléfonos y condiciones comerciales de suplidores
              </p>
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button
            type="button"
            className="tsx-btn-primary"
            onClick={openNew}
            style={{
              background: '#10b981',
              color: '#fff',
              border: 'none',
              borderRadius: 8,
              padding: '8px 16px',
              fontWeight: 800,
              fontSize: '0.88rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            + Nuevo Proveedor
          </button>
        </div>
      </header>

      <div className="inv-content-scroll-tsx">

      {/* Tarjetas de Estadísticas superiores */}
      <div className="proveedores-stats-grid" style={{ marginBottom: 16 }}>
        <div className="proveedores-stat-card" style={{ background: '#121727', border: '1px solid #222d47', borderRadius: 12, padding: '12px 14px' }}>
          <div className="stat-label" style={{ fontSize: '0.7rem', fontWeight: 800, color: '#f59e0b', textTransform: 'uppercase', marginBottom: 2 }}>
            🚚 TOTAL PROV.
          </div>
          <div className="stat-value" style={{ fontSize: '1.6rem', fontWeight: 900, color: '#f8fafc' }}>{totalProveedores}</div>
        </div>

        <div className="proveedores-stat-card" style={{ background: '#121727', border: '1px solid #222d47', borderRadius: 12, padding: '12px 14px' }}>
          <div className="stat-label" style={{ fontSize: '0.7rem', fontWeight: 800, color: '#10b981', textTransform: 'uppercase', marginBottom: 2 }}>
            🟢 ACTIVOS
          </div>
          <div className="stat-value" style={{ fontSize: '1.6rem', fontWeight: 900, color: '#10b981' }}>{activos}</div>
        </div>

        <div className="proveedores-stat-card" style={{ background: '#121727', border: '1px solid #222d47', borderRadius: 12, padding: '12px 14px' }}>
          <div className="stat-label" style={{ fontSize: '0.7rem', fontWeight: 800, color: '#6366f1', textTransform: 'uppercase', marginBottom: 2 }}>
            📦 VINCULADOS
          </div>
          <div className="stat-value" style={{ fontSize: '1.6rem', fontWeight: 900, color: '#6366f1' }}>{productosVinculados}</div>
        </div>
      </div>

      {/* Barra de búsqueda (100% ancho, acción de registro unificada en encabezado) */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          marginBottom: 16,
          width: '100%',
        }}
      >
        <div style={{ flex: '1 1 100%', width: '100%', minWidth: 0, position: 'relative' }}>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="🔍 Buscar proveedor por nombre, RNC..."
            style={{
              width: '100%',
              boxSizing: 'border-box',
              background: '#121727',
              border: '1px solid #222d47',
              borderRadius: 8,
              padding: '10px 14px',
              color: '#fff',
              fontSize: '0.9rem',
            }}
          />
        </div>
      </div>

      {/* ── VISTA MÓVIL / TABLET: CARD LIST APILADO (Captura 6) ── */}
      <div className="proveedores-mobile-cards">
        {filtered.length === 0 ? (
          <div style={{ background: '#121727', border: '1px solid #222d47', borderRadius: 14, padding: 28, textAlign: 'center', color: '#64748b' }}>
            No hay proveedores registrados aún. Haz clic en "+ Registrar Proveedor".
          </div>
        ) : (
          filtered.map((pr) => (
            <div
              key={pr.id}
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
              {/* Encabezado de la tarjeta */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                <div>
                  <div style={{ fontSize: '1rem', fontWeight: 800, color: '#f8fafc', lineHeight: 1.25 }}>
                    {pr.nombre}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: 2 }}>ID #{pr.id}</div>
                </div>
                <span
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 800,
                    padding: '3px 8px',
                    borderRadius: 6,
                    background: pr.estado !== 'Inactivo' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                    color: pr.estado !== 'Inactivo' ? '#10b981' : '#f87171',
                    flexShrink: 0,
                  }}
                >
                  {pr.estado || 'Activo'}
                </span>
              </div>

              {/* Datos apilados verticalmente (Fiel a la instrucción del usuario) */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.84rem', color: '#cbd5e1' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ color: '#94a3b8', minWidth: 70, fontWeight: 700 }}>🏢 RNC:</span>
                  <span style={{ color: '#f8fafc', fontWeight: 600 }}>{pr.rnc || '—'}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ color: '#94a3b8', minWidth: 70, fontWeight: 700 }}>📞 Teléfono:</span>
                  {pr.telefono ? (
                    <a href={`tel:${pr.telefono}`} style={{ color: '#38bdf8', fontWeight: 700, textDecoration: 'none' }}>
                      {pr.telefono}
                    </a>
                  ) : (
                    <span>—</span>
                  )}
                </div>
                {pr.email && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ color: '#94a3b8', minWidth: 70, fontWeight: 700 }}>✉️ Email:</span>
                    <span style={{ color: '#cbd5e1', wordBreak: 'break-all' }}>{pr.email}</span>
                  </div>
                )}
                {pr.direccion && (
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6 }}>
                    <span style={{ color: '#94a3b8', minWidth: 70, fontWeight: 700 }}>📍 Dirección:</span>
                    <span style={{ color: '#94a3b8' }}>{pr.direccion}</span>
                  </div>
                )}
              </div>

              {/* Botones de acción táctiles (mínimo 40px) */}
              <div style={{ display: 'flex', gap: 8, marginTop: 4, paddingTop: 10, borderTop: '1px solid rgba(255, 255, 255, 0.06)' }}>
                <button
                  type="button"
                  onClick={() => openEdit(pr)}
                  style={{
                    flex: 1,
                    minHeight: 40,
                    background: '#1a2238',
                    border: '1px solid #2e3d5e',
                    color: '#cbd5e1',
                    borderRadius: 8,
                    fontWeight: 700,
                    cursor: 'pointer',
                    fontSize: '0.85rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                  }}
                >
                  ✏️ Editar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm(`¿Seguro que deseas eliminar al proveedor "${pr.nombre}"?`)) {
                      onDeleteProveedor(pr.id);
                      showToast('Proveedor eliminado', `"${pr.nombre}" fue eliminado`, 'info');
                    }
                  }}
                  style={{
                    minWidth: 44,
                    minHeight: 40,
                    background: 'rgba(239, 68, 68, 0.12)',
                    border: '1px solid rgba(239, 68, 68, 0.3)',
                    color: '#f87171',
                    borderRadius: 8,
                    fontWeight: 700,
                    cursor: 'pointer',
                    fontSize: '0.85rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                  title="Eliminar proveedor"
                >
                  🗑️
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* ── VISTA ESCRITORIO: TABLA COMPLETA (oculta en móvil <= 768px vía CSS) ── */}
      <div className="proveedores-desktop-table" style={{ background: '#121727', border: '1px solid #222d47', borderRadius: 14, overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
            <thead>
              <tr style={{ background: '#182035', borderBottom: '1px solid #222d47', color: '#94a3b8', fontSize: '0.74rem', textTransform: 'uppercase' }}>
                <th style={{ padding: '12px 16px' }}>ID</th>
                <th style={{ padding: '12px 16px' }}>PROVEEDOR / EMPRESA</th>
                <th style={{ padding: '12px 16px' }}>RNC / CÉDULA</th>
                <th style={{ padding: '12px 16px' }}>TELÉFONO</th>
                <th style={{ padding: '12px 16px' }}>EMAIL</th>
                <th style={{ padding: '12px 16px' }}>DIRECCIÓN</th>
                <th style={{ padding: '12px 16px' }}>ESTADO</th>
                <th style={{ padding: '12px 16px', textAlign: 'center' }}>ACCIONES</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ padding: '40px 16px', textAlign: 'center', color: '#64748b' }}>
                    No hay proveedores registrados aún. Haz clic en "+ Registrar Proveedor".
                  </td>
                </tr>
              ) : (
                filtered.map((pr) => (
                  <tr key={pr.id} style={{ borderBottom: '1px solid #1a2238' }}>
                    <td style={{ padding: '12px 16px', color: '#64748b', fontWeight: 700 }}>#{pr.id}</td>
                    <td style={{ padding: '12px 16px', color: '#f8fafc', fontWeight: 800 }}>{pr.nombre}</td>
                    <td style={{ padding: '12px 16px', color: '#cbd5e1' }}>{pr.rnc || '—'}</td>
                    <td style={{ padding: '12px 16px', color: '#38bdf8' }}>{pr.telefono || '—'}</td>
                    <td style={{ padding: '12px 16px', color: '#cbd5e1' }}>{pr.email || '—'}</td>
                    <td style={{ padding: '12px 16px', color: '#94a3b8', maxWidth: 180, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {pr.direccion || '—'}
                    </td>
                    <td style={{ padding: '12px 16px' }}>
                      <span
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: 800,
                          padding: '2px 8px',
                          borderRadius: 6,
                          background: pr.estado !== 'Inactivo' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                          color: pr.estado !== 'Inactivo' ? '#10b981' : '#f87171',
                        }}
                      >
                        {pr.estado || 'Activo'}
                      </span>
                    </td>
                    <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button
                          type="button"
                          onClick={() => openEdit(pr)}
                          title="Editar proveedor"
                          style={{
                            background: '#1a2238',
                            border: '1px solid #2e3d5e',
                            color: '#cbd5e1',
                            borderRadius: 6,
                            padding: '4px 8px',
                            cursor: 'pointer',
                            fontSize: '0.78rem',
                          }}
                        >
                          ✏️ Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`¿Seguro que deseas eliminar al proveedor "${pr.nombre}"?`)) {
                              onDeleteProveedor(pr.id);
                              showToast('Proveedor eliminado', `"${pr.nombre}" fue eliminado`, 'info');
                            }
                          }}
                          title="Eliminar proveedor"
                          style={{
                            background: 'rgba(239, 68, 68, 0.12)',
                            border: '1px solid rgba(239, 68, 68, 0.3)',
                            color: '#f87171',
                            borderRadius: 6,
                            padding: '4px 8px',
                            cursor: 'pointer',
                            fontSize: '0.78rem',
                          }}
                        >
                          🗑️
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

      {/* Modal Crear / Editar Proveedor */}
      {modalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 100,
            background: 'rgba(0, 0, 0, 0.75)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            style={{
              background: '#121727',
              border: '1px solid #2e3d5e',
              borderRadius: 14,
              maxWidth: 500,
              width: '100%',
              padding: 24,
              boxShadow: '0 20px 40px rgba(0,0,0,0.6)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
              <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: '#f8fafc' }}>
                {editingProv ? '✏️ Editar Proveedor' : '🚚 Registrar Proveedor'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#94a3b8',
                  fontSize: '1.2rem',
                  cursor: 'pointer',
                }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#cbd5e1', marginBottom: 6 }}>
                  NOMBRE DEL PROVEEDOR / EMPRESA *
                </label>
                <input
                  type="text"
                  required
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Ej. Distribuidora Corripio"
                  style={{
                    width: '100%',
                    background: '#1a2238',
                    border: '1px solid #2e3d5e',
                    borderRadius: 8,
                    padding: '10px 12px',
                    color: '#fff',
                    fontSize: '0.9rem',
                  }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#cbd5e1', marginBottom: 6 }}>
                    RNC / CÉDULA
                  </label>
                  <input
                    type="text"
                    value={rnc}
                    onChange={(e) => setRnc(e.target.value)}
                    placeholder="101-00000-1"
                    style={{
                      width: '100%',
                      background: '#1a2238',
                      border: '1px solid #2e3d5e',
                      borderRadius: 8,
                      padding: '10px 12px',
                      color: '#fff',
                      fontSize: '0.9rem',
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#cbd5e1', marginBottom: 6 }}>
                    TELÉFONO
                  </label>
                  <input
                    type="text"
                    value={telefono}
                    onChange={(e) => setTelefono(e.target.value)}
                    placeholder="809-555-0100"
                    style={{
                      width: '100%',
                      background: '#1a2238',
                      border: '1px solid #2e3d5e',
                      borderRadius: 8,
                      padding: '10px 12px',
                      color: '#fff',
                      fontSize: '0.9rem',
                    }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#cbd5e1', marginBottom: 6 }}>
                  EMAIL
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ventas@proveedor.com"
                  style={{
                    width: '100%',
                    background: '#1a2238',
                    border: '1px solid #2e3d5e',
                    borderRadius: 8,
                    padding: '10px 12px',
                    color: '#fff',
                    fontSize: '0.9rem',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#cbd5e1', marginBottom: 6 }}>
                  DIRECCIÓN
                </label>
                <input
                  type="text"
                  value={direccion}
                  onChange={(e) => setDireccion(e.target.value)}
                  placeholder="Av. Principal #100, Santo Domingo"
                  style={{
                    width: '100%',
                    background: '#1a2238',
                    border: '1px solid #2e3d5e',
                    borderRadius: 8,
                    padding: '10px 12px',
                    color: '#fff',
                    fontSize: '0.9rem',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#cbd5e1', marginBottom: 6 }}>
                  ESTADO
                </label>
                <select
                  value={estado}
                  onChange={(e) => setEstado(e.target.value as 'Activo' | 'Inactivo')}
                  style={{
                    width: '100%',
                    background: '#1a2238',
                    border: '1px solid #2e3d5e',
                    borderRadius: 8,
                    padding: '10px 12px',
                    color: '#fff',
                    fontSize: '0.9rem',
                  }}
                >
                  <option value="Activo">Activo</option>
                  <option value="Inactivo">Inactivo</option>
                </select>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 12 }}>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  style={{
                    background: '#1a2238',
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
                    background: '#7c3aed',
                    border: 'none',
                    color: '#fff',
                    borderRadius: 8,
                    padding: '10px 20px',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  Guardar Proveedor
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
