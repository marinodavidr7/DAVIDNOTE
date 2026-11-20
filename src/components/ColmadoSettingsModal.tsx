import React, { useState, useEffect } from 'react';
import {
  Store,
  MapPin,
  Phone,
  Clock,
  Calendar,
  MessageCircle,
  FileText,
  X,
  Save,
  RotateCcw,
  CheckCircle2,
  Eye,
  ShoppingBag,
  FileSpreadsheet,
  Loader2,
  Bell,
  Volume2,
  VolumeX,
  Vibrate,
  AlertTriangle,
  DollarSign,
  UserPlus,
  Sparkles,
  Mail
} from 'lucide-react';
import { DatosColmado } from '../types';
import { store } from '../services/storeService';
import {
  notificationService,
  NotificationPreferences,
  DEFAULT_NOTIFICATION_PREFERENCES
} from '../services/notificationService';

interface ColmadoSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (datos: DatosColmado) => void;
  vistaTablaMovimientos?: boolean;
  onToggleVistaTabla?: (val: boolean) => void;
  initialTab?: 'formulario' | 'notificaciones' | 'preview';
  onOpenEmailReports?: () => void;
}

export const ColmadoSettingsModal: React.FC<ColmadoSettingsModalProps> = ({
  isOpen,
  onClose,
  onSaved,
  vistaTablaMovimientos = false,
  onToggleVistaTabla,
  initialTab = 'formulario',
  onOpenEmailReports
}) => {
  const [formData, setFormData] = useState<DatosColmado>(store.getDatosColmado());
  const [tab, setTab] = useState<'formulario' | 'notificaciones' | 'preview'>(initialTab);
  const [isSaved, setIsSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [tablaView, setTablaView] = useState(vistaTablaMovimientos);
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences>(() =>
    notificationService.getPreferences()
  );
  const [permStatus, setPermStatus] = useState<NotificationPermission>(() =>
    notificationService.getPermissionStatus()
  );
  const [testSuccess, setTestSuccess] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setFormData(store.getDatosColmado());
      setIsSaved(false);
      setIsSaving(false);
      setTablaView(vistaTablaMovimientos);
      setNotifPrefs(notificationService.getPreferences());
      setPermStatus(notificationService.getPermissionStatus());
      setTab(initialTab);
    }
  }, [isOpen, vistaTablaMovimientos, initialTab]);

  if (!isOpen) return null;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleTogglePref = (key: keyof NotificationPreferences) => {
    const updated = notificationService.updatePreferences({
      [key]: !notifPrefs[key]
    });
    setNotifPrefs(updated);
  };

  const handleSetAllPrefs = (enabled: boolean) => {
    const updated = notificationService.updatePreferences({
      recibirAlertasConsumo: enabled,
      recibirAlertasAbono: enabled,
      recibirAlertasLimite: enabled,
      recibirAlertasClientes: enabled,
      sonidoAlerta: enabled,
      vibracionAlerta: enabled,
    });
    setNotifPrefs(updated);
  };

  const handleRequestPermission = async () => {
    const res = await notificationService.requestPermission();
    setPermStatus(res);
  };

  const handleTestAlert = async () => {
    notificationService.playChime();
    setTestSuccess(true);
    await notificationService.sendNotification({
      tipo: 'consumo',
      titulo: '🔔 Prueba de Notificación de Consumo',
      cuerpo: 'Esta es una prueba de alerta en Colmapp. Tus preferencias están funcionando correctamente.',
      targetRol: 'admin',
      clienteNombre: 'Cliente de Prueba',
      monto: 150
    });
    setTimeout(() => {
      setTestSuccess(false);
    }, 3000);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    try {
      const updated = await store.actualizarDatosColmado(formData);
      setIsSaved(true);
      onSaved(updated);
      setTimeout(() => {
        onClose();
      }, 500);
    } catch (err) {
      console.error('Error al guardar datos:', err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = () => {
    const defaultData: DatosColmado = {
      nombre: 'Súper Colmado DAVID',
      slogan: 'Tu colmado de confianza',
      direccion: 'Calle Principal #45, Ensanche La Fe, Santo Domingo, D.N.',
      telefono: '829-555-0101',
      whatsapp: '829-555-0101',
      horario: '6:30 AM - 11:00 PM',
      diasAtencion: 'Lunes a Domingo',
      rnc: '131-98765-4',
      etiquetaCliente: 'Cliente VIP',
      nota: '¡Gracias por su preferencia! Servicio a domicilio disponible.'
    };
    setFormData(defaultData);
    const resetPrefs = notificationService.updatePreferences(DEFAULT_NOTIFICATION_PREFERENCES);
    setNotifPrefs(resetPrefs);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col max-h-[90vh] border border-slate-100">
        
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-700 via-blue-800 to-indigo-900 p-5 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center border border-white/20">
              <Store className="w-6 h-6 text-yellow-300" />
            </div>
            <div>
              <h2 className="text-lg font-black tracking-tight">Ajustes del Colmado</h2>
              <p className="text-xs text-blue-200">
                Identidad, horarios y control de notificaciones y alertas
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-slate-200 px-5 pt-3 bg-slate-50 gap-2 sm:gap-4 overflow-x-auto">
          <button
            type="button"
            onClick={() => setTab('formulario')}
            className={`pb-3 text-xs font-bold transition border-b-2 flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              tab === 'formulario'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Store className="w-4 h-4" />
            Datos Oficiales
          </button>

          <button
            type="button"
            onClick={() => setTab('notificaciones')}
            className={`pb-3 text-xs font-bold transition border-b-2 flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              tab === 'notificaciones'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Bell className="w-4 h-4 text-indigo-600" />
            Notificaciones y Alertas
            {!notifPrefs.recibirAlertasConsumo && (
              <span className="w-2 h-2 rounded-full bg-amber-500 ml-0.5" title="Consumos silenciados" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setTab('preview')}
            className={`pb-3 text-xs font-bold transition border-b-2 flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              tab === 'preview'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Eye className="w-4 h-4" />
            Vista Previa Ficha
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'formulario' && (
            <form id="colmado-settings-form" onSubmit={handleSave} className="space-y-4">
              
              {/* Nombre y Slogan */}
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80 space-y-3">
                <span className="text-[11px] font-black uppercase text-blue-800 tracking-wider flex items-center gap-1">
                  <Store className="w-3.5 h-3.5" /> Identidad del Negocio
                </span>
                
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nombre del Colmado *
                  </label>
                  <input
                    type="text"
                    name="nombre"
                    required
                    value={formData.nombre}
                    onChange={handleChange}
                    placeholder="Ej. Súper Colmado DAVID"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-blue-500 bg-white text-sm text-slate-900 font-medium"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Slogan o Frase Identificativa
                  </label>
                  <input
                    type="text"
                    name="slogan"
                    value={formData.slogan}
                    onChange={handleChange}
                    placeholder="Ej. Tu colmado de confianza"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-blue-500 bg-white text-sm text-slate-900 font-medium"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Etiqueta de Cliente en la App
                  </label>
                  <input
                    type="text"
                    name="etiquetaCliente"
                    value={formData.etiquetaCliente || ''}
                    onChange={handleChange}
                    placeholder="Ej. Cliente VIP, Vecino Distinguido"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-blue-500 bg-white text-sm text-slate-900 font-medium"
                  />
                </div>
              </div>

              {/* Ubicación y Teléfonos */}
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80 space-y-3">
                <span className="text-[11px] font-black uppercase text-blue-800 tracking-wider flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" /> Ubicación y Contacto
                </span>
                
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Dirección Física Completa *
                  </label>
                  <input
                    type="text"
                    name="direccion"
                    required
                    value={formData.direccion}
                    onChange={handleChange}
                    placeholder="Ej. Calle Principal #45, Ensanche La Fe, Santo Domingo"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-blue-500 bg-white text-sm text-slate-900 font-medium"
                  />
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
                      <Phone className="w-3 h-3 text-blue-600" /> Teléfono Fijo / Móvil *
                    </label>
                    <input
                      type="text"
                      name="telefono"
                      required
                      value={formData.telefono}
                      onChange={handleChange}
                      placeholder="Ej. 829-555-0101"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-blue-500 bg-white text-sm text-slate-900 font-medium"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
                      <MessageCircle className="w-3 h-3 text-emerald-600" /> WhatsApp Oficial
                    </label>
                    <input
                      type="text"
                      name="whatsapp"
                      value={formData.whatsapp}
                      onChange={handleChange}
                      placeholder="Ej. 829-555-0101"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-blue-500 bg-white text-sm text-slate-900 font-medium"
                    />
                  </div>
                </div>
              </div>

              {/* Horarios y Atención */}
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80 space-y-3">
                <span className="text-[11px] font-black uppercase text-blue-800 tracking-wider flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" /> Horarios de Servicio
                </span>
                
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Horario Diario *
                    </label>
                    <input
                      type="text"
                      name="horario"
                      required
                      value={formData.horario}
                      onChange={handleChange}
                      placeholder="Ej. 6:30 AM - 11:00 PM"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-blue-500 bg-white text-sm text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-blue-600" /> Días de Atención
                    </label>
                    <input
                      type="text"
                      name="diasAtencion"
                      value={formData.diasAtencion}
                      onChange={handleChange}
                      placeholder="Ej. Lunes a Domingo"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-blue-500 bg-white text-sm text-slate-900"
                    />
                  </div>
                </div>
              </div>

              {/* RNC y Notas del Recibo */}
              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200/80 space-y-3">
                <span className="text-[11px] font-black uppercase text-blue-800 tracking-wider flex items-center gap-1">
                  <FileText className="w-3.5 h-3.5" /> RNC y Notas de Recibo
                </span>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    RNC / Registro Mercantil (Opcional)
                  </label>
                  <input
                    type="text"
                    name="rnc"
                    value={formData.rnc || ''}
                    onChange={handleChange}
                    placeholder="Ej. 131-98765-4"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-blue-500 bg-white text-sm text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Mensaje de Agradecimiento / Nota al Pie
                  </label>
                  <textarea
                    name="nota"
                    rows={2}
                    value={formData.nota || ''}
                    onChange={handleChange}
                    placeholder="Texto que saldrá al final de los recibos de fiado o abono"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:outline-hidden focus:ring-2 focus:ring-blue-500 bg-white text-xs text-slate-900"
                  />
                </div>

                {/* Preferencias de Visualización */}
                <div className="pt-3 border-t border-slate-200">
                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl flex items-center justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0 mt-0.5">
                        <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                      </div>
                      <div className="space-y-0.5">
                        <div className="text-xs font-bold text-slate-800">
                          Movimientos en Hoja de Cálculo
                        </div>
                        <div className="text-[11px] text-slate-500 leading-tight">
                          Ver los fiados y abonos en tabla cuadriculada estilo Excel / Sheets.
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const newVal = !tablaView;
                        setTablaView(newVal);
                        localStorage.setItem('colmado_vista_tabla_movimientos', String(newVal));
                        onToggleVistaTabla?.(newVal);
                      }}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                        tablaView ? 'bg-emerald-600' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                          tablaView ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </div>
            </form>
          )}

          {/* TAB 2: AJUSTES DE NOTIFICACIONES Y ALERTAS */}
          {tab === 'notificaciones' && (
            <div className="space-y-5 animate-in fade-in duration-150">
              <div className="bg-indigo-50 border border-indigo-100 p-4 rounded-2xl">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm shadow-indigo-500/20">
                    <Bell className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-sm font-bold text-indigo-950">
                      Configuración de Notificaciones Push y Alertas
                    </h3>
                    <p className="text-xs text-indigo-700/90 mt-0.5 leading-relaxed">
                      Personaliza las alertas que emite Colmapp. Puedes activar o desactivar avisos individuales de fiados, abonos, límites de crédito y efectos sonoros.
                    </p>
                  </div>
                </div>
              </div>

              {/* Estado del Permiso Push en el Dispositivo */}
              <div className={`p-3.5 rounded-2xl border transition-all ${
                permStatus === 'granted'
                  ? 'bg-emerald-50/80 border-emerald-200'
                  : permStatus === 'denied'
                  ? 'bg-rose-50 border-rose-200'
                  : 'bg-amber-50/80 border-amber-200'
              }`}>
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                      permStatus === 'granted'
                        ? 'bg-emerald-600 text-white'
                        : permStatus === 'denied'
                        ? 'bg-rose-600 text-white'
                        : 'bg-amber-600 text-white'
                    }`}>
                      <Bell className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5 flex-wrap">
                        <span>Permiso del Sistema:</span>
                        <span className={`px-2 py-0.5 text-[11px] font-bold rounded-full ${
                          permStatus === 'granted'
                            ? 'bg-emerald-100 text-emerald-800'
                            : permStatus === 'denied'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}>
                          {permStatus === 'granted'
                            ? '✓ Autorizado'
                            : permStatus === 'denied'
                            ? '✕ Bloqueado en Navegador'
                            : '⏳ Pendiente de Aprobación'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 mt-0.5 leading-tight">
                        {permStatus === 'granted'
                          ? 'Las notificaciones push del sistema están listas y activas en este dispositivo.'
                          : permStatus === 'denied'
                          ? 'Las alertas están bloqueadas por el navegador. Habilítalas en el icono del candado en la barra de URL.'
                          : 'Haz clic para permitir que el dispositivo muestre alertas cuando Colmapp esté en segundo plano.'}
                      </p>
                    </div>
                  </div>

                  {permStatus !== 'granted' && (
                    <button
                      type="button"
                      onClick={handleRequestPermission}
                      className="px-3.5 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm transition shrink-0 cursor-pointer text-center"
                    >
                      Habilitar Permiso
                    </button>
                  )}
                </div>
              </div>

              {/* Botones de acción rápida */}
              <div className="flex items-center justify-between gap-2 px-1">
                <span className="text-[11px] font-black uppercase text-slate-500 tracking-wider flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                  Alertas Específicas
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSetAllPrefs(true)}
                    className="text-[11px] font-bold text-blue-600 hover:text-blue-800 hover:underline cursor-pointer"
                  >
                    Activar todas
                  </button>
                  <span className="text-slate-300">|</span>
                  <button
                    type="button"
                    onClick={() => handleSetAllPrefs(false)}
                    className="text-[11px] font-bold text-slate-500 hover:text-slate-700 hover:underline cursor-pointer"
                  >
                    Silenciar todas
                  </button>
                </div>
              </div>

              {/* Categorías de Notificaciones */}
              <div className="space-y-3">
                {/* 1. Alertas de Consumos y Fiados */}
                <div className="p-3.5 bg-white border border-slate-200 rounded-2xl flex items-center justify-between gap-3 shadow-2xs hover:border-slate-300 transition">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0 mt-0.5">
                      <ShoppingBag className="w-5 h-5 text-amber-600" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-800">
                        Alertas de Consumos y Fiados
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 leading-tight">
                        Avisar en tiempo real cuando se registre una compra o fiado de un cliente.
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTogglePref('recibirAlertasConsumo')}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                      notifPrefs.recibirAlertasConsumo ? 'bg-amber-500' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                        notifPrefs.recibirAlertasConsumo ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* 2. Alertas de Abonos y Pagos */}
                <div className="p-3.5 bg-white border border-slate-200 rounded-2xl flex items-center justify-between gap-3 shadow-2xs hover:border-slate-300 transition">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0 mt-0.5">
                      <DollarSign className="w-5 h-5 text-emerald-600" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-800">
                        Alertas de Abonos y Pagos
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 leading-tight">
                        Notificar cuando se acredite un pago al saldo de un cliente.
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTogglePref('recibirAlertasAbono')}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                      notifPrefs.recibirAlertasAbono ? 'bg-emerald-600' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                        notifPrefs.recibirAlertasAbono ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* 3. Alertas de Límite de Crédito */}
                <div className="p-3.5 bg-white border border-slate-200 rounded-2xl flex items-center justify-between gap-3 shadow-2xs hover:border-slate-300 transition">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-red-100 text-red-800 flex items-center justify-center shrink-0 mt-0.5">
                      <AlertTriangle className="w-5 h-5 text-red-600" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-800">
                        Alertas de Límite de Crédito
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 leading-tight">
                        Avisos urgentes si una cuenta supera o alcanza su tope máximo de fiado.
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTogglePref('recibirAlertasLimite')}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                      notifPrefs.recibirAlertasLimite ? 'bg-red-600' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                        notifPrefs.recibirAlertasLimite ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* 4. Nuevos Clientes y Autorizados */}
                <div className="p-3.5 bg-white border border-slate-200 rounded-2xl flex items-center justify-between gap-3 shadow-2xs hover:border-slate-300 transition">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-indigo-100 text-indigo-800 flex items-center justify-center shrink-0 mt-0.5">
                      <UserPlus className="w-5 h-5 text-indigo-600" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-800">
                        Nuevos Clientes y Autorizados
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 leading-tight">
                        Avisar cuando se dé de alta una nueva cuenta o un nuevo familiar autorizado.
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTogglePref('recibirAlertasClientes')}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                      notifPrefs.recibirAlertasClientes ? 'bg-indigo-600' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                        notifPrefs.recibirAlertasClientes ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Ajustes de Sonido y Vibración */}
              <div className="space-y-3 pt-2 border-t border-slate-200">
                <span className="text-[11px] font-black uppercase text-slate-500 tracking-wider flex items-center gap-1.5 px-1">
                  <Volume2 className="w-3.5 h-3.5 text-blue-600" />
                  Efectos Sonoros y Hápticos
                </span>

                {/* Tono Sonoro */}
                <div className="p-3.5 bg-white border border-slate-200 rounded-2xl flex items-center justify-between gap-3 shadow-2xs hover:border-slate-300 transition">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-800 flex items-center justify-center shrink-0 mt-0.5">
                      {notifPrefs.sonidoAlerta ? (
                        <Volume2 className="w-5 h-5 text-blue-600" />
                      ) : (
                        <VolumeX className="w-5 h-5 text-slate-400" />
                      )}
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-800">
                        Sonido de Alerta (Chime Suave)
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 leading-tight">
                        Reproduce un timbre de dos tonos amigable al recibir un aviso.
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTogglePref('sonidoAlerta')}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                      notifPrefs.sonidoAlerta ? 'bg-blue-600' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                        notifPrefs.sonidoAlerta ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* Vibración */}
                <div className="p-3.5 bg-white border border-slate-200 rounded-2xl flex items-center justify-between gap-3 shadow-2xs hover:border-slate-300 transition">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-teal-100 text-teal-800 flex items-center justify-center shrink-0 mt-0.5">
                      <Vibrate className="w-5 h-5 text-teal-600" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-slate-800">
                        Vibración en Dispositivo Móvil
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 leading-tight">
                        Vibración háptica suave al recibir notificaciones en teléfonos y tablets.
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleTogglePref('vibracionAlerta')}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden ${
                      notifPrefs.vibracionAlerta ? 'bg-teal-600' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                        notifPrefs.vibracionAlerta ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Botón de Prueba */}
              <div className="pt-2 space-y-3">
                <button
                  type="button"
                  onClick={handleTestAlert}
                  className="w-full py-2.5 px-4 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer shadow-2xs"
                >
                  <Bell className="w-4 h-4 text-indigo-600" />
                  <span>Probar Notificación y Sonido Ahora</span>
                  {testSuccess && (
                    <span className="text-[10px] bg-emerald-600 text-white font-bold px-2 py-0.5 rounded-full ml-1 animate-in zoom-in-75">
                      ¡Probado con éxito!
                    </span>
                  )}
                </button>

                {onOpenEmailReports && (
                  <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-2xl flex items-center justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                        <Mail className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-800">
                          Reportes Quincenales por Gmail
                        </div>
                        <div className="text-[11px] text-slate-600 mt-0.5 leading-tight">
                          Configura tu correo destino y envía resúmenes cada quincena (1–15 y 16–fin).
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenEmailReports();
                      }}
                      className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition shrink-0 cursor-pointer"
                    >
                      Configurar
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: VISTA PREVIA DE LA FICHA */}
          {tab === 'preview' && (
            <div className="space-y-4">
              <div className="bg-gradient-to-b from-blue-900 via-blue-800 to-indigo-950 text-white rounded-3xl p-5 shadow-xl relative overflow-hidden">
                <div className="w-14 h-14 bg-white/20 rounded-2xl flex items-center justify-center mb-3">
                  <ShoppingBag className="w-8 h-8 text-yellow-300" />
                </div>
                <h3 className="text-xl font-black">{formData.nombre}</h3>
                <p className="text-yellow-300 text-xs font-bold">{formData.slogan}</p>
                {formData.rnc && (
                  <span className="inline-block mt-1 text-[10px] bg-white/10 px-2 py-0.5 rounded-full text-blue-200">
                    RNC: {formData.rnc}
                  </span>
                )}

                <div className="mt-4 pt-3 border-t border-white/10 space-y-2 text-xs text-blue-100">
                  <div className="flex items-start gap-2">
                    <MapPin className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{formData.direccion}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <Phone className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>Tel: {formData.telefono}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <MessageCircle className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>WhatsApp: {formData.whatsapp}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-cyan-400 shrink-0" />
                    <span>{formData.horario} ({formData.diasAtencion})</span>
                  </div>
                </div>
              </div>

              {/* Simulación de Recibo Térmico */}
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-slate-800 text-xs font-mono space-y-1 shadow-inner">
                <div className="text-center font-bold text-sm text-slate-900">{formData.nombre.toUpperCase()}</div>
                <div className="text-center text-[10px] text-slate-600">{formData.slogan}</div>
                <div className="text-center text-[10px] text-slate-600">{formData.direccion}</div>
                <div className="text-center text-[10px] text-slate-600">Tel: {formData.telefono} · {formData.horario}</div>
                {formData.rnc && (
                  <div className="text-center text-[10px] text-slate-600">RNC: {formData.rnc}</div>
                )}
                <div className="border-t border-dashed border-slate-300 my-2 pt-1 text-center text-[11px] font-bold">
                  *** COMPROBANTE DE COMPRA ***
                </div>
                <div className="flex justify-between text-[11px]">
                  <span>TOTAL:</span>
                  <span className="font-bold">RD$ 1,250.00</span>
                </div>
                <div className="border-t border-dashed border-slate-300 my-2 pt-1 text-center text-[10px] text-slate-500 italic">
                  {formData.nota || '¡Gracias por su compra!'}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <button
            type="button"
            onClick={handleReset}
            className="px-3 py-2 text-xs font-bold text-slate-600 hover:text-slate-900 flex items-center gap-1.5 transition rounded-xl hover:bg-slate-200/60 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restablecer
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-xs font-bold text-slate-600 hover:text-slate-900 transition rounded-xl hover:bg-slate-200/60 cursor-pointer"
            >
              Cerrar
            </button>

            {tab === 'formulario' ? (
              <button
                type="submit"
                form="colmado-settings-form"
                disabled={isSaving}
                className={`px-5 py-2.5 rounded-xl font-bold text-xs text-white flex items-center gap-2 shadow-lg transition active:scale-98 cursor-pointer ${
                  isSaved
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : isSaving
                    ? 'bg-blue-400 cursor-not-allowed opacity-90'
                    : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                {isSaved ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    ¡Guardado!
                  </>
                ) : isSaving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Guardando...
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    Guardar Datos
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl font-bold text-xs text-white bg-blue-600 hover:bg-blue-700 shadow-lg transition active:scale-98 cursor-pointer flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                Listo
              </button>
            )}
          </div>
        </div>

      </div>
    </div>
  );
};
