import React, { useState, useMemo } from 'react';
import {
  ArrowLeft,
  PlusCircle,
  Edit2,
  Trash2,
  Phone,
  Bell,
  QrCode,
  Wifi,
  Key,
  ShieldAlert,
  Download,
  FileText,
  UserCheck,
  UserPlus,
  ShoppingBag,
  ShoppingCart,
  Clock,
  FileSpreadsheet,
  X,
  ArrowDownLeft,
  ChevronRight,
  CheckCircle,
  RefreshCw
} from 'lucide-react';
import { store } from '../services/storeService';
import {
  ClienteCalculado,
  Movimiento,
  Autorizado,
  DatosColmado,
  generarNumeroCuentaCliente,
  extraerReciboDeMovimiento,
  esFiadoReal,
  esCompraContado
} from '../types';
import { formatoMoneda, esDiaDePagoHoy, clienteAbonoHoy, clienteAbonoEstaSemana, obtenerFechaLocalIso } from '../utils/paymentCycle';
import { ClientVipCard } from './ClientVipCard';
import { ClientAbonosTable } from './ClientAbonosTable';
import { ClientMovementsSpreadsheet } from './ClientMovementsSpreadsheet';
import { ClientDetailCarousel } from './ClientDetailCarousel';
import { WhatsAppIcon } from './WhatsAppButton';
import { BoopFaceAvatar, getClientBoopSkin } from './BoopFaceAvatar';

export interface AdminDetalleClienteViewProps {
  selectedClientDetail: ClienteCalculado;
  selectedClientHistory: Movimiento[];
  datosColmado: DatosColmado;
  vistaTablaMovimientos: boolean;
  setVistaTablaMovimientos: (val: boolean) => void;
  diaHoyNumero: number;
  onVolver: () => void;
  onRecalcular: (clienteId: number) => void | Promise<void>;
  onOpenDevMovementModal: (clienteId: number) => void;
  onOpenEditCliente: (cliente: ClienteCalculado) => void;
  onOpenDeleteCliente: (cliente: ClienteCalculado) => void;
  onOpenEditLimitModal: (cliente: ClienteCalculado) => void;
  onOpenEditPaymentDaysModal: (cliente: ClienteCalculado) => void;
  onOpenWhatsAppModal: (cliente: ClienteCalculado) => void;
  onOpenQrModal: (cliente: ClienteCalculado) => void;
  onOpenNfcModal: (cliente: ClienteCalculado) => void;
  onOpenAddAuthorized: (targetClienteId: number) => void;
  onOpenEditAuthorized: (autorizado: Autorizado, targetClienteId: number) => void;
  onOpenDeleteAuthorized: (autorizado: Autorizado, targetClienteId: number) => void;
  onResetPin: (cliente: ClienteCalculado) => void;
  onToggleBlock: (cliente: ClienteCalculado) => Promise<void>;
  onSelectMovimiento: (mov: Movimiento) => void;
  onEditMovimiento?: (mov: Movimiento) => void;
  onIrAFiado: (clienteId: number) => void;
  onIrAAbono: (clienteId: number) => void;
  onIrAPosConCliente?: (clienteId: number) => void;
  showToast: (titulo: string, msj: string, tipo?: 'success' | 'error' | 'info' | 'warning') => void;
  vibrate: (ms?: number) => void;
}

