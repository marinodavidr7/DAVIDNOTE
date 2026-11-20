import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowLeft,
  Shield,
  Activity,
  Search,
  Calculator,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { Movimiento } from '../types';
import { store, type AuditoriaSaldosMasivoResultado } from '../services/storeService';
import { supabaseSync } from '../services/supabaseSyncService';
import { formatoMoneda } from '../utils/paymentCycle';
import { CashFlowTrendChart } from './CashFlowTrendChart';

interface AdminAuditoriaViewProps {
  historial: Movimiento[];
  onVolver: () => void;
  vibrate: (ms?: number) => void;
}

type FiltroAuditoria = 'todos' | 'ediciones' | 'eliminaciones' | 'movimientos' | 'productos' | 'clientes';

export const AdminAuditoriaView: React.FC<AdminAuditoriaViewProps> = ({
  historial,
  onVolver,
  vibrate
}) => {
  const [tick, setTick] = useState(0);
  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState<FiltroAuditoria>('todos');
  const [auditando, setAuditando] = useState(false);
  const [resultadoAuditoria, setResultadoAuditoria] = useState<AuditoriaSaldosMasivoResultado | null>(null);
  const [avisoAuditoria, setAvisoAuditoria] = useState<string | null>(null);
  const [mostrarDetalleAuditoria, setMostrarDetalleAuditoria] = useState(true);

  const ejecutarAuditoriaMasiva = async () => {
    vibrate(10);
    setAuditando(true);
    setAvisoAuditoria(null);
    try {
      const resultado = await supabaseSync.auditarYRecalcularSaldosMasivoSupabase();
      // Sincronizar el dispositivo con la nube después de la auditoría
      try {
        await store.loadDataFromSupabase();
      } catch (e) {
        console.warn('No se pudo refrescar el store tras la auditoría:', e);
      }
      setResultadoAuditoria(resultado);
      setMostrarDetalleAuditoria(true);
      if (!resultado.ok) {
        setAvisoAuditoria(
          `⚠️ Auditoría con avisos (${resultado.errores.length}): ${resultado.errores.slice(0, 3).join(' · ')}`
        );
      } else if (resultado.corregidos.length === 0) {
        setAvisoAuditoria(`✅ Auditoría completada: ${resultado.revisados} cliente(s) revisados, todos los saldos están correctos.`);
      } else {
        setAvisoAuditoria(
          `✅ ${resultado.revisados} revisado(s) · ${resultado.corregidos.length} corregido(s). Los saldos y el estado FIFO fueron recalculados en Supabase.`
        );
      }
    } catch (err: any) {
      setAvisoAuditoria(`No se pudo completar la auditoría: ${err?.message || err}`);
    } finally {
      setAuditando(false);
    }
  };

  useEffect(() => {
    const refrescar = () => setTick((prev) => prev + 1);
    window.addEventListener('colmado_store_updated', refrescar);
    window.addEventListener('storage', refrescar);
    return () => {
      window.removeEventListener('colmado_store_updated', refrescar);
      window.removeEventListener('storage', refrescar);
    };
  }, []);

  const stats = useMemo(() => store.getEstadisticasAuditoria(), [tick, historial.length]);
  const logsBase = useMemo(() => store.getLogsAuditoria(), [tick, historial.length]);

  const logsFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return logsBase.filter((log) => {
      const acc = (log.accion || '').toLowerCase();
      const det = (log.detalle || '').toLowerCase();
      const usr = (log.usuario || '').toLowerCase();

      if (filtro === 'ediciones' && !acc.includes('edit') && !acc.includes('cambio') && !acc.includes('actualiz')) {
        return false;
      }
      if (filtro === 'eliminaciones' && !acc.includes('elimin') && !acc.includes('desactiv') && !acc.includes('bloque')) {
        return false;
      }
      if (filtro === 'movimientos' && !acc.includes('movimiento') && !acc.includes('fiado') && !acc.includes('abono') && !acc.includes('venta')) {
        return false;
      }
      if (filtro === 'productos' && !acc.includes('producto') && !acc.includes('precio') && !acc.includes('gasto')) {
        return false;
      }
      if (filtro === 'clientes' && !acc.includes('cliente') && !acc.includes('autorizado') && !acc.includes('límite') && !acc.includes('limite') && !acc.includes('pago')) {
        return false;
      }

      if (!q) return true;
      return acc.includes(q) || det.includes(q) || usr.includes(q) || (log.tipo || '').toLowerCase().includes(q);
    });
  }, [logsBase, busqueda, filtro]);

  const volver = () => {
    vibrate(10);
    onVolver();
  };

  const filtrosChips: { id: FiltroAuditoria; label: string }[] = [
    { id: 'todos', label: 'Todos' },
    { id: 'ediciones', label: 'Ediciones' },
    { id: 'eliminaciones', label: 'Eliminaciones' },
    { id: 'movimientos', label: 'Movimientos' },
    { id: 'productos', label: 'Productos / Gastos' },
    { id: 'clientes', label: 'Clientes' },
  ];

  return (
    <div className="flex-1 w-full bg-slate-50 min-h-[100dvh] lg:h-screen lg:overflow-y-auto lg:overscroll-contain main-content-scroll pb-12">
      {/* HEADER MOVIL (< 1024px) - fijo arriba con safe-area */}
      <div className="lg:hidden fixed top-0 left-0 right-0 z-40 flex items-center justify-between gap-2 bg-blue-700 text-white p-4 shadow-md pt-[calc(1.25rem+env(safe-area-inset-top))]">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={volver}
            className="w-10 h-10 rounded-xl bg-white/20 hover:bg-white/30 flex items-center justify-center shrink-0 transition active:scale-95 cursor-pointer"
            title="Volver al Panel"
            aria-label="Cerrar auditoría"
          >
            <ArrowLeft className="w-5 h-5 text-white" />
          </button>
          <div className="min-w-0">
            <h2 className="text-base font-black leading-tight text-white truncate">Auditoría del Sistema</h2>
            <p className="text-[10px] text-blue-200 truncate">Bitácora de seguridad y operaciones</p>
          </div>
        </div>
        <span className="w-10 h-10 rounded-xl bg-yellow-400/20 text-yellow-300 flex items-center justify-center shrink-0">
          <Shield className="w-5 h-5" />
        </span>
      </div>

      {/* HEADER ESCRITORIO (>= 1024px) - 100% Ancho Completo */}
      <div className="hidden lg:flex justify-between items-center gap-4 w-full px-6 xl:px-10 pt-6 pb-4 mb-2 border-b border-slate-200 bg-white">
        <div className="flex items-center gap-3">
          <button
            onClick={volver}
            className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center shrink-0 transition active:scale-95 cursor-pointer"
            title="Volver al Panel"
            aria-label="Cerrar auditoría"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h2 className="text-2xl font-black text-slate-900 flex items-center gap-2 tracking-tight">
              <Shield className="w-6 h-6 text-blue-600" />
              Auditoría del Sistema
            </h2>
            <p className="text-xs text-slate-500">Bitácora de seguridad, ediciones y eliminaciones</p>
          </div>
        </div>
      </div>

      <div className="w-full px-3 py-4 lg:px-6 xl:px-10 lg:py-6 pt-[calc(4.75rem+env(safe-area-inset-top))] lg:pt-6 space-y-6">
        {/* Tarjetas KPI de Auditoría */}
        <div className="grid grid-cols-3 gap-3 md:gap-4">
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 text-center shadow-xs">
            <div className="text-[10px] md:text-xs text-blue-600 font-bold uppercase tracking-wider">TOTAL REGISTROS</div>
            <div className="text-xl md:text-3xl font-black text-slate-900 mt-0.5">{stats.totalLogs}</div>
            <div className="text-[10px] text-slate-400 mt-0.5 hidden lg:block">Eventos en bitácora</div>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 text-center shadow-xs">
            <div className="text-[10px] md:text-xs text-emerald-600 font-bold uppercase tracking-wider">REGISTROS HOY</div>
            <div className="text-xl md:text-3xl font-black text-emerald-700 mt-0.5">{stats.hoy}</div>
            <div className="text-[10px] text-slate-400 mt-0.5 hidden lg:block">Actividad del día</div>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 text-center shadow-xs">
            <div className="text-[10px] md:text-xs text-purple-600 font-bold uppercase tracking-wider">ACCIONES ADMIN</div>
            <div className="text-xl md:text-3xl font-black text-purple-700 mt-0.5">{stats.admin}</div>
            <div className="text-[10px] text-slate-400 mt-0.5 hidden lg:block">Operaciones críticas</div>
          </div>
        </div>

        {/* Gráfico de flujo de caja (Recharts: Fiados vs Abonos últimos 30 días) */}
        <CashFlowTrendChart movimientos={historial.length > 0 ? historial : store.getHistorialAdmin()} />

        {/* Auditoría y Recálculo Masivo de Saldos */}
        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <h3 className="font-extrabold text-sm md:text-base text-slate-900 flex items-center gap-2">
              <Calculator className="w-4 h-4 text-violet-600" />
              Auditoría y Recálculo Masivo de Saldos
            </h3>
            <span className="text-[10px] font-bold uppercase tracking-wider text-violet-700 bg-violet-50 border border-violet-100 rounded-full px-2.5 py-1">
              {resultadoAuditoria?.origen === 'rpc' ? 'RPC · Base de datos' : resultadoAuditoria?.origen === 'fallback' ? 'Respaldo JS' : 'Motor local'}
            </span>
          </div>

          <p className="text-xs text-slate-500 leading-relaxed">
            Recorre <strong>todos</strong> los clientes: suma sus fiados a crédito (excluyendo compras al contado),
            reparte los abonos con FIFO cronológico y fija el saldo exacto en cada cuenta. Corrige discrepancias
            provocadas por movimientos o abonos borrados/editados.
          </p>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <button
              type="button"
              onClick={ejecutarAuditoriaMasiva}
              disabled={auditando}
              className="px-5 py-2.5 bg-violet-700 hover:bg-violet-800 active:scale-[0.98] text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {auditando ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Auditando y recalculando...
                </>
              ) : (
                <>
                  <Calculator className="w-4 h-4" />
                  Auditar y Recalcular Saldos
                </>
              )}
            </button>
            {avisoAuditoria && (
              <div className="flex items-start gap-2 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                {avisoAuditoria.startsWith('⚠️') ? (
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                )}
                <span className="leading-snug">{avisoAuditoria}</span>
              </div>
            )}
          </div>

          {resultadoAuditoria && (
            <div className="rounded-2xl border border-violet-100 bg-violet-50/40 overflow-hidden">
              <button
                type="button"
                onClick={() => setMostrarDetalleAuditoria((v) => !v)}
                className="w-full flex items-center justify-between gap-2 px-4 py-2.5 text-xs font-bold text-violet-900 hover:bg-violet-50 transition cursor-pointer"
              >
                <span>
                  {resultadoAuditoria.revisados} revisado(s) · {resultadoAuditoria.corregidos.length} corregido(s)
                  {resultadoAuditoria.errores.length > 0 && ` · ${resultadoAuditoria.errores.length} aviso(s)`}
                </span>
                {mostrarDetalleAuditoria ? (
                  <ChevronUp className="w-4 h-4 text-violet-500" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-violet-500" />
                )}
              </button>

              {mostrarDetalleAuditoria && (
                <div className="border-t border-violet-100">
                  {resultadoAuditoria.corregidos.length === 0 ? (
                    <div className="px-4 py-4 text-center text-xs font-semibold text-emerald-700">
                      ✓ Ningún cliente requería corrección.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-[11px]">
                        <thead>
                          <tr className="text-[10px] uppercase tracking-wider text-violet-800 bg-violet-100/60">
                            <th className="px-4 py-2 font-extrabold">Cliente</th>
                            <th className="px-4 py-2 font-extrabold text-right">Fiados</th>
                            <th className="px-4 py-2 font-extrabold text-right">Abonos</th>
                            <th className="px-4 py-2 font-extrabold text-right">Anterior</th>
                            <th className="px-4 py-2 font-extrabold text-right">Nuevo</th>
                            <th className="px-4 py-2 font-extrabold text-right">Ajuste</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-violet-100">
                          {resultadoAuditoria.corregidos.map((corr) => (
                            <tr key={corr.idCliente} className="text-slate-700">
                              <td className="px-4 py-2 font-bold">{corr.nombre}</td>
                              <td className="px-4 py-2 text-right tabular-nums">{formatoMoneda(corr.fiadosTotal)}</td>
                              <td className="px-4 py-2 text-right tabular-nums">{formatoMoneda(corr.abonosTotal)}</td>
                              <td className="px-4 py-2 text-right tabular-nums">{formatoMoneda(corr.saldoAnterior)}</td>
                              <td className="px-4 py-2 text-right font-bold tabular-nums">{formatoMoneda(corr.saldoNuevo)}</td>
                              <td className={`px-4 py-2 text-right font-bold tabular-nums ${corr.diferencia > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                                {corr.diferencia > 0 ? '+' : ''}{formatoMoneda(corr.diferencia)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  {resultadoAuditoria.errores.length > 0 && (
                    <ul className="px-4 py-2 border-t border-violet-100 text-[10px] text-amber-800 list-disc list-inside space-y-0.5">
                      {resultadoAuditoria.errores.slice(0, 5).map((err, i) => (
                        <li key={i}>{err}</li>
                      ))}
                      {resultadoAuditoria.errores.length > 5 && (
                        <li>…y {resultadoAuditoria.errores.length - 5} aviso(s) más</li>
                      )}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Registro de Auditoría y Bitácora */}
        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <h3 className="font-extrabold text-sm md:text-base text-slate-900 flex items-center gap-2">
              <Activity className="w-4 h-4 text-blue-600" />
              Bitácora de Seguridad y Operaciones
            </h3>
            <span className="text-[11px] font-bold text-slate-400">
              {logsFiltrados.length} de {logsBase.length} eventos
            </span>
          </div>

          {/* Buscador y Filtros */}
          <div className="space-y-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar por acción, cliente, producto, usuario o detalle..."
                className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-400"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {filtrosChips.map((chip) => {
                const activo = filtro === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => {
                      vibrate(8);
                      setFiltro(chip.id);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      activo
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {logsFiltrados.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                No hay registros que coincidan con el filtro aplicado.
              </div>
            ) : (
              logsFiltrados.map(log => {
                const accLower = (log.accion || '').toLowerCase();
                const isDelete = accLower.includes('elimin') || accLower.includes('desactiv') || accLower.includes('bloque');
                const isEdit = accLower.includes('edit') || accLower.includes('cambio') || accLower.includes('actualiz');
                return (
                  <div key={log.id} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex justify-between items-start mb-1 gap-2">
                      <div>
                        <div className="font-bold text-xs text-slate-800">{log.accion}</div>
                        <div className="text-[10px] text-slate-400">{log.usuario}</div>
                      </div>
                      <span
                        className={`text-[9px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${
                          isDelete
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : isEdit
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-blue-50 text-blue-700 border-blue-100'
                        }`}
                      >
                        {log.tipo}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 leading-relaxed break-words">{log.detalle}</div>
                    <div className="text-[10px] text-slate-400 mt-1 font-mono">
                      {new Date(log.fecha).toLocaleString('es-DO')}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
