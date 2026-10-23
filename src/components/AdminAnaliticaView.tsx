import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Download,
  FlaskConical,
  ClipboardList,
  Lightbulb,
  ListChecks,
  AlertTriangle,
  Users,
  Wallet,
  Clock,
  Gauge,
  TrendingUp,
  ShieldAlert,
  Info
} from 'lucide-react';
import { ClienteCalculado, Movimiento } from '../types';
import { formatoMoneda } from '../utils/paymentCycle';
import {
  calcularAnalitica,
  descargarCsv,
  generarCsvAnalitica,
  NivelEsfuerzo
} from '../utils/analitica';

interface AdminAnaliticaViewProps {
  clientes: ClienteCalculado[];
  historial: Movimiento[];
  nombreColmado: string;
  onVolver: () => void;
  vibrate: (ms?: number) => void;
}

const estiloNivel = (nivel: NivelEsfuerzo): string => {
  if (nivel === 'Alto') return 'bg-rose-50 text-rose-700 border-rose-200';
  if (nivel === 'Medio') return 'bg-amber-50 text-amber-700 border-amber-200';
  return 'bg-slate-100 text-slate-600 border-slate-200';
};

const estiloScore = (score: number): { badge: string; barra: string } => {
  if (score >= 70) return { badge: 'bg-red-50 text-red-700 border-red-200', barra: 'bg-red-500' };
  if (score >= 40) return { badge: 'bg-amber-50 text-amber-700 border-amber-200', barra: 'bg-amber-500' };
  return { badge: 'bg-emerald-50 text-emerald-700 border-emerald-200', barra: 'bg-emerald-500' };
};

const estiloAging: Record<string, string> = {
  '0-15': 'bg-emerald-500',
  '16-30': 'bg-amber-400',
  '31-60': 'bg-orange-500',
  '60+': 'bg-red-500'
};

const formatoDias = (valor: number): string => (valor === 1 ? '1 día' : `${valor} días`);

