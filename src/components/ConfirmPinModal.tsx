import React, { useState, useEffect, useRef } from 'react';
import { X, ShieldCheck, Eye, EyeOff, Lock } from 'lucide-react';
import { store } from '../services/storeService';

export interface ConfirmPinModalProps {
  isOpen: boolean;
  titulo?: string;
  subtitulo?: string;
  accionTexto?: string;
  clienteId: number;
  onClose: () => void;
  onSuccess: () => void;
}

export const ConfirmPinModal: React.FC<ConfirmPinModalProps> = ({
  isOpen,
  titulo = 'Confirmar PIN de Seguridad',
  subtitulo = 'Ingresa tu PIN de 4 dígitos para autorizar cambios en las personas autorizadas.',
  accionTexto = 'Continuar',
  clienteId,
  onClose,
  onSuccess
}) => {
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setPin('');
      setError(null);
      setShowPin(false);
      // Foco inmediato al abrir
      setTimeout(() => {
        inputRef.current?.focus();
      }, 100);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleValidarPin = (pinParaValidar: string) => {
    if (pinParaValidar.length !== 4) {
      setError('El PIN debe tener 4 dígitos');
      return;
    }

    const esValido = store.verificarPinCliente(clienteId, pinParaValidar);
    if (esValido) {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(15);
      }
      setPin('');
      setError(null);
      onSuccess();
      onClose();
    } else {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate([50, 50, 50]);
      }
      setError('PIN incorrecto. Intenta de nuevo.');
      setPin('');
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.replace(/[^0-9]/g, '').slice(0, 4);
    setPin(val);
    setError(null);

    // Auto-validar al ingresar el 4to dígito
    if (val.length === 4) {
      handleValidarPin(val);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleValidarPin(pin);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
      <div className="w-full max-w-sm bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-100 animate-in zoom-in-95 duration-200">
        {/* Header con gradiente de seguridad */}
        <div className="bg-gradient-to-r from-purple-700 via-indigo-700 to-blue-700 p-5 text-white relative text-center">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center transition active:scale-95 cursor-pointer touch-manipulation"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center mx-auto mb-2 shadow-inner">
            <ShieldCheck className="w-6 h-6 text-emerald-300" />
          </div>
          <h3 className="font-black text-lg leading-tight">{titulo}</h3>
          <p className="text-xs text-indigo-100 mt-1 max-w-xs mx-auto leading-relaxed">
            {subtitulo}
          </p>
        </div>

        {/* Formulario */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 font-bold text-center animate-in fade-in duration-150">
              {error}
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide">
                PIN de 4 Dígitos
              </label>
              <button
                type="button"
                onClick={() => setShowPin(!showPin)}
                className="text-slate-400 hover:text-slate-600 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
              >
                {showPin ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{showPin ? 'Ocultar' : 'Ver'}</span>
              </button>
            </div>

            <div className="relative">
              <input
                ref={inputRef}
                type={showPin ? 'text' : 'password'}
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4}
                value={pin}
                onChange={handleInputChange}
                placeholder="••••"
                className="w-full px-4 py-3.5 bg-slate-50 border-2 border-slate-200 rounded-2xl text-center text-2xl font-mono font-black text-slate-900 tracking-widest focus:bg-white focus:border-indigo-600 focus:outline-hidden transition"
                required
                autoComplete="off"
              />
            </div>

            {/* Cajas visuales de 4 dígitos para mejor feedback */}
            <div className="flex justify-center gap-2 mt-3">
              {[0, 1, 2, 3].map(i => (
                <div
                  key={i}
                  className={`w-3 h-3 rounded-full transition-all duration-200 ${
                    pin.length > i
                      ? 'bg-indigo-600 scale-110 shadow-xs'
                      : 'bg-slate-200'
                  }`}
                />
              ))}
            </div>
          </div>

          <div className="text-[11px] text-slate-500 text-center flex items-center justify-center gap-1">
            <Lock className="w-3 h-3 text-slate-400" />
            <span>Verificación requerida para proteger tu cuenta</span>
          </div>

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-2xl text-sm transition active:scale-95 cursor-pointer touch-manipulation"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={pin.length !== 4}
              className="flex-1 py-3 bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white font-bold rounded-2xl text-sm shadow-md transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer touch-manipulation"
            >
              {accionTexto}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
