import React from 'react';
import { ArrowLeft, Shield, Activity } from 'lucide-react';
import { Movimiento } from '../types';
import { store } from '../services/storeService';
import { CashFlowTrendChart } from './CashFlowTrendChart';

interface AdminAuditoriaViewProps {
  historial: Movimiento[];
  onVolver: () => void;
  vibrate: (ms?: number) => void;
}

export const AdminAuditoriaView: React.FC<AdminAuditoriaViewProps> = ({
  historial,
  onVolver,
  vibrate
}) => {
  const volver = () => {
    vibrate(10);
    onVolver();
  };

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
            <p className="text-xs text-slate-500">Bitácora de seguridad y operaciones</p>
          </div>
        </div>
      </div>

      <div className="w-full px-3 py-4 lg:px-6 xl:px-10 lg:py-6 pt-[calc(4.75rem+env(safe-area-inset-top))] lg:pt-6 space-y-6">
        {/* Tarjetas KPI de Auditoría */}
        <div className="grid grid-cols-3 gap-3 md:gap-4">
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 text-center shadow-xs">
            <div className="text-[10px] md:text-xs text-blue-600 font-bold uppercase tracking-wider">TOTAL REGISTROS</div>
            <div className="text-xl md:text-3xl font-black text-slate-900 mt-0.5">{store.getEstadisticasAuditoria().totalLogs}</div>
            <div className="text-[10px] text-slate-400 mt-0.5 hidden lg:block">Eventos en bitácora</div>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 text-center shadow-xs">
            <div className="text-[10px] md:text-xs text-emerald-600 font-bold uppercase tracking-wider">REGISTROS HOY</div>
            <div className="text-xl md:text-3xl font-black text-emerald-700 mt-0.5">{store.getEstadisticasAuditoria().hoy}</div>
            <div className="text-[10px] text-slate-400 mt-0.5 hidden lg:block">Actividad del día</div>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 text-center shadow-xs">
            <div className="text-[10px] md:text-xs text-purple-600 font-bold uppercase tracking-wider">ACCIONES ADMIN</div>
            <div className="text-xl md:text-3xl font-black text-purple-700 mt-0.5">{store.getEstadisticasAuditoria().admin}</div>
            <div className="text-[10px] text-slate-400 mt-0.5 hidden lg:block">Operaciones críticas</div>
          </div>
        </div>

        {/* Gráfico de flujo de caja (Recharts: Fiados vs Abonos últimos 30 días) */}
        <CashFlowTrendChart movimientos={historial.length > 0 ? historial : store.getHistorialAdmin()} />

        {/* Registro de Auditoría y Bitácora */}
        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100">
            <h3 className="font-extrabold text-sm md:text-base text-slate-900 flex items-center gap-2">
              <Activity className="w-4 h-4 text-blue-600" />
              Bitácora de Seguridad y Operaciones
            </h3>
            <span className="text-[11px] font-bold text-slate-400">
              {store.getLogsAuditoria().length} eventos
            </span>
          </div>

          <div className="divide-y divide-slate-100">
            {store.getLogsAuditoria().map(log => (
              <div key={log.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex justify-between items-start mb-1">
                  <div>
                    <div className="font-bold text-xs text-slate-800">{log.accion}</div>
                    <div className="text-[10px] text-slate-400">{log.usuario}</div>
                  </div>
                  <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-100">
                    {log.tipo}
                  </span>
                </div>
                <div className="text-xs text-slate-600 leading-relaxed">{log.detalle}</div>
                <div className="text-[10px] text-slate-400 mt-1 font-mono">
                  {new Date(log.fecha).toLocaleString('es-DO')}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
