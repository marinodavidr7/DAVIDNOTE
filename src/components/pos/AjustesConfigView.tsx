import React, { useState } from 'react';
import AuditoriaImagenesPanel, { AuditoriaProductoMin } from './AuditoriaImagenesPanel';
import {
  Settings,
  Percent,
  Receipt,
  Store,
  Check,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  Phone,
  MapPin,
  FileText,
  Vibrate,
  Bell,
  ShoppingBag,
  DollarSign,
  UserPlus,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { store } from '../../services/storeService';
import { DatosColmado } from '../../types';
import {
  notificationService,
  NotificationPreferences,
  DEFAULT_NOTIFICATION_PREFERENCES,
} from '../../services/notificationService';

interface AjustesConfigViewProps {
  itbisEnabled: boolean;
  itbisRate: number;
  onUpdateItbis: (enabled: boolean, rate: number) => void;
  showToast: (titulo: string, msj?: string, tipo?: 'success' | 'error' | 'info' | 'warning') => void;
  onOpenCloudBackup?: () => void;
  onOpenFiscalProfile?: () => void;
  fiscalProfile?: any;
  products?: AuditoriaProductoMin[];
  onLimpiarImagenProducto?: (p: AuditoriaProductoMin) => void;
}

export const AjustesConfigView: React.FC<AjustesConfigViewProps> = ({
  itbisEnabled: initialItbisEnabled,
  itbisRate: initialItbisRate,
  onUpdateItbis,
  showToast,
  onOpenCloudBackup,
  onOpenFiscalProfile,
  fiscalProfile,
  products,
  onLimpiarImagenProducto,
}) => {
  // ITBIS State
  const [itbisEnabled, setItbisEnabled] = useState<boolean>(initialItbisEnabled);
  const [itbisRate, setItbisRate] = useState<number>(initialItbisRate || 18);

  // Colmado / Ticket Info State
  const datosColmado = store.getDatosColmado();
  const [nombreNegocio, setNombreNegocio] = useState<string>(() => {
    return localStorage.getItem('colmapp_pos_nombre_negocio') || datosColmado.nombre || 'Colmapp';
  });
  const [rnc, setRnc] = useState<string>(() => {
    return localStorage.getItem('colmapp_pos_rnc') || datosColmado.rnc || '';
  });
  const [telefono, setTelefono] = useState<string>(() => {
    return localStorage.getItem('colmapp_pos_telefono') || datosColmado.telefono || '';
  });
  const [direccion, setDireccion] = useState<string>(() => {
    return localStorage.getItem('colmapp_pos_direccion') || datosColmado.direccion || '';
  });
  const [mensajePie, setMensajePie] = useState<string>(() => {
    return (
      localStorage.getItem('colmapp_pos_mensaje_pie') ||
      '¡Gracias por su compra! Vuelva pronto.'
    );
  });

  // Preferencias POS
  const [moneda, setMoneda] = useState<string>(() => {
    return localStorage.getItem('colmapp_pos_moneda') || 'RD$';
  });
  const [vibracionTactil, setVibracionTactil] = useState<boolean>(() => {
    return localStorage.getItem('colmapp_pos_vibracion') !== 'false';
  });
  const [confirmarVaciar, setConfirmarVaciar] = useState<boolean>(() => {
    return localStorage.getItem('colmapp_pos_confirmar_vaciar') === 'true';
  });
  const [stockMinimoAlerta, setStockMinimoAlerta] = useState<number>(() => {
    const val = Number(localStorage.getItem('colmapp_pos_stock_min_alerta'));
    return val > 0 ? val : 5;
  });

  // Preferencias Notificaciones Push
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences>(() =>
    notificationService.getPreferences()
  );
  const [permStatus, setPermStatus] = useState<NotificationPermission>(() =>
    notificationService.getPermissionStatus()
  );
  const [testNotifSuccess, setTestNotifSuccess] = useState(false);

  const [saving, setSaving] = useState(false);

  const handleToggleNotifPref = (key: keyof NotificationPreferences) => {
    const updated = { ...notifPrefs, [key]: !notifPrefs[key] };
    setNotifPrefs(updated);
    notificationService.updatePreferences(updated);
  };

  const handleSetAllNotifPrefs = (enabled: boolean) => {
    const updated = {
      recibirAlertasConsumo: enabled,
      recibirAlertasAbono: enabled,
      recibirAlertasLimite: enabled,
      recibirAlertasClientes: enabled,
      sonidoAlerta: enabled,
      vibracionAlerta: enabled,
    };
    setNotifPrefs(updated);
    notificationService.updatePreferences(updated);
  };

  const handleRequestPushPermission = async () => {
    const res = await notificationService.requestPermission();
    setPermStatus(res);
    if (res === 'granted') {
      showToast('Permiso Concedido', 'Notificaciones Push activadas en tu dispositivo', 'success');
    }
  };

  const handleTestNotification = async () => {
    notificationService.playChime();
    setTestNotifSuccess(true);
    await notificationService.sendNotification({
      tipo: 'consumo',
      titulo: '🔔 Alerta de Prueba (Colmapp)',
      cuerpo: 'Las notificaciones push y alertas sonoras están configuradas correctamente.',
      targetRol: 'admin',
      clienteNombre: 'Prueba Colmado',
      monto: 250,
    });
    showToast('Prueba enviada', 'Alerta y sonido emitidos correctamente', 'info');
    setTimeout(() => setTestNotifSuccess(false), 3000);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      // 1. Guardar ITBIS
      const finalRate = Math.max(0, itbisRate);
      onUpdateItbis(itbisEnabled, finalRate);
      localStorage.setItem('colmapp_itbis_enabled', String(itbisEnabled));
      localStorage.setItem('colmapp_itbis_rate', String(finalRate));

      // 2. Guardar datos comerciales
      localStorage.setItem('colmapp_pos_nombre_negocio', nombreNegocio.trim());
      localStorage.setItem('colmapp_pos_rnc', rnc.trim());
      localStorage.setItem('colmapp_pos_telefono', telefono.trim());
      localStorage.setItem('colmapp_pos_direccion', direccion.trim());
      localStorage.setItem('colmapp_pos_mensaje_pie', mensajePie.trim());

      // Sincronizar en store global si aplica
      store.actualizarDatosColmado({
        nombre: nombreNegocio.trim(),
        rnc: rnc.trim(),
        telefono: telefono.trim(),
        direccion: direccion.trim(),
      });

      // 3. Guardar preferencias
      localStorage.setItem('colmapp_pos_moneda', moneda.trim() || 'RD$');
      localStorage.setItem('colmapp_pos_vibracion', String(vibracionTactil));
      localStorage.setItem('colmapp_pos_confirmar_vaciar', String(confirmarVaciar));
      localStorage.setItem('colmapp_pos_stock_min_alerta', String(stockMinimoAlerta));

      // 4. Guardar preferencias de notificaciones push
      notificationService.updatePreferences(notifPrefs);

      showToast(
        'Ajustes guardados',
        `Configuración actualizada. ITBIS: ${itbisEnabled ? finalRate + '%' : 'Desactivado (0%)'}`,
        'success'
      );
    } catch {
      showToast('Error', 'No se pudieron guardar los ajustes', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="tsx-page-wrap" style={{ width: '100%', maxWidth: '100%', height: '100%', display: 'flex', flexDirection: 'column', boxSizing: 'border-box', overflowX: 'hidden' }}>
      {/* Topbar Fiel a ERP_MDRPOST_TSX */}
      <header className="inv-topbar-tsx">
        <div className="inv-topbar-left" style={{ minWidth: 0, flex: 1 }}>
          <div className="inv-module-heading" style={{ minWidth: 0, flex: 1 }}>
            <span className="inv-module-icon">⚙️</span>
            <div style={{ minWidth: 0, flex: 1, overflow: 'hidden' }}>
              <h1 className="inv-module-title">Ajustes Generales</h1>
              <p className="inv-module-subtitle page-subtitle-responsive">
                Control de impuestos (ITBIS), datos de facturación para tickets y preferencias operativas
              </p>
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button
            type="submit"
            form="ajustes-system-form"
            disabled={saving}
            className="tsx-header-btn-save"
          >
            <Check size={16} />
            <span>{saving ? 'Guardando...' : 'Guardar'}</span>
          </button>
        </div>
      </header>

      <div className="inv-content-scroll-tsx">
        <form id="ajustes-system-form" onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 20, width: '100%', boxSizing: 'border-box' }}>
        {/* SECCIÓN 1: CONTROL DE ITBIS / IMPUESTOS */}
        <div
          style={{
            background: 'var(--surface, #121727)',
            border: '1px solid var(--border, #222d47)',
            borderRadius: 16,
            padding: '20px',
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
            boxSizing: 'border-box',
            width: '100%',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, borderBottom: '1px solid var(--border, #222d47)', paddingBottom: 12 }}>
            <Percent size={20} style={{ color: '#10b981' }} />
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#f8fafc' }}>
              Impuesto Sobre Transferencias de Bienes (ITBIS / IVA)
            </h3>
          </div>

          {/* Toggle Activar / Desactivar ITBIS */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 14,
              padding: '14px 16px',
              borderRadius: 12,
              background: itbisEnabled ? 'rgba(16, 185, 129, 0.12)' : 'rgba(255, 255, 255, 0.03)',
              border: itbisEnabled ? '1px solid rgba(16, 185, 129, 0.35)' : '1px solid rgba(255, 255, 255, 0.06)',
              cursor: 'pointer',
            }}
            onClick={() => setItbisEnabled((v) => !v)}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontWeight: 800, color: '#f8fafc', fontSize: '0.95rem' }}>
                  {itbisEnabled ? '🟢 ITBIS Activado en el POS' : '⚪ ITBIS Desactivado (Exento)'}
                </span>
                <span
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 800,
                    padding: '2px 8px',
                    borderRadius: 6,
                    background: itbisEnabled ? 'rgba(16, 185, 129, 0.2)' : 'rgba(148, 163, 184, 0.2)',
                    color: itbisEnabled ? '#34d399' : '#94a3b8',
                  }}
                >
                  {itbisEnabled ? `${itbisRate}% Aplicable` : '0% Sin Cargo'}
                </span>
              </div>
              <span style={{ color: '#94a3b8', fontSize: '0.8rem' }}>
                {itbisEnabled
                  ? 'El Punto de Venta calculará y sumará automáticamente el ITBIS al subtotal al facturar.'
                  : 'Las ventas se registrarán con 0% de impuesto (precio directo de venta).'}
              </span>
            </div>
            <input
              type="checkbox"
              checked={itbisEnabled}
              onChange={(e) => setItbisEnabled(e.target.checked)}
              onClick={(e) => e.stopPropagation()}
              style={{ width: 22, height: 22, accentColor: '#10b981', cursor: 'pointer', flexShrink: 0 }}
            />
          </div>

          {/* Opciones de tasa de ITBIS */}
          {itbisEnabled && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
                padding: 16,
                borderRadius: 12,
                background: 'rgba(30, 41, 59, 0.4)',
                border: '1px dashed rgba(16, 185, 129, 0.3)',
                boxSizing: 'border-box',
              }}
            >
              <div style={{ fontSize: '0.86rem', fontWeight: 700, color: '#f8fafc' }}>
                Tasa Porcentual de ITBIS:
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    className="form-input"
                    value={itbisRate}
                    onChange={(e) => setItbisRate(Number(e.target.value) || 0)}
                    style={{
                      width: 85,
                      padding: '8px 10px',
                      background: '#0f172a',
                      border: '1px solid #334155',
                      borderRadius: 8,
                      textAlign: 'center',
                      color: '#f8fafc',
                      fontWeight: 800,
                      fontSize: '1rem',
                    }}
                  />
                  <span style={{ fontWeight: 800, color: '#10b981', fontSize: '1rem' }}>%</span>
                </div>

                {/* Botones de tasas rápidas */}
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => setItbisRate(18)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: 8,
                      border: itbisRate === 18 ? '1px solid #10b981' : '1px solid #334155',
                      background: itbisRate === 18 ? 'rgba(16, 185, 129, 0.2)' : '#1e293b',
                      color: itbisRate === 18 ? '#34d399' : '#cbd5e1',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    18% (General RD)
                  </button>
                  <button
                    type="button"
                    onClick={() => setItbisRate(16)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: 8,
                      border: itbisRate === 16 ? '1px solid #10b981' : '1px solid #334155',
                      background: itbisRate === 16 ? 'rgba(16, 185, 129, 0.2)' : '#1e293b',
                      color: itbisRate === 16 ? '#34d399' : '#cbd5e1',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    16% (Reducido)
                  </button>
                </div>
              </div>

              <div
                style={{
                  padding: '8px 12px',
                  borderRadius: 8,
                  background: 'rgba(56, 189, 248, 0.08)',
                  border: '1px solid rgba(56, 189, 248, 0.2)',
                  color: '#38bdf8',
                  fontSize: '0.82rem',
                }}
              >
                💡 Ejemplo: En una venta de RD$ 1,000.00, se calculará RD$ {(1000 * (itbisRate / 100)).toFixed(2)} de ITBIS para un total de RD$ {(1000 * (1 + itbisRate / 100)).toFixed(2)}.
              </div>
            </div>
          )}
        </div>

        {/* SECCIÓN: FACTURACIÓN ELECTRÓNICA e-CF DGII (LEY 32-23) */}
        <div
          style={{
            background: 'var(--surface, #121727)',
            border: '1px solid var(--border, #222d47)',
            borderRadius: 16,
            padding: '20px',
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
            boxSizing: 'border-box',
            width: '100%',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--border, #222d47)', paddingBottom: 12, flexWrap: 'wrap', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: '1.3rem' }}>🇩🇴</span>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#f8fafc' }}>
                  Facturación Electrónica e-CF DGII (Ley 32-23)
                </h3>
                <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: '#94a3b8' }}>
                  Emisión fiscal oficial: e-CF 31 (Crédito Fiscal), e-CF 32 (Consumo) y comprobantes electrónicos
                </p>
              </div>
            </div>
            {onOpenFiscalProfile && (
              <button
                type="button"
                onClick={onOpenFiscalProfile}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '8px 14px',
                  borderRadius: 10,
                  border: '1px solid #10b981',
                  background: 'rgba(16, 185, 129, 0.16)',
                  color: '#34d399',
                  fontWeight: 800,
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                }}
              >
                ⚙️ Configurar Perfil Fiscal e-CF
              </button>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
            <div style={{ background: '#0a0f1d', padding: 12, borderRadius: 10, border: '1px solid #1e293b' }}>
              <div style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 700 }}>ESTADO EN DGII</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#10b981', boxShadow: '0 0 8px #10b981' }} />
                <span style={{ fontWeight: 800, color: '#34d399', fontSize: '0.9rem' }}>
                  {fiscalProfile?.status === 'enabled' ? 'Habilitado (Activo)' : 'Listo para Emisión'}
                </span>
              </div>
            </div>
            <div style={{ background: '#0a0f1d', padding: 12, borderRadius: 10, border: '1px solid #1e293b' }}>
              <div style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 700 }}>RNC EMISOR</div>
              <div style={{ fontWeight: 800, color: '#f8fafc', fontSize: '0.9rem', marginTop: 4 }}>
                {fiscalProfile?.rnc || rnc || 'No configurado'}
              </div>
            </div>
            <div style={{ background: '#0a0f1d', padding: 12, borderRadius: 10, border: '1px solid #1e293b' }}>
              <div style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 700 }}>RAZÓN SOCIAL / NOMBRE</div>
              <div style={{ fontWeight: 800, color: '#f8fafc', fontSize: '0.9rem', marginTop: 4 }}>
                {fiscalProfile?.legalName || nombreNegocio || 'Colmapp'}
              </div>
            </div>
            <div style={{ background: '#0a0f1d', padding: 12, borderRadius: 10, border: '1px solid #1e293b' }}>
              <div style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 700 }}>PROVEEDOR PSFE</div>
              <div style={{ fontWeight: 800, color: '#a5b4fc', fontSize: '0.9rem', marginTop: 4 }}>
                DGII Sandbox (Desacoplado)
              </div>
            </div>
          </div>
        </div>

        {/* SECCIÓN 2: DATOS DEL COLMADO PARA TICKET / FACTURA */}
        <div
          style={{
            background: 'var(--surface, #121727)',
            border: '1px solid var(--border, #222d47)',
            borderRadius: 16,
            padding: '20px',
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
            boxSizing: 'border-box',
            width: '100%',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, borderBottom: '1px solid var(--border, #222d47)', paddingBottom: 12 }}>
            <Receipt size={20} style={{ color: '#38bdf8' }} />
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#f8fafc' }}>
              Datos del Negocio (Encabezado y Pie de Ticket)
            </h3>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', color: '#94a3b8', marginBottom: 4, fontWeight: 700 }}>
                🏪 Nombre Comercial del Negocio
              </label>
              <input
                type="text"
                value={nombreNegocio}
                onChange={(e) => setNombreNegocio(e.target.value)}
                placeholder="Ej. Colmado El Progreso"
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  background: '#0f172a',
                  border: '1px solid #334155',
                  borderRadius: 8,
                  padding: '9px 12px',
                  color: '#fff',
                  fontSize: '0.9rem',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', color: '#94a3b8', marginBottom: 4, fontWeight: 700 }}>
                🏢 RNC / Cédula Fiscal
              </label>
              <input
                type="text"
                value={rnc}
                onChange={(e) => setRnc(e.target.value)}
                placeholder="Ej. 131-XXXXX-X"
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  background: '#0f172a',
                  border: '1px solid #334155',
                  borderRadius: 8,
                  padding: '9px 12px',
                  color: '#fff',
                  fontSize: '0.9rem',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', color: '#94a3b8', marginBottom: 4, fontWeight: 700 }}>
                📞 Teléfono / WhatsApp
              </label>
              <input
                type="text"
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                placeholder="Ej. 809-555-0101"
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  background: '#0f172a',
                  border: '1px solid #334155',
                  borderRadius: 8,
                  padding: '9px 12px',
                  color: '#fff',
                  fontSize: '0.9rem',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', color: '#94a3b8', marginBottom: 4, fontWeight: 700 }}>
                📍 Dirección Física
              </label>
              <input
                type="text"
                value={direccion}
                onChange={(e) => setDireccion(e.target.value)}
                placeholder="Ej. Calle Principal #12, Santo Domingo"
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  background: '#0f172a',
                  border: '1px solid #334155',
                  borderRadius: 8,
                  padding: '9px 12px',
                  color: '#fff',
                  fontSize: '0.9rem',
                }}
              />
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.82rem', color: '#94a3b8', marginBottom: 4, fontWeight: 700 }}>
              💬 Mensaje de Agradecimiento (Pie de Ticket)
            </label>
            <input
              type="text"
              value={mensajePie}
              onChange={(e) => setMensajePie(e.target.value)}
              placeholder="Ej. ¡Gracias por su compra! Vuelva pronto."
              style={{
                width: '100%',
                boxSizing: 'border-box',
                background: '#0f172a',
                border: '1px solid #334155',
                borderRadius: 8,
                padding: '9px 12px',
                color: '#fff',
                fontSize: '0.9rem',
              }}
            />
          </div>
        </div>

        {/* SECCIÓN 3: PREFERENCIAS DEL PUNTO DE VENTA */}
        <div
          style={{
            background: 'var(--surface, #121727)',
            border: '1px solid var(--border, #222d47)',
            borderRadius: 16,
            padding: '20px',
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
            boxSizing: 'border-box',
            width: '100%',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, borderBottom: '1px solid var(--border, #222d47)', paddingBottom: 12 }}>
            <Store size={20} style={{ color: '#a78bfa' }} />
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#f8fafc' }}>
              Preferencias Operativas del POS
            </h3>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', color: '#94a3b8', marginBottom: 4, fontWeight: 700 }}>
                💵 Símbolo de Moneda
              </label>
              <input
                type="text"
                value={moneda}
                onChange={(e) => setMoneda(e.target.value)}
                placeholder="RD$"
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  background: '#0f172a',
                  border: '1px solid #334155',
                  borderRadius: 8,
                  padding: '9px 12px',
                  color: '#fff',
                  fontSize: '0.9rem',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', color: '#94a3b8', marginBottom: 4, fontWeight: 700 }}>
                ⚠️ Alerta de Stock Mínimo por Defecto
              </label>
              <input
                type="number"
                min="1"
                value={stockMinimoAlerta}
                onChange={(e) => setStockMinimoAlerta(Math.max(1, Number(e.target.value) || 1))}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  background: '#0f172a',
                  border: '1px solid #334155',
                  borderRadius: 8,
                  padding: '9px 12px',
                  color: '#fff',
                  fontSize: '0.9rem',
                }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 4 }}>
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                cursor: 'pointer',
                fontSize: '0.88rem',
                color: '#cbd5e1',
                padding: '8px 10px',
                borderRadius: 8,
                background: 'rgba(255, 255, 255, 0.02)',
              }}
            >
              <input
                type="checkbox"
                checked={vibracionTactil}
                onChange={(e) => setVibracionTactil(e.target.checked)}
                style={{ width: 18, height: 18, accentColor: '#38bdf8' }}
              />
              <span>📳 Respuesta háptica (vibración) al escanear o añadir artículos</span>
            </label>

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                cursor: 'pointer',
                fontSize: '0.88rem',
                color: '#cbd5e1',
                padding: '8px 10px',
                borderRadius: 8,
                background: 'rgba(255, 255, 255, 0.02)',
              }}
            >
              <input
                type="checkbox"
                checked={confirmarVaciar}
                onChange={(e) => setConfirmarVaciar(e.target.checked)}
                style={{ width: 18, height: 18, accentColor: '#38bdf8' }}
              />
              <span>🗑️ Pedir confirmación antes de limpiar todo el ticket/carrito</span>
            </label>
          </div>
        </div>

        {/* SECCIÓN 4: CONTROL DE NOTIFICACIONES PUSH Y ALERTAS */}
        <div
          style={{
            background: 'var(--surface, #121727)',
            border: '1px solid var(--border, #222d47)',
            borderRadius: 16,
            padding: '20px',
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
            boxSizing: 'border-box',
            width: '100%',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--border, #222d47)', paddingBottom: 12, flexWrap: 'wrap', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Bell size={20} style={{ color: '#818cf8' }} />
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#f8fafc' }}>
                  Notificaciones Push y Alertas en Tiempo Real
                </h3>
                <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: '#94a3b8' }}>
                  Habilita o deshabilita avisos sonoros y notificaciones emergentes para consumos, abonos y límites
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                type="button"
                onClick={() => handleSetAllNotifPrefs(true)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#38bdf8',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  textDecoration: 'underline',
                }}
              >
                Activar todas
              </button>
              <span style={{ color: '#475569' }}>|</span>
              <button
                type="button"
                onClick={() => handleSetAllNotifPrefs(false)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#94a3b8',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  textDecoration: 'underline',
                }}
              >
                Silenciar todas
              </button>
            </div>
          </div>

          {/* Estado de Permiso del Navegador */}
          <div
            style={{
              padding: '12px 16px',
              borderRadius: 12,
              background:
                permStatus === 'granted'
                  ? 'rgba(16, 185, 129, 0.1)'
                  : permStatus === 'denied'
                  ? 'rgba(239, 68, 68, 0.1)'
                  : 'rgba(245, 158, 11, 0.1)',
              border:
                permStatus === 'granted'
                  ? '1px solid rgba(16, 185, 129, 0.25)'
                  : permStatus === 'denied'
                  ? '1px solid rgba(239, 68, 68, 0.25)'
                  : '1px solid rgba(245, 158, 11, 0.25)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: '1.2rem' }}>
                {permStatus === 'granted' ? '🔔' : permStatus === 'denied' ? '🔕' : '⏳'}
              </span>
              <div>
                <div style={{ fontSize: '0.86rem', fontWeight: 700, color: '#f8fafc' }}>
                  Permiso del Sistema:{' '}
                  <span
                    style={{
                      color:
                        permStatus === 'granted'
                          ? '#34d399'
                          : permStatus === 'denied'
                          ? '#f87171'
                          : '#fbbf24',
                    }}
                  >
                    {permStatus === 'granted'
                      ? '✓ Concedido'
                      : permStatus === 'denied'
                      ? '✕ Bloqueado en Navegador'
                      : 'Pendiente de Activar'}
                  </span>
                </div>
                <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                  {permStatus === 'granted'
                    ? 'Listo para recibir alertas del sistema y segundo plano.'
                    : permStatus === 'denied'
                    ? 'Habilita las notificaciones en el icono del candado en la barra de URL.'
                    : 'Activa los permisos del navegador para ver avisos emergentes.'}
                </div>
              </div>
            </div>

            {permStatus !== 'granted' && (
              <button
                type="button"
                onClick={handleRequestPushPermission}
                style={{
                  background: 'linear-gradient(135deg, #6366f1, #4f46e5)',
                  border: 'none',
                  color: '#fff',
                  borderRadius: 8,
                  padding: '8px 14px',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                Habilitar Permiso Push
              </button>
            )}
          </div>

          {/* Formulario de Alertas Específicas */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 12 }}>
            {/* 1. Consumos y Fiados */}
            <div
              onClick={() => handleToggleNotifPref('recibirAlertasConsumo')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 14px',
                borderRadius: 12,
                background: notifPrefs.recibirAlertasConsumo ? 'rgba(245, 158, 11, 0.08)' : 'rgba(255, 255, 255, 0.02)',
                border: notifPrefs.recibirAlertasConsumo ? '1px solid rgba(245, 158, 11, 0.3)' : '1px solid rgba(255, 255, 255, 0.06)',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 34, height: 34, borderRadius: 8, background: 'rgba(245, 158, 11, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <ShoppingBag size={18} style={{ color: '#fbbf24' }} />
                </div>
                <div>
                  <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#f8fafc' }}>
                    Alertas de Consumos y Fiados
                  </div>
                  <div style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
                    Avisar al registrar una compra o fiado
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={notifPrefs.recibirAlertasConsumo}
                onChange={() => {}}
                style={{ width: 18, height: 18, accentColor: '#f59e0b', cursor: 'pointer' }}
              />
            </div>

            {/* 2. Abonos y Pagos */}
            <div
              onClick={() => handleToggleNotifPref('recibirAlertasAbono')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 14px',
                borderRadius: 12,
                background: notifPrefs.recibirAlertasAbono ? 'rgba(16, 185, 129, 0.08)' : 'rgba(255, 255, 255, 0.02)',
                border: notifPrefs.recibirAlertasAbono ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid rgba(255, 255, 255, 0.06)',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 34, height: 34, borderRadius: 8, background: 'rgba(16, 185, 129, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <DollarSign size={18} style={{ color: '#34d399' }} />
                </div>
                <div>
                  <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#f8fafc' }}>
                    Alertas de Abonos y Pagos
                  </div>
                  <div style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
                    Notificar cuando se acredite un pago de cliente
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={notifPrefs.recibirAlertasAbono}
                onChange={() => {}}
                style={{ width: 18, height: 18, accentColor: '#10b981', cursor: 'pointer' }}
              />
            </div>

            {/* 3. Límites de Crédito */}
            <div
              onClick={() => handleToggleNotifPref('recibirAlertasLimite')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 14px',
                borderRadius: 12,
                background: notifPrefs.recibirAlertasLimite ? 'rgba(239, 68, 68, 0.08)' : 'rgba(255, 255, 255, 0.02)',
                border: notifPrefs.recibirAlertasLimite ? '1px solid rgba(239, 68, 68, 0.3)' : '1px solid rgba(255, 255, 255, 0.06)',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 34, height: 34, borderRadius: 8, background: 'rgba(239, 68, 68, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <AlertTriangle size={18} style={{ color: '#f87171' }} />
                </div>
                <div>
                  <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#f8fafc' }}>
                    Alertas de Límite de Crédito
                  </div>
                  <div style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
                    Avisar si un cliente supera o alcanza su tope
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={notifPrefs.recibirAlertasLimite}
                onChange={() => {}}
                style={{ width: 18, height: 18, accentColor: '#ef4444', cursor: 'pointer' }}
              />
            </div>

            {/* 4. Nuevos Clientes y Autorizados */}
            <div
              onClick={() => handleToggleNotifPref('recibirAlertasClientes')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 14px',
                borderRadius: 12,
                background: notifPrefs.recibirAlertasClientes ? 'rgba(99, 102, 241, 0.08)' : 'rgba(255, 255, 255, 0.02)',
                border: notifPrefs.recibirAlertasClientes ? '1px solid rgba(99, 102, 241, 0.3)' : '1px solid rgba(255, 255, 255, 0.06)',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 34, height: 34, borderRadius: 8, background: 'rgba(99, 102, 241, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <UserPlus size={18} style={{ color: '#818cf8' }} />
                </div>
                <div>
                  <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#f8fafc' }}>
                    Nuevos Clientes y Autorizados
                  </div>
                  <div style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
                    Avisar al registrar una cuenta o autorizado
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={notifPrefs.recibirAlertasClientes}
                onChange={() => {}}
                style={{ width: 18, height: 18, accentColor: '#6366f1', cursor: 'pointer' }}
              />
            </div>
          </div>

          {/* Sonido y Vibración */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 12, paddingTop: 10, borderTop: '1px solid var(--border, #222d47)' }}>
            <div
              onClick={() => handleToggleNotifPref('sonidoAlerta')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 14px',
                borderRadius: 12,
                background: notifPrefs.sonidoAlerta ? 'rgba(56, 189, 248, 0.08)' : 'rgba(255, 255, 255, 0.02)',
                border: notifPrefs.sonidoAlerta ? '1px solid rgba(56, 189, 248, 0.3)' : '1px solid rgba(255, 255, 255, 0.06)',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 34, height: 34, borderRadius: 8, background: 'rgba(56, 189, 248, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {notifPrefs.sonidoAlerta ? <Volume2 size={18} style={{ color: '#38bdf8' }} /> : <VolumeX size={18} style={{ color: '#64748b' }} />}
                </div>
                <div>
                  <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#f8fafc' }}>
                    Timbre Sonoro (Chime Web Audio)
                  </div>
                  <div style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
                    Tono suave amigable al emitir un aviso
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={notifPrefs.sonidoAlerta}
                onChange={() => {}}
                style={{ width: 18, height: 18, accentColor: '#38bdf8', cursor: 'pointer' }}
              />
            </div>

            <div
              onClick={() => handleToggleNotifPref('vibracionAlerta')}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 14px',
                borderRadius: 12,
                background: notifPrefs.vibracionAlerta ? 'rgba(45, 212, 191, 0.08)' : 'rgba(255, 255, 255, 0.02)',
                border: notifPrefs.vibracionAlerta ? '1px solid rgba(45, 212, 191, 0.3)' : '1px solid rgba(255, 255, 255, 0.06)',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 34, height: 34, borderRadius: 8, background: 'rgba(45, 212, 191, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Vibrate size={18} style={{ color: '#2dd4bf' }} />
                </div>
                <div>
                  <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#f8fafc' }}>
                    Vibración Háptica en Móvil
                  </div>
                  <div style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
                    Vibración suave en teléfonos Android y tablets
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={notifPrefs.vibracionAlerta}
                onChange={() => {}}
                style={{ width: 18, height: 18, accentColor: '#2dd4bf', cursor: 'pointer' }}
              />
            </div>
          </div>

          {/* Botón de Prueba */}
          <div style={{ display: 'flex', justifyContent: 'flex-start', paddingTop: 6 }}>
            <button
              type="button"
              onClick={handleTestNotification}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '10px 18px',
                borderRadius: 10,
                background: 'rgba(99, 102, 241, 0.15)',
                border: '1px solid rgba(99, 102, 241, 0.35)',
                color: '#a5b4fc',
                fontSize: '0.85rem',
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              <Bell size={16} />
              <span>{testNotifSuccess ? '✓ ¡Prueba Emitida con Éxito!' : 'Probar Notificación y Sonido Ahora'}</span>
            </button>
          </div>
        </div>

        {/* SECCIÓN: RESPALDOS EN LA NUBE (GOOGLE DRIVE & DROPBOX) */}
        <div
          style={{
            background: '#121727',
            border: '1px solid rgba(168, 85, 247, 0.35)',
            borderRadius: 14,
            padding: '20px',
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <h3 style={{ margin: '0 0 4px', fontSize: '1rem', fontWeight: 800, color: '#f8fafc', display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>☁️ Respaldo Automático en la Nube (Google Drive & Dropbox)</span>
              </h3>
              <p style={{ margin: 0, fontSize: '0.82rem', color: '#94a3b8' }}>
                Programa la exportación automática de todo el inventario en formato .xlsx de manera diaria o semanal directamente a tu nube.
              </p>
            </div>

            {onOpenCloudBackup && (
              <button
                type="button"
                onClick={onOpenCloudBackup}
                style={{
                  background: 'linear-gradient(135deg, #9333ea 0%, #7e22ce 100%)',
                  border: 'none',
                  color: '#ffffff',
                  borderRadius: 10,
                  padding: '10px 18px',
                  fontSize: '0.86rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  boxShadow: '0 4px 12px rgba(147, 51, 234, 0.3)',
                  transition: 'all 0.15s ease',
                }}
              >
                <span>⚙️ Configurar Respaldo en la Nube</span>
              </button>
            )}
          </div>
        </div>
      </form>
      {products && onLimpiarImagenProducto && (
        <AuditoriaImagenesPanel
          productos={products}
          onLimpiarImagen={onLimpiarImagenProducto}
          showToast={showToast}
        />
      )}
      </div>

      {/* Footer / Barra de Acción Inferior Nativa Anclada */}
      <div className="erp-native-bottom-bar">
        <button
          type="submit"
          form="ajustes-system-form"
          disabled={saving}
          className="erp-btn-save-full"
          style={{ whiteSpace: 'nowrap' }}
        >
          <Check size={18} style={{ flexShrink: 0 }} />
          <span style={{ whiteSpace: 'nowrap' }}>{saving ? 'Guardando...' : '💾 Guardar Ajustes'}</span>
        </button>
      </div>
    </div>
  );
};
