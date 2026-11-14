// src/lib/einvoice/provider.ts
// Interfaz / Puerto EInvoiceProvider para desacoplar el negocio del proveedor PSFE.

import { CanonicalInvoice } from './canonical';

export type EcfStatus =
  | 'pending'              // Creado localmente en cola, pendiente de emitir
  | 'submitted'            // Enviado al PSFE/DGII, procesando
  | 'accepted'             // Aceptado oficialmente por la DGII
  | 'accepted_conditional' // Aceptado con observaciones no bloqueantes
  | 'rejected'             // Rechazado por la DGII (requiere corrección)
  | 'error_validation'     // Error en datos enviados (no reintentar en bucle)
  | 'error_transient'      // Error de conectividad/timeout (reintentar con la misma idempotencyKey)
  | 'voided';              // Anulado

export interface EmitRequest {
  invoice: CanonicalInvoice;
  idempotencyKey: string;  // Misma clave garantiza nunca consumir un segundo e-NCF
}

export interface EmitResult {
  status: EcfStatus;
  providerDocId?: string;
  eNcf?: string;           // E31..., E32..., etc.
  trackId?: string;        // Track ID asignado por DGII
  securityCode?: string;   // Código de seguridad de 6 dígitos
  qrUrl?: string;          // URL para escaneo del timbre fiscal
  xmlUrl?: string;         // URL o contenido del XML firmado
  pdfUrl?: string;         // Representación impresa oficial
  rejectionReason?: string;
  raw?: unknown;           // Payload de auditoría (sin credenciales)
}

export interface EmitterProfile {
  rnc: string;
  legalName: string;
  tradeName?: string;
  address: string;
  economicActivity?: string;
}

export interface EInvoiceProvider {
  readonly name: string;

  // Escenario B (Multi-Emisor): Registro y verificación del estado fiscal de cada colmado
  registerEmitter(tenantId: string, profile: EmitterProfile): Promise<{ providerEmitterId: string }>;
  getEmitterStatus(providerEmitterId: string): Promise<'pending' | 'enabled' | 'blocked'>;

  // Emisión idempotente
  emit(tenantCreds: unknown, req: EmitRequest): Promise<EmitResult>;
  getStatus(tenantCreds: unknown, providerDocId: string): Promise<EmitResult>;

  // Webhooks
  verifyWebhook(rawBody: string, headers: Record<string, string>): boolean;
  parseWebhook(rawBody: string): { eventId: string; providerDocId: string; status: EcfStatus; rejectionReason?: string };
}
