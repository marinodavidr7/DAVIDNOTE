import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CheckSquare,
  DollarSign,
  ReceiptText,
  ShieldCheck,
  User,
  Wallet
} from 'lucide-react';
import { ClienteCalculado, Movimiento } from '../types';
import { formatoMoneda, obtenerFechaLocalIso } from '../utils/paymentCycle';
import { AdminFormShell } from './AdminFormShell';
import { SearchableSelect, type SearchableSelectOption } from './SearchableSelect';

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
  totalPendienteRestante?: number;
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

const SectionTitle: React.FC<{ icon: React.ReactNode; title: string; subtitle: string }> = ({
  icon,
  title,
  subtitle
}) => (
  <div className="flex items-start gap-3">
    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
      {icon}
    </div>
    <div>
      <h3 className="text-sm font-black text-slate-900">{title}</h3>
      <p className="text-xs font-medium text-slate-500">{subtitle}</p>
    </div>
  </div>
);

const SummaryRow: React.FC<{ label: string; value: string; strong?: boolean; tone?: 'emerald' | 'red' }> = ({
  label,
  value,
  strong,
  tone
}) => (
  <div className="flex items-center justify-between gap-4 text-sm">
    <span className="font-medium text-slate-500">{label}</span>
    <span
      className={`text-right font-bold ${
        tone === 'emerald' ? 'text-emerald-700' : tone === 'red' ? 'text-red-600' : 'text-slate-900'
      } ${strong ? 'text-base font-black' : ''}`}
    >
      {value}
    </span>
  </div>
);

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
  const montoNum = Number(monto) || 0;
  const saldo = clienteSeleccionado?.saldo || 0;
  const restante = Math.max(0, saldo - montoNum);
  const excedeSaldo = montoNum > saldo;

  const opcionesClientes: SearchableSelectOption[] = clientes.map(cliente => ({
    value: String(cliente.id),
    label: cliente.apodo ? `${cliente.nombre} (${cliente.apodo})` : cliente.nombre,
    meta: `Debe ${formatoMoneda(cliente.saldo)}`,
    keywords: `${cliente.nombre} ${cliente.apodo || ''} ${cliente.telefono || ''}`
  }));

  return (
    <AdminFormShell
      tone="emerald"
      title="Registrar abono"
      subtitle="Cobra o abona a la cuenta del cliente"
      onVolver={onVolver}
      aside={
        <>
          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-wider text-slate-500">
              <ReceiptText className="h-4 w-4 text-emerald-600" />
              Resumen del cobro
            </div>

            {clienteSeleccionado ? (
              <>
                <div className="mt-4">
                  <p className="text-[11px] font-semibold text-slate-400">Cliente</p>
                  <p className="mt-0.5 text-lg font-black leading-tight text-slate-900">
                    {clienteSeleccionado.nombre}
                  </p>
                  {clienteSeleccionado.apodo && (
                    <p className="text-xs font-medium text-slate-500">“{clienteSeleccionado.apodo}”</p>
                  )}
                </div>

                <div className="mt-5 space-y-2.5 border-t border-slate-100 pt-4">
                  <SummaryRow label="Debe ahora" value={formatoMoneda(saldo)} />
                  <SummaryRow label="Abono" value={formatoMoneda(montoNum)} strong tone="emerald" />
                  <SummaryRow label="Queda debiendo" value={formatoMoneda(restante)} />
                  <SummaryRow
                    label="Fiados seleccionados"
                    value={`${seleccionados.length} · ${formatoMoneda(totalSeleccionados)}`}
                  />
                </div>

                {simulacion && (
                  <div className="mt-4 space-y-1.5 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-[11px] font-medium text-emerald-900">
                    <div className="flex items-center gap-1.5 font-black">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      Distribución del pago
                    </div>
                    {simulacion.countCompletos > 0 && (
                      <p>
                        {simulacion.countCompletos}{' '}
                        {simulacion.countCompletos === 1 ? 'fiado quedará' : 'fiados quedarán'} en PAGO.
                      </p>
                    )}
                    {simulacion.parcialItem && (
                      <p>
                        Fiado #{simulacion.parcialItem.idMov}: cubre {formatoMoneda(simulacion.parcialItem.aplicado)} y{' '}
                        {formatoMoneda(simulacion.parcialItem.quedaPendiente)} pasa al pendiente consolidado.
                      </p>
                    )}
                    {(simulacion.totalPendienteRestante ?? restante) > 0 && (
                      <p className="font-bold text-amber-900">
                        Total restante ({formatoMoneda(simulacion.totalPendienteRestante ?? restante)}) se registrará en un solo movimiento “Pendiente de la quincena anterior” después del abono.
                      </p>
                    )}
                  </div>
                )}

                {excedeSaldo && (
                  <div className="mt-4 flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>El abono supera la deuda actual. Ajusta el monto antes de guardar.</span>
                  </div>
                )}
              </>
            ) : (
              <p className="mt-4 text-sm leading-relaxed text-slate-500">
                Selecciona un cliente para ver su deuda y el resumen del cobro.
              </p>
            )}
          </section>

          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <button
              type="submit"
              form="form-abono"
              disabled={isSubmitting}
              className="w-full cursor-pointer rounded-2xl bg-emerald-600 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSubmitting ? 'Guardando abono...' : 'Guardar abono'}
            </button>
            <button
              type="button"
              onClick={onVolver}
              className="mt-2 w-full cursor-pointer rounded-2xl px-3 py-2.5 text-xs font-bold text-slate-500 transition hover:bg-slate-50 hover:text-slate-700"
            >
              Cancelar y volver
            </button>
            <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-[10px] font-medium text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5" />
              Se registrará en el historial y la auditoría
            </p>
          </section>
        </>
      }
    >
      <form id="form-abono" onSubmit={onSubmit} className="space-y-4">
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <SectionTitle
            icon={<User className="h-5 w-5" />}
            title="Cliente y monto"
            subtitle="Registra el dinero entregado por el cliente"
          />

          <div className="mt-5">
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-700">
              Cliente *
            </label>
            <SearchableSelect
              value={clienteId}
              onChange={onClienteChange}
              options={opcionesClientes}
              placeholder="Buscar cliente por nombre o apodo..."
              searchPlaceholder="Escriba nombre, apodo o teléfono..."
              emptyText="No se encontró ningún cliente."
              accent="emerald"
              ariaLabel="Buscar cliente"
            />
            {clienteSeleccionado && (
              <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-xs">
                <span className="font-semibold text-emerald-800">
                  Deuda actual: <strong className="font-black">{formatoMoneda(saldo)}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => onMontoChange(String(saldo))}
                  disabled={saldo <= 0}
                  className="shrink-0 cursor-pointer rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-bold text-emerald-700 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Pagar todo
                </button>
              </div>
            )}
          </div>

          <div className="mt-5">
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-700">
              Monto del abono (RD$) *
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm font-black text-slate-400">
                RD$
              </span>
              <input
                type="number"
                step="0.01"
                min="0.01"
                max={clienteSeleccionado ? clienteSeleccionado.saldo : undefined}
                value={monto}
                onChange={e => onMontoChange(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-2xl border-2 border-slate-200 py-3.5 pl-14 pr-4 text-2xl font-black text-slate-900 focus:border-emerald-600 focus:outline-hidden"
                required
              />
            </div>
          </div>
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <SectionTitle
            icon={<Wallet className="h-5 w-5" />}
            title="Fiados a cobrar"
            subtitle="Elige a qué cuentas pendientes se aplica el abono"
          />

          {clienteId ? (
            <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wide text-slate-800">
                    Seleccionar fiados a cobrar
                  </label>
                  <p className="text-[11px] text-slate-500">
                    Solo fiados pendientes. El abono se aplicará a las cuentas seleccionadas:
                  </p>
                </div>

                {fiadosPendientes.length > 0 && (
                  <button
                    type="button"
                    onClick={onToggleSeleccionarTodos}
                    className={`flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold shadow-2xs transition ${
                      todosSeleccionados
                        ? 'border-emerald-300 bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <CheckSquare className="h-3.5 w-3.5 text-emerald-600" />
                    <span>
                      {todosSeleccionados ? 'Deseleccionar todos' : `Seleccionar todo (${fiadosPendientes.length})`}
                    </span>
                  </button>
                )}
              </div>

              {fiadosPendientes.length === 0 ? (
                <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-white p-3 text-center text-xs text-slate-400">
                  No hay fiados pendientes de cobro para este cliente.
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {seleccionados.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs">
                      <span className="font-semibold text-emerald-800">
                        {seleccionados.length} {seleccionados.length === 1 ? 'fiado seleccionado' : 'fiados seleccionados'} (Total:{' '}
                        <span className="font-black text-emerald-900">{formatoMoneda(totalSeleccionados)}</span>)
                      </span>
                      <button
                        type="button"
                        onClick={onPonerMonto}
                        className="cursor-pointer text-[11px] font-extrabold text-emerald-700 underline hover:text-emerald-900"
                      >
                        Poner este monto
                      </button>
                    </div>
                  )}

                  <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                    {fiadosPendientes.map(f => {
                      const deudaActual = typeof f.saldoPendiente === 'number' ? f.saldoPendiente : f.monto;
                      const esParcialPrevio = (f.montoPagado || 0) > 0 && deudaActual < f.monto;
                      const isChecked = seleccionados.includes(f.idMov);
                      const sim = simulacion?.resultados[f.idMov];

                      return (
                        <label
                          key={f.idMov}
                          className={`flex cursor-pointer select-none flex-col rounded-xl border p-3 text-xs transition ${
                            isChecked
                              ? 'border-emerald-400 bg-emerald-50/40 ring-1 ring-emerald-300'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={e => onSeleccionarFiado(f.idMov, e.target.checked)}
                                className="h-4 w-4 shrink-0 rounded border-slate-300 text-emerald-600"
                              />
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-sm font-black text-slate-900">
                                    {formatoMoneda(deudaActual)}
                                  </span>
                                  {esParcialPrevio && (
                                    <span className="rounded border border-amber-200 bg-amber-100 px-1.5 py-0.2 text-[10px] font-bold text-amber-800">
                                      Resta de {formatoMoneda(f.monto)}
                                    </span>
                                  )}
                                  <span className="text-[10px] text-slate-400">
                                    ({f.fechaTexto || obtenerFechaLocalIso(f.fechaHora)})
                                  </span>
                                </div>
                                <div className="truncate text-[11px] text-slate-500">
                                  {f.observaciones || 'Sin detalle'}{' '}
                                  {f.autorizadoNombre && f.autorizadoNombre !== '-' && `· ${f.autorizadoNombre}`}
                                </div>
                              </div>
                            </div>
                            <span className="shrink-0 font-mono text-[10px] text-slate-400">#{f.idMov}</span>
                          </div>

                          {sim && (
                            <div className="mt-2 flex flex-wrap items-center justify-between gap-1 border-t border-slate-100 pt-2 text-[11px]">
                              {sim.estado === 'PAGO_COMPLETO' && (
                                <span className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-100/90 px-2 py-0.5 font-black text-emerald-700">
                                  <CheckCircle2 className="h-3 w-3" />
                                  PAGO ({formatoMoneda(sim.aplicado)})
                                </span>
                              )}
                              {sim.estado === 'PAGO_PARCIAL' && (
                                <div className="flex w-full flex-col gap-0.5 rounded-lg border border-amber-300 bg-amber-50 p-1.5 font-bold text-amber-900">
                                  <div className="flex items-center justify-between">
                                    <span className="font-black text-emerald-700">PAGO: {formatoMoneda(sim.aplicado)}</span>
                                    <span className="font-black text-amber-800">
                                      PENDIENTE: {formatoMoneda(sim.quedaPendiente)}
                                    </span>
                                  </div>
                                  <div className="text-[10px] font-medium text-amber-700">
                                    * Los {formatoMoneda(sim.quedaPendiente)} se sumarán a “Pendiente de la quincena anterior”
                                  </div>
                                </div>
                              )}
                              {sim.estado === 'SIN_CUBRIR' && (
                                <span className="text-[10px] font-semibold text-amber-700">
                                  Se consolidará en “Pendiente de la quincena anterior” ({formatoMoneda(sim.deudaPendiente)})
                                </span>
                              )}
                            </div>
                          )}
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="mt-5 flex items-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4 text-xs font-medium text-slate-500">
              <DollarSign className="h-4 w-4 shrink-0 text-slate-400" />
              Selecciona un cliente para ver sus fiados pendientes.
            </div>
          )}
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-700">
            Observaciones (Opcional)
          </label>
          <textarea
            value={observaciones}
            onChange={e => onObservacionesChange(e.target.value)}
            placeholder="Ej. Pago parcial quincena..."
            rows={3}
            className="w-full resize-none rounded-2xl border-2 border-slate-200 px-4 py-3 text-sm text-slate-800 focus:border-emerald-600 focus:outline-hidden"
          />
        </section>

        <div className="xl:hidden">
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full cursor-pointer rounded-2xl bg-emerald-600 py-4 text-base font-bold text-white shadow-lg transition hover:bg-emerald-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSubmitting ? 'Guardando Abono...' : 'Guardar Abono'}
          </button>
        </div>
      </form>
    </AdminFormShell>
  );
};
