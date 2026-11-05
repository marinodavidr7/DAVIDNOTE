import React, { useState, useMemo } from 'react';
import {
  Shield,
  ShieldCheck,
  Users,
  UserCheck,
  UserPlus,
  Edit2,
  Trash2,
  KeyRound,
  Eye,
  EyeOff,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Search,
  Filter,
  RotateCcw,
  Plus,
  Phone,
  Mail,
  Briefcase,
  Lock,
  X,
  CreditCard,
  Check,
  Minus
} from 'lucide-react';
import { Usuario, RolUsuario, PermisosRol } from '../types';
import { store } from '../services/storeService';

interface UsersManagementViewProps {
  currentUser?: Usuario | null;
  onBack: () => void;
  showToast: (title: string, message: string, type?: 'success' | 'error' | 'info') => void;
  vibrate?: (ms?: number) => void;
}

export const UsersManagementView: React.FC<UsersManagementViewProps> = ({
  currentUser,
  onBack,
  showToast,
  vibrate = () => {}
}) => {
  const [activeTab, setActiveTab] = useState<'usuarios' | 'roles'>('usuarios');
  const [usuarios, setUsuarios] = useState<Usuario[]>(() => store.getUsuarios());
  const [search, setSearch] = useState('');
  const [filterRole, setFilterRole] = useState<string>('todos');
  const [filterStatus, setFilterStatus] = useState<'todos' | 'activos' | 'inactivos'>('todos');

  // Modals state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<Usuario | null>(null);
  const [deletingUser, setDeletingUser] = useState<Usuario | null>(null);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);

  // Form state
  const [formNombre, setFormNombre] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formRol, setFormRol] = useState<RolUsuario>('Cajero');
  const [formActivo, setFormActivo] = useState(true);
  const [formTelefono, setFormTelefono] = useState('');
  const [formCargo, setFormCargo] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formSubmitting, setFormSubmitting] = useState(false);

  const isDevSession = store.isDeveloperSession();
  const isSuperPrivileged =
    currentUser?.rol === 'Desarrollador' ||
    currentUser?.uuid === 'adce807a-6a87-48b2-bad2-95b5ff17af7c' ||
    currentUser?.email?.toLowerCase() === 'marinodavidr06@de.com' ||
    isDevSession;

  const [visiblePasswords, setVisiblePasswords] = useState<Record<number, boolean>>({});
  const [changePasswordUser, setChangePasswordUser] = useState<Usuario | null>(null);
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [changePasswordSubmitting, setChangePasswordSubmitting] = useState(false);

  const rolesInfo: PermisosRol[] = useMemo(() => store.getRolesInfo(), [isDevSession]);

  const refreshUsuarios = () => {
    setUsuarios(store.getUsuarios());
  };

  // KPIs
  const totalUsuarios = usuarios.length;
  const totalAdmins = usuarios.filter(u => u.rol === 'Admin').length;
  const totalSupervisores = usuarios.filter(u => u.rol === 'Supervisor').length;
  const totalCajeros = usuarios.filter(u => u.rol === 'Cajero').length;
  const totalActivos = usuarios.filter(u => u.activo).length;

  // Filtered list
  const filteredUsuarios = useMemo(() => {
    return usuarios.filter(u => {
      const matchRole = filterRole === 'todos' || u.rol === filterRole;
      const matchStatus =
        filterStatus === 'todos' ||
        (filterStatus === 'activos' && u.activo) ||
        (filterStatus === 'inactivos' && !u.activo);
      const query = search.trim().toLowerCase();
      const matchSearch =
        !query ||
        u.nombre.toLowerCase().includes(query) ||
        u.email.toLowerCase().includes(query) ||
        (u.cargo && u.cargo.toLowerCase().includes(query)) ||
        (u.telefono && u.telefono.toLowerCase().includes(query));
      return matchRole && matchStatus && matchSearch;
    });
  }, [usuarios, search, filterRole, filterStatus]);

  // Open Create Form
  const openCreateModal = () => {
    vibrate(15);
    setFormNombre('');
    setFormEmail('');
    setFormPassword('1234');
    setFormRol('Cajero');
    setFormActivo(true);
    setFormTelefono('');
    setFormCargo('Cajero de Mostrador');
    setShowPassword(false);
    setIsCreateModalOpen(true);
  };

  // Open Edit Form
  const openEditModal = (u: Usuario) => {
    vibrate(15);
    setEditingUser(u);
    setFormNombre(u.nombre);
    setFormEmail(u.email);
    setFormPassword(''); // blank means do not change
    setFormRol((u.rol as RolUsuario) || 'Cajero');
    setFormActivo(u.activo);
    setFormTelefono(u.telefono || '');
    setFormCargo(u.cargo || '');
    setShowPassword(false);
  };

  // Handle Create User
  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    vibrate(20);
    setFormSubmitting(true);
    try {
      const res = await store.crearUsuario({
        nombre: formNombre,
        email: formEmail,
        password: formPassword || '1234',
        rol: formRol,
        activo: formActivo,
        telefono: formTelefono,
        cargo: formCargo,
        operadorNombre: currentUser?.nombre || 'Administrador'
      });

      if (res.success && res.usuario) {
        showToast('Usuario Creado', `Se ha registrado a ${res.usuario.nombre} con rol ${res.usuario.rol}.`, 'success');
        refreshUsuarios();
        setIsCreateModalOpen(false);
      } else {
        showToast('Error al crear usuario', res.message || 'No se pudo crear el usuario.', 'error');
      }
    } finally {
      setFormSubmitting(false);
    }
  };

  // Handle Edit User
  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    vibrate(20);
    setFormSubmitting(true);
    try {
      const res = await store.editarUsuario(editingUser.id, {
        nombre: formNombre,
        email: formEmail,
        password: formPassword.trim() ? formPassword.trim() : undefined,
        rol: formRol,
        activo: formActivo,
        telefono: formTelefono,
        cargo: formCargo,
        operadorNombre: currentUser?.nombre || 'Administrador'
      });

      if (res.success && res.usuario) {
        showToast('Usuario Actualizado', `Los datos de ${res.usuario.nombre} han sido guardados.`, 'success');
        refreshUsuarios();
        setEditingUser(null);
      } else {
        showToast('Error al editar', res.message || 'No se pudo actualizar el usuario.', 'error');
      }
    } finally {
      setFormSubmitting(false);
    }
  };

  // Handle Delete User
  const handleDeleteConfirm = async () => {
    if (!deletingUser) return;
    vibrate(25);
    setFormSubmitting(true);
    try {
      const res = await store.eliminarUsuario(
        deletingUser.id,
        currentUser?.id,
        currentUser?.nombre || 'Administrador'
      );

      if (res.success) {
        showToast('Usuario Eliminado', `El usuario ${deletingUser.nombre} ha sido eliminado.`, 'info');
        refreshUsuarios();
        setDeletingUser(null);
      } else {
        showToast('No se pudo eliminar', res.message || 'Error al eliminar usuario.', 'error');
      }
    } finally {
      setFormSubmitting(false);
    }
  };

  // Handle Toggle Active
  const handleToggleActive = async (u: Usuario) => {
    vibrate(15);
    const res = await store.toggleActivoUsuario(
      u.id,
      currentUser?.id,
      currentUser?.nombre || 'Administrador'
    );
    if (res.success) {
      showToast(
        res.nuevoEstado ? 'Usuario Activado' : 'Usuario Desactivado',
        `${u.nombre} ahora está ${res.nuevoEstado ? 'habilitado' : 'deshabilitado'} en el sistema.`,
        res.nuevoEstado ? 'success' : 'info'
      );
      refreshUsuarios();
    } else {
      showToast('No permitido', res.message || 'No se pudo cambiar el estado.', 'error');
    }
  };

  // Handle Super-Admin Change Password
  const handleChangePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!changePasswordUser) return;
    const pass = newPasswordInput.trim();
    if (!pass) {
      showToast('Error', 'Ingresa una contraseña válida', 'error');
      return;
    }
    vibrate(20);
    setChangePasswordSubmitting(true);
    try {
      const res = await store.cambiarPasswordUsuario(
        changePasswordUser.id,
        pass,
        currentUser?.nombre || 'Desarrollador'
      );
      if (res.success) {
        showToast(
          'Contraseña Actualizada',
          `Se actualizó la contraseña para ${changePasswordUser.nombre} en la base de datos Supabase.`,
          'success'
        );
        refreshUsuarios();
        setChangePasswordUser(null);
        setNewPasswordInput('');
      } else {
        showToast('Error', res.message || 'No se pudo actualizar la contraseña.', 'error');
      }
    } finally {
      setChangePasswordSubmitting(false);
    }
  };

  // Handle Reset to Defaults
  const handleResetDefaults = () => {
    vibrate(25);
    store.restablecerUsuariosPorDefecto();
    refreshUsuarios();
    setIsResetConfirmOpen(false);
    showToast('Usuarios Restablecidos', 'Se restablecieron las cuentas iniciales de Admin, Supervisor y Cajero.', 'success');
  };

  const getRoleBadge = (rol: string) => {
    switch (rol) {
      case 'Desarrollador':
        return {
          bg: 'bg-amber-100 text-amber-800 border-amber-300',
          dot: 'bg-amber-600',
          label: 'Desarrollador'
        };
      case 'Admin':
        return {
          bg: 'bg-purple-100 text-purple-700 border-purple-200',
          dot: 'bg-purple-600',
          label: 'Administrador'
        };
      case 'Supervisor':
        return {
          bg: 'bg-blue-100 text-blue-700 border-blue-200',
          dot: 'bg-blue-600',
          label: 'Supervisor'
        };
      case 'Cajero':
      default:
        return {
          bg: 'bg-emerald-100 text-emerald-700 border-emerald-200',
          dot: 'bg-emerald-600',
          label: 'Cajero'
        };
    }
  };

  const matrixPermissions = [
    ...(isDevSession
      ? [
          { name: 'Acceso a APIs Sensibles (Supabase, Google Sheets, Chat, APK)', admin: false, supervisor: false, cajero: false, dev: true },
          { name: 'Modo Invisible en Usuarios y Auditoría', admin: false, supervisor: false, cajero: false, dev: true }
        ]
      : []),
    { name: 'Registrar Fiados a Clientes', admin: true, supervisor: true, cajero: true, dev: true },
    { name: 'Registrar Abonos y Cobros', admin: true, supervisor: true, cajero: true, dev: true },
    { name: 'Búsqueda por NFC, QR y Teléfono', admin: true, supervisor: true, cajero: true, dev: true },
    { name: 'Generar e Imprimir Recibos', admin: true, supervisor: true, cajero: true, dev: true },
    { name: 'Crear Nuevos Clientes', admin: true, supervisor: true, cajero: false, dev: true },
    { name: 'Editar Datos y Teléfono de Clientes', admin: true, supervisor: true, cajero: false, dev: true },
    { name: 'Agregar y Editar Personas Autorizadas', admin: true, supervisor: true, cajero: false, dev: true },
    { name: 'Ajustar Límites de Crédito', admin: true, supervisor: false, cajero: false, dev: true },
    { name: 'Modificar Días de Pago / Quincena', admin: true, supervisor: false, cajero: false, dev: true },
    { name: 'Eliminar Clientes y Autorizados', admin: true, supervisor: false, cajero: false, dev: true },
    { name: 'Gestionar Catálogo de Productos', admin: true, supervisor: true, cajero: false, dev: true },
    { name: 'Ver Métricas e Historial General', admin: true, supervisor: true, cajero: false, dev: true },
    { name: 'Ver Auditoría del Sistema', admin: true, supervisor: false, cajero: false, dev: true },
    { name: 'Crear, Editar y Eliminar Usuarios', admin: true, supervisor: false, cajero: false, dev: true },
    { name: 'Asignar Roles y Permisos', admin: true, supervisor: false, cajero: false, dev: true },
    { name: 'Configurar Datos del Colmado', admin: true, supervisor: false, cajero: false, dev: true }
  ];

  const availableRoleFilters = isDevSession
    ? (['todos', 'Desarrollador', 'Admin', 'Supervisor', 'Cajero'] as const)
    : (['todos', 'Admin', 'Supervisor', 'Cajero'] as const);

  return (
    <div className="flex-1 w-full bg-slate-50 min-h-[100dvh] pb-16">
      {/* HEADER MOVIL (< 1024px) - plano azul, sticky, identico a Inicio */}
      <div className="lg:hidden sticky top-0 z-40 flex items-center justify-between gap-2 bg-blue-700 text-white p-4 rounded-none shadow-md pt-[calc(1rem+env(safe-area-inset-top))]">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => { vibrate(10); onBack(); }}
            className="w-10 h-10 rounded-xl bg-white/20 hover:bg-white/30 flex items-center justify-center transition active:scale-95 cursor-pointer shrink-0"
            title="Volver al Panel"
          >
            <X className="w-5 h-5 text-white" />
          </button>
          <div className="min-w-0">
            <h1 className="text-base font-black leading-tight text-white truncate">
              Usuarios y Roles
            </h1>
            <p className="text-[10px] text-blue-200 truncate">
              Gestiona usuarios y permisos
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="shrink-0 px-3 py-2 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-slate-950 font-black text-xs transition flex items-center gap-1.5 shadow-lg shadow-yellow-500/30 active:scale-95 cursor-pointer"
        >
          <UserPlus className="w-4 h-4 text-slate-950" />
          <span>Nuevo</span>
        </button>
      </div>

      {/* HEADER ESCRITORIO (>= 1024px) - Aprovechando el 100% del ancho disponible */}
      <div className="hidden lg:flex justify-between items-center gap-4 w-full px-6 xl:px-10 pt-6 pb-4 mb-2 border-b border-slate-200 bg-white">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => { vibrate(10); onBack(); }}
            className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center transition active:scale-95 cursor-pointer shrink-0"
            title="Volver al Panel"
          >
            <X className="w-5 h-5 text-slate-600" />
          </button>
          <div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              Usuarios y Roles
            </h1>
            <p className="text-xs text-slate-500">
              Crea, edita o elimina usuarios y administra sus permisos por rol
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsResetConfirmOpen(true)}
            className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition flex items-center gap-1.5 active:scale-95"
            title="Restablecer cuentas por defecto"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restablecer</span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-sm transition flex items-center gap-2 shadow-md shadow-blue-500/25 active:scale-95 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>+ Nuevo Usuario</span>
          </button>
        </div>
      </div>

      <div className="w-full px-3 py-4 lg:px-6 xl:px-10 lg:py-6 space-y-6">
        {/* KPI Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 lg:gap-4">
          <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200 shadow-2xs">
            <div className="text-[10px] sm:text-xs text-slate-500 font-bold uppercase tracking-wider">Total Usuarios</div>
            <div className="text-xl sm:text-2xl font-black text-slate-900 mt-0.5">{totalUsuarios}</div>
            <div className="text-[10px] text-emerald-600 font-bold mt-1 flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" /> {totalActivos} activos
            </div>
          </div>

          <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-purple-200/80 shadow-2xs">
            <div className="text-[10px] sm:text-xs text-purple-700 font-bold uppercase tracking-wider">Admins</div>
            <div className="text-xl sm:text-2xl font-black text-purple-900 mt-0.5">{totalAdmins}</div>
            <div className="text-[10px] text-purple-600 font-semibold mt-1">Acceso total</div>
          </div>

          <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-blue-200/80 shadow-2xs">
            <div className="text-[10px] sm:text-xs text-blue-700 font-bold uppercase tracking-wider">Supervisores</div>
            <div className="text-xl sm:text-2xl font-black text-blue-900 mt-0.5">{totalSupervisores}</div>
            <div className="text-[10px] text-blue-600 font-semibold mt-1">Operaciones</div>
          </div>

          <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-emerald-200/80 shadow-2xs">
            <div className="text-[10px] sm:text-xs text-emerald-700 font-bold uppercase tracking-wider">Cajeros</div>
            <div className="text-xl sm:text-2xl font-black text-emerald-900 mt-0.5">{totalCajeros}</div>
            <div className="text-[10px] text-emerald-600 font-semibold mt-1">Caja y cobros</div>
          </div>

          <div className="col-span-2 lg:col-span-1 bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200 shadow-2xs flex lg:flex-col justify-between items-center lg:items-start gap-1">
            <div className="min-w-0">
              <div className="text-[10px] sm:text-xs text-slate-500 font-bold uppercase tracking-wider">Tu Sesión</div>
              <div className="text-xs sm:text-sm font-black text-slate-900 break-words leading-snug mt-0.5">
                {currentUser?.nombre || 'Administrador'}
              </div>
            </div>
            <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${
              currentUser?.rol === 'Desarrollador'
                ? 'bg-amber-100 text-amber-800 border-amber-300'
                : 'bg-purple-100 text-purple-700 border-purple-200'
            }`}>
              {currentUser?.rol || 'Admin'}
            </span>
          </div>
        </div>

        {/* Tab Selector */}
        <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-200/70 rounded-2xl">
          <button
            type="button"
            onClick={() => { vibrate(10); setActiveTab('usuarios'); }}
            className={`min-h-[44px] px-2 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition cursor-pointer ${
              activeTab === 'usuarios'
                ? 'bg-white text-blue-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-4 h-4 shrink-0" />
            <span className="truncate">Usuarios ({usuarios.length})</span>
          </button>

          <button
            type="button"
            onClick={() => { vibrate(10); setActiveTab('roles'); }}
            className={`min-h-[44px] px-2 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition cursor-pointer ${
              activeTab === 'roles'
                ? 'bg-white text-blue-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span className="truncate">Roles y Permisos</span>
          </button>
        </div>

        {/* TAB 1: USUARIOS */}
        {activeTab === 'usuarios' && (
          <div className="space-y-4">
            {/* Search and Filters */}
            <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200 shadow-2xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Buscar por nombre, correo, cargo o teléfono..."
                  className="w-full pl-9 pr-4 py-2.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                />
              </div>

              <div className="flex items-center gap-2 overflow-x-auto -mx-3 px-3 lg:mx-0 lg:px-0 pb-1 lg:pb-0">
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-bold text-slate-600 shrink-0">
                  <Filter className="w-3.5 h-3.5 ml-1 text-slate-400" />
                  <span className="text-[10px] uppercase text-slate-400 ml-0.5 mr-1">Rol:</span>
                  {availableRoleFilters.map(r => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setFilterRole(r)}
                      className={`px-2.5 py-1 rounded-lg text-xs transition shrink-0 ${
                        filterRole === r
                          ? 'bg-white text-blue-700 shadow-xs font-black'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {r === 'todos' ? 'Todos' : r}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-bold text-slate-600 shrink-0">
                  {(['todos', 'activos', 'inactivos'] as const).map(s => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setFilterStatus(s)}
                      className={`px-2 py-1 rounded-lg text-xs capitalize transition shrink-0 ${
                        filterStatus === s
                          ? 'bg-white text-blue-700 shadow-xs font-black'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* User Cards / List */}
            {filteredUsuarios.length === 0 ? (
              <div className="bg-white rounded-3xl p-10 text-center border border-slate-200">
                <Users className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                <h3 className="text-base font-bold text-slate-700">No se encontraron usuarios</h3>
                <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                  No hay usuarios que coincidan con la búsqueda o filtro seleccionado.
                </p>
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold shadow-xs hover:bg-blue-700"
                >
                  + Crear Nuevo Usuario
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
                {filteredUsuarios.map(u => {
                  const badge = getRoleBadge(u.rol);
                  const isCurrent = currentUser?.id === u.id;
                  const initials = u.nombre
                    .split(' ')
                    .map(n => n[0])
                    .join('')
                    .substring(0, 2)
                    .toUpperCase();

                  return (
                    <div
                      key={u.id}
                      className={`bg-white rounded-2xl border p-4 sm:p-5 flex flex-col justify-between transition hover:shadow-md ${
                        u.activo ? 'border-slate-200' : 'border-slate-200/60 bg-slate-50/60 opacity-80'
                      }`}
                    >
                      <div>
                        {/* Top card bar: Avatar + Names + Role Badge */}
                        <div className="flex items-start justify-between gap-2.5 mb-3">
                          <div className="flex items-start gap-3 min-w-0 flex-1">
                            <div className={`w-11 h-11 rounded-2xl text-white font-black text-sm flex items-center justify-center shrink-0 shadow-xs ${
                              u.rol === 'Desarrollador'
                                ? 'bg-gradient-to-br from-amber-500 to-orange-600'
                                : 'bg-gradient-to-br from-blue-600 to-indigo-700'
                            }`}>
                              {initials}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <h3 className="text-sm font-extrabold text-slate-900 break-words leading-snug">
                                  {u.nombre}
                                </h3>
                                {isCurrent && (
                                  <span className="text-[9px] font-black uppercase tracking-wider bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded-md shrink-0">
                                    Tú
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 font-medium break-words mt-0.5">
                                {u.cargo || (u.rol === 'Desarrollador' ? 'Desarrollador Principal' : u.rol === 'Admin' ? 'Administrador' : u.rol === 'Supervisor' ? 'Supervisor' : 'Cajero')}
                              </p>
                            </div>
                          </div>

                          <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black border shrink-0 ${badge.bg}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`}></span>
                            {badge.label}
                          </span>
                        </div>

                        {/* Details */}
                        <div className="space-y-1.5 text-xs text-slate-600 py-2 border-t border-slate-100">
                          <div className="flex items-center gap-2 break-all">
                            <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>{u.email}</span>
                          </div>
                          {u.telefono && (
                            <div className="flex items-center gap-2 truncate">
                              <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="truncate">{u.telefono}</span>
                            </div>
                          )}
                          <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                            <span>Estado:</span>
                            <button
                              type="button"
                              onClick={() => handleToggleActive(u)}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-bold text-[10px] transition cursor-pointer ${
                                u.activo
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                                  : 'bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200'
                              }`}
                              title={u.activo ? 'Clic para desactivar' : 'Clic para activar'}
                            >
                              {u.activo ? (
                                <>
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                  <span>Activo</span>
                                </>
                              ) : (
                                <>
                                  <XCircle className="w-3 h-3 text-slate-400" />
                                  <span>Inactivo</span>
                                </>
                              )}
                            </button>
                          </div>
                          {u.ultimoAcceso && (
                            <div className="text-[10px] text-slate-400">
                              Último acceso: {new Date(u.ultimoAcceso).toLocaleDateString('es-DO', { timeZone: typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Santo_Domingo' : 'America/Santo_Domingo' })} {new Date(u.ultimoAcceso).toLocaleTimeString('es-DO', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Santo_Domingo' : 'America/Santo_Domingo' })}
                            </div>
                          )}

                          {/* Ver y Cambiar Contraseña (Acceso Desarrollador / Super Admin adce807a-6a87-48b2-bad2-95b5ff17af7c) */}
                          {isSuperPrivileged && (
                            <div className="mt-2.5 p-2 rounded-xl bg-amber-50/90 border border-amber-200/90 flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <KeyRound className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                                <span className="text-[10px] font-bold text-amber-900 uppercase">Clave:</span>
                                <span className="font-mono text-xs font-black text-slate-800 truncate">
                                  {visiblePasswords[u.id] ? (u.password || '••••') : '••••••••'}
                                </span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    vibrate(10);
                                    setVisiblePasswords(prev => ({ ...prev, [u.id]: !prev[u.id] }));
                                  }}
                                  className="p-1 rounded-lg hover:bg-amber-200/70 text-amber-800 transition cursor-pointer"
                                  title={visiblePasswords[u.id] ? 'Ocultar contraseña' : 'Ver contraseña'}
                                >
                                  {visiblePasswords[u.id] ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    vibrate(10);
                                    setChangePasswordUser(u);
                                    setNewPasswordInput('');
                                    setShowNewPassword(false);
                                  }}
                                  className="text-[10px] font-extrabold text-amber-950 bg-amber-200 hover:bg-amber-300 px-2 py-0.5 rounded-lg transition shadow-2xs cursor-pointer"
                                  title="Cambiar contraseña de este usuario en Supabase"
                                >
                                  Cambiar
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Card Actions Footer */}
                      <div className="flex items-center justify-end gap-2 pt-3 mt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => openEditModal(u)}
                          className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition flex items-center gap-1.5 active:scale-95 cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>Editar</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => { vibrate(15); setDeletingUser(u); }}
                          disabled={isCurrent || u.rol === 'Desarrollador' || (!isDevSession && u.rol === 'Admin' && totalAdmins <= 1)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 active:scale-95 ${
                            isCurrent || u.rol === 'Desarrollador' || (!isDevSession && u.rol === 'Admin' && totalAdmins <= 1)
                              ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                              : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 cursor-pointer'
                          }`}
                          title={
                            isCurrent
                              ? 'No puedes eliminar tu propia sesión'
                              : u.rol === 'Desarrollador'
                              ? 'Cuenta protegida de Desarrollador'
                              : !isDevSession && u.rol === 'Admin' && totalAdmins <= 1
                              ? 'Único administrador del sistema'
                              : 'Eliminar usuario'
                          }
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Eliminar</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: ROLES Y PERMISOS */}
        {activeTab === 'roles' && (
          <div className="space-y-6">
            {/* Roles Info Cards */}
            <div className={`grid grid-cols-1 md:grid-cols-2 ${rolesInfo.length >= 4 ? 'xl:grid-cols-4' : 'lg:grid-cols-3'} gap-4`}>
              {rolesInfo.map(r => (
                <div
                  key={r.rol}
                  className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-2xs flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <span className={`w-8 h-8 rounded-xl ${r.badgeBg} text-white flex items-center justify-center font-black shadow-xs`}>
                          {r.rol === 'Desarrollador' ? (
                            <KeyRound className="w-4 h-4" />
                          ) : r.rol === 'Admin' ? (
                            <Shield className="w-4 h-4" />
                          ) : r.rol === 'Supervisor' ? (
                            <UserCheck className="w-4 h-4" />
                          ) : (
                            <CreditCard className="w-4 h-4" />
                          )}
                        </span>
                        <h3 className="font-extrabold text-base text-slate-900">{r.titulo}</h3>
                      </div>
                      <span className={`text-[10px] font-black px-2 py-0.5 rounded-full border ${r.badgeColor}`}>
                        Nivel {r.nivelAcceso}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed mb-4">
                      {r.descripcion}
                    </p>

                    <div className="space-y-2 pt-2 border-t border-slate-100">
                      <div className="text-[10px] font-black text-slate-400 uppercase tracking-wider">
                        Permisos y Capacidades:
                      </div>
                      <ul className="space-y-1.5 text-xs text-slate-600">
                        {r.permisos.map((p, idx) => {
                          const isRestr = p.startsWith('Restricción');
                          return (
                            <li key={idx} className="flex items-start gap-2">
                              {isRestr ? (
                                <Minus className="w-3.5 h-3.5 text-rose-500 mt-0.5 shrink-0" />
                              ) : (
                                <Check className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                              )}
                              <span className={isRestr ? 'text-rose-700 font-medium' : ''}>{p}</span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  </div>

                  <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                    <span>Usuarios asignados:</span>
                    <span className="font-black text-slate-800">
                      {usuarios.filter(u => u.rol === r.rol).length}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Matriz comparativa de permisos */}
            <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-2xs">
              <div className="px-5 py-4 bg-slate-50 border-b border-slate-200">
                <h3 className="text-sm font-black text-slate-900">
                  Matriz Comparativa de Permisos por Rol
                </h3>
                <p className="text-xs text-slate-500">
                  Visualiza rápidamente qué acciones están permitidas para cada perfil del sistema.
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100/70 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="py-3 px-4">Operación / Módulo</th>
                      <th className="py-3 px-4 text-center text-purple-700 bg-purple-50/50">Administrador</th>
                      <th className="py-3 px-4 text-center text-blue-700 bg-blue-50/50">Supervisor</th>
                      <th className="py-3 px-4 text-center text-emerald-700 bg-emerald-50/50">Cajero</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {matrixPermissions.map((row, i) => (
                      <tr key={i} className="hover:bg-slate-50/80 transition">
                        <td className="py-3 px-4 font-medium text-slate-800">{row.name}</td>
                        <td className="py-3 px-4 text-center bg-purple-50/20">
                          {row.admin ? (
                            <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 font-bold">
                              ✓
                            </span>
                          ) : (
                            <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-slate-100 text-slate-400">
                              ✕
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center bg-blue-50/20">
                          {row.supervisor ? (
                            <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 font-bold">
                              ✓
                            </span>
                          ) : (
                            <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-slate-100 text-slate-400">
                              ✕
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-center bg-emerald-50/20">
                          {row.cajero ? (
                            <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 font-bold">
                              ✓
                            </span>
                          ) : (
                            <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-slate-100 text-slate-400">
                              ✕
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ======================================================== */}
      {/* MODAL: CREAR / EDITAR USUARIO */}
      {/* ======================================================== */}
      {(isCreateModalOpen || editingUser) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl w-full max-w-lg max-h-[92vh] flex flex-col shadow-2xl overflow-hidden border border-slate-100">
            {/* Modal Header */}
            <div className="header-gradient px-5 sm:px-6 py-4 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center">
                  {editingUser ? <Edit2 className="w-5 h-5" /> : <UserPlus className="w-5 h-5" />}
                </div>
                <div>
                  <h3 className="font-black text-base">
                    {editingUser ? `Editar Usuario: ${editingUser.nombre}` : 'Crear Nuevo Usuario'}
                  </h3>
                  <p className="text-blue-100 text-[11px]">
                    {editingUser
                      ? 'Modifica los datos, rol o estado del usuario'
                      : 'Registra un nuevo miembro del equipo con credenciales de acceso'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsCreateModalOpen(false);
                  setEditingUser(null);
                }}
                className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4 text-white" />
              </button>
            </div>

            {/* Modal Body Form */}
            <form
              onSubmit={editingUser ? handleEditSubmit : handleCreateSubmit}
              className="p-5 sm:p-6 overflow-y-auto space-y-4 text-xs sm:text-sm"
            >
              {/* Nombre Completo */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nombre Completo <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Users className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={formNombre}
                    onChange={e => setFormNombre(e.target.value)}
                    placeholder="Ej. Carlos Santana"
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-medium"
                  />
                </div>
              </div>

              {/* Correo Electrónico */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Correo Electrónico (Acceso) <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={formEmail}
                    onChange={e => setFormEmail(e.target.value)}
                    placeholder="ejemplo@colmado.com"
                    className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-medium"
                  />
                </div>
              </div>

              {/* Contraseña */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Contraseña de Ingreso {editingUser ? '(opcional)' : <span className="text-rose-500">*</span>}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={formPassword}
                    onChange={e => setFormPassword(e.target.value)}
                    placeholder={editingUser ? 'Dejar en blanco para conservar actual' : 'Mínimo 4 caracteres (ej. 1234)'}
                    className="w-full pl-9 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 font-medium"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {!editingUser && (
                  <p className="text-[10px] text-slate-400 mt-1">
                    Por defecto: <span className="font-bold text-slate-600">1234</span>
                  </p>
                )}
              </div>

              {/* Selector de Rol */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Rol y Nivel de Acceso <span className="text-rose-500">*</span>
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['Cajero', 'Supervisor', 'Admin'] as RolUsuario[]).map(r => {
                    const isSelected = formRol === r;
                    const badge = getRoleBadge(r);
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => { vibrate(10); setFormRol(r); }}
                        className={`p-3 rounded-2xl border text-left transition cursor-pointer flex flex-col justify-between ${
                          isSelected
                            ? `${badge.bg} ring-2 ring-blue-500 font-extrabold shadow-xs`
                            : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between w-full mb-1">
                          <span className="font-extrabold text-xs">{r}</span>
                          {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />}
                        </div>
                        <span className="text-[10px] opacity-80 leading-tight">
                          {r === 'Admin' ? 'Control total' : r === 'Supervisor' ? 'Operaciones' : 'Caja y cobros'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Teléfono y Cargo */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Teléfono / WhatsApp (Opcional)
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="tel"
                      value={formTelefono}
                      onChange={e => setFormTelefono(e.target.value)}
                      placeholder="809-555-0101"
                      className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Puesto / Cargo (Opcional)
                  </label>
                  <div className="relative">
                    <Briefcase className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={formCargo}
                      onChange={e => setFormCargo(e.target.value)}
                      placeholder="Ej. Cajero Turno Mañana"
                      className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                </div>
              </div>

              {/* Estado Activo / Inactivo */}
              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 flex items-center justify-between">
                <div>
                  <div className="font-bold text-xs text-slate-800">Estado del Usuario</div>
                  <div className="text-[11px] text-slate-500">
                    {formActivo ? 'Usuario habilitado para iniciar sesión' : 'Acceso bloqueado en el sistema'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setFormActivo(!formActivo)}
                  className={`w-12 h-6 rounded-full transition-colors relative cursor-pointer ${
                    formActivo ? 'bg-emerald-500' : 'bg-slate-300'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white shadow-md transform transition-transform ${
                      formActivo ? 'translate-x-6' : 'translate-x-0.5'
                    } top-0.5 absolute`}
                  />
                </button>
              </div>

              {/* Buttons */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setIsCreateModalOpen(false);
                    setEditingUser(null);
                  }}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 transition cursor-pointer text-xs"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={formSubmitting}
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black shadow-md shadow-blue-500/25 transition cursor-pointer text-xs flex items-center gap-2 active:scale-95 disabled:opacity-50"
                >
                  {formSubmitting ? (
                    <span>Guardando...</span>
                  ) : editingUser ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Guardar Cambios</span>
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-4 h-4" />
                      <span>Crear Usuario</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: CONFIRMACIÓN DE ELIMINAR USUARIO */}
      {/* ======================================================== */}
      {deletingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl w-full max-w-md p-6 shadow-2xl border border-slate-100 text-center">
            <div className="w-14 h-14 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-7 h-7" />
            </div>

            <h3 className="text-lg font-black text-slate-900">
              ¿Eliminar Usuario?
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Esta acción eliminará de forma permanente el acceso al sistema para:
            </p>

            <div className="my-4 p-3 bg-slate-50 rounded-2xl border border-slate-200 text-left">
              <div className="font-extrabold text-sm text-slate-900">{deletingUser.nombre}</div>
              <div className="text-xs text-slate-500">{deletingUser.email}</div>
              <div className="text-[11px] font-bold text-blue-600 mt-1">Rol: {deletingUser.rol}</div>
            </div>

            <div className="grid grid-cols-2 gap-3 mt-6">
              <button
                type="button"
                onClick={() => setDeletingUser(null)}
                className="py-2.5 px-4 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 transition cursor-pointer text-xs"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                disabled={formSubmitting}
                className="py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black shadow-md shadow-rose-500/25 transition cursor-pointer text-xs active:scale-95 disabled:opacity-50"
              >
                {formSubmitting ? 'Eliminando...' : 'Sí, Eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: RESTABLECER VALORES POR DEFECTO */}
      {/* ======================================================== */}
      {isResetConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl w-full max-w-md p-6 shadow-2xl border border-slate-100 text-center">
            <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-600 flex items-center justify-center mx-auto mb-4">
              <RotateCcw className="w-7 h-7" />
            </div>

            <h3 className="text-lg font-black text-slate-900">
              ¿Restablecer Usuarios Demo?
            </h3>
            <p className="text-xs text-slate-500 mt-2">
              Se restaurarán las 3 cuentas de ejemplo iniciales (Administrador, Supervisor y Cajero) con contraseña <b>1234</b>.
            </p>

            <div className="grid grid-cols-2 gap-3 mt-6">
              <button
                type="button"
                onClick={() => setIsResetConfirmOpen(false)}
                className="py-2.5 px-4 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 transition cursor-pointer text-xs"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleResetDefaults}
                className="py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black shadow-md shadow-amber-500/25 transition cursor-pointer text-xs active:scale-95"
              >
                Restablecer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: CAMBIAR CONTRASEÑA (SUPER ADMIN / DESARROLLADOR) */}
      {/* ======================================================== */}
      {changePasswordUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl w-full max-w-md p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-base text-slate-900">Cambiar Contraseña</h3>
                  <p className="text-xs text-slate-500">{changePasswordUser.nombre}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setChangePasswordUser(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleChangePasswordSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nueva Contraseña para {changePasswordUser.nombre}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    autoFocus
                    value={newPasswordInput}
                    onChange={e => setNewPasswordInput(e.target.value)}
                    placeholder="Escribe la nueva contraseña"
                    className="w-full pl-9 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-xs sm:text-sm font-medium"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-amber-700 mt-1.5 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  Se actualizará directamente en la base de datos Supabase.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setChangePasswordUser(null)}
                  className="py-2.5 px-4 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 transition cursor-pointer text-xs"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={changePasswordSubmitting || !newPasswordInput.trim()}
                  className="py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black shadow-md shadow-amber-500/25 transition cursor-pointer text-xs active:scale-95 disabled:opacity-50"
                >
                  {changePasswordSubmitting ? 'Guardando...' : 'Guardar Clave'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
