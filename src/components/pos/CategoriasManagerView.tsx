import React, { useState, useMemo, useEffect } from 'react';
import {
  Tag,
  Plus,
  Save,
  Copy,
  Trash2,
  Search,
  X,
  Check,
  Layers,
  Bookmark,
  Building2,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  MoreVertical,
  Edit2,
  FolderPlus,
  GripVertical,
  MoveRight,
  CheckCircle2,
  AlertCircle,
  RefreshCw
} from 'lucide-react';
import { ErpCategoriaConfig, ErpProducto } from './ProductFormModal';

interface CategoriasManagerViewProps {
  categorias: ErpCategoriaConfig[];
  departamentos: string[];
  products?: ErpProducto[];
  onSaveCategorias: (cats: ErpCategoriaConfig[]) => void;
  onSaveDepartamentos?: (deptos: string[]) => void;
  showToast: (titulo: string, msj?: string, tipo?: 'success' | 'error' | 'info' | 'warning') => void;
}

// Fallback solo si no existe absolutamente ningún producto ni categoría en la app
const DEFAULT_CATEGORIAS_EJEMPLO: Array<ErpCategoriaConfig & { activa?: boolean }> = [
  {
    id: 'cat-1',
    nombre: 'Ace, Jabon, Cloro, Aromatizante',
    departamento: 'DETERGENTE',
    subcategorias: ['Grande', 'Mediano', 'Pequeño'],
    marcas: ['Brillante', 'Hispano', 'Macier'],
    activa: true,
    estado: 'Activo',
  },
  {
    id: 'cat-2',
    nombre: 'Batidos',
    departamento: 'ALIMENTOS Y BEBIDAS',
    subcategorias: ['Frutas Naturales', 'Con Leche'],
    marcas: ['MDRPost', 'Natural'],
    activa: true,
    estado: 'Activo',
  },
  {
    id: 'cat-3',
    nombre: 'Comidas',
    departamento: 'ALIMENTOS Y BEBIDAS',
    subcategorias: ['Hamburguesas', 'Hot Dogs', 'Combos'],
    marcas: ['MDRPost', 'Artesanal'],
    activa: true,
    estado: 'Activo',
  },
  {
    id: 'cat-4',
    nombre: 'Bebidas',
    departamento: 'ALIMENTOS Y BEBIDAS',
    subcategorias: ['Jugos y Néctares', 'Refrescos', 'Agua'],
    marcas: ['Petit', 'Country Club', 'Presidente'],
    activa: true,
    estado: 'Activo',
  },
  {
    id: 'cat-5',
    nombre: 'Granos y Cereales',
    departamento: 'ABARROTES Y COLMADOS',
    subcategorias: ['Arroz', 'Habichuelas', 'Azúcar'],
    marcas: [],
    activa: true,
    estado: 'Activo',
  },
  {
    id: 'cat-6',
    nombre: 'Aceites y Grasas',
    departamento: 'ABARROTES Y COLMADOS',
    subcategorias: ['Aceite Vegetal', 'Margarina', 'Mantequilla'],
    marcas: [],
    activa: true,
    estado: 'Activo',
  },
  {
    id: 'cat-7',
    nombre: 'Lácteos',
    departamento: 'LÁCTEOS Y EMBUTIDOS',
    subcategorias: ['Leche', 'Quesos', 'Huevos'],
    marcas: ['Chuleta', 'Salami'],
    activa: true,
    estado: 'Activo',
  },
];

const DEFAULT_DEPTOS_EJEMPLO = [
  'ALIMENTOS Y BEBIDAS',
  'ABARROTES Y COLMADOS',
  'LÁCTEOS Y EMBUTIDOS',
  'DETERGENTE',
  'CUIDADO PERSONAL',
  'GENERAL',
];

/**
 * Unifica e integra la información REAL de categorías, departamentos, subcategorías y marcas
 * extrayéndola directamente de:
 * 1) Las props que pasa el POS (categorias, departamentos, products)
 * 2) El almacenamiento local de productos (mdr_pos_real_products, mdr_pos_demo_products, etc.)
 * 3) El almacenamiento de categorías de la app (mdr_categorias_tsx, mdr_departamentos_tsx)
 */
function getUnifiedCategoriesAndDeptos(
  propCategorias: ErpCategoriaConfig[],
  propDepartamentos: string[],
  propProducts?: ErpProducto[]
): {
  unifiedCats: Array<ErpCategoriaConfig & { activa?: boolean }>;
  unifiedDeptos: string[];
} {
  // 1. Recopilar todos los productos disponibles en el sistema en O(N)
  const allProds: ErpProducto[] = [];
  const seenProdKeys = new Set<string>();
  const pushUniqueProd = (p: ErpProducto) => {
    if (!p) return;
    const key = `${p.id ?? ''}::${(p.nombre || '').trim().toLowerCase()}`;
    if (seenProdKeys.has(key)) return;
    seenProdKeys.add(key);
    allProds.push(p);
  };

  if (Array.isArray(propProducts) && propProducts.length > 0) {
    for (let i = 0; i < propProducts.length; i++) {
      pushUniqueProd(propProducts[i]);
    }
  } else {
    try {
      const rawReal = localStorage.getItem('mdr_pos_real_products');
      if (rawReal) {
        const parsed = JSON.parse(rawReal);
        if (Array.isArray(parsed)) {
          for (let i = 0; i < parsed.length; i++) pushUniqueProd(parsed[i]);
        }
      }
    } catch {}
    try {
      const rawDemo = localStorage.getItem('mdr_pos_demo_products');
      if (rawDemo) {
        const parsed = JSON.parse(rawDemo);
        if (Array.isArray(parsed)) {
          for (let i = 0; i < parsed.length; i++) pushUniqueProd(parsed[i]);
        }
      }
    } catch {}
  }

  // 2. Unificar Departamentos (usando Map con clave lowercase para deduplicar limpiamente)
  const deptosMap = new Map<string, string>();

  const addDepto = (d?: string) => {
    if (!d) return;
    const clean = d.trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (!deptosMap.has(key)) {
      deptosMap.set(key, clean.toUpperCase());
    }
  };

  // Departamentos por props
  if (Array.isArray(propDepartamentos)) {
    propDepartamentos.forEach(addDepto);
  }
  // Departamentos guardados en localStorage
  try {
    const rawDeptos = localStorage.getItem('mdr_departamentos_tsx');
    if (rawDeptos) {
      const parsed = JSON.parse(rawDeptos);
      if (Array.isArray(parsed)) parsed.forEach(addDepto);
    }
  } catch {}

  // Departamentos descubiertos en los productos reales
  allProds.forEach((p) => addDepto(p.departamento));

  // 3. Unificar Categorías
  const catsMap = new Map<string, ErpCategoriaConfig & { activa?: boolean }>();

  // Cargar categorías existentes (props y localStorage)
  const rawSourceCats: ErpCategoriaConfig[] = [];
  const seenCatNames = new Set<string>();
  if (Array.isArray(propCategorias)) {
    propCategorias.forEach((c) => {
      const key = (c.nombre || '').toLowerCase();
      if (key && !seenCatNames.has(key)) {
        seenCatNames.add(key);
        rawSourceCats.push(c);
      }
    });
  }
  try {
    const rawSaved = localStorage.getItem('mdr_categorias_tsx');
    if (rawSaved) {
      const parsed = JSON.parse(rawSaved);
      if (Array.isArray(parsed)) {
        parsed.forEach((c) => {
          const key = (c.nombre || '').toLowerCase();
          if (key && !seenCatNames.has(key)) {
            seenCatNames.add(key);
            rawSourceCats.push(c);
          }
        });
      }
    }
  } catch {}

  rawSourceCats.forEach((c) => {
    if (!c.nombre) return;
    const key = c.nombre.trim().toLowerCase();
    const depto = (c.departamento || 'GENERAL').trim();
    addDepto(depto);
    catsMap.set(key, {
      ...c,
      nombre: c.nombre.trim(),
      departamento: depto.toUpperCase(),
      subcategorias: Array.from(new Set((c.subcategorias || []).filter(Boolean))),
      marcas: Array.from(new Set((c.marcas || []).filter(Boolean))),
      activa: c.activa !== undefined ? c.activa : c.estado !== 'Inactivo',
      estado: c.estado || 'Activo',
    });
  });

  // Extraer e integrar categorías, subcategorías y marcas desde los productos reales (usando Sets auxiliares O(1))
  const subSetByCat = new Map<string, Set<string>>();
  const marcaSetByCat = new Map<string, Set<string>>();
  catsMap.forEach((cat, key) => {
    subSetByCat.set(key, new Set((cat.subcategorias || []).map((s) => s.toLowerCase())));
    marcaSetByCat.set(key, new Set((cat.marcas || []).map((m) => m.toLowerCase())));
  });

  allProds.forEach((p) => {
    const catName = (p.categoria || '').trim();
    if (!catName) return;
    const catKey = catName.toLowerCase();
    const pDepto = (p.departamento || 'GENERAL').trim().toUpperCase();
    addDepto(pDepto);

    const subTrim = (p.subcategoria || '').trim();
    const marcaTrim = (p.marca || '').trim();

    const existing = catsMap.get(catKey);
    if (existing) {
      if (pDepto && (!existing.departamento || existing.departamento.toUpperCase() === 'GENERAL')) {
        existing.departamento = pDepto;
      }
      if (subTrim) {
        const subSet = subSetByCat.get(catKey)!;
        const subLow = subTrim.toLowerCase();
        if (!subSet.has(subLow)) {
          subSet.add(subLow);
          existing.subcategorias = [...(existing.subcategorias || []), subTrim];
        }
      }
      if (marcaTrim) {
        const marcaSet = marcaSetByCat.get(catKey)!;
        const marcaLow = marcaTrim.toLowerCase();
        if (!marcaSet.has(marcaLow)) {
          marcaSet.add(marcaLow);
          existing.marcas = [...(existing.marcas || []), marcaTrim];
        }
      }
    } else {
      catsMap.set(catKey, {
        id: `cat-real-${catKey.replace(/\s+/g, '-')}`,
        nombre: catName,
        departamento: pDepto || 'GENERAL',
        subcategorias: subTrim ? [subTrim] : [],
        marcas: marcaTrim ? [marcaTrim] : [],
        activa: true,
        estado: 'Activo',
      });
      subSetByCat.set(catKey, new Set(subTrim ? [subTrim.toLowerCase()] : []));
      marcaSetByCat.set(catKey, new Set(marcaTrim ? [marcaTrim.toLowerCase()] : []));
    }
  });

  // Si no hay categorías en absoluto (base de datos vacía sin productos), aplicar catálogo inicial
  if (catsMap.size === 0) {
    DEFAULT_CATEGORIAS_EJEMPLO.forEach((c) => {
      addDepto(c.departamento);
      catsMap.set(c.nombre.toLowerCase(), { ...c, departamento: c.departamento?.toUpperCase() });
    });
  }

  // Asegurar departamentos por defecto si aún estuviera vacío
  if (deptosMap.size === 0) {
    DEFAULT_DEPTOS_EJEMPLO.forEach(addDepto);
  }

  return {
    unifiedCats: Array.from(catsMap.values()),
    unifiedDeptos: Array.from(deptosMap.values()),
  };
}

