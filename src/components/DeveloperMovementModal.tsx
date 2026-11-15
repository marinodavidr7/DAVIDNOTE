import React, { useState, useEffect } from 'react';
import { X, ShieldAlert, Check, Trash2, Calendar, Clock, DollarSign, User, FileText, AlertTriangle } from 'lucide-react';
import { Movimiento, Cliente, Autorizado } from '../types';
import { store } from '../services/storeService';
import { timeSyncService } from '../services/timeSyncService';
import { formatoMoneda, obtenerFechaLocalIso } from '../utils/paymentCycle';

interface DeveloperMovementModalProps {
  isOpen: boolean;
  mode: 'crear' | 'editar';
  movimientoToEdit?: Movimiento | null;
  initialClienteId?: number;
  onClose: () => void;
  onSuccess: (msg: string) => void;
}

export const DeveloperMovementModal: React.FC<DeveloperMovementModalProps> = ({
  isOpen,
  mode,
  movimientoToEdit,
  initialClienteId,
  onClose,
  onSuccess
}) => {
  if (!isOpen || store.tienePortalActivo() || !store.canAdminManageRecords()) {
    return null;
  }

  const clientes = store.getClientesRaw();
  const [selectedClientId, setSelectedClientId] = useState<number>(() => {
    if (movimientoToEdit) return movimientoToEdit.idCliente;
    if (initialClienteId) return initialClienteId;
    return clientes[0]?.id || 1;
  });

  const [tipo, setTipo] = useState<'Fiado' | 'Abono'>('Fiado');
  const [monto, setMonto] = useState<string>('');
  const [fecha, setFecha] = useState<string>('');
  const [hora, setHora] = useState<string>('');
  const [idAutorizado, setIdAutorizado] = useState<number | null>(null);
  const [observaciones, setObservaciones] = useState<string>('');
  const [estadoFiado, setEstadoFiado] = useState<'pendiente' | 'pagado' | 'parcial'>('pendiente');
  const [montoPagadoParcial, setMontoPagadoParcial] = useState<string>('0');
  const [saldoPendienteParcial, setSaldoPendienteParcial] = useState<string>('0');

  const [confirmDelete, setConfirmDelete] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Inicializar campos según modo
  useEffect(() => {
    if (mode === 'editar' && movimientoToEdit) {
      setSelectedClientId(movimientoToEdit.idCliente);
      setTipo(movimientoToEdit.tipo);
      setMonto(String(movimientoToEdit.monto || ''));
      setObservaciones(movimientoToEdit.observaciones || '');
      setIdAutorizado(movimientoToEdit.idAutorizado ?? null);

      if (movimientoToEdit.pagado) {
        setEstadoFiado('pagado');
      } else if ((movimientoToEdit.montoPagado || 0) > 0) {
        setEstadoFiado('parcial');
        setMontoPagadoParcial(String(movimientoToEdit.montoPagado || 0));
        setSaldoPendienteParcial(String(movimientoToEdit.saldoPendiente || 0));
      } else {
        setEstadoFiado('pendiente');
      }

      // Parsear fecha y hora existentes
      try {
        const d = new Date(movimientoToEdit.fechaHora);
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        const hh = String(d.getHours()).padStart(2, '0');
        const min = String(d.getMinutes()).padStart(2, '0');
        setFecha(`${yyyy}-${mm}-${dd}`);
        setHora(`${hh}:${min}`);
      } catch {
        const now = timeSyncService.now();
        setFecha(obtenerFechaLocalIso(now));
        setHora('12:00');
      }
    } else {
      // Modo crear
      setSelectedClientId(initialClienteId || clientes[0]?.id || 1);
      setTipo('Fiado');
      setMonto('');
      setObservaciones('');
      setIdAutorizado(null);
      setEstadoFiado('pendiente');
      setMontoPagadoParcial('0');
      setSaldoPendienteParcial('0');

      const now = timeSyncService.now();
      const yyyy = now.getFullYear();
      const mm = String(now.getMonth() + 1).padStart(2, '0');
      const dd = String(now.getDate()).padStart(2, '0');
      const hh = String(now.getHours()).padStart(2, '0');
      const min = String(now.getMinutes()).padStart(2, '0');
      setFecha(`${yyyy}-${mm}-${dd}`);
      setHora(`${hh}:${min}`);
    }
    setConfirmDelete(false);
    setErrorMsg(null);
  }, [isOpen, mode, movimientoToEdit, initialClienteId]);

  if (!isOpen) return null;

  const clientSelected = clientes.find(c => c.id === Number(selectedClientId));
  const autorizados = clientSelected ? store.getAutorizadosDeCliente(clientSelected.id) : [];

  // Cuando cambia monto o estado parcial, actualizar cálculos
  const handleMontoChange = (val: string) => {
    setMonto(val);
    const mNum = parseFloat(val) || 0;
    if (estadoFiado === 'parcial') {
      const pNum = parseFloat(montoPagadoParcial) || 0;
      setSaldoPendienteParcial(String(Math.max(0, mNum - pNum)));
    }
  };

  const handleMontoPagadoParcialChange = (val: string) => {
    setMontoPagadoParcial(val);
    const mNum = parseFloat(monto) || 0;
    const pNum = parseFloat(val) || 0;
    setSaldoPendienteParcial(String(Math.max(0, mNum - pNum)));
  };

  // Construir timestamp ISO respetando la hora y zona local del dispositivo
  const construirIsoTimestamp = (): string => {
    if (!fecha) return timeSyncService.nowIso();
    const horaFinal = hora || '12:00';
    const localDate = new Date(`${fecha}T${horaFinal}:00`);
    if (!isNaN(localDate.getTime())) {
      return localDate.toISOString();
    }
    return timeSyncService.nowIso();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const montoNum = parseFloat(monto);
    if (isNaN(montoNum) || montoNum <= 0) {
      setErrorMsg('Por favor ingrese un monto válido mayor a 0');
      return;
    }

    setLoading(true);
    try {
      const fechaHoraIso = construirIsoTimestamp();
      let pagadoFinal = false;
      let saldoPendienteFinal = montoNum;
      let montoPagadoFinal = 0;

      if (tipo === 'Fiado') {
        if (estadoFiado === 'pagado') {
          pagadoFinal = true;
          saldoPendienteFinal = 0;
          montoPagadoFinal = montoNum;
        } else if (estadoFiado === 'parcial') {
          pagadoFinal = false;
          montoPagadoFinal = Math.min(montoNum, parseFloat(montoPagadoParcial) || 0);
          saldoPendienteFinal = Math.max(0, montoNum - montoPagadoFinal);
          if (saldoPendienteFinal === 0) pagadoFinal = true;
        } else {
          pagadoFinal = false;
          saldoPendienteFinal = montoNum;
          montoPagadoFinal = 0;
        }
      }

      if (mode === 'crear') {
        const res = await store.developerCrearMovimiento({
          idCliente: Number(selectedClientId),
          tipo,
          monto: montoNum,
          fechaHora: fechaHoraIso,
          idAutorizado,
          observaciones,
          pagado: pagadoFinal,
          saldoPendiente: saldoPendienteFinal,
          montoPagado: montoPagadoFinal
        });

        if (res.success) {
          onSuccess(
            store.isDeveloperSession()
              ? `Movimiento creado con éxito (#${res.idMov}) sin dejar auditoría.`
              : `Movimiento #${res.idMov} creado y registrado en Auditoría.`
          );
          onClose();
        } else {
          setErrorMsg(res.message || 'Error al crear movimiento');
        }
      } else if (mode === 'editar' && movimientoToEdit) {
        const res = await store.developerEditarMovimiento(movimientoToEdit.idMov, {
          monto: montoNum,
          fechaHora: fechaHoraIso,
          observaciones,
          idAutorizado,
          pagado: pagadoFinal,
          saldoPendiente: saldoPendienteFinal,
          montoPagado: montoPagadoFinal
        });

        if (res.success) {
          onSuccess(
            store.isDeveloperSession()
              ? `Movimiento #${movimientoToEdit.idMov} actualizado con éxito sin dejar auditoría.`
              : `Movimiento #${movimientoToEdit.idMov} actualizado y registrado en Auditoría.`
          );
          onClose();
        } else {
          setErrorMsg(res.message || 'Error al actualizar movimiento');
        }
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error inesperado procesando la acción');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!movimientoToEdit) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await store.developerEliminarMovimiento(movimientoToEdit.idMov);
      if (res.success) {
        onSuccess(
          store.isDeveloperSession()
            ? `Movimiento #${movimientoToEdit.idMov} eliminado y saldo revertido sin dejar rastros.`
            : `Movimiento #${movimientoToEdit.idMov} eliminado, saldo revertido y registrado en Auditoría.`
        );
        onClose();
      } else {
        setErrorMsg(res.message || 'Error al eliminar movimiento');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error al eliminar movimiento');
    } finally {
      setLoading(false);
    }
  };

  const isDev = store.isDeveloperSession();

  return (
    <div className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-black/60 backdrop-blur-xs p-0 lg:p-4">
      <div className="w-full max-w-lg bg-white rounded-t-3xl lg:rounded-3xl shadow-2xl overflow-hidden animate-in slide-in-from-bottom lg:zoom-in-95 duration-200 max-h-[92vh] flex flex-col">
        {/* Header dinámico: Super Dev vs Administrador con Auditoría */}
        <div
          className={`p-4 sm:p-5 bg-gradient-to-r ${
            isDev ? 'from-purple-800 via-indigo-900 to-slate-900' : 'from-blue-700 via-indigo-800 to-slate-900'
          } text-white relative`}
        >
          <button
            onClick={onClose}
            className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-2 mb-1">
            <span
              className={`px-2 py-0.5 rounded-full border text-[10px] font-mono font-bold tracking-wider uppercase flex items-center gap-1 ${
                isDev
                  ? 'bg-purple-500/30 border-purple-400/40 text-purple-200'
                  : 'bg-blue-500/30 border-blue-300/40 text-blue-100'
              }`}
            >
              <ShieldAlert className={`w-3 h-3 ${isDev ? 'text-purple-300' : 'text-blue-200'}`} />
              {isDev ? 'Desarrollador Silencioso' : 'Administrador · Con Auditoría'}
            </span>
            <span className="text-[10px] text-white/75">
              {isDev ? 'Sin auditoría visible' : 'Cada cambio deja registro'}
            </span>
          </div>
          <h3 className="text-lg font-black tracking-tight text-white">
            {mode === 'crear' ? 'Crear Movimiento Manual / Retroactivo' : `Editar Movimiento #${movimientoToEdit?.idMov}`}
          </h3>
          <p className="text-xs text-white/80 mt-0.5">
            {mode === 'crear'
              ? 'Inserta un fiado o abono con cualquier fecha y estado deseado.'
              : isDev
              ? 'Modifica montos, fechas o estados directamente.'
              : 'Edita montos, fechas o estados. Toda modificación o eliminación queda registrada en Auditoría.'}
          </p>
        </div>

        {/* Formulario */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1">
          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Selector de Cliente */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Cliente
            </label>
            {mode === 'crear' ? (
              <select
                value={selectedClientId}
                onChange={(e) => setSelectedClientId(Number(e.target.value))}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500"
              >
                {clientes.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.nombre} {c.apodo ? `("${c.apodo}")` : ''} — Saldo: {formatoMoneda(c.saldo)}
                  </option>
                ))}
              </select>
            ) : (
              <div className="p-2.5 bg-slate-100 rounded-xl text-xs sm:text-sm font-bold text-slate-800 flex items-center justify-between">
                <span>{clientSelected?.nombre} {clientSelected?.apodo ? `("${clientSelected.apodo}")` : ''}</span>
                <span className="text-xs font-mono text-slate-500">Saldo actual: {formatoMoneda(clientSelected?.saldo || 0)}</span>
              </div>
            )}
          </div>

          {/* Tipo de Movimiento */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                Tipo
              </label>
              {mode === 'crear' ? (
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setTipo('Fiado')}
                    className={`py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      tipo === 'Fiado' ? 'bg-red-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Fiado
                  </button>
                  <button
                    type="button"
                    onClick={() => setTipo('Abono')}
                    className={`py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      tipo === 'Abono' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Abono
                  </button>
                </div>
              ) : (
                <div className={`py-2 px-3 rounded-xl text-xs font-black ${tipo === 'Fiado' ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}>
                  {tipo}
                </div>
              )}
            </div>

            {/* Monto */}
            <div>
              <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                Monto (RD$)
              </label>
              <div className="relative">
                <span className="absolute left-3 top-2.5 text-xs font-bold text-slate-400">RD$</span>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={monto}
                  onChange={(e) => handleMontoChange(e.target.value)}
                  placeholder="0.00"
                  className="w-full pl-10 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-black text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>
            </div>
          </div>

          {/* Fecha y Hora Personalizadas */}
          <div className="p-3 bg-purple-50/60 border border-purple-100 rounded-2xl space-y-2">
            <div className="text-[11px] font-bold text-purple-900 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-purple-600" />
              <span>Fecha y Hora del Movimiento (Hora de RD)</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-0.5">Fecha</label>
                <input
                  type="date"
                  required
                  value={fecha}
                  onChange={(e) => setFecha(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-purple-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-0.5">Hora (24h/12h)</label>
                <input
                  type="time"
                  required
                  value={hora}
                  onChange={(e) => setHora(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-1 focus:ring-purple-500"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const now = timeSyncService.now();
                const yyyy = now.getFullYear();
                const mm = String(now.getMonth() + 1).padStart(2, '0');
                const dd = String(now.getDate()).padStart(2, '0');
                const hh = String(now.getHours()).padStart(2, '0');
                const min = String(now.getMinutes()).padStart(2, '0');
                setFecha(`${yyyy}-${mm}-${dd}`);
                setHora(`${hh}:${min}`);
              }}
              className="text-[10px] text-purple-700 hover:text-purple-900 font-bold underline cursor-pointer"
            >
              Usar fecha y hora actual exacta
            </button>
          </div>

          {/* Autorizado (solo para Fiado) */}
          {tipo === 'Fiado' && (
            <div>
              <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                Comprado / Retirado por
              </label>
              <select
                value={idAutorizado || 0}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setIdAutorizado(val === 0 ? null : val);
                }}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500"
              >
                <option value={0}>Titular ({clientSelected?.nombre || 'Cliente'})</option>
                {autorizados.map(a => (
                  <option key={a.id} value={a.id}>
                    {a.nombre} ({a.parentesco || 'Autorizado'})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Cambiar Estado del Movimiento (Exclusivo Fiados) */}
          {tipo === 'Fiado' && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
              <label className="block text-[11px] font-black text-slate-700 uppercase tracking-wider">
                Estado del Fiado
              </label>
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-white border border-slate-200 rounded-xl">
                <button
                  type="button"
                  onClick={() => setEstadoFiado('pendiente')}
                  className={`py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                    estadoFiado === 'pendiente'
                      ? 'bg-amber-500 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Pendiente
                </button>
                <button
                  type="button"
                  onClick={() => setEstadoFiado('pagado')}
                  className={`py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                    estadoFiado === 'pagado'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Pagado
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEstadoFiado('parcial');
                    const mNum = parseFloat(monto) || 0;
                    setMontoPagadoParcial(String(Math.round((mNum / 2) * 100) / 100));
                    setSaldoPendienteParcial(String(Math.round((mNum / 2) * 100) / 100));
                  }}
                  className={`py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                    estadoFiado === 'parcial'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Parcial
                </button>
              </div>

              {estadoFiado === 'parcial' && (
                <div className="grid grid-cols-2 gap-2 pt-1 animate-in fade-in duration-150">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase mb-0.5">Monto Pagado</label>
                    <input
                      type="number"
                      step="0.01"
                      value={montoPagadoParcial}
                      onChange={(e) => handleMontoPagadoParcialChange(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-emerald-700"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase mb-0.5">Resta Pendiente</label>
                    <input
                      type="number"
                      step="0.01"
                      value={saldoPendienteParcial}
                      onChange={(e) => setSaldoPendienteParcial(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-amber-700"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Observaciones */}
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Observaciones / Detalle
            </label>
            <textarea
              rows={2}
              value={observaciones}
              onChange={(e) => setObservaciones(e.target.value)}
              placeholder="Ej. Arroz, aceite y salami..."
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div>

          {/* Botones de acción */}
          <div className="pt-2 space-y-2">
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-purple-700 hover:bg-purple-800 disabled:opacity-50 text-white font-bold rounded-2xl text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md shadow-purple-900/20 transition active:scale-98 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{loading ? 'Guardando...' : mode === 'crear' ? 'Crear Movimiento' : 'Guardar Cambios'}</span>
            </button>

            {mode === 'editar' && movimientoToEdit && (
              <div>
                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="w-full py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition active:scale-98 cursor-pointer border border-rose-200"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Eliminar este movimiento</span>
                  </button>
                ) : (
                  <div className="p-3 bg-rose-50 border border-rose-300 rounded-2xl space-y-2 animate-in fade-in duration-150">
                    <p className="text-[11px] font-bold text-rose-800 leading-tight">
                      {isDev
                        ? '¿Confirmar eliminación? Se revertirá el saldo del cliente automáticamente y se purgará de Supabase sin dejar auditoría.'
                        : '¿Confirmar eliminación? Se revertirá el saldo del cliente automáticamente y quedará registro permanente en Auditoría.'}
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={loading}
                        onClick={handleDelete}
                        className="flex-1 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl transition cursor-pointer"
                      >
                        {loading ? 'Eliminando...' : 'Sí, eliminar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="px-3 py-2 bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
