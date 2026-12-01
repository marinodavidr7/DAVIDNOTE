import React from 'react';
import { X, ShoppingBag, ArrowDownLeft, Calendar, Clock, User, UserCheck, MessageSquare, Hash, Download, FileText, Wrench, Receipt } from 'lucide-react';
import { Movimiento, extraerReciboDeMovimiento } from '../types';
import { formatoMoneda } from '../utils/paymentCycle';
import { WhatsAppIcon } from './WhatsAppButton';
import { store } from '../services/storeService';
import { normalizarTelefonoWhatsApp } from '../utils/whatsapp';

interface ReceiptModalProps {
  movimiento: Movimiento | null;
  onClose: () => void;
  onOpenEdit?: (mov: Movimiento) => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({ movimiento, onClose, onOpenEdit }) => {
  React.useEffect(() => {
    if (!movimiento) return;
    const originalOverflow = document.body.style.overflow;
    const originalTouchAction = document.body.style.touchAction;
    document.body.style.overflow = 'hidden';
    document.body.style.touchAction = 'none';

    window.dispatchEvent(new CustomEvent('colmapp:receipt-modal-state', { detail: { open: true } }));

    return () => {
      document.body.style.overflow = originalOverflow;
      document.body.style.touchAction = originalTouchAction;
      window.dispatchEvent(new CustomEvent('colmapp:receipt-modal-state', { detail: { open: false } }));
    };
  }, [movimiento]);

  if (!movimiento) return null;

  const esFiado = movimiento.tipo === 'Fiado';
  const reciboPos = extraerReciboDeMovimiento(movimiento);
  const datosColmado = store.getDatosColmado();
  const nombreComercio = datosColmado.nombre?.trim() || 'Súper Colmado DAVID';
  const direccionComercio = datosColmado.direccion?.trim() || 'República Dominicana';
  const telefonoComercio = datosColmado.telefono?.trim() || datosColmado.whatsapp?.trim() || '';

  const handleDescargarPDF = async () => {
    const { generarReciboPDF } = await import('../utils/pdfGenerator');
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
    <div
      className="fixed inset-0 z-[100] flex items-end lg:items-center justify-center bg-black/60 backdrop-blur-xs p-0 lg:p-4 overscroll-contain"
      style={{ overscrollBehavior: 'contain' }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-md bg-white rounded-t-3xl lg:rounded-3xl shadow-2xl overflow-hidden animate-in slide-in-from-bottom lg:zoom-in-95 duration-200 max-h-[92vh] flex flex-col overscroll-contain"
        style={{ overscrollBehavior: 'contain' }}
      >
        {/* Header compacto ~110-120px */}
        <div
          className={`py-4 px-4 sm:px-5 text-white relative rounded-b-[20px] shrink-0 ${
            !esFiado
              ? 'bg-gradient-to-r from-emerald-600 to-teal-700'
              : movimiento.pagado
              ? 'bg-gradient-to-r from-blue-600 to-indigo-700'
              : 'bg-gradient-to-r from-red-600 to-rose-700'
          }`}
        >
          {/* Fila 1: Etiqueta + Ícono (32px) a la izquierda, Botón X (36px) a la derecha */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-white/20 backdrop-blur-xs flex items-center justify-center shrink-0">
                {esFiado ? <Receipt className="w-4 h-4 text-white" /> : <ArrowDownLeft className="w-4 h-4 text-white" />}
              </div>
              <span className="text-[12px] font-black uppercase tracking-wider text-white/85 truncate">
                {esFiado
                  ? /^(?:pendiente de la quincena anterior|saldo pendiente tras abono)/i.test((movimiento.observaciones || '').trim())
                    ? 'PENDIENTE DE LA QUINCENA ANTERIOR'
                    : reciboPos.esVentaPos
                    ? `RECIBO DE COMPRA ${reciboPos.ticketNumero ? `· #${reciboPos.ticketNumero}` : ''}`
                    : 'COMPROBANTE DE COMPRA A CRÉDITO'
                  : 'RECIBO DE ABONO'}
              </span>
            </div>

            <button
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-white/20 hover:bg-white/30 active:scale-95 text-white flex items-center justify-center transition shrink-0 cursor-pointer"
              title="Cerrar recibo"
              aria-label="Cerrar recibo"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Fila 2: Monto a 32px font-weight 700 */}
          <div className="mt-2 flex items-baseline justify-between gap-2 flex-wrap">
            <div className="text-[28px] sm:text-[32px] font-bold tracking-tight whitespace-nowrap tabular-nums leading-none">
              {formatoMoneda(movimiento.monto)}
            </div>
            {reciboPos.metodoPago && (
              <div className="inline-flex items-center gap-1.5 bg-white/20 px-2.5 py-0.5 rounded-full text-[11px] font-semibold text-white/95">
                <span>{reciboPos.metodoPago}</span>
                <span>·</span>
                <span>{movimiento.pagado ? 'Pagado' : 'A Crédito'}</span>
              </div>
            )}
          </div>
        </div>

        {/* Receipt Details compacto */}
        <div
          className="p-3.5 sm:p-4 space-y-2.5 overflow-y-auto overscroll-contain flex-1"
          style={{ overscrollBehavior: 'contain' }}
          onScroll={(e) => e.stopPropagation()}
        >
          {/* Datos de Cabecera del Ticket (Padding 12px, Nombre 15px, Dir/Tel 13px) */}
          <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3 space-y-2 text-xs">
            <div className="text-center border-b border-dashed border-slate-300 pb-2 mb-2">
              <div className="font-black text-slate-900 text-[15px] uppercase leading-tight">{nombreComercio}</div>
              {direccionComercio && <div className="text-[13px] text-slate-600 font-medium leading-snug mt-0.5">{direccionComercio}</div>}
              {telefonoComercio && <div className="text-[13px] text-slate-600 font-medium leading-snug">Tel: {telefonoComercio}</div>}
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="flex items-center gap-1.5 text-slate-600 min-w-0">
                <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate font-semibold">{movimiento.fechaTexto || movimiento.fechaLarga || '—'}</span>
              </div>
              <div className="flex items-center justify-end gap-1.5 text-slate-600 min-w-0">
                <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="font-semibold truncate">{movimiento.hora || '—'}</span>
              </div>
            </div>

            {movimiento.nombreCliente && (
              <div className="flex items-center justify-between pt-1 border-t border-slate-200/60 text-xs">
                <span className="text-slate-500 flex items-center gap-1 shrink-0">
                  <User className="w-3.5 h-3.5 text-slate-400" />
                  Cliente:
                </span>
                <span className="font-bold text-slate-800 truncate text-right ml-2">{movimiento.nombreCliente}</span>
              </div>
            )}

            {esFiado && movimiento.autorizadoNombre && movimiento.autorizadoNombre !== '-' && (
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500 flex items-center gap-1 shrink-0">
                  <UserCheck className="w-3.5 h-3.5 text-slate-400" />
                  Comprado por:
                </span>
                <span className="font-bold text-slate-800 truncate text-right ml-2">
                  {movimiento.autorizadoNombre}
                  {movimiento.autorizadoParentesco && movimiento.autorizadoParentesco !== '-' && (
                    <span className="text-[11px] text-slate-500 font-normal ml-1">({movimiento.autorizadoParentesco})</span>
                  )}
                </span>
              </div>
            )}

            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500 flex items-center gap-1 shrink-0">
                <FileText className="w-3.5 h-3.5 text-slate-400" />
                Comprobante:
              </span>
              <span className="font-mono font-bold text-slate-800 truncate text-right ml-2">
                #{movimiento.idMov}
                {reciboPos.ticketNumero ? ` · Ticket ${reciboPos.ticketNumero}` : ''}
              </span>
            </div>
          </div>

          {/* DESGLOSE DE PRODUCTOS COMPRADOS (RECIBO POS) */}
          {reciboPos.items.length > 0 ? (
            <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-2xs">
              <div className="bg-slate-900 text-white px-3 py-1.5 flex items-center justify-between text-[11px] font-black uppercase tracking-wider">
                <span className="flex items-center gap-1.5">
                  <ShoppingBag className="w-3.5 h-3.5 text-amber-400" />
                  Detalle de lo que compró
                </span>
                <span>{reciboPos.items.reduce((acc, i) => acc + i.cantidad, 0)} art.</span>
              </div>

              <div className="divide-y divide-slate-100">
                <div className="grid grid-cols-12 px-3 py-1 bg-slate-100 text-[10px] font-extrabold text-slate-500 uppercase">
                  <div className="col-span-2">Cant.</div>
                  <div className="col-span-6">Producto</div>
                  <div className="col-span-4 text-right">Importe</div>
                </div>

                {reciboPos.items.map((item, idx) => {
                  const totalLinea = item.cantidad * item.precio_unitario;
                  return (
                    <div key={idx} className="grid grid-cols-12 items-center px-3 py-2 text-xs">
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
              <div className="bg-slate-50 px-3 py-2.5 border-t border-dashed border-slate-300 space-y-1 text-xs">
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
              <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
                <div className="w-9 h-9 rounded-xl bg-white text-slate-600 flex items-center justify-center shrink-0 shadow-2xs">
                  <MessageSquare className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Detalle de la compra / nota</div>
                  <div className="text-xs sm:text-sm font-semibold text-slate-800 leading-relaxed mt-0.5">{movimiento.observaciones}</div>
                </div>
              </div>
            )
          )}

          {/* Estado del Fiado / Abono (Padding 12px, Ícono 36px) */}
          <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
            <div className="w-9 h-9 rounded-xl bg-white text-slate-600 flex items-center justify-center shrink-0 shadow-2xs">
              <Hash className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Estado de la Operación</div>
              <div className="text-xs sm:text-sm font-semibold mt-0.5">
                {esFiado ? (
                  movimiento.pagado ? (
                    <span className="inline-flex items-center gap-1 text-emerald-700 font-extrabold bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md text-xs">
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
                    <span className="inline-flex items-center gap-1 text-amber-700 font-extrabold bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md text-xs">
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

        {/* Footer fijo abajo con safe-area */}
        <div className="p-3.5 sm:p-4 pt-3 border-t border-slate-100 bg-slate-50/95 backdrop-blur-xs flex flex-col gap-2 shrink-0 pb-[calc(0.875rem+env(safe-area-inset-bottom))]">
          {!store.tienePortalActivo() && store.canAdminManageRecords() && onOpenEdit && (
            <button
              onClick={() => onOpenEdit(movimiento)}
              className={`w-full h-[40px] bg-gradient-to-r ${
                store.isDeveloperSession()
                  ? 'from-purple-700 to-indigo-700 hover:from-purple-800 hover:to-indigo-800 shadow-purple-900/20'
                  : 'from-blue-600 to-indigo-700 hover:from-blue-700 hover:to-indigo-800 shadow-blue-900/20'
              } active:scale-98 text-white font-black rounded-xl text-xs flex items-center justify-center gap-2 shadow-xs transition cursor-pointer`}
              title={
                store.isDeveloperSession()
                  ? 'Modificar valores, fecha/hora o estado del movimiento sin dejar rastros (Exclusivo Super Dev)'
                  : 'Editar valores o eliminar movimiento (queda registrado en Auditoría)'
              }
            >
              <Wrench className={`w-3.5 h-3.5 ${store.isDeveloperSession() ? 'text-purple-200' : 'text-blue-200'}`} />
              <span className="truncate">
                {store.isDeveloperSession()
                  ? 'Modificar / Cambiar Estado (Super Dev)'
                  : 'Editar o Eliminar Movimiento (Admin)'}
              </span>
            </button>
          )}

          <div className="w-full space-y-2">
            <div className="grid grid-cols-2 gap-2 w-full">
              <button
                type="button"
                onClick={handleCompartirWhatsApp}
                className="w-full h-[44px] bg-[#25D366] hover:bg-[#20ba5a] active:scale-98 text-white font-bold rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm shadow-emerald-600/20 transition cursor-pointer"
                title="Compartir Recibo por WhatsApp"
              >
                <WhatsAppIcon className="w-4 h-4 shrink-0" />
                <span className="truncate">Enviar WhatsApp</span>
              </button>
              <button
                type="button"
                onClick={handleDescargarPDF}
                className="w-full h-[44px] bg-blue-600 hover:bg-blue-700 active:scale-98 text-white font-bold rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm shadow-blue-600/20 transition cursor-pointer"
                title="Descargar Recibo en PDF"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span className="truncate">Recibo PDF</span>
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full h-[40px] bg-[#F1F5F9] hover:bg-[#E2E8F0] active:scale-98 text-[#0F172A] font-bold rounded-xl text-xs sm:text-sm flex items-center justify-center transition cursor-pointer border border-slate-200/80"
            >
              Cerrar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