export const AdminDetalleClienteView: React.FC<AdminDetalleClienteViewProps> = ({
  selectedClientDetail,
  selectedClientHistory,
  datosColmado,
  vistaTablaMovimientos,
  setVistaTablaMovimientos,
  diaHoyNumero,
  onVolver,
  onRecalcular,
  onOpenDevMovementModal,
  onOpenEditCliente,
  onOpenDeleteCliente,
  onOpenEditLimitModal,
  onOpenEditPaymentDaysModal,
  onOpenWhatsAppModal,
  onOpenQrModal,
  onOpenNfcModal,
  onOpenAddAuthorized,
  onOpenEditAuthorized,
  onOpenDeleteAuthorized,
  onResetPin,
  onToggleBlock,
  onSelectMovimiento,
  onEditMovimiento,
  onIrAFiado,
  onIrAAbono,
  onIrAPosConCliente,
  showToast,
  vibrate
}) => {
  const [selectedClientMesFiltro, setSelectedClientMesFiltro] = useState<string>('');
  const [selectedClientDateFiltro, setSelectedClientDateFiltro] = useState<string>('');
  const [selectedClientEstadoFiltro, setSelectedClientEstadoFiltro] = useState<'pendientes' | 'todos'>('todos');
  const [activeTab, setActiveTab] = useState<'movimientos' | 'abonos' | 'autorizados' | 'vip'>('movimientos');
  const [mostrarOpcionesSeguridad, setMostrarOpcionesSeguridad] = useState(false);
  const [recalculandoSaldo, setRecalculandoSaldo] = useState(false);

  const handleRecalcularSaldo = async () => {
    if (recalculandoSaldo) return;
    vibrate(15);
    setRecalculandoSaldo(true);
    try {
      await onRecalcular(selectedClientDetail.id);
    } finally {
      setRecalculandoSaldo(false);
    }
  };

  const totalPendientesClientDetail = useMemo(() => {
    if (selectedClientDetail.saldo <= 0) return 0;
    return selectedClientHistory.filter(m => m.tipo === 'Fiado' && !m.pagado).length;
  }, [selectedClientHistory, selectedClientDetail.saldo]);

  const totalAbonosCount = useMemo(() => {
    return selectedClientHistory.filter(m => m.tipo === 'Abono').length;
  }, [selectedClientHistory]);

  const totalAutorizadosCount = useMemo(() => {
    return store.getAutorizadosDeCliente(selectedClientDetail.id).length;
  }, [selectedClientDetail.id]);

  const mesesDisponiblesMovimientos = useMemo(() => {
    const set = new Set<string>();
    selectedClientHistory.forEach(m => {
      const ym = obtenerFechaLocalIso(m.fechaHora).slice(0, 7);
      if (ym) set.add(ym);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [selectedClientHistory]);

  const selectedClientHistoryFiltrada = useMemo(() => {
    let list = selectedClientHistory;
    if (selectedClientMesFiltro) {
      list = list.filter(m => obtenerFechaLocalIso(m.fechaHora).slice(0, 7) === selectedClientMesFiltro);
    }
    if (selectedClientEstadoFiltro === 'pendientes') {
      if (selectedClientDetail.saldo <= 0) {
        list = [];
      } else {
        list = list.filter(m => m.tipo === 'Fiado' && !m.pagado);
      }
    }
    return list;
  }, [selectedClientHistory, selectedClientMesFiltro, selectedClientEstadoFiltro, selectedClientDetail.saldo]);

  const formatearMesAnioMov = (ym: string) => {
    const [y, mm] = ym.split('-');
    const meses = [
      'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
      'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
    ];
    return `${meses[Number(mm) - 1] || mm} ${y}`;
  };

  const handleDescargarTarjetaVip = async (cliente: ClienteCalculado) => {
    vibrate(15);
    try {
      const { descargarTarjetaVipImagen } = await import('../utils/vipCardImage');
      await descargarTarjetaVipImagen(cliente, datosColmado);
      showToast('Tarjeta VIP', `Imagen de ${cliente.nombre} descargada`, 'success');
    } catch {
      showToast('Error', 'No se pudo generar la imagen de la tarjeta', 'error');
    }
  };

  // Componente de Ficha de Cliente (Usado tanto en la columna de escritorio como en el panel superior de móvil)
  const renderClientProfileCard = () => (
    <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/90 shadow-md">
      {/* Encabezado del Perfil con Avatar BoopFace */}
      <div className="flex items-center gap-3.5 mb-3.5">
        <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center shadow-md shrink-0 overflow-hidden border border-slate-200">
          <BoopFaceAvatar
            size={58}
            skin={getClientBoopSkin(selectedClientDetail.nombre || selectedClientDetail.id)}
            interactive={true}
            autoReactOnClick={true}
            title={`Avatar BoopFace de ${selectedClientDetail.nombre}`}
          />
        </div>
        <div className="min-w-0 flex-1">
          <span className="text-[10px] font-black uppercase tracking-wider text-blue-600 block">CLIENTE</span>
          <h3
            className="font-black text-lg sm:text-xl text-slate-900 leading-tight uppercase truncate"
            title={selectedClientDetail.nombre}
          >
            {selectedClientDetail.nombre}
          </h3>
          {selectedClientDetail.apodo && (
            <span className="text-xs font-bold text-indigo-600 block mt-0.5">
              "{selectedClientDetail.apodo}"
            </span>
          )}
          <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1 font-medium">
            <Phone className="w-3.5 h-3.5 text-slate-400" />
            <span>{selectedClientDetail.telefono || 'Sin teléfono'}</span>
          </p>
          <div className="mt-1 flex items-center gap-1.5 flex-wrap">
            <span
              className={`inline-flex items-center text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                selectedClientDetail.saldo > 0
                  ? 'bg-rose-50 text-rose-600 border border-rose-200'
                  : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
              }`}
            >
              {selectedClientDetail.saldo > 0 ? 'Con Deuda' : 'Al Día'}
            </span>
            {selectedClientDetail.bloqueada && (
              <span className="inline-flex items-center text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-300">
                Bloqueado
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Botones de Contacto Directo: WhatsApp y Llamar */}
      <div className="grid grid-cols-2 gap-2 mb-3.5">
        <button
          type="button"
          onClick={() => {
            vibrate(15);
            onOpenWhatsAppModal(selectedClientDetail);
          }}
          className="py-2.5 px-3 bg-gradient-to-r from-emerald-50 to-teal-50 hover:from-emerald-100 hover:to-teal-100 border border-emerald-200/90 rounded-2xl flex items-center justify-center gap-2 text-slate-800 font-bold text-xs transition active:scale-95 shadow-2xs"
        >
          <div className="w-6 h-6 rounded-lg bg-[#25D366] text-white flex items-center justify-center shadow-2xs shrink-0">
            <WhatsAppIcon className="w-3.5 h-3.5" />
          </div>
          <span>WhatsApp</span>
        </button>

        <a
          href={`tel:${selectedClientDetail.telefono}`}
          className="py-2.5 px-3 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-2xl flex items-center justify-center gap-2 text-blue-700 font-bold text-xs transition active:scale-95 shadow-2xs"
        >
          <Phone className="w-4 h-4 text-blue-600" />
          <span>Llamar</span>
        </a>
      </div>

      {/* Botón de Ir a Punto de Venta con Cliente Cargado */}
      {onIrAPosConCliente && (
        <button
          type="button"
          onClick={() => {
            vibrate(15);
            onIrAPosConCliente(selectedClientDetail.id);
          }}
          className="w-full py-2.5 px-3 mb-3.5 bg-gradient-to-r from-blue-700 via-indigo-600 to-indigo-700 hover:from-blue-800 hover:to-indigo-800 text-white rounded-2xl text-xs font-black transition flex items-center justify-center gap-2 active:scale-95 cursor-pointer shadow-sm shadow-indigo-500/20"
          title="Ir al Punto de Venta (POS) con este cliente cargado para venta o fiado"
        >
          <ShoppingCart className="w-4 h-4 shrink-0" />
          <span>Vender / Cobrar en Punto de Venta</span>
        </button>
      )}

      {/* Métricas Financieras Clave */}
      <div className="divide-y divide-slate-100 text-xs">
        <div className="flex justify-between items-center py-2.5">
          <span className="text-slate-500 font-bold uppercase tracking-wider">Deuda Pendiente</span>
          <span className="text-xl font-black text-red-600">{formatoMoneda(selectedClientDetail.saldo)}</span>
        </div>

        <div className="flex justify-between items-center py-2.5">
          <span className="text-slate-500 font-bold uppercase tracking-wider">Límite de Fiado</span>
          <button
            type="button"
            onClick={() => onOpenEditLimitModal(selectedClientDetail)}
            className="font-bold text-blue-600 flex items-center gap-1 hover:underline cursor-pointer"
          >
            <span>{formatoMoneda(selectedClientDetail.limite)}</span>
            <Edit2 className="w-3 h-3" />
          </button>
        </div>

        <div className="flex justify-between items-center py-2.5">
          <span className="text-slate-500 font-bold uppercase tracking-wider">Días de Pago</span>
          <button
            type="button"
            onClick={() => onOpenEditPaymentDaysModal(selectedClientDetail)}
            className="font-bold text-blue-600 flex items-center gap-1 hover:underline cursor-pointer"
          >
            <span>{selectedClientDetail.diasPago}</span>
            <Edit2 className="w-3 h-3" />
          </button>
        </div>

        <div className="flex justify-between items-center py-2.5 gap-2">
          <span className="text-slate-500 font-bold uppercase tracking-wider shrink-0">Correo Reportes</span>
          <button
            type="button"
            onClick={() => onOpenEditCliente(selectedClientDetail)}
            className="font-semibold text-blue-600 flex items-center gap-1 hover:underline cursor-pointer truncate"
          >
            <span className="truncate">{selectedClientDetail.email || 'Registrar correo'}</span>
            <Edit2 className="w-3 h-3 shrink-0" />
          </button>
        </div>

        <div className="flex justify-between items-center py-2.5">
          <span className="text-slate-500 font-bold uppercase tracking-wider">Estado de Pago</span>
          <span className="font-bold">
            {selectedClientDetail.saldo <= 0 ? (
              <span className="text-emerald-600 inline-flex items-center gap-1">
                ✓ Al día (Sin deuda)
              </span>
            ) : selectedClientDetail.estadoPago === 'pendiente' ? (
              <span className="text-rose-600 font-black inline-flex items-center gap-1">
                Cobro vencido (Día {selectedClientDetail.diasPago})
              </span>
            ) : (
              <span className="text-amber-700 bg-amber-50 border border-amber-200/80 px-2 py-0.5 rounded-md text-[11px] font-black inline-flex items-center gap-1">
                Pendiente de ciclo (Día {selectedClientDetail.diasPago})
              </span>
            )}
          </span>
        </div>
      </div>

      {/* Barra de progreso de crédito */}
      {selectedClientDetail.limite > 0 && (
        <div className="mt-3 pt-3 border-t border-slate-100">
          <div className="flex justify-between text-[11px] font-bold text-slate-500 mb-1">
            <span>Uso de crédito</span>
            <span>
              {Math.round((selectedClientDetail.saldo / selectedClientDetail.limite) * 100)}%
            </span>
          </div>
          <div className="progress-track">
            <div
              className={`progress-fill ${
                selectedClientDetail.alLimite ? 'danger' : 'ok'
              }`}
              style={{
                width: `${Math.min(
                  100,
                  (selectedClientDetail.saldo / selectedClientDetail.limite) * 100
                )}%`
              }}
            />
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Disponible: {formatoMoneda(selectedClientDetail.disponible)}
          </div>
        </div>
      )}

      {/* Alerta de día de pago */}
      {esDiaDePagoHoy(selectedClientDetail.diasPago) && (() => {
        const yaAbonoHoy = clienteAbonoHoy(selectedClientDetail, selectedClientHistory);
        const yaAbonoSemana = clienteAbonoEstaSemana(selectedClientDetail, selectedClientHistory);
        const estaAlDia = selectedClientDetail.saldo <= 0;
        const cumplioPago = yaAbonoHoy || yaAbonoSemana;
        return (
          <div className={`mt-3 border rounded-2xl p-3 text-xs flex items-center justify-between font-bold ${
            estaAlDia
              ? 'bg-blue-50 border-blue-200 text-blue-900'
              : cumplioPago
                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                : 'bg-red-50 border-red-300 text-red-900'
          }`}>
            <span className="flex items-center gap-1.5">
              {estaAlDia ? (
                <CheckCircle className="w-4 h-4 text-blue-600" />
              ) : cumplioPago ? (
                <CheckCircle className="w-4 h-4 text-emerald-600" />
              ) : (
                <Bell className="w-4 h-4 text-red-600 animate-pulse" />
              )}
              {estaAlDia
                ? `¡Al día con sus pagos! (Día ${diaHoyNumero})`
                : yaAbonoHoy
                  ? `¡Hoy realizó un abono! (Día de pago ${diaHoyNumero})`
                  : yaAbonoSemana
                    ? `¡Abonó en la semana! (Día de pago ${diaHoyNumero})`
                    : `¡Hoy es su día de pago (Día ${diaHoyNumero})!`}
            </span>
            <span className={`text-[10px] text-white px-2 py-0.5 rounded-full uppercase ${
              estaAlDia
                ? 'bg-blue-600'
                : yaAbonoHoy
                  ? 'bg-emerald-600'
                  : yaAbonoSemana
                    ? 'bg-emerald-600'
                    : 'bg-red-600'
            }`}>
              {estaAlDia ? 'Al día' : yaAbonoHoy ? 'Abonó hoy' : yaAbonoSemana ? 'Abonó en la semana' : 'Cobrar hoy'}
            </span>
          </div>
        );
      })()}

      {/* Accesos QR y NFC */}
      <div className="grid grid-cols-2 gap-2 mt-3 pt-3 border-t border-slate-100">
        <button
          type="button"
          onClick={() => {
            vibrate(10);
            onOpenQrModal(selectedClientDetail);
          }}
          className="py-2.5 px-3 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer"
          title="Ver código QR personal del cliente"
        >
          <QrCode className="w-4 h-4 text-blue-600" />
          <span>Código QR</span>
        </button>

        <button
          type="button"
          onClick={() => {
            vibrate(10);
            onOpenNfcModal(selectedClientDetail);
          }}
          className={`py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition active:scale-95 border cursor-pointer ${
            selectedClientDetail.nfcUid
              ? 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200'
              : 'bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border-slate-200'
          }`}
          title="Asociar o gestionar tarjeta/llavero NFC del cliente"
        >
          <Wifi className="w-4 h-4 text-indigo-600" />
          <span>{selectedClientDetail.nfcUid ? 'NFC Vinculado' : 'Asociar NFC'}</span>
        </button>
      </div>

      {selectedClientDetail.nfcUid && (
        <div className="mt-1.5 text-[11px] text-indigo-700 bg-indigo-50/80 border border-indigo-100 rounded-xl px-2.5 py-1 flex items-center justify-between">
          <span className="font-medium flex items-center gap-1">
            <Wifi className="w-3 h-3 text-indigo-600" /> Tag NFC:
          </span>
          <span className="font-mono font-bold tracking-wider">{selectedClientDetail.nfcUid}</span>
        </div>
      )}

      {/* Opciones de Seguridad (Desplegable en móvil para ahorrar espacio) */}
      <div className="mt-3 pt-2.5 border-t border-slate-100">
        <button
          type="button"
          onClick={() => setMostrarOpcionesSeguridad(prev => !prev)}
          className="w-full py-1.5 text-xs text-slate-500 font-bold hover:text-slate-800 flex items-center justify-between cursor-pointer"
        >
          <span>Ajustes de PIN y Bloqueo</span>
          <ChevronRight className={`w-3.5 h-3.5 transition-transform ${mostrarOpcionesSeguridad ? 'rotate-90' : ''}`} />
        </button>

        {mostrarOpcionesSeguridad && (
          <div className="mt-2 space-y-2 animate-in fade-in duration-150">
            <button
              type="button"
              onClick={() => onResetPin(selectedClientDetail)}
              className="w-full py-2 bg-purple-50 hover:bg-purple-100 text-purple-700 font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <Key className="w-3.5 h-3.5" />
              <span>Generar Nuevo PIN para este cliente</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleBlock(selectedClientDetail)}
              className={`w-full py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition shadow-xs cursor-pointer ${
                selectedClientDetail.bloqueada
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-red-600 hover:bg-red-700 text-white'
              }`}
            >
              <ShieldAlert className="w-4 h-4" />
              <span>{selectedClientDetail.bloqueada ? 'Desbloquear Cuenta' : 'Bloquear Cuenta (Impedir Fiados)'}</span>
            </button>
          </div>
        )}

        {selectedClientDetail.bloqueada && (
          <div className="mt-2.5 bg-red-600 text-white p-2.5 rounded-2xl text-xs font-black text-center flex items-center justify-center gap-2 shadow-xs animate-pulse">
            <ShieldAlert className="w-4 h-4" />
            CUENTA BLOQUEADA - No se pueden registrar nuevos fiados
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex-1 w-full bg-slate-50 min-h-[100dvh] relative overflow-x-hidden lg:h-screen lg:overflow-y-auto lg:overscroll-contain main-content-scroll">
      {/* ========================================================================= */}
      {/* 1. VISTA MÓVIL (< 1024px) - DISEÑO EXACTO SOLICITADO                      */}
      {/* ========================================================================= */}
      <div className="block lg:hidden w-full">
        {/* HEADER MOVIL (< 1024px) - Idéntico a la captura de pantalla */}
        <div className="fixed top-0 left-0 right-0 z-40 flex items-center justify-between gap-2 bg-gradient-to-r from-[#1b4ff2] to-[#2563eb] text-white p-3.5 shadow-md pt-[calc(1.1rem+env(safe-area-inset-top))]">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                vibrate(10);
                onVolver();
              }}
              className="w-10 h-10 rounded-xl bg-white/20 hover:bg-white/30 flex items-center justify-center shrink-0 transition active:scale-95 cursor-pointer border-none text-white text-base"
              title="Volver"
            >
              <ArrowLeft className="w-5 h-5 text-white" />
            </button>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold leading-tight text-white truncate">
                Detalle del Cliente
              </h2>
              <p className="text-xs text-blue-100/90 font-normal truncate">
                Ficha comercial y estado de cuenta
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {onIrAPosConCliente && (
              <button
                type="button"
                onClick={() => {
                  vibrate(15);
                  onIrAPosConCliente(selectedClientDetail.id);
                }}
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/20 hover:bg-white/30 text-white transition flex items-center justify-center active:scale-95 cursor-pointer border-none shadow-xs"
                title="Ir al Punto de Venta con este cliente cargado"
              >
                <ShoppingCart className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              disabled={recalculandoSaldo}
              onClick={() => {
                void handleRecalcularSaldo();
              }}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/20 hover:bg-white/30 text-white transition flex items-center justify-center active:scale-95 cursor-pointer border-none shadow-xs disabled:opacity-50"
              title="Recalcular deuda y sincronizar con la nube"
              aria-label="Recalcular saldo"
            >
              <RefreshCw className={`w-4 h-4 ${recalculandoSaldo ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => {
                vibrate(10);
                onOpenEditCliente(selectedClientDetail);
              }}
              className="w-10 h-10 rounded-xl bg-white/20 hover:bg-white/30 text-white transition flex items-center justify-center active:scale-95 cursor-pointer border-none shadow-xs"
              title="Editar ficha del cliente"
            >
              <Edit2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                vibrate(15);
                onOpenDeleteCliente(selectedClientDetail);
              }}
              className="w-10 h-10 rounded-xl bg-[#e53935] hover:bg-red-700 text-white transition flex items-center justify-center active:scale-95 cursor-pointer border-none shadow-xs"
              title="Eliminar cliente"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* CONTENIDO MÓVIL (Finanzas, Tarjeta y Autorizados) */}
        <div className="w-full px-3.5 pt-[calc(4.75rem+env(safe-area-inset-top))] pb-32">
          <ClientDetailCarousel
            client={selectedClientDetail}
            datosColmado={datosColmado}
            autorizados={store.getAutorizadosDeCliente(selectedClientDetail.id)}
            movimientos={selectedClientHistory}
            onOpenEditLimit={() => onOpenEditLimitModal(selectedClientDetail)}
            onOpenEditPaymentDays={() => onOpenEditPaymentDaysModal(selectedClientDetail)}
            onOpenWhatsApp={() => onOpenWhatsAppModal(selectedClientDetail)}
            onOpenQrModal={() => onOpenQrModal(selectedClientDetail)}
            onOpenNfcModal={() => onOpenNfcModal(selectedClientDetail)}
            onOpenAddAuthorized={() => onOpenAddAuthorized(selectedClientDetail.id)}
            onEditAuthorized={(a) => onOpenEditAuthorized(a, selectedClientDetail.id)}
            onDeleteAuthorized={(a) => onOpenDeleteAuthorized(a, selectedClientDetail.id)}
            onResetPin={() => onResetPin(selectedClientDetail)}
            onToggleBlock={() => { void onToggleBlock(selectedClientDetail); }}
            onDownloadVipCard={() => { void handleDescargarTarjetaVip(selectedClientDetail); }}
            onDownloadFullHistoryPdf={async () => {
              vibrate(10);
              const { generarHistorialCompletoClientePDF } = await import('../utils/pdfGenerator');
              generarHistorialCompletoClientePDF(selectedClientDetail, selectedClientHistory);
              showToast('Historial en PDF', `Descargando historial de ${selectedClientDetail.nombre}...`, 'success');
            }}
            onDownloadQuincenaPdf={async () => {
              vibrate(10);
              const { generarGastosQuincenaPDF } = await import('../utils/pdfGenerator');
              generarGastosQuincenaPDF(selectedClientHistory, {
                nombreCliente: selectedClientDetail.nombre,
                telefonoCliente: selectedClientDetail.telefono
              });
              showToast('PDF Quincena', `Descargando quincena de ${selectedClientDetail.nombre}...`, 'success');
            }}
            diaHoyNumero={diaHoyNumero}
            onSelectMovimiento={onSelectMovimiento}
          />
        </div>

        {/* BARRA DE NAVEGACIÓN FIJA INFERIOR PARA MÓVIL */}
        <div className="fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-[#e0e0e0] px-4 py-3 pb-[calc(12px+env(safe-area-inset-bottom))] shadow-[0_-2px_10px_rgba(0,0,0,0.05)] flex items-center justify-center">
          <div className="w-full max-w-5xl mx-auto flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                vibrate(10);
                onVolver();
              }}
              className="flex-1 py-3 px-3 bg-[#f0f2f5] hover:bg-slate-200 active:bg-slate-300 text-[#777] font-bold text-sm rounded-xl flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer border-none"
              title="Volver al panel principal"
            >
              <X className="w-4 h-4 text-[#777]" />
              <span>Salir</span>
            </button>

            <button
              type="button"
              disabled={selectedClientDetail.bloqueada}
              onClick={() => {
                vibrate(15);
                onIrAFiado(selectedClientDetail.id);
              }}
              className={`flex-1 py-3 px-3 font-bold text-sm rounded-xl flex items-center justify-center gap-1.5 transition active:scale-95 border-none cursor-pointer ${
                selectedClientDetail.bloqueada
                  ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                  : 'bg-[#1b4ff2] hover:bg-blue-700 text-white shadow-sm'
              }`}
              title="Registrar fiado para este cliente"
            >
              <PlusCircle className="w-4 h-4" />
              <span>+ Fiado</span>
            </button>

            <button
              type="button"
              onClick={() => {
                vibrate(15);
                onIrAAbono(selectedClientDetail.id);
              }}
              className="flex-1 py-3 px-3 bg-[#00c853] hover:bg-[#00b047] active:bg-[#009e3f] text-white font-bold text-sm rounded-xl flex items-center justify-center gap-1.5 transition active:scale-95 border-none cursor-pointer shadow-sm"
              title="Registrar abono para este cliente"
            >
              <ArrowDownLeft className="w-4 h-4" />
              <span>Abono</span>
            </button>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. VISTA ESCRITORIO (>= 1024px) - 2 COLUMNAS OPTIMIZADAS                  */}
      {/* ========================================================================= */}
      <div className="hidden lg:block w-full">
        {/* HEADER ESCRITORIO (>= 1024px) */}
        <div className="w-full bg-white border-b border-slate-200 shadow-2xs px-4 lg:px-6 xl:px-8 py-3.5">
          <div className="w-full flex justify-between items-center gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
          <button
            type="button"
            onClick={onVolver}
            className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 transition active:scale-95 cursor-pointer border border-slate-200"
            title="Volver al panel"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-2xl font-black text-slate-900 tracking-tight uppercase">
                {selectedClientDetail.nombre}
              </h2>
              {selectedClientDetail.apodo && (
                <span className="text-xs font-black text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 rounded-lg">
                  "{selectedClientDetail.apodo}"
                </span>
              )}
              <span
                className={`inline-flex items-center text-xs font-black px-2.5 py-0.5 rounded-full ${
                  selectedClientDetail.saldo > 0
                    ? 'bg-rose-50 text-rose-600 border border-rose-200'
                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                }`}
              >
                {selectedClientDetail.saldo > 0 ? 'Con Deuda' : 'Al Día'}
              </span>
              {selectedClientDetail.bloqueada && (
                <span className="inline-flex items-center text-xs font-black px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-300">
                  Bloqueado
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 flex items-center gap-2 mt-1 font-medium">
              <span className="font-semibold text-slate-600">Cuenta:</span>
              <span className="font-mono font-bold text-slate-700">
                {selectedClientDetail.numeroCuenta || generarNumeroCuentaCliente(selectedClientDetail.id)}
              </span>
              {selectedClientDetail.telefono && (
                <>
                  <span>·</span>
                  <span className="flex items-center gap-1 text-slate-600">
                    <Phone className="w-3 h-3 text-slate-400" />
                    <span>{selectedClientDetail.telefono}</span>
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            disabled={selectedClientDetail.bloqueada}
            onClick={() => {
              vibrate(15);
              onIrAFiado(selectedClientDetail.id);
            }}
            className={`py-2 px-3.5 rounded-xl text-xs font-black transition flex items-center gap-1.5 active:scale-95 cursor-pointer shadow-sm ${
              selectedClientDetail.bloqueada
                ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                : 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-500/20'
            }`}
            title="Registrar nuevo fiado"
          >
            <PlusCircle className="w-4 h-4" />
            <span>+ Fiado</span>
          </button>

          <button
            type="button"
            onClick={() => {
              vibrate(15);
              onIrAAbono(selectedClientDetail.id);
            }}
            className="py-2 px-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black transition flex items-center gap-1.5 active:scale-95 cursor-pointer shadow-sm shadow-emerald-500/20"
            title="Registrar abono de cuenta"
          >
            <ArrowDownLeft className="w-4 h-4" />
            <span>Abono</span>
          </button>

          {onIrAPosConCliente && (
            <button
              type="button"
              onClick={() => {
                vibrate(15);
                onIrAPosConCliente(selectedClientDetail.id);
              }}
              className="py-2 px-3.5 bg-gradient-to-r from-blue-700 to-indigo-600 hover:from-blue-800 hover:to-indigo-700 text-white rounded-xl text-xs font-black transition flex items-center gap-1.5 active:scale-95 cursor-pointer shadow-sm shadow-indigo-500/20"
              title="Abrir Punto de Venta (POS) con este cliente cargado"
            >
              <ShoppingCart className="w-4 h-4" />
              <span>Punto de Venta</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              vibrate(15);
              onOpenWhatsAppModal(selectedClientDetail);
            }}
            className="py-2 px-3 bg-[#25D366] hover:bg-[#20ba59] text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 active:scale-95 cursor-pointer shadow-xs"
            title="Enviar mensaje por WhatsApp"
          >
            <WhatsAppIcon className="w-3.5 h-3.5" />
            <span>WhatsApp</span>
          </button>

          {store.canAdminManageRecords() && (
            <button
              type="button"
              onClick={() => {
                vibrate(10);
                onOpenDevMovementModal(selectedClientDetail.id);
              }}
              className={`py-2 px-3 bg-gradient-to-r ${
                store.isDeveloperSession()
                  ? 'from-purple-700 to-indigo-700 hover:from-purple-800 hover:to-indigo-800 shadow-purple-900/25'
                  : 'from-blue-600 to-indigo-700 hover:from-blue-700 hover:to-indigo-800 shadow-blue-900/20'
              } text-white rounded-xl text-xs font-black transition flex items-center gap-1.5 active:scale-95 cursor-pointer shadow-sm`}
              title={
                store.isDeveloperSession()
                  ? 'Crear movimiento retroactivo (Super Dev)'
                  : 'Crear movimiento manual (queda registrado en Auditoría)'
              }
            >
              <PlusCircle className={`w-3.5 h-3.5 ${store.isDeveloperSession() ? 'text-purple-200' : 'text-blue-200'}`} />
              <span>{store.isDeveloperSession() ? '+ Mov (Dev)' : '+ Mov (Admin)'}</span>
            </button>
          )}

          <button
            type="button"
            disabled={recalculandoSaldo}
            onClick={() => {
              void handleRecalcularSaldo();
            }}
            className="py-2 px-3 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5 active:scale-95 cursor-pointer disabled:opacity-50"
            title="Recalcular deuda FIFO y sincronizar con la nube"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${recalculandoSaldo ? 'animate-spin' : ''}`} />
            <span>{recalculandoSaldo ? 'Recalculando...' : 'Recalcular'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              vibrate(10);
              onOpenEditCliente(selectedClientDetail);
            }}
            className="py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition flex items-center gap-1.5 active:scale-95 cursor-pointer border border-slate-200"
            title="Editar datos del cliente"
          >
            <Edit2 className="w-3.5 h-3.5" />
            <span>Editar</span>
          </button>

          <button
            type="button"
            onClick={() => {
              vibrate(15);
              onOpenDeleteCliente(selectedClientDetail);
            }}
            className="py-2 px-3 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5 active:scale-95 cursor-pointer"
            title="Eliminar cliente"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Eliminar</span>
          </button>
        </div>
      </div>
    </div>

      {/* Contenedor Principal (Móvil y Escritorio) */}
      <div className="w-full px-3 sm:px-4 lg:px-6 xl:px-8 pt-[calc(4.25rem+env(safe-area-inset-top))] lg:pt-5 pb-12">
        <div className="flex flex-col lg:flex-row gap-5 lg:gap-6 items-start w-full">
          {/* COLUMNA IZQUIERDA EN DESKTOP: HISTORIAL Y PESTAÑAS (toma TODO el espacio disponible) */}
          <div className="flex-1 min-w-0 w-full order-2 lg:order-1 space-y-4">
            {/* PESTAÑAS (TABS) - Navegación Principal en Desktop */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-200/80 p-1.5 rounded-2xl border border-slate-300/80 shadow-2xs">
              <button
                type="button"
                onClick={() => {
                  vibrate(10);
                  setActiveTab('movimientos');
                }}
                className={`py-2.5 sm:py-3 px-3 rounded-xl text-xs sm:text-sm font-black transition-all flex items-center justify-center gap-2 cursor-pointer select-none ${
                  activeTab === 'movimientos'
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-500/25'
                    : 'bg-white/80 hover:bg-white text-slate-700 hover:text-slate-900 border border-slate-200/60'
                }`}
              >
                <span>🛍️ Movimientos</span>
                <span className={`text-[10px] sm:text-[11px] px-2 py-0.5 rounded-full font-mono font-black ${
                  activeTab === 'movimientos' ? 'bg-white/25 text-white' : 'bg-slate-200 text-slate-700'
                }`}>
                  {selectedClientHistory.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  vibrate(10);
                  setActiveTab('abonos');
                }}
                className={`py-2.5 sm:py-3 px-3 rounded-xl text-xs sm:text-sm font-black transition-all flex items-center justify-center gap-2 cursor-pointer select-none ${
                  activeTab === 'abonos'
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-500/25'
                    : 'bg-white/80 hover:bg-white text-slate-700 hover:text-slate-900 border border-slate-200/60'
                }`}
              >
                <span>🎫 Abonos</span>
                <span className={`text-[10px] sm:text-[11px] px-2 py-0.5 rounded-full font-mono font-black ${
                  activeTab === 'abonos' ? 'bg-white/25 text-white' : 'bg-slate-200 text-slate-700'
                }`}>
                  {totalAbonosCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  vibrate(10);
                  setActiveTab('autorizados');
                }}
                className={`py-2.5 sm:py-3 px-3 rounded-xl text-xs sm:text-sm font-black transition-all flex items-center justify-center gap-2 cursor-pointer select-none ${
                  activeTab === 'autorizados'
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-500/25'
                    : 'bg-white/80 hover:bg-white text-slate-700 hover:text-slate-900 border border-slate-200/60'
                }`}
              >
                <span>👥 Autorizados</span>
                <span className={`text-[10px] sm:text-[11px] px-2 py-0.5 rounded-full font-mono font-black ${
                  activeTab === 'autorizados' ? 'bg-white/25 text-white' : 'bg-slate-200 text-slate-700'
                }`}>
                  {totalAutorizadosCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  vibrate(10);
                  setActiveTab('vip');
                }}
                className={`py-2.5 sm:py-3 px-3 rounded-xl text-xs sm:text-sm font-black transition-all flex items-center justify-center gap-2 cursor-pointer select-none ${
                  activeTab === 'vip'
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-500/25'
                    : 'bg-white/80 hover:bg-white text-slate-700 hover:text-slate-900 border border-slate-200/60'
                }`}
              >
                <span>💳 Tarjeta VIP</span>
              </button>
            </div>

            {/* CONTENIDO DEL TAB ACTIVO (Sin carruseles ni gestos de arrastre) */}

            {/* TAB 1: MOVIMIENTOS Y FIADOS */}
            {activeTab === 'movimientos' && (
              <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/90 shadow-md space-y-4 animate-in fade-in duration-150">
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between flex-wrap gap-2.5 pb-3 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                        <Clock className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="font-black text-sm text-slate-900 leading-tight">
                          Movimientos y Fiados
                        </h4>
                        <p className="text-[10px] text-slate-400">
                          {selectedClientHistory.length} transacciones registradas
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      {/* Botones PDF */}
                      <button
                        type="button"
                        onClick={async () => {
                          vibrate(10);
                          const { generarHistorialCompletoClientePDF } = await import('../utils/pdfGenerator');
                          generarHistorialCompletoClientePDF(selectedClientDetail, selectedClientHistory);
                          showToast('Historial en PDF', `Descargando historial de ${selectedClientDetail.nombre}...`, 'success');
                        }}
                        className="py-1.5 px-3 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5 active:scale-95 cursor-pointer"
                        title="Descargar reporte completo en PDF"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Historial (PDF)</span>
                      </button>

                      <button
                        type="button"
                        onClick={async () => {
                          vibrate(10);
                          const { generarGastosQuincenaPDF } = await import('../utils/pdfGenerator');
                          generarGastosQuincenaPDF(selectedClientHistory, {
                            nombreCliente: selectedClientDetail.nombre,
                            telefonoCliente: selectedClientDetail.telefono
                          });
                          showToast('PDF Quincena', `Descargando quincena de ${selectedClientDetail.nombre}...`, 'success');
                        }}
                        className="py-1.5 px-3 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5 active:scale-95 cursor-pointer"
                        title="Descargar gastos de la quincena actual en PDF"
                      >
                        <FileText className="w-3.5 h-3.5 text-amber-600" />
                        <span>Quincena (PDF)</span>
                      </button>

                      {/* Selector de Vista: Tarjetas vs Hoja de Cálculo */}
                      <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-xl border border-slate-200">
                        <button
                          type="button"
                          onClick={() => {
                            setVistaTablaMovimientos(false);
                            try {
                              localStorage.setItem('colmado_vista_tabla_movimientos', 'false');
                            } catch {}
                          }}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                            !vistaTablaMovimientos
                              ? 'bg-white text-slate-800 shadow-2xs font-extrabold'
                              : 'text-slate-500 hover:text-slate-700'
                          }`}
                          title="Vista en Tarjetas"
                        >
                          <Clock className="w-3.5 h-3.5 text-blue-600" />
                          <span>Tarjetas</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setVistaTablaMovimientos(true);
                            try {
                              localStorage.setItem('colmado_vista_tabla_movimientos', 'true');
                            } catch {}
                          }}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                            vistaTablaMovimientos
                              ? 'bg-emerald-600 text-white shadow-2xs font-extrabold'
                              : 'text-slate-500 hover:text-slate-700'
                          }`}
                          title="Vista en Hoja de Cálculo"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          <span>Hoja de Cálculo</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Barra de Filtros */}
                  <div className="flex items-center justify-between bg-slate-50 p-2.5 rounded-2xl border border-slate-100 text-xs flex-wrap gap-2.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-slate-600">Ver:</span>
                        <div className="inline-flex items-center bg-white border border-slate-200 rounded-xl p-0.5 shadow-2xs">
                          <button
                            type="button"
                            onClick={() => setSelectedClientEstadoFiltro('pendientes')}
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1 ${
                              selectedClientEstadoFiltro === 'pendientes'
                                ? 'bg-amber-500 text-white shadow-xs font-extrabold'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                            title="Mostrar solo deudas pendientes"
                          >
                            <span>Solo Pendientes</span>
                            <span
                              className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${
                                selectedClientEstadoFiltro === 'pendientes'
                                  ? 'bg-amber-600 text-white'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {totalPendientesClientDetail}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedClientEstadoFiltro('todos')}
                            className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer flex items-center gap-1 ${
                              selectedClientEstadoFiltro === 'todos'
                                ? 'bg-blue-600 text-white shadow-xs font-extrabold'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                            title="Mostrar historial completo"
                          >
                            <span>Todos</span>
                            <span
                              className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${
                                selectedClientEstadoFiltro === 'todos' ? 'bg-blue-700 text-white' : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              {selectedClientHistory.length}
                            </span>
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-slate-600">Mes:</span>
                        <select
                          value={selectedClientMesFiltro}
                          onChange={e => setSelectedClientMesFiltro(e.target.value)}
                          className="bg-white border border-slate-200 rounded-xl px-2.5 py-1 font-bold text-xs text-slate-800 focus:outline-hidden focus:border-blue-600"
                        >
                          <option value="">Todos los meses</option>
                          {mesesDisponiblesMovimientos.map(ym => (
                            <option key={ym} value={ym}>
                              {formatearMesAnioMov(ym)}
                            </option>
                          ))}
                        </select>
                        {selectedClientMesFiltro && (
                          <button
                            type="button"
                            onClick={() => setSelectedClientMesFiltro('')}
                            className="text-[10px] text-blue-600 font-bold hover:underline cursor-pointer"
                          >
                            Limpiar
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-slate-600">Fecha corte:</span>
                      <input
                        type="date"
                        value={selectedClientDateFiltro}
                        onChange={e => setSelectedClientDateFiltro(e.target.value)}
                        className="bg-white border border-slate-200 rounded-xl px-2.5 py-1 font-bold text-xs text-slate-800 focus:outline-hidden focus:border-blue-600"
                      />
                      {selectedClientDateFiltro && (
                        <button
                          type="button"
                          onClick={() => setSelectedClientDateFiltro('')}
                          className="text-[10px] text-blue-600 font-bold hover:underline cursor-pointer"
                        >
                          Limpiar
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Vista Tabla vs Tarjetas */}
                {vistaTablaMovimientos ? (
                  <ClientMovementsSpreadsheet
                    movimientos={selectedClientHistoryFiltrada}
                    fechaCorteFiltro={selectedClientDateFiltro}
                    onSelectMovimiento={onSelectMovimiento}
                    saldoActual={selectedClientDetail.saldo}
                    filtroEstado={selectedClientEstadoFiltro}
                    onCambiarFiltroEstado={setSelectedClientEstadoFiltro}
                  />
                ) : (
                  <div className="divide-y divide-slate-100 max-h-[65vh] overflow-y-auto pr-1">
                    {selectedClientHistoryFiltrada.length === 0 ? (
                      <div className="py-12 text-center text-slate-400 text-xs">
                        <Clock className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                        <p className="font-bold">Sin movimientos registrados</p>
                        <p className="text-[10px] text-slate-400 mt-0.5">No hay compras o fiados con los filtros aplicados</p>
                      </div>
                    ) : (
                      selectedClientHistoryFiltrada.map(m => {
                        const esFiado = m.tipo === 'Fiado';
                        const esPagado = esFiado && m.pagado;
                        const esPendienteQuincena =
                          esFiado &&
                          /^(?:pendiente de la quincena anterior|saldo pendiente tras abono)/i.test(
                            (m.observaciones || '').trim()
                          );
                        const isAnterior = selectedClientDateFiltro ? obtenerFechaLocalIso(m.fechaHora) < selectedClientDateFiltro : false;
                        const reciboPos = extraerReciboDeMovimiento(m);
                        const resumenProductos =
                          reciboPos.items.length > 0
                            ? reciboPos.items.map(it => `${it.cantidad}x ${it.nombre}`).join(', ')
                            : m.observaciones;

                        return (
                          <div
                            key={m.idMov}
                            onClick={() => onSelectMovimiento(m)}
                            className={`py-3 px-3 rounded-2xl flex items-center justify-between gap-3 cursor-pointer hover:bg-blue-50/60 transition ${
                              isAnterior ? 'opacity-75' : ''
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <div
                                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                                  isAnterior
                                    ? 'bg-slate-100 text-slate-400'
                                    : esPagado
                                    ? 'bg-emerald-100 text-emerald-600'
                                    : esFiado
                                    ? 'bg-red-100 text-red-600'
                                    : 'bg-emerald-100 text-emerald-600'
                                }`}
                              >
                                {esFiado ? <ShoppingBag className="w-5 h-5" /> : <ArrowDownLeft className="w-5 h-5" />}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div
                                  className={`font-black text-xs sm:text-sm flex items-center flex-wrap gap-1.5 ${
                                    isAnterior ? 'text-slate-400 line-through' : esPagado ? 'text-emerald-700' : 'text-slate-900'
                                  }`}
                                >
                                  <span>
                                    {esPendienteQuincena
                                      ? esPagado
                                        ? 'Pendiente de la quincena anterior (Pagado)'
                                        : (m.montoPagado || 0) > 0
                                        ? 'Pendiente de la quincena anterior (Pago Parcial)'
                                        : 'Pendiente de la quincena anterior'
                                      : esPagado
                                      ? reciboPos.esVentaPos
                                        ? `Compra POS (${reciboPos.metodoPago || 'Pagado'})`
                                        : 'Fiado (Pagado)'
                                      : esFiado && (m.montoPagado || 0) > 0
                                      ? 'Fiado (Pago Parcial)'
                                      : reciboPos.esVentaPos
                                      ? 'Compra POS (Crédito)'
                                      : m.tipo}
                                    {esFiado && !esPagado && !esPendienteQuincena && m.autorizadoNombre !== '-' && ` · ${m.autorizadoNombre}`}
                                  </span>
                                  {reciboPos.ticketNumero && (
                                    <span className="text-[10px] bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded-md font-mono font-black not-italic">
                                      #{reciboPos.ticketNumero}
                                    </span>
                                  )}
                                  {isAnterior && (
                                    <span className="text-[9px] uppercase bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded-md not-italic font-bold">
                                      Anterior
                                    </span>
                                  )}
                                  {esPagado && (
                                    <span className="text-[9px] uppercase bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded-md font-black not-italic">
                                      Pagado
                                    </span>
                                  )}
                                  {esFiado && !esPagado && (m.montoPagado || 0) > 0 && (
                                    <span className="text-[9px] bg-amber-100 text-amber-900 border border-amber-300 px-1.5 py-0.5 rounded-md font-black not-italic">
                                      Abonado {formatoMoneda(m.montoPagado || 0)} / Resta {formatoMoneda(m.saldoPendiente || 0)}
                                    </span>
                                  )}
                                </div>
                                {resumenProductos && (
                                  <div className="text-xs font-semibold text-slate-600 truncate mt-0.5">
                                    🛒 {resumenProductos}
                                  </div>
                                )}
                                <div className={`text-[10px] flex items-center gap-2 mt-0.5 ${isAnterior ? 'text-slate-400 line-through' : 'text-slate-400'}`}>
                                  <span>{m.fechaTexto} · {m.hora}</span>
                                </div>
                                <div className="mt-1.5 flex items-center">
                                  <span
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '6px',
                                      height: '28px',
                                      padding: '0 10px',
                                      borderRadius: '999px',
                                      background: '#EAF1FF',
                                      color: '#1D4ED8',
                                      fontSize: '12px',
                                      fontWeight: 600,
                                      textDecoration: 'none',
                                      whiteSpace: 'nowrap',
                                      flexShrink: 0
                                    }}
                                    className="hover:bg-blue-100 transition active:scale-95 cursor-pointer"
                                  >
                                    <FileText className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
                                    <span>Ver recibo</span>
                                  </span>
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <div className="text-right">
                                <div
                                  className={`font-black text-sm sm:text-base ${
                                    isAnterior ? 'text-slate-400 line-through' : esPagado ? 'text-emerald-600' : esFiado ? 'text-red-600' : 'text-emerald-600'
                                  }`}
                                >
                                  {esFiado ? '-' : '+'}
                                  {formatoMoneda(m.monto)}
                                  {esPagado && <div className="text-[10px] text-emerald-600 font-bold not-italic">Pagado</div>}
                                  {esFiado && !esPagado && (m.montoPagado || 0) > 0 && (
                                    <div className="text-[10px] text-amber-700 font-black not-italic">
                                      Resta {formatoMoneda(m.saldoPendiente || 0)}
                                    </div>
                                  )}
                                </div>
                              </div>
                              {store.canAdminManageRecords() && onEditMovimiento && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    vibrate(10);
                                    onEditMovimiento(m);
                                  }}
                                  className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-indigo-100 text-slate-500 hover:text-indigo-700 flex items-center justify-center transition cursor-pointer"
                                  title={
                                    store.isDeveloperSession()
                                      ? 'Editar o eliminar movimiento (Super Dev)'
                                      : 'Editar o eliminar movimiento (queda registro en Auditoría)'
                                  }
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: ABONOS */}
            {activeTab === 'abonos' && (
              <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/90 shadow-md space-y-4 animate-in fade-in duration-150">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
                      <ArrowDownLeft className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-black text-sm text-slate-900 leading-tight">
                        Historial de Abonos y Pagos
                      </h4>
                      <p className="text-[10px] text-slate-400">
                        {totalAbonosCount} abonos registrados para amortizar la deuda
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onIrAAbono(selectedClientDetail.id)}
                    className="py-2 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black transition flex items-center gap-1.5 active:scale-95 cursor-pointer shadow-sm shadow-emerald-500/20"
                  >
                    <ArrowDownLeft className="w-4 h-4" />
                    <span>+ Registrar Nuevo Abono</span>
                  </button>
                </div>

                {/* Resumen rápido de deuda y abonos */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">Deuda Pendiente Actual</span>
                    <span className="text-xl font-black text-red-600 block mt-0.5">{formatoMoneda(selectedClientDetail.saldo)}</span>
                  </div>
                  <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">Total Abonado Histórico</span>
                    <span className="text-xl font-black text-emerald-600 block mt-0.5">
                      {formatoMoneda(
                        selectedClientHistory
                          .filter(m => m.tipo === 'Abono')
                          .reduce((acc, m) => acc + m.monto, 0)
                      )}
                    </span>
                  </div>
                  <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-3.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">Estado del Cliente</span>
                    <span className={`text-sm font-black block mt-1 ${selectedClientDetail.saldo <= 0 ? 'text-emerald-600' : 'text-amber-600'}`}>
                      {selectedClientDetail.saldo <= 0 ? '✓ Cuenta al día' : '⏳ Pendiente de cobro'}
                    </span>
                  </div>
                </div>

                <ClientAbonosTable
                  movimientos={selectedClientHistory}
                  clienteNombre={selectedClientDetail.nombre}
                  clienteTelefono={selectedClientDetail.telefono}
                  onSelectAbono={onSelectMovimiento}
                />
              </div>
            )}

            {/* TAB 3: PERSONAS AUTORIZADAS */}
            {activeTab === 'autorizados' && (
              <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/90 shadow-md space-y-4 animate-in fade-in duration-150">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold">
                      <UserCheck className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-black text-sm text-slate-900 leading-tight">
                        Personas Autorizadas para Fiado
                      </h4>
                      <p className="text-[10px] text-slate-400">
                        Familiares y delegados que pueden retirar mercancía cargada a esta cuenta
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenAddAuthorized(selectedClientDetail.id)}
                    className="py-2 px-4 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-black transition flex items-center gap-1.5 active:scale-95 cursor-pointer shadow-sm shadow-purple-500/20"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>+ Agregar Autorizado</span>
                  </button>
                </div>

                {store.getAutorizadosDeCliente(selectedClientDetail.id).length === 0 ? (
                  <div className="text-center py-12 text-slate-400 bg-slate-50 rounded-2xl p-6 border border-slate-100">
                    <UserCheck className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                    <p className="text-sm font-bold text-slate-700">Sin familiares autorizados</p>
                    <p className="text-xs text-slate-400 mt-1">Solo el titular puede retirar mercancía a crédito</p>
                    <button
                      type="button"
                      onClick={() => onOpenAddAuthorized(selectedClientDetail.id)}
                      className="mt-4 inline-flex items-center gap-1.5 py-2 px-4 bg-purple-600 text-white rounded-xl text-xs font-bold hover:bg-purple-700 transition cursor-pointer"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>Agregar Primer Autorizado</span>
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {store.getAutorizadosDeCliente(selectedClientDetail.id).map(a => (
                      <div
                        key={a.id}
                        className="flex items-center justify-between p-4 bg-slate-50 hover:bg-purple-50/50 rounded-2xl border border-slate-200/80 transition group"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-purple-100 text-purple-700 font-black text-sm flex items-center justify-center shrink-0">
                            {a.nombre.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="font-black text-sm text-slate-900 truncate">{a.nombre}</div>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 border border-purple-200 capitalize">
                                {a.parentesco}
                              </span>
                              {a.telefono && (
                                <span className="text-[11px] text-slate-500 font-medium">
                                  {a.telefono}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onOpenEditAuthorized(a, selectedClientDetail.id)}
                            className="p-2 text-slate-400 hover:text-blue-600 rounded-xl hover:bg-white transition border border-transparent hover:border-slate-200 cursor-pointer"
                            title="Editar datos de la persona autorizada"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenDeleteAuthorized(a, selectedClientDetail.id)}
                            className="p-2 text-slate-400 hover:text-red-600 rounded-xl hover:bg-white transition border border-transparent hover:border-slate-200 cursor-pointer"
                            title="Eliminar autorización"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: TARJETA VIP Y RESUMEN COMERCIAL */}
            {activeTab === 'vip' && (
              <div className="space-y-4 animate-in fade-in duration-150">
                {/* Tarjeta VIP */}
                <div className="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-md">
                  <div className="flex flex-col gap-6 xl:flex-row xl:items-center">
                    <div className="mx-auto w-full max-w-sm shrink-0">
                      <ClientVipCard cliente={selectedClientDetail} datosColmado={datosColmado} />
                    </div>
                    <div className="min-w-0 flex-1 space-y-3">
                      <div>
                        <div className="text-xs font-black uppercase tracking-wider text-slate-800">
                          Tarjeta VIP del Cliente
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-500">
                          Tarjeta física/digital con código QR y cuenta para identificación rápida al momento de fiar en el mostrador.
                        </p>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => void handleDescargarTarjetaVip(selectedClientDetail)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-blue-700 active:scale-95 cursor-pointer shadow-sm"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Descargar como Imagen (PNG)</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onOpenQrModal(selectedClientDetail)}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700 transition active:scale-95 cursor-pointer border border-slate-200"
                        >
                          <QrCode className="w-3.5 h-3.5 text-blue-600" />
                          <span>Ver Código QR</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Resumen Comercial de Cuenta */}
                <div className="bg-white rounded-3xl p-5 border border-slate-200/90 shadow-md">
                  <div className="flex items-center gap-2 mb-4 pb-3 border-b border-slate-100">
                    <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                      <ShoppingBag className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-black text-sm text-slate-900 leading-tight">Resumen Comercial de Cuenta</h4>
                      <p className="text-[10px] text-slate-400">Comportamiento financiero y volumen de compras</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100 flex justify-between items-center">
                      <span className="text-slate-500 font-bold">Total fiados registrados:</span>
                      <span className="font-black text-slate-900 text-sm">
                        {selectedClientHistory.filter(m => esFiadoReal(m)).length} compras
                      </span>
                    </div>

                    <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100 flex justify-between items-center">
                      <span className="text-slate-500 font-bold">Total abonos efectuados:</span>
                      <span className="font-black text-emerald-700 text-sm">
                        {selectedClientHistory.filter(m => m.tipo === 'Abono').length} pagos
                      </span>
                    </div>

                    <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100 flex justify-between items-center">
                      <span className="text-slate-500 font-bold">Monto total fiado histórico:</span>
                      <span className="font-black text-slate-900 text-sm">
                        {formatoMoneda(
                          selectedClientHistory
                            .filter(m => esFiadoReal(m))
                            .reduce((acc, m) => acc + m.monto, 0)
                        )}
                      </span>
                    </div>

                    <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100 flex justify-between items-center">
                      <span className="text-slate-500 font-bold">Monto total abonado histórico:</span>
                      <span className="font-black text-emerald-600 text-sm">
                        {formatoMoneda(
                          selectedClientHistory
                            .filter(m => m.tipo === 'Abono')
                            .reduce((acc, m) => acc + m.monto, 0)
                        )}
                      </span>
                    </div>

                    {selectedClientHistory.some(m => esCompraContado(m)) && (
                      <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100 flex justify-between items-center md:col-span-2">
                        <span className="text-slate-500 font-bold">Compras de contado en caja:</span>
                        <span className="font-black text-sky-600 text-sm">
                          {formatoMoneda(
                            selectedClientHistory
                              .filter(m => esCompraContado(m))
                              .reduce((acc, m) => acc + m.monto, 0)
                          )}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* COLUMNA DERECHA EN DESKTOP: ACCIONES Y FICHA DE CLIENTE (order-1 en móvil, order-2 en desktop, sticky) */}
          <div className="w-full lg:w-[380px] xl:w-[420px] shrink-0 order-1 lg:order-2 space-y-4 lg:sticky lg:top-5">
            {renderClientProfileCard()}
          </div>
        </div>
      </div>
    </div>
  </div>
);
};
