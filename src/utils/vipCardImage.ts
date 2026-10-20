import QRCode from 'qrcode';
import { ClienteCalculado, DatosColmado, generarNumeroCuentaCliente } from '../types';

const SANS = '-apple-system, "Segoe UI", Roboto, Arial, sans-serif';
const MONO = 'ui-monospace, "Cascadia Code", "Segoe UI Mono", Menlo, Consolas, monospace';

const CARD_W = 1000;
const CARD_H = 625;
const RADIUS = 44;
const MARGIN = 44;
const GAP = 52;

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function ajustarTexto(
  ctx: CanvasRenderingContext2D,
  texto: string,
  maxWidth: number
): string {
  if (ctx.measureText(texto).width <= maxWidth) return texto;
  let recorte = texto;
  while (recorte.length > 1 && ctx.measureText(recorte + '…').width > maxWidth) {
    recorte = recorte.slice(0, -1);
  }
  return recorte + '…';
}

function envolverTexto(
  ctx: CanvasRenderingContext2D,
  texto: string,
  maxWidth: number
): string[] {
  const palabras = texto.split(' ');
  const lineas: string[] = [];
  let actual = '';
  for (const palabra of palabras) {
    const prueba = actual ? actual + ' ' + palabra : palabra;
    if (ctx.measureText(prueba).width > maxWidth && actual) {
      lineas.push(actual);
      actual = palabra;
    } else {
      actual = prueba;
    }
  }
  if (actual) lineas.push(actual);
  return lineas;
}

