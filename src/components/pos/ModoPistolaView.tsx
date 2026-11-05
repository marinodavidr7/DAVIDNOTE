import React, { useState, useEffect, useRef } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  FORMATOS_HTML5,
  abrirCamaraTrasera,
  ajustarScannerHtml5,
  configHtml5Optimizada,
  crearDetectorNativo,
  filtrarLecturaHtml5,
  iniciarBucleDeteccion,
} from '../../lib/barcodeEngine.ts';
import {
  Camera,
  Flashlight,
  ArrowLeft,
  QrCode,
  CheckCircle2,
  AlertTriangle,
  Zap,
  Volume2,
  VolumeX,
  RefreshCw,
  Plus,
  Minus,
  Sparkles,
  Layers,
  History,
} from 'lucide-react';
import { pistolaService, PistolaScanAck, PistolaStatus } from '../../services/pistolaRemoteService';

interface ModoPistolaViewProps {
  onVolver: () => void;
  initialPin?: string;
}

function playPhoneSound(type: 'success' | 'error') {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (type === 'success') {
      // Pitido único, nítido y seco de escáner comercial (90ms a 1400Hz)
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1400, ctx.currentTime);
      gain.gain.setValueAtTime(0.28, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.09);
      osc.start();
      osc.stop(ctx.currentTime + 0.09);
    } else {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(320, ctx.currentTime);
      osc.frequency.setValueAtTime(220, ctx.currentTime + 0.1);
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);
      osc.start();
      osc.stop(ctx.currentTime + 0.25);
    }
  } catch {}
}

