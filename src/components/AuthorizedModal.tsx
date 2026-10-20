import React, { useState, useEffect } from 'react';
import { X, UserPlus, Users } from 'lucide-react';
import { Autorizado } from '../types';

interface AuthorizedModalProps {
  isOpen: boolean;
  modo: 'agregar' | 'editar';
  autorizado?: Autorizado | null;
  onClose: () => void;
  onSave: (nombre: string, parentesco: string, telefono?: string) => Promise<void>;
}

export const AuthorizedModal: React.FC<AuthorizedModalProps> = ({
  isOpen,
  modo,
  autorizado,
  onClose,
  onSave
}) => {
  const [nombre, setNombre] = useState('');
  const [parentesco, setParentesco] = useState('');
  const [telefono, setTelefono] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (modo === 'editar' && autorizado) {
      setNombre(autorizado.nombre);
      setParentesco(autorizado.parentesco);
      setTelefono(autorizado.telefono || '');
    } else {
      setNombre('');
      setParentesco('');
      setTelefono('');
    }
  }, [modo, autorizado, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nombre.trim() || !parentesco.trim()) return;
    setSaving(true);
    try {
      await onSave(nombre.trim(), parentesco.trim(), telefono.trim());
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-black/60 backdrop-blur-xs p-0 lg:p-4">
      <div className="w-full max-w-md bg-white rounded-t-3xl lg:rounded-3xl shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col animate-in slide-in-from-bottom lg:zoom-in-95 duration-200">
        {/* Header con safe-area superior */}
        <div className="p-5 sm:p-6 text-center text-white bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 relative shrink-0 pt-[calc(1.25rem+env(safe-area-inset-top))]">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-[calc(0.75rem+env(safe-area-inset-top))] right-4 w-9 h-9 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center transition active:scale-95 cursor-pointer touch-manipulation"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center mx-auto mb-2 shadow-inner">
            {modo === 'agregar' ? <UserPlus className="w-6 h-6" /> : <Users className="w-6 h-6" />}
          </div>
          <div className="text-[11px] font-bold uppercase tracking-widest text-blue-200">
            {modo === 'agregar' ? 'Nuevo Autorizado' : 'Editar Autorizado'}
          </div>
          <div className="text-lg font-black mt-0.5 truncate">
            {modo === 'agregar' ? 'Persona que puede retirar fiado' : autorizado?.nombre}
          </div>
        </div>

        {/* Formulario con scroll independiente para cuando el teclado está abierto */}
        <form id="authorized-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
              Nombre completo *
            </label>
            <input
              type="text"
              value={nombre}
              onChange={e => setNombre(e.target.value)}
              placeholder="Ej. Juan Pérez"
              className="w-full px-4 py-3.5 border-2 border-slate-200 rounded-2xl text-base font-semibold text-slate-800 focus:border-blue-600 focus:outline-hidden"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
              Parentesco o relación *
            </label>
            <input
              type="text"
              value={parentesco}
              onChange={e => setParentesco(e.target.value)}
              placeholder="Ej. Esposa, Hijo, Madre, Empleado..."
              className="w-full px-4 py-3.5 border-2 border-slate-200 rounded-2xl text-base font-semibold text-slate-800 focus:border-blue-600 focus:outline-hidden"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
              Teléfono (opcional)
            </label>
            <input
              type="tel"
              value={telefono}
              onChange={e => setTelefono(e.target.value)}
              placeholder="Ej. 829 000 0000"
              className="w-full px-4 py-3.5 border-2 border-slate-200 rounded-2xl text-base font-semibold text-slate-800 focus:border-blue-600 focus:outline-hidden"
            />
          </div>
        </form>

        {/* Botones inferiores con safe-area para barra de navegación Android */}
        <div className="shrink-0 p-4 border-t border-slate-100 bg-slate-50 flex gap-2.5 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-3.5 px-4 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-bold rounded-2xl text-sm transition active:scale-95 cursor-pointer touch-manipulation"
          >
            Cancelar
          </button>
          <button
            type="submit"
            form="authorized-form"
            disabled={saving}
            className="flex-1 py-3.5 px-4 bg-blue-600 hover:bg-blue-700 active:scale-95 text-white font-bold rounded-2xl text-sm shadow-md transition disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer touch-manipulation"
          >
            <UserPlus className="w-4 h-4" />
            <span>{saving ? 'Guardando...' : modo === 'agregar' ? 'Agregar +' : 'Guardar Cambios'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
