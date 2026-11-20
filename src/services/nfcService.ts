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

// ─── Enfriamiento por UID ────────────────────────────────────────────────────
// Con la etiqueta pegada al lector, el sensor dispara 'reading'/'onRead' varias
// veces seguidas. Sin este filtro un fiado se registraría más de una vez.
const ENFRIAMIENTO_MISMO_UID_MS = 1500;
const ultimaLecturaPorUid = new Map<string, number>();

/** true si este UID ya fue emitido hace menos de ENFRIAMIENTO_MISMO_UID_MS. */
const uidBloqueadoPorEnfriamiento = (uid: string): boolean => {
  if (!uid) return false;
  const ahora = Date.now();

  // Poda oportunista para no crecer sin límite.
  if (ultimaLecturaPorUid.size > 100) {
    for (const [key, tiempo] of ultimaLecturaPorUid) {
      if (ahora - tiempo > 60_000) ultimaLecturaPorUid.delete(key);
    }
  }

  const ultima = ultimaLecturaPorUid.get(uid);
  if (ultima !== undefined && ahora - ultima < ENFRIAMIENTO_MISMO_UID_MS) {
    return true;
  }
  ultimaLecturaPorUid.set(uid, ahora);
  return false;
};

/** Vibración háptica (Web y WebView nativo), ignorando entornos sin soporte. */
const vibrarLectura = (): void => {
  try {
    navigator.vibrate?.([60, 40, 60]);
  } catch {
    // Sin vibración disponible; no es crítico.
  }
};

/** Decodifica un registro nativo (plugin @exxili/capacitor-nfc) respetando su tipo. */
const payloadRegistroTextoNativo = (record: { type?: string; payload?: unknown }): string => {
  const type = (record?.type || '').trim().toUpperCase();
  // 'T' = Well Known Text, 'U' = Well Known URI. El plugin ya los decodifica
  // correctamente (cabecera de idioma / prefijo de URI). Otros tipos (binario,
  // MIME, etc.) no se vuelcan como texto para no ensuciar el UID/raw.
  if (type !== 'T' && type !== 'U') return '';
  const payload = typeof record?.payload === 'string' ? record.payload.trim() : '';
  return payload;
};

