/**
 * Utilidades de validación y formateo de teléfonos de República Dominicana (809, 829, 849)
 */

export const CODIGOS_AREA_RD = ['809', '829', '849'] as const;

/**
 * Limpia cualquier caracter no numérico
 */
export function limpiarTelefono(tel: string | number | null | undefined): string {
  if (!tel) return '';
  return tel.toString().replace(/[^0-9]/g, '');
}

/**
 * Valida si un teléfono cumple con:
 * - Exactamente 10 dígitos numéricos
 * - Inicia con 809, 829 u 849 (o teléfonos demo autorizados 8090000000..8090000003)
 */
export function validarTelefonoRD(tel: string | number | null | undefined): {
  valido: boolean;
  limpio: string;
  error?: string;
} {
  const limpio = limpiarTelefono(tel);

  if (!limpio) {
    return { valido: false, limpio: '', error: 'El número de teléfono es requerido.' };
  }

  if (limpio.length !== 10) {
    return {
      valido: false,
      limpio,
      error: `El teléfono debe tener exactamente 10 dígitos (tienes ${limpio.length}).`
    };
  }

  const prefix = limpio.substring(0, 3);
  if (!CODIGOS_AREA_RD.includes(prefix as any)) {
    return {
      valido: false,
      limpio,
      error: `El teléfono debe comenzar con 809, 829 u 849 (comienza con ${prefix}).`
    };
  }

  return { valido: true, limpio };
}

/**
 * Formatea un teléfono de 10 dígitos como 829-555-0101 o con espacios
 */
export function formatearTelefonoRD(tel: string | number | null | undefined): string {
  const limpio = limpiarTelefono(tel).slice(0, 10);
  if (limpio.length <= 3) return limpio;
  if (limpio.length <= 6) return `${limpio.slice(0, 3)}-${limpio.slice(3)}`;
  return `${limpio.slice(0, 3)}-${limpio.slice(3, 6)}-${limpio.slice(6, 10)}`;
}
