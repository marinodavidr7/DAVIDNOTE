// src/components/pos/FiscalInvoiceModal.tsx
// Modal de Emisión e Impresión de Factura Electrónica e-CF DGII con QR y Código de Seguridad.
// Soporta impresión térmica aislada de 80mm/58mm sin marcos de modal ni botones.

import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import {
  FileText,
  Printer,
  QrCode,
  ShieldCheck,
  CheckCircle2,
  X,
  Share2,
  Copy,
  ExternalLink
} from 'lucide-react';
import { StoredEInvoice } from '../../lib/einvoice';
import { printReceiptById } from '../../utils/receiptPrinter';

interface FiscalInvoiceModalProps {
  open: boolean;
  onClose: () => void;
  invoice: StoredEInvoice | null;
  colmadoName?: string;
  colmadoRnc?: string;
  colmadoAddress?: string;
}

export const FiscalInvoiceModal: React.FC<FiscalInvoiceModalProps> = ({
  open,
  onClose,
  invoice,
  colmadoName = 'SÚPER COLMADO DAVID',
  colmadoRnc = '',
  colmadoAddress = 'República Dominicana',
}) => {
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [paperFormat, setPaperFormat] = useState<'80mm' | 'full'>('80mm');

  // Generación local offline del código QR con la librería oficial qrcode
  useEffect(() => {
    if (invoice?.qrUrl) {
      QRCode.toDataURL(invoice.qrUrl, {
        width: 150,
        margin: 1,
        color: {
          dark: '#000000',
          light: '#ffffff',
        },
      })
        .then((url) => setQrDataUrl(url))
        .catch((err) => {
          console.error('[FiscalInvoiceModal] Error al generar QR local:', err);
        });
    } else {
      setQrDataUrl('');
    }
  }, [invoice?.qrUrl]);

  if (!open || !invoice) return null;

  const docTypeName =
    invoice.docType === '31'
      ? 'Factura de Crédito Fiscal Electrónica (e-CF 31)'
      : invoice.docType === '32'
      ? 'Factura de Consumo Electrónica (e-CF 32)'
      : invoice.docType === '34'
      ? 'Nota de Crédito Electrónica (e-CF 34)'
      : 'Comprobante Electrónico (e-CF)';

  const handlePrint = () => {
    try { navigator.vibrate?.(20); } catch {}
    printReceiptById('colmapp-ecf-printable-ticket', {
      title: `e-CF-${invoice.eNcf || 'Fiscal'}`,
      paperWidth: paperFormat,
    });
  };

  const handleCopyNcf = () => {
    if (invoice.eNcf) {
      navigator.clipboard?.writeText(invoice.eNcf);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const formatRD = (cents: number) => {
    return `RD$ ${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  return (
    <div
      className="receipt-modal-backdrop"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(3, 7, 18, 0.85)',
        backdropFilter: 'blur(8px)',
        zIndex: 10000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <div
        className="receipt-modal-card"
        style={{
          background: '#0d1322',
          border: '1px solid #1e293b',
          borderRadius: 16,
          width: '100%',
          maxWidth: 480,
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.7)',
          overflow: 'hidden',
        }}
      >
        {/* Cabecera del modal (solo en pantalla) */}
        <div
          className="no-print receipt-modal-header"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '14px 18px',
            borderBottom: '1px solid #1e293b',
            background: '#121829',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <FileText size={18} color="#10b981" />
            <span style={{ fontSize: '0.92rem', fontWeight: 800, color: '#f8fafc' }}>
              Comprobante Fiscal e-CF DGII
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 4 }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Representación Impresa (Contenedor del Ticket que se aísla para impresión) */}
        <div className="receipt-scroll-container" style={{ padding: '16px 20px', overflowY: 'auto' }}>
          <div
            id="colmapp-ecf-printable-ticket"
            className="printable-receipt-area"
            style={{
              background: '#ffffff',
              color: '#000000',
              borderRadius: 10,
              padding: '16px 14px',
              fontFamily: "'Courier New', Courier, monospace, sans-serif",
              fontSize: '12px',
              lineHeight: 1.35,
              boxShadow: '0 4px 14px rgba(0,0,0,0.3)',
            }}
          >
            {/* Encabezado del Emisor */}
            <div style={{ textAlign: 'center', borderBottom: '1px dashed #000', paddingBottom: 10, marginBottom: 10 }}>
              <div style={{ fontSize: '1.08rem', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '-0.01em', color: '#000' }}>
                {colmadoName}
              </div>
              {colmadoRnc && (
                <div style={{ fontSize: '0.82rem', fontWeight: 800, color: '#000', marginTop: 2 }}>
                  RNC: {colmadoRnc}
                </div>
              )}
              <div style={{ fontSize: '0.74rem', color: '#111', marginTop: 2 }}>{colmadoAddress}</div>
            </div>

            {/* Datos del Comprobante Fiscal */}
            <div style={{ background: '#f8fafc', padding: '8px 10px', borderRadius: 6, marginBottom: 10, border: '1px solid #e2e8f0' }}>
              <div style={{ fontSize: '0.76rem', color: '#111', fontWeight: 800 }}>{docTypeName}</div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 3 }}>
                <span style={{ fontSize: '1.18rem', fontWeight: 900, color: '#000', letterSpacing: '0.04em' }}>
                  {invoice.eNcf || 'E320000000000'}
                </span>
                <button
                  type="button"
                  className="no-print"
                  onClick={handleCopyNcf}
                  title="Copiar e-NCF"
                  style={{
                    background: '#e2e8f0',
                    border: 'none',
                    borderRadius: 4,
                    padding: '3px 6px',
                    fontSize: '0.68rem',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 3,
                  }}
                >
                  <Copy size={11} />
                  <span>{copied ? 'Copiado' : 'Copiar'}</span>
                </button>
              </div>
              {invoice.securityCode && (
                <div style={{ fontSize: '0.75rem', color: '#000', marginTop: 4 }}>
                  Cód. Seguridad DGII: <strong>{invoice.securityCode}</strong>
                </div>
              )}
              <div style={{ fontSize: '0.72rem', color: '#333', marginTop: 2 }}>
                Fecha: {new Date(invoice.issuedAt).toLocaleString('es-DO')}
              </div>
            </div>

            {/* Datos del Comprador si aplica */}
            {invoice.payload?.buyer?.rnc && (
              <div style={{ borderBottom: '1px dashed #000', paddingBottom: 8, marginBottom: 10, fontSize: '0.78rem' }}>
                <div style={{ fontWeight: 900, color: '#000' }}>DATOS DEL COMPRADOR:</div>
                <div style={{ color: '#000' }}>RNC / Cédula: <strong>{invoice.payload.buyer.rnc}</strong></div>
                {invoice.payload.buyer.legalName && (
                  <div style={{ color: '#000' }}>Razón Social: <strong>{invoice.payload.buyer.legalName}</strong></div>
                )}
              </div>
            )}

            {/* Lista de Ítems */}
            <div style={{ marginBottom: 10, fontSize: '0.78rem' }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontWeight: 900,
                  borderBottom: '1px solid #000',
                  paddingBottom: 4,
                  marginBottom: 6,
                  color: '#000',
                }}
              >
                <span>CANT / DESCRIPCIÓN</span>
                <span>TOTAL</span>
              </div>
              {(invoice.payload?.items || []).map((it, idx) => {
                const itemTotal = Math.round(it.quantity * it.unitPriceCents) - (it.discountCents || 0);
                return (
                  <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4, color: '#000' }}>
                    <span style={{ maxWidth: '72%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {it.quantity}x {it.description}
                    </span>
                    <span style={{ fontWeight: 800 }}>{formatRD(itemTotal)}</span>
                  </div>
                );
              })}
            </div>

            {/* Totales e Impuestos */}
            <div style={{ borderTop: '1px dashed #000', paddingTop: 8, fontSize: '0.8rem', color: '#000' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                <span>Subtotal Gravado (18%):</span>
                <span>{formatRD(invoice.totalCents - invoice.itbisCents - invoice.tipCents)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                <span>ITBIS (18%):</span>
                <span>{formatRD(invoice.itbisCents)}</span>
              </div>
              {invoice.tipCents > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                  <span>Propina Legal (10%):</span>
                  <span>{formatRD(invoice.tipCents)}</span>
                </div>
              )}
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '1.1rem',
                  fontWeight: 900,
                  marginTop: 6,
                  borderTop: '1px solid #000',
                  paddingTop: 6,
                  color: '#000',
                }}
              >
                <span>TOTAL:</span>
                <span>{formatRD(invoice.totalCents)}</span>
              </div>
            </div>

            {/* Timbre Fiscal Oficial y QR de la DGII */}
            <div style={{ textAlign: 'center', marginTop: 14, paddingTop: 10, borderTop: '1px dashed #000' }}>
              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 6 }}>
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="Timbre Fiscal QR DGII"
                    style={{
                      width: 130,
                      height: 130,
                      margin: '0 auto',
                      display: 'block',
                      imageRendering: 'pixelated',
                    }}
                  />
                ) : (
                  <div style={{ width: 100, height: 100, background: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto' }}>
                    <QrCode size={40} color="#000" />
                  </div>
                )}
              </div>
              <div style={{ fontSize: '0.72rem', color: '#000', fontWeight: 700 }}>
                Escanea el código QR para validar este e-CF en la DGII
              </div>
              <div style={{ fontSize: '0.66rem', color: '#333', marginTop: 2 }}>
                Emitido electrónicamente conforme a la Ley 32-23
              </div>
            </div>
          </div>
        </div>

        {/* Acciones del pie (solo en pantalla, nunca en papel) */}
        <div
          className="no-print receipt-modal-footer"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            padding: '12px 18px',
            background: '#121829',
            borderTop: '1px solid #1e293b',
            flexWrap: 'wrap',
          }}
        >
          {invoice.qrUrl ? (
            <a
              href={invoice.qrUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                color: '#60a5fa',
                fontSize: '0.78rem',
                textDecoration: 'none',
                fontWeight: 700,
              }}
            >
              <ExternalLink size={13} />
              <span>Ver en DGII</span>
            </a>
          ) : (
            <span />
          )}

          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {/* Selector de Formato de Papel */}
            <select
              value={paperFormat}
              onChange={(e) => setPaperFormat(e.target.value as any)}
              style={{
                background: '#182035',
                border: '1px solid #2e3d5e',
                color: '#cbd5e1',
                borderRadius: 8,
                padding: '6px 10px',
                fontSize: '0.76rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
              title="Formato de papel para la impresión"
            >
              <option value="80mm">Ticket Térmico (80mm)</option>
              <option value="full">A4 / Estándar</option>
            </select>

            <button
              type="button"
              onClick={onClose}
              style={{
                background: '#182035',
                border: '1px solid #2e3d5e',
                color: '#cbd5e1',
                borderRadius: 8,
                padding: '8px 14px',
                fontSize: '0.82rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Cerrar
            </button>
            <button
              type="button"
              onClick={handlePrint}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                border: 'none',
                color: '#fff',
                borderRadius: 8,
                padding: '8px 16px',
                fontSize: '0.82rem',
                fontWeight: 800,
                cursor: 'pointer',
                boxShadow: '0 4px 12px rgba(16, 185, 129, 0.35)',
              }}
            >
              <Printer size={15} />
              <span>Imprimir e-CF</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
