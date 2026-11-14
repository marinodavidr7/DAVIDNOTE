import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Scale, DollarSign, X, Check, AlertTriangle, RotateCcw } from 'lucide-react';
import { ErpProducto } from './ProductFormModal';

export interface BalanzaConfirmData {
  producto: ErpProducto;
  peso: number; // Cantidad en unidades de peso (libras/kg) para descontar de stock
  total: number; // Monto monetario total en RD$
  precioUnitario: number; // Precio por libra/kg
  modo: 'dinero' | 'peso';
  montoSolicitado?: number;
  modoAdicion?: 'reemplazar' | 'sumar';
}

interface BalanzaDigitalModalProps {
  open: boolean;
  producto: ErpProducto | null;
  pesoActualEnCarrito?: number;
  onClose: () => void;
  onConfirm: (data: BalanzaConfirmData) => void;
}

/**
 * Detecta si un producto se comercializa por peso / libra / balanza
 */
export function esProductoPorPeso(
  prod: { unidad_medida?: string; nombre?: string; es_pesable?: boolean } | undefined | null
): boolean {
  if (!prod) return false;
  if ((prod as any).es_pesable === true) return true;
  const u = (prod.unidad_medida || '').toLowerCase().trim();
  if (['libra', 'libras', 'lb', 'lbs', 'kg', 'kilo', 'kilos', 'kilogramo', 'onza', 'oz', 'gramo', 'gr'].includes(u)) {
    return true;
  }
  if (u.includes('lib') || u.includes('kg') || u.includes('kilo')) {
    return true;
  }
  return false;
}

