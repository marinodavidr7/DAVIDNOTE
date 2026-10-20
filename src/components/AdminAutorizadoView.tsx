import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { ClienteCalculado } from '../types';

interface AdminAutorizadoViewProps {
  clientes: ClienteCalculado[];
  clienteSeleccionado: string;
  onClienteSeleccionado: (id: string) => void;
  onVolver: () => void;
  onContinuar: () => void;
}

export const AdminAutorizadoView: React.FC<AdminAutorizadoViewProps> = ({
  clientes,
  clienteSeleccionado,
  onClienteSeleccionado,
  onVolver,
  onContinuar
}) => {
  return (
    <div className="flex-1 w-full bg-slate-50 min-h-[100dvh] lg:h-screen lg:overflow-y-auto lg:overscroll-contain main-content-scroll pb-24 relative">
      {/* Header móvil FIXED con safe-area superior */}
      <header className="fixed top-0 left-0 right-0 z-40 flex items-center justify-between gap-3 bg-purple-700 text-white p-4 shadow-md pt-[calc(1.25rem+env(safe-area-inset-top))]">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onVolver}
            className="w-10 h-10 rounded-xl bg-white/20 hover:bg-white/30 flex items-center justify-center shrink-0 transition active:scale-95 cursor-pointer"
            title="Volver"
          >
            <ArrowLeft className="w-5 h-5 text-white" />
          </button>
          <div className="min-w-0">
            <h2 className="text-base font-black leading-tight text-white truncate">Agregar Autorizado</h2>
            <p className="text-[10px] text-purple-200 truncate">Habilitar a un pariente o tercero para fiar</p>
          </div>
        </div>
      </header>

      <div className="w-full max-w-2xl lg:max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-[calc(5rem+env(safe-area-inset-top))] pb-12">
        <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-100 shadow-md space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
              Cliente Titular *
            </label>
            <select
              value={clienteSeleccionado}
              onChange={e => onClienteSeleccionado(e.target.value)}
              className="w-full px-4 py-3.5 border-2 border-slate-200 rounded-2xl text-sm font-semibold text-slate-800 focus:border-purple-600 focus:outline-hidden bg-white"
            >
              <option value="">Seleccione cliente...</option>
              {clientes.map(c => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={onContinuar}
            className="w-full py-4 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-2xl text-base shadow-lg transition"
          >
            Continuar y Agregar Persona
          </button>
        </div>
      </div>
    </div>
  );
};
