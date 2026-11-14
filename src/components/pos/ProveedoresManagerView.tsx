import React, { useState } from 'react';
import {
  Truck,
  Plus,
  Search,
  Edit3,
  Trash2,
  Phone,
  Mail,
  MapPin,
  Building2,
  ShieldAlert,
  CheckCircle2,
  X,
  Menu,
} from 'lucide-react';
import { ErpProducto, ErpProveedor } from './ProductFormModal';

interface ProveedoresManagerViewProps {
  proveedores: ErpProveedor[];
  products: ErpProducto[];
  onSaveProveedor: (prov: ErpProveedor) => void;
  onDeleteProveedor: (id: number | string) => void;
  onOpenMobileMenu?: () => void;
  showToast: (titulo: string, msj?: string, tipo?: 'success' | 'error' | 'info' | 'warning') => void;
}

export const ProveedoresManagerView: React.FC<ProveedoresManagerViewProps> = ({
  proveedores,
  products,
  onSaveProveedor,
  onDeleteProveedor,
  onOpenMobileMenu,
  showToast,
}) => {
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProv, setEditingProv] = useState<ErpProveedor | null>(null);

  // Modal de confirmación para eliminar sin usar window.confirm (compatible con iframe sandbox)
  const [provToDelete, setProvToDelete] = useState<ErpProveedor | null>(null);

  // Estados del formulario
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
    setNombre(p.nombre || '');
    setRnc(p.rnc || '');
    setTelefono(p.telefono || '');
    setEmail(p.email || '');
    setDireccion(p.direccion || '');
    setEstado((p.estado as 'Activo' | 'Inactivo') || 'Activo');
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNombre = nombre.trim();
    if (!cleanNombre) {
      showToast('Campo requerido', 'Ingresa el nombre del proveedor o empresa', 'warning');
      return;
    }

    const provId = editingProv ? editingProv.id : Date.now();
    const prov: ErpProveedor = {
      id: typeof provId === 'number' ? provId : Number(provId) || Date.now(),
      nombre: cleanNombre,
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
    setEditingProv(null);
  };

  const handleConfirmDelete = () => {
    if (!provToDelete) return;
    onDeleteProveedor(provToDelete.id);
    showToast('Proveedor eliminado', `"${provToDelete.nombre}" fue eliminado exitosamente.`, 'info');
    setProvToDelete(null);
  };

  // Filtrado
  const filtered = proveedores.filter((p) => {
    const q = search.toLowerCase().trim();
    if (!q) return true;
    return (
      (p.nombre || '').toLowerCase().includes(q) ||
      (p.rnc && p.rnc.toLowerCase().includes(q)) ||
      (p.telefono && p.telefono.includes(q)) ||
      (p.email && p.email.toLowerCase().includes(q))
    );
  });

  // Métricas
  const totalProveedores = proveedores.length;
  const activos = proveedores.filter((p) => p.estado !== 'Inactivo').length;
  const inactivos = proveedores.filter((p) => p.estado === 'Inactivo').length;
  const productosVinculados = products.filter((prod) =>
    proveedores.some(
      (pr) =>
        String(pr.id) === String(prod.proveedor_default) ||
        pr.nombre.toLowerCase() === (prod.marca || '').toLowerCase()
    )
  ).length;

  return (
    <div
      className="tsx-page-wrap"
      style={{
        width: '100%',
        maxWidth: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        boxSizing: 'border-box',
      }}
    >
      {/* Topbar del Módulo */}
      <header className="inv-topbar-tsx">
        <div className="inv-topbar-left" style={{ minWidth: 0, flex: 1 }}>
          {onOpenMobileMenu && (
            <button
              type="button"
              className="btn-modules-tsx"
              onClick={onOpenMobileMenu}
              title="Menú de Módulos"
            >
              <span>☰</span>
              <span>Módulos</span>
            </button>
          )}

          <div className="inv-module-heading" style={{ minWidth: 0, flex: 1 }}>
            <span className="inv-module-icon">🚚</span>
            <div style={{ minWidth: 0, flex: 1, overflow: 'hidden' }}>
              <h1 className="inv-module-title">Proveedores y Suplidores</h1>
              <p className="inv-module-subtitle page-subtitle-responsive">
                Directorio comercial, RNC, contactos y condiciones de suplidores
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
              background: 'linear-gradient(135deg, #10b981, #059669)',
              color: '#ffffff',
              border: 'none',
              borderRadius: 10,
              padding: '8px 16px',
              fontWeight: 800,
              fontSize: '0.88rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              boxShadow: '0 4px 14px rgba(16, 185, 129, 0.35)',
            }}
          >
            <Plus size={18} />
            <span>+ Nuevo Proveedor</span>
          </button>
        </div>
      </header>

      <div className="inv-content-scroll-tsx">
        {/* Tarjetas de Estadísticas superiores */}
        <div className="proveedores-stats-grid" style={{ marginBottom: 16 }}>
          <div
            className="proveedores-stat-card"
            style={{
              background: '#121727',
              border: '1px solid #222d47',
              borderRadius: 12,
              padding: '12px 14px',
            }}
          >
            <div
              className="stat-label"
              style={{
                fontSize: '0.7rem',
                fontWeight: 800,
                color: '#f59e0b',
                textTransform: 'uppercase',
                marginBottom: 2,
              }}
            >
              🚚 TOTAL PROV.
            </div>
            <div
              className="stat-value"
              style={{ fontSize: '1.6rem', fontWeight: 900, color: '#f8fafc' }}
            >
              {totalProveedores}
            </div>
          </div>

          <div
            className="proveedores-stat-card"
            style={{
              background: '#121727',
              border: '1px solid #222d47',
              borderRadius: 12,
              padding: '12px 14px',
            }}
          >
            <div
              className="stat-label"
              style={{
                fontSize: '0.7rem',
                fontWeight: 800,
                color: '#10b981',
                textTransform: 'uppercase',
                marginBottom: 2,
              }}
            >
              🟢 ACTIVOS
            </div>
            <div
              className="stat-value"
              style={{ fontSize: '1.6rem', fontWeight: 900, color: '#10b981' }}
            >
              {activos}
            </div>
          </div>

          <div
            className="proveedores-stat-card"
            style={{
              background: '#121727',
              border: '1px solid #222d47',
              borderRadius: 12,
              padding: '12px 14px',
            }}
          >
            <div
              className="stat-label"
              style={{
                fontSize: '0.7rem',
                fontWeight: 800,
                color: '#6366f1',
                textTransform: 'uppercase',
                marginBottom: 2,
              }}
            >
              📦 PRODUCTOS ASOCIADOS
            </div>
            <div
              className="stat-value"
              style={{ fontSize: '1.6rem', fontWeight: 900, color: '#6366f1' }}
            >
              {productosVinculados}
            </div>
          </div>
        </div>

        {/* Barra de búsqueda */}
        <div style={{ position: 'relative', marginBottom: 16, width: '100%' }}>
          <Search
            size={16}
            style={{
              position: 'absolute',
              left: 14,
              top: '50%',
              transform: 'translateY(-50%)',
              color: '#64748b',
            }}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="🔍 Buscar proveedor por nombre, RNC, teléfono o email..."
            style={{
              width: '100%',
              boxSizing: 'border-box',
              background: '#121727',
              border: '1px solid #222d47',
              borderRadius: 10,
              padding: '10px 14px 10px 38px',
              color: '#fff',
              fontSize: '0.9rem',
              outline: 'none',
            }}
          />
        </div>

        {/* ── VISTA MÓVIL / TABLET: CARD LIST APILADO ── */}
        <div className="proveedores-mobile-cards">
          {filtered.length === 0 ? (
            <div
              style={{
                background: '#121727',
                border: '1px solid #222d47',
                borderRadius: 14,
                padding: 28,
                textAlign: 'center',
                color: '#64748b',
              }}
            >
              No se encontraron proveedores. Haz clic en "+ Nuevo Proveedor" para agregar uno.
            </div>
          ) : (
            filtered.map((pr) => (
              <div
                key={pr.id}
                style={{
                  background: '#121727',
                  border: '1px solid #222d47',
                  borderRadius: 14,
                  padding: '14px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  boxSizing: 'border-box',
                  width: '100%',
                }}
              >
                {/* Encabezado de la tarjeta */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: 10,
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontSize: '1rem',
                        fontWeight: 800,
                        color: '#f8fafc',
                        lineHeight: 1.25,
                      }}
                    >
                      {pr.nombre}
                    </div>
                    <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: 2 }}>
                      ID #{pr.id}
                    </div>
                  </div>
                  <span
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 800,
                      padding: '3px 8px',
                      borderRadius: 6,
                      background:
                        pr.estado !== 'Inactivo'
                          ? 'rgba(16, 185, 129, 0.15)'
                          : 'rgba(239, 68, 68, 0.15)',
                      color: pr.estado !== 'Inactivo' ? '#10b981' : '#f87171',
                      flexShrink: 0,
                    }}
                  >
                    {pr.estado || 'Activo'}
                  </span>
                </div>

                {/* Datos apilados verticalmente */}
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    fontSize: '0.84rem',
                    color: '#cbd5e1',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ color: '#94a3b8', minWidth: 70, fontWeight: 700 }}>🏢 RNC:</span>
                    <span style={{ color: '#f8fafc', fontWeight: 600 }}>{pr.rnc || '—'}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ color: '#94a3b8', minWidth: 70, fontWeight: 700 }}>
                      📞 Teléfono:
                    </span>
                    {pr.telefono ? (
                      <a
                        href={`tel:${pr.telefono}`}
                        style={{ color: '#38bdf8', fontWeight: 700, textDecoration: 'none' }}
                      >
                        {pr.telefono}
                      </a>
                    ) : (
                      <span>—</span>
                    )}
                  </div>
                  {pr.email && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ color: '#94a3b8', minWidth: 70, fontWeight: 700 }}>
                        ✉️ Email:
                      </span>
                      <span style={{ color: '#cbd5e1', wordBreak: 'break-all' }}>{pr.email}</span>
                    </div>
                  )}
                  {pr.direccion && (
                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6 }}>
                      <span style={{ color: '#94a3b8', minWidth: 70, fontWeight: 700 }}>
                        📍 Dirección:
                      </span>
                      <span style={{ color: '#94a3b8' }}>{pr.direccion}</span>
                    </div>
                  )}
                </div>

                {/* Botones de acción táctiles */}
                <div
                  style={{
                    display: 'flex',
                    gap: 8,
                    marginTop: 4,
                    paddingTop: 10,
                    borderTop: '1px solid rgba(255, 255, 255, 0.06)',
                  }}
                >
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
                    <Edit3 size={15} />
                    <span>Editar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setProvToDelete(pr)}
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
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* ── VISTA ESCRITORIO: TABLA COMPLETA ── */}
        <div
          className="proveedores-desktop-table"
          style={{
            background: '#121727',
            border: '1px solid #222d47',
            borderRadius: 14,
            overflow: 'hidden',
          }}
        >
          <div style={{ overflowX: 'auto' }}>
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                textAlign: 'left',
                fontSize: '0.88rem',
              }}
            >
              <thead>
                <tr
                  style={{
                    background: '#182035',
                    borderBottom: '1px solid #222d47',
                    color: '#94a3b8',
                    fontSize: '0.74rem',
                    textTransform: 'uppercase',
                  }}
                >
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
                    <td
                      colSpan={8}
                      style={{ padding: '40px 16px', textAlign: 'center', color: '#64748b' }}
                    >
                      No se encontraron proveedores. Haz clic en "+ Nuevo Proveedor" para agregar
                      uno.
                    </td>
                  </tr>
                ) : (
                  filtered.map((pr) => (
                    <tr key={pr.id} style={{ borderBottom: '1px solid #1a2238' }}>
                      <td style={{ padding: '12px 16px', color: '#64748b', fontWeight: 700 }}>
                        #{pr.id}
                      </td>
                      <td style={{ padding: '12px 16px', color: '#f8fafc', fontWeight: 800 }}>
                        {pr.nombre}
                      </td>
                      <td style={{ padding: '12px 16px', color: '#cbd5e1' }}>{pr.rnc || '—'}</td>
                      <td style={{ padding: '12px 16px', color: '#38bdf8' }}>
                        {pr.telefono ? (
                          <a
                            href={`tel:${pr.telefono}`}
                            style={{ color: '#38bdf8', textDecoration: 'none', fontWeight: 700 }}
                          >
                            {pr.telefono}
                          </a>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td style={{ padding: '12px 16px', color: '#cbd5e1' }}>{pr.email || '—'}</td>
                      <td
                        style={{
                          padding: '12px 16px',
                          color: '#94a3b8',
                          maxWidth: 180,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {pr.direccion || '—'}
                      </td>
                      <td style={{ padding: '12px 16px' }}>
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 800,
                            padding: '2px 8px',
                            borderRadius: 6,
                            background:
                              pr.estado !== 'Inactivo'
                                ? 'rgba(16, 185, 129, 0.15)'
                                : 'rgba(239, 68, 68, 0.15)',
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
                              padding: '5px 10px',
                              cursor: 'pointer',
                              fontSize: '0.78rem',
                              fontWeight: 700,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 4,
                            }}
                          >
                            <Edit3 size={13} />
                            <span>Editar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setProvToDelete(pr)}
                            title="Eliminar proveedor"
                            style={{
                              background: 'rgba(239, 68, 68, 0.12)',
                              border: '1px solid rgba(239, 68, 68, 0.3)',
                              color: '#f87171',
                              borderRadius: 6,
                              padding: '5px 8px',
                              cursor: 'pointer',
                              fontSize: '0.78rem',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Trash2 size={14} />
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

      {/* ══════════════════════════════════════════════════════════════════════
          MODAL CREAR / EDITAR PROVEEDOR (z-index 99999 garantizado)
          ══════════════════════════════════════════════════════════════════════ */}
      {modalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 99999,
            background: 'rgba(0, 0, 0, 0.8)',
            backdropFilter: 'blur(6px)',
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
              borderRadius: 18,
              maxWidth: 520,
              width: '100%',
              padding: 24,
              boxShadow: '0 25px 60px rgba(0,0,0,0.8)',
              boxSizing: 'border-box',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 18,
                paddingBottom: 12,
                borderBottom: '1px solid #1e293b',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: '1.5rem' }}>{editingProv ? '✏️' : '🚚'}</span>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#f8fafc' }}>
                    {editingProv ? 'Editar Proveedor' : 'Registrar Nuevo Proveedor'}
                  </h3>
                  <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                    {editingProv ? `Actualizando ID #${editingProv.id}` : 'Datos de contacto y facturación'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  setEditingProv(null);
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#94a3b8',
                  fontSize: '1.2rem',
                  cursor: 'pointer',
                  padding: 4,
                }}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '0.75rem',
                    fontWeight: 800,
                    color: '#cbd5e1',
                    marginBottom: 6,
                  }}
                >
                  NOMBRE DEL PROVEEDOR / EMPRESA *
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Ej. Distribuidora Corripio, Mercasid..."
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    background: '#1a2238',
                    border: '1px solid #2e3d5e',
                    borderRadius: 10,
                    padding: '10px 12px',
                    color: '#fff',
                    fontSize: '0.9rem',
                    fontWeight: 600,
                    outline: 'none',
                  }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label
                    style={{
                      display: 'block',
                      fontSize: '0.75rem',
                      fontWeight: 800,
                      color: '#cbd5e1',
                      marginBottom: 6,
                    }}
                  >
                    RNC / CÉDULA
                  </label>
                  <input
                    type="text"
                    value={rnc}
                    onChange={(e) => setRnc(e.target.value)}
                    placeholder="101-00000-1"
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      background: '#1a2238',
                      border: '1px solid #2e3d5e',
                      borderRadius: 10,
                      padding: '10px 12px',
                      color: '#fff',
                      fontSize: '0.9rem',
                      outline: 'none',
                    }}
                  />
                </div>

                <div>
                  <label
                    style={{
                      display: 'block',
                      fontSize: '0.75rem',
                      fontWeight: 800,
                      color: '#cbd5e1',
                      marginBottom: 6,
                    }}
                  >
                    TELÉFONO
                  </label>
                  <input
                    type="text"
                    value={telefono}
                    onChange={(e) => setTelefono(e.target.value)}
                    placeholder="809-555-0100"
                    style={{
                      width: '100%',
                      boxSizing: 'border-box',
                      background: '#1a2238',
                      border: '1px solid #2e3d5e',
                      borderRadius: 10,
                      padding: '10px 12px',
                      color: '#fff',
                      fontSize: '0.9rem',
                      outline: 'none',
                    }}
                  />
                </div>
              </div>

              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '0.75rem',
                    fontWeight: 800,
                    color: '#cbd5e1',
                    marginBottom: 6,
                  }}
                >
                  CORREO ELECTRÓNICO (EMAIL)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="ventas@proveedor.com"
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    background: '#1a2238',
                    border: '1px solid #2e3d5e',
                    borderRadius: 10,
                    padding: '10px 12px',
                    color: '#fff',
                    fontSize: '0.9rem',
                    outline: 'none',
                  }}
                />
              </div>

              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '0.75rem',
                    fontWeight: 800,
                    color: '#cbd5e1',
                    marginBottom: 6,
                  }}
                >
                  DIRECCIÓN FÍSICA / SUCURSAL
                </label>
                <input
                  type="text"
                  value={direccion}
                  onChange={(e) => setDireccion(e.target.value)}
                  placeholder="Av. Luperón #45, Santo Domingo"
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    background: '#1a2238',
                    border: '1px solid #2e3d5e',
                    borderRadius: 10,
                    padding: '10px 12px',
                    color: '#fff',
                    fontSize: '0.9rem',
                    outline: 'none',
                  }}
                />
              </div>

              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '0.75rem',
                    fontWeight: 800,
                    color: '#cbd5e1',
                    marginBottom: 6,
                  }}
                >
                  ESTADO OPERATIVO
                </label>
                <select
                  value={estado}
                  onChange={(e) => setEstado(e.target.value as 'Activo' | 'Inactivo')}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    background: '#1a2238',
                    border: '1px solid #2e3d5e',
                    borderRadius: 10,
                    padding: '10px 12px',
                    color: '#fff',
                    fontSize: '0.9rem',
                    fontWeight: 700,
                    outline: 'none',
                  }}
                >
                  <option value="Activo">🟢 Activo (Disponible para compras y pedidos)</option>
                  <option value="Inactivo">🔴 Inactivo (Pausado temporalmente)</option>
                </select>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: 10,
                  marginTop: 12,
                  paddingTop: 12,
                  borderTop: '1px solid #1e293b',
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setModalOpen(false);
                    setEditingProv(null);
                  }}
                  style={{
                    background: '#1a2238',
                    border: '1px solid #2e3d5e',
                    color: '#cbd5e1',
                    borderRadius: 10,
                    padding: '10px 18px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    fontSize: '0.88rem',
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
                    borderRadius: 10,
                    padding: '10px 22px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    fontSize: '0.88rem',
                    boxShadow: '0 4px 14px rgba(16, 185, 129, 0.35)',
                  }}
                >
                  {editingProv ? 'Guardar Cambios' : 'Registrar Proveedor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          MODAL IN-APP: CONFIRMAR ELIMINACIÓN (reemplazo de window.confirm)
          ══════════════════════════════════════════════════════════════════════ */}
      {provToDelete && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 99999,
            background: 'rgba(0, 0, 0, 0.8)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            style={{
              background: '#121727',
              border: '1px solid rgba(239, 68, 68, 0.5)',
              borderRadius: 18,
              maxWidth: 440,
              width: '100%',
              padding: 24,
              boxShadow: '0 25px 60px rgba(0,0,0,0.85)',
              boxSizing: 'border-box',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
              <div
                style={{
                  width: 46,
                  height: 46,
                  borderRadius: 14,
                  background: 'rgba(239, 68, 68, 0.15)',
                  color: '#ef4444',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '1.5rem',
                  flexShrink: 0,
                }}
              >
                <Trash2 size={24} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#f8fafc' }}>
                  ¿Eliminar Proveedor?
                </h3>
                <span style={{ fontSize: '0.78rem', color: '#f87171' }}>
                  Esta acción no se puede deshacer
                </span>
              </div>
            </div>

            <p style={{ fontSize: '0.88rem', color: '#cbd5e1', lineHeight: 1.5, margin: '0 0 20px 0' }}>
              ¿Estás seguro de que deseas eliminar a{' '}
              <strong style={{ color: '#fff' }}>"{provToDelete.nombre}"</strong>{' '}
              {provToDelete.rnc ? `(RNC: ${provToDelete.rnc})` : ''}?
            </p>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                onClick={() => setProvToDelete(null)}
                style={{
                  background: '#1a2238',
                  border: '1px solid #2e3d5e',
                  color: '#cbd5e1',
                  borderRadius: 10,
                  padding: '10px 18px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  fontSize: '0.88rem',
                }}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                style={{
                  background: '#ef4444',
                  border: 'none',
                  color: '#fff',
                  borderRadius: 10,
                  padding: '10px 20px',
                  fontWeight: 800,
                  cursor: 'pointer',
                  fontSize: '0.88rem',
                  boxShadow: '0 4px 14px rgba(239, 68, 68, 0.4)',
                }}
              >
                Sí, Eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
