import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import {
  QrCode,
  X,
  Smartphone,
  CheckCircle2,
  RefreshCw,
  Zap,
  Sliders,
  Sparkles,
  Layers,
  HelpCircle,
} from 'lucide-react';
import { pistolaService, PistolaStatus } from '../../services/pistolaRemoteService';

interface PistolaReceiverModalProps {
  open: boolean;
  onClose: () => void;
  pairingCode: string;
  onGenerateNewCode: () => void;
  pistolaStatus: PistolaStatus;
}

export const PistolaReceiverModal: React.FC<PistolaReceiverModalProps> = ({
  open,
  onClose,
  pairingCode,
  onGenerateNewCode,
  pistolaStatus,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    if (!open || !pairingCode) return;

    // Generar URL para conectar directamente o con el PIN
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const connectUrl = `${origin}/#pistola=${pairingCode}`;

    QRCode.toDataURL(
      connectUrl,
      {
        width: 240,
        margin: 2,
        color: {
          dark: '#0f172a',
          light: '#ffffff',
        },
      },
      (err, url) => {
        if (!err && url) {
          setQrDataUrl(url);
        }
      }
    );
  }, [open, pairingCode]);

  if (!open) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(5, 9, 20, 0.85)',
        backdropFilter: 'blur(8px)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          background: '#0d1424',
          border: '1px solid #1f2b45',
          borderRadius: 20,
          width: '100%',
          maxWidth: 520,
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 60px rgba(0, 0, 0, 0.7)',
          overflow: 'hidden',
          color: '#f8fafc',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid #1a253d',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'linear-gradient(180deg, #121a2d 0%, #0d1424 100%)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: 10,
                background: pistolaStatus.paired ? 'rgba(16, 185, 129, 0.2)' : 'rgba(56, 189, 248, 0.15)',
                border: `1px solid ${pistolaStatus.paired ? 'rgba(16, 185, 129, 0.4)' : 'rgba(56, 189, 248, 0.3)'}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '1.2rem',
              }}
            >
              🔫
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>
                Pistola Móvil Inalámbrica
              </h3>
              <p style={{ margin: 0, color: '#94a3b8', fontSize: '0.78rem' }}>
                Usa la cámara de cualquier teléfono como lector de código de barras
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            style={{
              background: '#151e32',
              border: '1px solid #24324f',
              color: '#94a3b8',
              borderRadius: 8,
              width: 32,
              height: 32,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Contenido */}
        <div style={{ padding: '24px 22px', display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Estado de Conexión */}
          <div
            style={{
              background: pistolaStatus.paired ? 'rgba(16, 185, 129, 0.1)' : 'rgba(30, 41, 59, 0.5)',
              border: `1px solid ${pistolaStatus.paired ? 'rgba(16, 185, 129, 0.35)' : '#1e293b'}`,
              borderRadius: 14,
              padding: '14px 16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div
                style={{
                  width: 12,
                  height: 12,
                  borderRadius: '50%',
                  background: pistolaStatus.paired ? '#10b981' : '#64748b',
                  boxShadow: pistolaStatus.paired ? '0 0 10px #10b981' : 'none',
                }}
              />
              <div>
                <strong style={{ color: pistolaStatus.paired ? '#34d399' : '#cbd5e1', fontSize: '0.9rem' }}>
                  {pistolaStatus.paired ? '¡Pistola Conectada y Lista!' : 'Esperando conexión del teléfono...'}
                </strong>
                <div style={{ color: '#94a3b8', fontSize: '0.76rem' }}>
                  {pistolaStatus.paired
                    ? `Dispositivo: ${pistolaStatus.connectedDevice || 'Teléfono Móvil'}`
                    : 'Abre Colmapp en el teléfono y selecciona Modo Pistola'}
                </div>
              </div>
            </div>

            {pistolaStatus.paired && (
              <span
                style={{
                  background: 'rgba(16, 185, 129, 0.2)',
                  color: '#34d399',
                  padding: '4px 10px',
                  borderRadius: 20,
                  fontSize: '0.72rem',
                  fontWeight: 800,
                }}
              >
                EN LÍNEA
              </span>
            )}
          </div>

          {/* QR y PIN para enlazar */}
          <div
            style={{
              display: 'flex',
              gap: 20,
              alignItems: 'center',
              background: '#090f1b',
              border: '1px solid #1a253e',
              borderRadius: 16,
              padding: '18px',
            }}
          >
            {/* Código QR */}
            <div
              style={{
                background: '#ffffff',
                padding: 8,
                borderRadius: 12,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {qrDataUrl ? (
                <img src={qrDataUrl} alt="QR Pistola" style={{ width: 140, height: 140, display: 'block' }} />
              ) : (
                <div style={{ width: 140, height: 140, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <RefreshCw className="animate-spin" size={24} color="#0f172a" />
                </div>
              )}
            </div>

            {/* Código PIN Grande */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1 }}>
              <span style={{ fontSize: '0.74rem', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase' }}>
                PIN de Vinculación:
              </span>
              <div
                style={{
                  fontSize: '2.4rem',
                  fontWeight: 900,
                  letterSpacing: '0.25em',
                  color: '#38bdf8',
                  fontFamily: 'monospace',
                  background: '#121a2d',
                  padding: '8px 12px',
                  borderRadius: 10,
                  border: '1px solid #1f2d48',
                  textAlign: 'center',
                }}
              >
                {pairingCode}
              </div>

              <button
                type="button"
                onClick={onGenerateNewCode}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#64748b',
                  fontSize: '0.75rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 5,
                  cursor: 'pointer',
                  padding: '4px 0',
                }}
              >
                <RefreshCw size={12} />
                <span>Generar nuevo PIN</span>
              </button>
            </div>
          </div>

          {/* Instrucciones Rápidas */}
          <div style={{ background: '#0e1526', borderRadius: 12, padding: '12px 14px', border: '1px solid #1c273e' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#fbbf24', marginBottom: 6 }}>
              <HelpCircle size={15} />
              <strong style={{ fontSize: '0.8rem' }}>¿Cómo usar la pistola?</strong>
            </div>
            <ol style={{ margin: 0, paddingLeft: 18, color: '#94a3b8', fontSize: '0.78rem', lineHeight: 1.5 }}>
              <li>Abre Colmapp en tu celular (o escanea el código QR de la izquierda).</li>
              <li>Toca el botón <strong>"Modo Pistola"</strong> en el menú.</li>
              <li>Ingresa el PIN <strong>{pairingCode}</strong> y apunta la cámara a los productos.</li>
            </ol>
          </div>

          {/* Botón Minimizar */}
          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
              border: 'none',
              color: '#ffffff',
              padding: '12px',
              borderRadius: 12,
              fontWeight: 800,
              fontSize: '0.92rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              boxShadow: '0 4px 15px rgba(16, 185, 129, 0.35)',
            }}
          >
            <span>Minimizar y Continuar Facturando</span>
          </button>
        </div>
      </div>
    </div>
  );
};
