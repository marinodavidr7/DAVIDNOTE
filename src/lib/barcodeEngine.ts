import { Html5QrcodeSupportedFormats } from 'html5-qrcode';

/**
 * Motor de escaneo compartido (POS + Pistola Móvil).
 *
 * Mejoras de velocidad y precisión:
 *  1. Solo los formatos que usan los productos de colmado (EAN/UPC/Code-128).
 *  2. Se analiza solo la franja central (ROI) donde apunta el usuario.
 *  3. Cámara trasera PRINCIPAL (no gran angular), enfoque continuo y zoom moderado.
 *  4. Validación del dígito de control EAN/UPC para descartar lecturas falsas.
 */

// 1. Formatos de colmado (sin QR, PDF417, ITF, etc. que hacen trabajar de más al detector)
export const FORMATOS_NATIVOS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'];

export const FORMATOS_HTML5 = [
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.CODE_128,
];

const CAMARA_GUARDADA_KEY = 'colmapp_scanner_camera_id';
const ZOOM_PREFERIDO = 1.5;

/** Verifica el dígito de control GTIN (EAN-8, UPC-A, EAN-13, GTIN-14). */
function checksumGtinValido(digitos: string): boolean {
  const nums = digitos.split('').map(Number);
  const control = nums.pop()!;
  let suma = 0;
  // Desde la derecha: posiciones impares x3, pares x1
  for (let i = nums.length - 1, peso = 3; i >= 0; i--, peso = peso === 3 ? 1 : 3) {
    suma += nums[i] * peso;
  }
  return (10 - (suma % 10)) % 10 === control;
}

/** Expande un UPC-E de 8 dígitos a UPC-A de 12 para poder validar su checksum. */
function expandirUpcE(upce: string): string | null {
  if (!/^[01]\d{7}$/.test(upce)) return null;
  const s = upce[0];
  const d = upce.slice(1, 7);
  const cd = upce[7];
  const ult = d[5];
  let cuerpo: string;
  if ('012'.includes(ult)) cuerpo = d.slice(0, 2) + ult + '0000' + d.slice(2, 5);
  else if (ult === '3') cuerpo = d.slice(0, 3) + '00000' + d.slice(3, 5);
  else if (ult === '4') cuerpo = d.slice(0, 4) + '00000' + d[4];
  else cuerpo = d.slice(0, 5) + '0000' + ult;
  return s + cuerpo + cd;
}

export type ResultadoValidacion = 'valido' | 'invalido' | 'sin_checksum';

/**
 * Clasifica un código leído:
 * - 'valido': EAN/UPC con dígito de control correcto (se acepta al instante).
 * - 'invalido': numérico con longitud EAN/UPC pero checksum incorrecto (lectura falsa, se descarta).
 * - 'sin_checksum': Code-128 u otros sin control verificable (requiere doble lectura).
 */
export function validarCodigo(codigo: string, formato?: string): ResultadoValidacion {
  const c = codigo.trim();
  if (!c) return 'invalido';

  if (/^\d+$/.test(c)) {
    if (formato === 'upc_e' && c.length === 8) {
      const expandido = expandirUpcE(c);
      return expandido && checksumGtinValido(expandido) ? 'valido' : 'invalido';
    }
    if ([8, 12, 13, 14].includes(c.length)) {
      if (checksumGtinValido(c)) return 'valido';
      // Un UPC-E de 8 dígitos puede venir sin el formato informado
      if (c.length === 8) {
        const expandido = expandirUpcE(c);
        if (expandido && checksumGtinValido(expandido)) return 'valido';
      }
      return formato === 'code_128' ? 'sin_checksum' : 'invalido';
    }
  }

  return c.length >= 3 ? 'sin_checksum' : 'invalido';
}

/** Restricciones base: cámara trasera, resolución suficiente para barras finas. */
function restriccionesBase(deviceId?: string): MediaTrackConstraints {
  return {
    ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: 'environment' } }),
    width: { ideal: 1920 },
    height: { ideal: 1080 },
    frameRate: { ideal: 30 },
  };
}