export const ModoPistolaView: React.FC<ModoPistolaViewProps> = ({ onVolver, initialPin }) => {
  const [pinInput, setPinInput] = useState(initialPin || '');
  const [status, setStatus] = useState<PistolaStatus>({
    paired: false,
    pairingCode: null,
    role: 'pistola',
  });

  const [cantidad, setCantidad] = useState<number>(1);
  const [torchOn, setTorchOn] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [showHistory, setShowHistory] = useState(false);

  // Tarjeta Espejo de Feedback flotante
  const [mirrorFeedback, setMirrorFeedback] = useState<{
    show: boolean;
    success: boolean;
    titulo: string;
    detalle: string;
    total?: number;
    timestamp: number;
  } | null>(null);

  // Historial de escaneos de la sesión
  const [scanHistory, setScanHistory] = useState<
    Array<{
      id: string;
      code: string;
      cantidad: number;
      success: boolean;
      nombre?: string;
      total?: number;
      hora: string;
    }>
  >([]);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const h5ScannerRef = useRef<Html5Qrcode | null>(null);
  const lastCodeRef = useRef<string>('');
  const lastTimeRef = useRef<number>(0);
  const isDetectingRef = useRef<boolean>(false);

  // Conectar con el PIN si vino en props o guardado en sesión
  useEffect(() => {
    const savedPin = initialPin || localStorage.getItem('colmapp_pistola_pin');
    if (savedPin && savedPin.length === 4) {
      setPinInput(savedPin);
      void conectarConPin(savedPin);
    }

    return () => {
      pistolaService.disconnect();
    };
  }, []);

  const conectarConPin = async (code: string) => {
    if (!code || code.trim().length !== 4) return;
    const clean = code.trim();
    localStorage.setItem('colmapp_pistola_pin', clean);

    await pistolaService.connectGun(
      clean,
      (ack: PistolaScanAck) => {
        // Respuesta recibida de la PC
        if (ack.success) {
          // Ya pitó y vibró al momento del escaneo; aquí solo actualizamos los datos del producto
          setMirrorFeedback({
            show: true,
            success: true,
            titulo: ack.productoNombre || `Código: ${ack.code}`,
            detalle: `✔ Procesado en PC (${ack.cantidad} und${ack.cantidad > 1 ? 's' : ''})`,
            total: ack.total,
            timestamp: Date.now(),
          });
        } else {
          // Solo si falló en la PC (ej. no encontrado) emitimos el tono y vibración de alerta
          if (soundEnabled) playPhoneSound('error');
          if (navigator.vibrate) {
            try {
              navigator.vibrate([150, 80, 150]);
            } catch {}
          }

          setMirrorFeedback({
            show: true,
            success: false,
            titulo: `Código: ${ack.code}`,
            detalle: ack.mensaje || '⚠️ Producto no encontrado en PC',
            timestamp: Date.now(),
          });
        }

        // Agregar al historial local
        setScanHistory((prev) => [
          {
            id: ack.scanId,
            code: ack.code,
            cantidad: ack.cantidad,
            success: ack.success,
            nombre: ack.productoNombre,
            total: ack.total,
            hora: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          },
          ...prev.slice(0, 30),
        ]);
      },
      (newStatus: PistolaStatus) => {
        setStatus(newStatus);
      },
      'Pistola Móvil'
    );
  };

  // Iniciar la cámara en vivo con Máximo Rendimiento (Aceleración GPU + 60 FPS)
  useEffect(() => {
    if (!status.paired) return;

    let cancelled = false;
    let stream: MediaStream | null = null;
    let stopLoop: (() => void) | null = null;
    let scanner: Html5Qrcode | null = null;

    const startPistolaCamera = async () => {
      // 1. Camino ULTRA RÁPIDO: detector nativo + cámara principal + franja central
      const detector = await crearDetectorNativo();
      if (detector) {
        try {
          stream = await abrirCamaraTrasera();

          if (cancelled) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }

          streamRef.current = stream;

          const video = videoRef.current;
          if (video) {
            video.srcObject = stream;
            await video.play();
            // Franja centrada un poco arriba del centro, igual que el marco verde en pantalla
            stopLoop = iniciarBucleDeteccion(video, detector, handleCodeDetected, {
              roiAlto: 0.4,
              roiCentroY: 0.45,
            });
          }
          return;
        } catch (nativeErr) {
          console.warn('Fallo cámara nativa, intentando con Html5Qrcode:', nativeErr);
        }
      }

      // 2. Camino Fallback Universal: Html5Qrcode (iPhone / navegadores sin detector nativo)
      try {
        const boxId = 'colmapp_pistola_scanner_box';
        await new Promise((r) => setTimeout(r, 60));
        if (cancelled) return;

        const el = document.getElementById(boxId);
        if (!el) return;

        scanner = new Html5Qrcode(boxId, {
          formatsToSupport: FORMATOS_HTML5,
          verbose: false,
          experimentalFeatures: { useBarCodeDetectorIfSupported: true },
        });
        h5ScannerRef.current = scanner;

        const filtrar = filtrarLecturaHtml5();
        await scanner.start(
          { facingMode: 'environment' },
          { ...configHtml5Optimizada(0.4), aspectRatio: 1.333 },
          (decodedText: string) => {
            if (cancelled) return;
            const valido = filtrar(decodedText);
            if (valido) handleCodeDetected(valido);
          },
          () => {}
        );
        await ajustarScannerHtml5(scanner);
      } catch (err) {
        console.warn('Error accediendo a cámara para modo pistola:', err);
      }
    };

    void startPistolaCamera();

    return () => {
      cancelled = true;
      if (stopLoop) stopLoop();
      if (stream) stream.getTracks().forEach((t) => t.stop());
      streamRef.current = null;

      if (scanner) {
        try {
          if (scanner.isScanning) {
            scanner
              .stop()
              .catch(() => {})
              .finally(() => {
                try {
                  scanner?.clear();
                } catch {}
              });
          } else {
            try {
              scanner.clear();
            } catch {}
          }
        } catch {}
      }
      h5ScannerRef.current = null;
    };
  }, [status.paired]);

  const handleCodeDetected = (rawCode: string) => {
    const clean = String(rawCode).trim();
    if (!clean) return;

    const now = Date.now();
    // Anti-rebote: Si es el mismo código esperar 750ms. Si es un producto diferente: 0ms de retraso
    if (clean === lastCodeRef.current && now - lastTimeRef.current < 750) {
      return;
    }

    lastCodeRef.current = clean;
    lastTimeRef.current = now;

    // Feedback táctil y sonoro instantáneo en el teléfono (0ms como una pistola física real)
    if (soundEnabled) playPhoneSound('success');
    if (navigator.vibrate) {
      try {
        navigator.vibrate(40);
      } catch {}
    }

    // Actualizar espejo local inmediato mientras la PC confirma
    setMirrorFeedback({
      show: true,
      success: true,
      titulo: `Código: ${clean}`,
      detalle: `⚡ Enviado a PC (${cantidad} und${cantidad > 1 ? 's' : ''})`,
      timestamp: Date.now(),
    });

    // Enviar a la PC
    void pistolaService.sendScan(clean, cantidad);
  };

  const toggleTorch = async () => {
    // 1. Intentar por track de MediaStream nativo
    if (streamRef.current) {
      const track = streamRef.current.getVideoTracks()[0];
      if (track) {
        try {
          const caps = (track as any).getCapabilities ? (track as any).getCapabilities() : {};
          if (caps.torch) {
            const next = !torchOn;
            await (track as any).applyConstraints({ advanced: [{ torch: next }] });
            setTorchOn(next);
            return;
          }
        } catch {}
      }
    }

    // 2. Intentar por Html5Qrcode
    const scanner = h5ScannerRef.current;
    if (scanner && scanner.isScanning) {
      try {
        const next = !torchOn;
        await scanner.applyVideoConstraints({
          advanced: [{ torch: next } as any],
        });
        setTorchOn(next);
      } catch (e) {
        console.warn('Torch no soportado:', e);
      }
    }
  };

  // Ocultar feedback espejo tras 3.5 segundos
  useEffect(() => {
    if (mirrorFeedback?.show) {
      const t = setTimeout(() => {
        setMirrorFeedback((prev) => (prev ? { ...prev, show: false } : null));
      }, 3500);
      return () => clearTimeout(t);
    }
  }, [mirrorFeedback]);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: '#050914',
        zIndex: 99999,
        display: 'flex',
        flexDirection: 'column',
        fontFamily: 'system-ui, sans-serif',
        overflow: 'hidden',
        color: '#f8fafc',
      }}
    >
      {/* ─── PANTALLA DE VINCULACIÓN (Si no está conectado) ─── */}
      {!status.paired ? (
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            padding: '24px 20px',
            background: 'linear-gradient(180deg, #0b1120 0%, #050914 100%)',
          }}
        >
          {/* Header */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <button
              type="button"
              onClick={onVolver}
              style={{
                background: '#151f33',
                border: '1px solid #243554',
                color: '#cbd5e1',
                padding: '8px 14px',
                borderRadius: 10,
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                fontWeight: 700,
                fontSize: '0.86rem',
                cursor: 'pointer',
              }}
            >
              <ArrowLeft size={16} /> Salir
            </button>

            <span
              style={{
                background: 'rgba(56, 189, 248, 0.15)',
                color: '#38bdf8',
                padding: '4px 10px',
                borderRadius: 20,
                fontSize: '0.74rem',
                fontWeight: 800,
                border: '1px solid rgba(56, 189, 248, 0.3)',
              }}
            >
              MODO PISTOLA
            </span>
          </div>

          {/* Cuerpo Central */}
          <div style={{ textAlign: 'center', maxWidth: 360, margin: '0 auto', width: '100%' }}>
            <div
              style={{
                width: 72,
                height: 72,
                borderRadius: 22,
                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '2.2rem',
                margin: '0 auto 16px',
                boxShadow: '0 8px 30px rgba(16, 185, 129, 0.35)',
              }}
            >
              🔫
            </div>

            <h2 style={{ margin: '0 0 8px', fontSize: '1.45rem', fontWeight: 900, color: '#f8fafc' }}>
              Vincular con la PC
            </h2>
            <p style={{ margin: '0 0 24px', fontSize: '0.84rem', color: '#94a3b8', lineHeight: 1.4 }}>
              Ingresa el código PIN de 4 dígitos que aparece en la pantalla del POS de tu computadora para activar el lector.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <input
                type="tel"
                maxLength={4}
                value={pinInput}
                onChange={(e) => {
                  const val = e.target.value.replace(/\D/g, '').slice(0, 4);
                  setPinInput(val);
                  if (val.length === 4) {
                    void conectarConPin(val);
                  }
                }}
                placeholder="0 0 0 0"
                style={{
                  width: '100%',
                  background: '#11192d',
                  border: '2px solid #2b3d63',
                  borderRadius: 14,
                  padding: '16px',
                  color: '#ffffff',
                  fontSize: '2rem',
                  fontWeight: 900,
                  textAlign: 'center',
                  letterSpacing: '0.5em',
                  boxSizing: 'border-box',
                  outline: 'none',
                }}
              />

              <button
                type="button"
                onClick={() => void conectarConPin(pinInput)}
                disabled={pinInput.length !== 4}
                style={{
                  background: pinInput.length === 4 ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)' : '#1e293b',
                  color: pinInput.length === 4 ? '#ffffff' : '#64748b',
                  border: 'none',
                  borderRadius: 12,
                  padding: '14px',
                  fontSize: '0.98rem',
                  fontWeight: 800,
                  cursor: pinInput.length === 4 ? 'pointer' : 'not-allowed',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  boxShadow: pinInput.length === 4 ? '0 4px 20px rgba(16, 185, 129, 0.4)' : 'none',
                  transition: 'all 0.15s ease',
                }}
              >
                <span>Conectar Pistola</span>
                <Sparkles size={18} />
              </button>
            </div>
          </div>

          {/* Pie informativo */}
          <div style={{ textAlign: 'center', fontSize: '0.74rem', color: '#64748b' }}>
            Colmapp Wireless Scanner v2.0 • Sin cables ni hardware costoso
          </div>
        </div>
      ) : (
        /* ─── PANTALLA DE ESCANEO ACTIVO (CÁMARA + CONTROLES) ─── */
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', position: 'relative', overflow: 'hidden', background: '#000' }}>
          {/* Video nativo 60 FPS acelerado por GPU (camino ultra rápido) */}
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
            }}
          />

          {/* Contenedor del Escáner de Cámara Html5Qrcode (camino fallback) */}
          <div
            id="colmapp_pistola_scanner_box"
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              overflow: 'hidden',
            }}
          />

          {/* Overlay de 4 cuadrantes para oscurecer alrededor con 0 costo de GPU (sin repaints de boxShadow) */}
          <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', display: 'flex', flexDirection: 'column' }}>
            <div style={{ flex: 1, background: 'rgba(0, 0, 0, 0.45)' }} />
            <div style={{ display: 'flex', height: 180 }}>
              <div style={{ flex: 1, background: 'rgba(0, 0, 0, 0.45)' }} />
              <div
                style={{
                  width: '78%',
                  maxWidth: 320,
                  height: '100%',
                  border: '2px solid rgba(16, 185, 129, 0.85)',
                  borderRadius: 16,
                  position: 'relative',
                  overflow: 'hidden',
                  background: 'transparent',
                }}
              >
                {/* Línea láser animada acelerada por GPU (transform translateY) */}
                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    top: 0,
                    height: 2,
                    background: '#10b981',
                    boxShadow: '0 0 10px 2px #10b981',
                    willChange: 'transform',
                    animation: 'laserScanTransform 1.6s infinite ease-in-out',
                  }}
                />
              </div>
              <div style={{ flex: 1, background: 'rgba(0, 0, 0, 0.45)' }} />
            </div>
            <div style={{ flex: 1.2, background: 'rgba(0, 0, 0, 0.45)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', paddingTop: 16 }}>
              <div style={{ color: '#e2e8f0', fontSize: '0.82rem', fontWeight: 800, textShadow: '0 1px 3px rgba(0,0,0,0.8)' }}>
                Apunta el código de barras dentro del marco
              </div>
            </div>
          </div>

          {/* Estilos para animación láser y visor de cámara Html5Qrcode */}
          <style>{`
            #colmapp_pistola_scanner_box video {
              width: 100% !important;
              height: 100% !important;
              object-fit: cover !important;
              border-radius: 0 !important;
            }
            #colmapp_pistola_scanner_box {
              border: none !important;
            }
            #colmapp_pistola_scanner_box img {
              display: none !important;
            }
            #colmapp_pistola_scanner_box div[style*="border"] {
              border: none !important;
            }
            @keyframes laserScanTransform {
              0% { transform: translateY(12px); opacity: 0.3; }
              50% { transform: translateY(165px); opacity: 1; }
              100% { transform: translateY(12px); opacity: 0.3; }
            }
          `}</style>

          {/* Barra Superior con Estado y Botones de Linterna/Salir */}
          <div
            style={{
              position: 'relative',
              zIndex: 20,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '14px 16px',
              background: 'linear-gradient(180deg, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0) 100%)',
            }}
          >
            <button
              type="button"
              onClick={onVolver}
              style={{
                background: 'rgba(15, 23, 42, 0.75)',
                backdropFilter: 'blur(8px)',
                border: '1px solid rgba(255, 255, 255, 0.2)',
                color: '#ffffff',
                width: 38,
                height: 38,
                borderRadius: 10,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <ArrowLeft size={18} />
            </button>

            {/* Estado de Conexión en Vivo */}
            <div
              style={{
                background: 'rgba(16, 185, 129, 0.2)',
                border: '1px solid rgba(16, 185, 129, 0.5)',
                color: '#34d399',
                padding: '6px 14px',
                borderRadius: 20,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontSize: '0.8rem',
                fontWeight: 800,
                backdropFilter: 'blur(8px)',
              }}
            >
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#10b981', display: 'inline-block' }} />
              <span>Conectado a PC ({status.currentContext === 'inventario' ? 'Inventario' : 'POS'})</span>
            </div>

            {/* Botón Linterna y Sonido */}
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                onClick={toggleTorch}
                style={{
                  background: torchOn ? '#f59e0b' : 'rgba(15, 23, 42, 0.75)',
                  backdropFilter: 'blur(8px)',
                  border: '1px solid rgba(255, 255, 255, 0.2)',
                  color: torchOn ? '#000000' : '#ffffff',
                  width: 38,
                  height: 38,
                  borderRadius: 10,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <Flashlight size={18} />
              </button>

              <button
                type="button"
                onClick={() => setSoundEnabled((v) => !v)}
                style={{
                  background: 'rgba(15, 23, 42, 0.75)',
                  backdropFilter: 'blur(8px)',
                  border: '1px solid rgba(255, 255, 255, 0.2)',
                  color: soundEnabled ? '#38bdf8' : '#94a3b8',
                  width: 38,
                  height: 38,
                  borderRadius: 10,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                {soundEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
              </button>
            </div>
          </div>

          {/* ─── TARJETA ESPEJO FLOTANTE (FEEDBACK EN TIEMPO REAL) ─── */}
          {mirrorFeedback && mirrorFeedback.show && (
            <div
              style={{
                position: 'absolute',
                top: 80,
                left: 16,
                right: 16,
                zIndex: 30,
                background: mirrorFeedback.success
                  ? 'linear-gradient(135deg, rgba(6, 78, 59, 0.95) 0%, rgba(4, 120, 87, 0.95) 100%)'
                  : 'linear-gradient(135deg, rgba(153, 27, 27, 0.95) 0%, rgba(185, 28, 28, 0.95) 100%)',
                border: `1px solid ${mirrorFeedback.success ? '#34d399' : '#f87171'}`,
                borderRadius: 14,
                padding: '12px 16px',
                boxShadow: '0 8px 30px rgba(0, 0, 0, 0.6)',
                backdropFilter: 'blur(10px)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                animation: 'slideDown 0.2s ease-out',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                {mirrorFeedback.success ? (
                  <CheckCircle2 size={24} color="#34d399" style={{ flexShrink: 0 }} />
                ) : (
                  <AlertTriangle size={24} color="#f87171" style={{ flexShrink: 0 }} />
                )}
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      color: '#ffffff',
                      fontWeight: 800,
                      fontSize: '0.94rem',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {mirrorFeedback.titulo}
                  </div>
                  <div style={{ color: 'rgba(255, 255, 255, 0.85)', fontSize: '0.78rem' }}>
                    {mirrorFeedback.detalle}
                  </div>
                </div>
              </div>

              {mirrorFeedback.total !== undefined && mirrorFeedback.total > 0 && (
                <div style={{ color: '#fef08a', fontWeight: 900, fontSize: '1.05rem', flexShrink: 0 }}>
                  RD$ {mirrorFeedback.total.toFixed(2)}
                </div>
              )}
            </div>
          )}

          {/* ─── BARRA INFERIOR DE MULTIPLICADOR Y CONTROL ─── */}
          <div
            style={{
              position: 'relative',
              zIndex: 20,
              marginTop: 'auto',
              background: 'linear-gradient(0deg, rgba(5, 9, 20, 0.98) 0%, rgba(5, 9, 20, 0.85) 85%, rgba(5, 9, 20, 0) 100%)',
              padding: '16px 16px 20px',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            {/* Controles de Multiplicador */}
            <div
              style={{
                background: 'rgba(15, 23, 42, 0.85)',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                borderRadius: 14,
                padding: '10px 14px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                backdropFilter: 'blur(8px)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: '0.74rem', color: '#94a3b8', fontWeight: 700, textTransform: 'uppercase' }}>
                  Multiplicador Activo:
                </span>
                <span
                  style={{
                    background: cantidad > 1 ? '#10b981' : '#334155',
                    color: '#ffffff',
                    fontWeight: 900,
                    padding: '2px 8px',
                    borderRadius: 6,
                    fontSize: '0.85rem',
                  }}
                >
                  x{cantidad}
                </span>
              </div>

              {/* Botones - y + */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <button
                  type="button"
                  onClick={() => setCantidad((prev) => Math.max(1, prev - 1))}
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 8,
                    background: '#1e293b',
                    border: '1px solid #334155',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <Minus size={16} />
                </button>

                <button
                  type="button"
                  onClick={() => setCantidad((prev) => prev + 1)}
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 8,
                    background: '#1e293b',
                    border: '1px solid #334155',
                    color: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <Plus size={16} />
                </button>
              </div>
            </div>

            {/* Accesos Rápidos de Cantidad: [x1] [x2] [x6] [x12] [x24] */}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}>
              {[1, 2, 6, 12, 24].map((mult) => (
                <button
                  key={mult}
                  type="button"
                  onClick={() => setCantidad(mult)}
                  style={{
                    flex: 1,
                    background: cantidad === mult ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)' : '#111827',
                    border: `1px solid ${cantidad === mult ? '#34d399' : '#1f2937'}`,
                    color: cantidad === mult ? '#ffffff' : '#94a3b8',
                    padding: '10px 4px',
                    borderRadius: 10,
                    fontSize: '0.86rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    boxShadow: cantidad === mult ? '0 2px 10px rgba(16, 185, 129, 0.35)' : 'none',
                    transition: 'all 0.1s ease',
                  }}
                >
                  x{mult}
                </button>
              ))}
            </div>

            {/* Historial colapsable */}
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <button
                type="button"
                onClick={() => setShowHistory((v) => !v)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#94a3b8',
                  fontSize: '0.78rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  cursor: 'pointer',
                  padding: '4px 8px',
                }}
              >
                <History size={14} />
                <span>Historial de disparos ({scanHistory.length})</span>
              </button>
            </div>

            {showHistory && (
              <div
                style={{
                  maxHeight: 140,
                  overflowY: 'auto',
                  background: '#0c1220',
                  border: '1px solid #1e293b',
                  borderRadius: 10,
                  padding: '8px 10px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  fontSize: '0.75rem',
                }}
              >
                {scanHistory.length === 0 ? (
                  <div style={{ color: '#64748b', textAlign: 'center', padding: 8 }}>
                    Aún no has disparado ningún producto
                  </div>
                ) : (
                  scanHistory.map((item) => (
                    <div
                      key={item.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        borderBottom: '1px solid rgba(255,255,255,0.05)',
                        paddingBottom: 4,
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <span style={{ color: item.success ? '#34d399' : '#f87171', fontWeight: 700 }}>
                          {item.nombre || item.code}
                        </span>
                        <span style={{ color: '#64748b', marginLeft: 6 }}>({item.hora})</span>
                      </div>
                      <div style={{ fontWeight: 800, color: '#f8fafc', flexShrink: 0 }}>
                        x{item.cantidad}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
