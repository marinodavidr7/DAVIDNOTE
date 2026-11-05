import React, { useMemo, useState } from 'react';
import { Wallet } from 'lucide-react';
import { ClienteCalculado } from '../../types';
import { formatoMoneda } from '../../utils/paymentCycle';

interface AnaliticaDistribucionCreditoProps {
  clientes: ClienteCalculado[];
}

export const AnaliticaDistribucionCredito: React.FC<AnaliticaDistribucionCreditoProps> = ({ clientes }) => {
  const [hoverTramo, setHoverTramo] = useState<string | null>(null);

  const tramos = useMemo(() => {
    const buckets = [
      { clave: 'cero', etiqueta: 'RD$ 0 (Al día)', min: 0, max: 0, clientes: 0, monto: 0, color: '#10b981' },
      { clave: 'micro', etiqueta: 'RD$ 1 - 1,500', min: 1, max: 1500, clientes: 0, monto: 0, color: '#38bdf8' },
      { clave: 'medio', etiqueta: 'RD$ 1.5k - 4k', min: 1501, max: 4000, clientes: 0, monto: 0, color: '#6366f1' },
      { clave: 'alto', etiqueta: 'RD$ 4k - 8k', min: 4001, max: 8000, clientes: 0, monto: 0, color: '#f59e0b' },
      { clave: 'critico', etiqueta: '+RD$ 8k (Crítico)', min: 8001, max: Infinity, clientes: 0, monto: 0, color: '#ef4444' }
    ];

    clientes.forEach(c => {
      const saldo = Math.round(Number(c.saldo) || 0);
      if (saldo <= 0) {
        buckets[0].clientes++;
        buckets[0].monto += 0;
      } else {
        const target = buckets.find(b => saldo >= b.min && saldo <= b.max);
        if (target) {
          target.clientes++;
          target.monto += saldo;
        }
      }
    });

    const totalDeuda = buckets.reduce((acc, b) => acc + b.monto, 0);

    return buckets.map(b => ({
      ...b,
      pctCartera: totalDeuda > 0 ? Math.round((b.monto / totalDeuda) * 100) : 0
    }));
  }, [clientes]);

  const maxClientes = Math.max(1, ...tramos.map(t => t.clientes));

  const svgWidth = 520;
  const svgHeight = 200;
  const paddingLeft = 35;
  const paddingRight = 15;
  const paddingTop = 25;
  const paddingBottom = 30;
  const chartWidth = svgWidth - paddingLeft - paddingRight;
  const chartHeight = svgHeight - paddingTop - paddingBottom;

  const n = tramos.length;
  const pasoX = chartWidth / n;
  const barWidth = Math.min(42, pasoX - 20);

  const ticksY = [0, Math.ceil(maxClientes / 2), maxClientes].map(val => {
    const y = paddingTop + chartHeight - (val / maxClientes) * chartHeight;
    return { val, y };
  });

  const tramoActivo = tramos.find(t => t.clave === hoverTramo);

  return (
    <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/80 shadow-xs flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h4 className="font-extrabold text-sm sm:text-base text-slate-900 flex items-center gap-2">
              <Wallet className="w-4 h-4 text-violet-600" />
              Estratificación: Tramos de Deuda y Clientes
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Cantidad de clientes según el monto adeudado y volumen de capital por rango
            </p>
          </div>
        </div>

        {/* Panel de detalle estable (altura fija para prevenir layout shifts y parpadeo) */}
        <div className="h-10 mb-2 px-3 py-1.5 rounded-2xl border text-xs flex items-center justify-between transition-colors duration-150 bg-slate-900 text-white border-slate-800 shadow-xs">
          {tramoActivo ? (
            <div className="flex items-center justify-between w-full gap-2 animate-in fade-in duration-100">
              <span className="font-bold text-slate-300 truncate">{tramoActivo.etiqueta}:</span>
              <div className="flex items-center gap-3 shrink-0">
                <span className="text-white font-bold">{tramoActivo.clientes} {tramoActivo.clientes === 1 ? 'cliente' : 'clientes'}</span>
                <span className="text-amber-400 font-bold">Capital: {formatoMoneda(tramoActivo.monto)}</span>
                <span className="text-slate-400 font-normal">({tramoActivo.pctCartera}% de cartera)</span>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between w-full text-slate-400 text-[11px]">
              <span className="flex items-center gap-1.5">
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-violet-400"></span>
                Pasa el cursor sobre un rango de deuda para ver capital y clientes
              </span>
              <span className="text-slate-400 font-semibold hidden sm:inline">
                5 Rangos de deuda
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
            onMouseLeave={() => setHoverTramo(null)}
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
                  {t.val}
                </text>
              </g>
            ))}

            {tramos.map((t, idx) => {
              const centerX = paddingLeft + idx * pasoX + pasoX / 2;
              const h = (t.clientes / maxClientes) * chartHeight;
              const y = paddingTop + chartHeight - h;
              const isHovered = hoverTramo === t.clave;

              return (
                <g
                  key={t.clave}
                  className="cursor-pointer transition-opacity"
                  onMouseEnter={() => setHoverTramo(t.clave)}
                  opacity={hoverTramo === null || isHovered ? 1 : 0.45}
                >
                  <rect
                    x={paddingLeft + idx * pasoX}
                    y={paddingTop}
                    width={pasoX}
                    height={chartHeight + 20}
                    fill={isHovered ? 'rgba(241, 245, 249, 0.4)' : 'transparent'}
                    rx={6}
                  />

                  {/* Barra */}
                  {h > 0 && (
                    <rect
                      x={centerX - barWidth / 2}
                      y={y}
                      width={barWidth}
                      height={Math.max(3, h)}
                      fill={t.color}
                      rx={4}
                      pointerEvents="none"
                    />
                  )}

                  {/* Número de clientes encima de la barra */}
                  <text
                    x={centerX}
                    y={y - 6}
                    textAnchor="middle"
                    fontSize="10"
                    fill={t.clientes > 0 ? '#1e293b' : '#94a3b8'}
                    fontWeight="700"
                    pointerEvents="none"
                  >
                    {t.clientes}
                  </text>

                  {/* Etiqueta X */}
                  <text
                    x={centerX}
                    y={svgHeight - 10}
                    textAnchor="middle"
                    fontSize="9.5"
                    fill={isHovered ? '#1e293b' : '#64748b'}
                    fontWeight={isHovered ? '700' : '600'}
                    pointerEvents="none"
                  >
                    {t.clave === 'cero' ? '$0' : t.clave === 'micro' ? '<$1.5k' : t.clave === 'medio' ? '$1.5k-$4k' : t.clave === 'alto' ? '$4k-$8k' : '> $8k'}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Leyenda de tramos con montos */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mt-4 pt-3 border-t border-slate-100">
          {tramos.map(t => (
            <div
              key={t.clave}
              onMouseEnter={() => setHoverTramo(t.clave)}
              onMouseLeave={() => setHoverTramo(null)}
              className={`text-center p-2 rounded-xl border transition cursor-pointer ${
                hoverTramo === t.clave ? 'bg-slate-100 border-slate-300' : 'bg-slate-50 border-slate-100'
              }`}
            >
              <div className="flex items-center justify-center gap-1.5 mb-0.5">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: t.color }}></span>
                <span className="text-[10px] font-bold text-slate-600 truncate">{t.etiqueta}</span>
              </div>
              <div className="text-xs font-black text-slate-900">{t.clientes} cli.</div>
              <div className="text-[10px] text-slate-400 font-medium">{formatoMoneda(t.monto)}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-3 pt-2 text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2">
        <span>● Altura de barra = Número de clientes</span>
        <span>Ideal para segmentar límites y riesgos</span>
      </div>
    </div>
  );
};
