import React from 'react';
import { ShoppingBag, ArrowDownLeft, Receipt } from 'lucide-react';
import { Movimiento } from '../types';

export interface MovimientoRowProps {
  movimiento: Movimiento;
  showClientBalance?: boolean;
  onOpenReceipt: (movimiento: Movimiento) => void;
}

export function formatMovimientoFecha(fechaHoraIso?: string, fechaTextoFallback?: string): string {
  if (!fechaHoraIso) return fechaTextoFallback || '';
  try {
    const d = new Date(fechaHoraIso);
    if (Number.isNaN(d.getTime())) return fechaTextoFallback || '';
    const hoy = new Date();
    if (d.toDateString() === hoy.toDateString()) return 'Hoy';
    const ayer = new Date();
    ayer.setDate(ayer.getDate() - 1);
    if (d.toDateString() === ayer.toDateString()) return 'Ayer';
    const day = d.getDate();
    const month = d.toLocaleDateString('es-DO', { month: 'short' }).replace('.', '').trim().toLowerCase();
    const currentYear = hoy.getFullYear();
    if (d.getFullYear() !== currentYear) {
      return `${day} ${month} ${d.getFullYear()}`;
    }
    return `${day} ${month}`;
  } catch {
    return fechaTextoFallback || '';
  }
}

export function formatMovimientoHora(fechaHoraIso?: string, horaFallback?: string): string {
  if (fechaHoraIso) {
    try {
      const d = new Date(fechaHoraIso);
      if (!Number.isNaN(d.getTime())) {
        return d.toLocaleTimeString('es-DO', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
          timeZone: 'America/Santo_Domingo'
        });
      }
    } catch {}
  }
  return horaFallback || '';
}

export const MovimientoRow: React.FC<MovimientoRowProps> = ({
  movimiento: m,
  showClientBalance = true,
  onOpenReceipt
}) => {
  const esAbono = m.tipo === 'Abono';
  const esPagado = Boolean(m.pagado);

  // Colores por estado (usar siempre los mismos):
  // - Abono: ícono #059669 sobre #E6F8F0, monto #059669 con "+"
  // - Compra a crédito pendiente: ícono #DC2626 sobre #FEE2E2, monto #DC2626 con "-", estado "Pendiente" en #B45309
  // - Compra a crédito pagada: ícono y monto en #64748B sobre #F1F5F9, sin signo, estado "Pagada" en #166534
  const iconConfig = esAbono
    ? {
        bg: 'bg-[#E6F8F0]',
        icon: <ArrowDownLeft className="w-[18px] h-[18px] text-[#059669]" />
      }
    : !esPagado
    ? {
        bg: 'bg-[#FEE2E2]',
        icon: <ShoppingBag className="w-[18px] h-[18px] text-[#DC2626]" />
      }
    : {
        bg: 'bg-[#F1F5F9]',
        icon: <ShoppingBag className="w-[18px] h-[18px] text-[#64748B]" />
      };

  const titulo = esAbono ? 'Abono en efectivo' : 'Compra a crédito';

  const fechaTexto = formatMovimientoFecha(m.fechaHora, m.fechaTexto);
  const horaTexto = formatMovimientoHora(m.fechaHora, m.hora);
  const fechaHora = [fechaTexto, horaTexto].filter(Boolean).join(' · ');

  const montoColorClass = esAbono
    ? 'text-[#059669]'
    : !esPagado
    ? 'text-[#DC2626]'
    : 'text-[#64748B]';

  const getMontoTexto = () => {
    if (!showClientBalance) {
      if (esAbono) return '+RD$ ••••••';
      if (!esPagado) return '-RD$ ••••••';
      return 'RD$ ••••••';
    }
    const val = m.monto.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    if (esAbono) return `+RD$ ${val}`;
    if (!esPagado) return `-RD$ ${val}`;
    return `RD$ ${val}`;
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpenReceipt(m)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpenReceipt(m);
        }
      }}
      className="min-h-[62px] px-[14px] py-[10px] flex items-center gap-[10px] cursor-pointer touch-manipulation hover:bg-slate-50/70 active:bg-slate-100/60 transition-colors"
    >
      {/* 1. Ícono: cuadro de 38px, radius 12px, ícono de 18px */}
      <div
        className={`w-[38px] h-[38px] rounded-[12px] flex items-center justify-center shrink-0 ${iconConfig.bg}`}
      >
        {iconConfig.icon}
      </div>

      {/* 2. Texto flexible, min-width: 0 */}
      <div className="min-w-0 flex-1 flex flex-col justify-center">
        <div className="text-[14px] font-medium text-[#0F172A] leading-tight truncate">
          {titulo}
        </div>
        <div className="text-[12px] text-[#64748B] leading-tight truncate mt-0.5 flex items-center gap-1">
          <span className="truncate">{fechaHora}</span>
          {!esAbono && (
            <>
              <span>·</span>
              {!esPagado ? (
                <span className="text-[#B45309] font-medium shrink-0">Pendiente</span>
              ) : (
                <span className="text-[#166534] font-medium shrink-0">Pagada</span>
              )}
            </>
          )}
        </div>
      </div>

      {/* 3. Bloque de monto a la derecha */}
      <div className="shrink-0 text-right flex flex-col items-end justify-center">
        <div
          className={`text-[14px] font-medium whitespace-nowrap tabular-nums text-right leading-tight ${montoColorClass}`}
        >
          {getMontoTexto()}
        </div>
        <div className="flex items-center justify-end gap-1 text-[11px] text-[#2563EB] mt-1">
          <Receipt className="w-3 h-3 text-[#2563EB] shrink-0" />
          <span>Recibo</span>
        </div>
      </div>
    </div>
  );
};
