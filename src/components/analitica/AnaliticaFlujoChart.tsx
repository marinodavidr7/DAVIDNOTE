import React, { useState } from 'react';
import { TrendingUp } from 'lucide-react';
import { SemanaFlujo, MetricasCartera } from '../../utils/analitica';
import { formatoMoneda } from '../../utils/paymentCycle';

interface AnaliticaFlujoChartProps {
  semanas: SemanaFlujo[];
  cartera: MetricasCartera;
}

export const AnaliticaFlujoChart: React.FC<AnaliticaFlujoChartProps> = ({ semanas, cartera }) => {
  const [mostrarNeto, setMostrarNeto] = useState(true);
  const [semanaHover, setSemanaHover] = useState<number | null>(null);

  const totalFiadosPeriodo = semanas.reduce((acc, s) => acc + s.fiados, 0);
  const totalAbonosPeriodo = semanas.reduce((acc, s) => acc + s.abonos, 0);
  const netoPeriodo = totalFiadosPeriodo - totalAbonosPeriodo;
  const tasaRecup = totalFiadosPeriodo > 0 ? Math.round((totalAbonosPeriodo / totalFiadosPeriodo) * 100) : 0;

  // Escala para el SVG
  const maxValor = Math.max(1000, ...semanas.map(s => Math.max(s.fiados, s.abonos, Math.abs(s.neto))));
  const svgWidth = 560;
  const svgHeight = 220;
  const paddingLeft = 45;
  const paddingRight = 20;
  const paddingTop = 25;
  const paddingBottom = 35;
  const chartWidth = svgWidth - paddingLeft - paddingRight;
  const chartHeight = svgHeight - paddingTop - paddingBottom;

  const n = Math.max(1, semanas.length);
  const pasoX = chartWidth / n;
  const barWidth = Math.min(18, Math.max(8, (pasoX - 16) / 2));

  // Generar puntos para la línea neta
  const puntosNeto = semanas.map((s, idx) => {
    const x = paddingLeft + idx * pasoX + pasoX / 2;
    // Escalar neto (positivo arriba, negativo abajo dentro del rango)
    const norm = Math.max(0, Math.min(1, s.fiados > 0 || s.abonos > 0 ? (s.neto + maxValor) / (maxValor * 2) : 0.5));
    const y = paddingTop + chartHeight - norm * chartHeight;
    return { x, y, valor: s.neto };
  });

  const pathD = puntosNeto.reduce((acc, pt, idx) => {
    return idx === 0 ? `M ${pt.x} ${pt.y}` : `${acc} L ${pt.x} ${pt.y}`;
  }, '');

  // Ticks para el eje Y
  const ticksY = [0, 0.33, 0.66, 1].map(pct => {
    const valor = Math.round(maxValor * pct);
    const y = paddingTop + chartHeight - pct * chartHeight;
    return { valor, y };
  });

  const semanaActiva = semanaHover !== null ? semanas[semanaHover] : null;

  return (
    <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/80 shadow-xs flex flex-col justify-between">
      <div>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h4 className="font-extrabold text-sm sm:text-base text-slate-900 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-blue-600" />
              Flujo de Caja: Fiados vs. Abonos Semanales
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Comparativa de mercancía fiada contra pagos cobrados (últimas 8 semanas)
            </p>
          </div>

          <button
            type="button"
            onClick={() => setMostrarNeto(!mostrarNeto)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 self-start sm:self-auto cursor-pointer ${
              mostrarNeto
                ? 'bg-blue-50 text-blue-700 border border-blue-200'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <span>{mostrarNeto ? 'Ocultar Línea Neta' : 'Mostrar Línea Neta'}</span>
          </button>
        </div>

        {/* Mini stats banner */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
          <div className="bg-rose-50/70 border border-rose-200/60 rounded-2xl p-2.5">
            <span className="text-[10px] font-bold text-rose-700 uppercase tracking-wider block">Fiado (8 sem)</span>
            <span className="text-sm sm:text-base font-black text-rose-800">{formatoMoneda(totalFiadosPeriodo)}</span>
          </div>
          <div className="bg-emerald-50/70 border border-emerald-200/60 rounded-2xl p-2.5">
            <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider block">Cobrado (8 sem)</span>
            <span className="text-sm sm:text-base font-black text-emerald-800">{formatoMoneda(totalAbonosPeriodo)}</span>
          </div>
          <div className="bg-slate-50 border border-slate-200/70 rounded-2xl p-2.5">
            <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block">Recuperación</span>
            <span className="text-sm sm:text-base font-black text-slate-800">{tasaRecup}%</span>
          </div>
          <div className="bg-blue-50/70 border border-blue-200/60 rounded-2xl p-2.5">
            <span className="text-[10px] font-bold text-blue-700 uppercase tracking-wider block">Balance Neto</span>
            <span className={`text-sm sm:text-base font-black ${netoPeriodo > 0 ? 'text-amber-800' : 'text-emerald-800'}`}>
              {formatoMoneda(netoPeriodo)}
            </span>
          </div>
        </div>

        {/* Gráfico SVG nativo interactivo */}
        <div className="relative w-full pt-1">
          {/* Panel de detalle estable (altura fija para prevenir layout shifts y parpadeo) */}
          <div className="h-10 mb-2 px-3 py-1.5 rounded-2xl border text-xs flex items-center justify-between transition-colors duration-150 bg-slate-900 text-white border-slate-800 shadow-xs">
            {semanaActiva ? (
              <div className="flex items-center justify-between w-full gap-2 animate-in fade-in duration-100">
                <span className="font-bold text-slate-300 truncate">Semana {semanaActiva.etiqueta}:</span>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-rose-400 font-bold">Fiado: {formatoMoneda(semanaActiva.fiados)}</span>
                  <span className="text-emerald-400 font-bold">Cobrado: {formatoMoneda(semanaActiva.abonos)}</span>
                  <span className="text-blue-300 font-bold">Neto: {formatoMoneda(semanaActiva.neto)}</span>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between w-full text-slate-400 text-[11px]">
                <span className="flex items-center gap-1.5">
                  <span className="inline-block w-1.5 h-1.5 rounded-full bg-blue-400"></span>
                  Pasa el cursor sobre las barras para ver detalle semanal
                </span>
                <span className="text-slate-400 font-semibold hidden sm:inline">
                  Promedio: {formatoMoneda(Math.round(totalFiadosPeriodo / (semanas.length || 1)))}/sem
                </span>
              </div>
            )}
          </div>

          <div className="w-full overflow-hidden">
            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              className="w-full h-auto max-h-72 select-none"
              preserveAspectRatio="xMidYMid meet"
              onMouseLeave={() => setSemanaHover(null)}
            >
              {/* Líneas horizontales de guía */}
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

              {/* Barras por semana */}
              {semanas.map((s, idx) => {
                const centerX = paddingLeft + idx * pasoX + pasoX / 2;
                const hFiados = maxValor > 0 ? (s.fiados / maxValor) * chartHeight : 0;
                const hAbonos = maxValor > 0 ? (s.abonos / maxValor) * chartHeight : 0;
                const yFiados = paddingTop + chartHeight - hFiados;
                const yAbonos = paddingTop + chartHeight - hAbonos;
                const isHovered = semanaHover === idx;

                return (
                  <g
                    key={idx}
                    className="cursor-pointer transition-opacity"
                    onMouseEnter={() => setSemanaHover(idx)}
                    opacity={semanaHover === null || isHovered ? 1 : 0.45}
                  >
                    {/* Zona interactiva transparente que captura el hover de toda la columna */}
                    <rect
                      x={paddingLeft + idx * pasoX}
                      y={paddingTop}
                      width={pasoX}
                      height={chartHeight + 20}
                      fill={isHovered ? 'rgba(241, 245, 249, 0.4)' : 'transparent'}
                      rx={6}
                    />

                    {/* Barra Fiados (Roja) */}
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

                    {/* Barra Abonos (Verde) */}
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

                    {/* Etiqueta X */}
                    <text
                      x={centerX}
                      y={svgHeight - 12}
                      textAnchor="middle"
                      fontSize="10"
                      fill={isHovered ? '#1e293b' : '#64748b'}
                      fontWeight={isHovered ? '700' : '500'}
                      pointerEvents="none"
                    >
                      {s.etiqueta}
                    </text>
                  </g>
                );
              })}

              {/* Línea de Balance Neto */}
              {mostrarNeto && puntosNeto.length > 1 && (
                <g>
                  <path
                    d={pathD}
                    fill="none"
                    stroke="#2563eb"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {puntosNeto.map((pt, idx) => (
                    <circle
                      key={idx}
                      cx={pt.x}
                      cy={pt.y}
                      r={semanaHover === idx ? 5 : 3.5}
                      fill="#ffffff"
                      stroke="#2563eb"
                      strokeWidth="2.5"
                    />
                  ))}
                </g>
              )}
            </svg>
          </div>
        </div>
      </div>

      <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-rose-400"></span> Barras rojas = Mercancía fiada
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500"></span> Barras verdes = Abonos cobrados
        </span>
        {mostrarNeto && (
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-1 bg-blue-600 rounded"></span> Línea azul = Saldo neto
          </span>
        )}
      </div>
    </div>
  );
};
