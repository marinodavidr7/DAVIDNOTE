import React, { useState } from 'react';
import {
  Truck,
  TrendingDown,
  Scale,
  Coins,
  AlertTriangle,
  ArrowRight,
  ShieldAlert,
  CheckCircle2,
  ListOrdered,
  Calculator,
  RefreshCw,
  Sparkles,
  ChevronRight,
  Check
} from 'lucide-react';
import {
  colmIaService,
  AnalisisMargenBajoItem,
  AnalisisFugaGranelItem,
  AnalisisComparativaProveedorItem,
  AnalisisClienteRiesgoItem,
  PlanAccionSemanal
} from '../../services/colmIaService';
import { BoopFaceAvatar } from '../BoopFaceAvatar';
import { ClienteCalculado, Movimiento } from '../../types';
import { ErpProducto } from '../pos/ProductFormModal';
import { OrdenCompra } from '../../services/purchaseOrderService';

interface ColmIaDiagnosticoViewProps {
  productos: ErpProducto[];
  clientes: ClienteCalculado[];
  movimientos: Movimiento[];
  ordenes: OrdenCompra[];
  nombreColmado: string;
  vibrate: (ms?: number) => void;
  onConsultarIa: (query: string) => void;
}

export const ColmIaDiagnosticoView: React.FC<ColmIaDiagnosticoViewProps> = ({
  productos,
  clientes,
  movimientos,
  ordenes,
  nombreColmado,
  vibrate,
  onConsultarIa,
}) => {
  const [margenesBajos] = useState(() => colmIaService.analizarMargenBajo(productos));
  const [fugaGranel] = useState(() => colmIaService.analizarFugaGranel(productos, movimientos));
  const [redondeos] = useState(() => colmIaService.analizarRedondeoVentas(movimientos));
  const [compProveedores] = useState(() => colmIaService.analizarComparacionProveedores(productos, ordenes));
  const [clientesRiesgo] = useState(() => colmIaService.analizarRiesgoClientes(clientes));
  const [planSemanal, setPlanSemanal] = useState<PlanAccionSemanal>(() =>
    colmIaService.generarPlanAccionSemanal(productos, clientes, ordenes)
  );

  const totalPerdidaProveedores = compProveedores.reduce((acc, cp) => acc + cp.perdidaMensualRD, 0);
  const totalPerdidaGranel = fugaGranel.reduce((acc, fg) => acc + fg.perdidaMensualRD, 0);
  const totalRecuperableRedondeo = redondeos.reduce((acc, r) => acc + r.recuperacionMensualRD, 0);
  const totalDeudaCalle = clientesRiesgo.reduce((acc, cr) => acc + cr.deudaRD, 0);

  const toggleAccionPlan = (accionId: string) => {
    vibrate(10);
    setPlanSemanal((prev) => {
      const updatedAcciones = prev.acciones.map((a) =>
        a.id === accionId ? { ...a, completada: !a.completada } : a
      );
      const updatedPlan = { ...prev, acciones: updatedAcciones };
      const mem = colmIaService.obtenerMemoria(nombreColmado);
      mem.planesSemanales = [updatedPlan, ...mem.planesSemanales.slice(1)];
      colmIaService.guardarMemoria(mem);
      return updatedPlan;
    });
  };

  return (
    <div className="space-y-6">
      {/* BANNER PRINCIPAL RESUMEN DE FUGAS DETECTADAS */}
      <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 text-white shadow-lg">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-purple-600 flex items-center justify-center text-white shadow-lg shadow-indigo-500/25 shrink-0 overflow-hidden p-0.5">
              <BoopFaceAvatar size={50} skin="701" action="inspect" title="COLM IA Auditor" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xl">🇩🇴</span>
                <h3 className="text-lg font-black tracking-tight text-white">
                  Diagnóstico Financiero de {nombreColmado}
                </h3>
              </div>
              <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
                COLM IA auditó los {productos.length} productos, proveedores y transacciones.
                Aquí están los números exactos de dónde se están quedando los ingresos y las acciones para recuperarlos.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onConsultarIa('Dime las 3 recomendaciones más urgentes de hoy para parar las pérdidas')}
              className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-black flex items-center gap-2 shadow-md transition active:scale-95 cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-yellow-300" />
              <span>Preguntar a COLM IA</span>
            </button>
          </div>
        </div>

        {/* 4 PILARES EN TARJETAS DE IMPACTO RD$ */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
          <div className="p-3.5 rounded-2xl bg-slate-800/60 border border-slate-700/60">
            <div className="text-[10px] font-black uppercase text-amber-400 flex items-center gap-1.5">
              <Truck className="w-3.5 h-3.5" />
              <span>Suplidores Caros</span>
            </div>
            <div className="text-lg font-black text-white mt-1">
              RD$ {totalPerdidaProveedores.toLocaleString()}
            </div>
            <div className="text-[10px] text-slate-400">Pérdida mensual estimada</div>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-800/60 border border-slate-700/60">
            <div className="text-[10px] font-black uppercase text-rose-400 flex items-center gap-1.5">
              <Scale className="w-3.5 h-3.5" />
              <span>Fuga en Balanza</span>
            </div>
            <div className="text-lg font-black text-white mt-1">
              RD$ {totalPerdidaGranel.toLocaleString()}
            </div>
            <div className="text-[10px] text-slate-400">Onzas de más en granel/mes</div>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-800/60 border border-slate-700/60">
            <div className="text-[10px] font-black uppercase text-emerald-400 flex items-center gap-1.5">
              <Coins className="w-3.5 h-3.5" />
              <span>Rescate Redondeo</span>
            </div>
            <div className="text-lg font-black text-white mt-1">
              +RD$ {totalRecuperableRedondeo.toLocaleString()}
            </div>
            <div className="text-[10px] text-slate-400">Regla 25 → 30 al mes</div>
          </div>

          <div className="p-3.5 rounded-2xl bg-slate-800/60 border border-slate-700/60">
            <div className="text-[10px] font-black uppercase text-blue-400 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Fiado en la Calle</span>
            </div>
            <div className="text-lg font-black text-white mt-1">
              RD$ {totalDeudaCalle.toLocaleString()}
            </div>
            <div className="text-[10px] text-slate-400">Saldo pendiente de cobro</div>
          </div>
        </div>
      </div>

      {/* PLAN DE ACCIÓN SEMANAL DESTACADO */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/90 shadow-sm">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center font-black">
              📋
            </div>
            <div>
              <h4 className="font-black text-slate-900 text-sm sm:text-base">
                Plan de Acción Semanal de COLM IA
              </h4>
              <p className="text-xs text-slate-500">{planSemanal.semana}</p>
            </div>
          </div>

          <div className="text-right">
            <span className="text-[10px] font-black uppercase text-slate-400 block">
              Meta Recuperación
            </span>
            <span className="text-base font-black text-emerald-600">
              RD$ {planSemanal.metaTotalRD.toLocaleString()}
            </span>
          </div>
        </div>

        <div className="space-y-2.5">
          {planSemanal.acciones.map((acc, index) => (
            <div
              key={acc.id}
              onClick={() => toggleAccionPlan(acc.id)}
              className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                acc.completada
                  ? 'bg-emerald-50/60 border-emerald-200 text-emerald-950'
                  : 'bg-slate-50/80 hover:bg-slate-100/80 border-slate-200 text-slate-800'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                    acc.completada
                      ? 'bg-emerald-600 text-white'
                      : 'border-2 border-slate-300 bg-white'
                  }`}
                >
                  {acc.completada && <Check className="w-4 h-4 stroke-[3]" />}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold leading-tight truncate">
                    {index + 1}. {acc.texto}
                  </div>
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                    {acc.categoria}
                  </span>
                </div>
              </div>

              <div className="text-right shrink-0">
                <span className="text-xs font-black text-emerald-600">
                  +RD$ {acc.metaRD.toLocaleString()}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* SECCIÓN F: COMPARACIÓN ENTRE PROVEEDORES (PRIORITARIA) */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/90 shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center font-black">
              🚚
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="font-black text-slate-900 text-sm sm:text-base">
                  F) Comparación entre Suplidores
                </h4>
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-rose-100 text-rose-700">
                  Prioritaria
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Mismo producto vendido a diferentes costos por tus proveedores habituales
              </p>
            </div>
          </div>
        </div>

        {compProveedores.length === 0 ? (
          <div className="p-6 bg-slate-50 rounded-2xl text-center border border-slate-200/70">
            <Truck className="w-8 h-8 text-slate-400 mx-auto mb-2" />
            <p className="text-xs text-slate-600 font-bold">
              Registra compras con suplidores diferentes en Órdenes de Compra
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              COLM IA detectará automáticamente si un proveedor te vende más caro que otro y calculará tu pérdida exacta.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {compProveedores.map((cp) => (
              <div
                key={cp.productoId}
                className="p-4 rounded-2xl bg-amber-50/50 border border-amber-200/80 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h5 className="font-black text-slate-900 text-sm">{cp.productoNombre}</h5>
                    <span className="text-xs font-black text-rose-600">
                      -RD$ {cp.perdidaMensualRD.toLocaleString()}/mes
                    </span>
                  </div>

                  <p className="text-xs text-slate-700 mt-2 leading-relaxed bg-white/80 p-2.5 rounded-xl border border-amber-200/60">
                    {cp.mensajeDirecto}
                  </p>
                </div>

                <div className="pt-2 border-t border-amber-200/60 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500">
                    Diferencia: <strong>RD$ {cp.diferenciaRD.toFixed(2)}</strong> ({cp.diferenciaPct}%)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onConsultarIa(
                        `¿Cómo le negocio el precio a ${cp.proveedorCaro} para el producto "${cp.productoNombre}" usando el costo de ${cp.proveedorBarato}?`
                      )
                    }
                    className="text-xs font-bold text-amber-900 hover:text-amber-700 flex items-center gap-1 cursor-pointer"
                  >
                    <span>Estrategia con COLM IA</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* SECCIÓN A: MARGEN BAJO / NEGATIVO */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/90 shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center font-black">
              📉
            </div>
            <div>
              <h4 className="font-black text-slate-900 text-sm sm:text-base">
                A) Productos con Margen Bajo o Negativo
              </h4>
              <p className="text-xs text-slate-500">
                Artículos donde ganas menos del 15% o donde el costo supera al precio de venta
              </p>
            </div>
          </div>
          <span className="text-xs font-black text-rose-600 bg-rose-50 px-2.5 py-1 rounded-lg border border-rose-200">
            {margenesBajos.length} detectados
          </span>
        </div>

        {margenesBajos.length === 0 ? (
          <div className="p-5 bg-emerald-50 rounded-2xl text-center text-xs font-bold text-emerald-800 border border-emerald-200">
            ¡Excelente líder! Todos tus productos tienen márgenes sanos por encima del 15%.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {margenesBajos.slice(0, 6).map((item) => (
              <div
                key={item.id}
                className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col justify-between gap-2.5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-black text-slate-900 text-xs truncate">
                      {item.nombre}
                    </span>
                    <span
                      className={`text-[10px] font-black px-1.5 py-0.5 rounded ${
                        item.esNegativo
                          ? 'bg-rose-600 text-white'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {item.margenPct}%
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-500 mt-1.5">
                    <span>Costo: RD$ {item.costo.toFixed(2)}</span>
                    <span>Venta: RD$ {item.precio.toFixed(2)}</span>
                  </div>

                  <p className="text-[11px] text-slate-600 mt-2 bg-white p-2 rounded-lg border border-slate-200 leading-tight">
                    {item.recomendacion}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onConsultarIa(
                      `¿A cuánto me recomiendas subir exactamente "${item.nombre}" y qué le digo a los clientes?`
                    )
                  }
                  className="w-full py-1.5 text-center text-[11px] font-bold text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 rounded-lg transition cursor-pointer"
                >
                  Consultar nuevo precio
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* SECCIÓN B & C: FUGA EN BALANZA Y REDONDEO 25 -> 30 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* FUGA EN GRANEL */}
        <div className="bg-white rounded-3xl p-5 border border-slate-200/90 shadow-sm space-y-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-orange-100 text-orange-700 flex items-center justify-center font-black">
              ⚖️
            </div>
            <div>
              <h4 className="font-black text-slate-900 text-sm">
                B) Fuga en Granel (Onzas Regaladas)
              </h4>
              <p className="text-[11px] text-slate-500">
                Pérdida por servir al ojo o descalibración en balanza
              </p>
            </div>
          </div>

          <div className="space-y-2">
            {fugaGranel.slice(0, 3).map((fg) => (
              <div
                key={fg.id}
                className="p-3 rounded-xl bg-orange-50/60 border border-orange-200/60 text-xs space-y-1"
              >
                <div className="flex justify-between items-center font-bold text-slate-900">
                  <span>{fg.nombre}</span>
                  <span className="text-orange-700 font-black">
                    -RD$ {fg.perdidaMensualRD.toLocaleString()}/mes
                  </span>
                </div>
                <p className="text-[11px] text-slate-600">{fg.recomendacion}</p>
              </div>
            ))}
          </div>
        </div>

        {/* REDONDEO EN VENTAS */}
        <div className="bg-white rounded-3xl p-5 border border-slate-200/90 shadow-sm space-y-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-black">
              💰
            </div>
            <div>
              <h4 className="font-black text-slate-900 text-sm">
                C & D) Regla de Redondeo (25 → 27 → 30)
              </h4>
              <p className="text-[11px] text-slate-500">
                Recuperación al redondear siempre hacia arriba en caja
              </p>
            </div>
          </div>

          <div className="space-y-2">
            {redondeos.slice(0, 3).map((r, idx) => (
              <div
                key={idx}
                className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200/60 text-xs space-y-1"
              >
                <div className="flex justify-between items-center font-bold text-slate-900">
                  <span>
                    Si da RD$ {r.importeOriginal} ➔ Cobrar RD$ {r.importeRedondeado}
                  </span>
                  <span className="text-emerald-700 font-black">
                    +RD$ {r.recuperacionMensualRD.toLocaleString()}/mes
                  </span>
                </div>
                <p className="text-[11px] text-slate-600">{r.ejemplo}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
