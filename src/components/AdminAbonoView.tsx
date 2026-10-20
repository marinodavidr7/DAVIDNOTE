import React from 'react';
import { ArrowLeft, CheckSquare, CheckCircle2 } from 'lucide-react';
import { ClienteCalculado, Movimiento } from '../types';
import { formatoMoneda } from '../utils/paymentCycle';

export interface SimulacionAbonoItem {
  deudaPendiente: number;
  aplicado: number;
  quedaPendiente: number;
  estado: 'PAGO_COMPLETO' | 'PAGO_PARCIAL' | 'SIN_CUBRIR';
}

export interface SimulacionAbono {
  resultados: Record<number, SimulacionAbonoItem>;
  countCompletos: number;
  parcialItem: { idMov: number; aplicado: number; quedaPendiente: number } | null;
  montoNum: number;
}

interface AdminAbonoViewProps {
  clientes: ClienteCalculado[];
  clienteId: string;
  onClienteChange: (id: string) => void;
  clienteSeleccionado: ClienteCalculado | null;
  monto: string;
  onMontoChange: (monto: string) => void;
  fiadosPendientes: Movimiento[];
  todosSeleccionados: boolean;
  onToggleSeleccionarTodos: () => void;
  seleccionados: number[];
  totalSeleccionados: number;
  simulacion: SimulacionAbono | null;
  onSeleccionarFiado: (idMov: number, checked: boolean) => void;
  onPonerMonto: () => void;
  observaciones: string;
  onObservacionesChange: (obs: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  isSubmitting: boolean;
  onVolver: () => void;
}

export const AdminAbonoView: React.FC<AdminAbonoViewProps> = ({
  clientes,
  clienteId,
  onClienteChange,
  clienteSeleccionado,
  monto,
  onMontoChange,
  fiadosPendientes,
  todosSeleccionados,
  onToggleSeleccionarTodos,
  seleccionados,
  totalSeleccionados,
  simulacion,
  onSeleccionarFiado,
  onPonerMonto,
  observaciones,
  onObservacionesChange,
  onSubmit,
  isSubmitting,
  onVolver
}) => {
  return (
    <div className="flex-1 w-full bg-slate-50 min-h-[100dvh] lg:h-screen lg:overflow-y-auto lg:overscroll-contain main-content-scroll pb-24 relative">
      {/* Header móvil FIXED con safe-area superior */}
      <header className="fixed top-0 left-0 right-0 z-40 flex items-center justify-between gap-3 bg-emerald-700 text-white p-4 shadow-md pt-[calc(1.25rem+env(safe-area-inset-top))]">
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
            <h2 className="text-base font-black leading-tight text-white truncate">Registrar Abono</h2>
            <p className="text-[10px] text-emerald-200 truncate">Cobro o abono a la cuenta del cliente</p>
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
              className="w-full px-4 py-3.5 border-2 border-slate-200 rounded-2xl text-sm font-semibold text-slate-800 focus:border-emerald-600 focus:outline-hidden"
              required
            >
              <option value="">Seleccione cliente...</option>
              {clientes.map(c => (
                <option key={c.id} value={c.id}>
                  {c.nombre} (Debe: {formatoMoneda(c.saldo)})
                </option>
              ))}
            </select>
            {clienteSeleccionado && (
              <p className="text-xs font-bold text-emerald-700 mt-2">
                Deuda actual: {formatoMoneda(clienteSeleccionado.saldo)}
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
              Monto del Abono (RD$) *
            </label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              max={clienteSeleccionado ? clienteSeleccionado.saldo : undefined}
              value={monto}
              onChange={e => onMontoChange(e.target.value)}
              placeholder="0.00"
              className="w-full px-4 py-3.5 border-2 border-slate-200 rounded-2xl text-2xl font-black text-slate-900 focus:border-emerald-600 focus:outline-hidden"
              required
            />
          </div>

          {clienteId && (
            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <label className="block text-xs font-bold text-slate-800 uppercase tracking-wide">
                    Seleccionar Fiados a Cobrar
                  </label>
                  <p className="text-[11px] text-slate-500">
                    Solo fiados pendientes. El abono se aplicará a las cuentas seleccionadas:
                  </p>
                </div>

                {fiadosPendientes.length > 0 && (
                  <button
                    type="button"
                    onClick={onToggleSeleccionarTodos}
                    className={`text-xs font-bold px-3 py-1.5 rounded-xl border transition flex items-center gap-1.5 shadow-2xs ${
                      todosSeleccionados
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-300 hover:bg-emerald-200'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    <CheckSquare className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{todosSeleccionados ? 'Deseleccionar Todos' : `Seleccionar Todo (${fiadosPendientes.length})`}</span>
                  </button>
                )}
              </div>

              {fiadosPendientes.length === 0 ? (
                <div className="p-3 bg-white rounded-xl border border-dashed border-slate-300 text-center text-xs text-slate-400">
                  No hay fiados pendientes de cobro para este cliente.
                </div>
              ) : (
                <>
                  {seleccionados.length > 0 && (
                    <div className="flex items-center justify-between bg-emerald-50/70 border border-emerald-200 px-3 py-2 rounded-xl text-xs">
                      <span className="font-semibold text-emerald-800">
                        {seleccionados.length} {seleccionados.length === 1 ? 'fiado seleccionado' : 'fiados seleccionados'} (Total: <span className="font-black text-emerald-900">{formatoMoneda(totalSeleccionados)}</span>)
                      </span>
                      <button
                        type="button"
                        onClick={onPonerMonto}
                        className="text-[11px] font-extrabold text-emerald-700 hover:text-emerald-900 underline ml-2"
                      >
                        Poner este monto
                      </button>
                    </div>
                  )}

                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {fiadosPendientes.map(f => {
                      const deudaActual = typeof f.saldoPendiente === 'number' ? f.saldoPendiente : f.monto;
                      const esParcialPrevio = (f.montoPagado || 0) > 0 && deudaActual < f.monto;
                      const isChecked = seleccionados.includes(f.idMov);
                      const sim = simulacion?.resultados[f.idMov];

                      return (
                        <label
                          key={f.idMov}
                          className={`flex flex-col p-3 rounded-xl border text-xs cursor-pointer transition select-none ${
                            isChecked
                              ? 'bg-emerald-50/40 border-emerald-400 ring-1 ring-emerald-300'
                              : 'bg-white border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={e => onSeleccionarFiado(f.idMov, e.target.checked)}
                                className="w-4 h-4 rounded text-emerald-600 border-slate-300 shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-black text-sm text-slate-900">
                                    {formatoMoneda(deudaActual)}
                                  </span>
                                  {esParcialPrevio && (
                                    <span className="text-[10px] font-bold bg-amber-100 text-amber-800 px-1.5 py-0.2 rounded border border-amber-200">
                                      Resta de {formatoMoneda(f.monto)}
                                    </span>
                                  )}
                                  <span className="text-[10px] text-slate-400">
                                    ({f.fechaTexto || f.fechaHora.slice(0, 10)})
                                  </span>
                                </div>
                                <div className="text-[11px] text-slate-500 truncate">
                                  {f.observaciones || 'Sin detalle'} {f.autorizadoNombre && f.autorizadoNombre !== '-' && `· ${f.autorizadoNombre}`}
                                </div>
                              </div>
                            </div>
                            <span className="text-[10px] font-mono text-slate-400 shrink-0">#{f.idMov}</span>
                          </div>

                          {/* Indicador de Simulación en Vivo según el abono digitado */}
                          {sim && (
                            <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between flex-wrap gap-1 text-[11px]">
                              {sim.estado === 'PAGO_COMPLETO' && (
                                <span className="inline-flex items-center gap-1 font-black text-emerald-700 bg-emerald-100/90 border border-emerald-300 px-2 py-0.5 rounded-md">
                                  ✓ PAGO ({formatoMoneda(sim.aplicado)})
                                </span>
                              )}
                              {sim.estado === 'PAGO_PARCIAL' && (
                                <div className="w-full bg-amber-50 border border-amber-300 rounded-lg p-1.5 text-amber-900 font-bold flex flex-col gap-0.5">
                                  <div className="flex items-center justify-between">
                                    <span className="text-emerald-700 font-black">PAGO: {formatoMoneda(sim.aplicado)}</span>
                                    <span className="text-amber-800 font-black">PENDIENTE: {formatoMoneda(sim.quedaPendiente)}</span>
                                  </div>
                                  <div className="text-[10px] text-amber-700 font-medium">
                                    * Quedarán {formatoMoneda(sim.quedaPendiente)} pendientes que saldrán en la otra cuenta
                                  </div>
                                </div>
                              )}
                              {sim.estado === 'SIN_CUBRIR' && (
                                <span className="text-[10px] font-semibold text-slate-400">
                                  Sin cubrir con este abono (resta {formatoMoneda(sim.deudaPendiente)})
                                </span>
                              )}
                            </div>
                          )}
                        </label>
                      );
                    })}
                  </div>

                  {/* Resumen explicativo de la distribución del abono */}
                  {simulacion && (
                    <div className="bg-emerald-50/90 border border-emerald-200 rounded-xl p-3 text-xs space-y-1 mt-2">
                      <div className="font-extrabold text-emerald-950 flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>Distribución del pago de {formatoMoneda(simulacion.montoNum)}:</span>
                      </div>
                      <div className="text-slate-700 space-y-1 pl-5 text-[11px]">
                        {simulacion.countCompletos > 0 && (
                          <div className="text-emerald-800 font-semibold">
                            • {simulacion.countCompletos} {simulacion.countCompletos === 1 ? 'fiado quedará' : 'fiados quedarán'} marcado como <span className="font-black bg-emerald-100 text-emerald-900 px-1 py-0.2 rounded">PAGO</span>
                          </div>
                        )}
                        {simulacion.parcialItem && (
                          <div className="text-amber-900 font-semibold">
                            • Fiado #{simulacion.parcialItem.idMov}: Se abonarán {formatoMoneda(simulacion.parcialItem.aplicado)} y quedará <span className="font-black bg-amber-100 text-amber-900 px-1 py-0.2 rounded">PENDIENTE {formatoMoneda(simulacion.parcialItem.quedaPendiente)}</span> para la otra cuenta
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5">
              Observaciones (Opcional)
            </label>
            <textarea
              value={observaciones}
              onChange={e => onObservacionesChange(e.target.value)}
              placeholder="Ej. Pago parcial quincena..."
              rows={2}
              className="w-full px-4 py-3 border-2 border-slate-200 rounded-2xl text-sm text-slate-800 focus:border-emerald-600 focus:outline-hidden resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-2xl text-base shadow-lg transition active:scale-98 disabled:opacity-50"
          >
            {isSubmitting ? 'Guardando Abono...' : 'Guardar Abono'}
          </button>
        </form>
      </div>
    </div>
  );
};
