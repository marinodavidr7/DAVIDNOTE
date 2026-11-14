import React from 'react';
import { X, ShoppingBag, ArrowDownLeft, Calendar, Clock, User, UserCheck, MessageSquare, Hash, Download, FileText, Wrench, Receipt } from 'lucide-react';
import { Movimiento, extraerReciboDeMovimiento } from '../types';
import { formatoMoneda } from '../utils/paymentCycle';
import { generarReciboPDF } from '../utils/pdfGenerator';
import { WhatsAppIcon } from './WhatsAppButton';
import { store } from '../services/storeService';
import { normalizarTelefonoWhatsApp } from '../utils/whatsapp';

interface ReceiptModalProps {
  movimiento: Movimiento | null;
  onClose: () => void;
  onOpenEdit?: (mov: Movimiento) => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({ movimiento, onClose, onOpenEdit }) => {
  if (!movimiento) return null;

  const esFiado = movimiento.tipo === 'Fiado';
  const reciboPos = extraerReciboDeMovimiento(movimiento);
  const datosColmado = store.getDatosColmado();

  const handleDescargarPDF = () => {
    generarReciboPDF(movimiento);
  };

  const handleCompartirWhatsApp = () => {
    const lineasProductos =
      reciboPos.items.length > 0
        ? `\n🛒 *Artículos comprados:*\n` +
          reciboPos.items
            .map(
              it =>
                `  • ${it.cantidad}x ${it.nombre}${
                  it.precio_unitario > 0 ? ` (${formatoMoneda(it.cantidad * it.precio_unitario)})` : ''
                }`
            )
            .join('\n') +
          '\n'
        : movimiento.observaciones
        ? `📝 *Detalle:* ${movimiento.observaciones}\n`
        : '';

    const texto =
      `🧾 *Recibo de ${esFiado ? (movimiento.pagado ? 'Compra (Pagado)' : 'Compra / Fiado') : 'Abono'}*\n` +
      `*${datosColmado.nombre || 'Súper Colmado DAVID'}* 🏪\n\n` +
      (reciboPos.ticketNumero ? `🎫 *Ticket:* #${reciboPos.ticketNumero}\n` : '') +
      (reciboPos.metodoPago ? `💳 *Método de Pago:* ${reciboPos.metodoPago}\n` : '') +
      (movimiento.nombreCliente ? `👤 *Cliente:* ${movimiento.nombreCliente}\n` : '') +
      `📅 *Fecha:* ${movimiento.fechaLarga || movimiento.fechaTexto}\n` +
      `⏰ *Hora:* ${movimiento.hora || '—'}\n` +
      (movimiento.autorizadoNombre && movimiento.autorizadoNombre !== '-'
        ? `🤝 *Retirado por:* ${movimiento.autorizadoNombre}\n`
        : '') +
      lineasProductos +
      `\n💰 *TOTAL:* ${formatoMoneda(movimiento.monto)}\n` +
      `#️⃣ *ID Operación:* #${movimiento.idMov}\n\n` +
      `¡Gracias por su preferencia!`;

    const cliente = store.getClientesRaw().find(c => c.id === movimiento.idCliente);
    const telNorm = normalizarTelefonoWhatsApp(cliente?.telefono);
    const url = telNorm
      ? `https://api.whatsapp.com/send?phone=${telNorm}&text=${encodeURIComponent(texto)}`
      : `https://api.whatsapp.com/send?text=${encodeURIComponent(texto)}`;

    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      try {
        if (link.parentNode) link.parentNode.removeChild(link);
      } catch {}
    }, 200);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-black/60 backdrop-blur-xs p-0 lg:p-4">
      <div className="w-full max-w-md bg-white rounded-t-3xl lg:rounded-3xl shadow-2xl overflow-hidden animate-in slide-in-from-bottom lg:zoom-in-95 duration-200 max-h-[92vh] flex flex-col">
        {/* Header */}
        <div
          className={`p-5 text-center text-white relative ${
            !esFiado
              ? 'bg-gradient-to-r from-emerald-600 to-teal-700'
              : movimiento.pagado
              ? 'bg-gradient-to-r from-blue-600 to-indigo-700'
              : 'bg-gradient-to-r from-red-600 to-rose-700'
          }`}
        >
          <button
            onClick={onClose}
            className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center mx-auto mb-2">
            {esFiado ? <Receipt className="w-6 h-6" /> : <ArrowDownLeft className="w-6 h-6" />}
          </div>
          <div className="text-[11px] font-black uppercase tracking-widest text-white/90">
            {esFiado
              ? reciboPos.esVentaPos
                ? `RECIBO DE COMPRA ${reciboPos.ticketNumero ? `· #${reciboPos.ticketNumero}` : ''}`
                : 'COMPROBANTE DE FIADO'
              : 'RECIBO DE ABONO'}
          </div>
          <div className="text-2xl sm:text-3xl font-black mt-0.5 tracking-tight whitespace-nowrap tabular-nums">
            {formatoMoneda(movimiento.monto)}
          </div>
          {reciboPos.metodoPago && (
            <div className="mt-1.5 inline-flex items-center gap-1.5 bg-white/20 px-3 py-0.5 rounded-full text-[11px] font-bold">
              <span>Método: {reciboPos.metodoPago}</span>
              <span>·</span>
              <span>{movimiento.pagado ? 'Pagado' : 'A Crédito (Fiado)'}</span>
            </div>
          )}
        </div>

