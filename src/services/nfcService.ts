import { Capacitor } from '@capacitor/core';
import { NFC } from '@exxili/capacitor-nfc';

export interface NfcReader {
  stop: () => void;
}

const isNative = (): boolean => {
  try {
    return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('NFC');
  } catch {
    return false;
  }
};

const hasWebNfc = (): boolean => typeof window !== 'undefined' && 'NDEFReader' in window;

/**
 * true si la lectura NFC puede intentarse en este entorno:
 * - App nativa (Android/iOS) -> plugin nativo (@exxili/capacitor-nfc)
 * - Navegador compatible -> Web NFC (NDEFReader, solo Chrome Android)
 */
export const isNfcAvailable = (): boolean => isNative() || hasWebNfc();

/**
 * Inicia la escucha de etiquetas NFC.
 * - En la app nativa usa el plugin nativo (funciona dentro del WebView/APK).
 * - En el navegador usa Web NFC si esta disponible.
 * Devuelve un handle para detener la lectura.
 */
export async function startNfcRead(
  onRead: (uid: string, raw: string) => void,
  onError?: (message: string) => void
): Promise<NfcReader> {
  if (isNative()) {
    try {
      let offRead: (() => void) | undefined;
      let offError: (() => void) | undefined;

      offRead = NFC.onRead((data) => {
        try {
          const view = data.string();
          const info = view.tagInfo;
          const uid = (info?.uid || '').trim().toUpperCase();

          let raw = uid;
          const records = view.messages?.[0]?.records ?? [];
          for (const record of records) {
            const text = typeof record.payload === 'string' ? record.payload.trim() : '';
            if (text) raw = raw ? `${raw} ${text}` : text;
          }

          const finalUid = uid || raw.trim().toUpperCase();
          if (finalUid || raw) onRead(finalUid, raw.trim());
        } catch {
          onError?.('No se pudo leer el contenido del tag NFC.');
        }
      });

      offError = NFC.onError((err) => {
        onError?.(err?.error || 'Error de lectura NFC.');
      });

      try {
        await NFC.startScan({ mode: 'auto' });
      } catch {
        // En Android la lectura es pasiva; un fallo aqui no impide escuchar eventos.
      }

      return {
        stop: () => {
          try { offRead?.(); } catch {}
          try { offError?.(); } catch {}
          try { void NFC.cancelScan(); } catch {}
        }
      };
    } catch (err: any) {
      console.warn('NFC nativo no disponible en este entorno:', err?.message || err);
    }
  }

  if (hasWebNfc()) {
    const ndef = new (window as any).NDEFReader();
    const onReading = ({ message, serialNumber }: any) => {
      try { navigator.vibrate?.([60, 40, 60]); } catch {}
      let uid = (serialNumber || '').trim().toUpperCase();
      let raw = uid;
      if (message && message.records) {
        for (const record of message.records) {
          try {
            const text = new TextDecoder(record.encoding || 'utf-8').decode(record.data).trim();
            if (text) {
              raw = raw ? `${raw} ${text}` : text;
              if (!uid) uid = text.toUpperCase();
            }
          } catch {}
        }
      }
      onRead(uid, raw.trim());
    };

    try {
      ndef.addEventListener('reading', onReading);
      await ndef.scan();
    } catch {
      onError?.('No se pudo activar el sensor NFC. Puedes usar la simulacion tactil o ingresar el UID manualmente.');
      return { stop: () => {} };
    }

    return {
      stop: () => {
        try { ndef.removeEventListener('reading', onReading); } catch {}
      }
    };
  }

  onError?.('Este dispositivo no soporta lectura NFC. Puedes ingresar el UID manualmente.');
  return { stop: () => {} };
}
