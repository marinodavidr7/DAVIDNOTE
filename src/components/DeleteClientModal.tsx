import React, { useState } from 'react';
import { X, Trash2, AlertTriangle, User, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { Cliente } from '../types';
import { formatoMoneda } from '../utils/paymentCycle';

interface DeleteClientModalProps {
  isOpen: boolean;
  onClose: () => void;
  cliente: Cliente | null;
  onConfirm: (id: number) => Promise<{ success: boolean; message?: string }>;
}

export const DeleteClientModal: React.FC<DeleteClientModalProps> = ({
  isOpen,
  onClose,
  cliente,
  onConfirm
}) => {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen || !cliente) return null;

  const tieneDeuda = (cliente.saldo || 0) > 0;

  const handleConfirm = async () => {
    setDeleting(true);
    setError('');
    try {
      const res = await onConfirm(cliente.id);
      if (!res.success) {
        setError(res.message || 'No se pudo eliminar el cliente.');
      } else {
        onClose();
      }
    } catch (err: any) {
      setError(err?.message || 'Error inesperado al eliminar el cliente.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-red-100 animate-in zoom-in-95 duration-200">
        {/* Header rojo / advertencia */}
        <div className="bg-gradient-to-r from-red-600 to-rose-700 p-5 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center text-white">
              <Trash2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-black text-lg leading-tight">Eliminar Cliente</h3>
              <p className="text-xs text-red-100">Acción irreversible</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition active:scale-95"
          >
            <X className="w-5 h-5 text-white" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-2xl text-xs font-bold text-red-700 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {/* Ficha del cliente a eliminar */}
          <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-slate-700 to-slate-900 text-white font-black text-base flex items-center justify-center shrink-0 shadow-xs">
              {cliente.nombre.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <h4 className="font-extrabold text-sm text-slate-900 truncate">
                {cliente.nombre}
                {cliente.apodo && (
                  <span className="text-xs font-bold text-indigo-600 ml-1.5">
                    "{cliente.apodo}"
                  </span>
                )}
              </h4>
              <p className="text-xs text-slate-500 font-medium">
                Tel: {cliente.telefono} · {cliente.numeroCuenta || `ID #${cliente.id}`}
              </p>
            </div>
          </div>

          {/* Alerta de Deuda Pendiente */}
          {tieneDeuda ? (
            <div className="p-4 bg-red-50 border-2 border-red-300 rounded-2xl space-y-2">
              <div className="flex items-center gap-2 text-red-700 font-black text-xs uppercase tracking-wide">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                <span>¡Atención: Cliente con Deuda Pendiente!</span>
              </div>
              <p className="text-xs text-red-800 leading-relaxed font-medium">
                Este cliente tiene un saldo pendiente de{' '}
                <strong className="text-red-900 font-black text-sm">
                  {formatoMoneda(cliente.saldo)}
                </strong>
                . Al eliminarlo, su cuenta se cerrará y los autorizados asociados quedarán desvinculados.
              </p>
            </div>
          ) : (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center gap-2.5 text-xs text-emerald-800">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>El cliente no tiene deuda pendiente (saldo RD$ 0.00).</span>
            </div>
          )}

          <p className="text-xs text-slate-500 leading-relaxed">
            ¿Confirmas que deseas eliminar permanentemente la cuenta de{' '}
            <strong className="text-slate-800 font-bold">{cliente.nombre}</strong>?
          </p>

          {/* Acciones */}
          <div className="flex items-center gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={deleting}
              className="flex-1 py-3 px-4 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 transition"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={deleting}
              className="flex-1 py-3 px-4 bg-red-600 hover:bg-red-700 active:scale-95 text-white font-bold rounded-xl text-xs shadow-md shadow-red-500/25 transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="w-4 h-4" />
              <span>{deleting ? 'Eliminando...' : 'Sí, Eliminar'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
