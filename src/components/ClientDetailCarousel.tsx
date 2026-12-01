import React, { useState, useMemo } from 'react';
import {
  Phone,
  Edit2,
  Trash2,
  QrCode,
  Wifi,
  Key,
  ShieldAlert,
  CreditCard,
  ChevronRight,
  Download,
  FileText,
  BarChart2,
  ArrowDownLeft,
  ArrowUp,
  ArrowDown,
  List,
  Table as TableIcon,
  Plus,
  UserCheck
} from 'lucide-react';
import { ClienteCalculado, DatosColmado, Autorizado, Movimiento, esFiadoReal } from '../types';
import { formatoMoneda, obtenerFechaLocalIso } from '../utils/paymentCycle';
import { WhatsAppIcon } from './WhatsAppButton';
import { ClientVipCard } from './ClientVipCard';

interface ClientDetailCarouselProps {
  client: ClienteCalculado;
  datosColmado: DatosColmado;
  autorizados: Autorizado[];
  movimientos: Movimiento[];
  onOpenEditLimit: () => void;
  onOpenEditPaymentDays: () => void;
  onOpenWhatsApp: () => void;
  onOpenQrModal: () => void;
  onOpenNfcModal: () => void;
  onOpenAddAuthorized: () => void;
  onEditAuthorized: (a: Autorizado) => void;
  onDeleteAuthorized: (a: Autorizado) => void;
  onResetPin: () => void;
  onToggleBlock: () => void;
  onDownloadVipCard: () => void;
  onDownloadFullHistoryPdf: () => void;
  onDownloadQuincenaPdf: () => void;
  diaHoyNumero: number;
  onSelectMovimiento?: (m: Movimiento) => void;
}

