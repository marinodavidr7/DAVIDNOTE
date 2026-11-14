// src/lib/einvoice/canonical.ts
// Modelo Canónico de Facturación Electrónica (e-CF DGII)
// Importes SIEMPRE en centavos enteros para evitar imprecisiones de coma flotante.

export type EcfType =
  | '31' // Factura de Crédito Fiscal Electrónica
  | '32' // Factura de Consumo Electrónica
  | '33' // Nota de Débito Electrónica
  | '34' // Nota de Crédito Electrónica
  | '41' // Compras Electrónico
  | '43' // Gastos Menores Electrónico
  | '44' // Regímenes Especiales de Tributación
  | '45' // Gubernamental Electrónico
  | '46' // Exportación Electrónica
  | '47'; // Pagos al Exterior

export interface Buyer {
  rnc?: string; // 9 dígitos (RNC) u 11 dígitos (Cédula de persona física)
  legalName?: string; // Razón social obligatoria para e-CF tipo 31 (Crédito Fiscal)
  tradeName?: string;
  email?: string;
  phone?: string;
  address?: string;
}

export interface LineItem {
  id?: string | number;
  description: string;
  quantity: number;
  unitPriceCents: number; // Precio unitario SIN ITBIS en centavos
  discountCents?: number;
  itbis: '18' | '16' | '0' | 'exento'; // Tasa de ITBIS
  unitMeasure?: string;
}

export interface AdditionalTax {
  kind: 'propina_legal'; // 10% de propina legal si aplica en consumos/comidas preparadas
  rate: number; // ej: 10 => 10%
}

export interface Reference {
  originalENcf: string; // e-NCF original que se modifica (ej. E310000000001)
  originalDate: string; // Fecha en formato ISO
  reason: string; // Motivo de la emisión de Nota de Crédito/Débito
}

export interface CanonicalInvoice {
  tenantId: string;
  orderId: string;
  docType: EcfType;
  issueDate: string; // ISO-8601 America/Santo_Domingo
  currency: 'DOP';
  buyer?: Buyer;
  items: LineItem[];
  additionalTaxes?: AdditionalTax[];
  paymentMethod?: 'efectivo' | 'tarjeta' | 'transferencia' | 'credito' | 'otro';
  reference?: Reference;
}

export interface InvoiceTotals {
  taxableCents: number;
  exemptCents: number;
  itbisCents: number;
  tipCents: number;
  totalCents: number;
}

/**
 * Calcula los totales fiscales en centavos enteros de forma unificada.
 */
export function computeTotals(inv: CanonicalInvoice): InvoiceTotals {
  let taxable = 0;
  let itbis = 0;
  let exempt = 0;

  for (const it of inv.items) {
    const rawTotal = Math.round(it.quantity * it.unitPriceCents);
    const base = Math.max(0, rawTotal - (it.discountCents ?? 0));

    if (it.itbis === 'exento' || it.itbis === '0') {
      exempt += base;
      continue;
    }

    const rate = Number(it.itbis) / 100;
    taxable += base;
    itbis += Math.round(base * rate);
  }

  const tip = (inv.additionalTaxes ?? [])
    .filter((t) => t.kind === 'propina_legal')
    .reduce((s, t) => s + Math.round((taxable + exempt) * (t.rate / 100)), 0);

  return {
    taxableCents: taxable,
    exemptCents: exempt,
    itbisCents: itbis,
    tipCents: tip,
    totalCents: taxable + exempt + itbis + tip,
  };
}

/**
 * Valida si un RNC (9 dígitos) o Cédula (11 dígitos) cumple con el formato y dígitos verificadores dominicanos.
 */
export function validateRncOrCedula(input: string): { valid: boolean; type: 'RNC' | 'CEDULA' | 'INVALID'; error?: string } {
  const clean = (input || '').replace(/\D/g, '');

  if (clean.length === 9) {
    // Validación de RNC (Módulo 11)
    const weights = [7, 9, 8, 6, 5, 4, 3, 2];
    let sum = 0;
    for (let i = 0; i < 8; i++) {
      sum += parseInt(clean[i], 10) * weights[i];
    }
    const remainder = sum % 11;
    let checkDigit = 0;
    if (remainder === 0) {
      checkDigit = 2;
    } else if (remainder === 1) {
      checkDigit = 1;
    } else {
      checkDigit = 11 - remainder;
    }

    const valid = checkDigit === parseInt(clean[8], 10);
    return {
      valid,
      type: 'RNC',
      error: valid ? undefined : 'Dígito verificador de RNC inválido',
    };
  }

  if (clean.length === 11) {
    // Validación de Cédula Dominicana (Módulo 10 - Algoritmo de Luhn modificado)
    const weights = [1, 2, 1, 2, 1, 2, 1, 2, 1, 2];
    let sum = 0;
    for (let i = 0; i < 10; i++) {
      let prod = parseInt(clean[i], 10) * weights[i];
      if (prod >= 10) {
        prod = Math.floor(prod / 10) + (prod % 10);
      }
      sum += prod;
    }
    const checkDigit = (10 - (sum % 10)) % 10;
    const valid = checkDigit === parseInt(clean[10], 10);

    return {
      valid,
      type: 'CEDULA',
      error: valid ? undefined : 'Dígito verificador de Cédula inválido',
    };
  }

  return {
    valid: false,
    type: 'INVALID',
    error: 'Debe contener 9 dígitos (RNC) u 11 dígitos (Cédula)',
  };
}