function dibujarOnda(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  inicioY: number,
  controlY: number,
  finY: number,
  color: string
) {
  ctx.beginPath();
  ctx.moveTo(x, y + inicioY);
  ctx.quadraticCurveTo(x + CARD_W / 2, y + controlY, x + CARD_W, y + finY);
  ctx.lineTo(x + CARD_W, y + CARD_H);
  ctx.lineTo(x, y + CARD_H);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function dibujarFrente(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  cliente: ClienteCalculado,
  datosColmado: DatosColmado,
  numeroCuenta: string
) {
  ctx.save();
  roundRect(ctx, x, y, CARD_W, CARD_H, RADIUS);
  ctx.clip();

  const grad = ctx.createLinearGradient(x, y, x + CARD_W, y + CARD_H);
  grad.addColorStop(0, '#2563eb');
  grad.addColorStop(0.55, '#1d4ed8');
  grad.addColorStop(1, '#4f46e5');
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, CARD_W, CARD_H);

  dibujarOnda(ctx, x, y, CARD_H * 0.62, CARD_H * 0.78, CARD_H * 0.66, '#ff5722');

  const pad = 64;

  // Chip
  const chipX = x + pad;
  const chipY = y + pad;
  const chipW = 96;
  const chipH = 68;
  const chipGrad = ctx.createLinearGradient(chipX, chipY, chipX + chipW, chipY + chipH);
  chipGrad.addColorStop(0, '#fde68a');
  chipGrad.addColorStop(1, '#d97706');
  roundRect(ctx, chipX, chipY, chipW, chipH, 12);
  ctx.fillStyle = chipGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(180,83,9,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(chipX + 6, chipY + chipH / 2);
  ctx.lineTo(chipX + chipW - 6, chipY + chipH / 2);
  ctx.stroke();

  // Contactless
  const cx = chipX + chipW + 40;
  const cy = chipY + chipH / 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  [16, 27, 38].forEach(r => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, -Math.PI / 3, Math.PI / 3);
    ctx.stroke();
  });

  // Nombre del negocio
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.font = `900 24px ${SANS}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.letterSpacing = '2px';
  ctx.fillText(
    ajustarTexto(ctx, (datosColmado.nombre || 'SÚPER COLMADO DAVID').toUpperCase(), 520),
    x + CARD_W - pad,
    y + pad + 44
  );
  ctx.letterSpacing = '0px';

  // Bloque inferior izquierdo
  ctx.textAlign = 'left';
  ctx.font = `700 18px ${SANS}`;
  ctx.fillStyle = '#ffedd5';
  ctx.fillText('TITULAR', x + pad, y + CARD_H - 158);

  ctx.font = `900 42px ${SANS}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(
    ajustarTexto(ctx, (cliente.nombre || '').toUpperCase(), 560),
    x + pad,
    y + CARD_H - 108
  );

  ctx.font = `700 26px ${MONO}`;
  ctx.fillStyle = '#ffffff';
  ctx.letterSpacing = '3px';
  ctx.fillText(numeroCuenta, x + pad, y + CARD_H - 64);
  ctx.letterSpacing = '0px';

  // Marca derecha
  ctx.textAlign = 'right';
  ctx.font = `900 16px ${SANS}`;
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.letterSpacing = '3px';
  ctx.fillText('DÉBITO', x + CARD_W - pad, y + CARD_H - 158);
  ctx.letterSpacing = '0px';

  ctx.font = `italic 900 46px ${SANS}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText('Comercio', x + CARD_W - pad, y + CARD_H - 100);

  ctx.restore();
}

function dibujarReverso(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  cliente: ClienteCalculado,
  datosColmado: DatosColmado,
  numeroCuenta: string,
  qrCanvas: HTMLCanvasElement | null
) {
  ctx.save();
  roundRect(ctx, x, y, CARD_W, CARD_H, RADIUS);
  ctx.clip();

  const grad = ctx.createLinearGradient(x, y, x + CARD_W, y + CARD_H);
  grad.addColorStop(0, '#1d4ed8');
  grad.addColorStop(0.5, '#1e40af');
  grad.addColorStop(1, '#1e1b4b');
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, CARD_W, CARD_H);

  ctx.globalAlpha = 0.85;
  dibujarOnda(ctx, x, y, CARD_H * 0.76, CARD_H * 0.88, CARD_H * 0.78, '#ff5722');
  ctx.globalAlpha = 1;

  const pad = 56;

  // Banda magnética
  ctx.fillStyle = 'rgba(2,6,23,0.9)';
  ctx.fillRect(x, y + 40, CARD_W, 46);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `400 15px ${MONO}`;
  ctx.fillStyle = '#cbd5e1';
  ctx.letterSpacing = '2px';
  ctx.fillText('TARJETA DE CRÉDITO / FIADO AUTORIZADO', x + pad, y + 63);
  ctx.letterSpacing = '0px';
  ctx.textAlign = 'right';
  ctx.font = `700 17px ${MONO}`;
  ctx.fillStyle = '#fcd34d';
  ctx.fillText(numeroCuenta, x + CARD_W - pad, y + 63);

  // Caja del QR
  const qrBoxX = x + pad;
  const qrBoxY = y + 150;
  const qrBoxSize = 236;
  roundRect(ctx, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize, 24);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  if (qrCanvas) {
    const qrPad = 20;
    ctx.drawImage(
      qrCanvas,
      qrBoxX + qrPad,
      qrBoxY + qrPad,
      qrBoxSize - qrPad * 2,
      qrBoxSize - qrPad * 2
    );
  }
  ctx.textAlign = 'center';
  ctx.font = `700 12px ${SANS}`;
  ctx.fillStyle = '#93c5fd';
  ctx.fillText('ESCANEA PARA IDENTIFICARTE', x + pad + qrBoxSize / 2, y + qrBoxY - y + qrBoxSize + 4);

  // Información derecha
  const infoX = qrBoxX + qrBoxSize + 44;
  const infoW = x + CARD_W - pad - infoX;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  ctx.font = `700 14px ${SANS}`;
  ctx.fillStyle = '#bfdbfe';
  ctx.letterSpacing = '2px';
  ctx.fillText('TITULAR AUTORIZADO', infoX, y + 170);
  ctx.letterSpacing = '0px';

  ctx.font = `900 30px ${SANS}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(ajustarTexto(ctx, (cliente.nombre || '').toUpperCase(), infoW), infoX, y + 206);

  const colY = y + 262;
  ctx.font = `700 13px ${SANS}`;
  ctx.fillStyle = '#93c5fd';
  ctx.fillText('TELÉFONO', infoX, colY);
  ctx.fillText('CICLO PAGO', infoX + 260, colY);

  ctx.font = `700 20px ${MONO}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(cliente.telefono || '—', infoX, colY + 30);
  ctx.font = `700 20px ${SANS}`;
  ctx.fillStyle = '#fcd34d';
  ctx.fillText(`Días ${cliente.diasPago || '15,30'}`, infoX + 260, colY + 30);

  // Separador + aviso DB
  ctx.beginPath();
  ctx.moveTo(infoX, y + 330);
  ctx.lineTo(x + CARD_W - pad, y + 330);
  ctx.strokeStyle = 'rgba(255,255,255,0.2)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.font = `900 20px ${SANS}`;
  ctx.fillStyle = '#ffffff';
  const aviso = envolverTexto(
    ctx,
    "Esta tarjeta es emitida por DB (David's Business Group)",
    infoW
  ).slice(0, 2);
  aviso.forEach((linea, i) => ctx.fillText(linea, infoX, y + 368 + i * 26));

  ctx.font = `500 15px ${SANS}`;
  ctx.fillStyle = 'rgba(191,219,254,0.92)';
  const uso = envolverTexto(
    ctx,
    `Uso personal e intransferible en ${datosColmado.nombre || 'Súper Colmado DAVID'} · Tel: ${datosColmado.telefono || ''}`,
    infoW
  ).slice(0, 2);
  uso.forEach((linea, i) => ctx.fillText(linea, infoX, y + 368 + aviso.length * 26 + 8 + i * 20));

  // Pie
  ctx.font = `700 15px ${SANS}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText("DB · David's Business Group", x + pad, y + CARD_H - 42);
  ctx.textAlign = 'right';
  ctx.fillText('Toca la tarjeta para girar', x + CARD_W - pad, y + CARD_H - 42);

  ctx.restore();
}

