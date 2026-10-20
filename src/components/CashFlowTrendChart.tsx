import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts';
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  ArrowDownLeft,
  PlusCircle,
  Monitor,
  Activity,
  Calendar,
  Sparkles
} from 'lucide-react';
import { Movimiento } from '../types';
import { formatoMoneda } from '../utils/paymentCycle';

interface CashFlowTrendChartProps {
  movimientos: Movimiento[];
}

export const CashFlowTrendChart: React.FC<CashFlowTrendChartProps> = ({ movimientos }) => {
  const [modoVisualizacion, setModoVisualizacion] = useState<'diario' | 'acumulado'>('diario');

  // Procesar movimientos de los últimos 30 días
  const { datosGrafico, totalFiados, totalAbonos, balanceNeto, totalTransacciones, tasaRecuperacion } = useMemo(() => {
    const hoy = new Date();
    hoy.setHours(23, 59, 59, 999);

    const hace30Dias = new Date();
    hace30Dias.setDate(hace30Dias.getDate() - 29);
    hace30Dias.setHours(0, 0, 0, 0);

    const meses = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

    // 1. Crear buckets para cada uno de los 30 días continuos
    const diasMap: Record<
      string,
      {
        fechaKey: string;
        fechaFormateada: string;
        fechaCompleta: string;
        fiados: number;
        abonos: number;
        neto: number;
        fiadosAcumulados: number;
        abonosAcumulados: number;
        countFiados: number;
        countAbonos: number;
      }
    > = {};

    for (let i = 0; i < 30; i++) {
      const d = new Date(hace30Dias);
      d.setDate(d.getDate() + i);
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      const key = `${yyyy}-${mm}-${dd}`;

      const fechaFormateada = `${d.getDate()} ${meses[d.getMonth()]}`;
      const fechaCompleta = d.toLocaleDateString('es-DO', {
        weekday: 'short',
        day: 'numeric',
        month: 'short'
      });

      diasMap[key] = {
        fechaKey: key,
        fechaFormateada,
        fechaCompleta,
        fiados: 0,
        abonos: 0,
        neto: 0,
        fiadosAcumulados: 0,
        abonosAcumulados: 0,
        countFiados: 0,
        countAbonos: 0
      };
    }

    // 2. Poblar con los movimientos registrados
    let sumFiados = 0;
    let sumAbonos = 0;
    let transCount = 0;

    movimientos.forEach(m => {
      if (!m.fechaHora) return;
      const f = new Date(m.fechaHora);
      if (f >= hace30Dias && f <= hoy) {
        const yyyy = f.getFullYear();
        const mm = String(f.getMonth() + 1).padStart(2, '0');
        const dd = String(f.getDate()).padStart(2, '0');
        const key = `${yyyy}-${mm}-${dd}`;

        if (diasMap[key]) {
          transCount++;
          if (m.tipo === 'Fiado') {
            diasMap[key].fiados += m.monto;
            diasMap[key].countFiados++;
            sumFiados += m.monto;
          } else if (m.tipo === 'Abono') {
            diasMap[key].abonos += m.monto;
            diasMap[key].countAbonos++;
            sumAbonos += m.monto;
          }
        }
      }
    });

    // 3. Calcular valores acumulados y balance neto por día
    const lista = Object.values(diasMap);
    let acumF = 0;
    let acumA = 0;

    lista.forEach(d => {
      acumF += d.fiados;
      acumA += d.abonos;
      d.neto = d.abonos - d.fiados;
      d.fiadosAcumulados = Math.round(acumF * 100) / 100;
      d.abonosAcumulados = Math.round(acumA * 100) / 100;
      d.fiados = Math.round(d.fiados * 100) / 100;
      d.abonos = Math.round(d.abonos * 100) / 100;
    });

    const net = sumAbonos - sumFiados;
    const tasa = sumFiados > 0 ? Math.min(100, Math.round((sumAbonos / sumFiados) * 100)) : 100;

    return {
      datosGrafico: lista,
      totalFiados: sumFiados,
      totalAbonos: sumAbonos,
      balanceNeto: net,
      totalTransacciones: transCount,
      tasaRecuperacion: tasa
    };
  }, [movimientos]);

  // Tooltip personalizado para el gráfico Recharts
  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      const item = payload[0]?.payload;
      const fiadoVal = modoVisualizacion === 'diario' ? item?.fiados : item?.fiadosAcumulados;
      const abonoVal = modoVisualizacion === 'diario' ? item?.abonos : item?.abonosAcumulados;
      const netoDia = abonoVal - fiadoVal;

      return (
        <div className="bg-slate-900/95 backdrop-blur-md text-white p-3.5 rounded-2xl shadow-2xl border border-slate-700/80 text-xs space-y-2 min-w-[220px]">
          <div className="flex items-center justify-between pb-1.5 border-b border-slate-800">
            <span className="font-extrabold text-slate-200">{item?.fechaCompleta || label}</span>
            <span className="text-[10px] text-blue-400 font-mono">
              {modoVisualizacion === 'diario' ? 'Flujo del día' : 'Acumulado'}
            </span>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-red-400 font-semibold">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block shadow-xs"></span>
                <span>Fiados (Salidas):</span>
              </span>
              <span className="font-mono font-bold">{formatoMoneda(fiadoVal || 0)}</span>
            </div>

            <div className="flex items-center justify-between text-emerald-400 font-semibold">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block shadow-xs"></span>
                <span>Abonos (Entradas):</span>
              </span>
              <span className="font-mono font-bold">{formatoMoneda(abonoVal || 0)}</span>
            </div>
          </div>

          <div className="pt-1.5 border-t border-slate-800 flex items-center justify-between font-bold">
            <span className="text-slate-300">Flujo Neto:</span>
            <span
              className={`font-mono ${
                netoDia >= 0 ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {netoDia >= 0 ? '+' : ''}
              {formatoMoneda(netoDia)}
            </span>
          </div>

          {modoVisualizacion === 'diario' && (
            <div className="text-[10px] text-slate-400 pt-0.5 flex justify-between">
              <span>Transacciones:</span>
              <span className="text-slate-300">
                {(item?.countFiados || 0) + (item?.countAbonos || 0)} registradas
              </span>
            </div>
          )}
        </div>
      );
    }
    return null;
  };

  return (
    <div className="block bg-white rounded-3xl p-4 sm:p-6 border border-slate-200/90 shadow-md transition hover:shadow-lg">
      {/* Header del Gráfico de Flujo de Caja */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4 pb-4 sm:pb-5 border-b border-slate-100">
        <div>
          <div className="flex items-center flex-wrap gap-2 mb-1">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white flex items-center justify-center shadow-xs shrink-0">
              <Activity className="w-4 h-4" />
            </div>
            <h3 className="font-black text-base sm:text-lg text-slate-900 tracking-tight">
              Flujo de Caja: Fiados vs Abonos
            </h3>
            <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 font-bold text-[10px] border border-blue-200/60 inline-flex items-center gap-1">
              <Calendar className="w-3 h-3 text-blue-600" />
              Últimos 30 Días
            </span>
          </div>
          <p className="text-xs text-slate-500 font-medium">
            Tendencia cronológica de crédito otorgado frente a cobros ingresados a caja
          </p>
        </div>

        {/* Toggle Diario vs Acumulado */}
        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-2xl border border-slate-200/80 self-start lg:self-auto">
          <button
            type="button"
            onClick={() => setModoVisualizacion('diario')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
              modoVisualizacion === 'diario'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Vista Diaria
          </button>
          <button
            type="button"
            onClick={() => setModoVisualizacion('acumulado')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
              modoVisualizacion === 'acumulado'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Tendencia Acumulada
          </button>
        </div>
      </div>

      {/* KPI Cards de Resumen en los últimos 30 días */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 my-5">
        {/* Total Fiados */}
        <div className="bg-red-50/60 border border-red-200/80 rounded-2xl p-3.5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-red-700 text-xs font-bold mb-1">
            <span className="flex items-center gap-1">
              <TrendingDown className="w-3.5 h-3.5 text-red-500" />
              Total Fiados (30d)
            </span>
            <span className="text-[10px] bg-red-100 text-red-700 px-1.5 py-0.5 rounded-md font-mono">
              Salida
            </span>
          </div>
          <div className="text-xl font-black text-red-700 tracking-tight">
            {formatoMoneda(totalFiados)}
          </div>
          <div className="text-[11px] text-red-600/80 mt-1">Crédito concedido a clientes</div>
        </div>

        {/* Total Abonos */}
        <div className="bg-emerald-50/60 border border-emerald-200/80 rounded-2xl p-3.5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-emerald-700 text-xs font-bold mb-1">
            <span className="flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
              Total Abonos (30d)
            </span>
            <span className="text-[10px] bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded-md font-mono">
              Entrada
            </span>
          </div>
          <div className="text-xl font-black text-emerald-700 tracking-tight">
            {formatoMoneda(totalAbonos)}
          </div>
          <div className="text-[11px] text-emerald-600/80 mt-1">Dinero ingresado a caja</div>
        </div>

        {/* Flujo Neto */}
        <div className="bg-blue-50/60 border border-blue-200/80 rounded-2xl p-3.5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-blue-700 text-xs font-bold mb-1">
            <span className="flex items-center gap-1">
              <DollarSign className="w-3.5 h-3.5 text-blue-600" />
              Balance Neto
            </span>
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded-md font-bold ${
                balanceNeto >= 0
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-amber-100 text-amber-700'
              }`}
            >
              {balanceNeto >= 0 ? 'Superávit' : 'Crédito Neto'}
            </span>
          </div>
          <div
            className={`text-xl font-black tracking-tight ${
              balanceNeto >= 0 ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            {balanceNeto >= 0 ? '+' : ''}
            {formatoMoneda(balanceNeto)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Diferencia neta de liquidez</div>
        </div>

        {/* Tasa de Recuperación */}
        <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3.5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-700 text-xs font-bold mb-1">
            <span className="flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
              Recuperación
            </span>
            <span className="text-[10px] bg-slate-200 text-slate-700 px-1.5 py-0.5 rounded-md font-mono">
              {tasaRecuperacion}%
            </span>
          </div>
          <div className="text-xl font-black text-slate-800 tracking-tight">
            {tasaRecuperacion}%
          </div>
          <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden mt-1.5">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                tasaRecuperacion >= 80
                  ? 'bg-emerald-500'
                  : tasaRecuperacion >= 50
                  ? 'bg-amber-500'
                  : 'bg-red-500'
              }`}
              style={{ width: `${Math.min(100, Math.max(5, tasaRecuperacion))}%` }}
            />
          </div>
        </div>
      </div>

      {/* Gráfico de Líneas Recharts */}
      <div className="w-full h-80 pt-2">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={datosGrafico}
            margin={{ top: 10, right: 25, left: 10, bottom: 5 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
            <XAxis
              dataKey="fechaFormateada"
              tick={{ fontSize: 11, fill: '#64748b' }}
              axisLine={{ stroke: '#cbd5e1' }}
              tickLine={false}
              interval="preserveStartEnd"
              minTickGap={20}
            />
            <YAxis
              tick={{ fontSize: 11, fill: '#64748b' }}
              axisLine={false}
              tickLine={false}
              tickFormatter={val => `$${val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val}`}
            />
            <Tooltip content={<CustomTooltip />} />
            <Legend
              verticalAlign="top"
              align="right"
              iconType="circle"
              wrapperStyle={{ paddingBottom: 12, fontSize: 12, fontWeight: 600 }}
              formatter={value => (
                <span className="text-xs font-bold text-slate-700 ml-1 mr-3">
                  {value === 'fiados' || value === 'fiadosAcumulados'
                    ? 'Fiados (Crédito Concedido)'
                    : 'Abonos (Dinero Cobrado)'}
                </span>
              )}
            />
            <Line
              type="monotone"
              dataKey={modoVisualizacion === 'diario' ? 'fiados' : 'fiadosAcumulados'}
              name={modoVisualizacion === 'diario' ? 'fiados' : 'fiadosAcumulados'}
              stroke="#ef4444"
              strokeWidth={3}
              dot={{ r: 3, fill: '#ef4444', strokeWidth: 1.5, stroke: '#ffffff' }}
              activeDot={{ r: 6, fill: '#dc2626', stroke: '#ffffff', strokeWidth: 2 }}
            />
            <Line
              type="monotone"
              dataKey={modoVisualizacion === 'diario' ? 'abonos' : 'abonosAcumulados'}
              name={modoVisualizacion === 'diario' ? 'abonos' : 'abonosAcumulados'}
              stroke="#10b981"
              strokeWidth={3}
              dot={{ r: 3, fill: '#10b981', strokeWidth: 1.5, stroke: '#ffffff' }}
              activeDot={{ r: 6, fill: '#059669', stroke: '#ffffff', strokeWidth: 2 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Leyenda y Detalles al pie */}
      <div className="flex flex-col lg:flex-row items-center justify-between text-[11px] text-slate-400 pt-3 border-t border-slate-100 mt-2">
        <span className="flex items-center gap-1.5">
          <Calendar className="w-3.5 h-3.5 text-blue-500" />
          Rango de análisis: últimos 30 días continuos con {totalTransacciones} movimientos registrados
        </span>
        <span className="text-slate-500 font-medium mt-1 lg:mt-0">
          Línea roja: Fiados · Línea verde: Abonos
        </span>
      </div>
    </div>
  );
};
