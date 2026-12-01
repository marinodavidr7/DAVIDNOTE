import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  DollarSign,
  History,
  ListPlus,
  ReceiptText,
  ShieldCheck,
  User,
  Zap
} from 'lucide-react';
import { esFiadoReal, extraerReciboDeMovimiento, type ClienteCalculado, type Movimiento } from '../types';
import { formatearFechaHora, formatoMoneda } from '../utils/paymentCycle';
import { timeSyncService } from '../services/timeSyncService';
import { supabaseCache } from '../services/supabaseCacheService';
import { supabaseSync } from '../services/supabaseSyncService';
import { store } from '../services/storeService';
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
  onSubmitLote?: (items: Array<{ monto: number; observaciones: string }>) => Promise<{ success: boolean }>;
  isSubmitting: boolean;
  onVolver: () => void;
  modoRafaga?: boolean;
  onModoRafagaChange?: (activo: boolean) => void;
  contadorRafaga?: number;
  ultimoFiadoRafaga?: { clienteNombre: string; monto: number; cantidad?: number } | null;
  limpiarClienteAlGuardar?: boolean;
  onLimpiarClienteAlGuardarChange?: (limpiar: boolean) => void;
  vibrate?: (ms?: number) => void;
  showToast?: (titulo: string, msj?: string, tipo?: 'success' | 'error' | 'info' | 'warning') => void;
  historial?: Movimiento[];
}

const MONTOS_RAPIDOS = [100, 250, 500, 1000];
const RAFAGA_SUBMODO_KEY = 'colmapp_rafaga_submodo';

interface ParsedFiadoItem {
  monto: number;
  observaciones: string;
}

interface ParsedListaResult {
  items: ParsedFiadoItem[];
  total: number;
  invalidLines: Array<{ lineNum: number; raw: string }>;
}

