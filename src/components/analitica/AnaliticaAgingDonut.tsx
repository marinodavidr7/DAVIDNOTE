import React, { useState } from 'react';
import { Clock, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { GrupoAging } from '../../utils/analitica';
import { formatoMoneda } from '../../utils/paymentCycle';

interface AnaliticaAgingDonutProps {
  aging: GrupoAging[];
  totalCartera: number;
}

const COLORES_AGING: Record<string, string> = {
  '0-15': '#10b981', // Verde esmeralda (al día)
  '16-30': '#fbbf24', // Ámbar (atraso leve)
  '31-60': '#f97316', // Naranja (mora moderada)
  '60+': '#ef4444'   // Rojo (mora crítica)
};

export const AnaliticaAgingDonut: React.FC<AnaliticaAgingDonutProps> = ({ aging, totalCartera }) => {
  const [hoverClave, setHoverClave] = useState<string | null>(null);

  const datosValidos = aging.filter(g => g.monto > 0);
  const totalMonto = datosValidos.reduce((acc, g) => acc + g.monto, 0);

  // Radio y circunferencia para el Donut SVG
  const radius = 64;
  const strokeWidth = 26;
  const circumference = 2 * Math.PI * radius;

  // Calcular offsets acumulados
  let accumulatedOffset = 0;
  const segmentos = datosValidos.map(g => {
    const fraction = totalMonto > 0 ? g.monto / totalMonto : 0;
    const strokeDasharray = `${fraction * circumference} ${circumference}`;
    const strokeDashoffset = -accumulatedOffset;
    accumulatedOffset += fraction * circumference;
    return {
      ...g,
      color: COLORES_AGING[g.clave] || '#94a3b8',
      strokeDasharray,
      strokeDashoffset
    };
  });

  const itemActivo = aging.find(g => g.clave === hoverClave);

  return (
    <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/80 shadow-xs flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h4 className="font-extrabold text-sm sm:text-base text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-600" />
              Antigüedad y Mora de la Cartera (Aging)
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Distribución del dinero fiado según días de atraso de cobro
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          {/* Donut Chart SVG */}
          <div className="md:col-span-6 h-60 relative flex items-center justify-center">
            {datosValidos.length === 0 ? (
              <div className="text-xs text-slate-400 text-center">Sin saldos pendientes</div>
            ) : (
              <div className="relative w-48 h-48 flex items-center justify-center">
                <svg
                  viewBox="0 0 160 160"
                  className="w-full h-full -rotate-90 select-none"
                  onMouseLeave={() => setHoverClave(null)}
                >
                  {/* Círculo base de fondo */}
                  <circle
                    cx="80"
                    cy="80"
                    r={radius}
                    fill="transparent"
                    stroke="#f1f5f9"
                    strokeWidth={strokeWidth}
                  />

                  {/* Segmentos del Donut */}
                  {segmentos.map((seg) => {
                    const isSelected = hoverClave === seg.clave;
                    return (
                      <circle
                        key={seg.clave}
                        cx="80"
                        cy="80"
                        r={radius}
                        fill="transparent"
                        stroke={seg.color}
                        strokeWidth={strokeWidth}
                        strokeDasharray={seg.strokeDasharray}
                        strokeDashoffset={seg.strokeDashoffset}
                        opacity={hoverClave === null || isSelected ? 1 : 0.4}
                        className="transition-opacity duration-150 cursor-pointer"
                        onMouseEnter={() => setHoverClave(seg.clave)}
                      />
                    );
                  })}
                </svg>

                {/* Centro del Donut */}
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-4">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                    {itemActivo ? itemActivo.etiqueta : 'Cartera'}
                  </span>
                  <span className="text-sm sm:text-base font-black text-slate-900 leading-tight">
                    {formatoMoneda(itemActivo ? itemActivo.monto : totalCartera)}
                  </span>
                  {itemActivo && (
                    <span className="text-[10px] text-slate-500 font-semibold mt-0.5">
                      {itemActivo.pct}% ({itemActivo.clientes} cli.)
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Desglose / Leyenda Interactiva */}
          <div className="md:col-span-6 space-y-2.5">
            {aging.map((g) => {
              const color = COLORES_AGING[g.clave] || '#94a3b8';
              const isHovered = hoverClave === g.clave;
              return (
                <div
                  key={g.clave}
                  onMouseEnter={() => setHoverClave(g.clave)}
                  onMouseLeave={() => setHoverClave(null)}
                  className={`border rounded-2xl p-2.5 flex items-center justify-between transition cursor-pointer ${
                    isHovered
                      ? 'bg-slate-100 border-slate-300 shadow-xs'
                      : 'bg-slate-50 border-slate-100'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: color }} />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-800 truncate">{g.etiqueta}</div>
                      <div className="text-[10px] text-slate-400 font-medium">
                        {g.clientes} {g.clientes === 1 ? 'cliente' : 'clientes'} ({g.pct}%)
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-black text-slate-900">{formatoMoneda(g.monto)}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <span className="flex items-center gap-1.5 text-emerald-700">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
          0-15d: Al día
        </span>
        <span className="flex items-center gap-1.5 text-amber-700">
          <Clock className="w-3.5 h-3.5 text-amber-500" />
          16-30d: Atención
        </span>
        <span className="flex items-center gap-1.5 text-rose-700">
          <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />
          +31d: Riesgo de mora
        </span>
      </div>
    </div>
  );
};
