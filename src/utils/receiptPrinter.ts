// src/utils/receiptPrinter.ts
// Utilidad especializada para impresión limpia de tickets térmicos (80mm/58mm) y facturas e-CF DGII.
// Aísla el ticket en un iframe oculto sin elementos de interfaz, bordes de modal ni fondos oscuros.

export interface PrintReceiptOptions {
  paperWidth?: '80mm' | '58mm' | 'full';
  title?: string;
}

export function printReceiptById(elementId: string, options: PrintReceiptOptions = {}): boolean {
  if (typeof document === 'undefined') return false;

  const { paperWidth = '80mm', title = 'Comprobante de Venta' } = options;
  const element = document.getElementById(elementId);
  if (!element) {
    window.print();
    return false;
  }

  // Eliminar iframe previo de impresión si existe
  const oldIframe = document.getElementById('colmapp-receipt-print-iframe');
  if (oldIframe) {
    oldIframe.remove();
  }

  const widthStyle = paperWidth === '58mm' ? '58mm' : paperWidth === '80mm' ? '80mm' : '100%';

  // Creamos el iframe fuera de pantalla pero con dimensiones reales.
  // NO usar width: 0, height: 0, visibility: hidden ni opacity: 0 porque Chromium/Blink
  // se niega a renderizar e imprimir frames sin superficie visual activa.
  const iframe = document.createElement('iframe');
  iframe.id = 'colmapp-receipt-print-iframe';
  iframe.style.position = 'fixed';
  iframe.style.top = '0';
  iframe.style.left = '-9999px';
  iframe.style.width = paperWidth === 'full' ? '210mm' : widthStyle;
  iframe.style.height = '1000px';
  iframe.style.border = 'none';
  iframe.style.margin = '0';
  iframe.style.padding = '0';
  iframe.style.zIndex = '-9999';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    window.print();
    return false;
  }

  doc.open();
  doc.write(`
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="utf-8">
      <title>${title}</title>
      <style>
        @page {
          margin: 0;
          size: ${paperWidth === 'full' ? 'auto' : `${widthStyle} auto`};
        }
        * {
          box-sizing: border-box;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        html, body {
          margin: 0 !important;
          padding: 0 !important;
          background: #ffffff !important;
          color: #000000 !important;
          font-family: 'Courier New', Courier, monospace, -apple-system, BlinkMacSystemFont, sans-serif;
          font-size: 12px;
          line-height: 1.35;
          width: ${widthStyle};
          max-width: 100%;
        }
        .receipt-container {
          width: ${widthStyle};
          max-width: 100%;
          margin: 0 auto;
          padding: 4mm 3mm 8mm 3mm;
          background: #ffffff !important;
          color: #000000 !important;
          box-shadow: none !important;
          border: none !important;
          border-radius: 0 !important;
        }
        .receipt-container * {
          color: #000000 !important;
          box-shadow: none !important;
        }
        /* Ocultar botones, enlaces y elementos interactivos que no deben salir en papel */
        button, a, .no-print {
          display: none !important;
        }
        img {
          display: block;
          margin: 6px auto;
          max-width: 130px;
          height: auto;
          image-rendering: -webkit-optimize-contrast;
          image-rendering: pixelated;
        }
        @media print {
          body {
            width: ${widthStyle};
            margin: 0 !important;
            padding: 0 !important;
          }
          .receipt-container {
            box-shadow: none !important;
            border-radius: 0 !important;
            border: none !important;
            padding: 4mm 3mm 8mm 3mm !important;
          }
        }
      </style>
    </head>
    <body>
      <div class="receipt-container">
        ${element.innerHTML}
      </div>
    </body>
    </html>
  `);
  doc.close();

  const printAction = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch (err) {
      console.warn('[ReceiptPrinter] Fallback a window.print():', err);
      window.print();
    } finally {
      // Limpieza segura del iframe auxiliar tras la llamada de impresión
      setTimeout(() => {
        try {
          const toRemove = document.getElementById('colmapp-receipt-print-iframe');
          toRemove?.remove();
        } catch {}
      }, 1500);
    }
  };

  // Asegurar que imágenes como el código QR se hayan decodificado antes de invocar print()
  setTimeout(() => {
    try {
      const images = iframe.contentDocument?.images;
      if (images && images.length > 0) {
        let pending = images.length;
        const onDone = () => {
          pending--;
          if (pending <= 0) {
            printAction();
          }
        };

        for (let i = 0; i < images.length; i++) {
          const img = images[i];
          if (img.complete) {
            pending--;
          } else {
            img.onload = onDone;
            img.onerror = onDone;
          }
        }

        if (pending <= 0) {
          printAction();
        } else {
          // Timeout de seguridad en caso de que alguna imagen tarde
          setTimeout(printAction, 300);
        }
      } else {
        printAction();
      }
    } catch {
      printAction();
    }
  }, 120);

  return true;
}