/** Decodifica un registro Web NFC respetando su tipo (texto, URL, binario). */
const decodificarRegistroWeb = (record: any): { texto: string; esTexto: boolean } => {
  if (!record) return { texto: '', esTexto: false };
  const recordType: string = record.recordType || '';

  // Registros vacíos: ignorar.
  if (recordType === 'empty') return { texto: '', esTexto: false };

  const esTexto = recordType === 'text' || (record.mediaType || '').startsWith('text/');
  const esUrl = recordType === 'url' || recordType === 'absolute-url';
  if (!esTexto && !esUrl) {
    // Binario / MIME desconocido: no volcar bytes crus como texto.
    return { texto: '', esTexto: false };
  }

  try {
    const encoding = esTexto ? record.encoding || 'utf-8' : 'utf-8';
    const texto = new TextDecoder(encoding).decode(record.data).trim();
    return { texto, esTexto };
  } catch {
    return { texto: '', esTexto: false };
  }
};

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
      // Bandera de vida: anula cualquier callback que llegue tras stop().
      // Evita lecturas duplicadas aunque el plugin no desuscriba bien
      // y garantiza que cada startNfcRead() no acumule listeners vivos.
      let activo = true;
      let offRead: (() => void) | undefined;
      let offError: (() => void) | undefined;

      const emitirSiActivo = (uid: string, raw: string) => {
        if (!activo) return;
        const key = (uid || raw || '').trim().toUpperCase();
        if (!key) return;
        if (uidBloqueadoPorEnfriamiento(key)) return;
        vibrarLectura();
        onRead(uid, raw);
      };

      offRead = NFC.onRead((data) => {
        if (!activo) return;
        try {
          const view = data.string();
          const info = view.tagInfo;
          const uid = (info?.uid || '').trim().toUpperCase();

          let raw = uid;
          const records = view.messages?.[0]?.records ?? [];
          for (const record of records) {
            const text = payloadRegistroTextoNativo(record);
            if (text) raw = raw ? `${raw} ${text}` : text;
          }

          const finalUid = uid || raw.trim().toUpperCase();
          emitirSiActivo(finalUid, raw.trim());
        } catch {
          if (activo) onError?.('No se pudo leer el contenido del tag NFC.');
        }
      });

      offError = NFC.onError((err) => {
        if (!activo) return;
        onError?.(err?.error || 'Error de lectura NFC.');
      });

      try {
        await NFC.startScan({ mode: 'auto' });
      } catch {
        // En Android la lectura es pasiva; un fallo aqui no impide escuchar eventos.
      }

      return {
        stop: () => {
          activo = false;
          try { offRead?.(); } catch {}
          try { offError?.(); } catch {}
          try {
            // cancelScan() puede rechazar en Android (no-op); no atrapar con try/catch,
            // usar .catch sobre la promesa.
            Promise.resolve(NFC.cancelScan()).catch(() => {});
          } catch {
            // Ignorar errores sincrónicos del plugin.
          }
        }
      };
    } catch (err: any) {
      console.warn('NFC nativo no disponible en este entorno:', err?.message || err);
    }
  }

  if (hasWebNfc()) {
    const ndef = new (window as any).NDEFReader();
    // Bandera de vida para anular callbacks tras stop().
    let activo = true;
    // Web NFC no se puede detener con removeEventListener únicamente: hay que
    // abortar el scan() en curso con un AbortSignal.
    const abortScan = new AbortController();

    const onReading = ({ message, serialNumber }: any) => {
      if (!activo) return;
      try {
        let uid = (serialNumber || '').trim().toUpperCase();
        let raw = uid;

        if (message && Array.isArray(message.records)) {
          for (const record of message.records) {
            const { texto, esTexto } = decodificarRegistroWeb(record);
            if (!texto) continue;
            raw = raw ? `${raw} ${texto}` : texto;
            if (esTexto && !uid) uid = texto.toUpperCase();
          }
        }

        const finalUid = uid || raw.trim().toUpperCase();
        const finalRaw = raw.trim();
        const key = (finalUid || finalRaw).trim().toUpperCase();
        if (!key) return;
        if (uidBloqueadoPorEnfriamiento(key)) return;
        vibrarLectura();
        onRead(finalUid, finalRaw);
      } catch {
        if (activo) onError?.('No se pudo leer el contenido del tag NFC.');
      }
    };

    const onReadingError = () => {
      if (!activo) return;
      onError?.('No se pudo leer la etiqueta NFC. Acércala de nuevo e inténtalo otra vez.');
    };

    const retirarListeners = () => {
      try { ndef.removeEventListener('reading', onReading); } catch {}
      try { ndef.removeEventListener('readingerror', onReadingError); } catch {}
    };

    try {
      ndef.addEventListener('reading', onReading);
      ndef.addEventListener('readingerror', onReadingError);
      await ndef.scan({ signal: abortScan.signal });
    } catch (err: any) {
      activo = false;
      retirarListeners();
      const nombre = err?.name || '';
      if (nombre === 'NotAllowedError' || nombre === 'SecurityError') {
        onError?.('Permiso denegado para usar el NFC. Habilita el permiso del navegador o ingresa el UID manualmente.');
      } else if (nombre === 'NotSupportedError') {
        onError?.('Este dispositivo o navegador no soporta NFC. Puedes ingresar el UID manualmente.');
      } else if (nombre === 'AbortError') {
        onError?.('La lectura NFC fue cancelada.');
      } else {
        onError?.('No se pudo activar el sensor NFC. Puedes ingresar el UID manualmente.');
      }
      return { stop: () => {} };
    }

    return {
      stop: () => {
        activo = false;
        retirarListeners();
        try { abortScan.abort(); } catch {}
      }
    };
  }

  onError?.('Este dispositivo no soporta lectura NFC. Puedes ingresar el UID manualmente.');
  return { stop: () => {} };
}
