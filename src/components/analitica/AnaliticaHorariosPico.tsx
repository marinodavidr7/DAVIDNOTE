import React, { useMemo, useState } from 'react';
import { Clock, Sun, Sunset, Moon, Sunrise } from 'lucide-react';
import { Movimiento } from '../../types';
import { formatoMoneda } from '../../utils/paymentCycle';

interface AnaliticaHorariosPicoProps {
  historial: Movimiento[];
}

export const AnaliticaHorariosPico: React.FC<AnaliticaHorariosPicoProps> = ({ historial }) => {
  const [franjaHover, setFranjaHover] = useState<number | null>(null);

  const franjas = useMemo(() => {
    const buckets = [
      { clave: 'manana', etiqueta: 'Mañana (6-11am)', horaInicio: 6, horaFin: 11, fiados: 0, abonos: 0, transacciones: 0 },
      { clave: 'mediodia', etiqueta: 'Mediodía (11-2pm)', horaInicio: 11, horaFin: 14, fiados: 0, abonos: 0, transacciones: 0 },
      { clave: 'tarde', etiqueta: 'Tarde (2-6pm)', horaInicio: 14, horaFin: 18, fiados: 0, abonos: 0, transacciones: 0 },
      { clave: 'noche', etiqueta: 'Noche (6-11pm)', horaInicio: 18, horaFin: 23, fiados: 0, abonos: 0, transacciones: 0 }
    ];

    historial.forEach(m => {
      if (!m.fechaHora) return;
      const f = new Date(m.fechaHora);
      if (isNaN(f.getTime())) return;
      const h = f.getHours();
      const target = buckets.find(b => h >= b.horaInicio && h < b.horaFin);
      if (target) {
        target.transacciones++;
        if (m.tipo === 'Fiado') target.fiados += m.monto || 0;
        else if (m.tipo === 'Abono') target.abonos += m.monto || 0;
      }
    });

    return buckets.map(b => ({
      ...b,
      fiados: Math.round(b.fiados),
      abonos: Math.round(b.abonos)
    }));
  }, [historial]);

  const maxValor = Math.max(1000, ...franjas.map(f => Math.max(f.fiados, f.abonos)));

  const svgWidth = 520;
  const svgHeight = 200;
  const paddingLeft = 40;
  const paddingRight = 15;
  const paddingTop = 20;
  const paddingBottom = 30;
  const chartWidth = svgWidth - paddingLeft - paddingRight;
  const chartHeight = svgHeight - paddingTop - paddingBottom;

  const n = franjas.length;
  const pasoX = chartWidth / n;
  const barWidth = Math.min(26, (pasoX - 24) / 2);

  const ticksY = [0, 0.5, 1].map(pct => {
    const valor = Math.round(maxValor * pct);
    const y = paddingTop + chartHeight - pct * chartHeight;
    return { valor, y };
  });

  const franjaActiva = franjaHover !== null ? franjas[franjaHover] : null;

  return (
    <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/80 shadow-xs flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h4 className="font-extrabold text-sm sm:text-base text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-sky-600" />
              Horarios Pico: Consumo y Cobro por Franja Horaria
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Volumen de movimientos según los turnos de atención del colmado
            </p>
          </div>
        </div>

        {/* Panel de detalle estable (altura fija para prevenir layout shifts y parpadeo) */}
        <div className="h-10 mb-2 px-3 py-1.5 rounded-2xl border text-xs flex items-center justify-between transition-colors duration-150 bg-slate-900 text-white border-slate-800 shadow-xs">
          {franjaActiva ? (
            <div className="flex items-center justify-between w-full gap-2 animate-in fade-in duration-100">
              <span className="font-bold text-slate-300 truncate">{franjaActiva.etiqueta}:</span>
              <div className="flex items-center gap-3 shrink-0">
                <span className="text-rose-400 font-bold">Fiado: {formatoMoneda(franjaActiva.fiados)}</span>
                <span className="text-emerald-400 font-bold">Cobrado: {formatoMoneda(franjaActiva.abonos)}</span>
                <span className="text-slate-400 font-normal">({franjaActiva.transacciones} ops)</span>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between w-full text-slate-400 text-[11px]">
              <span className="flex items-center gap-1.5">
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-sky-400"></span>
                Pasa el cursor sobre un turno para ver volumen de ventas y cobros
              </span>
              <span className="text-slate-400 font-semibold hidden sm:inline">
                4 Franjas horarias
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
            onMouseLeave={() => setFranjaHover(null)}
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

            {franjas.map((f, idx) => {
              const centerX = paddingLeft + idx * pasoX + pasoX / 2;
              const hFiados = maxValor > 0 ? (f.fiados / maxValor) * chartHeight : 0;
              const hAbonos = maxValor > 0 ? (f.abonos / maxValor) * chartHeight : 0;
              const yFiados = paddingTop + chartHeight - hFiados;
              const yAbonos = paddingTop + chartHeight - hAbonos;
              const isHovered = franjaHover === idx;

              return (
                <g
                  key={f.clave}
                  className="cursor-pointer transition-opacity"
                  onMouseEnter={() => setFranjaHover(idx)}
                  opacity={franjaHover === null || isHovered ? 1 : 0.45}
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
                      x={centerX - barWidth - 2}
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
                      x={centerX + 2}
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
                    fontSize="9.5"
                    fill={isHovered ? '#1e293b' : '#64748b'}
                    fontWeight={isHovered ? '700' : '600'}
                    pointerEvents="none"
                  >
                    {f.etiqueta.split(' ')[0]}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4 pt-3 border-t border-slate-100">
          <div
            onMouseEnter={() => setFranjaHover(0)}
            onMouseLeave={() => setFranjaHover(null)}
            className={`p-2 rounded-xl border flex items-center gap-2 transition cursor-pointer ${
              franjaHover === 0 ? 'bg-amber-100/80 border-amber-300' : 'bg-amber-50/60 border-amber-200/50'
            }`}
          >
            <Sunrise className="w-4 h-4 text-amber-600 shrink-0" />
            <div className="min-w-0 text-left">
              <div className="text-[10px] font-bold text-amber-800">Mañana</div>
              <div className="text-xs font-black text-slate-800">{formatoMoneda((franjas[0]?.fiados || 0) + (franjas[0]?.abonos || 0))}</div>
            </div>
          </div>

          <div
            onMouseEnter={() => setFranjaHover(1)}
            onMouseLeave={() => setFranjaHover(null)}
            className={`p-2 rounded-xl border flex items-center gap-2 transition cursor-pointer ${
              franjaHover === 1 ? 'bg-sky-100/80 border-sky-300' : 'bg-sky-50/60 border-sky-200/50'
            }`}
          >
            <Sun className="w-4 h-4 text-sky-600 shrink-0" />
            <div className="min-w-0 text-left">
              <div className="text-[10px] font-bold text-sky-800">Mediodía</div>
              <div className="text-xs font-black text-slate-800">{formatoMoneda((franjas[1]?.fiados || 0) + (franjas[1]?.abonos || 0))}</div>
            </div>
          </div>

          <div
            onMouseEnter={() => setFranjaHover(2)}
            onMouseLeave={() => setFranjaHover(null)}
            className={`p-2 rounded-xl border flex items-center gap-2 transition cursor-pointer ${
              franjaHover === 2 ? 'bg-orange-100/80 border-orange-300' : 'bg-orange-50/60 border-orange-200/50'
            }`}
          >
            <Sunset className="w-4 h-4 text-orange-600 shrink-0" />
            <div className="min-w-0 text-left">
              <div className="text-[10px] font-bold text-orange-800">Tarde</div>
              <div className="text-xs font-black text-slate-800">{formatoMoneda((franjas[2]?.fiados || 0) + (franjas[2]?.abonos || 0))}</div>
            </div>
          </div>

          <div
            onMouseEnter={() => setFranjaHover(3)}
            onMouseLeave={() => setFranjaHover(null)}
            className={`p-2 rounded-xl border flex items-center gap-2 transition cursor-pointer ${
              franjaHover === 3 ? 'bg-indigo-100/80 border-indigo-300' : 'bg-indigo-50/60 border-indigo-200/50'
            }`}
          >
            <Moon className="w-4 h-4 text-indigo-600 shrink-0" />
            <div className="min-w-0 text-left">
              <div className="text-[10px] font-bold text-indigo-800">Noche</div>
              <div className="text-xs font-black text-slate-800">{formatoMoneda((franjas[3]?.fiados || 0) + (franjas[3]?.abonos || 0))}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-3 pt-2 text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-rose-400"></span> Barras rojas = Fiados
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500"></span> Barras verdes = Abonos
        </span>
        <span>Ayuda a coordinar el personal de caja en las horas más concurridas</span>
      </div>
    </div>
  );
};
