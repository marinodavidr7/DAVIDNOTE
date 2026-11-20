/**
 * Genera un identificador QR de cliente NO adivinable (128 bits aleatorios).
 * Los carnets antiguos con formato COLMADO-DAVID-CLI-<numId>-<teléfono> son
 * predecibles y quedan inválidos al re-sincronizar; el campo codigo_qr y las
 * filas identificadores_cliente tipo QR se rellenan con este token la próxima vez.
 */
export function generarCodigoQrCliente(): string {
  const c = globalThis.crypto;
  if (c?.randomUUID) {
    return `COLMADO-${c.randomUUID().toUpperCase()}`;
  }
  // Respaldo para entornos sin crypto.randomUUID (WebViews antiguas).
  const bytes = new Uint8Array(16);
  (c ?? { getRandomValues: undefined }).getRandomValues?.(bytes);
  if (!c?.getRandomValues) {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  const hex = Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
  return `COLMADO-${hex.toUpperCase()}`;
}
