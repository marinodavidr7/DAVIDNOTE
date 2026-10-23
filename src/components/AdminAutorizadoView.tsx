import React from 'react';
import { CheckCircle2, Phone, ShieldCheck, User, UserCheck, Wallet } from 'lucide-react';
import { ClienteCalculado } from '../types';
import { formatoMoneda } from '../utils/paymentCycle';
import { AdminFormShell } from './AdminFormShell';
import { SearchableSelect, type SearchableSelectOption } from './SearchableSelect';

interface AdminAutorizadoViewProps {
  clientes: ClienteCalculado[];
  clienteSeleccionado: string;
  onClienteSeleccionado: (id: string) => void;
  onVolver: () => void;
  onContinuar: () => void;
}

const SectionTitle: React.FC<{ icon: React.ReactNode; title: string; subtitle: string }> = ({
  icon,
  title,
  subtitle
}) => (
  <div className="flex items-start gap-3">
    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-purple-50 text-purple-600">
      {icon}
    </div>
    <div>
      <h3 className="text-sm font-black text-slate-900">{title}</h3>
      <p className="text-xs font-medium text-slate-500">{subtitle}</p>
    </div>
  </div>
);

const SummaryRow: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="flex items-center justify-between gap-4 text-sm">
    <span className="font-medium text-slate-500">{label}</span>
    <span className="text-right font-bold text-slate-900">{value}</span>
  </div>
);

export const AdminAutorizadoView: React.FC<AdminAutorizadoViewProps> = ({
  clientes,
  clienteSeleccionado,
  onClienteSeleccionado,
  onVolver,
  onContinuar
}) => {
  const cliente = clientes.find(c => String(c.id) === clienteSeleccionado) || null;

  const opcionesClientes: SearchableSelectOption[] = clientes.map(c => ({
    value: String(c.id),
    label: c.nombre,
    meta: `Debe ${formatoMoneda(c.saldo)}${c.apodo ? ` · ${c.apodo}` : ''}`,
    keywords: `${c.nombre} ${c.apodo || ''} ${c.telefono || ''}`
  }));

  return (
    <AdminFormShell
      tone="purple"
      title="Agregar autorizado"
      subtitle="Habilita a un pariente o tercero para fiar"
      onVolver={onVolver}
      aside={
        <>
          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-wider text-slate-500">
              <UserCheck className="h-4 w-4 text-purple-600" />
              Titular seleccionado
            </div>

            {cliente ? (
              <>
                <div className="mt-4">
                  <p className="text-lg font-black leading-tight text-slate-900">{cliente.nombre}</p>
                  {cliente.apodo && <p className="text-xs font-medium text-slate-500">“{cliente.apodo}”</p>}
                </div>
                <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-4">
                  <SummaryRow label="Teléfono" value={cliente.telefono || 'Sin teléfono'} />
                  <SummaryRow label="Debe ahora" value={formatoMoneda(cliente.saldo)} />
                  <SummaryRow
                    label="Límite"
                    value={cliente.limite > 0 ? formatoMoneda(cliente.limite) : 'Sin límite'}
                  />
                </div>
              </>
            ) : (
              <p className="mt-4 text-sm leading-relaxed text-slate-500">
                Busca y selecciona el cliente titular para agregarle una persona autorizada.
              </p>
            )}
          </section>

          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">Cómo funciona</p>
            <ol className="mt-4 space-y-3">
              {[
                'Elige el cliente titular de la cuenta.',
                'Registra el nombre y el parentesco de la persona.',
                'Podrá retirar fiado y aparecerá en el historial.'
              ].map((paso, index) => (
                <li key={paso} className="flex items-start gap-2.5 text-xs font-medium text-slate-600">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-purple-100 text-[10px] font-black text-purple-700">
                    {index + 1}
                  </span>
                  <span>{paso}</span>
                </li>
              ))}
            </ol>
          </section>

          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <button
              type="button"
              onClick={onContinuar}
              disabled={!cliente}
              className="w-full cursor-pointer rounded-2xl bg-purple-600 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-purple-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 focus-visible:ring-offset-2 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Continuar y agregar persona
            </button>
            <button
              type="button"
              onClick={onVolver}
              className="mt-2 w-full cursor-pointer rounded-2xl px-3 py-2.5 text-xs font-bold text-slate-500 transition hover:bg-slate-50 hover:text-slate-700"
            >
              Cancelar y volver
            </button>
          </section>
        </>
      }
    >
      <div className="space-y-4">
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <SectionTitle
            icon={<User className="h-5 w-5" />}
            title="Cliente titular"
            subtitle="La persona dueña de la cuenta a la que se vinculará el autorizado"
          />

          <div className="mt-5">
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-700">
              Buscar cliente *
            </label>
            <SearchableSelect
              value={clienteSeleccionado}
              onChange={onClienteSeleccionado}
              options={opcionesClientes}
              placeholder="Buscar por nombre o apodo..."
              searchPlaceholder="Escriba nombre, apodo o teléfono..."
              emptyText="No se encontró ningún cliente."
              accent="purple"
              ariaLabel="Buscar cliente titular"
            />
            <p className="mt-1.5 text-[11px] text-slate-400">
              Puedes buscar por nombre, apodo o número de teléfono.
            </p>
          </div>

          {cliente && (
            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-purple-100 bg-purple-50 p-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-purple-600 text-sm font-black text-white">
                {cliente.nombre
                  .trim()
                  .split(/\s+/)
                  .slice(0, 2)
                  .map(parte => parte[0]?.toUpperCase())
                  .join('')}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-black text-slate-900">{cliente.nombre}</p>
                <p className="flex items-center gap-1 text-[11px] font-medium text-slate-500">
                  <Phone className="h-3 w-3" />
                  {cliente.telefono || 'Sin teléfono'}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[10px] font-bold uppercase tracking-wide text-purple-500">Debe</p>
                <p className="text-sm font-black text-purple-800">{formatoMoneda(cliente.saldo)}</p>
              </div>
            </div>
          )}

          <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-3 text-xs font-medium text-slate-600">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-purple-500" />
            <span>
              El autorizado podrá retirar fiado a nombre del titular. Cada compra quedará registrada con su nombre en
              el historial.
            </span>
          </div>

          <button
            type="button"
            onClick={onContinuar}
            disabled={!cliente}
            className="mt-4 w-full cursor-pointer rounded-2xl bg-purple-600 py-4 text-base font-bold text-white shadow-lg transition hover:bg-purple-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 xl:hidden"
          >
            Continuar y agregar persona
          </button>
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 xl:hidden">
          <div className="flex items-center gap-2 text-[11px] font-black uppercase tracking-wider text-slate-500">
            <CheckCircle2 className="h-4 w-4 text-purple-600" />
            Antes de continuar
          </div>
          <div className="mt-4 space-y-2 text-xs font-medium text-slate-600">
            <p className="flex items-start gap-2">
              <Wallet className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              Verifica que sea el titular correcto revisando su teléfono y deuda actual.
            </p>
            <p className="flex items-start gap-2">
              <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              Luego podrás indicar el nombre y el parentesco del autorizado.
            </p>
          </div>
        </section>
      </div>
    </AdminFormShell>
  );
};
