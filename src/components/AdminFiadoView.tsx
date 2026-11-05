import React, { useMemo } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  DollarSign,
  ReceiptText,
  ShieldCheck,
  User
} from 'lucide-react';
import { ClienteCalculado } from '../types';
import { formatoMoneda } from '../utils/paymentCycle';
import { timeSyncService } from '../services/timeSyncService';
import { AdminFormShell } from './AdminFormShell';
import { SearchableSelect, type SearchableSelectOption } from './SearchableSelect';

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

const MONTOS_RAPIDOS = [100, 250, 500, 1000];

const SectionTitle: React.FC<{ icon: React.ReactNode; title: string; subtitle: string }> = ({
  icon,
  title,
  subtitle
}) => (
  <div className="flex items-start gap-3">
    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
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
  const montoNum = Number(monto) || 0;
  const saldo = clienteSeleccionado?.saldo || 0;
  const limite = clienteSeleccionado?.limite || 0;
  const disponible = clienteSeleccionado?.disponible;
  const disponibleNum = typeof disponible === 'number' && Number.isFinite(disponible) ? disponible : null;
  const ratioUso = limite > 0 ? saldo / limite : 0;
  const excedeDisponible = disponibleNum !== null && montoNum > disponibleNum;
  const nuevoSaldo = saldo + montoNum;

  const fechaTexto = useMemo(() => {
    try {
      const d = timeSyncService.now();
      return d.toLocaleDateString('es-DO', {
        weekday: 'short',
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      });
    } catch {
      return '';
    }
  }, []);

  const horaTexto = useMemo(() => {
    try {
      const d = timeSyncService.now();
      return d.toLocaleTimeString('es-DO', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true
      });
    } catch {
      return '';
    }
  }, []);

  const opcionesClientes: SearchableSelectOption[] = clientes.map(cliente => ({
    value: String(cliente.id),
    label: cliente.apodo ? `${cliente.nombre} (${cliente.apodo})` : cliente.nombre,
    meta: `Debe ${formatoMoneda(cliente.saldo)}`,
    keywords: `${cliente.nombre} ${cliente.apodo || ''} ${cliente.telefono || ''}`
  }));

  const opcionesAutorizados: SearchableSelectOption[] = autorizados.map(autorizado => ({
    value: String(autorizado.id),
    label: autorizado.nombre,
    meta:
      autorizado.parentesco?.toLowerCase() === 'titular'
        ? 'Titular de la cuenta'
        : autorizado.parentesco || 'Autorizado',
    keywords: `${autorizado.nombre} ${autorizado.parentesco || ''}`
  }));

  return (
    <AdminFormShell
      tone="blue"
      title="Registrar fiado"
      subtitle="Carga un consumo a la cuenta del cliente"
      onVolver={onVolver}
      aside={
        <>
          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-wider text-slate-500">
              <ReceiptText className="h-4 w-4 text-blue-600" />
              Resumen del fiado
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
                  <SummaryRow label="Límite" value={limite > 0 ? formatoMoneda(limite) : 'Sin límite'} />
                  <SummaryRow
                    label="Disponible"
                    value={disponibleNum !== null ? formatoMoneda(disponibleNum) : 'Sin límite'}
                    tone={excedeDisponible ? 'red' : 'emerald'}
                  />
                  {limite > 0 && (
                    <div className="pt-1">
                      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={`h-full rounded-full transition-all ${
                            ratioUso >= 1 ? 'bg-red-500' : ratioUso >= 0.75 ? 'bg-amber-500' : 'bg-emerald-500'
                          }`}
                          style={{ width: `${Math.min(100, Math.max(0, ratioUso * 100))}%` }}
                        />
                      </div>
                      <p className="mt-1.5 text-[10px] font-medium text-slate-400">
                        {Math.round(Math.min(100, Math.max(0, ratioUso * 100)))}% del límite usado
                      </p>
                    </div>
                  )}
                </div>

                <div className="mt-4 space-y-2 border-t border-slate-100 pt-4">
                  <SummaryRow label="Fecha" value={fechaTexto} />
                  <SummaryRow label="Hora" value={horaTexto} />
                  <SummaryRow label="Este fiado" value={formatoMoneda(montoNum)} strong />
                  <SummaryRow label="Saldo después" value={formatoMoneda(nuevoSaldo)} />
                </div>

                {excedeDisponible && (
                  <div className="mt-4 flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>El monto supera el crédito disponible. Se aplicará la validación de límite al guardar.</span>
                  </div>
                )}
              </>
            ) : (
              <p className="mt-4 text-sm leading-relaxed text-slate-500">
                Selecciona un cliente para ver su línea de crédito y el resumen del fiado.
              </p>
            )}
          </section>

          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <button
              type="submit"
              form="form-fiado"
              disabled={isSubmitting}
              className="w-full cursor-pointer rounded-2xl bg-blue-600 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSubmitting ? 'Guardando fiado...' : 'Guardar fiado'}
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
      <form id="form-fiado" onSubmit={onSubmit} className="space-y-4">
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <SectionTitle
              icon={<User className="h-5 w-5" />}
              title="Cliente y autorizado"
              subtitle="El fiado siempre se carga al titular de la cuenta"
            />
            <div className="inline-flex items-center gap-2 rounded-xl bg-slate-50 border border-slate-200/80 px-2.5 py-1 text-xs font-semibold text-slate-700 shadow-2xs">
              <span className="flex items-center gap-1 text-slate-600">
                <Calendar className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                <span className="capitalize">{fechaTexto}</span>
              </span>
              <span className="text-slate-300">·</span>
              <span className="flex items-center gap-1 font-bold text-slate-800">
                <Clock className="h-3.5 w-3.5 text-blue-600 shrink-0" />
                <span>{horaTexto}</span>
              </span>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div>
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
                accent="blue"
                ariaLabel="Buscar cliente"
              />
            </div>

            <div>
              <label className="mb-1.5 flex items-center justify-between gap-2 text-xs font-bold uppercase tracking-wide text-slate-700">
                <span>¿Quién vino a comprar? *</span>
                {clienteId && <span className="text-[10px] font-bold normal-case text-blue-600">Titular preseleccionado</span>}
              </label>
              <SearchableSelect
                value={autorizadoId}
                onChange={onAutorizadoChange}
                options={opcionesAutorizados}
                placeholder={clienteId ? 'Buscar quién vino a comprar...' : 'Seleccione cliente primero'}
                searchPlaceholder="Escriba el nombre o parentesco..."
                emptyText="Este cliente no tiene autorizados."
                disabled={!clienteId}
                accent="blue"
                ariaLabel="Buscar autorizado"
              />
            </div>
          </div>

          {clienteSeleccionado && limite > 0 && (
            <div
              className={`mt-4 flex items-start gap-2.5 rounded-2xl border p-3 text-xs ${
                clienteSeleccionado.alLimite
                  ? 'border-red-200 bg-red-50 text-red-900'
                  : ratioUso >= 0.75
                    ? 'border-amber-200 bg-amber-50 text-amber-900'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-900'
              }`}
            >
              {clienteSeleccionado.alLimite || ratioUso >= 0.75 ? (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              )}
              <div>
                <strong>
                  {clienteSeleccionado.alLimite
                    ? 'Cliente al límite:'
                    : ratioUso >= 0.75
                      ? 'Cerca del límite:'
                      : 'Crédito disponible:'}
                </strong>{' '}
                debe {formatoMoneda(saldo)} de {formatoMoneda(limite)}
                {disponibleNum !== null && <> (disponible: {formatoMoneda(disponibleNum)})</>}.
              </div>
            </div>
          )}

          {clienteSeleccionado && limite <= 0 && (
            <div className="mt-4 flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3 text-xs font-medium text-slate-600">
              <ShieldCheck className="h-4 w-4 text-slate-400" />
              Este cliente no tiene límite de fiado configurado.
            </div>
          )}
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <SectionTitle
            icon={<DollarSign className="h-5 w-5" />}
            title="Detalle del fiado"
            subtitle="Monto del consumo y referencia de los artículos"
          />

          <div className="mt-5">
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-700">
              Monto (RD$) *
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-sm font-black text-slate-400">
                RD$
              </span>
              <input
                type="number"
                step="0.01"
                min="0"
                value={monto}
                onChange={e => onMontoChange(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-2xl border-2 border-slate-200 py-3.5 pl-14 pr-4 text-2xl font-black text-slate-900 focus:border-blue-600 focus:outline-hidden"
                required
              />
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {MONTOS_RAPIDOS.map(valor => (
                <button
                  key={valor}
                  type="button"
                  onClick={() => onMontoChange(String(valor))}
                  className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    montoNum === valor
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700'
                  }`}
                >
                  RD${valor}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5">
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-700">
              Observaciones / Artículos (Opcional)
            </label>
            <textarea
              value={observaciones}
              onChange={e => onObservacionesChange(e.target.value)}
              placeholder="Ej. Arroz, aceite, salami..."
              rows={3}
              className="w-full resize-none rounded-2xl border-2 border-slate-200 px-4 py-3 text-sm text-slate-800 focus:border-blue-600 focus:outline-hidden"
            />
          </div>
        </section>

        <div className="xl:hidden">
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full cursor-pointer rounded-2xl bg-blue-600 py-4 text-base font-bold text-white shadow-lg transition hover:bg-blue-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSubmitting ? 'Guardando Fiado...' : 'Guardar Fiado'}
          </button>
        </div>
      </form>
    </AdminFormShell>
  );
};
