import React from 'react';
import {
  User,
  Tag,
  Phone,
  Lock,
  DollarSign,
  Calendar,
  UserCheck,
  Trash2,
  Mail
} from 'lucide-react';
import { AdminFormShell } from './AdminFormShell';

export interface AdminCrearClienteViewProps {
  formNewClientNombre: string;
  setFormNewClientNombre: (val: string) => void;
  formNewClientApodo: string;
  setFormNewClientApodo: (val: string) => void;
  formNewClientTel: string;
  setFormNewClientTel: (val: string) => void;
  formNewClientEmail: string;
  setFormNewClientEmail: (val: string) => void;
  formNewClientPin: string;
  setFormNewClientPin: (val: string) => void;
  formNewClientLimite: string;
  setFormNewClientLimite: (val: string) => void;
  formNewClientDias: string;
  setFormNewClientDias: (val: string) => void;
  formNewClientAuts: Array<{ nombre: string; parentesco: string }>;
  setFormNewClientAuts: React.Dispatch<React.SetStateAction<Array<{ nombre: string; parentesco: string }>>>;
  isSubmitting: boolean;
  onVolver: () => void;
  onSubmit: (e: React.FormEvent) => void;
  formatoMoneda: (monto: number) => string;
}

export const AdminCrearClienteView: React.FC<AdminCrearClienteViewProps> = ({
  formNewClientNombre,
  setFormNewClientNombre,
  formNewClientApodo,
  setFormNewClientApodo,
  formNewClientTel,
  setFormNewClientTel,
  formNewClientEmail,
  setFormNewClientEmail,
  formNewClientPin,
  setFormNewClientPin,
  formNewClientLimite,
  setFormNewClientLimite,
  formNewClientDias,
  setFormNewClientDias,
  formNewClientAuts,
  setFormNewClientAuts,
  isSubmitting,
  onVolver,
  onSubmit,
  formatoMoneda
}) => {
  return (
    <AdminFormShell
      tone="indigo"
      title="Nuevo cliente"
      subtitle="Crea la cuenta comercial y su libreta de fiados"
      onVolver={onVolver}
      aside={
        <>
          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-[11px] font-black uppercase tracking-wider text-slate-500">Vista previa</p>

            <div className="mt-4 flex items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-100 text-base font-black text-indigo-700">
                {formNewClientNombre.trim()
                  ? formNewClientNombre
                      .trim()
                      .split(/\s+/)
                      .slice(0, 2)
                      .map(parte => parte[0]?.toUpperCase())
                      .join('')
                  : '?'}
              </div>
              <div className="min-w-0">
                <p className="truncate text-lg font-black leading-tight text-slate-900">
                  {formNewClientNombre.trim() || 'Nombre del cliente'}
                </p>
                <p className="truncate text-xs font-medium text-slate-500">
                  {formNewClientApodo.trim() ? `“${formNewClientApodo.trim()}”` : 'Sin apodo'}
                </p>
              </div>
            </div>

            <div className="mt-5 space-y-2.5 border-t border-slate-100 pt-4 text-sm">
              <div className="flex items-center justify-between gap-4">
                <span className="font-medium text-slate-500">Teléfono</span>
                <span className="text-right font-bold text-slate-900">
                  {formNewClientTel
                    ? formNewClientTel.length === 10
                      ? `${formNewClientTel.slice(0, 3)}-${formNewClientTel.slice(3, 6)}-${formNewClientTel.slice(6)}`
                      : formNewClientTel
                    : 'Pendiente'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="font-medium text-slate-500">Correo</span>
                <span className="text-right font-bold text-slate-900 truncate max-w-[160px]">
                  {formNewClientEmail.trim() || 'Opcional'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="font-medium text-slate-500">PIN</span>
                <span className="font-bold tracking-widest text-slate-900">
                  {formNewClientPin ? '•'.repeat(formNewClientPin.length) : 'Pendiente'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="font-medium text-slate-500">Límite de fiado</span>
                <span className="text-right font-bold text-slate-900">
                  {formatoMoneda(Number(formNewClientLimite) || 0)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="font-medium text-slate-500">Días de pago</span>
                <span className="text-right font-bold text-slate-900">{formNewClientDias || '15,30'}</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="font-medium text-slate-500">Autorizados</span>
                <span className="text-right font-bold text-slate-900">
                  {formNewClientAuts.filter(aut => aut.nombre.trim()).length + 1}
                </span>
              </div>
            </div>

            <p className="mt-4 rounded-2xl border border-indigo-100 bg-indigo-50 p-3 text-[11px] font-medium leading-relaxed text-indigo-900">
              El titular se agrega automáticamente con el nombre y el teléfono indicados.
            </p>
          </section>

          <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <button
              type="submit"
              form="form-nuevo-cliente"
              disabled={isSubmitting}
              className="w-full cursor-pointer rounded-2xl bg-indigo-600 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSubmitting ? 'Creando cliente...' : 'Crear cliente'}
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
      <form id="form-nuevo-cliente" onSubmit={onSubmit} className="space-y-4">
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <User className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900">Datos del cliente</h3>
              <p className="text-xs font-medium text-slate-500">Identificación y acceso a su cuenta</p>
            </div>
          </div>

          {/* Grid 2 campos: Nombre y Apodo */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5 flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-blue-600" />
                Nombre completo *
              </label>
              <input
                type="text"
                value={formNewClientNombre}
                onChange={e => setFormNewClientNombre(e.target.value)}
                placeholder="Ej. Juan Pérez"
                className="w-full px-4 py-3.5 border-2 border-slate-200 rounded-2xl text-base font-semibold text-slate-800 focus:border-blue-600 focus:outline-hidden"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5 flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-indigo-600" />
                Apodo / Sobrenombre (Opcional)
              </label>
              <input
                type="text"
                value={formNewClientApodo}
                onChange={e => setFormNewClientApodo(e.target.value)}
                placeholder="Ej. El Rubio, Ñangon, Doña Carmen"
                className="w-full px-4 py-3.5 border-2 border-slate-200 rounded-2xl text-base font-semibold text-slate-800 focus:border-blue-600 focus:outline-hidden"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Alias para identificarlo más rápido en el colmado
              </p>
            </div>
          </div>

          {/* Grid 2 campos: Teléfono y PIN */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-emerald-600" />
                  Teléfono *
                </span>
                <span className="text-[10px] text-blue-600 font-semibold normal-case">10 dígitos · 809, 829, 849</span>
              </label>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                value={formNewClientTel}
                onChange={e => {
                  const digits = e.target.value.replace(/[^0-9]/g, '').slice(0, 10);
                  setFormNewClientTel(digits);
                }}
                placeholder="8295550101"
                className="w-full px-4 py-3.5 border-2 border-slate-200 rounded-2xl text-base font-semibold text-slate-800 focus:border-blue-600 focus:outline-hidden"
                required
              />
              {formNewClientTel && formNewClientTel.length >= 3 && !['809', '829', '849'].includes(formNewClientTel.slice(0, 3)) && (
                <p className="text-[11px] text-red-500 font-bold mt-1">
                  El teléfono debe iniciar con 809, 829 u 849.
                </p>
              )}
              {formNewClientTel && formNewClientTel.length > 0 && formNewClientTel.length < 10 && ['809', '829', '849'].includes(formNewClientTel.slice(0, 3)) && (
                <p className="text-[11px] text-amber-600 font-medium mt-1">
                  Faltan {10 - formNewClientTel.length} dígitos (10 dígitos en total).
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-purple-600" />
                PIN de 4 dígitos *
              </label>
              <input
                type="password"
                maxLength={4}
                value={formNewClientPin}
                onChange={e => setFormNewClientPin(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="0000"
                className="w-full px-4 py-3.5 border-2 border-slate-200 rounded-2xl text-center text-2xl tracking-widest font-black text-slate-800 focus:border-blue-600 focus:outline-hidden"
                required
              />
              <p className="text-[11px] text-slate-500 mt-1 text-center sm:text-left">
                El cliente usará este PIN para consultar su cuenta
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5 flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-sky-600" />
              Correo electrónico (Opcional · reportes quincenales)
            </label>
            <input
              type="email"
              value={formNewClientEmail}
              onChange={e => setFormNewClientEmail(e.target.value)}
              placeholder="cliente@correo.com"
              className="w-full px-4 py-3.5 border-2 border-slate-200 rounded-2xl text-base font-semibold text-slate-800 focus:border-blue-600 focus:outline-hidden"
            />
          </div>

          <div className="border-t border-slate-100 pt-5">
            <h3 className="text-sm font-black text-slate-900">Condiciones del crédito</h3>
            <p className="text-xs font-medium text-slate-500">Límite y calendario de pago acordados</p>
          </div>

          {/* Grid 2 campos: Límite de fiado y Días de pago */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5 flex items-center gap-1.5">
                <DollarSign className="w-3.5 h-3.5 text-blue-600" />
                Límite de fiado (RD$)
              </label>
              <input
                type="number"
                step="100"
                min="0"
                value={formNewClientLimite}
                onChange={e => setFormNewClientLimite(e.target.value)}
                placeholder="5000"
                className="w-full px-4 py-3.5 border-2 border-slate-200 rounded-2xl text-base font-bold text-slate-800 focus:border-blue-600 focus:outline-hidden"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Monto máximo permitido en crédito
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1.5 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-amber-600" />
                Días de pago acordados
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={formNewClientDias}
                  onChange={e => setFormNewClientDias(e.target.value)}
                  placeholder="15,30"
                  className="w-full px-4 py-3.5 border-2 border-slate-200 rounded-2xl text-base font-bold text-slate-800 focus:border-blue-600 focus:outline-hidden"
                />
                <button
                  type="button"
                  onClick={() => setFormNewClientDias('15,30')}
                  className="px-3.5 py-3.5 bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 rounded-2xl text-xs font-bold whitespace-nowrap shrink-0 transition"
                >
                  15 y 30
                </button>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Días de cobro: 15 y 30 de cada mes (Quincenal).
              </p>
            </div>
          </div>
        </div>

        {/* Dynamic Authorized persons */}
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-purple-50 text-purple-600">
                <UserCheck className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-black text-slate-900">Autorizados iniciales</h3>
                <p className="text-xs font-medium text-slate-500">Opcional · pueden retirar fiado a su nombre</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setFormNewClientAuts(prev => [...prev, { nombre: '', parentesco: '' }])}
              className="shrink-0 cursor-pointer rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700 transition hover:bg-indigo-100"
            >
              + Agregar
            </button>
          </div>

          {formNewClientAuts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center text-xs text-slate-500">
              El titular se agrega automáticamente. Puedes añadir parientes aquí o más tarde.
            </div>
          ) : (
            <div className="space-y-2">
              {formNewClientAuts.map((aut, idx) => (
                <div key={idx} className="flex flex-col sm:flex-row gap-2 items-center">
                  <input
                    type="text"
                    placeholder="Nombre"
                    value={aut.nombre}
                    onChange={e => {
                      const val = e.target.value;
                      setFormNewClientAuts(prev => {
                        const copy = [...prev];
                        copy[idx].nombre = val;
                        return copy;
                      });
                    }}
                    className="w-full sm:flex-1 px-3 py-2.5 border border-slate-200 rounded-xl text-xs"
                  />
                  <div className="flex w-full sm:w-auto gap-2 items-center">
                    <input
                      type="text"
                      placeholder="Parentesco"
                      value={aut.parentesco}
                      onChange={e => {
                        const val = e.target.value;
                        setFormNewClientAuts(prev => {
                          const copy = [...prev];
                          copy[idx].parentesco = val;
                          return copy;
                        });
                      }}
                      className="flex-1 px-3 py-2.5 border border-slate-200 rounded-xl text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setFormNewClientAuts(prev => prev.filter((_, i) => i !== idx))}
                      className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-red-50 text-red-600 transition hover:bg-red-100"
                      title="Eliminar autorizado"
                      aria-label="Eliminar autorizado"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="xl:hidden">
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full cursor-pointer rounded-2xl bg-indigo-600 py-4 text-base font-bold text-white shadow-lg transition hover:bg-indigo-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSubmitting ? 'Creando Cliente...' : 'Crear Cliente'}
          </button>
        </div>
      </form>
    </AdminFormShell>
  );
};

export default AdminCrearClienteView;
