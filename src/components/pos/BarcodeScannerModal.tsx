import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import {
  FORMATOS_HTML5,
  abrirCamaraTrasera,
  ajustarScannerHtml5,
  configHtml5Optimizada,
  crearDetectorNativo,
  filtrarLecturaHtml5,
  iniciarBucleDeteccion,
} from '../../lib/barcodeEngine.ts';

interface BarcodeScannerModalProps {
  open: boolean;
  onClose: () => void;
  onScan: (code: string) => void;
}

// Modo foto: se mantiene amplio (incluye QR) porque es un recurso de emergencia sin video en vivo
const SUPPORTED_BARCODE_FORMATS = [
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.ITF,
  Html5QrcodeSupportedFormats.QR_CODE,
];

// Redimensiona la foto de la cámara del teléfono (que suele ser de 12MP+)
// a un tamaño óptimo (1280px max) para que la lean sin fallar
function normalizeImageFile(file: File, maxDim = 1280): Promise<{ canvas: HTMLCanvasElement; file: File }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, width, height);
      }
      canvas.toBlob(
        (blob) => {
          if (!blob) return resolve({ canvas, file });
          const resizedFile = new File([blob], 'barcode.jpg', { type: 'image/jpeg' });
          resolve({ canvas, file: resizedFile });
        },
        'image/jpeg',
        0.92
      );
    };
    img.onerror = reject;
    img.src = url;
  });
}

function playScannerBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1250, ctx.currentTime);
    gain.gain.setValueAtTime(0.25, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.12);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
  } catch {}
}

