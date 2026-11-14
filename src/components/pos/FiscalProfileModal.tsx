// src/components/pos/FiscalProfileModal.tsx
// Modal de Onboarding y Configuración del Perfil Fiscal para Facturación Electrónica e-CF DGII.

import React, { useState, useEffect } from 'react';
import {
  FileText,
  Building2,
  CheckCircle2,
  AlertTriangle,
  X,
  ShieldCheck,
  Save,
  HelpCircle
} from 'lucide-react';
import { einvoiceService, FiscalProfile, validateRncOrCedula } from '../../lib/einvoice';

interface FiscalProfileModalProps {
  open: boolean;
  onClose: () => void;
  tenantId: string;
  defaultColmadoName?: string;
  onSaved?: (profile: FiscalProfile) => void;
  showToast: (titulo: string, msj?: string, tipo?: 'success' | 'error' | 'info' | 'warning') => void;
}

export const FiscalProfileModal: React.FC<FiscalProfileModalProps> = ({
  open,
  onClose,
  tenantId,
  defaultColmadoName,
  onSaved,
  showToast,
}) => {
  const [rnc, setRnc] = useState('');
  const [legalName, setLegalName] = useState('');
  const [tradeName, setTradeName] = useState('');
  const [address, setAddress] = useState('');
  const [economicActivity, setEconomicActivity] = useState('Venta al por menor en colmados y minimarkets');
  const [status, setStatus] = useState<'pending' | 'enabled' | 'blocked'>('enabled');
  const [saving, setSaving] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    void einvoiceService.getFiscalProfile(tenantId).then((existing) => {
      if (existing) {
        setRnc(existing.rnc || '');
        setLegalName(existing.legalName || '');
        setTradeName(existing.tradeName || defaultColmadoName || '');
        setAddress(existing.address || '');
        setEconomicActivity(existing.economicActivity || 'Venta al por menor en colmados');
        setStatus(existing.status || 'enabled');
      } else {
        setTradeName(defaultColmadoName || '');
      }
    });
  }, [open, tenantId, defaultColmadoName]);

  const handleRncChange = (val: string) => {
    const clean = val.replace(/\D/g, '').slice(0, 11);
    setRnc(clean);

    if (clean.length === 9 || clean.length === 11) {
      const check = validateRncOrCedula(clean);
      if (!check.valid) {
        setValidationError(check.error || 'Identificación fiscal inválida');
      } else {
        setValidationError(null);
      }
    } else if (clean.length > 0) {
      setValidationError('El RNC debe tener 9 dígitos o 11 dígitos para Cédula');
    } else {
      setValidationError(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rnc.trim() || !legalName.trim() || !address.trim()) {
      showToast('Campos requeridos', 'Completa RNC, Razón Social y Domicilio Fiscal', 'warning');
      return;
    }

    const check = validateRncOrCedula(rnc);
    if (!check.valid) {
      showToast('RNC / Cédula inválido', check.error || 'Verifica el número ingresado', 'error');
      return;
    }

    setSaving(true);
    try {
      const profile: FiscalProfile = {
        tenantId,
        rnc: rnc.trim(),
        legalName: legalName.trim(),
        tradeName: tradeName.trim() || defaultColmadoName,
        address: address.trim(),
        economicActivity: economicActivity.trim(),
        status,
        provider: einvoiceService.getProviderName(),
      };

      const ok = await einvoiceService.saveFiscalProfile(profile);
      if (ok) {
        showToast('Perfil Fiscal Guardado', `Emisor ${profile.rnc} habilitado para e-CF`, 'success');
        if (onSaved) onSaved(profile);
        onClose();
      } else {
        showToast('Error', 'No se pudo guardar el perfil fiscal', 'error');
      }
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  return (
    <div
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
        style={{
          background: 'linear-gradient(180deg, #131b2e 0%, #0d1322 100%)',
          border: '1px solid #1e293b',
          borderRadius: 16,
          width: '100%',
          maxWidth: 520,
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.7)',
          overflow: 'hidden',
        }}
      >
        {/* Cabecera del modal */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '16px 20px',
            borderBottom: '1px solid #1e293b',
            background: '#101626',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: 10,
                background: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
                boxShadow: '0 4px 12px rgba(59, 130, 246, 0.35)',
              }}
            >
              <FileText size={20} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 900, color: '#f8fafc' }}>
                Configuración e-CF (DGII)
              </h2>
              <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                Facturación Electrónica · Ley 32-23 República Dominicana
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 4 }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Formulario de perfil fiscal */}
        <form onSubmit={handleSubmit} style={{ padding: 20, overflowY: 'auto' }}>
          {/* Banner informativo de arquitectura desacoplada */}
          <div
            style={{
              background: 'rgba(59, 130, 246, 0.08)',
              border: '1px solid rgba(59, 130, 246, 0.25)',
              borderRadius: 10,
              padding: '10px 14px',
              marginBottom: 16,
              display: 'flex',
              gap: 10,
              alignItems: 'flex-start',
            }}
          >
            <ShieldCheck size={18} color="#60a5fa" style={{ flexShrink: 0, marginTop: 2 }} />
            <div style={{ fontSize: '0.76rem', color: '#cbd5e1', lineHeight: 1.45 }}>
              <strong>Arquitectura Port/Adapter:</strong> Tus comprobantes fiscales se emiten de forma asíncrona e
              idempotente. En modo desarrollo opera el simulador oficial DGII.
            </div>
          </div>

          {/* RNC / Cédula */}
          <div style={{ marginBottom: 14 }}>
            <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: '#94a3b8', marginBottom: 5 }}>
              RNC o Cédula del Colmado:*
            </label>
            <input
              type="text"
              required
              placeholder="Ej. 131-00000-1 o 402-0000000-1"
              value={rnc}
              onChange={(e) => handleRncChange(e.target.value)}
              style={{
                width: '100%',
                boxSizing: 'border-box',
                background: '#0d1322',
                border: validationError ? '1px solid #ef4444' : '1px solid #1e293b',
                borderRadius: 8,
                padding: '9px 12px',
                color: '#fff',
                fontSize: '0.9rem',
                fontWeight: 700,
                outline: 'none',
              }}
            />
            {validationError ? (
              <span style={{ fontSize: '0.7rem', color: '#f87171', marginTop: 4, display: 'block' }}>
                ⚠️ {validationError}
              </span>
            ) : rnc.length >= 9 ? (
              <span style={{ fontSize: '0.7rem', color: '#34d399', marginTop: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
                <CheckCircle2 size={12} /> Formato válido para emisión DGII
              </span>
            ) : null}
          </div>

          {/* Razón Social */}
          <div style={{ marginBottom: 14 }}>
            <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: '#94a3b8', marginBottom: 5 }}>
              Razón Social Registrada:*
            </label>
            <input
              type="text"
              required
              placeholder="Ej. COMERCIALIZADORA DAVID SRL"
              value={legalName}
              onChange={(e) => setLegalName(e.target.value)}
              style={{
                width: '100%',
                boxSizing: 'border-box',
                background: '#0d1322',
                border: '1px solid #1e293b',
                borderRadius: 8,
                padding: '9px 12px',
                color: '#fff',
                fontSize: '0.88rem',
                outline: 'none',
              }}
            />
          </div>

          {/* Nombre Comercial */}
          <div style={{ marginBottom: 14 }}>
            <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: '#94a3b8', marginBottom: 5 }}>
              Nombre Comercial:
            </label>
            <input
              type="text"
              placeholder="Ej. Súper Colmado David"
              value={tradeName}
              onChange={(e) => setTradeName(e.target.value)}
              style={{
                width: '100%',
                boxSizing: 'border-box',
                background: '#0d1322',
                border: '1px solid #1e293b',
                borderRadius: 8,
                padding: '9px 12px',
                color: '#fff',
                fontSize: '0.88rem',
                outline: 'none',
              }}
            />
          </div>

          {/* Domicilio Fiscal */}
          <div style={{ marginBottom: 14 }}>
            <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: '#94a3b8', marginBottom: 5 }}>
              Domicilio Fiscal:*
            </label>
            <input
              type="text"
              required
              placeholder="Ej. Av. 27 de Febrero esq. Winston Churchill, D.N."
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              style={{
                width: '100%',
                boxSizing: 'border-box',
                background: '#0d1322',
                border: '1px solid #1e293b',
                borderRadius: 8,
                padding: '9px 12px',
                color: '#fff',
                fontSize: '0.88rem',
                outline: 'none',
              }}
            />
          </div>

          {/* Estado de Habilitación ante DGII */}
          <div style={{ marginBottom: 20 }}>
            <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 800, color: '#94a3b8', marginBottom: 5 }}>
              Estado de Habilitación en DGII:
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as any)}
              style={{
                width: '100%',
                background: '#0d1322',
                border: '1px solid #1e293b',
                borderRadius: 8,
                padding: '9px 12px',
                color: status === 'enabled' ? '#34d399' : '#fbbf24',
                fontSize: '0.88rem',
                fontWeight: 700,
                outline: 'none',
              }}
            >
              <option value="enabled">Habilitado para Emisión Electrónica</option>
              <option value="pending">En proceso de certificación ante la DGII</option>
              <option value="blocked">Bloqueado temporalmente</option>
            </select>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                background: '#161e33',
                border: '1px solid #2d3b55',
                color: '#cbd5e1',
                borderRadius: 8,
                padding: '9px 16px',
                fontSize: '0.84rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                border: 'none',
                color: '#fff',
                borderRadius: 8,
                padding: '9px 18px',
                fontSize: '0.86rem',
                fontWeight: 800,
                cursor: saving ? 'not-allowed' : 'pointer',
                opacity: saving ? 0.7 : 1,
                boxShadow: '0 4px 12px rgba(16, 185, 129, 0.35)',
              }}
            >
              <Save size={15} />
              <span>{saving ? 'Guardando...' : 'Guardar Perfil Fiscal'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