/** Elige la cámara trasera principal descartando gran angular, macro, tele y profundidad. */
async function elegirCamaraPrincipal(): Promise<string | null> {
  try {
    const dispositivos = await navigator.mediaDevices.enumerateDevices();
    const traseras = dispositivos.filter(
      (d) => d.kind === 'videoinput' && /back|rear|trasera|environment/i.test(d.label)
    );
    if (traseras.length === 0) return null;

    const descartar = /ultra|wide|gran\s*angular|0[.,]5|macro|tele|depth|profundidad|dual|triple/i;
    const candidatas = traseras.filter((d) => !descartar.test(d.label));
    const lista = candidatas.length > 0 ? candidatas : traseras;

    // En Android la principal suele ser "camera2 0" (el índice más bajo)
    const ordenadas = [...lista].sort((a, b) => {
      const na = Number((a.label.match(/(\d+)/) || [])[1] ?? 99);
      const nb = Number((b.label.match(/(\d+)/) || [])[1] ?? 99);
      return na - nb;
    });
    return ordenadas[0]?.deviceId || null;
  } catch {
    return null;
  }
}

/** Aplica enfoque continuo y zoom moderado si el dispositivo lo soporta. */
export async function ajustarPista(track: MediaStreamTrack): Promise<void> {
  const caps: any = (track as any).getCapabilities ? (track as any).getCapabilities() : {};
  const avanzadas: any[] = [];

  if (Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
    avanzadas.push({ focusMode: 'continuous' });
  }
  if (caps.zoom && typeof caps.zoom.max === 'number' && caps.zoom.max >= ZOOM_PREFERIDO) {
    const zoom = Math.max(caps.zoom.min ?? 1, Math.min(ZOOM_PREFERIDO, caps.zoom.max));
    avanzadas.push({ zoom });
  }

  for (const restriccion of avanzadas) {
    try {
      await track.applyConstraints({ advanced: [restriccion] } as any);
    } catch {}
  }
}

/**
 * Abre la cámara trasera principal con enfoque continuo y zoom moderado.
 * Recuerda la cámara elegida para que la próxima apertura sea instantánea.
 */
export async function abrirCamaraTrasera(): Promise<MediaStream> {
  const guardada = localStorage.getItem(CAMARA_GUARDADA_KEY) || undefined;

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: restriccionesBase(guardada), audio: false });
  } catch {
    // La cámara guardada ya no existe (otro teléfono / permisos): volver a la genérica
    localStorage.removeItem(CAMARA_GUARDADA_KEY);
    stream = await navigator.mediaDevices.getUserMedia({ video: restriccionesBase(), audio: false });
  }

  // Primera vez: con el permiso ya concedido podemos leer las etiquetas y elegir la principal
  if (!guardada) {
    const actual = stream.getVideoTracks()[0]?.getSettings().deviceId;
    const principal = await elegirCamaraPrincipal();
    if (principal && principal !== actual) {
      try {
        const nuevo = await navigator.mediaDevices.getUserMedia({
          video: restriccionesBase(principal),
          audio: false,
        });
        stream.getTracks().forEach((t) => t.stop());
        stream = nuevo;
      } catch {}
    }
    const final = stream.getVideoTracks()[0]?.getSettings().deviceId;
    if (final) localStorage.setItem(CAMARA_GUARDADA_KEY, final);
  }

  const track = stream.getVideoTracks()[0];
  if (track) await ajustarPista(track);
  return stream;
}

export function tieneDetectorNativo(): boolean {
  return typeof window !== 'undefined' && 'BarcodeDetector' in window && !!(window as any).BarcodeDetector;
}

export async function crearDetectorNativo(): Promise<any | null> {
  if (!tieneDetectorNativo()) return null;
  const BD = (window as any).BarcodeDetector;
  try {
    let formatos = FORMATOS_NATIVOS;
    if (typeof BD.getSupportedFormats === 'function') {
      const soportados: string[] = await BD.getSupportedFormats();
      formatos = FORMATOS_NATIVOS.filter((f) => soportados.includes(f));
      if (formatos.length === 0) return null;
    }
    return new BD({ formats: formatos });
  } catch {
    return null;
  }
}

export interface OpcionesBucle {
  /** Alto de la franja analizada como fracción del cuadro (0-1). */
  roiAlto?: number;
  /** Centro vertical de la franja como fracción del cuadro (0-1). */
  roiCentroY?: number;
}

/**
 * Bucle de detección continuo sobre la franja central del video.
 * Solo emite códigos validados: EAN/UPC con checksum correcto al instante,
 * y Code-128 tras dos lecturas idénticas consecutivas.
 * Devuelve una función para detener el bucle.
 */
