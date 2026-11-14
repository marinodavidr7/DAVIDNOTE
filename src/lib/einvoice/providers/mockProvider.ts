// src/lib/einvoice/providers/mockProvider.ts
// Adaptador Simulador / Sandbox offline-first para desarrollo y pruebas de e-CF DGII.

import { CanonicalInvoice, computeTotals } from '../canonical';
import { EcfStatus, EInvoiceProvider, EmitRequest, EmitResult, EmitterProfile } from '../provider';

const STORAGE_SEQUENCES_KEY = 'colmapp_mock_ecf_sequences';

export class MockEInvoiceProvider implements EInvoiceProvider {
  readonly name = 'mock';

  private getNextSequence(docType: string): string {
    let sequences: Record<string, number> = {};
    try {
      const raw = localStorage.getItem(STORAGE_SEQUENCES_KEY);
      if (raw) sequences = JSON.parse(raw);
    } catch {}

    const current = sequences[docType] || 0;
    const next = current + 1;
    sequences[docType] = next;

    try {
      localStorage.setItem(STORAGE_SEQUENCES_KEY, JSON.stringify(sequences));
    } catch {}

    // Formato oficial DGII: E + 2 dígitos de tipo + 10 dígitos de secuencia = 13 caracteres (ej: E320000000001)
    const seqStr = String(next).padStart(10, '0');
    return `E${docType}${seqStr}`;
  }

  private generateSecurityCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  }

  async registerEmitter(tenantId: string, profile: EmitterProfile): Promise<{ providerEmitterId: string }> {
    return {
      providerEmitterId: `psfe_mock_emitter_${tenantId}_${profile.rnc}`,
    };
  }

  async getEmitterStatus(providerEmitterId: string): Promise<'pending' | 'enabled' | 'blocked'> {
    return 'enabled';
  }

  async emit(_tenantCreds: unknown, req: EmitRequest): Promise<EmitResult> {
    const { invoice, idempotencyKey } = req;
    const totals = computeTotals(invoice);

    // Verificación de reglas mínimas DGII
    if (invoice.docType === '31') {
      if (!invoice.buyer?.rnc) {
        return {
          status: 'error_validation',
          rejectionReason: 'El e-CF tipo 31 (Crédito Fiscal) exige RNC o Cédula del comprador.',
        };
      }
      if (!invoice.buyer?.legalName?.trim()) {
        return {
          status: 'error_validation',
          rejectionReason: 'El e-CF tipo 31 (Crédito Fiscal) exige Razón Social del comprador.',
        };
      }
    }

    if (invoice.docType === '34' && !invoice.reference?.originalENcf) {
      return {
        status: 'error_validation',
        rejectionReason: 'La Nota de Crédito Electrónica (34) exige el e-NCF del comprobante de origen.',
      };
    }

    // Generación de identificadores fiscales simulados
    const eNcf = this.getNextSequence(invoice.docType);
    const securityCode = this.generateSecurityCode();
    const trackId = `TRK-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
    const providerDocId = `doc_${idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '_')}`;

    // URL oficial de consulta de timbre DGII para el QR
    const qrUrl = `https://ecf.dgii.gov.do/consultatimbre?RncEmisor=${encodeURIComponent(invoice.tenantId)}&RncComprador=${encodeURIComponent(invoice.buyer?.rnc || '')}&ENCF=${encodeURIComponent(eNcf)}&FechaEmision=${encodeURIComponent(invoice.issueDate)}&MontoTotal=${(totals.totalCents / 100).toFixed(2)}&CodigoSeguridad=${securityCode}`;

    return {
      status: 'accepted',
      providerDocId,
      eNcf,
      trackId,
      securityCode,
      qrUrl,
      xmlUrl: `data:application/xml;base64,PD94bWwgdmVyc2lvbj0iMS4wIj8+PGUtQ0Y+PHNpbXVsYXRlZFRydWU+PC9lLUNGPg==`,
      pdfUrl: qrUrl,
      raw: {
        simulated: true,
        generatedAt: new Date().toISOString(),
        totals,
      },
    };
  }

  async getStatus(_tenantCreds: unknown, providerDocId: string): Promise<EmitResult> {
    return {
      status: 'accepted',
      providerDocId,
    };
  }

  verifyWebhook(_rawBody: string, _headers: Record<string, string>): boolean {
    return true;
  }

  parseWebhook(rawBody: string): {
    eventId: string;
    providerDocId: string;
    status: EcfStatus;
    rejectionReason?: string;
  } {
    try {
      const parsed = JSON.parse(rawBody);
      return {
        eventId: parsed.eventId || `evt_${Date.now()}`,
        providerDocId: parsed.providerDocId || '',
        status: (parsed.status as EcfStatus) || 'accepted',
        rejectionReason: parsed.rejectionReason,
      };
    } catch {
      return {
        eventId: `evt_${Date.now()}`,
        providerDocId: '',
        status: 'accepted',
      };
    }
  }
}