export const AdminAnaliticaView: React.FC<AdminAnaliticaViewProps> = ({
  clientes,
  historial,
  nombreColmado,
  onVolver,
  vibrate
}) => {
  const [exportado, setExportado] = useState(false);
  const temporizadorExportado = useRef<number | null>(null);
  const analitica = useMemo(() => calcularAnalitica(clientes, historial), [clientes, historial]);
  const { cartera, aging, topRiesgo, semanas, recomendaciones, alertasDatos } = analitica;

  const generado = new Date(analitica.generadoEn).toLocaleString('es-DO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });

  useEffect(
    () => () => {
      if (temporizadorExportado.current !== null) window.clearTimeout(temporizadorExportado.current);
    },
    []
  );

  const volver = () => {
    vibrate(10);
    onVolver();
  };

  const exportar = () => {
    vibrate(10);
    descargarCsv(`analisis-${new Date().toISOString().slice(0, 10)}.csv`, generarCsvAnalitica(analitica));
    setExportado(true);
    if (temporizadorExportado.current !== null) window.clearTimeout(temporizadorExportado.current);
    temporizadorExportado.current = window.setTimeout(() => setExportado(false), 2500);
  };

  const maxSemana = Math.max(1, ...semanas.map(s => Math.max(s.fiados, s.abonos)));
  const sinDatos = cartera.clientesRegistrados === 0 && analitica.movimientosAnalizados === 0;

  return (
    <div className="flex-1 w-full bg-slate-50 min-h-[100dvh] lg:h-screen lg:overflow-y-auto lg:overscroll-contain main-content-scroll pb-12">
      {/* HEADER MOVIL (< 1024px) */}
      <div className="lg:hidden fixed top-0 left-0 right-0 z-40 flex items-center justify-between gap-2 bg-blue-700 text-white p-4 shadow-md pt-[calc(1.25rem+env(safe-area-inset-top))]">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={volver}
            className="w-10 h-10 rounded-xl bg-white/20 hover:bg-white/30 flex items-center justify-center shrink-0 transition active:scale-95 cursor-pointer"
            title="Volver al Panel"
            aria-label="Cerrar análisis"
          >
            <ArrowLeft className="w-5 h-5 text-white" />
          </button>
          <div className="min-w-0">
            <h2 className="text-base font-black leading-tight text-white truncate">Análisis del Negocio</h2>
            <p className="text-[10px] text-blue-200 truncate">Deudores, pagos y morosidad</p>
          </div>
        </div>
        <button
          onClick={exportar}
          className="w-10 h-10 rounded-xl bg-white/20 hover:bg-white/30 flex items-center justify-center shrink-0 transition active:scale-95 cursor-pointer"
          title="Exportar análisis a CSV"
          aria-label="Exportar análisis a CSV"
        >
          <Download className="w-5 h-5 text-white" />
        </button>
      </div>

      {/* HEADER ESCRITORIO (>= 1024px) */}
      <div className="hidden lg:flex justify-between items-center gap-4 w-full px-6 xl:px-10 pt-6 pb-4 mb-2 border-b border-slate-200 bg-white">
        <div className="flex items-center gap-3">
          <button
            onClick={volver}
            className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center shrink-0 transition active:scale-95 cursor-pointer"
            title="Volver al Panel"
            aria-label="Cerrar análisis"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h2 className="text-2xl font-black text-slate-900 flex items-center gap-2 tracking-tight">
              <BarChart3 className="w-6 h-6 text-blue-600" />
              Análisis del Negocio
            </h2>
            <p className="text-xs text-slate-500">
              Sesión de análisis sobre deudores, pagos y retrasos de {nombreColmado}
            </p>
          </div>
        </div>
        <button
          onClick={exportar}
          className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-2 shadow-xs transition active:scale-95 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          {exportado ? 'CSV descargado' : 'Exportar CSV'}
        </button>
      </div>

      <div className="w-full px-3 py-4 lg:px-6 xl:px-10 lg:py-6 pt-[calc(4.75rem+env(safe-area-inset-top))] lg:pt-6 space-y-5">
        {sinDatos && (
          <div className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-xs text-center">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto mb-3">
              <Info className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-black text-slate-900">Todavía no hay datos para analizar</h3>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              Registra clientes, fiados y abonos para que esta sesión calcule cartera, morosidad y recuperación.
              No se generan cifras estimadas sin movimientos reales.
            </p>
          </div>
        )}

        {!sinDatos && (
          <>
            {/* 1. CONTEXTO */}
            <section className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs">
              <div className="flex items-center gap-2 mb-3">
                <span className="w-6 h-6 rounded-lg bg-blue-600 text-white text-[11px] font-black flex items-center justify-center shrink-0">1</span>
                <h3 className="font-extrabold text-sm md:text-base text-slate-900 flex items-center gap-2">
                  <FlaskConical className="w-4 h-4 text-blue-600" />
                  Contexto
                </h3>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <div className="bg-blue-50/60 border border-blue-200/70 rounded-2xl p-4">
                  <div className="text-[10px] font-black uppercase tracking-wider text-blue-700 mb-1">Decisión a tomar</div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    Dónde concentrar el esfuerzo de cobro esta semana y a qué clientes conviene ajustarles el crédito
                    antes de que crezca la mora.
                  </p>
                </div>
                <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4">
                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">Datos utilizados</div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {cartera.clientesRegistrados} clientes y {analitica.movimientosAnalizados} movimientos cargados en
                    este dispositivo al {generado}. Cálculos sobre historial real, sin proyecciones externas.
                  </p>
                </div>
              </div>

              <div className="mt-3 space-y-2">
                {alertasDatos.length === 0 ? (
                  <p className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200/70 rounded-xl px-3 py-2 flex items-start gap-2">
                    <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                    Calidad de datos suficiente para esta sesión: cartera y movimientos están trazados.
                  </p>
                ) : (
                  alertasDatos.map(alerta => (
                    <p
                      key={alerta}
                      className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200/70 rounded-xl px-3 py-2 flex items-start gap-2"
                    >
                      <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                      {alerta}
                    </p>
                  ))
                )}
                <p className="text-[10px] text-slate-400 leading-relaxed">
                  Límite del análisis: se basa en los saldos y movimientos registrados. Si un abono no quedó vinculado a
                  sus fiados, la antigüedad se estima con el atraso del cliente.
                </p>
              </div>
            </section>

            {/* 2. ANÁLISIS */}
            <section>
              <div className="flex items-center gap-2 mb-3 px-1">
                <span className="w-6 h-6 rounded-lg bg-indigo-600 text-white text-[11px] font-black flex items-center justify-center shrink-0">2</span>
                <h3 className="font-extrabold text-sm md:text-base text-slate-900 flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-indigo-600" />
                  Análisis
                </h3>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs">
                  <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-500">
                    Cartera
                    <Wallet className="w-4 h-4 text-blue-500" />
                  </div>
                  <div className="text-lg sm:text-xl font-black text-slate-900 mt-1 truncate" title={formatoMoneda(cartera.totalCartera)}>
                    {formatoMoneda(cartera.totalCartera)}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">{cartera.deudoresActivos} deudores activos</div>
                </div>

                <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs">
                  <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-500">
                    Vencida
                    <Clock className="w-4 h-4 text-rose-500" />
                  </div>
                  <div className="text-lg sm:text-xl font-black text-rose-600 mt-1 truncate" title={formatoMoneda(cartera.deudaVencida)}>
                    {formatoMoneda(cartera.deudaVencida)}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">{cartera.pctVencida}% de la cartera</div>
                </div>

                <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs">
                  <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-500">
                    Atraso medio
                    <Gauge className="w-4 h-4 text-amber-500" />
                  </div>
                  <div className="text-lg sm:text-xl font-black text-slate-900 mt-1">
                    {formatoDias(Math.round(cartera.atrasoPromedioPonderado))}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    {formatoMoneda(cartera.saldoRiesgoAlto)} con más de 30 días
                  </div>
                </div>

                <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs">
                  <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-500">
                    Recuperación 30d
                    <TrendingUp className="w-4 h-4 text-emerald-500" />
                  </div>
                  <div className="text-lg sm:text-xl font-black text-slate-900 mt-1">
                    {cartera.tasaRecuperacion30 === null ? 'Sin fiados' : `${cartera.tasaRecuperacion30}%`}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    {formatoMoneda(cartera.abonos30)} abonado de {formatoMoneda(cartera.fiados30)}
                  </div>
                </div>

                <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs">
                  <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-500">
                    Cobertura
                    <Clock className="w-4 h-4 text-indigo-500" />
                  </div>
                  <div className="text-lg sm:text-xl font-black text-slate-900 mt-1">
                    {cartera.diasCobertura === null ? 'Sin abonos' : formatoDias(cartera.diasCobertura)}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">Al ritmo de cobro de 30 días</div>
                </div>

                <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs">
                  <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-500">
                    Ticket promedio
                    <Users className="w-4 h-4 text-violet-500" />
                  </div>
                  <div className="text-lg sm:text-xl font-black text-slate-900 mt-1 truncate">
                    {formatoMoneda(cartera.ticketPromedio)}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">Saldo por deudor</div>
                </div>

                <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs">
                  <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-500">
                    Concentración
                    <ShieldAlert className="w-4 h-4 text-orange-500" />
                  </div>
                  <div className="text-lg sm:text-xl font-black text-slate-900 mt-1">{cartera.concentracionTop5}%</div>
                  <div className="text-[10px] text-slate-500 mt-0.5">Top 5 deudores</div>
                </div>

                <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs">
                  <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-slate-500">
                    Al límite
                    <ShieldAlert className="w-4 h-4 text-rose-500" />
                  </div>
                  <div className="text-lg sm:text-xl font-black text-slate-900 mt-1">{cartera.clientesAlLimite}</div>
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    Saldo sobre límites definidos: {cartera.exposicionLimite}%
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-4">
                {/* Antigüedad de la deuda */}
                <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs">
                  <h4 className="font-extrabold text-sm text-slate-900 mb-1">Antigüedad de la deuda</h4>
                  <p className="text-[11px] text-slate-500 mb-4">Saldo pendiente según días de atraso del cliente</p>
                  <div className="space-y-3">
                    {aging.map(grupo => (
                      <div key={grupo.clave}>
                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 mb-1">
                          <span>{grupo.etiqueta}</span>
                          <span className="text-slate-900">
                            {formatoMoneda(grupo.monto)}
                            <span className="text-slate-400 font-medium"> · {grupo.clientes} cli.</span>
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${estiloAging[grupo.clave] || 'bg-slate-400'}`}
                            style={{ width: `${Math.min(100, Math.max(grupo.monto > 0 ? 2 : 0, grupo.pct))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Flujo semanal */}
                <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs">
                  <h4 className="font-extrabold text-sm text-slate-900 mb-1">Flujo de las últimas 8 semanas</h4>
                  <p className="text-[11px] text-slate-500 mb-4">Barras rojas: fiados · verdes: abonos</p>
                  <div
                    className="flex items-end justify-between gap-1.5 h-32"
                    role="img"
                    aria-label={`Flujo semanal. ${semanas
                      .map(
                        semana =>
                          `Semana del ${semana.etiqueta}: fiados ${formatoMoneda(semana.fiados)}, abonos ${formatoMoneda(semana.abonos)}`
                      )
                      .join('. ')}`}
                  >
                    {semanas.map(semana => (
                      <div key={semana.etiqueta} aria-hidden="true" className="flex-1 flex flex-col items-center justify-end gap-1 h-full">
                        <div className="w-full flex items-end justify-center gap-0.5 flex-1">
                          <div
                            className="w-1/2 max-w-[10px] bg-red-400 rounded-t-sm"
                            style={{ height: `${Math.max(2, (semana.fiados / maxSemana) * 100)}%` }}
                            title={`Fiados ${formatoMoneda(semana.fiados)}`}
                          />
                          <div
                            className="w-1/2 max-w-[10px] bg-emerald-500 rounded-t-sm"
                            style={{ height: `${Math.max(2, (semana.abonos / maxSemana) * 100)}%` }}
                            title={`Abonos ${formatoMoneda(semana.abonos)}`}
                          />
                        </div>
                        <span className="text-[9px] text-slate-400 whitespace-nowrap">{semana.etiqueta}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            {/* 3. HALLAZGOS */}
            <section className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs">
              <div className="flex items-center gap-2 mb-1">
                <span className="w-6 h-6 rounded-lg bg-amber-500 text-white text-[11px] font-black flex items-center justify-center shrink-0">3</span>
                <h3 className="font-extrabold text-sm md:text-base text-slate-900 flex items-center gap-2">
                  <ClipboardList className="w-4 h-4 text-amber-600" />
                  Hallazgos
                </h3>
              </div>
              <p className="text-[11px] text-slate-500 mb-4">
                Clientes ordenados por riesgo relativo: peso de atraso (45%), uso del límite (30%) y días sin abonar (25%).
              </p>

              {topRiesgo.length === 0 ? (
                <p className="text-xs text-slate-500">No hay deudores con saldo pendiente.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {topRiesgo.map(cliente => {
                    const estilo = estiloScore(cliente.score);
                    return (
                      <div key={cliente.id} className="py-3 first:pt-0 last:pb-0 flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-xl border flex flex-col items-center justify-center shrink-0 ${estilo.badge}`}>
                          <span className="text-xs font-black leading-none">{cliente.score}</span>
                          <span className="text-[8px] font-bold uppercase leading-none mt-0.5">score</span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-extrabold text-slate-900 truncate">{cliente.nombre}</div>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            <span className="text-[10px] font-bold text-slate-500">
                              {cliente.diasAtraso > 0 ? `${formatoDias(cliente.diasAtraso)} de atraso` : 'Sin atraso'}
                            </span>
                            <span className="text-[10px] text-slate-400">·</span>
                            <span className="text-[10px] text-slate-500">
                              {cliente.diasSinAbono === null ? 'Nunca abonó' : `Último abono hace ${formatoDias(cliente.diasSinAbono)}`}
                            </span>
                            {cliente.limite > 0 && cliente.saldo >= cliente.limite && (
                              <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">
                                Al límite
                              </span>
                            )}
                            {cliente.diasAtraso > 30 && (
                              <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-orange-50 text-orange-700 border border-orange-200">
                                Mora +30d
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-xs font-black text-slate-900">{formatoMoneda(cliente.saldo)}</div>
                          <div className="text-[10px] text-slate-400">
                            {cliente.limite > 0 ? `${cliente.usoLimitePct}% del límite` : 'Sin límite'}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 mt-4 pt-4 border-t border-slate-100">
                <div className="bg-slate-50 rounded-2xl p-3">
                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-500">Nunca abonaron</div>
                  <div className="text-lg font-black text-slate-900">{cartera.clientesSinAbono}</div>
                  <div className="text-[10px] text-slate-500">clientes con deuda</div>
                </div>
                <div className="bg-slate-50 rounded-2xl p-3">
                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-500">Mora +30 días</div>
                  <div className="text-lg font-black text-slate-900">{cartera.pctSaldoRiesgoAlto}%</div>
                  <div className="text-[10px] text-slate-500">del saldo pendiente</div>
                </div>
              </div>
            </section>

            {/* 4. RECOMENDACIÓN */}
            <section>
              <div className="flex items-center gap-2 mb-3 px-1">
                <span className="w-6 h-6 rounded-lg bg-emerald-600 text-white text-[11px] font-black flex items-center justify-center shrink-0">4</span>
                <h3 className="font-extrabold text-sm md:text-base text-slate-900 flex items-center gap-2">
                  <Lightbulb className="w-4 h-4 text-emerald-600" />
                  Recomendación
                </h3>
              </div>

              <div className="grid grid-cols-1 gap-3">
                {recomendaciones.map((recomendacion, indice) => (
                  <div key={recomendacion.id} className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/80 shadow-xs">
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-xl bg-slate-900 text-white text-xs font-black flex items-center justify-center shrink-0">
                        {indice + 1}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-xs sm:text-sm font-extrabold text-slate-900">{recomendacion.titulo}</h4>
                          <span className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded border ${estiloNivel(recomendacion.impacto)}`}>
                            Impacto {recomendacion.impacto}
                          </span>
                          <span className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded border ${estiloNivel(recomendacion.esfuerzo)}`}>
                            Esfuerzo {recomendacion.esfuerzo}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 leading-relaxed mt-1.5">{recomendacion.detalle}</p>
                        <p className="text-[11px] text-slate-800 leading-relaxed mt-1.5">
                          <span className="font-bold">Acción: </span>
                          {recomendacion.accion}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* 5. SIGUIENTES PASOS */}
            <section className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs">
              <div className="flex items-center gap-2 mb-1">
                <span className="w-6 h-6 rounded-lg bg-slate-900 text-white text-[11px] font-black flex items-center justify-center shrink-0">5</span>
                <h3 className="font-extrabold text-sm md:text-base text-slate-900 flex items-center gap-2">
                  <ListChecks className="w-4 h-4 text-slate-700" />
                  Siguientes pasos
                </h3>
              </div>
              <p className="text-[11px] text-slate-500 mb-4">
                Revive esta sesión cada lunes y al cierre de quincena. Vigila estos cuatro indicadores para saber si las
                acciones funcionaron.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="border border-slate-200 rounded-2xl p-3.5">
                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-500">% Cartera vencida</div>
                  <div className="text-base font-black text-slate-900 mt-0.5">{cartera.pctVencida}%</div>
                  <div className="text-[10px] text-slate-500 mt-1">Debe bajar si el cobro focalizado funciona.</div>
                </div>
                <div className="border border-slate-200 rounded-2xl p-3.5">
                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-500">Días de mora promedio</div>
                  <div className="text-base font-black text-slate-900 mt-0.5">{cartera.atrasoPromedioPonderado} días</div>
                  <div className="text-[10px] text-slate-500 mt-1">Ponderado por saldo vencido.</div>
                </div>
                <div className="border border-slate-200 rounded-2xl p-3.5">
                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-500">Recuperación 30 días</div>
                  <div className="text-base font-black text-slate-900 mt-0.5">
                    {cartera.tasaRecuperacion30 === null ? 'Sin fiados' : `${cartera.tasaRecuperacion30}%`}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-1">
                    Abonos entre fiados del periodo; puede superar 100% si se cobró deuda anterior.
                  </div>
                </div>
                <div className="border border-slate-200 rounded-2xl p-3.5">
                  <div className="text-[10px] font-black uppercase tracking-wider text-slate-500">Concentración top 5</div>
                  <div className="text-base font-black text-slate-900 mt-0.5">{cartera.concentracionTop5}%</div>
                  <div className="text-[10px] text-slate-500 mt-1">Por encima de 50% la cartera depende de pocos clientes.</div>
                </div>
              </div>

              <div className="mt-4 bg-slate-50 border border-slate-200/80 rounded-2xl p-3.5 flex items-start gap-2">
                <Info className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
                <p className="text-[10px] text-slate-500 leading-relaxed">
                  Análisis generado el {generado}. Los cálculos usan únicamente el historial registrado en este
                  dispositivo; no incluyen proyecciones ni datos externos. Exporta el CSV para compartir la sesión.
                </p>
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
};