export const BalanzaDigitalModal: React.FC<BalanzaDigitalModalProps> = ({
  open,
  producto,
  pesoActualEnCarrito = 0,
  onClose,
  onConfirm,
}) => {
  // Modo de ingreso: 'dinero' (RD$ 50 de queso) o 'peso' (1.5 libras)
  const [modo, setModo] = useState<'dinero' | 'peso'>('dinero');
  const [inputValue, setInputValue] = useState<string>('');
  const [modoAdicion, setModoAdicion] = useState<'sumar' | 'reemplazar'>('sumar');

  const inputRef = useRef<HTMLInputElement>(null);

  // Inicializar al abrir
  useEffect(() => {
    if (open && producto) {
      // Si el cliente pide dinero habitualmente, por defecto abrimos en 'dinero'
      setModo('dinero');
      setInputValue('50'); // Sugerencia inicial común: RD$ 50
      setModoAdicion(pesoActualEnCarrito > 0 ? 'sumar' : 'reemplazar');
      setTimeout(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      }, 80);
    }
  }, [open, producto, pesoActualEnCarrito]);

  if (!open || !producto) return null;

  const precioUnitario = Number(producto.precio || 0);
  const stockDisponible = Number(producto.stock || 0);
  const unidadMedida = producto.unidad_medida || 'Libra';

  // Cálculos matemáticos en tiempo real
  const parsedInput = parseFloat(inputValue) || 0;

  let pesoCalculado = 0;
  let totalCalculado = 0;

  if (modo === 'dinero') {
    const dinero = parsedInput;
    totalCalculado = Math.max(0, dinero);
    pesoCalculado = precioUnitario > 0 ? totalCalculado / precioUnitario : 0;
  } else {
    pesoCalculado = Math.max(0, parsedInput);
    totalCalculado = Math.round(pesoCalculado * precioUnitario * 100) / 100;
  }

  // Peso final a descontar del stock si se confirma
  const pesoFinalDeduccion =
    pesoActualEnCarrito > 0 && modoAdicion === 'sumar'
      ? pesoActualEnCarrito + pesoCalculado
      : pesoCalculado;

  const excedeStock = stockDisponible > 0 && pesoFinalDeduccion > stockDisponible;

  // Manejo de teclado en pantalla
  const handleKeypadPress = (val: string) => {
    if (val === 'C') {
      setInputValue('');
      return;
    }
    if (val === 'backspace') {
      setInputValue((prev) => prev.slice(0, -1));
      return;
    }
    if (val === '.') {
      if (!inputValue.includes('.')) {
        setInputValue((prev) => (prev === '' ? '0.' : prev + '.'));
      }
      return;
    }
    // Números
    setInputValue((prev) => {
      if (prev === '0' && val !== '.') return val;
      return prev + val;
    });
  };

  const handleSelectPreset = (val: number) => {
    setInputValue(val.toString());
  };

  const handleConfirm = () => {
    if (pesoCalculado <= 0) return;

    onConfirm({
      producto,
      peso: Math.round(pesoCalculado * 10000) / 10000,
      total: Math.round(totalCalculado * 100) / 100,
      precioUnitario,
      modo,
      montoSolicitado: modo === 'dinero' ? totalCalculado : undefined,
      modoAdicion: pesoActualEnCarrito > 0 ? modoAdicion : undefined,
    });
  };

  // Botones de dinero rápido en pesos dominicanos
  const presetDinero = [20, 25, 30, 50, 75, 100, 150, 200, 250, 300, 500];

  // Fracciones comunes en colmados dominicanos (libras)
  const presetPeso = [
    { label: '¼ lb', val: 0.25 },
    { label: '⅓ lb', val: 0.33 },
    { label: '½ lb', val: 0.5 },
    { label: '¾ lb', val: 0.75 },
    { label: '1 lb', val: 1.0 },
    { label: '1 ¼ lb', val: 1.25 },
    { label: '1 ½ lb', val: 1.5 },
    { label: '2 lb', val: 2.0 },
    { label: '3 lb', val: 3.0 },
    { label: '5 lb', val: 5.0 },
  ];

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(5, 10, 20, 0.88)',
        backdropFilter: 'blur(10px)',
        zIndex: 10500,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        boxSizing: 'border-box',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 620,
          background: 'linear-gradient(180deg, #0e1628 0%, #090e1b 100%)',
          borderRadius: 22,
          border: '1px solid #1e2c4a',
          boxShadow: '0 25px 60px rgba(0,0,0,0.85), 0 0 30px rgba(16, 185, 129, 0.15)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          color: '#f8fafc',
          fontFamily: 'system-ui, -apple-system, sans-serif',
        }}
      >
        {/* Cabecera de la Balanza */}
        <div
          style={{
            padding: '16px 20px',
            background: 'linear-gradient(90deg, #131e36 0%, #0d1527 100%)',
            borderBottom: '1px solid #1c2a47',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 42,
                height: 42,
                borderRadius: 12,
                background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.25) 0%, rgba(5, 150, 105, 0.35) 100%)',
                border: '1px solid rgba(16, 185, 129, 0.45)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#34d399',
              }}
            >
              <Scale size={24} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 900,
                    textTransform: 'uppercase',
                    letterSpacing: '0.08em',
                    background: 'rgba(56, 189, 248, 0.18)',
                    color: '#38bdf8',
                    padding: '2px 7px',
                    borderRadius: 6,
                    border: '1px solid rgba(56, 189, 248, 0.3)',
                  }}
                >
                  Balanza Digital
                </span>
                <span style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
                  Existencia: <strong style={{ color: stockDisponible > 0 ? '#34d399' : '#ef4444' }}>{stockDisponible.toFixed(2)} {unidadMedida}</strong>
                </span>
              </div>
              <h3 style={{ margin: '2px 0 0', fontSize: '1.18rem', fontWeight: 800, color: '#ffffff' }}>
                {producto.nombre}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'rgba(255, 255, 255, 0.06)',
              border: 'none',
              borderRadius: '50%',
              width: 34,
              height: 34,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#94a3b8',
              cursor: 'pointer',
              transition: 'background 0.15s ease',
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* ─── DISPLAY DIGITAL DE BALANZA (Estilo Torrey / Toledo fluorescente) ─── */}
        <div style={{ padding: '16px 20px 10px' }}>
          <div
            style={{
              background: '#04070e',
              border: '2px solid #16243d',
              borderRadius: 16,
              padding: '14px 16px',
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: 12,
              boxShadow: 'inset 0 4px 15px rgba(0,0,0,0.9), 0 0 20px rgba(16, 185, 129, 0.08)',
            }}
          >
            {/* Display 1: Peso */}
            <div
              style={{
                background: 'rgba(10, 18, 32, 0.75)',
                border: '1px solid rgba(56, 189, 248, 0.25)',
                borderRadius: 10,
                padding: '8px 12px',
                textAlign: 'right',
              }}
            >
              <div style={{ fontSize: '0.66rem', fontWeight: 800, color: '#38bdf8', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                Peso ({unidadMedida.slice(0, 3)})
              </div>
              <div
                style={{
                  fontFamily: 'monospace, monospace',
                  fontSize: '1.45rem',
                  fontWeight: 900,
                  color: modo === 'peso' ? '#38bdf8' : '#7dd3fc',
                  letterSpacing: '0.04em',
                  marginTop: 2,
                }}
              >
                {pesoCalculado.toFixed(3)}
              </div>
              <div style={{ fontSize: '0.62rem', color: '#64748b' }}>
                {unidadMedida.toLowerCase()}
              </div>
            </div>

            {/* Display 2: Precio por Libra */}
            <div
              style={{
                background: 'rgba(10, 18, 32, 0.75)',
                border: '1px solid rgba(251, 191, 36, 0.25)',
                borderRadius: 10,
                padding: '8px 12px',
                textAlign: 'right',
              }}
            >
              <div style={{ fontSize: '0.66rem', fontWeight: 800, color: '#fbbf24', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                Precio / {unidadMedida.slice(0, 3)}
              </div>
              <div
                style={{
                  fontFamily: 'monospace, monospace',
                  fontSize: '1.45rem',
                  fontWeight: 900,
                  color: '#fde047',
                  letterSpacing: '0.04em',
                  marginTop: 2,
                }}
              >
                {precioUnitario.toFixed(2)}
              </div>
              <div style={{ fontSize: '0.62rem', color: '#64748b' }}>
                RD$ por {unidadMedida.toLowerCase()}
              </div>
            </div>

            {/* Display 3: Total a Pagar */}
            <div
              style={{
                background: 'rgba(10, 24, 20, 0.85)',
                border: '1px solid rgba(16, 185, 129, 0.4)',
                borderRadius: 10,
                padding: '8px 12px',
                textAlign: 'right',
                boxShadow: '0 0 12px rgba(16, 185, 129, 0.15)',
              }}
            >
              <div style={{ fontSize: '0.66rem', fontWeight: 800, color: '#34d399', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                Total a Cobrar
              </div>
              <div
                style={{
                  fontFamily: 'monospace, monospace',
                  fontSize: '1.45rem',
                  fontWeight: 900,
                  color: '#34d399',
                  letterSpacing: '0.04em',
                  marginTop: 2,
                }}
              >
                RD$ {totalCalculado.toFixed(2)}
              </div>
              <div style={{ fontSize: '0.62rem', color: '#059669' }}>
                pesos dominicanos
              </div>
            </div>
          </div>
        </div>

        {/* ─── SELECTOR DE MODO: DINERO (RD$) vs PESO (LIBRAS) ─── */}
        <div style={{ padding: '0 20px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              background: '#0a0f1d',
              padding: 4,
              borderRadius: 12,
              border: '1px solid #1e2c4a',
            }}
          >
            <button
              type="button"
              onClick={() => {
                setModo('dinero');
                setInputValue('50');
                inputRef.current?.focus();
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                padding: '10px 14px',
                borderRadius: 9,
                border: 'none',
                background: modo === 'dinero' ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)' : 'transparent',
                color: modo === 'dinero' ? '#ffffff' : '#94a3b8',
                fontWeight: 800,
                fontSize: '0.86rem',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
                boxShadow: modo === 'dinero' ? '0 4px 12px rgba(16, 185, 129, 0.35)' : 'none',
              }}
            >
              <DollarSign size={17} />
              <span>Por Dinero (RD$)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setModo('peso');
                setInputValue('1');
                inputRef.current?.focus();
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                padding: '10px 14px',
                borderRadius: 9,
                border: 'none',
                background: modo === 'peso' ? 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)' : 'transparent',
                color: modo === 'peso' ? '#ffffff' : '#94a3b8',
                fontWeight: 800,
                fontSize: '0.86rem',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
                boxShadow: modo === 'peso' ? '0 4px 12px rgba(2, 132, 199, 0.35)' : 'none',
              }}
            >
              <Scale size={17} />
              <span>Por Peso ({unidadMedida})</span>
            </button>
          </div>

          {/* Campo de Entrada Principal */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              background: '#070c17',
              border: `2px solid ${modo === 'dinero' ? '#10b981' : '#0284c7'}`,
              borderRadius: 14,
              padding: '6px 16px',
              gap: 10,
            }}
          >
            <span
              style={{
                fontSize: '1.2rem',
                fontWeight: 900,
                color: modo === 'dinero' ? '#34d399' : '#38bdf8',
              }}
            >
              {modo === 'dinero' ? 'RD$' : '⚖️'}
            </span>
            <input
              ref={inputRef}
              type="text"
              inputMode="decimal"
              value={inputValue}
              onChange={(e) => {
                const val = e.target.value.replace(/,/g, '.');
                if (/^[0-9]*\.?[0-9]*$/.test(val)) {
                  setInputValue(val);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleConfirm();
                }
              }}
              placeholder={modo === 'dinero' ? 'Ej: 50 pesos' : 'Ej: 1.50 libras'}
              style={{
                flex: 1,
                background: 'transparent',
                border: 'none',
                outline: 'none',
                color: '#ffffff',
                fontSize: '1.5rem',
                fontWeight: 900,
                fontFamily: 'monospace, system-ui',
              }}
            />
            <span style={{ fontSize: '0.85rem', color: '#94a3b8', fontWeight: 700 }}>
              {modo === 'dinero' ? 'pesos' : unidadMedida.toLowerCase()}
            </span>
            {inputValue && (
              <button
                type="button"
                onClick={() => setInputValue('')}
                style={{
                  background: 'rgba(255, 255, 255, 0.1)',
                  border: 'none',
                  borderRadius: 6,
                  padding: '4px 8px',
                  color: '#94a3b8',
                  fontSize: '0.72rem',
                  cursor: 'pointer',
                  fontWeight: 700,
                }}
              >
                Borrar
              </button>
            )}
          </div>

          {/* Botones de Acceso Rápido */}
          <div>
            <div style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 700, marginBottom: 6, textTransform: 'uppercase' }}>
              {modo === 'dinero' ? '⚡ Atajos rápidos de dinero dominicano:' : '⚡ Fracciones tradicionales del colmado:'}
            </div>
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 6,
              }}
            >
              {modo === 'dinero'
                ? presetDinero.map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => handleSelectPreset(val)}
                      style={{
                        background: parsedInput === val ? 'rgba(16, 185, 129, 0.25)' : '#131e34',
                        border: parsedInput === val ? '1px solid #10b981' : '1px solid #1e2c4a',
                        color: parsedInput === val ? '#34d399' : '#cbd5e1',
                        padding: '6px 12px',
                        borderRadius: 8,
                        fontSize: '0.82rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                        transition: 'all 0.1s ease',
                      }}
                    >
                      RD$ {val}
                    </button>
                  ))
                : presetPeso.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => handleSelectPreset(item.val)}
                      style={{
                        background: parsedInput === item.val ? 'rgba(56, 189, 248, 0.25)' : '#131e34',
                        border: parsedInput === item.val ? '1px solid #38bdf8' : '1px solid #1e2c4a',
                        color: parsedInput === item.val ? '#38bdf8' : '#cbd5e1',
                        padding: '6px 12px',
                        borderRadius: 8,
                        fontSize: '0.82rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                        transition: 'all 0.1s ease',
                      }}
                    >
                      {item.label}
                    </button>
                  ))}
            </div>
          </div>

          {/* Teclado Numérico Táctil */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, 1fr)',
              gap: 6,
              background: '#070c17',
              padding: 8,
              borderRadius: 14,
              border: '1px solid #152238',
            }}
          >
            {['7', '8', '9', 'backspace', '4', '5', '6', 'C', '1', '2', '3', '0', '00', '.'].map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => handleKeypadPress(k)}
                style={{
                  background: k === 'C' ? 'rgba(239, 68, 68, 0.15)' : k === 'backspace' ? '#1c2844' : '#101a2e',
                  border: k === 'C' ? '1px solid rgba(239, 68, 68, 0.35)' : '1px solid #1c2b48',
                  color: k === 'C' ? '#f87171' : '#f8fafc',
                  padding: '9px 0',
                  borderRadius: 8,
                  fontSize: k === 'backspace' || k === 'C' ? '0.8rem' : '1.05rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  transition: 'background 0.1s ease',
                  gridColumn: k === '0' ? 'span 1' : 'span 1',
                }}
              >
                {k === 'backspace' ? '⌫ Borrar' : k === 'C' ? 'C Limpiar' : k}
              </button>
            ))}
          </div>

          {/* Alerta de Stock si excede */}
          {excedeStock && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                background: 'rgba(239, 68, 68, 0.12)',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                borderRadius: 10,
                padding: '8px 12px',
                fontSize: '0.78rem',
                color: '#fca5a5',
              }}
            >
              <AlertTriangle size={16} color="#ef4444" style={{ flexShrink: 0 }} />
              <div style={{ flex: 1 }}>
                El peso solicitado ({pesoFinalDeduccion.toFixed(2)} {unidadMedida}) supera las {stockDisponible.toFixed(2)} disponibles.
              </div>
              <button
                type="button"
                onClick={() => {
                  if (modo === 'peso') {
                    setInputValue(stockDisponible.toString());
                  } else {
                    const dineroMax = Math.round(stockDisponible * precioUnitario * 100) / 100;
                    setInputValue(dineroMax.toString());
                  }
                }}
                style={{
                  background: '#ef4444',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: 6,
                  padding: '4px 8px',
                  fontSize: '0.7rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Ajustar a {stockDisponible}
              </button>
            </div>
          )}

          {/* Si ya existe en carrito, permitir Sumar o Reemplazar */}
          {pesoActualEnCarrito > 0 && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: '#0a1020',
                border: '1px solid #1a2744',
                borderRadius: 10,
                padding: '8px 12px',
                fontSize: '0.78rem',
                color: '#94a3b8',
              }}
            >
              <span>Ya hay <strong>{pesoActualEnCarrito.toFixed(3)} {unidadMedida}</strong> en el ticket:</span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  onClick={() => setModoAdicion('sumar')}
                  style={{
                    background: modoAdicion === 'sumar' ? '#10b981' : '#142036',
                    color: modoAdicion === 'sumar' ? '#ffffff' : '#94a3b8',
                    border: 'none',
                    borderRadius: 6,
                    padding: '4px 8px',
                    fontSize: '0.72rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  + Sumar ({ (pesoActualEnCarrito + pesoCalculado).toFixed(3) })
                </button>
                <button
                  type="button"
                  onClick={() => setModoAdicion('reemplazar')}
                  style={{
                    background: modoAdicion === 'reemplazar' ? '#0284c7' : '#142036',
                    color: modoAdicion === 'reemplazar' ? '#ffffff' : '#94a3b8',
                    border: 'none',
                    borderRadius: 6,
                    padding: '4px 8px',
                    fontSize: '0.72rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  Reemplazar ({ pesoCalculado.toFixed(3) })
                </button>
              </div>
            </div>
          )}
        </div>

        {/* ─── BOTONES DE ACCIÓN ─── */}
        <div
          style={{
            padding: '14px 20px',
            borderTop: '1px solid #1c2a47',
            background: 'linear-gradient(90deg, #0d1527 0%, #090e1b 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            marginTop: 10,
          }}
        >
          <button
            type="button"
            onClick={onClose}
            style={{
              background: '#152038',
              border: '1px solid #1f2e4d',
              color: '#cbd5e1',
              padding: '12px 18px',
              borderRadius: 12,
              fontSize: '0.88rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Cancelar (Esc)
          </button>

          <button
            type="button"
            disabled={pesoCalculado <= 0}
            onClick={handleConfirm}
            style={{
              flex: 1,
              background:
                pesoCalculado > 0
                  ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)'
                  : '#1e293b',
              border: 'none',
              color: pesoCalculado > 0 ? '#ffffff' : '#64748b',
              padding: '13px 20px',
              borderRadius: 12,
              fontSize: '0.98rem',
              fontWeight: 900,
              cursor: pesoCalculado > 0 ? 'pointer' : 'not-allowed',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              boxShadow:
                pesoCalculado > 0
                  ? '0 6px 20px rgba(16, 185, 129, 0.45)'
                  : 'none',
              transition: 'all 0.15s ease',
            }}
          >
            <Check size={20} />
            <span>
              Agregar al Ticket — RD$ {totalCalculado.toFixed(2)} ({pesoCalculado.toFixed(3)} {unidadMedida})
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
