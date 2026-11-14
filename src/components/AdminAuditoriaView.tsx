import React, { useState, useEffect, useMemo } from 'react';
import { ArrowLeft, Shield, Activity, Search } from 'lucide-react';
import { Movimiento } from '../types';
import { store } from '../services/storeService';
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