export const BarcodeScannerModal: React.FC<BarcodeScannerModalProps> = ({ open, onClose, onScan }) => {
  const videoBoxRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [statusMsg, setStatusMsg] = useState('Apunta la cámara al código de barras o QR');
  const [usePhotoMode, setUsePhotoMode] = useState(false);
  const [lastScannedCode, setLastScannedCode] = useState<string | null>(null);
  const [scanCount, setScanCount] = useState<number>(0);

  const lastCodeRef = useRef<string>('');
  const lastTimeRef = useRef<number>(0);

  const processDetectedCode = (rawCode: string) => {
    const clean = String(rawCode).trim();
    if (!clean) return;

    const now = Date.now();
    // Anti-rebote: Si es el mismo código esperar 750ms. Si es un producto diferente: 0ms de espera
    if (clean === lastCodeRef.current && now - lastTimeRef.current < 750) {
      return;
    }

    lastCodeRef.current = clean;
    lastTimeRef.current = now;

    if (navigator.vibrate) {
      try {
        navigator.vibrate(40);
      } catch {}
    }
    playScannerBeep();

    setLastScannedCode(clean);
    setScanCount((prev) => prev + 1);
    setStatusMsg(`✔ Escaneado: ${clean} (Continúa escaneando o toca Cerrar)`);

    // Notificar al consumidor SIN cerrar el modal automáticamente
    onScan(clean);
  };

  const isInsecureOrigin =
    typeof window !== 'undefined' &&
    !window.isSecureContext &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1';

  useEffect(() => {
    if (!open) return;

    const canLiveStream =
      typeof window !== 'undefined' &&
      window.isSecureContext &&
      !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

    if (!canLiveStream) {
      setUsePhotoMode(true);
      setStatusMsg(
        'En conexiones sin HTTPS (http://), Android/iOS bloquea el video en vivo. Usa HTTPS o toma foto del código:'
      );
      return;
    }

    setUsePhotoMode(false);
    let cancelled = false;
    let stream: MediaStream | null = null;
    let stopLoop: (() => void) | null = null;
    let scanner: Html5Qrcode | null = null;

    const startLive = async () => {
      const box = videoBoxRef.current;
      if (!box) return;
      box.innerHTML = '';

      // 1. Camino de Máximo Rendimiento: detector nativo + cámara principal + franja central
      const detector = await crearDetectorNativo();
      if (detector) {
        try {
          stream = await abrirCamaraTrasera();

          if (cancelled) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }

          const video = document.createElement('video');
          video.setAttribute('playsinline', 'true');
          video.muted = true;
          video.autoplay = true;
          video.style.width = '100%';
          video.style.height = '100%';
          video.style.objectFit = 'cover';
          video.srcObject = stream;
          box.appendChild(video);
          await video.play();

          if (!cancelled) {
            setStatusMsg('Apunta la cámara al código de barras o QR');
          }

          stopLoop = iniciarBucleDeteccion(video, detector, processDetectedCode, { roiAlto: 0.55 });
          return;
        } catch (e) {
          console.warn('Fallo cámara nativa en modal, usando Html5Qrcode:', e);
        }
      }

      // 2. Camino Fallback Universal con Html5Qrcode
      try {
        setStatusMsg('Iniciando cámara...');
        const containerId = 'colmapp_h5_live_scanner';
        let container = document.getElementById(containerId);
        if (!container) {
          container = document.createElement('div');
          container.id = containerId;
          container.style.width = '100%';
          container.style.height = '100%';
          box.appendChild(container);
        }

        scanner = new Html5Qrcode(containerId, {
          formatsToSupport: FORMATOS_HTML5,
          verbose: false,
          experimentalFeatures: { useBarCodeDetectorIfSupported: true },
        });

        const filtrar = filtrarLecturaHtml5();
        await scanner.start(
          { facingMode: 'environment' },
          { ...configHtml5Optimizada(0.5), aspectRatio: 1.333 },
          (decodedText: string) => {
            if (cancelled) return;
            const valido = filtrar(decodedText);
            if (valido) processDetectedCode(valido);
          },
          () => {} // Ignorar cuadros sin detección
        );

        // Enfoque continuo y zoom moderado también en el camino de respaldo
        await ajustarScannerHtml5(scanner);

        if (!cancelled) {
          setStatusMsg('Apunta la cámara al código de barras o QR');
        }
      } catch (err: any) {
        if (cancelled) return;
        setUsePhotoMode(true);
        setStatusMsg('Cámara en vivo no disponible (' + (err?.message || 'Permiso denegado') + '). Usa foto del código:');
      }
    };

    void startLive();

    return () => {
      cancelled = true;
      if (stopLoop) stopLoop();
      if (stream) stream.getTracks().forEach((t) => t.stop());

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
    };
  }, [open, onClose, onScan]);

  const handleFileCapture = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0];
    e.target.value = '';
    if (!rawFile) return;
    setStatusMsg('Procesando imagen y leyendo código de barras...');
    try {
      const { canvas, file } = await normalizeImageFile(rawFile, 1280);

      // 1. Intentar con BarcodeDetector si está disponible
      if ('BarcodeDetector' in window && (window as any).BarcodeDetector) {
        try {
          const detector = new (window as any).BarcodeDetector({
            formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf', 'qr_code'],
          });
          const codes = await detector.detect(canvas);
          if (codes && codes.length > 0 && codes[0].rawValue) {
            processDetectedCode(String(codes[0].rawValue));
            return;
          }
        } catch {}
      }

      // 2. Decodificación local con Html5Qrcode
      const tmpId = 'tsx_scanner_file_tmp';
      let tmp = document.getElementById(tmpId);
      if (!tmp) {
        tmp = document.createElement('div');
        tmp.id = tmpId;
        tmp.style.display = 'none';
        document.body.appendChild(tmp);
      }
      const fileScanner = new Html5Qrcode(tmpId, {
        formatsToSupport: SUPPORTED_BARCODE_FORMATS,
        verbose: false,
      });
      const decodedText = await fileScanner.scanFile(file, true);
      try {
        fileScanner.clear();
      } catch {}

      if (decodedText) {
        processDetectedCode(decodedText);
        return;
      }
      setStatusMsg('No se detectó ningún código legible en la foto. Intenta con mejor iluminación.');
    } catch {
      setStatusMsg('No se detectó ningún código en la foto. Enfoca más cerca y con buena luz.');
    }
  };

  if (!open) return null;

  return (
    <div className="scanner-overlay">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        style={{ display: 'none' }}
        onChange={handleFileCapture}
      />

      {lastScannedCode && (
        <div
          style={{
            position: 'absolute',
            top: 24,
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'rgba(16, 185, 129, 0.92)',
            color: '#ffffff',
            padding: '8px 16px',
            borderRadius: 20,
            fontSize: '0.85rem',
            fontWeight: 800,
            boxShadow: '0 4px 20px rgba(0, 0, 0, 0.4)',
            zIndex: 10,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <span>✔ Último: {lastScannedCode}</span>
          <span style={{ background: 'rgba(0,0,0,0.25)', padding: '2px 8px', borderRadius: 10, fontSize: '0.75rem' }}>
            #{scanCount}
          </span>
        </div>
      )}

      {!usePhotoMode ? (
        <div ref={videoBoxRef} className="scanner-video-box" />
      ) : (
        <div className="scanner-photo-card" style={{ maxWidth: 380, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ fontSize: '2.4rem' }}>📷</div>
          {isInsecureOrigin && (
            <div
              style={{
                background: 'rgba(16,185,129,0.14)',
                border: '1px solid rgba(16,185,129,0.4)',
                borderRadius: 10,
                padding: '10px 12px',
                fontSize: '0.8rem',
                color: '#a7f3d0',
                lineHeight: 1.4,
              }}
            >
              💡 <strong>¿Quieres escáner en vivo sin tomar foto?</strong>
              <br />
              Abre la versión segura con HTTPS o localhost para cámara directa.
            </div>
          )}
          <button type="button" className="btn-primary-tsx" onClick={() => fileInputRef.current?.click()}>
            📸 Tomar Foto del Código
          </button>
        </div>
      )}

      <div className="scanner-msg">{statusMsg}</div>

      <button type="button" className="scanner-close-btn" onClick={onClose}>
        Cerrar
      </button>
    </div>
  );
};
