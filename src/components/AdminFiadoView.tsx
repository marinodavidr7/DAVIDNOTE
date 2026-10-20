import React from 'react';
import { ArrowLeft, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { ClienteCalculado } from '../types';
import { formatoMoneda } from '../utils/paymentCycle';

interface AutorizadoOpcion {
  id: number;
  nombre: string;
  parentesco?: string;
}

interface AdminFiadoViewProps {
  clientes: ClienteCalculado[];
  clienteId: string;
  onClienteChange: (id: string) => void;
  autorizados: AutorizadoOpcion[];
  autorizadoId: string;
  onAutorizadoChange: (id: string) => void;
  clienteSeleccionado: ClienteCalculado | null;
  monto: string;
  onMontoChange: (monto: string) => void;
  observaciones: string;
  onObservacionesChange: (obs: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  isSubmitting: boolean;
  onVolver: () => void;
}

export const AdminFiadoView: React.FC<AdminFiadoViewProps> = ({
  clientes,
  clienteId,
  onClienteChange,
  autorizados,
  autorizadoId,
  onAutorizadoChange,
  clienteSeleccionado,
  monto,
  onMontoChange,
  observaciones,
  onObservacionesChange,
  onSubmit,
  isSubmitting,
  onVolver
}) => {
  return (
    <div className="flex-1 w-full bg-slate-50 min-h-[100dvh] lg:h-screen lg:overflow-y-auto lg:overscroll-contain main-content-scroll pb-24 relative">
      {/* Header móvil FIXED con safe-area superior */}
      <header className="fixed top-0 left-0 right-0 z-40 flex items-center justify-between gap-3 bg-blue-700 text-white p-4 shadow-md pt-[calc(1.25rem+env(safe-area-inset-top))]">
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
            <h2 className="text-base font-black leading-tight text-white truncate">Registrar Fiado</h2>
            <p className="text-[10px] text-blue-200 truncate">Nuevo consumo o vale al cliente</p>
          </div>
        </div>
      </header>

      <div className="w-full max-w-2xl lg:max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-[calc(5rem+env(safe-area-inset-top))] pb-12">
        <form onSubmit={onSubmit} className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-100 shadow-md space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
              Cliente *
            </label>
            <select
              value={clienteId}
              onChange={e => onClienteChange(e.target.value)}
              className="w-full px-4 py-3.5 border-2 border-slate-200 rounded-2xl text-sm font-semibold text-slate-800 focus:border-blue-600 focus:outline-hidden bg-white"
              required
            >
              <option value="">Seleccione cliente...</option>
              {clientes.map(c => (
                <option key={c.id} value={c.id}>
                  {c.nombre} (Debe: {formatoMoneda(c.saldo)})
                </option>
              ))}
            </select>
          </div>

          {/* Estado de línea de crédito (Verde si está al día/bajo uso, Ámbar si >= 75%, Rojo si al límite) */}
          {clienteSeleccionado && clienteSeleccionado.limite > 0 && (() => {
            const ratioUso = clienteSeleccionado.saldo / clienteSeleccionado.limite;
            const cercaDelLimite = !clienteSeleccionado.alLimite && ratioUso >= 0.75;
            return (
              <div
                className={`p-3 rounded-2xl text-xs flex items-start gap-2 ${
                  clienteSeleccionado.alLimite
                    ? 'bg-red-50 text-red-900 border border-red-200'
                    : cercaDelLimite
                      ? 'bg-amber-50 text-amber-900 border border-amber-200'
                      : 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                }`}
              >
                {clienteSeleccionado.alLimite || cercaDelLimite ? (
                  <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600" />
                )}
                <div>
                  <strong>
                    {clienteSeleccionado.alLimite
                      ? 'Cliente al límite:'
                      : cercaDelLimite
                        ? 'Cerca del límite:'
                        : 'Crédito disponible:'}
                  </strong>{' '}
                  Debe {formatoMoneda(clienteSeleccionado.saldo)} de{' '}
                  {formatoMoneda(clienteSeleccionado.limite)} (Disponible:{' '}
                  {formatoMoneda(clienteSeleccionado.disponible)}).
                </div>
              </div>
            );
          })()}

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5 flex items-center justify-between">
              <span>¿Quién vino a comprar? (Autorizado) *</span>
              {clienteId && (
                <span className="text-[10px] text-blue-600 font-bold">
                  ⭐ El Titular está preseleccionado
                </span>
              )}
            </label>
            <select
              value={autorizadoId}
              onChange={e => onAutorizadoChange(e.target.value)}
              className="w-full px-4 py-3.5 border-2 border-slate-200 rounded-2xl text-sm font-semibold text-slate-800 focus:border-blue-600 focus:outline-hidden bg-white"
              required
            >
              <option value="">
                {clienteId ? 'Seleccione quién compra...' : 'Seleccione cliente primero'}
              </option>
              {autorizados.map(a => (
                <option key={a.id} value={a.id}>
                  {a.parentesco?.toLowerCase() === 'titular'
                    ? `⭐ ${a.nombre} (Titular de la cuenta)`
                    : `${a.nombre} (${a.parentesco})`}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
              Monto (RD$) *
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={monto}
              onChange={e => onMontoChange(e.target.value)}
              placeholder="0.00"
              className="w-full px-4 py-3.5 border-2 border-slate-200 rounded-2xl text-2xl font-black text-slate-900 focus:border-blue-600 focus:outline-hidden"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
              Observaciones / Artículos (Opcional)
            </label>
            <textarea
              value={observaciones}
              onChange={e => onObservacionesChange(e.target.value)}
              placeholder="Ej. Arroz, aceite, salami..."
              rows={2}
              className="w-full px-4 py-3 border-2 border-slate-200 rounded-2xl text-sm text-slate-800 focus:border-blue-600 focus:outline-hidden resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-4 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-2xl text-base shadow-lg transition active:scale-98 disabled:opacity-50"
          >
            {isSubmitting ? 'Guardando Fiado...' : 'Guardar Fiado'}
          </button>
        </form>
      </div>
    </div>
  );
};