        {/* Receipt Details */}
        <div className="p-5 space-y-3.5 overflow-y-auto flex-1">
          {/* Datos de Cabecera del Ticket */}
          <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3.5 space-y-2 text-xs">
            <div className="text-center border-b border-dashed border-slate-300 pb-2 mb-2">
              <div className="font-black text-slate-900 text-sm uppercase">{datosColmado.nombre || 'Súper Colmado'}</div>
              {datosColmado.direccion && <div className="text-[11px] text-slate-500">{datosColmado.direccion}</div>}
              {datosColmado.telefono && <div className="text-[11px] text-slate-500">Tel: {datosColmado.telefono}</div>}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center gap-1.5 text-slate-600">
                <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate font-semibold">{movimiento.fechaTexto || movimiento.fechaLarga || '—'}</span>
              </div>
              <div className="flex items-center justify-end gap-1.5 text-slate-600">
                <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="font-semibold">{movimiento.hora || '—'}</span>
              </div>
            </div>

            {movimiento.nombreCliente && (
              <div className="flex items-center justify-between pt-1 border-t border-slate-200/60">
                <span className="text-slate-500 flex items-center gap-1">
                  <User className="w-3.5 h-3.5 text-slate-400" />
                  Cliente:
                </span>
                <span className="font-bold text-slate-800">{movimiento.nombreCliente}</span>
              </div>
            )}

            {esFiado && movimiento.autorizadoNombre && movimiento.autorizadoNombre !== '-' && (
              <div className="flex items-center justify-between">
                <span className="text-slate-500 flex items-center gap-1">
                  <UserCheck className="w-3.5 h-3.5 text-slate-400" />
                  Comprado por:
                </span>
                <span className="font-bold text-slate-800">
                  {movimiento.autorizadoNombre}
                  {movimiento.autorizadoParentesco && movimiento.autorizadoParentesco !== '-' && (
                    <span className="text-[11px] text-slate-500 font-normal ml-1">({movimiento.autorizadoParentesco})</span>
                  )}
                </span>
              </div>
            )}

            <div className="flex items-center justify-between">
              <span className="text-slate-500 flex items-center gap-1">
                <FileText className="w-3.5 h-3.5 text-slate-400" />
                Comprobante:
              </span>
              <span className="font-mono font-bold text-slate-800">
                #{movimiento.idMov}
                {reciboPos.ticketNumero ? ` · Ticket ${reciboPos.ticketNumero}` : ''}
              </span>
            </div>
          </div>