export async function descargarTarjetaVipImagen(
  cliente: ClienteCalculado,
  datosColmado: DatosColmado
): Promise<void> {
  if (!cliente) throw new Error('Cliente no válido');

  const numeroCuenta = cliente.numeroCuenta || generarNumeroCuentaCliente(cliente.id);

  let qrCanvas: HTMLCanvasElement | null = null;
  try {
    const payload = JSON.stringify({
      tipo: 'CLIENTE_COLMADO_DAVID',
      id: cliente.id,
      nombre: cliente.nombre,
      telefono: cliente.telefono,
      numeroCuenta,
      apodo: cliente.apodo || '',
      codigoQR: cliente.codigoQR || `QR-${cliente.id}-${cliente.telefono}`
    });
    qrCanvas = document.createElement('canvas');
    await QRCode.toCanvas(qrCanvas, payload, {
      width: 400,
      margin: 1,
      color: { dark: '#1e3a8a', light: '#ffffff' }
    });
  } catch (err) {
    console.error('No se pudo generar el QR para la imagen de la tarjeta:', err);
    qrCanvas = null;
  }

  const totalW = CARD_W + MARGIN * 2;
  const totalH = MARGIN * 2 + CARD_H * 2 + GAP;
  const escala = 2;

  const canvas = document.createElement('canvas');
  canvas.width = totalW * escala;
  canvas.height = totalH * escala;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No se pudo crear el lienzo de la tarjeta');
  ctx.scale(escala, escala);

  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, totalW, totalH);

  dibujarFrente(ctx, MARGIN, MARGIN, cliente, datosColmado, numeroCuenta);
  dibujarReverso(ctx, MARGIN, MARGIN + CARD_H + GAP, cliente, datosColmado, numeroCuenta, qrCanvas);

  const dataUrl = canvas.toDataURL('image/png');
  const safeNombre = (cliente.nombre || 'cliente')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase() || 'cliente';

  const enlace = document.createElement('a');
  enlace.href = dataUrl;
  enlace.download = `Tarjeta_VIP_${safeNombre}.png`;
  document.body.appendChild(enlace);
  enlace.click();
  document.body.removeChild(enlace);
}
