import React, { useState, useMemo, useEffect } from 'react';
import {
  Tag,
  Plus,
  Save,
  Copy,
  Trash2,
  Search,
  Filter,
  X,
  Check,
  Layers,
  RotateCcw,
  Sparkles,
  Bookmark,
  FolderTree,
  Edit2,
  Building2,
  CheckCircle2,
  AlertCircle,
  ChevronDown
} from 'lucide-react';
import { ErpCategoriaConfig } from './ProductFormModal';

interface CategoriasManagerViewProps {
  categorias: ErpCategoriaConfig[];
  departamentos: string[];
  onSaveCategorias: (cats: ErpCategoriaConfig[]) => void;
  onSaveDepartamentos?: (deptos: string[]) => void;
  showToast: (titulo: string, msj?: string, tipo?: 'success' | 'error' | 'info' | 'warning') => void;
}

export const CategoriasManagerView: React.FC<CategoriasManagerViewProps> = ({
  categorias,
  departamentos: initialDeptos,
  onSaveCategorias,
  onSaveDepartamentos,
  showToast,
}) => {
  // Lista de categorías con estado de activa / inactiva
  const [list, setList] = useState<Array<ErpCategoriaConfig & { activa?: boolean }>>(() =>
    categorias.map((c) => ({
      ...c,
      activa: c.activa !== undefined ? c.activa : (c.estado !== 'Inactivo'),
    }))
  );

  // Lista mutable de departamentos
  const [deptos, setDeptos] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('mdr_departamentos_tsx');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return initialDeptos && initialDeptos.length > 0
      ? initialDeptos
      : ['Alimentos y Bebidas', 'Abarrotes y Colmado', 'Lácteos y Embutidos', 'Cuidado Personal', 'General'];
  });

  // Estados de Búsqueda y los 4 Filtros
  const [search, setSearch] = useState('');
  const [selectedDepto, setSelectedDepto] = useState('all');
  const [selectedCat, setSelectedCat] = useState('all');
  const [selectedMarca, setSelectedMarca] = useState('all');
  const [selectedSubcat, setSelectedSubcat] = useState('all');

  // Modales
  const [modalNewOpen, setModalNewOpen] = useState(false);
  const [modalDeptosOpen, setModalDeptosOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Formulario nueva categoría
  const [newNombre, setNewNombre] = useState('');
  const [newDepto, setNewDepto] = useState(deptos[0] || 'General');
  const [newSubcats, setNewSubcats] = useState('');
  const [newMarcas, setNewMarcas] = useState('');

  // Formulario departamentos (crear y renombrar)
  const [newDeptoInput, setNewDeptoInput] = useState('');
  const [editingDeptoOld, setEditingDeptoOld] = useState<string | null>(null);
  const [editingDeptoNew, setEditingDeptoNew] = useState('');

  // Estados para añadir subcategoría / marca inline en tarjeta
  const [addingSubcatForId, setAddingSubcatForId] = useState<string | number | null>(null);
  const [tempSubcatInput, setTempSubcatInput] = useState('');

  const [addingMarcaForId, setAddingMarcaForId] = useState<string | number | null>(null);
  const [tempMarcaInput, setTempMarcaInput] = useState('');

  // Sincronizar cambios de departamentos a localStorage y padre
  const persistDeptos = (newDeptosList: string[]) => {
    setDeptos(newDeptosList);
    try {
      localStorage.setItem('mdr_departamentos_tsx', JSON.stringify(newDeptosList));
    } catch {}
    if (onSaveDepartamentos) {
      onSaveDepartamentos(newDeptosList);
    }
  };

  // Crear nuevo departamento
  const handleCreateDepto = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newDeptoInput.trim();
    if (!cleanName) {
      showToast('Nombre requerido', 'Ingresa el nombre del departamento', 'warning');
      return;
    }
    const exists = deptos.some((d) => d.toLowerCase() === cleanName.toLowerCase());
    if (exists) {
      showToast('Ya existe', `El departamento "${cleanName}" ya está registrado`, 'warning');
      return;
    }
    const updated = [...deptos, cleanName];
    persistDeptos(updated);
    setNewDeptoInput('');
    showToast('Departamento creado', `"${cleanName}" añadido con éxito`, 'success');
  };

  // Renombrar departamento
  const handleRenameDepto = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDeptoOld) return;
    const cleanNew = editingDeptoNew.trim();
    if (!cleanNew) {
      showToast('Nombre requerido', 'El nombre no puede estar vacío', 'warning');
      return;
    }
    if (cleanNew.toLowerCase() === editingDeptoOld.toLowerCase()) {
      setEditingDeptoOld(null);
      return;
    }

    // Actualizar lista de departamentos
    const updatedDeptos = deptos.map((d) => (d === editingDeptoOld ? cleanNew : d));
    persistDeptos(updatedDeptos);

    // Actualizar todas las categorías que tenían este departamento
    const updatedCats = list.map((c) => {
      if (c.departamento === editingDeptoOld) {
        return { ...c, departamento: cleanNew };
      }
      return c;
    });
    setList(updatedCats);
    onSaveCategorias(updatedCats);
    try {
      localStorage.setItem('mdr_categorias_tsx', JSON.stringify(updatedCats));
    } catch {}

    setEditingDeptoOld(null);
    setEditingDeptoNew('');
    showToast('Departamento renombrado', `Cambiado a "${cleanNew}" y categorías actualizadas`, 'success');
  };

  // Eliminar departamento
  const handleDeleteDepto = (deptoName: string) => {
    if (deptos.length <= 1) {
      showToast('No permitido', 'Debe existir al menos un departamento', 'warning');
      return;
    }

    const countAssigned = list.filter((c) => c.departamento === deptoName).length;
    const confirmMsg =
      countAssigned > 0
        ? `¿Eliminar "${deptoName}"? Las ${countAssigned} categorías asignadas pasarán a "General".`
        : `¿Eliminar el departamento "${deptoName}"?`;

    if (window.confirm(confirmMsg)) {
      const updatedDeptos = deptos.filter((d) => d !== deptoName);
      if (!updatedDeptos.includes('General')) {
        updatedDeptos.push('General');
      }
      persistDeptos(updatedDeptos);

      // Reasignar categorías huérfanas
      const updatedCats = list.map((c) => {
        if (c.departamento === deptoName) {
          return { ...c, departamento: 'General' };
        }
        return c;
      });
      setList(updatedCats);
      onSaveCategorias(updatedCats);
      try {
        localStorage.setItem('mdr_categorias_tsx', JSON.stringify(updatedCats));
      } catch {}

      showToast('Departamento eliminado', `"${deptoName}" fue removido`, 'info');
    }
  };

  // Listas únicas para los 4 selects
  const allCategoriasNames = useMemo(() => {
    return Array.from(new Set(list.map((c) => c.nombre).filter(Boolean))).sort();
  }, [list]);

  const allMarcas = useMemo(() => {
    const setM = new Set<string>();
    list.forEach((c) => (c.marcas || []).forEach((m) => m && setM.add(m)));
    return Array.from(setM).sort();
  }, [list]);

  const allSubcats = useMemo(() => {
    const setS = new Set<string>();
    list.forEach((c) => (c.subcategorias || []).forEach((s) => s && setS.add(s)));
    return Array.from(setS).sort();
  }, [list]);

  // Totalizadores para KPIs
  const totalSubcatsCount = useMemo(() => {
    return list.reduce((acc, c) => acc + (c.subcategorias?.length || 0), 0);
  }, [list]);

  const totalMarcasCount = useMemo(() => {
    return list.reduce((acc, c) => acc + (c.marcas?.length || 0), 0);
  }, [list]);

  const activasCount = useMemo(() => {
    return list.filter((c) => c.activa !== false).length;
  }, [list]);

  // Filtrado combinado
  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return list.filter((c) => {
      if (selectedDepto !== 'all' && c.departamento !== selectedDepto) return false;
      if (selectedCat !== 'all' && c.nombre !== selectedCat) return false;
      if (selectedMarca !== 'all' && !(c.marcas || []).includes(selectedMarca)) return false;
      if (selectedSubcat !== 'all' && !(c.subcategorias || []).includes(selectedSubcat)) return false;

      if (!q) return true;
      const matchName = c.nombre.toLowerCase().includes(q);
      const matchDep = (c.departamento || '').toLowerCase().includes(q);
      const matchSub = (c.subcategorias || []).some((s) => s.toLowerCase().includes(q));
      const matchMar = (c.marcas || []).some((m) => m.toLowerCase().includes(q));
      return matchName || matchDep || matchSub || matchMar;
    });
  }, [list, search, selectedDepto, selectedCat, selectedMarca, selectedSubcat]);

  // Reset de todos los filtros
  const handleResetFilters = () => {
    setSearch('');
    setSelectedDepto('all');
    setSelectedCat('all');
    setSelectedMarca('all');
    setSelectedSubcat('all');
  };

  // Toggle Activa / Inactiva con guardado inmediato
  const handleToggleActiva = (id?: string | number) => {
    try { navigator.vibrate?.(15); } catch {}
    const updated = list.map((c) => {
      if (c.id === id) {
        const nextActive = !c.activa;
        return {
          ...c,
          activa: nextActive,
          estado: nextActive ? 'Activo' : 'Inactivo',
        };
      }
      return c;
    });
    setList(updated);
    onSaveCategorias(updated);
    try {
      localStorage.setItem('mdr_categorias_tsx', JSON.stringify(updated));
    } catch {}

    const target = updated.find((c) => c.id === id);
    if (target) {
      if (target.activa) {
        showToast('Categoría Activada', `"${target.nombre}" visible en POS`, 'success');
      } else {
        showToast('Categoría Desactivada', `"${target.nombre}" y sus productos se ocultaron del POS`, 'info');
      }
    }
  };

  // Modificar departamento de una categoría directamente
  const handleChangeCategoryDepto = (catId?: string | number, newDeptoVal?: string) => {
    if (!catId || !newDeptoVal) return;
    const updated = list.map((c) => (c.id === catId ? { ...c, departamento: newDeptoVal } : c));
    setList(updated);
    onSaveCategorias(updated);
    try {
      localStorage.setItem('mdr_categorias_tsx', JSON.stringify(updated));
    } catch {}
  };

  // Modificar nombre de una categoría directamente
  const handleRenameCategory = (catId?: string | number, newName?: string) => {
    if (!catId || !newName?.trim()) return;
    const updated = list.map((c) => (c.id === catId ? { ...c, nombre: newName.trim() } : c));
    setList(updated);
    onSaveCategorias(updated);
    try {
      localStorage.setItem('mdr_categorias_tsx', JSON.stringify(updated));
    } catch {}
  };

  // Eliminar subcategoría de una tarjeta
  const handleRemoveSubcat = (catId?: string | number, subcatIdx?: number) => {
    const updated = list.map((c) => {
      if (c.id === catId) {
        const subs = [...(c.subcategorias || [])];
        if (subcatIdx !== undefined) subs.splice(subcatIdx, 1);
        return { ...c, subcategorias: subs };
      }
      return c;
    });
    setList(updated);
    onSaveCategorias(updated);
    try {
      localStorage.setItem('mdr_categorias_tsx', JSON.stringify(updated));
    } catch {}
  };

  // Agregar subcategoría inline
  const handleAddSubcatInline = (catId?: string | number) => {
    const val = tempSubcatInput.trim();
    if (!val) {
      setAddingSubcatForId(null);
      return;
    }
    const updated = list.map((c) => {
      if (c.id === catId) {
        const subs = c.subcategorias || [];
        if (!subs.includes(val)) {
          return { ...c, subcategorias: [...subs, val] };
        }
      }
      return c;
    });
    setList(updated);
    onSaveCategorias(updated);
    try {
      localStorage.setItem('mdr_categorias_tsx', JSON.stringify(updated));
    } catch {}
    setTempSubcatInput('');
    setAddingSubcatForId(null);
  };

  // Eliminar marca de una tarjeta
  const handleRemoveMarca = (catId?: string | number, marcaIdx?: number) => {
    const updated = list.map((c) => {
      if (c.id === catId) {
        const marcas = [...(c.marcas || [])];
        if (marcaIdx !== undefined) marcas.splice(marcaIdx, 1);
        return { ...c, marcas };
      }
      return c;
    });
    setList(updated);
    onSaveCategorias(updated);
    try {
      localStorage.setItem('mdr_categorias_tsx', JSON.stringify(updated));
    } catch {}
  };

  // Agregar marca inline
  const handleAddMarcaInline = (catId?: string | number) => {
    const val = tempMarcaInput.trim();
    if (!val) {
      setAddingMarcaForId(null);
      return;
    }
    const updated = list.map((c) => {
      if (c.id === catId) {
        const marcas = c.marcas || [];
        if (!marcas.includes(val)) {
          return { ...c, marcas: [...marcas, val] };
        }
      }
      return c;
    });
    setList(updated);
    onSaveCategorias(updated);
    try {
      localStorage.setItem('mdr_categorias_tsx', JSON.stringify(updated));
    } catch {}
    setTempMarcaInput('');
    setAddingMarcaForId(null);
  };

  // Duplicar categoría
  const handleDuplicate = (cat: ErpCategoriaConfig) => {
    const duplicated: ErpCategoriaConfig & { activa?: boolean } = {
      ...cat,
      id: Date.now(),
      nombre: `${cat.nombre} (Copia)`,
      subcategorias: [...(cat.subcategorias || [])],
      marcas: [...(cat.marcas || [])],
      activa: true,
      estado: 'Activo',
    };
    const updated = [duplicated, ...list];
    setList(updated);
    onSaveCategorias(updated);
    try {
      localStorage.setItem('mdr_categorias_tsx', JSON.stringify(updated));
    } catch {}
    showToast('Categoría duplicada', `Se creó una copia de "${cat.nombre}"`, 'success');
  };

  // Eliminar categoría
  const handleDelete = (id?: string | number, nombre?: string) => {
    if (window.confirm(`¿Seguro que deseas eliminar la categoría "${nombre}"?`)) {
      const updated = list.filter((c) => c.id !== id);
      setList(updated);
      onSaveCategorias(updated);
      try {
        localStorage.setItem('mdr_categorias_tsx', JSON.stringify(updated));
      } catch {}
      showToast('Categoría eliminada', `"${nombre}" fue removida`, 'info');
    }
  };

  // Guardar Todo manual
  const handleSaveAll = () => {
    setIsSaving(true);
    try {
      navigator.vibrate?.(25);
      onSaveCategorias(list);
      persistDeptos(deptos);
      localStorage.setItem('mdr_categorias_tsx', JSON.stringify(list));
      showToast('Configuración guardada', 'Categorías y departamentos sincronizados con éxito', 'success');
    } catch {
      showToast('Error', 'No se pudieron guardar los datos', 'error');
    } finally {
      setTimeout(() => setIsSaving(false), 300);
    }
  };

  // Crear nueva categoría desde el modal
  const handleCreateNew = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNombre.trim()) {
      showToast('Campo requerido', 'Ingresa el nombre de la categoría', 'warning');
      return;
    }

    const subArr = newSubcats
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const marArr = newMarcas
      .split(',')
      .map((m) => m.trim())
      .filter(Boolean);

    const newCat: ErpCategoriaConfig & { activa?: boolean } = {
      id: Date.now(),
      nombre: newNombre.trim(),
      departamento: newDepto,
      subcategorias: subArr,
      marcas: marArr,
      activa: true,
      estado: 'Activo',
    };

    const updated = [newCat, ...list];
    setList(updated);
    onSaveCategorias(updated);
    try {
      localStorage.setItem('mdr_categorias_tsx', JSON.stringify(updated));
    } catch {}

    setNewNombre('');
    setNewSubcats('');
    setNewMarcas('');
    setModalNewOpen(false);
    showToast('Categoría creada', `"${newCat.nombre}" agregada a ${newCat.departamento}`, 'success');
  };

  return (
    <div
      style={{
        width: '100%',
        maxWidth: '100%',
        height: '100%',
        overflowY: 'auto',
        WebkitOverflowScrolling: 'touch',
        boxSizing: 'border-box',
        color: '#f8fafc',
        paddingBottom: 110,
      }}
    >
      {/* ══════════════════════════════════════════════════════════════════════
          TOPBAR SUPERIOR: Título, Botón Gestionar Deptos y Nueva Categoría
          ══════════════════════════════════════════════════════════════════════ */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
          padding: '16px 20px',
          background: 'linear-gradient(180deg, #121829 0%, #0c101d 100%)',
          borderBottom: '1px solid #1e293b',
          marginBottom: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 14px rgba(16, 185, 129, 0.35)',
            }}
          >
            <Tag size={24} color="#ffffff" strokeWidth={2.5} />
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 900, letterSpacing: '-0.02em', color: '#f8fafc' }}>
              Gestión de Categorías y Departamentos
            </h1>
            <p style={{ margin: 0, fontSize: '0.8rem', color: '#94a3b8' }}>
              Organiza la jerarquía de productos · Inactivar una categoría la oculta del POS
            </p>
          </div>
        </div>

        {/* Botones de Cabecera */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {/* Botón Gestión de Departamentos */}
          <button
            type="button"
            onClick={() => setModalDeptosOpen(true)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              background: '#182035',
              border: '1px solid #3b82f6',
              color: '#60a5fa',
              borderRadius: 10,
              padding: '10px 16px',
              fontSize: '0.86rem',
              fontWeight: 800,
              cursor: 'pointer',
              minHeight: 42,
            }}
          >
            <Building2 size={16} />
            <span>Departamentos ({deptos.length})</span>
          </button>

          {/* Botón Nueva Categoría */}
          <button
            type="button"
            onClick={() => setModalNewOpen(true)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
              border: 'none',
              color: '#ffffff',
              borderRadius: 10,
              padding: '10px 18px',
              fontSize: '0.86rem',
              fontWeight: 800,
              cursor: 'pointer',
              minHeight: 42,
              boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)',
            }}
          >
            <Plus size={18} strokeWidth={2.8} />
            <span>Nueva Categoría</span>
          </button>
        </div>
      </div>

      <div style={{ padding: '0 16px', maxWidth: 1440, margin: '0 auto' }}>
        {/* ══════════════════════════════════════════════════════════════════════
            3 TARJETAS DE ESTADÍSTICAS / KPIS
            ══════════════════════════════════════════════════════════════════════ */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: 12,
            marginBottom: 16,
          }}
        >
          {/* KPI 1: Categorías */}
          <div
            style={{
              background: '#101524',
              border: '1px solid #1e293b',
              borderRadius: 12,
              padding: '14px 16px',
              display: 'flex',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <div
              style={{
                width: 42,
                height: 42,
                borderRadius: 10,
                background: 'rgba(16, 185, 129, 0.15)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#10b981',
              }}
            >
              <Layers size={20} />
            </div>
            <div>
              <div style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 600 }}>Total Categorías</div>
              <div style={{ fontSize: '1.3rem', fontWeight: 900, color: '#f8fafc' }}>
                {list.length} <span style={{ fontSize: '0.75rem', color: '#10b981' }}>({activasCount} en POS)</span>
              </div>
            </div>
          </div>

          {/* KPI 2: Subcategorías */}
          <div
            style={{
              background: '#101524',
              border: '1px solid #1e293b',
              borderRadius: 12,
              padding: '14px 16px',
              display: 'flex',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <div
              style={{
                width: 42,
                height: 42,
                borderRadius: 10,
                background: 'rgba(56, 189, 248, 0.15)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#38bdf8',
              }}
            >
              <Bookmark size={20} />
            </div>
            <div>
              <div style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 600 }}>Total Subcategorías</div>
              <div style={{ fontSize: '1.3rem', fontWeight: 900, color: '#f8fafc' }}>
                {totalSubcatsCount}{' '}
                <span style={{ fontSize: '0.75rem', color: '#64748b' }}>({allSubcats.length} únicas)</span>
              </div>
            </div>
          </div>

          {/* KPI 3: Departamentos */}
          <div
            style={{
              background: '#101524',
              border: '1px solid #1e293b',
              borderRadius: 12,
              padding: '14px 16px',
              display: 'flex',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <div
              style={{
                width: 42,
                height: 42,
                borderRadius: 10,
                background: 'rgba(99, 102, 241, 0.15)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#818cf8',
              }}
            >
              <Building2 size={20} />
            </div>
            <div>
              <div style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 600 }}>Departamentos</div>
              <div style={{ fontSize: '1.3rem', fontWeight: 900, color: '#818cf8' }}>
                {deptos.length} <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>secciones</span>
              </div>
            </div>
          </div>
        </div>



        {/* ══════════════════════════════════════════════════════════════════════
            GRID DE TARJETAS DE CATEGORÍAS
            ══════════════════════════════════════════════════════════════════════ */}
        {filtered.length === 0 ? (
          <div
            style={{
              background: '#101524',
              border: '1px dashed #1e293b',
              borderRadius: 14,
              padding: '50px 20px',
              textAlign: 'center',
              color: '#94a3b8',
            }}
          >
            <Layers size={42} style={{ color: '#475569', marginBottom: 10 }} />
            <h3 style={{ margin: '0 0 6px', color: '#f8fafc' }}>No se encontraron categorías</h3>
            <p style={{ margin: '0 0 16px', fontSize: '0.85rem' }}>Prueba ajustando los filtros o crea una nueva categoría.</p>
            <button
              type="button"
              onClick={() => setModalNewOpen(true)}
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
              + Nueva Categoría
            </button>
          </div>
        ) : (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
              gap: 16,
            }}
          >
            {filtered.map((cat) => {
              const isCatActive = cat.activa !== false;
              const subcatsList = cat.subcategorias || [];
              const marcasList = cat.marcas || [];

              return (
                <div
                  key={cat.id || cat.nombre}
                  style={{
                    background: isCatActive
                      ? 'linear-gradient(180deg, #131b2e 0%, #0d1322 100%)'
                      : 'linear-gradient(180deg, #0e1422 0%, #0a0e18 100%)',
                    border: isCatActive ? '1px solid #1e293b' : '1px dashed #334155',
                    borderRadius: 16,
                    padding: '16px 18px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    opacity: isCatActive ? 1 : 0.65,
                    position: 'relative',
                    boxShadow: isCatActive ? '0 4px 20px -2px rgba(0, 0, 0, 0.35)' : 'none',
                    transition: 'border-color 0.2s, box-shadow 0.2s',
                  }}
                >
                  <div>
                    {/* ENCABEZADO: Selector de Departamento + Badge de Estado Activa */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                      {/* Departamento con Dropdown Estilizado en Modo Oscuro */}
                      <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', maxWidth: '65%' }}>
                        <Building2
                          size={12}
                          style={{
                            position: 'absolute',
                            left: 8,
                            color: '#38bdf8',
                            pointerEvents: 'none',
                            zIndex: 1,
                          }}
                        />
                        <select
                          value={cat.departamento || 'General'}
                          onChange={(e) => handleChangeCategoryDepto(cat.id, e.target.value)}
                          title="Cambiar departamento asignado"
                          style={{
                            WebkitAppearance: 'none',
                            MozAppearance: 'none',
                            appearance: 'none',
                            background: 'rgba(56, 189, 248, 0.08)',
                            border: '1px solid rgba(56, 189, 248, 0.25)',
                            borderRadius: 8,
                            color: '#38bdf8',
                            fontSize: '0.68rem',
                            fontWeight: 800,
                            letterSpacing: '0.04em',
                            padding: '4px 24px 4px 24px',
                            textTransform: 'uppercase',
                            cursor: 'pointer',
                            outline: 'none',
                            colorScheme: 'dark',
                            width: '100%',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                          }}
                        >
                          {deptos.map((d) => (
                            <option key={d} value={d} style={{ background: '#0a0d18', color: '#f8fafc' }}>
                              {d}
                            </option>
                          ))}
                        </select>
                        <ChevronDown
                          size={12}
                          style={{
                            position: 'absolute',
                            right: 7,
                            color: '#38bdf8',
                            pointerEvents: 'none',
                          }}
                        />
                      </div>

                      {/* Botón Switch de Estado Activa/Inactiva */}
                      <button
                        type="button"
                        onClick={() => handleToggleActiva(cat.id)}
                        title={isCatActive ? 'Categoría activa en POS (clic para ocultar)' : 'Categoría inactiva (clic para activar en POS)'}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                          background: isCatActive ? 'rgba(16, 185, 129, 0.12)' : 'rgba(100, 116, 139, 0.14)',
                          border: isCatActive ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid rgba(100, 116, 139, 0.25)',
                          borderRadius: 20,
                          padding: '3px 9px 3px 7px',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease',
                          flexShrink: 0,
                        }}
                      >
                        <span
                          style={{
                            width: 7,
                            height: 7,
                            borderRadius: '50%',
                            background: isCatActive ? '#10b981' : '#64748b',
                            boxShadow: isCatActive ? '0 0 6px #10b981' : 'none',
                          }}
                        />
                        <span
                          style={{
                            fontSize: '0.66rem',
                            fontWeight: 800,
                            color: isCatActive ? '#34d399' : '#94a3b8',
                            letterSpacing: '0.02em',
                            textTransform: 'uppercase',
                          }}
                        >
                          {isCatActive ? 'Activa' : 'Inactiva'}
                        </span>
                      </button>
                    </div>

                    {/* Fila Nombre de la Categoría con Ícono */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 12, marginBottom: 14 }}>
                      <div
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: 9,
                          background: isCatActive ? 'rgba(124, 92, 255, 0.12)' : 'rgba(100, 116, 139, 0.12)',
                          border: isCatActive ? '1px solid rgba(124, 92, 255, 0.25)' : '1px solid rgba(100, 116, 139, 0.2)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: isCatActive ? '#a78bfa' : '#64748b',
                          flexShrink: 0,
                        }}
                      >
                        <Tag size={16} />
                      </div>
                      <input
                        type="text"
                        defaultValue={cat.nombre}
                        onBlur={(e) => handleRenameCategory(cat.id, e.target.value)}
                        title="Haz clic para editar el nombre de la categoría"
                        style={{
                          flex: 1,
                          minWidth: 0,
                          background: 'transparent',
                          border: 'none',
                          borderBottom: '1px dashed transparent',
                          color: '#f8fafc',
                          fontSize: '1.05rem',
                          fontWeight: 800,
                          padding: '3px 4px',
                          outline: 'none',
                          fontFamily: 'inherit',
                          borderRadius: 4,
                          transition: 'all 0.15s ease',
                        }}
                        onFocus={(e) => {
                          e.target.style.background = 'rgba(255, 255, 255, 0.04)';
                          e.target.style.borderBottom = '1px dashed #7c5cff';
                        }}
                        onBlurCapture={(e) => {
                          e.target.style.background = 'transparent';
                          e.target.style.borderBottom = '1px dashed transparent';
                        }}
                      />
                    </div>

                    {/* SECCIÓN 1: SUBCATEGORÍAS */}
                    <div style={{ marginBottom: 12 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                          <span style={{ fontSize: '0.7rem', color: '#c084fc', fontWeight: 800, letterSpacing: '0.03em' }}>
                            SUBCATEGORÍAS
                          </span>
                          <span
                            style={{
                              fontSize: '0.65rem',
                              color: '#a855f7',
                              background: 'rgba(168, 85, 247, 0.12)',
                              padding: '1px 5px',
                              borderRadius: 10,
                              fontWeight: 700,
                            }}
                          >
                            {subcatsList.length}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setAddingSubcatForId(cat.id || null);
                            setTempSubcatInput('');
                          }}
                          style={{
                            background: 'rgba(192, 132, 252, 0.1)',
                            border: '1px solid rgba(192, 132, 252, 0.25)',
                            borderRadius: 6,
                            color: '#d8b4fe',
                            fontSize: '0.68rem',
                            fontWeight: 700,
                            padding: '2px 7px',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                          }}
                        >
                          <Plus size={11} />
                          <span>Añadir</span>
                        </button>
                      </div>

                      {/* Lista de subcategorías o placeholder sutil si está vacío */}
                      {subcatsList.length === 0 && addingSubcatForId !== cat.id ? (
                        <div
                          onClick={() => {
                            setAddingSubcatForId(cat.id || null);
                            setTempSubcatInput('');
                          }}
                          style={{
                            padding: '6px 10px',
                            borderRadius: 8,
                            border: '1px dashed rgba(148, 163, 184, 0.15)',
                            background: 'rgba(15, 23, 42, 0.3)',
                            color: '#64748b',
                            fontSize: '0.72rem',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 5,
                            cursor: 'pointer',
                            transition: 'all 0.15s ease',
                          }}
                        >
                          <Plus size={11} />
                          <span>Sin subcategorías · Clic para añadir</span>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                          {subcatsList.map((s, sIdx) => (
                            <span
                              key={sIdx}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                background: 'rgba(192, 132, 252, 0.1)',
                                color: '#e9d5ff',
                                border: '1px solid rgba(192, 132, 252, 0.22)',
                                borderRadius: 7,
                                padding: '2px 8px',
                                fontSize: '0.73rem',
                                fontWeight: 600,
                              }}
                            >
                              <span>{s}</span>
                              <button
                                type="button"
                                onClick={() => handleRemoveSubcat(cat.id, sIdx)}
                                title={`Eliminar ${s}`}
                                style={{
                                  background: 'transparent',
                                  border: 'none',
                                  color: '#c084fc',
                                  cursor: 'pointer',
                                  padding: 0,
                                  lineHeight: 1,
                                  display: 'flex',
                                  alignItems: 'center',
                                }}
                              >
                                <X size={11} />
                              </button>
                            </span>
                          ))}

                          {addingSubcatForId === cat.id && (
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <input
                                type="text"
                                autoFocus
                                placeholder="Nombre..."
                                value={tempSubcatInput}
                                onChange={(e) => setTempSubcatInput(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleAddSubcatInline(cat.id);
                                  if (e.key === 'Escape') setAddingSubcatForId(null);
                                }}
                                style={{
                                  width: 95,
                                  background: '#0a0d18',
                                  border: '1px solid #c084fc',
                                  borderRadius: 6,
                                  padding: '2px 6px',
                                  color: '#fff',
                                  fontSize: '0.75rem',
                                  outline: 'none',
                                }}
                              />
                              <button
                                type="button"
                                onClick={() => handleAddSubcatInline(cat.id)}
                                style={{
                                  background: '#c084fc',
                                  color: '#000',
                                  border: 'none',
                                  borderRadius: 5,
                                  padding: '2px 6px',
                                  fontSize: '0.7rem',
                                  fontWeight: 800,
                                  cursor: 'pointer',
                                }}
                              >
                                OK
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* SECCIÓN 2: MARCAS */}
                    <div style={{ marginBottom: 14 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                          <span style={{ fontSize: '0.7rem', color: '#fbbf24', fontWeight: 800, letterSpacing: '0.03em' }}>
                            MARCAS
                          </span>
                          <span
                            style={{
                              fontSize: '0.65rem',
                              color: '#d97706',
                              background: 'rgba(251, 191, 36, 0.12)',
                              padding: '1px 5px',
                              borderRadius: 10,
                              fontWeight: 700,
                            }}
                          >
                            {marcasList.length}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setAddingMarcaForId(cat.id || null);
                            setTempMarcaInput('');
                          }}
                          style={{
                            background: 'rgba(251, 191, 36, 0.1)',
                            border: '1px solid rgba(251, 191, 36, 0.25)',
                            borderRadius: 6,
                            color: '#fde68a',
                            fontSize: '0.68rem',
                            fontWeight: 700,
                            padding: '2px 7px',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                          }}
                        >
                          <Plus size={11} />
                          <span>Añadir</span>
                        </button>
                      </div>

                      {/* Lista de marcas o placeholder sutil si está vacío */}
                      {marcasList.length === 0 && addingMarcaForId !== cat.id ? (
                        <div
                          onClick={() => {
                            setAddingMarcaForId(cat.id || null);
                            setTempMarcaInput('');
                          }}
                          style={{
                            padding: '6px 10px',
                            borderRadius: 8,
                            border: '1px dashed rgba(148, 163, 184, 0.15)',
                            background: 'rgba(15, 23, 42, 0.3)',
                            color: '#64748b',
                            fontSize: '0.72rem',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 5,
                            cursor: 'pointer',
                            transition: 'all 0.15s ease',
                          }}
                        >
                          <Plus size={11} />
                          <span>Sin marcas · Clic para añadir</span>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                          {marcasList.map((m, mIdx) => (
                            <span
                              key={mIdx}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 4,
                                background: 'rgba(251, 191, 36, 0.1)',
                                color: '#fef3c7',
                                border: '1px solid rgba(251, 191, 36, 0.22)',
                                borderRadius: 7,
                                padding: '2px 8px',
                                fontSize: '0.73rem',
                                fontWeight: 600,
                              }}
                            >
                              <span>{m}</span>
                              <button
                                type="button"
                                onClick={() => handleRemoveMarca(cat.id, mIdx)}
                                title={`Eliminar ${m}`}
                                style={{
                                  background: 'transparent',
                                  border: 'none',
                                  color: '#fbbf24',
                                  cursor: 'pointer',
                                  padding: 0,
                                  lineHeight: 1,
                                  display: 'flex',
                                  alignItems: 'center',
                                }}
                              >
                                <X size={11} />
                              </button>
                            </span>
                          ))}

                          {addingMarcaForId === cat.id && (
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <input
                                type="text"
                                autoFocus
                                placeholder="Marca..."
                                value={tempMarcaInput}
                                onChange={(e) => setTempMarcaInput(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleAddMarcaInline(cat.id);
                                  if (e.key === 'Escape') setAddingMarcaForId(null);
                                }}
                                style={{
                                  width: 95,
                                  background: '#0a0d18',
                                  border: '1px solid #fbbf24',
                                  borderRadius: 6,
                                  padding: '2px 6px',
                                  color: '#fff',
                                  fontSize: '0.75rem',
                                  outline: 'none',
                                }}
                              />
                              <button
                                type="button"
                                onClick={() => handleAddMarcaInline(cat.id)}
                                style={{
                                  background: '#fbbf24',
                                  color: '#000',
                                  border: 'none',
                                  borderRadius: 5,
                                  padding: '2px 6px',
                                  fontSize: '0.7rem',
                                  fontWeight: 800,
                                  cursor: 'pointer',
                                }}
                              >
                                OK
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* PIE DE TARJETA: Acciones compactas y limpias */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      borderTop: '1px solid rgba(30, 41, 59, 0.7)',
                      paddingTop: 10,
                      marginTop: 4,
                    }}
                  >
                    <span style={{ fontSize: '0.68rem', color: '#64748b', fontWeight: 600 }}>
                      {subcatsList.length} sub · {marcasList.length} marcas
                    </span>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <button
                        type="button"
                        onClick={() => handleDuplicate(cat)}
                        title="Duplicar categoría"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          background: 'rgba(255, 255, 255, 0.04)',
                          border: '1px solid rgba(148, 163, 184, 0.15)',
                          color: '#cbd5e1',
                          borderRadius: 7,
                          padding: '4px 9px',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        <Copy size={12} />
                        <span>Duplicar</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDelete(cat.id, cat.nombre)}
                        title="Eliminar categoría"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          background: 'rgba(239, 68, 68, 0.08)',
                          border: '1px solid rgba(239, 68, 68, 0.2)',
                          color: '#f87171',
                          borderRadius: 7,
                          padding: '4px 9px',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        <Trash2 size={12} />
                        <span>Eliminar</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ══════════════════════════════════════════════════════════════════════
          MODAL: GESTIÓN DE DEPARTAMENTOS (Crear, Renombrar, Eliminar)
          ══════════════════════════════════════════════════════════════════════ */}
      {modalDeptosOpen && (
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
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              boxShadow: '0 20px 40px rgba(0,0,0,0.6)',
            }}
          >
            {/* Header del modal */}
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
                <Building2 size={20} color="#60a5fa" />
                <h3 style={{ margin: 0, color: '#f8fafc', fontSize: '1.05rem', fontWeight: 800 }}>
                  Gestión de Departamentos ({deptos.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalDeptosOpen(false)}
                style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ padding: 20, overflowY: 'auto' }}>
              {/* Formulario nuevo departamento */}
              <form onSubmit={handleCreateDepto} style={{ marginBottom: 20 }}>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#94a3b8', marginBottom: 6 }}>
                  + Crear Nuevo Departamento:
                </label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    type="text"
                    placeholder="Ej. Bebidas Alcohólicas, Farmacia, etc."
                    value={newDeptoInput}
                    onChange={(e) => setNewDeptoInput(e.target.value)}
                    style={{
                      flex: 1,
                      background: '#121727',
                      border: '1px solid #1e293b',
                      borderRadius: 8,
                      padding: '10px 14px',
                      color: '#fff',
                      fontSize: '0.88rem',
                      outline: 'none',
                    }}
                  />
                  <button
                    type="submit"
                    style={{
                      background: 'linear-gradient(135deg, #3b82f6, #2563eb)',
                      color: '#fff',
                      border: 'none',
                      borderRadius: 8,
                      padding: '10px 18px',
                      fontWeight: 800,
                      fontSize: '0.84rem',
                      cursor: 'pointer',
                    }}
                  >
                    Crear
                  </button>
                </div>
              </form>

              {/* Formulario para renombrar departamento si está activo */}
              {editingDeptoOld && (
                <form
                  onSubmit={handleRenameDepto}
                  style={{
                    background: '#182035',
                    border: '1px solid #3b82f6',
                    borderRadius: 10,
                    padding: 14,
                    marginBottom: 20,
                  }}
                >
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#60a5fa', marginBottom: 6 }}>
                    Renombrar "{editingDeptoOld}":
                  </label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      type="text"
                      autoFocus
                      value={editingDeptoNew}
                      onChange={(e) => setEditingDeptoNew(e.target.value)}
                      style={{
                        flex: 1,
                        background: '#0d1322',
                        border: '1px solid #3b82f6',
                        borderRadius: 8,
                        padding: '8px 12px',
                        color: '#fff',
                        fontSize: '0.88rem',
                        outline: 'none',
                      }}
                    />
                    <button
                      type="submit"
                      style={{
                        background: '#3b82f6',
                        color: '#fff',
                        border: 'none',
                        borderRadius: 8,
                        padding: '8px 14px',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      Guardar
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingDeptoOld(null)}
                      style={{
                        background: '#334155',
                        color: '#cbd5e1',
                        border: 'none',
                        borderRadius: 8,
                        padding: '8px 10px',
                        cursor: 'pointer',
                      }}
                    >
                      Cancelar
                    </button>
                  </div>
                </form>
              )}

              {/* Lista de departamentos existentes */}
              <div style={{ fontSize: '0.78rem', color: '#94a3b8', fontWeight: 800, marginBottom: 8 }}>
                Departamentos Actuales:
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {deptos.map((d) => {
                  const assignedCount = list.filter((c) => c.departamento === d).length;
                  return (
                    <div
                      key={d}
                      style={{
                        background: '#121727',
                        border: '1px solid #1e293b',
                        borderRadius: 10,
                        padding: '10px 14px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                      }}
                    >
                      <div>
                        <span style={{ fontWeight: 800, fontSize: '0.9rem', color: '#f8fafc' }}>{d}</span>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                          {assignedCount} {assignedCount === 1 ? 'categoría asignada' : 'categorías asignadas'}
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingDeptoOld(d);
                            setEditingDeptoNew(d);
                          }}
                          title="Renombrar este departamento"
                          style={{
                            background: '#182035',
                            border: '1px solid #2e3d5e',
                            color: '#cbd5e1',
                            borderRadius: 6,
                            padding: '6px 10px',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 4,
                            fontSize: '0.75rem',
                          }}
                        >
                          <Edit2 size={12} />
                          <span>Renombrar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteDepto(d)}
                          title="Eliminar este departamento"
                          style={{
                            background: 'rgba(239, 68, 68, 0.12)',
                            border: '1px solid rgba(239, 68, 68, 0.25)',
                            color: '#f87171',
                            borderRadius: 6,
                            padding: '6px 10px',
                            cursor: 'pointer',
                          }}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div style={{ padding: '14px 20px', borderTop: '1px solid #1e293b', display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setModalDeptosOpen(false)}
                style={{
                  background: '#10b981',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 8,
                  padding: '10px 18px',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Listo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          MODAL: NUEVA CATEGORÍA
          ══════════════════════════════════════════════════════════════════════ */}
      {modalNewOpen && (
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
              maxWidth: 500,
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
              <h3 style={{ margin: 0, color: '#f8fafc', fontSize: '1.05rem', fontWeight: 800 }}>
                Crear Nueva Categoría
              </h3>
              <button
                type="button"
                onClick={() => setModalNewOpen(false)}
                style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCreateNew} style={{ padding: 20 }}>
              {/* Nombre */}
              <div style={{ marginBottom: 14 }}>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#94a3b8', marginBottom: 6 }}>
                  Nombre de la Categoría:*
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej. Cervezas, Abarrotes, Snacks"
                  value={newNombre}
                  onChange={(e) => setNewNombre(e.target.value)}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    background: '#121727',
                    border: '1px solid #1e293b',
                    borderRadius: 8,
                    padding: '10px 14px',
                    color: '#fff',
                    fontSize: '0.9rem',
                    outline: 'none',
                  }}
                />
              </div>

              {/* Departamento Asignado */}
              <div style={{ marginBottom: 14 }}>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#94a3b8', marginBottom: 6 }}>
                  Departamento / Sección:*
                </label>
                <select
                  value={newDepto}
                  onChange={(e) => setNewDepto(e.target.value)}
                  style={{
                    width: '100%',
                    background: '#121727',
                    border: '1px solid #1e293b',
                    borderRadius: 8,
                    padding: '10px 14px',
                    color: '#38bdf8',
                    fontSize: '0.9rem',
                    fontWeight: 700,
                    outline: 'none',
                  }}
                >
                  {deptos.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              {/* Subcategorías iniciales */}
              <div style={{ marginBottom: 14 }}>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#94a3b8', marginBottom: 6 }}>
                  Subcategorías (separadas por coma):
                </label>
                <input
                  type="text"
                  placeholder="Ej. Grande, Mediana, Pequeña"
                  value={newSubcats}
                  onChange={(e) => setNewSubcats(e.target.value)}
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

              {/* Marcas iniciales */}
              <div style={{ marginBottom: 20 }}>
                <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 800, color: '#94a3b8', marginBottom: 6 }}>
                  Marcas (separadas por coma):
                </label>
                <input
                  type="text"
                  placeholder="Ej. Presidente, Bohemia, Corona"
                  value={newMarcas}
                  onChange={(e) => setNewMarcas(e.target.value)}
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

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button
                  type="button"
                  onClick={() => setModalNewOpen(false)}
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
                  Crear Categoría
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          FOOTER FIJO NATIVO: Botón "Guardar Todo"
          ══════════════════════════════════════════════════════════════════════ */}
      <div
        className="erp-native-bottom-bar"
        style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          background: 'rgba(10, 13, 24, 0.96)',
          backdropFilter: 'blur(12px)',
          WebkitBackdropFilter: 'blur(12px)',
          borderTop: '1px solid #1e293b',
          padding: '10px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          zIndex: 40,
          boxSizing: 'border-box',
        }}
      >
        <div
          style={{
            fontSize: '0.8rem',
            color: '#94a3b8',
            minWidth: 0,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          <span style={{ color: '#e2e8f0', fontWeight: 600 }}>{list.length}</span> categorías ·{' '}
          <span style={{ color: '#34d399', fontWeight: 600 }}>{activasCount}</span> activas en el POS
        </div>
        <button
          type="button"
          onClick={handleSaveAll}
          disabled={isSaving}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
            border: 'none',
            color: '#fff',
            borderRadius: 12,
            padding: '10px 18px',
            fontSize: '0.88rem',
            fontWeight: 800,
            cursor: isSaving ? 'not-allowed' : 'pointer',
            opacity: isSaving ? 0.75 : 1,
            boxShadow: '0 4px 14px rgba(16, 185, 129, 0.35)',
            whiteSpace: 'nowrap',
            flexShrink: 0,
            minHeight: 44,
          }}
        >
          <Save size={18} style={{ flexShrink: 0 }} />
          <span style={{ whiteSpace: 'nowrap' }}>{isSaving ? 'Guardando...' : 'Guardar Todo'}</span>
        </button>
      </div>
    </div>
  );
};