          {/* DESGLOSE DE PRODUCTOS COMPRADOS (RECIBO POS) */}
          {reciboPos.items.length > 0 ? (
            <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-2xs">
              <div className="bg-slate-900 text-white px-3.5 py-2 flex items-center justify-between text-[11px] font-black uppercase tracking-wider">
                <span className="flex items-center gap-1.5">
                  <ShoppingBag className="w-3.5 h-3.5 text-amber-400" />
                  Detalle de lo que compró
                </span>
                <span>{reciboPos.items.reduce((acc, i) => acc + i.cantidad, 0)} art.</span>
              </div>

              <div className="divide-y divide-slate-100">
                <div className="grid grid-cols-12 px-3.5 py-1.5 bg-slate-100 text-[10px] font-extrabold text-slate-500 uppercase">
                  <div className="col-span-2">Cant.</div>
                  <div className="col-span-6">Producto</div>
                  <div className="col-span-4 text-right">Importe</div>
                </div>

                {reciboPos.items.map((item, idx) => {
                  const totalLinea = item.cantidad * item.precio_unitario;
                  return (
                    <div key={idx} className="grid grid-cols-12 items-center px-3.5 py-2.5 text-xs">
                      <div className="col-span-2 font-black text-blue-700">{item.cantidad}x</div>
                      <div className="col-span-6 pr-2">
                        <div className="font-bold text-slate-800 leading-snug">{item.nombre}</div>
                        {item.precio_unitario > 0 && (
                          <div className="text-[10px] text-slate-400">{formatoMoneda(item.precio_unitario)} c/u</div>
                        )}
                      </div>
                      <div className="col-span-4 text-right font-black text-slate-900 tabular-nums">
                        {totalLinea > 0 ? formatoMoneda(totalLinea) : '—'}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Subtotales, ITBIS, Descuento y Total del Recibo */}
              <div className="bg-slate-50 px-3.5 py-3 border-t border-dashed border-slate-300 space-y-1 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal:</span>
                  <span className="font-semibold tabular-nums">{formatoMoneda(reciboPos.subtotal)}</span>
                </div>
                {reciboPos.descuento > 0 && (
                  <div className="flex justify-between text-amber-700">
                    <span>Descuento:</span>
                    <span className="font-bold tabular-nums">-{formatoMoneda(reciboPos.descuento)}</span>
                  </div>
                )}
                {reciboPos.impuesto > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>ITBIS:</span>
                    <span className="font-semibold tabular-nums">{formatoMoneda(reciboPos.impuesto)}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-black text-slate-900 pt-1.5 border-t border-slate-200">
                  <span>TOTAL COMPRA:</span>
                  <span className="text-emerald-700 tabular-nums">{formatoMoneda(movimiento.monto)}</span>
                </div>
                {reciboPos.montoRecibido !== undefined && reciboPos.montoRecibido > 0 && reciboPos.metodoPago === 'Efectivo' && (
                  <div className="pt-1 text-[11px] text-slate-500 flex justify-between">
                    <span>Recibido: {formatoMoneda(reciboPos.montoRecibido)}</span>
                    <span>Cambio: {formatoMoneda(reciboPos.cambio || 0)}</span>
                  </div>
                )}
              </div>
            </div>
          ) : (
            movimiento.observaciones && (
              <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
                <div className="w-9 h-9 rounded-xl bg-white text-slate-600 flex items-center justify-center shrink-0 shadow-2xs">
                  <MessageSquare className="w-4 h-4" />
                </div>
                <div className="flex-1">
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Detalle de la Compra / Nota</div>
                  <div className="text-sm font-semibold text-slate-800 leading-relaxed mt-0.5">{movimiento.observaciones}</div>
                </div>
              </div>
            )
          )}

          {/* Estado del Fiado / Abono */}
          <div className="flex items-start gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
            <div className="w-9 h-9 rounded-xl bg-white text-slate-600 flex items-center justify-center shrink-0 shadow-2xs">
              <Hash className="w-4 h-4" />
            </div>
            <div className="flex-1">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Estado de la Operación</div>
              <div className="text-sm font-semibold mt-0.5">
                {esFiado ? (
                  movimiento.pagado ? (
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-extrabold bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-md text-xs">
                      ✓ Compra Pagada Completamente {reciboPos.metodoPago ? `(${reciboPos.metodoPago})` : ''}
                    </span>
                  ) : (movimiento.montoPagado || 0) > 0 ? (
                    <div className="space-y-1">
                      <span className="inline-flex items-center gap-1 text-amber-800 font-extrabold bg-amber-50 border border-amber-300 px-2 py-0.5 rounded-md text-xs">
                        ⚡ Pago Parcial
                      </span>
                      <div className="text-xs text-slate-600">
                        Abonado: <span className="font-bold text-emerald-700">{formatoMoneda(movimiento.montoPagado || 0)}</span> · Pendiente: <span className="font-bold text-amber-800">{formatoMoneda(movimiento.saldoPendiente || 0)}</span>
                      </div>
                    </div>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-amber-700 font-extrabold bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-md text-xs">
                      Pendiente de Cobro (En Cuenta / Fiado)
                    </span>
                  )
                ) : (
                  <div className="text-xs text-slate-700">
                    <span className="text-emerald-700 font-bold">Abono Aplicado a la Cuenta</span>
                    {movimiento.fiadosPagadosIds && movimiento.fiadosPagadosIds.length > 0 && (
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Fiados afectados: #{movimiento.fiadosPagadosIds.join(', #')}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-100 bg-slate-50 flex flex-col gap-2">
          {store.canAdminManageRecords() && onOpenEdit && (
            <button
              onClick={() => onOpenEdit(movimiento)}
              className={`w-full py-3 bg-gradient-to-r ${
                store.isDeveloperSession()
                  ? 'from-purple-700 to-indigo-700 hover:from-purple-800 hover:to-indigo-800 shadow-purple-900/20'
                  : 'from-blue-600 to-indigo-700 hover:from-blue-700 hover:to-indigo-800 shadow-blue-900/20'
              } active:scale-98 text-white font-black rounded-2xl text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md transition cursor-pointer`}
              title={
                store.isDeveloperSession()
                  ? 'Modificar valores, fecha/hora o estado del movimiento sin dejar rastros (Exclusivo Super Dev)'
                  : 'Editar valores o eliminar movimiento (queda registrado en Auditoría)'
              }
            >
              <Wrench className={`w-4 h-4 ${store.isDeveloperSession() ? 'text-purple-200' : 'text-blue-200'}`} />
              <span>
                {store.isDeveloperSession()
                  ? 'Modificar / Cambiar Estado (Super Dev)'
                  : 'Editar o Eliminar Movimiento (Admin)'}
              </span>
            </button>
          )}

          <div className="flex flex-wrap gap-2 w-full">
            <button
              onClick={handleCompartirWhatsApp}
              className="flex-1 min-w-[130px] py-3.5 bg-[#25D366] hover:bg-[#20ba5a] active:scale-98 text-white font-bold rounded-2xl text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md shadow-emerald-600/25 transition cursor-pointer"
              title="Compartir Recibo por WhatsApp"
            >
              <WhatsAppIcon className="w-4 h-4" />
              <span>Enviar WhatsApp</span>
            </button>
            <button
              onClick={handleDescargarPDF}
              className="flex-1 min-w-[110px] py-3.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-2xl text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md transition active:scale-98 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Recibo PDF</span>
            </button>
            <button
              onClick={onClose}
              className="px-4 py-3.5 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold rounded-2xl text-xs sm:text-sm transition cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