function parsearListaFiados(texto: string, observacionGeneral: string): ParsedListaResult {
  const items: ParsedFiadoItem[] = [];
  const invalidLines: Array<{ lineNum: number; raw: string }> = [];
  const obsDefault = observacionGeneral.trim();
  const lines = texto.split(/\r?\n/);

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) return;

    // Caso 1: varios montos en la misma línea separados por espacios, comas o punto y coma (ej: "24, 45, 70" o "24 45 70")
    const soloNumerosYSeps = /^[0-9.,;\s$RDrd+]+$/.test(line);
    if (soloNumerosYSeps) {
      const cleaned = line.replace(/(?:RD\$|\$)/gi, ' ');
      const rawChunks = cleaned.split(/[\s;+]+/).map(t => t.replace(/^,+|,+$/g, '').trim()).filter(Boolean);
      const tokens: string[] = [];
      for (const chunk of rawChunks) {
        // Miles con coma estándar (ej. 1,250 o 1,250.50)
        if (/^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/.test(chunk)) {
          tokens.push(chunk.replace(/,/g, ''));
        } else if ((chunk.match(/,/g) || []).length >= 2) {
          // Lista pegada sin espacios (ej. 24,45,70)
          chunk.split(',').map(p => p.trim()).filter(Boolean).forEach(p => tokens.push(p));
        } else {
          tokens.push(chunk);
        }
      }
      if (tokens.length > 0) {
        let lineValid = true;
        const parsedTokens: number[] = [];
        for (const tok of tokens) {
          const norm = tok.replace(/,/g, '.').replace(/^\.+|\.+$/g, '');
          const num = Number(norm);
          if (!Number.isFinite(num) || num <= 0) {
            lineValid = false;
            break;
          }
          parsedTokens.push(Math.round(num * 100) / 100);
        }
        if (lineValid && parsedTokens.length > 0) {
          for (const m of parsedTokens) {
            items.push({ monto: m, observaciones: obsDefault });
          }
          return;
        }
      }
    }

    // Caso 2: monto seguido de detalle opcional en la línea (ej: "45 salami" o "24 - arroz")
    const matchConDetalle = line.match(/^(?:RD\$|\$)?\s*(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?:\s*[-–:|]?\s*(.+))?$/i);
    if (matchConDetalle) {
      const rawNum = /^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/.test(matchConDetalle[1])
        ? matchConDetalle[1].replace(/,/g, '')
        : matchConDetalle[1].replace(',', '.');
      const monto = Math.round(Number(rawNum) * 100) / 100;
      const detalle = (matchConDetalle[2] || '').trim();
      if (Number.isFinite(monto) && monto > 0) {
        items.push({ monto, observaciones: detalle || obsDefault });
        return;
      }
    }

    invalidLines.push({ lineNum: idx + 1, raw: line });
  });

  const total = Math.round(items.reduce((acc, it) => acc + it.monto, 0) * 100) / 100;
  return { items, total, invalidLines };
}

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
  onSubmitLote,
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
  historial,
}) => {

  const [subModoRafaga, setSubModoRafaga] = useState<'uno' | 'lote'>(() => {
    try {
      const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(RAFAGA_SUBMODO_KEY) : null;
      return saved === 'uno' ? 'uno' : 'lote';
    } catch {
      return 'lote';
    }
  });
  const [listaFiadosTexto, setListaFiadosTexto] = useState('');
  const listaTextareaRef = useRef<HTMLTextAreaElement>(null);

  const cambiarSubModoRafaga = (next: 'uno' | 'lote') => {
    setSubModoRafaga(next);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(RAFAGA_SUBMODO_KEY, next);
      }
    } catch {}
  };

  // Pre-carga silenciosa de catálogo en segundo plano al entrar en Registrar Fiado
  useEffect(() => {
    const isDemo = store.isDemoSession();
    supabaseCache.getProductos(isDemo).catch(() => {});
    if (!isDemo && (typeof navigator === 'undefined' || navigator.onLine)) {
      supabaseSync.fetchProductosFromSupabase().catch(() => {});
    }
  }, []);

  const esModoLote = Boolean(modoRafaga && subModoRafaga === 'lote' && onSubmitLote);

  const parsedLote = useMemo(
    () => (esModoLote ? parsearListaFiados(listaFiadosTexto, observaciones) : { items: [], total: 0, invalidLines: [] }),
    [esModoLote, listaFiadosTexto, observaciones]
  );

  const montoNum = esModoLote ? parsedLote.total : (Number(monto) || 0);
  const saldo = clienteSeleccionado?.saldo || 0;
  const limite = clienteSeleccionado?.limite || 0;
  const disponible = clienteSeleccionado?.disponible;
  const disponibleNum = typeof disponible === 'number' && Number.isFinite(disponible) ? disponible : null;
  const ratioUso = limite > 0 ? saldo / limite : 0;
  const excedeDisponible = disponibleNum !== null && montoNum > disponibleNum;
  const nuevoSaldo = saldo + montoNum;

  const handleFormSubmit = async (e: React.FormEvent) => {
    if (!esModoLote) {
      onSubmit(e);
      return;
    }
    e.preventDefault();
    if (parsedLote.invalidLines.length > 0) {
      showToast(
        'Revisa la lista',
        `Línea ${parsedLote.invalidLines[0].lineNum} ("${parsedLote.invalidLines[0].raw}") no es un monto válido`,
        'warning'
      );
      return;
    }
    if (parsedLote.items.length === 0) {
      showToast('Lista vacía', 'Escribe al menos un monto (ej. 24, 45, 70)', 'warning');
      return;
    }
    if (!onSubmitLote) return;
    const res = await onSubmitLote(parsedLote.items);
    if (res.success) {
      setListaFiadosTexto('');
      requestAnimationFrame(() => listaTextareaRef.current?.focus());
    }
  };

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

  const selectedClientIdNum = clienteSeleccionado
    ? Number(clienteSeleccionado.id)
    : (clienteId ? Number(clienteId) : null);

  const ultimos4Fiados = useMemo(() => {
    if (!selectedClientIdNum || Number.isNaN(selectedClientIdNum)) return [];
    const fuente = historial && historial.length > 0 ? historial : store.getHistorialAdmin();
    return [...fuente]
      .filter(mov => esFiadoReal(mov) && Number(mov.idCliente) === selectedClientIdNum)
      .sort((a, b) => {
        const fa = new Date(a.fechaHora).getTime();
        const fb = new Date(b.fechaHora).getTime();
        const porFecha = (isNaN(fb) ? 0 : fb) - (isNaN(fa) ? 0 : fa);
        return porFecha || (Number(b.idMov) || 0) - (Number(a.idMov) || 0);
      })
      .slice(0, 4);
  }, [historial, selectedClientIdNum]);

  const renderUltimosFiadosPC = () => (
    <section className="hidden lg:block">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-600">
          <History className="h-4 w-4 text-blue-600" />
          <span>Últimos 4 fiados</span>
          {clienteSeleccionado && (
            <>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="normal-case font-bold text-slate-800">{clienteSeleccionado.nombre}</span>
            </>
          )}
        </div>
        {clienteSeleccionado && (
          <span className="text-xs font-semibold text-slate-400 tabular-nums">
            {ultimos4Fiados.length > 0
              ? `${ultimos4Fiados.length} de los más recientes`
              : 'Sin registros previos'}
          </span>
        )}
      </div>

      {!clienteSeleccionado ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-5 py-4 text-xs font-medium text-slate-500">
          Selecciona un cliente arriba para ver sus últimos 4 fiados registrados.
        </div>
      ) : ultimos4Fiados.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-5 py-4 text-xs font-medium text-slate-500">
          {clienteSeleccionado.nombre} aún no tiene fiados registrados.
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
          {ultimos4Fiados.map((mov, idx) => {
            const dates = mov.fechaTexto && mov.hora
              ? { fechaTexto: mov.fechaTexto, hora: mov.hora }
              : formatearFechaHora(mov.fechaHora);
            const parsedPos = extraerReciboDeMovimiento(mov);
            const detalleCorto = parsedPos.esVentaPos
              ? `${parsedPos.ticketNumero ? `Ticket ${parsedPos.ticketNumero} · ` : ''}${parsedPos.items.length} producto${parsedPos.items.length === 1 ? '' : 's'}`
              : (mov.observaciones || '').trim();
            const nombreCliente = mov.nombreCliente || clienteSeleccionado.nombre;
            const autorizadoDistinto =
              mov.autorizadoNombre &&
              mov.autorizadoNombre !== '-' &&
              mov.autorizadoNombre.toLowerCase() !== nombreCliente.toLowerCase();
            const esParcial =
              !mov.pagado &&
              typeof mov.saldoPendiente === 'number' &&
              mov.saldoPendiente > 0 &&
              mov.saldoPendiente < mov.monto;

            return (
              <div
                key={mov.uuid || `${mov.idMov}-${idx}`}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                    <span className="truncate text-slate-500 tabular-nums">
                      {dates.fechaTexto} · {dates.hora}
                    </span>
                    {mov.pagado ? (
                      <span className="shrink-0 font-bold text-emerald-600">Saldado</span>
                    ) : esParcial ? (
                      <span className="shrink-0 font-bold text-amber-600 tabular-nums">
                        Resta {formatoMoneda(mov.saldoPendiente!)}
                      </span>
                    ) : (
                      <span className="shrink-0 font-bold text-slate-400">Pendiente</span>
                    )}
                  </div>
                  <p className="mt-2 text-lg font-black tracking-tight text-slate-900 tabular-nums">
                    {formatoMoneda(mov.monto)}
                  </p>
                </div>

                <div className="mt-2.5 border-t border-slate-100 pt-2 text-[11px]">
                  <p className="truncate font-semibold text-slate-700">
                    {autorizadoDistinto ? `Por ${mov.autorizadoNombre}` : 'Titular'}
                  </p>
                  <p className="mt-0.5 truncate text-slate-400">
                    {detalleCorto || 'Sin detalle registrado'}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );

  return (
    <AdminFormShell
      tone="blue"
      title="Registrar fiado"
      subtitle="Carga un consumo a la cuenta del cliente"
      onVolver={onVolver}
      wide
      belowGrid={renderUltimosFiadosPC()}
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
                  {esModoLote && (
                    <SummaryRow
                      label="Fiados en lista"
                      value={`${parsedLote.items.length} registro${parsedLote.items.length === 1 ? '' : 's'}`}
                    />
                  )}
                  <SummaryRow label={esModoLote ? 'Total lote' : 'Este fiado'} value={formatoMoneda(montoNum)} strong />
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
              disabled={isSubmitting || (esModoLote && (parsedLote.items.length === 0 || parsedLote.invalidLines.length > 0))}
              className={`w-full cursor-pointer rounded-2xl py-3.5 text-sm font-bold text-white shadow-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 ${
                modoRafaga
                  ? 'bg-amber-600 hover:bg-amber-700 focus-visible:ring-amber-500 shadow-amber-600/20'
                  : 'bg-blue-600 hover:bg-blue-700 focus-visible:ring-blue-500'
              }`}
            >
              {isSubmitting
                ? 'Guardando fiado...'
                : esModoLote
                  ? parsedLote.items.length > 0
                    ? `⚡ Guardar ${parsedLote.items.length} fiado${parsedLote.items.length === 1 ? '' : 's'} (${formatoMoneda(parsedLote.total)})`
                    : '⚡ Escribe los montos para guardar'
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
      <form id="form-fiado" onSubmit={handleFormSubmit} onKeyDown={handleKeyDown} className="space-y-4">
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
                  Guarda rápido sin salir de la pantalla; escribe uno por uno o varios montos seguidos.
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
            <div className="mt-4 pt-3 border-t border-amber-200/60 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center gap-1 rounded-xl bg-white/90 p-1 border border-amber-200/80">
                  <button
                    type="button"
                    onClick={() => cambiarSubModoRafaga('lote')}
                    className={`cursor-pointer whitespace-nowrap shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      subModoRafaga === 'lote'
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Lista seguida (varios a la vez)
                  </button>
                  <button
                    type="button"
                    onClick={() => cambiarSubModoRafaga('uno')}
                    className={`cursor-pointer whitespace-nowrap shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      subModoRafaga === 'uno'
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Uno por uno
                  </button>
                </div>

                {contadorRafaga > 0 ? (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-100/90 border border-amber-300 text-amber-950 font-black text-[11px]">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>{contadorRafaga} fiados pasados</span>
                    {ultimoFiadoRafaga && (
                      <span className="text-amber-800 font-normal">
                        ({ultimoFiadoRafaga.cantidad && ultimoFiadoRafaga.cantidad > 1 ? `último lote (${ultimoFiadoRafaga.cantidad})` : 'último'}: {formatoMoneda(ultimoFiadoRafaga.monto)} a {ultimoFiadoRafaga.clienteNombre})
                      </span>
                    )}
                  </div>
                ) : (
                  <span className="text-[11px] text-amber-800 font-medium italic">
                    Tip: Presiona <kbd className="px-1.5 py-0.5 bg-white border border-amber-300 rounded text-[10px] font-mono font-bold shadow-2xs">Ctrl + Enter</kbd> para guardar al instante.
                  </span>
                )}
              </div>

              <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={!!limpiarClienteAlGuardar}
                  onChange={e => onLimpiarClienteAlGuardarChange?.(e.target.checked)}
                  className="rounded border-slate-300 text-amber-600 focus:ring-amber-500 h-4 w-4"
                />
                <span>Limpiar cliente tras guardar (para buscar el siguiente del cuaderno)</span>
              </label>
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

        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <SectionTitle
            icon={esModoLote ? <ListPlus className="h-5 w-5" /> : <DollarSign className="h-5 w-5" />}
            title={esModoLote ? 'Lista seguida de fiados' : 'Detalle del fiado'}
            subtitle={
              esModoLote
                ? 'Escribe varios montos uno detrás de otro sin guardar entre cada uno; al final guarda todos juntos'
                : 'Monto del consumo y referencia de los artículos'
            }
          />

          {esModoLote ? (
            <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label className="block text-xs font-bold uppercase tracking-wide text-slate-700">
                    Montos (uno por línea o separados por coma) *
                  </label>
                  {listaFiadosTexto.trim() && (
                    <button
                      type="button"
                      onClick={() => setListaFiadosTexto('')}
                      className="cursor-pointer text-[11px] font-bold text-slate-400 hover:text-slate-700"
                    >
                      Limpiar
                    </button>
                  )}
                </div>
                <textarea
                  ref={listaTextareaRef}
                  value={listaFiadosTexto}
                  onChange={e => setListaFiadosTexto(e.target.value)}
                  inputMode="decimal"
                  placeholder={'24\n45\n70'}
                  rows={6}
                  className="w-full rounded-2xl border-2 border-slate-200 px-4 py-3 font-mono text-base font-bold leading-relaxed text-slate-900 tabular-nums focus:border-amber-500 focus:outline-hidden"
                />
                <p className="mt-1.5 text-[11px] font-medium text-slate-500">
                  Presiona <kbd className="rounded border border-slate-200 bg-slate-50 px-1 py-0.5 font-mono text-[10px] font-bold">Enter</kbd> después de cada monto. También puedes escribir detalle en la línea, ej. <span className="font-mono text-slate-700">45 salami</span>.
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {MONTOS_RAPIDOS.map(valor => (
                    <button
                      key={valor}
                      type="button"
                      onClick={() =>
                        setListaFiadosTexto(prev => {
                          const base = prev.replace(/\s+$/, '');
                          return base ? `${base}\n${valor}` : String(valor);
                        })
                      }
                      className="cursor-pointer rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 transition hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800 whitespace-nowrap shrink-0 tabular-nums"
                    >
                      + RD${valor}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-700">
                    Nota general (para montos sin detalle)
                  </label>
                  <input
                    type="text"
                    value={observaciones}
                    onChange={e => onObservacionesChange(e.target.value)}
                    placeholder="Ej. Libreta martes, despensa..."
                    className="w-full rounded-2xl border-2 border-slate-200 px-4 py-2.5 text-sm text-slate-800 focus:border-amber-500 focus:outline-hidden"
                  />
                </div>

                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 pb-2 text-xs">
                    <span className="font-black text-slate-700">
                      Vista previa ({parsedLote.items.length} fiado{parsedLote.items.length === 1 ? '' : 's'})
                    </span>
                    <span className="font-black text-amber-700 tabular-nums">
                      Total: {formatoMoneda(parsedLote.total)}
                    </span>
                  </div>

                  {parsedLote.invalidLines.length > 0 && (
                    <div className="mt-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700">
                      {parsedLote.invalidLines.map(err => (
                        <div key={err.lineNum}>
                          Línea {err.lineNum}: &ldquo;{err.raw}&rdquo; no es un monto válido.
                        </div>
                      ))}
                    </div>
                  )}

                  {parsedLote.items.length === 0 ? (
                    <p className="py-5 text-center text-xs font-medium text-slate-400">
                      Aquí aparecerá cada fiado conforme los escribas uno detrás de otro.
                    </p>
                  ) : (
                    <ul className="mt-2 max-h-44 space-y-1 overflow-y-auto pr-1 text-xs">
                      {parsedLote.items.map((item, idx) => (
                        <li
                          key={`${idx}-${item.monto}`}
                          className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-1.5 border border-slate-100"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="text-[11px] font-bold text-slate-400 tabular-nums">#{idx + 1}</span>
                            <span className="truncate text-slate-600">
                              {item.observaciones || 'Sin detalle'}
                            </span>
                          </div>
                          <span className="shrink-0 font-black text-slate-900 tabular-nums">
                            {formatoMoneda(item.monto)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
              <div>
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
                    className="w-full rounded-2xl border-2 border-slate-200 py-3 pl-14 pr-4 text-2xl font-black text-slate-900 tabular-nums focus:border-blue-600 focus:outline-hidden"
                    required={!esModoLote}
                  />
                </div>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {MONTOS_RAPIDOS.map(valor => (
                    <button
                      key={valor}
                      type="button"
                      onClick={() => onMontoChange(String(valor))}
                      className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-bold transition whitespace-nowrap shrink-0 tabular-nums ${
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

              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-700">
                  Observaciones / Artículos (Opcional)
                </label>
                <textarea
                  value={observaciones}
                  onChange={e => onObservacionesChange(e.target.value)}
                  placeholder="Ej. Arroz, aceite, salami..."
                  rows={4}
                  className="w-full resize-none rounded-2xl border-2 border-slate-200 px-4 py-3 text-sm text-slate-800 focus:border-blue-600 focus:outline-hidden"
                />
              </div>
            </div>
          )}
        </section>

        <div className="xl:hidden space-y-2">
          <button
            type="submit"
            disabled={isSubmitting || (esModoLote && (parsedLote.items.length === 0 || parsedLote.invalidLines.length > 0))}
            className={`w-full cursor-pointer rounded-2xl py-4 text-base font-bold text-white shadow-lg transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 ${
              modoRafaga
                ? 'bg-amber-600 hover:bg-amber-700 shadow-amber-600/20'
                : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            {isSubmitting
              ? 'Guardando Fiado...'
              : esModoLote
                ? parsedLote.items.length > 0
                  ? `⚡ Guardar ${parsedLote.items.length} fiado${parsedLote.items.length === 1 ? '' : 's'} (${formatoMoneda(parsedLote.total)})`
                  : '⚡ Escribe los montos para guardar'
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

    </AdminFormShell>
  );
};
