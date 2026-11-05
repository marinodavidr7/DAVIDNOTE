import React, { useMemo, useState } from 'react';
import { Calendar, ShoppingBag, ArrowDownLeft } from 'lucide-react';
import { Movimiento } from '../../types';
import { formatoMoneda } from '../../utils/paymentCycle';

interface AnaliticaPatronSemanalProps {
  historial: Movimiento[];
}

export const AnaliticaPatronSemanal: React.FC<AnaliticaPatronSemanalProps> = ({ historial }) => {
  const [diaHover, setDiaHover] = useState<number | null>(null);

  const datosPorDia = useMemo(() => {
    // 0 = Domingo, 1 = Lunes, ..., 6 = Sábado
    const dias = [
      { key: 1, dia: 'Lunes', diaCorto: 'Lun', fiados: 0, abonos: 0, transacciones: 0 },
      { key: 2, dia: 'Martes', diaCorto: 'Mar', fiados: 0, abonos: 0, transacciones: 0 },
      { key: 3, dia: 'Miércoles', diaCorto: 'Mié', fiados: 0, abonos: 0, transacciones: 0 },
      { key: 4, dia: 'Jueves', diaCorto: 'Jue', fiados: 0, abonos: 0, transacciones: 0 },
      { key: 5, dia: 'Viernes', diaCorto: 'Vie', fiados: 0, abonos: 0, transacciones: 0 },
      { key: 6, dia: 'Sábado', diaCorto: 'Sáb', fiados: 0, abonos: 0, transacciones: 0 },
      { key: 0, dia: 'Domingo', diaCorto: 'Dom', fiados: 0, abonos: 0, transacciones: 0 }
    ];

    historial.forEach(m => {
      if (!m.fechaHora) return;
      const f = new Date(m.fechaHora);
      if (isNaN(f.getTime())) return;
      const dayIndex = f.getDay();
      const target = dias.find(d => d.key === dayIndex);
      if (target) {
        target.transacciones++;
        if (m.tipo === 'Fiado') {
          target.fiados += m.monto || 0;
        } else if (m.tipo === 'Abono') {
          target.abonos += m.monto || 0;
        }
      }
    });

    return dias.map(d => ({
      ...d,
      etiqueta: d.diaCorto,
      fiados: Math.round(d.fiados),
      abonos: Math.round(d.abonos)
    }));
  }, [historial]);

  const { diaMasFiado, diaMasAbono } = useMemo(() => {
    let maxF = { dia: '—', monto: 0 };
    let maxA = { dia: '—', monto: 0 };
    datosPorDia.forEach(d => {
      if (d.fiados > maxF.monto) maxF = { dia: d.dia, monto: d.fiados };
      if (d.abonos > maxA.monto) maxA = { dia: d.dia, monto: d.abonos };
    });
    return { diaMasFiado: maxF, diaMasAbono: maxA };
  }, [datosPorDia]);

  const maxValor = Math.max(1000, ...datosPorDia.map(d => Math.max(d.fiados, d.abonos)));

  const svgWidth = 520;
  const svgHeight = 200;
  const paddingLeft = 40;
  const paddingRight = 15;
  const paddingTop = 20;
  const paddingBottom = 30;
  const chartWidth = svgWidth - paddingLeft - paddingRight;
  const chartHeight = svgHeight - paddingTop - paddingBottom;

  const n = datosPorDia.length;
  const pasoX = chartWidth / n;
  const barWidth = Math.min(18, (pasoX - 16) / 2);

  const ticksY = [0, 0.5, 1].map(pct => {
    const valor = Math.round(maxValor * pct);
    const y = paddingTop + chartHeight - pct * chartHeight;
    return { valor, y };
  });

  const diaActivo = diaHover !== null ? datosPorDia[diaHover] : null;

  return (
    <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/80 shadow-xs flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h4 className="font-extrabold text-sm sm:text-base text-slate-900 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-emerald-600" />
              Patrón Semanal: ¿Qué días se fía y se cobra más?
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Acumulado de fiados y abonos agrupados por día de la semana
            </p>
          </div>
        </div>

        {/* Indicadores clave */}
        <div className="grid grid-cols-2 gap-3 mb-4">
          <div className="bg-rose-50/70 border border-rose-200/60 rounded-2xl p-3 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-rose-500 text-white flex items-center justify-center shrink-0">
              <ShoppingBag className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold text-rose-700 uppercase tracking-wider truncate">Día con más Fiados</div>
              <div className="text-sm font-black text-rose-900 truncate">
                {diaMasFiado.dia} ({formatoMoneda(diaMasFiado.monto)})
              </div>
            </div>
          </div>

          <div className="bg-emerald-50/70 border border-emerald-200/60 rounded-2xl p-3 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500 text-white flex items-center justify-center shrink-0">
              <ArrowDownLeft className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider truncate">Día con más Cobros</div>
              <div className="text-sm font-black text-emerald-900 truncate">
                {diaMasAbono.dia} ({formatoMoneda(diaMasAbono.monto)})
              </div>
            </div>
          </div>
        </div>

        {/* Panel de detalle estable (altura fija para prevenir layout shifts y parpadeo) */}
        <div className="h-10 mb-2 px-3 py-1.5 rounded-2xl border text-xs flex items-center justify-between transition-colors duration-150 bg-slate-900 text-white border-slate-800 shadow-xs">
          {diaActivo ? (
            <div className="flex items-center justify-between w-full gap-2 animate-in fade-in duration-100">
              <span className="font-bold text-slate-300 truncate">{diaActivo.dia}:</span>
              <div className="flex items-center gap-3 shrink-0">
                <span className="text-rose-400 font-bold">Fiado: {formatoMoneda(diaActivo.fiados)}</span>
                <span className="text-emerald-400 font-bold">Cobrado: {formatoMoneda(diaActivo.abonos)}</span>
                <span className="text-slate-400 font-normal">({diaActivo.transacciones} ops)</span>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between w-full text-slate-400 text-[11px]">
              <span className="flex items-center gap-1.5">
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                Pasa el cursor sobre un día para ver detalle de cobros y fiados
              </span>
              <span className="text-slate-400 font-semibold hidden sm:inline">
                Día pico: {diaMasFiado.dia}
              </span>
            </div>
          )}
        </div>

        {/* Gráfico SVG nativo */}
        <div className="w-full overflow-hidden">
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            className="w-full h-auto max-h-64 select-none"
            preserveAspectRatio="xMidYMid meet"
            onMouseLeave={() => setDiaHover(null)}
          >
            {ticksY.map((t, idx) => (
              <g key={idx}>
                <line
                  x1={paddingLeft}
                  y1={t.y}
                  x2={svgWidth - paddingRight}
                  y2={t.y}
                  stroke="#f1f5f9"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <text
                  x={paddingLeft - 8}
                  y={t.y + 3}
                  textAnchor="end"
                  fontSize="9"
                  fill="#94a3b8"
                  fontWeight="500"
                >
                  ${(t.valor / 1000).toFixed(0)}k
                </text>
              </g>
            ))}

            {datosPorDia.map((d, idx) => {
              const centerX = paddingLeft + idx * pasoX + pasoX / 2;
              const hFiados = maxValor > 0 ? (d.fiados / maxValor) * chartHeight : 0;
              const hAbonos = maxValor > 0 ? (d.abonos / maxValor) * chartHeight : 0;
              const yFiados = paddingTop + chartHeight - hFiados;
              const yAbonos = paddingTop + chartHeight - hAbonos;
              const isHovered = diaHover === idx;

              return (
                <g
                  key={idx}
                  className="cursor-pointer transition-opacity"
                  onMouseEnter={() => setDiaHover(idx)}
                  opacity={diaHover === null || isHovered ? 1 : 0.45}
                >
                  <rect
                    x={paddingLeft + idx * pasoX}
                    y={paddingTop}
                    width={pasoX}
                    height={chartHeight + 20}
                    fill={isHovered ? 'rgba(241, 245, 249, 0.4)' : 'transparent'}
                    rx={6}
                  />

                  {hFiados > 0 && (
                    <rect
                      x={centerX - barWidth - 1}
                      y={yFiados}
                      width={barWidth}
                      height={Math.max(2, hFiados)}
                      fill="#f87171"
                      rx={3}
                      pointerEvents="none"
                    />
                  )}

                  {hAbonos > 0 && (
                    <rect
                      x={centerX + 1}
                      y={yAbonos}
                      width={barWidth}
                      height={Math.max(2, hAbonos)}
                      fill="#10b981"
                      rx={3}
                      pointerEvents="none"
                    />
                  )}

                  <text
                    x={centerX}
                    y={svgHeight - 10}
                    textAnchor="middle"
                    fontSize="10"
                    fill={isHovered ? '#1e293b' : '#64748b'}
                    fontWeight={isHovered ? '700' : '500'}
                    pointerEvents="none"
                  >
                    {d.etiqueta}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-rose-400"></span> Barras rojas = Fiados
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500"></span> Barras verdes = Abonos
        </span>
        <span className="font-semibold text-slate-600">Lunes a Domingo</span>
      </div>
    </div>
  );
};
