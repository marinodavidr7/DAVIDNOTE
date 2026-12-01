import React, { useState, useEffect } from 'react';
import { X, User, Phone, DollarSign, Calendar, Lock, Tag, Save, AlertCircle, Mail } from 'lucide-react';
import { Cliente } from '../types';
import { validarTelefonoRD } from '../utils/phoneValidation';
import { esEmailValido } from '../utils/clientEmailCache';

interface EditClientModalProps {
  isOpen: boolean;
  onClose: () => void;
  cliente: Cliente | null;
  onSave: (
    id: number,
    datos: {
      nombre: string;
      apodo?: string;
      telefono: string;
      email?: string;
      limite: number;
      diasPago: string;
      pin?: string;
    }
  ) => Promise<{ success: boolean; message?: string }>;
}

export const EditClientModal: React.FC<EditClientModalProps> = ({
  isOpen,
  onClose,
  cliente,
  onSave
}) => {
  const [nombre, setNombre] = useState('');
  const [apodo, setApodo] = useState('');
  const [telefono, setTelefono] = useState('');
  const [email, setEmail] = useState('');
  const [limite, setLimite] = useState('5000');
  const [diasPago, setDiasPago] = useState('15,30');
  const [pin, setPin] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (cliente) {
      setNombre(cliente.nombre || '');
      setApodo(cliente.apodo || '');
      setTelefono(cliente.telefono || '');
      setEmail(cliente.email || '');
      setLimite(String(cliente.limite ?? 5000));
      setDiasPago(cliente.diasPago || '15,30');
      setPin(cliente.pin || '');
      setError('');
    }
  }, [cliente, isOpen]);

  if (!isOpen || !cliente) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanNombre = nombre.trim();
    const valTel = validarTelefonoRD(telefono);

    if (!cleanNombre) {
      setError('El nombre completo es obligatorio.');
      return;
    }

    if (!valTel.valido) {
      setError(valTel.error || 'Ingresa un número de 10 dígitos que comience con 809, 829 u 849.');
      return;
    }

    const cleanPin = pin.trim();
    if (cleanPin && !/^\d{4}$/.test(cleanPin)) {
      setError('El PIN debe tener exactamente 4 dígitos numéricos.');
      return;
    }

    const emailLimpio = email.trim().toLowerCase();
    if (emailLimpio && !esEmailValido(emailLimpio)) {
      setError('El correo electrónico ingresado no tiene un formato válido.');
      return;
    }

    const parsedLimite = parseFloat(limite);
    const cleanLimite = isNaN(parsedLimite) || parsedLimite < 0 ? 5000 : parsedLimite;

    setSaving(true);
    try {
      const res = await onSave(cliente.id, {
        nombre: cleanNombre,
        apodo: apodo.trim() || undefined,
        telefono: valTel.limpio,
        email: emailLimpio,
        limite: cleanLimite,
        diasPago: diasPago || '15,30',
        pin: pin.trim() || undefined
      });

      if (!res.success) {
        setError(res.message || 'No se pudo guardar la información del cliente.');
      } else {
        onClose();
      }
    } catch (err: any) {
      setError(err?.message || 'Error al actualizar el cliente.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-lg w-full max-h-[92dvh] sm:max-h-[88vh] flex flex-col shadow-2xl border border-slate-100 overflow-hidden animate-in slide-in-from-bottom sm:zoom-in-95 duration-200">
        {/* Header */}
        <div className="header-gradient p-4 sm:p-5 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center text-white shrink-0">
              <User className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-black text-lg leading-tight truncate">Editar Cliente</h3>
              <p className="text-xs text-blue-200 truncate">
                {cliente.nombre} · {cliente.numeroCuenta || `ID #${cliente.id}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal"
            className="w-9 h-9 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition active:scale-95 shrink-0"
          >
            <X className="w-5 h-5 text-white" />
          </button>
        </div>

        {/* Formulario */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1 min-h-0 overscroll-contain">
            {error && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-2xl text-xs font-bold text-red-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                <span>{error}</span>
              </div>
            )}

            {/* Nombre completo */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-blue-600" />
                Nombre completo *
              </label>
              <input
                type="text"
                value={nombre}
                onChange={e => setNombre(e.target.value)}
                placeholder="Ej. Juan Pérez"
                required
                className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-200 rounded-2xl text-sm font-semibold text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-hidden transition"
              />
            </div>

            {/* Apodo / Sobrenombre */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5 flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-indigo-600" />
                Apodo / Sobrenombre (Alias)
              </label>
              <input
                type="text"
                value={apodo}
                onChange={e => setApodo(e.target.value)}
                placeholder="Ej. El Rubio, Ñangon, Doña Carmen"
                className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-200 rounded-2xl text-sm font-semibold text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-hidden transition"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Permite identificar y buscar rápidamente al cliente en el colmado.
              </p>
            </div>

            {/* Correo electrónico */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-sky-600" />
                Correo electrónico (Reportes quincenales)
              </label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="cliente@correo.com"
                className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-200 rounded-2xl text-sm font-semibold text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-hidden transition"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Opcional · recibe su estado de cuenta automático cada quincena.
              </p>
            </div>

            {/* Grid: Teléfono y Límite */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-emerald-600" />
                    Teléfono *
                  </span>
                  <span className="text-[10px] text-blue-600 font-semibold normal-case">10 dígitos</span>
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={telefono}
                  onChange={e => {
                    const digits = e.target.value.replace(/[^0-9]/g, '').slice(0, 10);
                    setTelefono(digits);
                  }}
                  placeholder="8295550101"
                  required
                  className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-200 rounded-2xl text-sm font-semibold text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-hidden transition"
                />
                {telefono && telefono.length >= 3 && !['809', '829', '849'].includes(telefono.slice(0, 3)) && (
                  <p className="text-[11px] text-red-500 font-bold mt-1">
                    El teléfono debe iniciar con 809, 829 u 849.
                  </p>
                )}
                {telefono && telefono.length > 0 && telefono.length < 10 && ['809', '829', '849'].includes(telefono.slice(0, 3)) && (
                  <p className="text-[11px] text-amber-600 font-medium mt-1">
                    Faltan {10 - telefono.length} dígitos (10 dígitos en total).
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <DollarSign className="w-3.5 h-3.5 text-blue-600" />
                    Límite fiado (RD$)
                  </span>
                  <span className="text-[10px] text-slate-400 font-normal">0 = Sin límite</span>
                </label>
                <input
                  type="number"
                  step="100"
                  min="0"
                  value={limite}
                  onChange={e => setLimite(e.target.value)}
                  placeholder="5000"
                  className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-200 rounded-2xl text-sm font-bold text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-hidden transition"
                />
              </div>
            </div>

            {/* Días de pago acordados (Fijo en 15 y 30 de cada mes o personalizado) */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-amber-600" />
                Días de pago acordados
              </label>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div className="flex-1 min-w-0">
                  <input
                    type="text"
                    value={diasPago}
                    onChange={e => setDiasPago(e.target.value)}
                    placeholder="15,30"
                    className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-200 rounded-2xl text-sm font-bold text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-hidden transition"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setDiasPago('15,30')}
                  className={`shrink-0 py-3 px-3.5 rounded-2xl font-bold text-xs transition border flex items-center justify-center gap-1.5 cursor-pointer ${
                    diasPago === '15,30' || diasPago === '15, 30'
                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                      : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5 shrink-0" />
                  <span>15 y 30 (Quincenal)</span>
                </button>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Cobro estándar establecido los días 15 y 30 de cada mes.
              </p>
            </div>

            {/* PIN de acceso */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-purple-600" />
                PIN de seguridad (4 dígitos)
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={pin}
                onChange={e => setPin(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))}
                placeholder="•••• (sin cambios)"
                className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-200 rounded-2xl text-center text-xl tracking-widest font-black text-slate-900 focus:bg-white focus:border-blue-600 focus:outline-hidden transition"
              />
              <p className="text-[11px] text-slate-400 mt-1 text-center">
                Déjalo vacío para mantener el PIN actual, o escribe 4 dígitos para reemplazarlo.
              </p>
            </div>
          </div>

          {/* Botones de acción fijos en el pie del modal */}
          <div className="p-4 bg-white border-t border-slate-100 flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="flex-1 py-3 px-4 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 py-3 px-4 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white font-bold rounded-xl text-xs shadow-md shadow-blue-500/25 transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Guardando...' : 'Guardar Cambios'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