export const ClientDetailCarousel: React.FC<ClientDetailCarouselProps> = ({
  client,
  datosColmado,
  autorizados,
  movimientos,
  onOpenEditLimit,
  onOpenEditPaymentDays,
  onOpenWhatsApp,
  onOpenQrModal,
  onOpenNfcModal,
  onOpenAddAuthorized,
  onEditAuthorized,
  onDeleteAuthorized,
  onResetPin,
  onToggleBlock,
  onDownloadVipCard,
  onDownloadFullHistoryPdf,
  onDownloadQuincenaPdf,
  onSelectMovimiento
}) => {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');

  const porcentajeUso = client.limite > 0 ? Math.min(100, Math.round((client.saldo / client.limite) * 100)) : 0;

  // Movimientos ordenados cronológicamente
  const movimientosOrdenados = useMemo(() => {
    return [...movimientos].sort(
      (a, b) => new Date(b.fechaHora).getTime() - new Date(a.fechaHora).getTime() || b.idMov - a.idMov
    );
  }, [movimientos]);

  // Cálculos para la Hoja de Cálculo
  const { totalFiados, totalAbonos } = useMemo(() => {
    let fiados = 0;
    let abonos = 0;
    movimientosOrdenados.forEach(m => {
      if (esFiadoReal(m)) fiados += m.monto;
      else if (m.tipo === 'Abono') abonos += m.monto;
    });
    return { totalFiados: fiados, totalAbonos: abonos };
  }, [movimientosOrdenados]);

  return (
    <div className="w-full">
      {/* --- TABS NAVIGATION (Fiel a detalle_clientes.html) --- */}
      <nav className="flex bg-white p-1.5 sm:p-2 gap-1.5 sm:gap-2 border border-slate-200/80 mb-4 rounded-2xl shadow-xs overflow-x-auto">
        <button
          type="button"
          onClick={() => setCurrentSlide(0)}
          className={`flex-1 min-w-0 py-2 sm:py-2.5 px-2 border rounded-xl text-xs sm:text-[13px] font-bold cursor-pointer flex items-center justify-center gap-1.5 sm:gap-2 transition-all whitespace-nowrap ${
            currentSlide === 0
              ? 'bg-[#f0f3ff] border-[#f0f3ff] text-[#1b4ff2] shadow-2xs'
              : 'bg-white border-[#e0e0e0] text-slate-600 hover:bg-slate-50'
          }`}
        >
          <BarChart2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
          <span className="whitespace-nowrap">Finanzas</span>
        </button>

        <button
          type="button"
          onClick={() => setCurrentSlide(1)}
          className={`flex-1 min-w-0 py-2 sm:py-2.5 px-2 border rounded-xl text-xs sm:text-[13px] font-bold cursor-pointer flex items-center justify-center gap-1.5 sm:gap-2 transition-all whitespace-nowrap ${
            currentSlide === 1
              ? 'bg-[#f0f3ff] border-[#f0f3ff] text-[#1b4ff2] shadow-2xs'
              : 'bg-white border-[#e0e0e0] text-slate-600 hover:bg-slate-50'
          }`}
        >
          <CreditCard className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
          <span className="whitespace-nowrap">Tarjeta</span>
        </button>

        <button
          type="button"
          onClick={() => setCurrentSlide(2)}
          className={`flex-1 min-w-0 py-2 sm:py-2.5 px-2 border rounded-xl text-xs sm:text-[13px] font-bold cursor-pointer flex items-center justify-center gap-1.5 sm:gap-2 transition-all whitespace-nowrap ${
            currentSlide === 2
              ? 'bg-[#f0f3ff] border-[#f0f3ff] text-[#1b4ff2] shadow-2xs'
              : 'bg-white border-[#e0e0e0] text-slate-600 hover:bg-slate-50'
          }`}
        >
          <UserCheck className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
          <span className="whitespace-nowrap">Autorizados</span>
        </button>
      </nav>

      {/* Contenedor de contenido de pestañas (navegación por tabs) */}
      <div className="w-full">
        {/* ========================================================= */}
        {/* TAB 1: FINANZAS                                           */}
        {/* ========================================================= */}
        {currentSlide === 0 && (
          <div className="space-y-3.5 animate-in fade-in duration-200">
            {/* Info Cliente */}
            <div className="bg-white rounded-2xl p-4 shadow-[0_2px_8px_rgba(0,0,0,0.03)] border border-slate-100/80">
              <div className="flex items-center gap-3.5">
                <div className="w-[55px] h-[55px] bg-[#1b4ff2] text-white rounded-[14px] flex items-center justify-center text-2xl font-bold shrink-0 shadow-sm">
                  {client.nombre.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="text-base font-semibold text-[#333] mb-1 truncate leading-tight">
                    {client.nombre}
                  </h2>
                  <p className="text-[13px] text-[#777] flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5" />
                    <span>{client.telefono}</span>
                  </p>
                  <span
                    className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded-[10px] mt-1.5 ${
                      client.saldo > 0 ? 'bg-[#ffebee] text-[#e53935]' : 'bg-[#e8f5e9] text-[#00c853]'
                    }`}
                  >
                    {client.saldo > 0 ? 'Con Deuda' : 'Al Día'}
                  </span>
                </div>
              </div>
            </div>

            {/* Cuentas / Tarjetas del cliente */}
            {client.cuentas && client.cuentas.length > 1 && (
              <div className="bg-white rounded-2xl p-4 shadow-[0_2px_8px_rgba(0,0,0,0.03)] border border-slate-100/80">
                <div className="flex items-center gap-2 mb-2.5">
                  <CreditCard className="w-4 h-4 text-[#1b4ff2]" />
                  <span className="text-xs text-[#777] font-semibold uppercase">Cuentas / Tarjetas</span>
                </div>
                <div className="space-y-1.5">
                  {client.cuentas.map(cu => (
                    <div key={cu.numeroCuenta} className="flex justify-between items-center gap-2">
                      <span className="font-mono text-[13px] text-[#333]">{cu.numeroCuenta}</span>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                          cu.activa ? 'bg-[#e8f5e9] text-[#2e7d32]' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {cu.tipo}
                        {cu.activa ? '' : ' · inactiva'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Banner WhatsApp */}
            <div
              onClick={onOpenWhatsApp}
              className="flex justify-between items-center bg-[#e8f5e9] hover:bg-[#dff5e1] border border-[#c8e6c9] p-3 rounded-xl cursor-pointer active:scale-98 transition shadow-2xs"
            >
              <div className="flex items-center gap-2.5">
                <div className="bg-[#25d366] text-white w-[35px] h-[35px] rounded-full flex justify-center items-center text-lg shrink-0 shadow-2xs">
                  <WhatsAppIcon className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-[13px] font-semibold text-[#333] leading-tight">Recordatorio por WhatsApp</h4>
                  <p className="text-[11px] text-[#777]">Ver mensaje y enviar cobro</p>
                </div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenWhatsApp();
                }}
                className="bg-[#e8f5e9] hover:bg-[#d8edd9] text-[#2e7d32] border-none py-1.5 px-3 rounded-full text-xs font-semibold cursor-pointer flex items-center gap-1 shrink-0 transition"
              >
                <span>Abrir</span>
                <ChevronRight className="w-3 h-3" />
              </button>
            </div>

            {/* Resumen Financiero */}
            <div className="bg-white rounded-2xl p-4 shadow-[0_2px_8px_rgba(0,0,0,0.03)] border border-slate-100/80">
              <div className="flex justify-between items-center py-3 border-b border-[#e0e0e0]">
                <span className="text-xs text-[#777] font-semibold uppercase">Deuda Pendiente</span>
                <span className="text-sm font-bold text-[#e53935]">{formatoMoneda(client.saldo)}</span>
              </div>

              <div className="flex justify-between items-center py-3 border-b border-[#e0e0e0]">
                <span className="text-xs text-[#777] font-semibold uppercase">Límite de Fiado</span>
                <button
                  type="button"
                  onClick={onOpenEditLimit}
                  className="text-sm font-bold text-[#1b4ff2] flex items-center gap-1.5 cursor-pointer hover:underline"
                >
                  <span>{formatoMoneda(client.limite)}</span>
                  <Edit2 className="w-3 h-3 text-[#999]" />
                </button>
              </div>

              <div className="flex justify-between items-center py-3 border-b border-[#e0e0e0]">
                <span className="text-xs text-[#777] font-semibold uppercase">Días de Pago</span>
                <button
                  type="button"
                  onClick={onOpenEditPaymentDays}
                  className="text-sm font-bold text-[#1b4ff2] flex items-center gap-1.5 cursor-pointer hover:underline"
                >
                  <span>{client.diasPago}</span>
                  <Edit2 className="w-3 h-3 text-[#999]" />
                </button>
              </div>

              <div className="flex justify-between items-center py-3">
                <span className="text-xs text-[#777] font-semibold uppercase">Estado de Pago</span>
                <span className="text-sm font-bold text-[#00c853]">
                  {client.saldo <= 0 ? 'Al día' : client.estadoPago === 'pendiente' ? 'Pendiente' : 'Al día'}
                </span>
              </div>

              {/* Barra de progreso */}
              <div className="mt-2.5">
                <div className="flex justify-between text-[11px] text-[#777] mb-1">
                  <span>Uso de crédito</span>
                  <span>{porcentajeUso}%</span>
                </div>
                <div className="h-2 bg-[#e0e0e0] rounded-sm overflow-hidden">
                  <div
                    className={`h-full rounded-sm transition-all duration-300 ${
                      client.alLimite ? 'bg-[#e53935]' : 'bg-[#00c853]'
                    }`}
                    style={{ width: `${porcentajeUso}%` }}
                  />
                </div>
                <div className="text-[11px] text-[#777] mt-1.5">
                  Disponible: {formatoMoneda(client.disponible)}
                </div>
              </div>
            </div>

            {/* Botones de Acción */}
            <div className="flex gap-2.5">
              <a
                href={`tel:${client.telefono}`}
                className="flex-1 p-3 rounded-xl bg-[#1b4ff2] hover:bg-blue-700 text-white font-semibold text-sm flex justify-center items-center gap-2 cursor-pointer transition active:scale-98 shadow-xs"
              >
                <Phone className="w-4 h-4" />
                <span>Llamar</span>
              </a>
              <button
                type="button"
                onClick={onOpenWhatsApp}
                className="flex-1 p-3 rounded-xl bg-[#00c853] hover:bg-emerald-600 text-white font-semibold text-sm flex justify-center items-center gap-2 cursor-pointer transition active:scale-98 shadow-xs"
              >
                <WhatsAppIcon className="w-4 h-4" />
                <span>WhatsApp</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onDownloadFullHistoryPdf}
              className="w-full p-3.5 rounded-xl bg-[#3f51b5] hover:bg-indigo-700 text-white font-semibold text-sm flex justify-center items-center gap-2 cursor-pointer transition active:scale-98 shadow-xs"
            >
              <FileText className="w-4 h-4" />
              <span>Historial Detallado (PDF)</span>
            </button>

            <button
              type="button"
              onClick={onDownloadQuincenaPdf}
              className="w-full p-3.5 rounded-xl bg-[#f57c00] hover:bg-orange-600 text-white font-semibold text-sm flex justify-center items-center gap-2 cursor-pointer transition active:scale-98 shadow-xs"
            >
              <FileText className="w-4 h-4" />
              <span>Gastos Quincena (PDF)</span>
            </button>

            {/* --- MOVIMIENTOS DEL CLIENTE (CON TOGGLE) --- */}
            <div className="bg-white rounded-2xl p-4 shadow-[0_2px_8px_rgba(0,0,0,0.03)] border border-slate-100/80">
              {/* Botones para alternar vista */}
              <div className="flex gap-2.5 mb-3.5">
                <button
                  type="button"
                  onClick={() => setViewMode('cards')}
                  className={`flex-1 p-2.5 rounded-lg border-none font-semibold text-[13px] flex justify-center items-center gap-1.5 cursor-pointer transition-all ${
                    viewMode === 'cards'
                      ? 'bg-[#00c853] text-white shadow-xs'
                      : 'bg-[#f0f0f0] text-[#777] hover:bg-slate-200'
                  }`}
                >
                  <List className="w-4 h-4" />
                  <span>Tarjetas</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('table')}
                  className={`flex-1 p-2.5 rounded-lg border-none font-semibold text-[13px] flex justify-center items-center gap-1.5 cursor-pointer transition-all ${
                    viewMode === 'table'
                      ? 'bg-[#00c853] text-white shadow-xs'
                      : 'bg-[#f0f0f0] text-[#777] hover:bg-slate-200'
                  }`}
                >
                  <TableIcon className="w-4 h-4" />
                  <span>Hoja de Cálculo</span>
                </button>
              </div>

              {/* VISTA 1: TARJETAS (Lista interactiva de transacciones) */}
              {viewMode === 'cards' && (
                <div className="divide-y divide-[#f0f0f0]">
                  {movimientosOrdenados.length === 0 ? (
                    <div className="py-8 text-center text-[#999] text-xs">
                      No hay movimientos registrados para este cliente.
                    </div>
                  ) : (
                    movimientosOrdenados.map(m => {
                      const esFiado = m.tipo === 'Fiado';
                      const esPendienteQuincena =
                        esFiado &&
                        /^(?:pendiente de la quincena anterior|saldo pendiente tras abono)/i.test(
                          (m.observaciones || '').trim()
                        );
                      return (
                        <div
                          key={m.idMov}
                          onClick={() => onSelectMovimiento && onSelectMovimiento(m)}
                          className="flex justify-between items-center py-3.5 cursor-pointer hover:bg-slate-50/80 transition-colors -mx-2 px-2 rounded-xl"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={`w-[42px] h-[42px] rounded-xl flex justify-center items-center text-lg shrink-0 ${
                                esFiado ? 'bg-[#ffebee] text-[#e53935]' : 'bg-[#e8f5e9] text-[#00c853]'
                              }`}
                            >
                              {esFiado ? <FileText className="w-5 h-5" /> : <ArrowDownLeft className="w-5 h-5" />}
                            </div>
                            <div className="min-w-0">
                              <h4 className="text-sm font-semibold text-[#333] mb-0.5 truncate">
                                {esPendienteQuincena
                                  ? 'Pendiente de la quincena anterior'
                                  : `${m.tipo}${m.autorizadoNombre ? ` - ${m.autorizadoNombre}` : ''}`}
                              </h4>
                              <p className="text-[11px] text-[#999]">
                                {m.fechaTexto || obtenerFechaLocalIso(m.fechaHora)} • {m.hora || ''}
                              </p>
                            </div>
                          </div>
                          <div
                            className={`text-sm font-bold whitespace-nowrap ml-2 tabular-nums ${
                              esFiado ? 'text-[#e53935]' : 'text-[#00c853]'
                            }`}
                          >
                            {esFiado ? `-RD$ ${m.monto.toLocaleString('es-DO', { minimumFractionDigits: 2 })}` : `+RD$ ${m.monto.toLocaleString('es-DO', { minimumFractionDigits: 2 })}`}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {/* VISTA 2: HOJA DE CÁLCULO (Tabla horizontal) */}
              {viewMode === 'table' && (
                <div className="w-full overflow-x-auto border border-[#e0e0e0] rounded-xl bg-white">
                  <table className="w-full min-w-[650px] border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#f8f9fa] border-b border-[#e0e0e0] text-[#777] font-semibold text-[11px] uppercase">
                        <th className="p-2.5 text-left border-r border-[#e0e0e0] whitespace-nowrap">FECHA</th>
                        <th className="p-2.5 text-left border-r border-[#e0e0e0] whitespace-nowrap">HORA</th>
                        <th className="p-2.5 text-left border-r border-[#e0e0e0] whitespace-nowrap">TIPO</th>
                        <th className="p-2.5 text-left border-r border-[#e0e0e0] whitespace-nowrap">MONTO</th>
                        <th className="p-2.5 text-left border-r border-[#e0e0e0] whitespace-nowrap">RETIRADO POR</th>
                        <th className="p-2.5 text-left border-r border-[#e0e0e0]">DETALLE / OBS</th>
                        <th className="p-2.5 text-left">ESTADO</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e0e0e0]">
                      {movimientosOrdenados.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="p-6 text-center text-[#999]">
                            No hay movimientos registrados.
                          </td>
                        </tr>
                      ) : (
                        movimientosOrdenados.map(m => {
                          const esFiado = m.tipo === 'Fiado';
                          const esPendienteQuincena =
                            esFiado &&
                            /^(?:pendiente de la quincena anterior|saldo pendiente tras abono)/i.test(
                              (m.observaciones || '').trim()
                            );
                          return (
                            <tr
                              key={m.idMov}
                              onClick={() => onSelectMovimiento && onSelectMovimiento(m)}
                              className="hover:bg-slate-50 cursor-pointer"
                            >
                              <td className="p-2.5 border-r border-[#e0e0e0] text-[#333] whitespace-nowrap">
                                {m.fechaTexto || obtenerFechaLocalIso(m.fechaHora)}
                              </td>
                              <td className="p-2.5 border-r border-[#e0e0e0] text-[#333] whitespace-nowrap">
                                {m.hora || '—'}
                              </td>
                              <td className="p-2.5 border-r border-[#e0e0e0] whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-bold ${
                                    esFiado ? 'bg-[#ffebee] text-[#d32f2f]' : 'bg-[#e8f5e9] text-[#2e7d32]'
                                  }`}
                                >
                                  {esFiado ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />}
                                  <span>{esPendienteQuincena ? 'PENDIENTE ANTERIOR' : m.tipo.toUpperCase()}</span>
                                </span>
                              </td>
                              <td
                                className={`p-2.5 border-r border-[#e0e0e0] font-bold whitespace-nowrap tabular-nums ${
                                  esFiado ? 'text-[#d32f2f]' : 'text-[#2e7d32]'
                                }`}
                              >
                                {esFiado ? `-RD$ ${m.monto.toLocaleString('es-DO', { minimumFractionDigits: 2 })}` : `+RD$ ${m.monto.toLocaleString('es-DO', { minimumFractionDigits: 2 })}`}
                              </td>
                              <td className="p-2.5 border-r border-[#e0e0e0] text-[#333] whitespace-nowrap">
                                {esPendienteQuincena ? 'Saldo anterior' : (m.autorizadoNombre || 'Titular')}
                              </td>
                              <td className="p-2.5 border-r border-[#e0e0e0] text-[#333]">
                                {m.observaciones || '—'}
                              </td>
                              <td className="p-2.5 whitespace-nowrap">
                                <span
                                  className={`inline-block px-2 py-1 rounded-full text-[10px] font-bold uppercase ${
                                    esFiado
                                      ? m.pagado
                                        ? 'bg-[#e8f5e9] text-[#2e7d32] border border-[#c8e6c9]'
                                        : 'bg-[#fff8e1] text-[#f57f17] border border-[#ffecb3]'
                                      : 'bg-[#f5f5f5] text-[#616161] border border-[#e0e0e0]'
                                  }`}
                                >
                                  {esFiado ? (m.pagado ? 'PAGADO' : 'PENDIENTE') : 'APLICADO'}
                                </span>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                    <tfoot className="bg-[#f1f5f9] border-t-2 border-[#e0e0e0]">
                      <tr>
                        <td colSpan={3} className="p-3 text-right font-bold text-[#475569] uppercase text-[11px]">
                          TOTALES CALCULADOS:
                        </td>
                        <td colSpan={2} className="p-3">
                          <div className="flex flex-col gap-0.5">
                            <span className="text-[#d32f2f] font-semibold text-[11px]">
                              Fiados: {formatoMoneda(totalFiados)}
                            </span>
                            <span className="text-[#2e7d32] font-semibold text-[11px]">
                              Abonos: {formatoMoneda(totalAbonos)}
                            </span>
                          </div>
                        </td>
                        <td className="p-3 font-bold text-[#333] text-[11px]">
                          Registros: <span className="text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded font-extrabold">{movimientosOrdenados.filter(m => m.tipo === 'Fiado' && !m.pagado).length}</span> <span className="text-slate-500 font-medium">pendientes</span>
                        </td>
                        <td className="p-3 font-bold text-[#d32f2f] text-[11px]">
                          Balance: {formatoMoneda(client.saldo)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 2: TARJETA                                            */}
        {/* ========================================================= */}
        {currentSlide === 1 && (
          <div className="space-y-4 animate-in fade-in duration-200">
            {/* Misma tarjeta VIP que el portal del cliente */}
            <div className="mx-auto w-full max-w-md">
              <ClientVipCard cliente={client} datosColmado={datosColmado} />
            </div>

            <button
              type="button"
              onClick={onDownloadVipCard}
              className="w-full p-3 rounded-xl bg-white hover:bg-[#f5f7ff] text-[#1b4ff2] border border-[#dbe4ff] font-semibold text-sm flex justify-center items-center gap-2 cursor-pointer transition active:scale-98"
            >
              <Download className="w-4 h-4" />
              <span>Descargar tarjeta</span>
            </button>

            {/* Accesos QR y NFC */}
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={onOpenQrModal}
                className="flex-1 p-3 rounded-xl bg-[#003b95] hover:bg-blue-900 text-white font-semibold text-sm flex justify-center items-center gap-2 cursor-pointer transition active:scale-98 shadow-xs"
              >
                <QrCode className="w-4 h-4" />
                <span>Código QR</span>
              </button>

              <button
                type="button"
                onClick={onOpenNfcModal}
                className="flex-1 p-3 rounded-xl bg-[#003b95] hover:bg-blue-900 text-white font-semibold text-sm flex justify-center items-center gap-2 cursor-pointer transition active:scale-98 shadow-xs"
              >
                <Wifi className="w-4 h-4" />
                <span>Tag NFC</span>
              </button>
            </div>

            {/* Generar nuevo PIN */}
            <button
              type="button"
              onClick={onResetPin}
              className="w-full p-3.5 rounded-xl bg-[#e8eaf6] hover:bg-[#d9dcf1] text-[#1b4ff2] font-semibold text-sm flex justify-center items-center gap-2 cursor-pointer transition active:scale-98"
            >
              <Key className="w-4 h-4" />
              <span>Generar nuevo PIN</span>
            </button>

            {/* Bloquear / Desbloquear Cuenta */}
            <button
              type="button"
              onClick={onToggleBlock}
              className={`w-full p-3.5 rounded-xl text-white font-semibold text-sm flex justify-center items-center gap-2 cursor-pointer transition active:scale-98 shadow-xs ${
                client.bloqueada ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-[#003b95] hover:bg-blue-900'
              }`}
            >
              <ShieldAlert className="w-4 h-4" />
              <span>{client.bloqueada ? 'Desbloquear Cuenta' : 'Bloquear Cuenta (Impedir Fiados)'}</span>
            </button>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 3: AUTORIZACIÓN                                       */}
        {/* ========================================================= */}
        {currentSlide === 2 && (
          <div className="space-y-3 animate-in fade-in duration-200">
            {/* Header de Autorizados */}
            <div className="flex justify-between items-center mb-3">
              <h3 className="text-base font-semibold text-[#333]">Personas Autorizadas</h3>
              <button
                type="button"
                onClick={onOpenAddAuthorized}
                className="bg-[#1b4ff2] hover:bg-blue-700 text-white border-none py-2 px-3.5 rounded-lg font-semibold text-xs cursor-pointer flex items-center gap-1 transition active:scale-95 shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Agregar</span>
              </button>
            </div>

            {/* Lista con Titular Fiel a detalle_clientes.html */}
            <div className="flex justify-between items-center bg-white p-3.5 rounded-xl mb-2.5 shadow-[0_2px_5px_rgba(0,0,0,0.02)] border border-[#e0e0e0]/70">
              <div>
                <h4 className="text-sm font-semibold text-[#333] mb-0.5">{client.nombre}</h4>
                <p className="text-xs text-[#777]">Titular</p>
              </div>
              <div className="flex items-center gap-3 text-[#777]">
                <button
                  type="button"
                  onClick={() => onEditAuthorized({
                    id: 0,
                    idCliente: client.id,
                    nombre: client.nombre,
                    parentesco: 'Titular'
                  })}
                  className="p-1 hover:text-[#1b4ff2] transition cursor-pointer"
                  title="Editar"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteAuthorized({
                    id: 0,
                    idCliente: client.id,
                    nombre: client.nombre,
                    parentesco: 'Titular'
                  })}
                  className="p-1 hover:text-[#e53935] transition cursor-pointer"
                  title="Eliminar"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Demás familiares autorizados */}
            {autorizados.map((a, idx) => (
              <div
                key={a.id || idx}
                className="flex justify-between items-center bg-white p-3.5 rounded-xl mb-2.5 shadow-[0_2px_5px_rgba(0,0,0,0.02)] border border-[#e0e0e0]/70"
              >
                <div>
                  <h4 className="text-sm font-semibold text-[#333] mb-0.5">{a.nombre}</h4>
                  <p className="text-xs text-[#777] capitalize">{a.parentesco}</p>
                </div>
                <div className="flex items-center gap-3 text-[#777]">
                  <button
                    type="button"
                    onClick={() => onEditAuthorized(a)}
                    className="p-1 hover:text-[#1b4ff2] transition cursor-pointer"
                    title="Editar"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteAuthorized(a)}
                    className="p-1 hover:text-[#e53935] transition cursor-pointer"
                    title="Eliminar"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