export function iniciarBucleDeteccion(
  video: HTMLVideoElement,
  detector: any,
  onCodigo: (codigo: string) => void,
  opciones: OpcionesBucle = {}
): () => void {
  const roiAlto = opciones.roiAlto ?? 0.5;
  const roiCentroY = opciones.roiCentroY ?? 0.5;

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { alpha: false });

  let detenido = false;
  let ocupado = false;
  let rafId: number | null = null;
  let pendiente: { codigo: string; t: number } | null = null;
  const usaRvfc = 'requestVideoFrameCallback' in video;

  const programar = () => {
    if (detenido) return;
    if (usaRvfc) (video as any).requestVideoFrameCallback(tick);
    else rafId = requestAnimationFrame(tick);
  };

  const tick = async () => {
    if (detenido) return;
    if (!ocupado && video.readyState >= 2 && video.videoWidth > 0 && ctx) {
      ocupado = true;
      try {
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        const sh = Math.round(vh * roiAlto);
        const sy = Math.max(0, Math.min(vh - sh, Math.round(vh * roiCentroY - sh / 2)));
        if (canvas.width !== vw || canvas.height !== sh) {
          canvas.width = vw;
          canvas.height = sh;
        }
        ctx.drawImage(video, 0, sy, vw, sh, 0, 0, vw, sh);

        const codigos = await detector.detect(canvas);
        if (!detenido && codigos && codigos.length > 0) {
          for (const c of codigos) {
            const raw = String(c.rawValue || '').trim();
            const estado = validarCodigo(raw, c.format);
            if (estado === 'valido') {
              pendiente = null;
              onCodigo(raw);
              break;
            }
            if (estado === 'sin_checksum') {
              const ahora = performance.now();
              if (pendiente && pendiente.codigo === raw && ahora - pendiente.t < 600) {
                pendiente = null;
                onCodigo(raw);
              } else {
                pendiente = { codigo: raw, t: ahora };
              }
              break;
            }
          }
        }
      } catch {}
      ocupado = false;
    }
    programar();
  };

  programar();

  return () => {
    detenido = true;
    if (rafId) cancelAnimationFrame(rafId);
  };
}

/** Configuración optimizada para el camino de respaldo con Html5Qrcode (iPhone / navegadores sin detector nativo). */
export function configHtml5Optimizada(altoFranja = 0.45) {
  return {
    fps: 20,
    qrbox: (vw: number, vh: number) => ({
      width: Math.max(150, Math.floor(vw * 0.9)),
      height: Math.max(80, Math.floor(vh * altoFranja)),
    }),
    disableFlip: true,
    videoConstraints: {
      ...restriccionesBase(localStorage.getItem(CAMARA_GUARDADA_KEY) || undefined),
      advanced: [{ focusMode: 'continuous' } as any],
    },
  };
}

/** Enfoque continuo y zoom moderado para el camino Html5Qrcode (usa su API, no expone la pista). */
export async function ajustarScannerHtml5(scanner: {
  getRunningTrackCapabilities(): MediaTrackCapabilities;
  applyVideoConstraints(c: MediaTrackConstraints): Promise<void>;
}): Promise<void> {
  let caps: any = {};
  try {
    caps = scanner.getRunningTrackCapabilities() || {};
  } catch {
    return;
  }
  if (Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
    try {
      await scanner.applyVideoConstraints({ advanced: [{ focusMode: 'continuous' } as any] });
    } catch {}
  }
  if (caps.zoom && typeof caps.zoom.max === 'number' && caps.zoom.max >= ZOOM_PREFERIDO) {
    const zoom = Math.max(caps.zoom.min ?? 1, Math.min(ZOOM_PREFERIDO, caps.zoom.max));
    try {
      await scanner.applyVideoConstraints({ advanced: [{ zoom } as any] });
    } catch {}
  }
}

/** Acepta un código del camino Html5Qrcode solo si no es una lectura falsa evidente. */
export function filtrarLecturaHtml5(): (codigo: string) => string | null {
  let pendiente: { codigo: string; t: number } | null = null;
  return (codigo: string) => {
    const raw = codigo.trim();
    const estado = validarCodigo(raw);
    if (estado === 'valido') return raw;
    if (estado === 'invalido') return null;
    const ahora = performance.now();
    if (pendiente && pendiente.codigo === raw && ahora - pendiente.t < 900) {
      pendiente = null;
      return raw;
    }
    pendiente = { codigo: raw, t: ahora };
    return null;
  };
}