export const CategoriasManagerView: React.FC<CategoriasManagerViewProps> = ({
  categorias,
  departamentos: initialDeptos,
  products,
  onSaveCategorias,
  onSaveDepartamentos,
  showToast,
}) => {
  // Inicialización inteligente con unificación de productos reales
  const initialUnified = useMemo(() => {
    return getUnifiedCategoriesAndDeptos(categorias, initialDeptos, products);
  }, []);

  // Lista de categorías con estado activa/inactiva
  const [list, setList] = useState<Array<ErpCategoriaConfig & { activa?: boolean }>>(initialUnified.unifiedCats);

  // Lista mutable de departamentos
  const [deptos, setDeptos] = useState<string[]>(initialUnified.unifiedDeptos);

  // Estado de cambios pendientes sin guardar
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  // Sincronizar automáticamente cuando cambien las props (por ejemplo al cargar productos reales de Supabase o crear productos)
  useEffect(() => {
    if (!hasUnsavedChanges) {
      const fresh = getUnifiedCategoriesAndDeptos(categorias, initialDeptos, products);
      setList(fresh.unifiedCats);
      setDeptos(fresh.unifiedDeptos);
    }
  }, [categorias, initialDeptos, products, hasUnsavedChanges]);

  // Estados de barra de herramientas (Búsqueda y Filtro por estado)
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'activa' | 'inactiva'>('all');

  // Estado de secciones colapsadas por departamento { [deptoName]: boolean }
  const [collapsedDeptos, setCollapsedDeptos] = useState<Record<string, boolean>>({});

  // Modales
  const [modalNewOpen, setModalNewOpen] = useState(false);
  const [modalDeptosOpen, setModalDeptosOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Formulario nueva categoría
  const [newNombre, setNewNombre] = useState('');
  const [newDepto, setNewDepto] = useState(deptos[0] || 'GENERAL');
  const [newSubcats, setNewSubcats] = useState('');
  const [newMarcas, setNewMarcas] = useState('');

  // Formulario departamentos (crear y renombrar)
  const [newDeptoInput, setNewDeptoInput] = useState('');
  const [editingDeptoOld, setEditingDeptoOld] = useState<string | null>(null);
  const [editingDeptoNew, setEditingDeptoNew] = useState('');

  // Menú contextual "⋯" en tarjeta
  const [openMenuCatId, setOpenMenuCatId] = useState<string | number | null>(null);

  // Edición inline de chips: añadir subcat o marca
  const [addingSubcatForId, setAddingSubcatForId] = useState<string | number | null>(null);
  const [tempSubcatInput, setTempSubcatInput] = useState('');
  const [addingMarcaForId, setAddingMarcaForId] = useState<string | number | null>(null);
  const [tempMarcaInput, setTempMarcaInput] = useState('');

  // Expansión de chips (+N más)
  const [expandedSubcats, setExpandedSubcats] = useState<Record<string, boolean>>({});
  const [expandedMarcas, setExpandedMarcas] = useState<Record<string, boolean>>({});

  // Estado para el modal personalizado de confirmación (reemplaza los window.confirm nativos)
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    detail?: string;
    confirmLabel: string;
    cancelLabel?: string;
    danger?: boolean;
    onConfirm: () => void;
  } | null>(null);

  // Drag and Drop entre departamentos
  const [draggedCatId, setDraggedCatId] = useState<string | number | null>(null);
  const [dragOverDepto, setDragOverDepto] = useState<string | null>(null);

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

  // Forzar sincronización manual directa con los productos reales del POS
  const handleSyncWithProducts = () => {
    const fresh = getUnifiedCategoriesAndDeptos(categorias, deptos, products);
    setList(fresh.unifiedCats);
    setDeptos(fresh.unifiedDeptos);
    persistDeptos(fresh.unifiedDeptos);
    onSaveCategorias(fresh.unifiedCats);
    try {
      localStorage.setItem('mdr_categorias_tsx', JSON.stringify(fresh.unifiedCats));
      localStorage.setItem('mdr_departamentos_tsx', JSON.stringify(fresh.unifiedDeptos));
      window.dispatchEvent(new CustomEvent('colmapp_categorias_updated'));
      window.dispatchEvent(new CustomEvent('mdr_categorias_updated'));
    } catch {}
    setHasUnsavedChanges(false);
    showToast('Sincronizado', 'Categorías y departamentos sincronizados con los productos reales del POS', 'success');
  };

  // Crear nuevo departamento
  const handleCreateDepto = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newDeptoInput.trim().toUpperCase();
    if (!cleanName) {
      showToast('Nombre requerido', 'Ingresa el nombre del departamento', 'warning');
      return;
    }
    const exists = deptos.some((d) => d.toUpperCase() === cleanName);
    if (exists) {
      showToast('Ya existe', `El departamento "${cleanName}" ya está registrado`, 'warning');
      return;
    }
    const updated = [...deptos, cleanName];
    persistDeptos(updated);
    setHasUnsavedChanges(true);
    setNewDeptoInput('');
    showToast('Departamento creado', `"${cleanName}" añadido con éxito`, 'success');
  };

  // Renombrar departamento
  const handleRenameDepto = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDeptoOld) return;
    const cleanNew = editingDeptoNew.trim().toUpperCase();
    if (!cleanNew) {
      showToast('Nombre requerido', 'El nombre no puede estar vacío', 'warning');
      return;
    }
    if (cleanNew === editingDeptoOld.toUpperCase()) {
      setEditingDeptoOld(null);
      return;
    }

    const updatedDeptos = deptos.map((d) => (d.toUpperCase() === editingDeptoOld.toUpperCase() ? cleanNew : d));
    persistDeptos(updatedDeptos);

    const updatedCats = list.map((c) => {
      if ((c.departamento || '').toUpperCase() === editingDeptoOld.toUpperCase()) {
        return { ...c, departamento: cleanNew };
      }
      return c;
    });
    setList(updatedCats);
    setHasUnsavedChanges(true);

    setEditingDeptoOld(null);
    setEditingDeptoNew('');
    showToast('Departamento renombrado', `Cambiado a "${cleanNew}" y categorías actualizadas`, 'success');
  };

  // Eliminar departamento con modal personalizado
  const handleDeleteDepto = (deptoName: string) => {
    if (deptos.length <= 1) {
      showToast('No permitido', 'Debe existir al menos un departamento', 'warning');
      return;
    }

    const countAssigned = list.filter((c) => (c.departamento || '').toUpperCase() === deptoName.toUpperCase()).length;
    const detailMsg =
      countAssigned > 0
        ? `Las ${countAssigned} categorías que están asignadas a este departamento pasarán automáticamente a "GENERAL".`
        : 'Esta acción no se puede deshacer.';

    setConfirmDialog({
      isOpen: true,
      title: '¿Eliminar departamento?',
      message: `¿Deseas eliminar el departamento "${deptoName}"?`,
      detail: detailMsg,
      confirmLabel: 'Eliminar departamento',
      cancelLabel: 'Cancelar',
      danger: true,
      onConfirm: () => {
        const updatedDeptos = deptos.filter((d) => d.toUpperCase() !== deptoName.toUpperCase());
        if (!updatedDeptos.some((d) => d.toUpperCase() === 'GENERAL')) {
          updatedDeptos.push('GENERAL');
        }
        persistDeptos(updatedDeptos);

        const updatedCats = list.map((c) => {
          if ((c.departamento || '').toUpperCase() === deptoName.toUpperCase()) {
            return { ...c, departamento: 'GENERAL' };
          }
          return c;
        });
        setList(updatedCats);
        setHasUnsavedChanges(true);
        setConfirmDialog(null);
        showToast('Departamento eliminado', `"${deptoName}" fue removido`, 'info');
      },
    });
  };

  // Totalizadores para KPIs
  const totalSubcatsCount = useMemo(() => {
    return list.reduce((acc, c) => acc + (c.subcategorias?.length || 0), 0);
  }, [list]);

  const uniqueSubcatsCount = useMemo(() => {
    const s = new Set<string>();
    list.forEach((c) => (c.subcategorias || []).forEach((item) => item && s.add(item.toLowerCase().trim())));
    return s.size;
  }, [list]);

  const activasCount = useMemo(() => {
    return list.filter((c) => c.activa !== false).length;
  }, [list]);

  // Filtrado de categorías por texto y estado
  const filteredList = useMemo(() => {
    const q = search.toLowerCase().trim();
    return list.filter((c) => {
      if (statusFilter === 'activa' && c.activa === false) return false;
      if (statusFilter === 'inactiva' && c.activa !== false) return false;

      if (!q) return true;
      const matchName = (c.nombre || '').toLowerCase().includes(q);
      const matchDepto = (c.departamento || '').toLowerCase().includes(q);
      const matchSub = (c.subcategorias || []).some((s) => s.toLowerCase().includes(q));
      const matchMarca = (c.marcas || []).some((m) => m.toLowerCase().includes(q));
      return matchName || matchDepto || matchSub || matchMarca;
    });
  }, [list, search, statusFilter]);

  // Agrupación de categorías por departamento con coincidencia insensible a mayúsculas
  const categoriesByDepto = useMemo(() => {
    const map = new Map<string, Array<ErpCategoriaConfig & { activa?: boolean }>>();

    // Inicializar departamentos
    deptos.forEach((d) => map.set(d.trim().toUpperCase(), []));

    // Distribuir categorías filtradas
    filteredList.forEach((cat) => {
      const depKey = (cat.departamento || 'GENERAL').trim().toUpperCase();
      if (!map.has(depKey)) {
        map.set(depKey, []);
      }
      map.get(depKey)!.push(cat);
    });

    return map;
  }, [deptos, filteredList]);

  // Colapsar / Expandir todos los departamentos
  const areAllCollapsed = useMemo(() => {
    if (deptos.length === 0) return false;
    return deptos.every((d) => !!collapsedDeptos[d.trim().toUpperCase()]);
  }, [deptos, collapsedDeptos]);

  const handleToggleCollapseAll = () => {
    const nextState = !areAllCollapsed;
    const newCollapsed: Record<string, boolean> = {};
    deptos.forEach((d) => {
      newCollapsed[d.trim().toUpperCase()] = nextState;
    });
    setCollapsedDeptos(newCollapsed);
  };

  const handleToggleDepto = (deptoName: string) => {
    const key = deptoName.trim().toUpperCase();
    setCollapsedDeptos((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  // Toggle Activa / Inactiva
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
    setHasUnsavedChanges(true);

    const target = updated.find((c) => c.id === id);
    if (target) {
      if (target.activa) {
        showToast('Categoría Activada', `"${target.nombre}" visible en POS`, 'success');
      } else {
        showToast('Categoría Desactivada', `"${target.nombre}" oculta del POS`, 'info');
      }
    }
  };

  // Reasignar departamento (Mover de departamento)
  const handleMoveCategoryDepto = (catId?: string | number, targetDepto?: string) => {
    if (!catId || !targetDepto) return;
    const updated = list.map((c) => (c.id === catId ? { ...c, departamento: targetDepto.toUpperCase() } : c));
    setList(updated);
    setHasUnsavedChanges(true);
    setOpenMenuCatId(null);

    const catObj = updated.find((c) => c.id === catId);
    showToast('Categoría movida', `"${catObj?.nombre}" ahora está en ${targetDepto}`, 'success');
  };

  // Renombrar categoría inline
  const handleRenameCategory = (catId?: string | number, newName?: string) => {
    if (!catId || !newName?.trim()) return;
    const clean = newName.trim();
    const updated = list.map((c) => (c.id === catId ? { ...c, nombre: clean } : c));
    setList(updated);
    setHasUnsavedChanges(true);
  };

  // Eliminar subcategoría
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
    setHasUnsavedChanges(true);
  };

  // Añadir subcategoría inline
  const handleAddSubcatInline = (catId?: string | number) => {
    const val = tempSubcatInput.trim();
    if (!val) {
      setAddingSubcatForId(null);
      return;
    }
    const updated = list.map((c) => {
      if (c.id === catId) {
        const subs = c.subcategorias || [];
        if (!subs.some((s) => s.toLowerCase() === val.toLowerCase())) {
          return { ...c, subcategorias: [...subs, val] };
        }
      }
      return c;
    });
    setList(updated);
    setHasUnsavedChanges(true);
    setTempSubcatInput('');
    setAddingSubcatForId(null);
  };

  // Eliminar marca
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
    setHasUnsavedChanges(true);
  };

  // Añadir marca inline
  const handleAddMarcaInline = (catId?: string | number) => {
    const val = tempMarcaInput.trim();
    if (!val) {
      setAddingMarcaForId(null);
      return;
    }
    const updated = list.map((c) => {
      if (c.id === catId) {
        const marcas = c.marcas || [];
        if (!marcas.some((m) => m.toLowerCase() === val.toLowerCase())) {
          return { ...c, marcas: [...marcas, val] };
        }
      }
      return c;
    });
    setList(updated);
    setHasUnsavedChanges(true);
    setTempMarcaInput('');
    setAddingMarcaForId(null);
  };

  // Duplicar categoría
  const handleDuplicate = (cat: ErpCategoriaConfig) => {
    setOpenMenuCatId(null);
    const duplicated: ErpCategoriaConfig & { activa?: boolean } = {
      ...cat,
      id: `cat-copy-${Date.now()}`,
      nombre: `${cat.nombre} (Copia)`,
      subcategorias: [...(cat.subcategorias || [])],
      marcas: [...(cat.marcas || [])],
      activa: true,
      estado: 'Activo',
    };
    const updated = [duplicated, ...list];
    setList(updated);
    setHasUnsavedChanges(true);
    showToast('Categoría duplicada', `Se creó una copia de "${cat.nombre}"`, 'success');
  };

  // Eliminar categoría con modal personalizado de confirmación
  const handleDelete = (id?: string | number, nombre?: string) => {
    setOpenMenuCatId(null);
    setConfirmDialog({
      isOpen: true,
      title: '¿Eliminar categoría?',
      message: `¿Estás seguro de que deseas eliminar la categoría "${nombre}"?`,
      detail: 'Esta acción no se puede deshacer. Los productos asignados a esta categoría se mantendrán en el inventario.',
      confirmLabel: 'Sí, eliminar',
      cancelLabel: 'Cancelar',
      danger: true,
      onConfirm: () => {
        const updated = list.filter((c) => c.id !== id);
        setList(updated);
        setHasUnsavedChanges(true);
        setConfirmDialog(null);
        showToast('Categoría eliminada', `"${nombre}" fue removida`, 'info');
      },
    });
  };

  // Guardar Todo manual y persistir a toda la app
  const handleSaveAll = () => {
    setIsSaving(true);
    try {
      navigator.vibrate?.(25);
      onSaveCategorias(list);
      persistDeptos(deptos);
      localStorage.setItem('mdr_categorias_tsx', JSON.stringify(list));
      localStorage.setItem('mdr_departamentos_tsx', JSON.stringify(deptos));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('colmapp_categorias_updated'));
        window.dispatchEvent(new CustomEvent('mdr_categorias_updated'));
      }
      setHasUnsavedChanges(false);
      showToast('Configuración guardada', 'Categorías y departamentos sincronizados con éxito', 'success');
    } catch {
      showToast('Error', 'No se pudieron guardar los datos', 'error');
    } finally {
      setTimeout(() => setIsSaving(false), 300);
    }
  };

  // Crear nueva categoría desde modal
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
      id: `cat-${Date.now()}`,
      nombre: newNombre.trim(),
      departamento: (newDepto || 'GENERAL').trim().toUpperCase(),
      subcategorias: subArr,
      marcas: marArr,
      activa: true,
      estado: 'Activo',
    };

    const updated = [newCat, ...list];
    setList(updated);
    setHasUnsavedChanges(true);

    setNewNombre('');
    setNewSubcats('');
    setNewMarcas('');
    setModalNewOpen(false);
    showToast('Categoría creada', `"${newCat.nombre}" agregada a ${newCat.departamento}`, 'success');
  };

  // Drag and Drop Handlers
  const handleDragStart = (e: React.DragEvent, catId: string | number) => {
    setDraggedCatId(catId);
    e.dataTransfer.setData('text/plain', String(catId));
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent, depto: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverDepto !== depto) {
      setDragOverDepto(depto);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent, targetDepto: string) => {
    e.preventDefault();
    setDragOverDepto(null);
    const catId = e.dataTransfer.getData('text/plain') || draggedCatId;
    if (catId) {
      handleMoveCategoryDepto(catId, targetDepto);
    }
    setDraggedCatId(null);
  };

  return (
    <div
      style={{
        width: '100%',
        maxWidth: '100%',
        minHeight: '100%',
        background: '#090d16',
        color: '#f8fafc',
        boxSizing: 'border-box',
        paddingBottom: 110,
        position: 'relative',
      }}
    >
      <style>{`
        .cat-dept-grid {
          display: grid;
          grid-template-columns: 1fr;
          gap: 12px;
        }
        @media (min-width: 640px) {
          .cat-dept-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
        @media (min-width: 1080px) {
          .cat-dept-grid {
            grid-template-columns: repeat(3, minmax(0, 1fr));
          }
        }
        @keyframes pulseGlow {
          0%, 100% {
            box-shadow: 0 4px 18px rgba(16, 185, 129, 0.4), 0 0 0 0 rgba(16, 185, 129, 0.4);
          }
          50% {
            box-shadow: 0 4px 26px rgba(16, 185, 129, 0.7), 0 0 0 6px rgba(16, 185, 129, 0.15);
          }
        }
      `}</style>

      {/* Backdrop para cerrar menú contextual "⋯" */}
      {openMenuCatId !== null && (
        <div
          onClick={() => {
            setOpenMenuCatId(null);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 90,
            background: 'transparent',
          }}
        />
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          1. HEADER SUPERIOR
          ══════════════════════════════════════════════════════════════════════ */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
          padding: '16px 20px',
          background: 'linear-gradient(180deg, #111728 0%, #0c101d 100%)',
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
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {/* Botón Sincronizar catálogo real */}
          <button
            type="button"
            onClick={handleSyncWithProducts}
            title="Sincronizar categorías y departamentos con los productos del catálogo"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 7,
              background: '#161e33',
              border: '1px solid #334155',
              color: '#cbd5e1',
              borderRadius: 10,
              padding: '10px 14px',
              fontSize: '0.84rem',
              fontWeight: 700,
              cursor: 'pointer',
              minHeight: 42,
              transition: 'all 0.15s ease',
            }}
          >
            <RefreshCw size={15} color="#38bdf8" />
            <span>Sincronizar</span>
          </button>

          {/* Botón Departamentos */}
          <button
            type="button"
            onClick={() => setModalDeptosOpen(true)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              background: '#161e33',
              border: '1px solid #3b82f6',
              color: '#60a5fa',
              borderRadius: 10,
              padding: '10px 16px',
              fontSize: '0.86rem',
              fontWeight: 800,
              cursor: 'pointer',
              minHeight: 42,
              transition: 'background 0.15s ease',
            }}
          >
            <Building2 size={16} />
            <span>Departamentos ({deptos.length})</span>
          </button>

          {/* Botón Nueva Categoría */}
          <button
            type="button"
            onClick={() => {
              setNewDepto(deptos[0] || 'GENERAL');
              setModalNewOpen(true);
            }}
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
              boxShadow: '0 4px 14px rgba(16, 185, 129, 0.35)',
            }}
          >
            <Plus size={18} strokeWidth={2.8} />
            <span>+ Nueva Categoría</span>
          </button>
        </div>
      </div>

      <div style={{ padding: '0 18px', maxWidth: 1440, margin: '0 auto' }}>
        {/* ══════════════════════════════════════════════════════════════════════
            2. TRES TARJETAS DE RESUMEN (KPIS)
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
                background: 'rgba(168, 85, 247, 0.15)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#c084fc',
              }}
            >
              <Bookmark size={20} />
            </div>
            <div>
              <div style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 600 }}>Total Subcategorías</div>
              <div style={{ fontSize: '1.3rem', fontWeight: 900, color: '#f8fafc' }}>
                {totalSubcatsCount}{' '}
                <span style={{ fontSize: '0.75rem', color: '#a855f7' }}>({uniqueSubcatsCount} únicas)</span>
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
                background: 'rgba(59, 130, 246, 0.15)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#60a5fa',
              }}
            >
              <Building2 size={20} />
            </div>
            <div>
              <div style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 600 }}>Departamentos</div>
              <div style={{ fontSize: '1.3rem', fontWeight: 900, color: '#60a5fa' }}>
                {deptos.length} <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>secciones</span>
              </div>
            </div>
          </div>
        </div>

        {/* ══════════════════════════════════════════════════════════════════════
            3. BARRA DE HERRAMIENTAS: Buscador, Filtro por Estado y Colapsar Todo
            ══════════════════════════════════════════════════════════════════════ */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
            background: '#101524',
            border: '1px solid #1e293b',
            borderRadius: 12,
            padding: '10px 14px',
            marginBottom: 16,
          }}
        >
          {/* Buscador */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 240 }}>
            <Search size={16} color="#64748b" />
            <input
              type="text"
              placeholder="Buscar categoría, subcategoría, marca o departamento..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{
                flex: 1,
                background: 'transparent',
                border: 'none',
                color: '#f8fafc',
                fontSize: '0.86rem',
                outline: 'none',
              }}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                style={{ background: 'transparent', border: 'none', color: '#64748b', cursor: 'pointer', padding: 2 }}
              >
                <X size={15} />
              </button>
            )}
          </div>

          {/* Filtros de Estado */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>Estado:</span>
            {(['all', 'activa', 'inactiva'] as const).map((st) => {
              const isSelected = statusFilter === st;
              const label = st === 'all' ? 'Todas' : st === 'activa' ? 'Activas' : 'Inactivas';
              const count =
                st === 'all'
                  ? list.length
                  : st === 'activa'
                  ? activasCount
                  : list.length - activasCount;

              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  style={{
                    background: isSelected ? 'rgba(16, 185, 129, 0.15)' : '#161e33',
                    border: isSelected ? '1px solid #10b981' : '1px solid #1e293b',
                    color: isSelected ? '#34d399' : '#94a3b8',
                    borderRadius: 8,
                    padding: '5px 10px',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  {label} ({count})
                </button>
              );
            })}
          </div>

          {/* Botón Colapsar todo / Expandir todo */}
          <button
            type="button"
            onClick={handleToggleCollapseAll}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              background: '#161e33',
              border: '1px solid #1e293b',
              color: '#cbd5e1',
              borderRadius: 8,
              padding: '6px 12px',
              fontSize: '0.78rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <ChevronsUpDown size={14} color="#94a3b8" />
            <span>{areAllCollapsed ? 'Expandir todo' : 'Colapsar todo'}</span>
          </button>
        </div>

        {/* ══════════════════════════════════════════════════════════════════════
            4. AGRUPACIÓN DE CATEGORÍAS POR DEPARTAMENTO
            ══════════════════════════════════════════════════════════════════════ */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {deptos.map((deptoName) => {
            const deptoKey = deptoName.trim().toUpperCase();
            const catsInDepto = categoriesByDepto.get(deptoKey) || [];
            const isCollapsed = !!collapsedDeptos[deptoKey];
            const isDragOver = dragOverDepto === deptoKey;

            return (
              <div
                key={deptoName}
                onDragOver={(e) => handleDragOver(e, deptoKey)}
                onDragLeave={handleDragLeave}
                onDrop={(e) => handleDrop(e, deptoName)}
                style={{
                  background: '#0d1322',
                  border: isDragOver ? '2px dashed #10b981' : '1px solid #1e293b',
                  borderRadius: 14,
                  overflow: 'hidden',
                  transition: 'border 0.2s ease, background 0.2s ease',
                }}
              >
                {/* ENCABEZADO DE DEPARTAMENTO */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px 16px',
                    background: 'linear-gradient(90deg, #131b2e 0%, #0e1424 100%)',
                    borderBottom: isCollapsed ? 'none' : '1px solid #1e293b',
                    cursor: 'pointer',
                    userSelect: 'none',
                  }}
                  onClick={() => handleToggleDepto(deptoName)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div
                      style={{
                        color: '#60a5fa',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {isCollapsed ? <ChevronRight size={18} /> : <ChevronDown size={18} />}
                    </div>

                    <div
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: 8,
                        background: 'rgba(59, 130, 246, 0.12)',
                        border: '1px solid rgba(59, 130, 246, 0.25)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#60a5fa',
                      }}
                    >
                      <Building2 size={16} />
                    </div>

                    <div>
                      <span
                        style={{
                          fontSize: '0.88rem',
                          fontWeight: 900,
                          letterSpacing: '0.04em',
                          color: '#f8fafc',
                          textTransform: 'uppercase',
                        }}
                      >
                        {deptoName}
                      </span>
                      <span
                        style={{
                          marginLeft: 8,
                          fontSize: '0.75rem',
                          color: '#94a3b8',
                          fontWeight: 600,
                        }}
                      >
                        · {catsInDepto.length} {catsInDepto.length === 1 ? 'categoría' : 'categorías'}
                      </span>
                    </div>
                  </div>

                  {/* Acciones del encabezado de departamento */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }} onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => {
                        setNewDepto(deptoName);
                        setModalNewOpen(true);
                      }}
                      title={`Añadir categoría a ${deptoName}`}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        background: 'rgba(16, 185, 129, 0.12)',
                        border: '1px solid rgba(16, 185, 129, 0.3)',
                        color: '#34d399',
                        borderRadius: 8,
                        padding: '5px 10px',
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      <Plus size={13} />
                      <span>+ Añadir aquí</span>
                    </button>
                  </div>
                </div>

                {/* CUERPO: LISTA DE CATEGORÍAS (CUADRÍCULA COMPACTA) */}
                {!isCollapsed && (
                  <div style={{ padding: 14 }}>
                    {catsInDepto.length === 0 ? (
                      /* Estado vacío de departamento */
                      <div
                        style={{
                          border: '1px dashed #243048',
                          borderRadius: 10,
                          padding: '24px 16px',
                          textAlign: 'center',
                          background: 'rgba(15, 23, 42, 0.3)',
                        }}
                      >
                        <FolderPlus size={28} color="#475569" style={{ marginBottom: 6 }} />
                        <div style={{ fontSize: '0.84rem', color: '#94a3b8', marginBottom: 10 }}>
                          No hay categorías en este departamento
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setNewDepto(deptoName);
                            setModalNewOpen(true);
                          }}
                          style={{
                            background: '#161e33',
                            border: '1px solid #10b981',
                            color: '#34d399',
                            borderRadius: 8,
                            padding: '6px 14px',
                            fontSize: '0.78rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          + Añadir categoría aquí
                        </button>
                      </div>
                    ) : (
                      /* Grid de tarjetas compactas */
                      <div className="cat-dept-grid">
                        {catsInDepto.map((cat) => {
                          const isCatActive = cat.activa !== false;
                          const subcatsList = cat.subcategorias || [];
                          const marcasList = cat.marcas || [];

                          const isSubExpanded = !!expandedSubcats[String(cat.id)];
                          const isMarcaExpanded = !!expandedMarcas[String(cat.id)];

                          const visibleSubcats = isSubExpanded ? subcatsList : subcatsList.slice(0, 3);
                          const hiddenSubCount = subcatsList.length - 3;

                          const visibleMarcas = isMarcaExpanded ? marcasList : marcasList.slice(0, 3);
                          const hiddenMarcaCount = marcasList.length - 3;

                          const isMenuOpen = openMenuCatId === cat.id;

                          return (
                            <div
                              key={cat.id || cat.nombre}
                              draggable
                              onDragStart={(e) => handleDragStart(e, cat.id || cat.nombre)}
                              style={{
                                background: isCatActive
                                  ? 'linear-gradient(180deg, #131b2e 0%, #0d1322 100%)'
                                  : 'linear-gradient(180deg, #0e1422 0%, #0a0e18 100%)',
                                border: isCatActive ? '1px solid #1e293b' : '1px dashed #334155',
                                borderRadius: 12,
                                padding: '12px 14px',
                                display: 'flex',
                                flexDirection: 'column',
                                justifyContent: 'space-between',
                                opacity: isCatActive ? 1 : 0.65,
                                position: 'relative',
                                boxShadow: isCatActive ? '0 2px 10px rgba(0, 0, 0, 0.25)' : 'none',
                                transition: 'opacity 0.2s ease, border-color 0.2s ease',
                              }}
                            >
                              {/* ── FILA 1: NOMBRE CATEGORÍA + BADGE ESTADO + MENÚ ⋯ ── */}
                              <div>
                                <div
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: 8,
                                    marginBottom: 10,
                                  }}
                                >
                                  {/* Nombre con tooltip si es largo */}
                                  <div
                                    style={{
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: 6,
                                      flex: 1,
                                      minWidth: 0,
                                    }}
                                    title={cat.nombre}
                                  >
                                    <div
                                      style={{
                                        width: 24,
                                        height: 24,
                                        borderRadius: 6,
                                        background: isCatActive ? 'rgba(16, 185, 129, 0.12)' : 'rgba(100, 116, 139, 0.12)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        color: isCatActive ? '#10b981' : '#64748b',
                                        flexShrink: 0,
                                      }}
                                    >
                                      <Tag size={13} />
                                    </div>

                                    {/* Input editable de nombre truncado con ellipsis */}
                                    <input
                                      type="text"
                                      defaultValue={cat.nombre}
                                      onBlur={(e) => handleRenameCategory(cat.id, e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') e.currentTarget.blur();
                                      }}
                                      title={cat.nombre}
                                      style={{
                                        flex: 1,
                                        minWidth: 0,
                                        background: 'transparent',
                                        border: 'none',
                                        borderBottom: '1px dashed transparent',
                                        color: isCatActive ? '#f8fafc' : '#94a3b8',
                                        fontSize: '0.92rem',
                                        fontWeight: 800,
                                        padding: '2px 3px',
                                        outline: 'none',
                                        fontFamily: 'inherit',
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                        whiteSpace: 'nowrap',
                                        borderRadius: 4,
                                      }}
                                      onFocus={(e) => {
                                        e.target.style.background = 'rgba(255, 255, 255, 0.05)';
                                        e.target.style.borderBottom = '1px dashed #10b981';
                                      }}
                                      onBlurCapture={(e) => {
                                        e.target.style.background = 'transparent';
                                        e.target.style.borderBottom = '1px dashed transparent';
                                      }}
                                    />
                                  </div>

                                  {/* Badge Estado (ACTIVA / INACTIVA) + Menú ⋯ */}
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                                    <button
                                      type="button"
                                      onClick={() => handleToggleActiva(cat.id)}
                                      title={isCatActive ? 'Categoría activa en POS (clic para desactivar)' : 'Categoría inactiva (clic para activar)'}
                                      style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: 5,
                                        background: isCatActive ? 'rgba(16, 185, 129, 0.12)' : 'rgba(100, 116, 139, 0.15)',
                                        border: isCatActive ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid rgba(100, 116, 139, 0.25)',
                                        borderRadius: 20,
                                        padding: '2px 8px',
                                        cursor: 'pointer',
                                        transition: 'all 0.15s ease',
                                      }}
                                    >
                                      <span
                                        style={{
                                          width: 6,
                                          height: 6,
                                          borderRadius: '50%',
                                          background: isCatActive ? '#10b981' : '#64748b',
                                          boxShadow: isCatActive ? '0 0 5px #10b981' : 'none',
                                        }}
                                      />
                                      <span
                                        style={{
                                          fontSize: '0.64rem',
                                          fontWeight: 800,
                                          color: isCatActive ? '#34d399' : '#94a3b8',
                                          letterSpacing: '0.03em',
                                          textTransform: 'uppercase',
                                        }}
                                      >
                                        {isCatActive ? 'ACTIVA' : 'INACTIVA'}
                                      </span>
                                    </button>

                                    {/* Botón Menú ⋯ */}
                                    <button
                                      type="button"
                                      onClick={() => setOpenMenuCatId(isMenuOpen ? null : cat.id || null)}
                                      style={{
                                        background: isMenuOpen ? '#1e293b' : 'transparent',
                                        border: 'none',
                                        color: '#94a3b8',
                                        borderRadius: 6,
                                        padding: '4px',
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                      }}
                                    >
                                      <MoreVertical size={16} />
                                    </button>
                                  </div>
                                </div>

                                {/* MENÚ DESPLEGABLE CONTEXTUAL "⋯" */}
                                {isMenuOpen && (
                                  <div
                                    style={{
                                      position: 'absolute',
                                      top: 42,
                                      right: 10,
                                      zIndex: 100,
                                      background: '#101524',
                                      border: '1px solid #1e293b',
                                      borderRadius: 10,
                                      boxShadow: '0 10px 25px rgba(0,0,0,0.6)',
                                      width: 220,
                                      padding: '6px 0',
                                    }}
                                  >
                                    {/* Mover a departamento */}
                                    <div style={{ padding: '4px 10px', fontSize: '0.7rem', color: '#64748b', fontWeight: 800 }}>
                                      MOVER A DEPARTAMENTO:
                                    </div>
                                    <div style={{ maxHeight: 140, overflowY: 'auto' }}>
                                      {deptos.map((d) => {
                                        const isCurrent = (cat.departamento || '').toUpperCase() === d.toUpperCase();
                                        return (
                                          <div
                                            key={d}
                                            onClick={() => {
                                              if (!isCurrent) handleMoveCategoryDepto(cat.id, d);
                                            }}
                                            style={{
                                              padding: '6px 12px',
                                              fontSize: '0.74rem',
                                              color: isCurrent ? '#10b981' : '#cbd5e1',
                                              fontWeight: isCurrent ? 800 : 600,
                                              cursor: isCurrent ? 'default' : 'pointer',
                                              display: 'flex',
                                              alignItems: 'center',
                                              justifyContent: 'space-between',
                                              background: isCurrent ? 'rgba(16, 185, 129, 0.08)' : 'transparent',
                                            }}
                                            onMouseEnter={(e) => {
                                              if (!isCurrent) e.currentTarget.style.background = '#182035';
                                            }}
                                            onMouseLeave={(e) => {
                                              if (!isCurrent) e.currentTarget.style.background = 'transparent';
                                            }}
                                          >
                                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                              {d}
                                            </span>
                                            {isCurrent && <Check size={12} color="#10b981" />}
                                          </div>
                                        );
                                      })}
                                    </div>

                                    <div style={{ borderTop: '1px solid #1e293b', margin: '4px 0' }} />

                                    {/* Duplicar */}
                                    <div
                                      onClick={() => handleDuplicate(cat)}
                                      style={{
                                        padding: '7px 12px',
                                        fontSize: '0.76rem',
                                        color: '#cbd5e1',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 8,
                                        cursor: 'pointer',
                                      }}
                                      onMouseEnter={(e) => (e.currentTarget.style.background = '#182035')}
                                      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                                    >
                                      <Copy size={13} color="#60a5fa" />
                                      <span>Duplicar categoría</span>
                                    </div>

                                    {/* Eliminar */}
                                    <div
                                      onClick={() => handleDelete(cat.id, cat.nombre)}
                                      style={{
                                        padding: '7px 12px',
                                        fontSize: '0.76rem',
                                        color: '#f87171',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 8,
                                        cursor: 'pointer',
                                      }}
                                      onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(239, 68, 68, 0.12)')}
                                      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                                    >
                                      <Trash2 size={13} color="#f87171" />
                                      <span>Eliminar categoría</span>
                                    </div>
                                  </div>
                                )}

                                {/* ── FILA 2: SUBCATEGORÍAS EN UNA SOLA FILA COMPACTA ── */}
                                <div style={{ marginBottom: 8 }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                    <span style={{ fontSize: '0.64rem', color: '#c084fc', fontWeight: 800, letterSpacing: '0.04em' }}>
                                      SUB:
                                    </span>

                                    {subcatsList.length === 0 && addingSubcatForId !== cat.id ? (
                                      <span
                                        onClick={() => {
                                          setAddingSubcatForId(cat.id || null);
                                          setTempSubcatInput('');
                                        }}
                                        style={{
                                          fontSize: '0.68rem',
                                          color: '#64748b',
                                          cursor: 'pointer',
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: 2,
                                        }}
                                      >
                                        <Plus size={10} /> Añadir subcat
                                      </span>
                                    ) : (
                                      visibleSubcats.map((s, sIdx) => (
                                        <span
                                          key={sIdx}
                                          style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: 3,
                                            background: 'rgba(168, 85, 247, 0.12)',
                                            color: '#e9d5ff',
                                            border: '1px solid rgba(168, 85, 247, 0.25)',
                                            borderRadius: 6,
                                            padding: '1px 6px',
                                            fontSize: '0.68rem',
                                            fontWeight: 600,
                                          }}
                                        >
                                          <span>{s}</span>
                                          <button
                                            type="button"
                                            onClick={() => handleRemoveSubcat(cat.id, sIdx)}
                                            style={{
                                              background: 'transparent',
                                              border: 'none',
                                              color: '#c084fc',
                                              cursor: 'pointer',
                                              padding: 0,
                                              display: 'flex',
                                              alignItems: 'center',
                                            }}
                                          >
                                            <X size={10} />
                                          </button>
                                        </span>
                                      ))
                                    )}

                                    {/* Chip +N más para expandir */}
                                    {hiddenSubCount > 0 && !isSubExpanded && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedSubcats((prev) => ({ ...prev, [String(cat.id)]: true }))
                                        }
                                        style={{
                                          background: 'rgba(168, 85, 247, 0.18)',
                                          border: '1px dashed #a855f7',
                                          color: '#d8b4fe',
                                          borderRadius: 6,
                                          padding: '1px 5px',
                                          fontSize: '0.65rem',
                                          fontWeight: 700,
                                          cursor: 'pointer',
                                        }}
                                      >
                                        +{hiddenSubCount} más
                                      </button>
                                    )}

                                    {isSubExpanded && subcatsList.length > 3 && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedSubcats((prev) => ({ ...prev, [String(cat.id)]: false }))
                                        }
                                        style={{
                                          background: 'transparent',
                                          border: 'none',
                                          color: '#a855f7',
                                          fontSize: '0.64rem',
                                          fontWeight: 700,
                                          cursor: 'pointer',
                                          textDecoration: 'underline',
                                        }}
                                      >
                                        Menos
                                      </button>
                                    )}

                                    {/* Botón "+ Añadir" inline */}
                                    {addingSubcatForId !== cat.id && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setAddingSubcatForId(cat.id || null);
                                          setTempSubcatInput('');
                                        }}
                                        style={{
                                          background: 'transparent',
                                          border: 'none',
                                          color: '#c084fc',
                                          cursor: 'pointer',
                                          padding: '0 2px',
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                        }}
                                        title="Añadir subcategoría"
                                      >
                                        <Plus size={12} />
                                      </button>
                                    )}

                                    {/* Input inline para añadir subcategoría */}
                                    {addingSubcatForId === cat.id && (
                                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                                        <input
                                          type="text"
                                          autoFocus
                                          placeholder="Subcat..."
                                          value={tempSubcatInput}
                                          onChange={(e) => setTempSubcatInput(e.target.value)}
                                          onKeyDown={(e) => {
                                            if (e.key === 'Enter') handleAddSubcatInline(cat.id);
                                            if (e.key === 'Escape') setAddingSubcatForId(null);
                                          }}
                                          style={{
                                            width: 80,
                                            background: '#090d16',
                                            border: '1px solid #c084fc',
                                            borderRadius: 5,
                                            padding: '1px 5px',
                                            color: '#fff',
                                            fontSize: '0.68rem',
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
                                            borderRadius: 4,
                                            padding: '1px 5px',
                                            fontSize: '0.64rem',
                                            fontWeight: 800,
                                            cursor: 'pointer',
                                          }}
                                        >
                                          OK
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                </div>

                                {/* ── FILA 3: MARCAS EN UNA SOLA FILA COMPACTA ── */}
                                <div style={{ marginBottom: 10 }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                    <span style={{ fontSize: '0.64rem', color: '#fbbf24', fontWeight: 800, letterSpacing: '0.04em' }}>
                                      MARCAS:
                                    </span>

                                    {marcasList.length === 0 && addingMarcaForId !== cat.id ? (
                                      <span
                                        onClick={() => {
                                          setAddingMarcaForId(cat.id || null);
                                          setTempMarcaInput('');
                                        }}
                                        style={{
                                          fontSize: '0.68rem',
                                          color: '#64748b',
                                          cursor: 'pointer',
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          gap: 2,
                                        }}
                                      >
                                        <Plus size={10} /> Añadir marca
                                      </span>
                                    ) : (
                                      visibleMarcas.map((m, mIdx) => (
                                        <span
                                          key={mIdx}
                                          style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: 3,
                                            background: 'rgba(251, 191, 36, 0.12)',
                                            color: '#fef3c7',
                                            border: '1px solid rgba(251, 191, 36, 0.25)',
                                            borderRadius: 6,
                                            padding: '1px 6px',
                                            fontSize: '0.68rem',
                                            fontWeight: 600,
                                          }}
                                        >
                                          <span>{m}</span>
                                          <button
                                            type="button"
                                            onClick={() => handleRemoveMarca(cat.id, mIdx)}
                                            style={{
                                              background: 'transparent',
                                              border: 'none',
                                              color: '#fbbf24',
                                              cursor: 'pointer',
                                              padding: 0,
                                              display: 'flex',
                                              alignItems: 'center',
                                            }}
                                          >
                                            <X size={10} />
                                          </button>
                                        </span>
                                      ))
                                    )}

                                    {/* Chip +N más para marcas */}
                                    {hiddenMarcaCount > 0 && !isMarcaExpanded && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedMarcas((prev) => ({ ...prev, [String(cat.id)]: true }))
                                        }
                                        style={{
                                          background: 'rgba(251, 191, 36, 0.18)',
                                          border: '1px dashed #fbbf24',
                                          color: '#fde68a',
                                          borderRadius: 6,
                                          padding: '1px 5px',
                                          fontSize: '0.65rem',
                                          fontWeight: 700,
                                          cursor: 'pointer',
                                        }}
                                      >
                                        +{hiddenMarcaCount} más
                                      </button>
                                    )}

                                    {isMarcaExpanded && marcasList.length > 3 && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedMarcas((prev) => ({ ...prev, [String(cat.id)]: false }))
                                        }
                                        style={{
                                          background: 'transparent',
                                          border: 'none',
                                          color: '#fbbf24',
                                          fontSize: '0.64rem',
                                          fontWeight: 700,
                                          cursor: 'pointer',
                                          textDecoration: 'underline',
                                        }}
                                      >
                                        Menos
                                      </button>
                                    )}

                                    {/* Botón "+ Añadir" inline marcas */}
                                    {addingMarcaForId !== cat.id && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setAddingMarcaForId(cat.id || null);
                                          setTempMarcaInput('');
                                        }}
                                        style={{
                                          background: 'transparent',
                                          border: 'none',
                                          color: '#fbbf24',
                                          cursor: 'pointer',
                                          padding: '0 2px',
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                        }}
                                        title="Añadir marca"
                                      >
                                        <Plus size={12} />
                                      </button>
                                    )}

                                    {/* Input inline para añadir marca */}
                                    {addingMarcaForId === cat.id && (
                                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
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
                                            width: 80,
                                            background: '#090d16',
                                            border: '1px solid #fbbf24',
                                            borderRadius: 5,
                                            padding: '1px 5px',
                                            color: '#fff',
                                            fontSize: '0.68rem',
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
                                            borderRadius: 4,
                                            padding: '1px 5px',
                                            fontSize: '0.64rem',
                                            fontWeight: 800,
                                            cursor: 'pointer',
                                          }}
                                        >
                                          OK
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* ── PIE DE TARJETA: CONTADOR + ACCIONES SECUNDARIAS COMPACTAS ── */}
                              <div
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  borderTop: '1px solid rgba(30, 41, 59, 0.6)',
                                  paddingTop: 8,
                                  marginTop: 4,
                                }}
                              >
                                <span style={{ fontSize: '0.66rem', color: '#64748b', fontWeight: 600 }}>
                                  {subcatsList.length} sub · {marcasList.length} marcas
                                </span>

                                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                                  {/* Duplicar con tooltip */}
                                  <button
                                    type="button"
                                    onClick={() => handleDuplicate(cat)}
                                    title="Duplicar categoría"
                                    style={{
                                      background: 'rgba(255, 255, 255, 0.04)',
                                      border: '1px solid rgba(148, 163, 184, 0.12)',
                                      color: '#94a3b8',
                                      borderRadius: 6,
                                      padding: '4px 6px',
                                      cursor: 'pointer',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                    }}
                                  >
                                    <Copy size={12} />
                                  </button>

                                  {/* Eliminar con confirmación */}
                                  <button
                                    type="button"
                                    onClick={() => handleDelete(cat.id, cat.nombre)}
                                    title="Eliminar categoría"
                                    style={{
                                      background: 'rgba(239, 68, 68, 0.08)',
                                      border: '1px solid rgba(239, 68, 68, 0.2)',
                                      color: '#f87171',
                                      borderRadius: 6,
                                      padding: '4px 6px',
                                      cursor: 'pointer',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                    }}
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════════════
          5. MODAL: GESTIÓN DE DEPARTAMENTOS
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
                    placeholder="Ej. LIMPIEZA Y DESECHABLES, FARMACIA, ETC."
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

              {/* Formulario renombrar departamento */}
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

              {/* Lista de departamentos */}
              <div style={{ fontSize: '0.78rem', color: '#94a3b8', fontWeight: 800, marginBottom: 8 }}>
                Departamentos Actuales:
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {deptos.map((d) => {
                  const assignedCount = list.filter((c) => (c.departamento || '').toUpperCase() === d.toUpperCase()).length;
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
          6. MODAL: NUEVA CATEGORÍA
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
                  placeholder="Ej. Limpieza, Abarrotes, Snacks"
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
                  placeholder="Ej. Cloro, Desinfectante, Detergente"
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
                  placeholder="Ej. bona, Brillante, Macier"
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
          6.5. MODAL PERSONALIZADO DE CONFIRMACIÓN (DARK THEME)
          ══════════════════════════════════════════════════════════════════════ */}
      {confirmDialog && confirmDialog.isOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(3, 7, 18, 0.82)',
            backdropFilter: 'blur(8px)',
            WebkitBackdropFilter: 'blur(8px)',
            zIndex: 10000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            style={{
              background: 'linear-gradient(180deg, #131b2e 0%, #0d1322 100%)',
              border: '1px solid #243048',
              borderRadius: 16,
              width: '100%',
              maxWidth: 440,
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.7), 0 0 0 1px rgba(255,255,255,0.05)',
              overflow: 'hidden',
            }}
          >
            <div style={{ padding: '22px 24px 20px' }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 12,
                    background: confirmDialog.danger
                      ? 'rgba(239, 68, 68, 0.14)'
                      : 'rgba(59, 130, 246, 0.14)',
                    border: confirmDialog.danger
                      ? '1px solid rgba(239, 68, 68, 0.3)'
                      : '1px solid rgba(59, 130, 246, 0.3)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: confirmDialog.danger ? '#f87171' : '#60a5fa',
                    flexShrink: 0,
                  }}
                >
                  <Trash2 size={22} strokeWidth={2.3} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h3
                    style={{
                      margin: '0 0 6px',
                      fontSize: '1.08rem',
                      fontWeight: 900,
                      color: '#f8fafc',
                    }}
                  >
                    {confirmDialog.title}
                  </h3>
                  <p
                    style={{
                      margin: '0 0 8px',
                      fontSize: '0.88rem',
                      color: '#e2e8f0',
                      lineHeight: 1.45,
                      fontWeight: 500,
                    }}
                  >
                    {confirmDialog.message}
                  </p>
                  {confirmDialog.detail && (
                    <p
                      style={{
                        margin: 0,
                        fontSize: '0.78rem',
                        color: '#94a3b8',
                        lineHeight: 1.4,
                      }}
                    >
                      {confirmDialog.detail}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: 10,
                padding: '14px 20px',
                background: '#090d18',
                borderTop: '1px solid #1e293b',
              }}
            >
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                style={{
                  background: '#161e33',
                  border: '1px solid #2d3b55',
                  color: '#cbd5e1',
                  borderRadius: 10,
                  padding: '10px 18px',
                  fontSize: '0.84rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'background 0.15s ease',
                }}
              >
                {confirmDialog.cancelLabel || 'Cancelar'}
              </button>

              <button
                type="button"
                onClick={() => {
                  try { navigator.vibrate?.(20); } catch {}
                  confirmDialog.onConfirm();
                }}
                style={{
                  background: confirmDialog.danger
                    ? 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)'
                    : 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                  border: 'none',
                  color: '#ffffff',
                  borderRadius: 10,
                  padding: '10px 20px',
                  fontSize: '0.84rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  boxShadow: confirmDialog.danger
                    ? '0 4px 14px rgba(239, 68, 68, 0.4)'
                    : '0 4px 14px rgba(16, 185, 129, 0.4)',
                  transition: 'opacity 0.15s ease',
                }}
              >
                {confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          7. BOTÓN FLOTANTE FIJO: GUARDAR TODO CON INDICADOR DE CAMBIOS
          ══════════════════════════════════════════════════════════════════════ */}
      <div
        style={{
          position: 'fixed',
          bottom: 20,
          right: 20,
          zIndex: 80,
          display: 'flex',
          alignItems: 'center',
          gap: 10,
        }}
      >
        {hasUnsavedChanges && (
          <div
            style={{
              background: 'rgba(15, 23, 42, 0.95)',
              border: '1px solid #f59e0b',
              color: '#fbbf24',
              borderRadius: 20,
              padding: '6px 12px',
              fontSize: '0.74rem',
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              boxShadow: '0 4px 12px rgba(0,0,0,0.5)',
              backdropFilter: 'blur(8px)',
            }}
          >
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: '50%',
                background: '#f59e0b',
                boxShadow: '0 0 6px #f59e0b',
              }}
            />
            <span>Cambios pendientes</span>
          </div>
        )}

        <button
          type="button"
          onClick={handleSaveAll}
          disabled={isSaving}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            background: hasUnsavedChanges
              ? 'linear-gradient(135deg, #10b981 0%, #047857 100%)'
              : 'linear-gradient(135deg, #1f293d 0%, #111827 100%)',
            border: hasUnsavedChanges ? '1px solid #34d399' : '1px solid #334155',
            color: hasUnsavedChanges ? '#ffffff' : '#94a3b8',
            borderRadius: 14,
            padding: '12px 20px',
            fontSize: '0.9rem',
            fontWeight: 800,
            cursor: isSaving ? 'not-allowed' : 'pointer',
            opacity: isSaving ? 0.75 : 1,
            boxShadow: hasUnsavedChanges
              ? '0 6px 20px rgba(16, 185, 129, 0.45)'
              : '0 4px 12px rgba(0, 0, 0, 0.4)',
            animation: hasUnsavedChanges ? 'pulseGlow 2s infinite' : 'none',
            whiteSpace: 'nowrap',
            minHeight: 46,
            transition: 'all 0.2s ease',
          }}
        >
          <Save size={18} />
          <span>{isSaving ? 'Guardando...' : 'Guardar Todo'}</span>
        </button>
      </div>
    </div>
  );
};
