// src/lib/einvoice/service.ts
// Servicio de Facturación Electrónica e-CF: emisión asíncrona, idempotente y auditada.

import { supabase } from '../supabaseClient';
import { CanonicalInvoice, computeTotals, EcfType } from './canonical';
import { EcfStatus, EInvoiceProvider, EmitResult, EmitterProfile } from './provider';
import { MockEInvoiceProvider } from './providers/mockProvider';

export interface FiscalProfile {
  tenantId: string;
  rnc: string;
  legalName: string;
  tradeName?: string;
  address: string;
  economicActivity?: string;
  status: 'pending' | 'enabled' | 'blocked';
  provider: string;
  providerEmitterId?: string;
}

export interface StoredEInvoice {
  id: string;
  tenantId: string;
  orderId: string;
  docType: EcfType;
  idempotencyKey: string;
  eNcf?: string;
  status: EcfStatus;
  providerDocId?: string;
  trackId?: string;
  securityCode?: string;
  qrUrl?: string;
  xmlUrl?: string;
  pdfUrl?: string;
  totalCents: number;
  itbisCents: number;
  tipCents: number;
  payload: CanonicalInvoice;
  referenceENcf?: string;
  rejectionReason?: string;
  attempts: number;
  issuedAt: string;
  updatedAt: string;
}

const STORAGE_EINVOICES_KEY = 'colmapp_einvoices_store';
const STORAGE_FISCAL_PROFILE_KEY = 'colmapp_fiscal_profile';

const RANK: Record<EcfStatus, number> = {
  pending: 0,
  error_transient: 1,
  error_validation: 1,
  submitted: 2,
  accepted: 3,
  accepted_conditional: 3,
  rejected: 3,
  voided: 4,
};

class EInvoiceService {
  private provider: EInvoiceProvider;

  constructor() {
    // Por defecto usa el adaptador Mock/Sandbox desacoplado
    this.provider = new MockEInvoiceProvider();
  }

  public setProvider(provider: EInvoiceProvider) {
    this.provider = provider;
  }

  public getProviderName(): string {
    return this.provider.name;
  }

  // 1. GESTIÓN DEL PERFIL FISCAL (MULTI-EMISOR)
  public async getFiscalProfile(tenantId: string): Promise<FiscalProfile | null> {
    try {
      const raw = localStorage.getItem(`${STORAGE_FISCAL_PROFILE_KEY}_${tenantId}`);
      if (raw) return JSON.parse(raw);
    } catch {}

    try {
      const { data, error } = await supabase
        .from('fiscal_profiles')
        .select('*')
        .eq('tenant_id', tenantId)
        .maybeSingle();

      if (!error && data) {
        const prof: FiscalProfile = {
          tenantId: data.tenant_id,
          rnc: data.rnc,
          legalName: data.legal_name,
          tradeName: data.trade_name,
          address: data.address,
          economicActivity: data.economic_activity,
          status: data.status,
          provider: data.provider,
          providerEmitterId: data.provider_emitter_id,
        };
        localStorage.setItem(`${STORAGE_FISCAL_PROFILE_KEY}_${tenantId}`, JSON.stringify(prof));
        return prof;
      }
    } catch {}

    return null;
  }

  public async saveFiscalProfile(profile: FiscalProfile): Promise<boolean> {
    try {
      localStorage.setItem(`${STORAGE_FISCAL_PROFILE_KEY}_${profile.tenantId}`, JSON.stringify(profile));

      // Registrar o actualizar en el PSFE si no tiene providerEmitterId
      if (!profile.providerEmitterId) {
        const res = await this.provider.registerEmitter(profile.tenantId, {
          rnc: profile.rnc,
          legalName: profile.legalName,
          tradeName: profile.tradeName,
          address: profile.address,
          economicActivity: profile.economicActivity,
        });
        profile.providerEmitterId = res.providerEmitterId;
        profile.status = await this.provider.getEmitterStatus(res.providerEmitterId);
      }

      await supabase.from('fiscal_profiles').upsert(
        {
          tenant_id: profile.tenantId,
          rnc: profile.rnc,
          legal_name: profile.legalName,
          trade_name: profile.tradeName || null,
          address: profile.address,
          economic_activity: profile.economicActivity || null,
          provider: this.provider.name,
          provider_emitter_id: profile.providerEmitterId || null,
          status: profile.status,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'tenant_id' }
      );

      localStorage.setItem(`${STORAGE_FISCAL_PROFILE_KEY}_${profile.tenantId}`, JSON.stringify(profile));
      return true;
    } catch (e) {
      console.error('[EInvoiceService] Error al guardar perfil fiscal:', e);
      return false;
    }
  }

  // 2. CONSULTAR COMPROBANTES GUARDADOS
  public getStoredInvoices(): StoredEInvoice[] {
    try {
      const raw = localStorage.getItem(STORAGE_EINVOICES_KEY);
      if (raw) return JSON.parse(raw);
    } catch {}
    return [];
  }

