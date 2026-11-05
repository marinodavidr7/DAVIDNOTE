import React, { useState } from 'react';
import { Users, AlertTriangle, ShieldCheck } from 'lucide-react';
import { ClienteCalculado } from '../../types';
import { formatoMoneda } from '../../utils/paymentCycle';

interface AnaliticaTopDeudoresBarProps {
  clientes: ClienteCalculado[];
}

export const AnaliticaTopDeudoresBar: React.FC<AnaliticaTopDeudoresBarProps> = ({ clientes }) => {
  const [hoverId, setHoverId] = useState<number | null>(null);

  // Tomar los top 8 clientes con mayor saldo pendiente
  const topClientes = [...clientes]
    .filter(c => Number(c.saldo) > 0)
    .sort((a, b) => b.saldo - a.saldo)
    .slice(0, 8)
    .map(c => {
      const partes = c.nombre.trim().split(' ');
      const nombreCorto = partes.length > 1 ? `${partes[0]} ${partes[1][0]}.` : c.nombre;
      return {
        id: c.id,
        nombre: nombreCorto,
        nombreCompleto: c.nombre,
        saldo: Math.round(c.saldo),
        limite: Math.round(c.limite || 0),
        excedido: c.limite > 0 && c.saldo > c.limite,
        pctUso: c.limite > 0 ? Math.round((c.saldo / c.limite) * 100) : null
      };
    });

  const maxReferencia = Math.max(1000, ...topClientes.map(c => Math.max(c.saldo, c.limite)));

  return (
    <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/80 shadow-xs flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h4 className="font-extrabold text-sm sm:text-base text-slate-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-600" />
              Top Clientes con Mayor Saldo vs. Límite
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Comparativa del balance pendiente frente al límite de crédito permitido
            </p>
          </div>
        </div>

        {topClientes.length === 0 ? (
          <div className="h-64 flex items-center justify-center text-xs text-slate-400">
            No hay deudas registradas
          </div>
        ) : (
          <div className="space-y-3 pt-1">
            {topClientes.map(c => {
              const anchoSaldo = Math.min(100, (c.saldo / maxReferencia) * 100);
              const anchoLimite = c.limite > 0 ? Math.min(100, (c.limite / maxReferencia) * 100) : 0;
              const isHovered = hoverId === c.id;

              return (
                <div
                  key={c.id}
                  onMouseEnter={() => setHoverId(c.id)}
                  onMouseLeave={() => setHoverId(null)}
                  className={`p-2.5 rounded-2xl border transition cursor-pointer ${
                    isHovered
                      ? 'bg-indigo-50/50 border-indigo-200 shadow-xs'
                      : 'bg-slate-50/70 border-slate-100 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs font-black text-slate-900 truncate" title={c.nombreCompleto}>
                        {c.nombreCompleto}
                      </span>
                      {c.excedido ? (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase bg-rose-100 text-rose-700 flex items-center gap-1 shrink-0">
                          <AlertTriangle className="w-3 h-3 text-rose-600" />
                          Excedido
                        </span>
                      ) : c.limite > 0 ? (
                        <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-slate-200/70 text-slate-600 shrink-0">
                          {c.pctUso}% del límite
                        </span>
                      ) : null}
                    </div>

                    <div className="text-right shrink-0 flex items-center gap-2">
                      <span className="text-xs font-black text-indigo-700">{formatoMoneda(c.saldo)}</span>
                      <span className="text-[10px] text-slate-400">
                        {c.limite > 0 ? `/ ${formatoMoneda(c.limite)}` : '(Sin límite)'}
                      </span>
                    </div>
                  </div>

                  {/* Barras relativas */}
                  <div className="space-y-1">
                    {/* Barra de Saldo */}
                    <div className="w-full bg-slate-200/70 h-2.5 rounded-full overflow-hidden relative">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          c.excedido ? 'bg-rose-500' : 'bg-indigo-600'
                        }`}
                        style={{ width: `${anchoSaldo}%` }}
                      />
                    </div>
                    {/* Barra o indicador de límite */}
                    {c.limite > 0 && (
                      <div className="flex items-center justify-between text-[9px] text-slate-400 px-0.5">
                        <span>Límite de fiado autorizado: {formatoMoneda(c.limite)}</span>
                        <span>{c.pctUso}%</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-indigo-600"></span> Barra morada = Deuda actual
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-500"></span> Barra roja = Ha sobrepasado su límite
        </span>
      </div>
    </div>
  );
};
