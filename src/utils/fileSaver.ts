import { Capacitor } from '@capacitor/core';

/**
 * Mapeo rápido de extensiones comunes a MIME types
 */
function getMimeType(filename: string, fallbackMime?: string): string {
  if (fallbackMime) return fallbackMime;
  const ext = filename.split('.').pop()?.toLowerCase();
  switch (ext) {
    case 'xlsx':
      return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    case 'pdf':
      return 'application/pdf';
    case 'csv':
      return 'text/csv;charset=utf-8;';
    case 'txt':
      return 'text/plain;charset=utf-8;';
    case 'png':
      return 'image/png';
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'json':
      return 'application/json';
    default:
      return 'application/octet-stream';
  }
}

/**
 * Convierte un Blob o ArrayBuffer a Base64 de forma eficiente
 */
async function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const base64 = dataUrl.split(',')[1] || '';
      resolve(base64);
    };
    reader.readAsDataURL(blob);
  });
}

/**
 * Guarda o descarga cualquier archivo preguntando al usuario dónde guardarlo:
 * 1. En Navegador con soporte File System Access API -> Lanza el selector nativo "Guardar como..." (Save File Picker).
 * 2. En APK Android (Capacitor) -> Guarda en almacenamiento local e invoca el diálogo nativo de Android ("Guardar en Drive", "Mis Archivos", "Descargas", etc.).
 * 3. Fallback Web -> Descarga directa vía enlace HTML5.
 */
export async function guardarArchivoConDestino(
  data: Blob | Uint8Array | ArrayBuffer | string,
  nombreArchivo: string,
  customMimeType?: string
): Promise<boolean> {
  const mimeType = getMimeType(nombreArchivo, customMimeType);

  let blob: Blob;
  if (data instanceof Blob) {
    blob = data;
  } else if (typeof data === 'string') {
    blob = new Blob([data], { type: mimeType });
  } else {
    // ArrayBuffer o Uint8Array
    blob = new Blob([data as any], { type: mimeType });
  }

  // 1. Selector nativo del sistema de archivos si está soportado (Chrome / Edge / navegadores modernos)
  if (typeof window !== 'undefined' && 'showSaveFilePicker' in window) {
    try {
      const ext = '.' + (nombreArchivo.split('.').pop() || 'dat');
      const handle = await (window as any).showSaveFilePicker({
        suggestedName: nombreArchivo,
        types: [
          {
            description: 'Archivo',
            accept: {
              [mimeType]: [ext]
            }
          }
        ]
      });

      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return true;
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        // El usuario canceló conscientemente la ventana de guardar; no forzar descarga
        return false;
      }
      console.warn('showSaveFilePicker falló, probando ruta nativa o fallback:', err);
    }
  }

  // 2. Si estamos en Capacitor nativo (Android APK)
  if (Capacitor.isNativePlatform()) {
    try {
      const { Filesystem, Directory } = await import('@capacitor/filesystem');
      const { Share } = await import('@capacitor/share');

      const base64Data = await toBase64(blob);

      // Guardar en la caché interna de la app para obtener URI accesible
      const fileResult = await Filesystem.writeFile({
        path: nombreArchivo,
        data: base64Data,
        directory: Directory.Cache,
        recursive: true
      });

      // Intentar también guardar en Documents del usuario para persistencia directa
      try {
        await Filesystem.writeFile({
          path: nombreArchivo,
          data: base64Data,
          directory: Directory.Documents,
          recursive: true
        });
      } catch (docErr) {
        console.warn('No se pudo guardar en Documents:', docErr);
      }

      // Desplegar el selector nativo de Android ("Guardar en Descargas", "Guardar en Drive", etc.)
      const canShare = await Share.canShare().then(r => r.value).catch(() => true);
      if (canShare) {
        await Share.share({
          title: 'Guardar Archivo',
          text: `Selecciona dónde guardar: ${nombreArchivo}`,
          url: fileResult.uri,
          dialogTitle: '¿Dónde deseas guardar el archivo?'
        });
      }

      return true;
    } catch (nativeErr) {
      console.warn('Fallo guardando vía Capacitor Filesystem/Share:', nativeErr);
    }
  }

  // 3. Fallback clásico de navegador (HTML5 anchor click)
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nombreArchivo;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      try {
        if (a.parentNode) a.parentNode.removeChild(a);
        URL.revokeObjectURL(url);
      } catch {}
    }, 500);
    return true;
  } catch (fallbackErr) {
    console.error('Error al descargar archivo:', fallbackErr);
    return false;
  }
}