  private persistInvoices(list: StoredEInvoice[]) {
    try {
      localStorage.setItem(STORAGE_EINVOICES_KEY, JSON.stringify(list));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('colmapp_einvoices_updated'));
      }
    } catch {}
  }

  // 3. EMISIÓN ASÍNCRONA (PRINCIPIO 1: VENDER NUNCA DEPENDE DE LA DGII)
  public async requestEmission(invoice: CanonicalInvoice): Promise<StoredEInvoice> {
    const key = `${invoice.tenantId}:${invoice.orderId}:${invoice.docType}:${invoice.reference?.originalENcf ?? '-'}`;
    const totals = computeTotals(invoice);

    const existingList = this.getStoredInvoices();
    let invoiceRow = existingList.find((i) => i.tenantId === invoice.tenantId && i.idempotencyKey === key);

    if (!invoiceRow) {
      invoiceRow = {
        id: `einv_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        tenantId: invoice.tenantId,
        orderId: invoice.orderId,
        docType: invoice.docType,
        idempotencyKey: key,
        status: 'pending',
        totalCents: totals.totalCents,
        itbisCents: totals.itbisCents,
        tipCents: totals.tipCents,
        payload: invoice,
        referenceENcf: invoice.reference?.originalENcf,
        attempts: 0,
        issuedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      existingList.unshift(invoiceRow);
      this.persistInvoices(existingList);
    }

    // Disparar procesamiento asíncrono en segundo plano (no bloquea el POS)
    void this.processEmissionBackground(invoiceRow.id);

    return invoiceRow;
  }

  // 4. PROCESAMIENTO EN BACKGROUND (WORKER)
  private async processEmissionBackground(invoiceId: string) {
    const list = this.getStoredInvoices();
    const item = list.find((i) => i.id === invoiceId);
    if (!item) return;

    if (item.status === 'accepted' || item.status === 'voided') {
      return; // Ya finalizado
    }

    item.attempts += 1;
    item.status = 'submitted';
    item.updatedAt = new Date().toISOString();
    this.persistInvoices(list);

    try {
      const result: EmitResult = await this.provider.emit(null, {
        invoice: item.payload,
        idempotencyKey: item.idempotencyKey,
      });

      this.updateStatusMonotonic(invoiceId, result.status, result);
    } catch (err: any) {
      const isTransient = err?.code === 'ETIMEDOUT' || err?.status >= 500;
      const nextStatus: EcfStatus = isTransient ? 'error_transient' : 'error_validation';

      this.updateStatusMonotonic(invoiceId, nextStatus, {
        rejectionReason: String(err?.message || err),
      });

      // Si es error transitorio de red, reintentar con backoff exponencial
      if (isTransient && item.attempts < 5) {
        const delay = Math.min(2000 * 2 ** item.attempts, 60000);
        setTimeout(() => {
          void this.processEmissionBackground(invoiceId);
        }, delay);
      }
    }
  }

  // 5. ACTUALIZACIÓN MONÓTONA DE ESTADOS (NUNCA RETROCEDER)
  public updateStatusMonotonic(invoiceId: string, nextStatus: EcfStatus, resultData: Partial<EmitResult> = {}) {
    const list = this.getStoredInvoices();
    const item = list.find((i) => i.id === invoiceId);
    if (!item) return;

    if (RANK[nextStatus] < RANK[item.status]) {
      return; // Ignorar transiciones hacia atrás
    }

    item.status = nextStatus;
    if (resultData.eNcf) item.eNcf = resultData.eNcf;
    if (resultData.providerDocId) item.providerDocId = resultData.providerDocId;
    if (resultData.trackId) item.trackId = resultData.trackId;
    if (resultData.securityCode) item.securityCode = resultData.securityCode;
    if (resultData.qrUrl) item.qrUrl = resultData.qrUrl;
    if (resultData.xmlUrl) item.xmlUrl = resultData.xmlUrl;
    if (resultData.pdfUrl) item.pdfUrl = resultData.pdfUrl;
    if (resultData.rejectionReason) item.rejectionReason = resultData.rejectionReason;
    item.updatedAt = new Date().toISOString();

    this.persistInvoices(list);

    // Sincronizar comprobante a Supabase si hay sesión activa
    void this.syncInvoiceToSupabase(item);
  }

  private async syncInvoiceToSupabase(item: StoredEInvoice) {
    try {
      await supabase.from('einvoices').upsert(
        {
          tenant_id: item.tenantId,
          order_id: item.orderId,
          doc_type: item.docType,
          idempotency_key: item.idempotencyKey,
          e_ncf: item.eNcf || null,
          status: item.status,
          provider_doc_id: item.providerDocId || null,
          track_id: item.trackId || null,
          security_code: item.securityCode || null,
          qr_url: item.qrUrl || null,
          xml_url: item.xmlUrl || null,
          pdf_url: item.pdfUrl || null,
          total_cents: item.totalCents,
          itbis_cents: item.itbisCents,
          tip_cents: item.tipCents,
          payload: item.payload,
          reference_e_ncf: item.referenceENcf || null,
          rejection_reason: item.rejectionReason || null,
          attempts: item.attempts,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'tenant_id, idempotency_key' }
      );
    } catch {}
  }
}

export const einvoiceService = new EInvoiceService();
