import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  DollarSign,
  Mic,
  ReceiptText,
  ShieldCheck,
  User,
  Zap
} from 'lucide-react';
import type { ClienteCalculado, ItemReciboPOS } from '../types';
import { formatoMoneda } from '../utils/paymentCycle';
import { timeSyncService } from '../services/timeSyncService';
import { supabaseCache } from '../services/supabaseCacheService';
import { supabaseSync } from '../services/supabaseSyncService';
import { store } from '../services/storeService';
import { AdminFormShell } from './AdminFormShell';
import { SearchableSelect, type SearchableSelectOption } from './SearchableSelect';
import {
  VentasFlashModal,
  type EstadoMicrofonoFlash,
  type FaseVentasFlash,
  type LoteVozSegmentado
} from './VentasFlashModal';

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
  modoRafaga?: boolean;
  onModoRafagaChange?: (activo: boolean) => void;
  contadorRafaga?: number;
  ultimoFiadoRafaga?: { clienteNombre: string; monto: number } | null;
  limpiarClienteAlGuardar?: boolean;
  onLimpiarClienteAlGuardarChange?: (limpiar: boolean) => void;
  vibrate?: (ms?: number) => void;
  showToast?: (titulo: string, msj?: string, tipo?: 'success' | 'error' | 'info' | 'warning') => void;
  ventasFlashOpen?: boolean;
  onAbrirVentasFlash?: () => void;
  onCerrarVentasFlash?: () => void;
  ventasFlashFase?: FaseVentasFlash;
  onVentasFlashFaseChange?: (fase: FaseVentasFlash) => void;
  ventasFlashMicEstado?: EstadoMicrofonoFlash;
  onVentasFlashToggleMic?: () => void;
  onVentasFlashReiniciarEscucha?: () => void;
  ventasFlashTextoEnVivo?: string;
  ventasFlashLoteVoz?: LoteVozSegmentado | null;
  onRegistrarFiadoFlash?: (payload: {
    clienteId: number;
    autorizadoId: number;
    monto: number;
    observaciones: string;
    itemsCompra: ItemReciboPOS[];
  }) => Promise<{ success: boolean; limiteSuperado?: boolean; message?: string }>;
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
  onVolver,
  modoRafaga = false,
  onModoRafagaChange,
  contadorRafaga = 0,
  ultimoFiadoRafaga = null,
  limpiarClienteAlGuardar = false,
  onLimpiarClienteAlGuardarChange,
  vibrate = () => {},
  showToast = () => {},
  ventasFlashOpen = false,
  onAbrirVentasFlash,
  onCerrarVentasFlash,
  ventasFlashFase = 'seleccion_cliente',
  onVentasFlashFaseChange = () => {},
  ventasFlashMicEstado = 'pausado',
  onVentasFlashToggleMic = () => {},
  onVentasFlashReiniciarEscucha = () => {},
  ventasFlashTextoEnVivo = '',
  ventasFlashLoteVoz = null,
  onRegistrarFiadoFlash
}) => {

  // Pre-carga silenciosa de catálogo en segundo plano al entrar en Registrar Fiado
  useEffect(() => {
    const isDemo = store.isDemoSession();
    supabaseCache.getProductos(isDemo).catch(() => {});
    if (!isDemo && (typeof navigator === 'undefined' || navigator.onLine)) {
      supabaseSync.fetchProductosFromSupabase().catch(() => {});
    }
  }, []);

  const montoNum = Number(monto) || 0;
  const saldo = clienteSeleccionado?.saldo || 0;
  const limite = clienteSeleccionado?.limite || 0;
  const disponible = clienteSeleccionado?.disponible;
  const disponibleNum = typeof disponible === 'number' && Number.isFinite(disponible) ? disponible : null;
  const ratioUso = limite > 0 ? saldo / limite : 0;
  const excedeDisponible = disponibleNum !== null && montoNum > disponibleNum;
  const nuevoSaldo = saldo + montoNum;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      const form = document.getElementById('form-fiado') as HTMLFormElement;
      if (form) form.requestSubmit();
    }
  };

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
      headerAction={
        onRegistrarFiadoFlash ? (
          <button
            type="button"
            onClick={() => {
              vibrate(15);
              onAbrirVentasFlash?.();
            }}
            aria-label="Abrir Ventas Flash por Voz"
            title="Ventas Flash por Voz"
            className="xl:hidden inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center gap-2 rounded-2xl bg-white px-3.5 text-xs font-black text-blue-700 shadow-sm transition hover:bg-blue-50 active:scale-95 lg:bg-blue-600 lg:text-white lg:hover:bg-blue-700"
          >
            <span className="relative flex items-center justify-center">
              <Mic className="h-4 w-4 shrink-0" />
              {ventasFlashOpen && ventasFlashMicEstado === 'escuchando' && (
                <span className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-white lg:ring-blue-600 animate-pulse" />
              )}
            </span>
            <span className="whitespace-nowrap sm:hidden">
              {clienteSeleccionado ? 'Dictar' : 'Voz'}
            </span>
            <span className="hidden whitespace-nowrap sm:inline">
              Ventas Flash
            </span>
          </button>
        ) : undefined
      }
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
              className={`w-full cursor-pointer rounded-2xl py-3.5 text-sm font-bold text-white shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 ${
                modoRafaga
                  ? 'bg-amber-600 hover:bg-amber-700 focus-visible:ring-amber-500 shadow-amber-600/20'
                  : 'bg-blue-600 hover:bg-blue-700 focus-visible:ring-blue-500'
              }`}
            >
              {isSubmitting
                ? 'Guardando fiado...'
                : modoRafaga
                  ? '⚡ Guardar y continuar (Siguiente)'
                  : 'Guardar fiado'}
            </button>
            <button
              type="button"
              onClick={onVolver}
              className="mt-2 w-full cursor-pointer rounded-2xl px-3 py-2.5 text-xs font-bold text-slate-500 transition hover:bg-slate-50 hover:text-slate-700"
            >
              {modoRafaga && contadorRafaga > 0 ? 'Terminar ráfaga y volver' : 'Cancelar y volver'}
            </button>
            <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-[10px] font-medium text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5" />
              Se registrará en el historial y la auditoría
            </p>
          </section>
        </>
      }
    >
      <form id="form-fiado" onSubmit={onSubmit} onKeyDown={handleKeyDown} className="space-y-4">
        {/* Banner Modo Ráfaga (Pasar libreta) */}
        <section className={`rounded-3xl border transition-all p-4 sm:p-5 ${
          modoRafaga
            ? 'border-amber-300 bg-gradient-to-r from-amber-500/10 via-amber-400/5 to-transparent shadow-sm'
            : 'border-slate-200 bg-white shadow-2xs'
        }`}>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3">
              <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl transition ${
                modoRafaga ? 'bg-amber-500 text-white shadow-md shadow-amber-500/20' : 'bg-slate-100 text-slate-500'
              }`}>
                <Zap className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-black text-slate-900">Modo Ráfaga (Pasar libreta)</h3>
                  {modoRafaga && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-[10px] font-black text-amber-900 tracking-wider uppercase">
                      Activo
                    </span>
                  )}
                </div>
                <p className="text-xs font-medium text-slate-500">
                  Guarda y deja el formulario listo para el siguiente fiado sin salir de la pantalla.
                </p>
              </div>
            </div>

            <label className="relative inline-flex items-center cursor-pointer select-none">
              <input
                type="checkbox"
                checked={!!modoRafaga}
                onChange={e => onModoRafagaChange?.(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-500"></div>
            </label>
          </div>

          {modoRafaga && (
            <div className="mt-4 pt-3 border-t border-amber-200/60 flex flex-wrap items-center justify-between gap-3 text-xs">
              <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={!!limpiarClienteAlGuardar}
                  onChange={e => onLimpiarClienteAlGuardarChange?.(e.target.checked)}
                  className="rounded border-slate-300 text-amber-600 focus:ring-amber-500 h-4 w-4"
                />
                <span>Limpiar cliente tras guardar (para buscar el siguiente del cuaderno)</span>
              </label>

              {contadorRafaga > 0 ? (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-100/90 border border-amber-300 text-amber-950 font-black text-[11px]">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>{contadorRafaga} fiados pasados</span>
                  {ultimoFiadoRafaga && (
                    <span className="text-amber-800 font-normal">
                      (último: {formatoMoneda(ultimoFiadoRafaga.monto)} a {ultimoFiadoRafaga.clienteNombre})
                    </span>
                  )}
                </div>
              ) : (
                <span className="text-[11px] text-amber-800 font-medium italic">
                  Tip: Presiona <kbd className="px-1.5 py-0.5 bg-white border border-amber-300 rounded text-[10px] font-mono font-bold shadow-2xs">Ctrl + Enter</kbd> para guardar al instante.
                </span>
              )}
            </div>
          )}
        </section>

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

        <div className="xl:hidden space-y-2">
          <button
            type="submit"
            disabled={isSubmitting}
            className={`w-full cursor-pointer rounded-2xl py-4 text-base font-bold text-white shadow-lg transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 ${
              modoRafaga
                ? 'bg-amber-600 hover:bg-amber-700 shadow-amber-600/20'
                : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            {isSubmitting
              ? 'Guardando Fiado...'
              : modoRafaga
                ? '⚡ Guardar y continuar (Siguiente)'
                : 'Guardar Fiado'}
          </button>
          {modoRafaga && (
            <button
              type="button"
              onClick={onVolver}
              className="w-full cursor-pointer rounded-2xl border border-slate-200 bg-white py-3 text-sm font-bold text-slate-700 shadow-xs"
            >
              {contadorRafaga > 0 ? `Terminar ráfaga (${contadorRafaga} guardados)` : 'Salir de ráfaga'}
            </button>
          )}
        </div>
      </form>

      {onRegistrarFiadoFlash && (
        <VentasFlashModal
          open={ventasFlashOpen}
          onClose={() => onCerrarVentasFlash?.()}
          fase={ventasFlashFase}
          onFaseChange={onVentasFlashFaseChange}
          estadoMicrofono={ventasFlashMicEstado}
          onToggleMicrofono={onVentasFlashToggleMic}
          onReiniciarEscucha={onVentasFlashReiniciarEscucha}
          textoEnVivo={ventasFlashTextoEnVivo}
          ultimoLoteVoz={ventasFlashLoteVoz}
          clientes={clientes}
          clienteId={clienteId}
          onClienteChange={onClienteChange}
          autorizados={autorizados}
          autorizadoId={autorizadoId}
          onAutorizadoChange={onAutorizadoChange}
          clienteSeleccionado={clienteSeleccionado}
          vibrate={vibrate}
          showToast={showToast}
          onRegistrarFiadoFlash={onRegistrarFiadoFlash}
        />
      )}
    </AdminFormShell>
  );
};
