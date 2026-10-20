import React, { useState, useEffect } from 'react';
import { RotateCw } from 'lucide-react';
import QRCode from 'qrcode';
import { ClienteCalculado, DatosColmado, generarNumeroCuentaCliente } from '../types';

interface ClientVipCardProps {
  cliente: ClienteCalculado;
  datosColmado: DatosColmado;
  initialFlipped?: boolean;
}

export const ClientVipCard: React.FC<ClientVipCardProps> = ({
  cliente,
  datosColmado,
  initialFlipped = false
}) => {
  const [isFlipped, setIsFlipped] = useState(initialFlipped);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const numeroCuenta = cliente.numeroCuenta || generarNumeroCuentaCliente(cliente.id);

  useEffect(() => {
    if (!cliente) return;

    const payload = JSON.stringify({
      tipo: 'CLIENTE_COLMADO_DAVID',
      id: cliente.id,
      nombre: cliente.nombre,
      telefono: cliente.telefono,
      numeroCuenta,
      apodo: cliente.apodo || '',
      codigoQR: cliente.codigoQR || `QR-${cliente.id}-${cliente.telefono}`
    });

    QRCode.toDataURL(payload, {
      width: 280,
      margin: 1,
      color: {
        dark: '#1e3a8a',
        light: '#ffffff'
      }
    })
      .then(url => setQrDataUrl(url))
      .catch(err => console.error('Error generando QR del reverso:', err));
  }, [cliente, numeroCuenta]);

  const handleToggleFlip = () => {
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      try {
        navigator.vibrate(15);
      } catch {}
    }
    setIsFlipped(prev => !prev);
  };

  return (
    <div className="space-y-2 select-none">
      <div
        onClick={handleToggleFlip}
        role="button"
        tabIndex={0}
        aria-label={isFlipped ? 'Mostrar frente de la tarjeta' : 'Mostrar reverso de la tarjeta con QR'}
        onKeyDown={e => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleToggleFlip();
          }
        }}
        style={{ perspective: '1200px' }}
        className="w-full cursor-pointer focus:outline-hidden"
      >
        <div
          style={{
            transformStyle: 'preserve-3d',
            transition: 'transform 0.7s cubic-bezier(0.4, 0.2, 0.2, 1)',
            transform: isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)'
          }}
          className="relative aspect-[1.6/1] w-full rounded-3xl shadow-2xl"
        >
          {/* ========================================================= */}
          {/* FRENTE DE LA TARJETA (Diseño Original Limpio)             */}
          {/* ========================================================= */}
          <div
            style={{
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden'
            }}
            className="absolute inset-0 w-full h-full rounded-3xl overflow-hidden p-6 sm:p-7 text-white flex flex-col justify-between bg-blue-600"
          >
            {/* Onda Naranja Curva de Fondo */}
            <svg
              className="absolute inset-0 w-full h-full pointer-events-none"
              preserveAspectRatio="none"
              viewBox="0 0 100 100"
            >
              <path d="M 0 62 Q 50 78 100 66 L 100 100 L 0 100 Z" fill="#ff5722" />
            </svg>

            {/* Fila Superior: Chip, Contactless y Nombre del Negocio */}
            <div className="relative z-10 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                {/* Chip */}
                <div className="w-11 h-8 rounded-lg bg-gradient-to-br from-amber-300 via-amber-200 to-yellow-500 border border-amber-400/80 shadow-xs flex items-center justify-center p-1 relative">
                  <div className="w-full h-full border border-amber-600/30 rounded-xs flex flex-col justify-around">
                    <div className="border-t border-amber-600/30"></div>
                    <div className="border-t border-amber-600/30"></div>
                  </div>
                </div>
                {/* Símbolo Contactless */}
                <svg
                  className="w-6 h-6 text-white/90"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                >
                  <path d="M8.5 16.5a5 5 0 0 1 0-7" />
                  <path d="M12 19a8.5 8.5 0 0 0 0-14" />
                  <path d="M15.5 21.5a12 12 0 0 0 0-19" />
                </svg>
              </div>

              <div className="text-[11px] sm:text-xs font-black tracking-widest text-white/95 uppercase">
                {datosColmado.nombre || 'SÚPER COLMADO DAVID'}
              </div>
            </div>

            {/* Fila Inferior: Titular, Código y Marca Débito DAVID */}
            <div className="relative z-10 flex items-end justify-between pt-4">
              <div>
                <div className="text-[9px] font-bold text-orange-100 uppercase tracking-wider">
                  TITULAR
                </div>
                <div className="text-base sm:text-lg font-black text-white tracking-wide uppercase leading-tight truncate max-w-[200px] lg:max-w-xs">
                  {cliente.nombre}
                </div>
                <div className="text-[11px] font-mono font-bold text-white tracking-widest mt-0.5">
                  {numeroCuenta}
                </div>
              </div>

              <div className="text-right">
                <div className="text-[8px] font-black text-white/90 uppercase tracking-widest">
                  DÉBITO
                </div>
                <div className="text-xl sm:text-2xl font-black italic text-white tracking-tighter leading-none mt-0.5">
                  Comercio
                </div>
              </div>
            </div>
          </div>

          {/* ========================================================= */}
          {/* PARTE DE ATRÁS (REVERSO CON QR E INFORMACIÓN DB)          */}
          {/* ========================================================= */}
          <div
            style={{
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
              transform: 'rotateY(180deg)'
            }}
            className="absolute inset-0 w-full h-full rounded-3xl overflow-hidden bg-gradient-to-br from-blue-700 via-blue-800 to-indigo-950 text-white flex flex-col justify-between"
          >
            {/* Onda Naranja Inferior Sutil */}
            <svg
              className="absolute inset-0 w-full h-full pointer-events-none opacity-85"
              preserveAspectRatio="none"
              viewBox="0 0 100 100"
            >
              <path d="M 0 76 Q 50 88 100 78 L 100 100 L 0 100 Z" fill="#ff5722" />
            </svg>

            {/* Banda Magnética Superior */}
            <div className="relative z-10 w-full h-7 sm:h-9 bg-slate-950/90 mt-3 sm:mt-4 flex items-center justify-between px-5">
              <span className="text-[8px] sm:text-[9px] font-mono tracking-widest text-slate-300 uppercase">
                TARJETA DE CRÉDITO / FIADO AUTORIZADO
              </span>
              <span className="text-[9px] font-mono font-bold text-amber-300">
                {numeroCuenta}
              </span>
            </div>

            {/* Centro del Reverso: QR + Información */}
            <div className="relative z-10 flex-1 px-5 sm:px-6 py-2 flex items-center gap-3.5 sm:gap-5 min-h-0">
              {/* Código QR del Cliente */}
              <div className="bg-white p-1.5 sm:p-2 rounded-2xl shadow-lg shrink-0 flex flex-col items-center justify-center">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`QR de ${cliente.nombre}`}
                    className="w-20 h-20 sm:w-28 sm:h-28 rounded-lg object-contain"
                  />
                ) : (
                  <div className="w-20 h-20 sm:w-28 sm:h-28 flex items-center justify-center text-slate-400 text-[10px]">
                    QR...
                  </div>
                )}
              </div>

              {/* Informaciones de la Tarjeta */}
              <div className="flex-1 min-w-0 space-y-1.5 text-left">
                <div>
                  <div className="text-[8px] sm:text-[9px] font-bold text-blue-200 uppercase tracking-wider">
                    Titular Autorizado
                  </div>
                  <div className="text-xs sm:text-sm font-black text-white uppercase truncate">
                    {cliente.nombre}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1 text-[9px] sm:text-[10px] text-blue-100">
                  <div>
                    <span className="text-blue-300 block text-[8px] uppercase font-bold">Teléfono</span>
                    <span className="font-mono font-bold text-white">{cliente.telefono}</span>
                  </div>
                  <div>
                    <span className="text-blue-300 block text-[8px] uppercase font-bold">Ciclo Pago</span>
                    <span className="font-bold text-amber-300">Días {cliente.diasPago || '15,30'}</span>
                  </div>
                </div>

                <div className="pt-1 border-t border-white/15">
                  <p className="text-[9px] sm:text-[11px] font-black text-white leading-snug">
                    Esta tarjeta es emitida por DB (David&apos;s Business Group)
                  </p>
                  <p className="text-[8px] sm:text-[9px] text-blue-100/90 leading-tight mt-0.5">
                    Uso personal e intransferible en {datosColmado.nombre} · Tel: {datosColmado.telefono}
                  </p>
                </div>
              </div>
            </div>

            {/* Pie del Reverso */}
            <div className="relative z-10 px-5 sm:px-6 pb-2.5 sm:pb-3 flex items-center justify-between text-[9px] sm:text-[10px] font-bold text-white">
              <span>DB · David&apos;s Business Group</span>
              <span className="flex items-center gap-1 text-white/95">
                <RotateCw className="w-3 h-3" />
                Toca para girar
              </span>
            </div>
          </div>
        </div>
      </div>

      <p className="text-center text-[11px] text-slate-400 font-semibold flex items-center justify-center gap-1.5">
        <RotateCw className="w-3 h-3 text-blue-600" />
        <span>
          {isFlipped
            ? 'Toca la tarjeta para volver al frente'
            : 'Toca la tarjeta para girarla y ver el QR en la parte de atrás'}
        </span>
      </p>
    </div>
  );
};
