import React, { useState, useMemo } from 'react';
import {
  X,
  FileText,
  Download,
  Share2,
  Copy,
  Check,
  Calendar,
  Users,
  Wallet,
  ArrowUpDown,
  Filter,
  Search,
  AlertTriangle,
  Info
} from 'lucide-react';
import { ClienteCalculado, Movimiento, DatosColmado } from '../types';
import { formatoMoneda } from '../utils/paymentCycle';
import {
  calcularResumenDeudaMensual,
  generarTextoWhatsAppDeuda,
  compartirReportePorWhatsApp,
  copiarAlPortapapeles,
  descargarReporteDeudaTXT,
  obtenerMesesDisponibles,
  OpcionesReporteDeuda
} from '../utils/reporteDeuda';
import { WhatsAppIcon } from './WhatsAppButton';

export interface ReporteDeudaModalProps {
  isOpen: boolean;
  onClose: () => void;
  clientes: ClienteCalculado[];
  historial: Movimiento[];
  datosColmado: DatosColmado;
  vibrate?: (ms?: number) => void;
  showToast?: (titulo: string, msj: string, tipo?: 'success' | 'error' | 'info' | 'warning') => void;
}

export const ReporteDeudaModal: React.FC<ReporteDeudaModalProps> = ({
  isOpen,
  onClose,
  clientes,
  historial,
  datosColmado,
  vibrate = () => {},
  showToast = () => {}
}) => {
  const mesesDisponibles = useMemo(() => obtenerMesesDisponibles(historial), [historial]);

  const [mesSeleccionado, setMesSeleccionado] = useState<string>(
    mesesDisponibles[0]?.valor || new Date().toISOString().slice(0, 7)
  );
  const [soloConDeuda, setSoloConDeuda] = useState<boolean>(true);
  const [ordenarPor, setOrdenarPor] = useState<OpcionesReporteDeuda['ordenarPor']>('mayor_saldo');
  const [busqueda, setBusqueda] = useState<string>('');
  const [vistaActiva, setVistaActiva] = useState<'tabla' | 'whatsapp'>('tabla');
  const [copiado, setCopiado] = useState<boolean>(false);
  const [generandoPdf, setGenerandoPdf] = useState<boolean>(false);

  // Calcular el resumen con las opciones seleccionadas
  const resumen = useMemo(() => {
    return calcularResumenDeudaMensual(clientes, historial, mesSeleccionado, {
      soloConDeuda,
      ordenarPor
    });
  }, [clientes, historial, mesSeleccionado, soloConDeuda, ordenarPor]);

  // Filtrar items por búsqueda si el usuario escribe en el buscador
  const itemsFiltrados = useMemo(() => {
    if (!busqueda.trim()) return resumen.items;
    const q = busqueda.toLowerCase().trim();
    return resumen.items.filter(
      item =>
        item.nombre.toLowerCase().includes(q) ||
        (item.apodo && item.apodo.toLowerCase().includes(q)) ||
        item.telefono.includes(q)
    );
  }, [resumen.items, busqueda]);

  // Texto generado para WhatsApp / TXT
  const textoWhatsApp = useMemo(() => {
    return generarTextoWhatsAppDeuda(resumen, datosColmado.nombre);
  }, [resumen, datosColmado.nombre]);

  if (!isOpen) return null;

  const handleDescargarPDF = async () => {
    vibrate(15);
    setGenerandoPdf(true);
    try {
      const { generarReporteDeudaMensualPDF } = await import('../utils/pdfGenerator');
      generarReporteDeudaMensualPDF(resumen, datosColmado);
      showToast('PDF Generado', `Reporte de ${resumen.mesNombre} descargado con éxito`, 'success');
    } catch {
      showToast('Error', 'No se pudo generar el documento PDF', 'error');
    } finally {
      setGenerandoPdf(false);
    }
  };

  const handleCompartirWhatsApp = () => {
    vibrate(15);
    const resultado = compartirReportePorWhatsApp(textoWhatsApp);
    if (resultado.ok) {
      showToast('WhatsApp Abierto', 'Resumen listo para enviar por WhatsApp', 'success');
    } else {
      showToast('Error', resultado.error || 'No se pudo abrir WhatsApp', 'error');
    }
  };

  const handleCopiarTexto = async () => {
    vibrate(15);
    const exito = await copiarAlPortapapeles(textoWhatsApp);
    if (exito) {
      setCopiado(true);
      showToast('Texto Copiado', 'Resumen de deuda copiado al portapapeles', 'success');
      setTimeout(() => setCopiado(false), 2500);
    } else {
      showToast('Error', 'No se pudo copiar al portapapeles', 'error');
    }
  };

  const handleDescargarTXT = () => {
    vibrate(10);
    const cleanNombre = datosColmado.nombre.replace(/[^a-zA-Z0-9]/g, '_');
    const filename = `Reporte_Deuda_${cleanNombre}_${resumen.anio}_${String(resumen.mesNumero).padStart(2, '0')}.txt`;
    descargarReporteDeudaTXT(textoWhatsApp, filename);
    showToast('TXT Descargado', `Archivo de texto ${filename} guardado`, 'success');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white w-full max-w-4xl max-h-[92vh] sm:max-h-[88vh] rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
        
        {/* ENCABEZADO DEL MODAL */}
        <div className="bg-gradient-to-r from-blue-700 via-indigo-700 to-blue-800 text-white p-4 sm:p-5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center shrink-0 shadow-xs">
              <FileText className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-black leading-tight truncate">
                Reporte de Deuda Mensual
              </h3>
              <p className="text-xs text-blue-200 truncate">
                {datosColmado.nombre} · Resumen contable de cuentas por cobrar
              </p>
            </div>
          </div>
          <button
            onClick={() => { vibrate(10); onClose(); }}
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition active:scale-95 cursor-pointer"
            title="Cerrar ventana"
            aria-label="Cerrar modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* CONTENIDO SCROLLEABLE */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4 text-slate-800">
          
          {/* BARRA DE FILTROS Y CONFIGURACIÓN */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              
              {/* Selector de Mes */}
              <div>
                <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-blue-600" />
                  Mes del reporte
                </label>
                <select
                  value={mesSeleccionado}
                  onChange={(e) => { vibrate(10); setMesSeleccionado(e.target.value); }}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                >
                  {mesesDisponibles.map(m => (
                    <option key={m.valor} value={m.valor}>
                      {m.etiqueta}
                    </option>
                  ))}
                </select>
              </div>

              {/* Selector de Criterio de Orden */}
              <div>
                <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1 flex items-center gap-1.5">
                  <ArrowUpDown className="w-3.5 h-3.5 text-indigo-600" />
                  Ordenar por
                </label>
                <select
                  value={ordenarPor}
                  onChange={(e) => { vibrate(10); setOrdenarPor(e.target.value as any); }}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="mayor_saldo">Mayor saldo pendiente (Primero los deudores más altos)</option>
                  <option value="nombre">Alfabético (A - Z)</option>
                  <option value="dias_pago">Día de pago acordado</option>
                  <option value="mayor_fiado">Mayor fiado en este mes</option>
                </select>
              </div>

              {/* Filtro: Solo deudores vs Todos */}
              <div>
                <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1 flex items-center gap-1.5">
                  <Filter className="w-3.5 h-3.5 text-slate-600" />
                  Alcance de clientes
                </label>
                <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-1">
                  <button
                    type="button"
                    onClick={() => { vibrate(10); setSoloConDeuda(true); }}
                    className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-bold transition ${
                      soloConDeuda
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Solo con saldo
                  </button>
                  <button
                    type="button"
                    onClick={() => { vibrate(10); setSoloConDeuda(false); }}
                    className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-bold transition ${
                      !soloConDeuda
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Todos
                  </button>
                </div>
              </div>

            </div>

            {/* Buscador rápido de clientes */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar cliente en el reporte por nombre, apodo o teléfono..."
                className="w-full bg-white border border-slate-200 rounded-xl pl-9 pr-8 py-2 text-xs font-medium text-slate-800 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
              />
              {busqueda && (
                <button
                  type="button"
                  onClick={() => setBusqueda('')}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 text-xs font-bold"
                >
                  ✕
                </button>
              )}
            </div>
          </div>

          {/* TARJETAS RESUMEN DE CARTERA */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="bg-rose-50/80 border border-rose-200/80 rounded-2xl p-3">
              <div className="text-[10px] font-black uppercase tracking-wider text-rose-700 flex items-center justify-between">
                Total Cartera
                <Wallet className="w-3.5 h-3.5 text-rose-500" />
              </div>
              <div className="text-base sm:text-lg font-black text-rose-700 mt-0.5 truncate">
                {formatoMoneda(resumen.totalCartera)}
              </div>
              <div className="text-[10px] text-rose-600 font-bold mt-0.5">
                {resumen.clientesConDeuda} clientes deben
              </div>
            </div>

            <div className="bg-blue-50/80 border border-blue-200/80 rounded-2xl p-3">
              <div className="text-[10px] font-black uppercase tracking-wider text-blue-700 flex items-center justify-between">
                Fiados en el Mes
                <Calendar className="w-3.5 h-3.5 text-blue-500" />
              </div>
              <div className="text-base sm:text-lg font-black text-blue-700 mt-0.5 truncate">
                {formatoMoneda(resumen.totalFiadosMes)}
              </div>
              <div className="text-[10px] text-blue-600 font-medium mt-0.5">
                Mercancía fiada
              </div>
            </div>

            <div className="bg-emerald-50/80 border border-emerald-200/80 rounded-2xl p-3">
              <div className="text-[10px] font-black uppercase tracking-wider text-emerald-700 flex items-center justify-between">
                Cobrado en el Mes
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              </div>
              <div className="text-base sm:text-lg font-black text-emerald-700 mt-0.5 truncate">
                {formatoMoneda(resumen.totalAbonosMes)}
              </div>
              <div className="text-[10px] text-emerald-600 font-medium mt-0.5">
                Abonos recibidos
              </div>
            </div>

            <div className="bg-slate-100 border border-slate-200 rounded-2xl p-3">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-600 flex items-center justify-between">
                Clientes al Día
                <Users className="w-3.5 h-3.5 text-slate-500" />
              </div>
              <div className="text-base sm:text-lg font-black text-slate-900 mt-0.5">
                {resumen.clientesAlDia} de {resumen.totalClientes}
              </div>
              <div className="text-[10px] text-slate-500 font-medium mt-0.5">
                Saldo RD$0.00
              </div>
            </div>
          </div>

          {/* SELECTOR DE VISTA: TABLA vs WHATSAPP */}
          <div className="flex items-center justify-between border-b border-slate-200 pb-2 pt-1">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => { vibrate(10); setVistaActiva('tabla'); }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                  vistaActiva === 'tabla'
                    ? 'bg-slate-900 text-white shadow-2xs font-black'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                📋 Detalle de Clientes ({itemsFiltrados.length})
              </button>
              <button
                type="button"
                onClick={() => { vibrate(10); setVistaActiva('whatsapp'); }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                  vistaActiva === 'whatsapp'
                    ? 'bg-emerald-600 text-white shadow-2xs font-black'
                    : 'text-emerald-700 hover:bg-emerald-50'
                }`}
              >
                <WhatsAppIcon className="w-3.5 h-3.5" />
                <span>Vista WhatsApp / TXT</span>
              </button>
            </div>

            <span className="text-[11px] text-slate-400 font-semibold hidden sm:inline">
              Emisión: {resumen.fechaGeneracion}
            </span>
          </div>

          {/* VISTA 1: TABLA / LISTA DE CLIENTES */}
          {vistaActiva === 'tabla' && (
            <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-2xs">
              {itemsFiltrados.length === 0 ? (
                <div className="p-8 text-center text-slate-400 text-xs">
                  <Info className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                  No se encontraron clientes con los filtros seleccionados.
                </div>
              ) : (
                <div className="overflow-x-auto max-h-[38vh] overscroll-contain">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="bg-slate-100 text-slate-600 text-[10px] font-black uppercase tracking-wider sticky top-0 z-10 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-3 w-8 text-center">#</th>
                        <th className="py-2.5 px-3">Cliente</th>
                        <th className="py-2.5 px-3">Teléfono</th>
                        <th className="py-2.5 px-3 text-center">Días Pago</th>
                        <th className="py-2.5 px-3 text-right">Fiado ({resumen.mesTextoCorto})</th>
                        <th className="py-2.5 px-3 text-right">Abono ({resumen.mesTextoCorto})</th>
                        <th className="py-2.5 px-3 text-right font-black">Saldo Pendiente</th>
                        <th className="py-2.5 px-3 text-center">Antigüedad</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {itemsFiltrados.map((item, idx) => {
                        const tieneDeuda = item.saldo > 0;
                        return (
                          <tr key={item.id} className="hover:bg-slate-50 transition">
                            <td className="py-2 px-3 text-center text-slate-400 font-mono text-[11px]">
                              {idx + 1}
                            </td>
                            <td className="py-2 px-3 font-bold text-slate-900">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate">{item.nombre}</span>
                                {item.apodo && (
                                  <span className="text-[10px] text-slate-400 font-normal italic truncate">
                                    “{item.apodo}”
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2 px-3 text-slate-600 font-mono text-[11px]">
                              {item.telefono || '—'}
                            </td>
                            <td className="py-2 px-3 text-center text-slate-600 text-[11px]">
                              {item.diasPago || '15,30'}
                            </td>
                            <td className="py-2 px-3 text-right text-rose-600 font-medium">
                              {item.fiadosMes > 0 ? formatoMoneda(item.fiadosMes) : '—'}
                            </td>
                            <td className="py-2 px-3 text-right text-emerald-600 font-medium">
                              {item.abonosMes > 0 ? formatoMoneda(item.abonosMes) : '—'}
                            </td>
                            <td className="py-2 px-3 text-right font-black text-slate-900">
                              <span className={tieneDeuda ? 'text-rose-600' : 'text-emerald-600'}>
                                {formatoMoneda(item.saldo)}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-center">
                              <span
                                className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                  item.estadoMora === '+30 días'
                                    ? 'bg-red-100 text-red-700'
                                    : item.estadoMora === '16-30 días'
                                    ? 'bg-amber-100 text-amber-800'
                                    : item.estadoMora === '0-15 días'
                                    ? 'bg-blue-100 text-blue-700'
                                    : 'bg-emerald-100 text-emerald-700'
                                }`}
                              >
                                {item.estadoMora}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* VISTA 2: PREVISUALIZACIÓN DE TEXTO PARA WHATSAPP */}
          {vistaActiva === 'whatsapp' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                <span>Formato listo para copiar o enviar directamente a WhatsApp:</span>
                <span className="text-[11px] text-emerald-700 font-bold flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" />
                  Compatible con WhatsApp móvil y web
                </span>
              </div>
              <div className="bg-slate-900 text-emerald-300 rounded-2xl p-3.5 font-mono text-[11px] sm:text-xs leading-relaxed max-h-[38vh] overflow-y-auto whitespace-pre-wrap select-all border border-slate-800 shadow-inner">
                {textoWhatsApp}
              </div>
            </div>
          )}

        </div>

        {/* PIE DE ACCIONES: PDF, WHATSAPP, COPIAR, TXT */}
        <div className="bg-slate-50 border-t border-slate-200 p-3.5 sm:p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 shrink-0">
          
          {/* Botones secundarios (Cerrar / TXT) */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => { vibrate(10); onClose(); }}
              className="py-2.5 px-4 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs rounded-xl transition active:scale-95 cursor-pointer"
            >
              Cerrar
            </button>

            <button
              type="button"
              onClick={handleDescargarTXT}
              className="py-2.5 px-3.5 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs rounded-xl border border-slate-200 transition active:scale-95 flex items-center gap-1.5 cursor-pointer"
              title="Descargar archivo en texto plano (.txt)"
            >
              <Download className="w-3.5 h-3.5" />
              <span>TXT</span>
            </button>

            <button
              type="button"
              onClick={handleCopiarTexto}
              className="py-2.5 px-3.5 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs rounded-xl border border-slate-200 transition active:scale-95 flex items-center gap-1.5 cursor-pointer"
              title="Copiar texto formateado al portapapeles"
            >
              {copiado ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5 text-slate-600" />}
              <span>{copiado ? '¡Copiado!' : 'Copiar Texto'}</span>
            </button>
          </div>

          {/* Botones primarios de exportación (WhatsApp / PDF) */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCompartirWhatsApp}
              className="flex-1 sm:flex-none py-2.5 px-4 bg-[#25D366] hover:bg-[#20ba59] active:bg-[#1caa50] text-white font-bold text-xs rounded-xl shadow-sm transition active:scale-95 flex items-center justify-center gap-2 cursor-pointer"
              title="Compartir reporte completo en WhatsApp"
            >
              <WhatsAppIcon className="w-4 h-4" />
              <span>Compartir en WhatsApp</span>
            </button>

            <button
              type="button"
              onClick={handleDescargarPDF}
              disabled={generandoPdf}
              className="flex-1 sm:flex-none py-2.5 px-4 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-bold text-xs rounded-xl shadow-md shadow-blue-500/20 transition active:scale-95 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              title="Descargar reporte oficial en formato PDF"
            >
              <FileText className="w-4 h-4" />
              <span>{generandoPdf ? 'Generando...' : 'Descargar PDF'}</span>
            </button>
          </div>

        </div>

      </div>
    </div>
  );
};

export default ReporteDeudaModal;
