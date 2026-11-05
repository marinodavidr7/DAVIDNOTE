import React, { useState } from 'react';
import {
  Cloud,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Clock,
  HardDrive,
  ShieldCheck,
  ExternalLink,
  Trash2,
  Eye,
  EyeOff,
  Send,
  HelpCircle,
  FileSpreadsheet,
} from 'lucide-react';
import { ErpProducto } from './ProductFormModal';
import {
  cloudBackupService,
  CloudBackupConfig,
  CloudProviderType,
  BackupFrequency,
} from '../../services/cloudBackupService';

interface CloudBackupConfigTabProps {
  products: ErpProducto[];
  onToast?: (msg: string, tipo?: 'success' | 'error' | 'info') => void;
}

export const CloudBackupConfigTab: React.FC<CloudBackupConfigTabProps> = ({
  products,
  onToast,
}) => {
  const [config, setConfig] = useState<CloudBackupConfig>(() => cloudBackupService.getConfig());
  const [testingConnection, setTestingConnection] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; mensaje: string } | null>(null);

  const [backingUp, setBackingUp] = useState(false);
  const [backupResult, setBackupResult] = useState<{ success: boolean; mensaje: string } | null>(null);

  const [showToken, setShowToken] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  // Guardar configuración
  const handleSaveConfig = (partial: Partial<CloudBackupConfig>) => {
    const updated = cloudBackupService.saveConfig(partial);
    setConfig(updated);
    if (onToast) {
      onToast('💾 Configuración de respaldo en la nube guardada.', 'success');
    }
  };

  // Probar conexión
  const handleTestConnection = async () => {
    setTestingConnection(true);
    setTestResult(null);

    let res: { success: boolean; mensaje: string };
    if (config.provider === 'dropbox') {
      res = await cloudBackupService.testDropbox(config.dropboxToken);
    } else if (config.provider === 'gdrive') {
      res = await cloudBackupService.testGoogleDrive(config.gdriveToken);
    } else {
      res = await cloudBackupService.testGoogleScript(config.gdriveScriptUrl || '');
    }

    setTestingConnection(false);
    setTestResult(res);

    if (onToast) {
      onToast(res.mensaje, res.success ? 'success' : 'error');
    }
  };

  // Ejecutar respaldo manual inmediato
  const handleRunBackupNow = async () => {
    setBackingUp(true);
    setBackupResult(null);

    const res = await cloudBackupService.realizarRespaldo(products, true);
    setBackingUp(false);
    setBackupResult(res);

    // Refrescar estado local e historial
    setConfig(cloudBackupService.getConfig());

    if (onToast) {
      onToast(res.mensaje, res.success ? 'success' : 'error');
    }
  };

  // Limpiar historial
  const handleClearHistory = () => {
    if (window.confirm('¿Seguro que deseas vaciar el historial de respaldos en la nube?')) {
      cloudBackupService.limpiarHistorial();
      setConfig(cloudBackupService.getConfig());
      if (onToast) {
        onToast('Historial de respaldos limpiado.', 'info');
      }
    }
  };

  const providerName =
    config.provider === 'dropbox'
      ? 'Dropbox'
      : config.provider === 'gdrive'
      ? 'Google Drive'
      : 'Google Apps Script';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* ─── BANNER PRINCIPAL ─── */}
      <div
        style={{
          background: 'linear-gradient(135deg, rgba(168, 85, 247, 0.12) 0%, rgba(15, 23, 42, 0.6) 100%)',
          border: '1px solid rgba(168, 85, 247, 0.3)',
          borderRadius: 14,
          padding: '18px 20px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <h3 style={{ margin: '0 0 4px', color: '#f8fafc', fontSize: '1.05rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Cloud size={20} color="#c084fc" />
            <span>Respaldo Automático en la Nube (Google Drive & Dropbox)</span>
          </h3>
          <p style={{ margin: 0, color: '#94a3b8', fontSize: '0.84rem' }}>
            Mantén una copia segura de todo tu inventario en formato Excel (.xlsx). Programa copias diarias o semanales directas a tu almacenamiento.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            onClick={() => setShowHelp(!showHelp)}
            style={{
              background: '#1e1b4b',
              border: '1px solid rgba(168, 85, 247, 0.35)',
              color: '#c084fc',
              borderRadius: 8,
              padding: '8px 12px',
              fontSize: '0.8rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <HelpCircle size={15} />
            <span>{showHelp ? 'Ocultar Guía' : 'Guía de Conexión'}</span>
          </button>
        </div>
      </div>

      {/* ─── GUÍA DE CONEXIÓN RÁPIDA (COLLAPSIBLE) ─── */}
      {showHelp && (
        <div
          style={{
            background: '#0e1526',
            border: '1px solid #2e3d5e',
            borderRadius: 12,
            padding: '16px 20px',
            fontSize: '0.85rem',
            color: '#cbd5e1',
            lineHeight: 1.5,
          }}
        >
          <h4 style={{ margin: '0 0 8px', color: '#38bdf8', fontSize: '0.92rem', fontWeight: 800 }}>
            📖 Instrucciones para conectar tu cuenta en 2 minutos:
          </h4>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 14 }}>
            <div style={{ background: 'rgba(15, 23, 42, 0.6)', padding: 12, borderRadius: 8, border: '1px solid #1e293b' }}>
              <strong style={{ color: '#60a5fa', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                <span>📦 Para Dropbox:</span>
              </strong>
              <ol style={{ margin: 0, paddingLeft: 18, fontSize: '0.8rem', color: '#94a3b8' }}>
                <li>Entra a <a href="https://www.dropbox.com/developers/apps" target="_blank" rel="noreferrer" style={{ color: '#38bdf8' }}>dropbox.com/developers/apps</a>.</li>
                <li>Presiona <strong>Create App</strong> → elige <em>Scoped access</em> y <em>Full Dropbox</em> o <em>App folder</em>.</li>
                <li>En la pestaña <strong>Permissions</strong> marca <code>files.content.write</code> y <code>files.content.read</code>.</li>
                <li>En <strong>Settings</strong>, ve a <em>Generated access token</em> y haz clic en <strong>Generate</strong>.</li>
                <li>Copia ese token y pégalo abajo. ¡Listo!</li>
              </ol>
            </div>

            <div style={{ background: 'rgba(15, 23, 42, 0.6)', padding: 12, borderRadius: 8, border: '1px solid #1e293b' }}>
              <strong style={{ color: '#34d399', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                <span>📁 Para Google Drive:</span>
              </strong>
              <ol style={{ margin: 0, paddingLeft: 18, fontSize: '0.8rem', color: '#94a3b8' }}>
                <li>Genera un OAuth Access Token con permiso de Drive (<code>https://www.googleapis.com/auth/drive.file</code>).</li>
                <li>O utiliza un <strong>Google Apps Script Webhook</strong> gratuito: un script simple en tu Google Drive que recibe el archivo y lo guarda en la carpeta que elijas.</li>
                <li>Coloca tu Access Token o la URL del script en los campos correspondientes.</li>
              </ol>
            </div>
          </div>
        </div>
      )}

      {/* ─── RESUMEN DE ESTADO Y DISPARO MANUAL ─── */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: 12,
        }}
      >
        {/* Card 1: Estado y Programación */}
        <div style={{ background: '#0e1526', border: '1px solid #1f2b45', borderRadius: 12, padding: 14 }}>
          <div style={{ color: '#94a3b8', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase' }}>
            Servicio de Respaldo
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
            <span
              style={{
                width: 10,
                height: 10,
                borderRadius: '50%',
                background: config.enabled ? '#10b981' : '#64748b',
                boxShadow: config.enabled ? '0 0 8px #10b981' : 'none',
              }}
            />
            <span style={{ fontSize: '1rem', fontWeight: 800, color: '#f8fafc' }}>
              {config.enabled ? `Activo (${config.frecuencia === 'semanal' ? 'Semanal' : 'Diario'})` : 'Desactivado'}
            </span>
          </div>
          <div style={{ fontSize: '0.76rem', color: '#64748b', marginTop: 4 }}>
            Destino actual: <strong style={{ color: '#cbd5e1' }}>{providerName}</strong>
          </div>
        </div>

        {/* Card 2: Último Respaldo */}
        <div style={{ background: '#0e1526', border: '1px solid #1f2b45', borderRadius: 12, padding: 14 }}>
          <div style={{ color: '#94a3b8', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase' }}>
            Último Respaldo Guardado
          </div>
          <div style={{ fontSize: '0.98rem', fontWeight: 800, color: config.ultimoEstado === 'exito' ? '#34d399' : config.ultimoEstado === 'error' ? '#f87171' : '#cbd5e1', marginTop: 4 }}>
            {config.ultimoRespaldo
              ? new Date(config.ultimoRespaldo).toLocaleString('es-DO', { dateStyle: 'short', timeStyle: 'short' })
              : 'Ninguno registrado'}
          </div>
          <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: 4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {config.ultimoMensaje || 'Sin actividad reciente'}
          </div>
        </div>

        {/* Card 3: Botón de Respaldo Inmediato */}
        <div
          style={{
            background: '#0e1526',
            border: '1px solid #1f2b45',
            borderRadius: 12,
            padding: 14,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          }}
        >
          <button
            type="button"
            onClick={handleRunBackupNow}
            disabled={backingUp}
            style={{
              width: '100%',
              background: 'linear-gradient(135deg, #9333ea 0%, #7e22ce 100%)',
              color: '#ffffff',
              border: 'none',
              borderRadius: 8,
              padding: '11px 16px',
              fontWeight: 800,
              fontSize: '0.88rem',
              cursor: backingUp ? 'not-allowed' : 'pointer',
              opacity: backingUp ? 0.7 : 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              boxShadow: '0 4px 12px rgba(147, 51, 234, 0.35)',
              transition: 'all 0.15s ease',
            }}
          >
            {backingUp ? (
              <>
                <RefreshCw size={16} className="animate-spin" />
                <span>Subiendo a la nube...</span>
              </>
            ) : (
              <>
                <Send size={16} />
                <span>⚡ Respaldar Ahora ({products.length} productos)</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Alerta de resultado de respaldo inmediato */}
      {backupResult && (
        <div
          style={{
            background: backupResult.success ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
            border: `1px solid ${backupResult.success ? 'rgba(16, 185, 129, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
            borderRadius: 10,
            padding: '12px 16px',
            color: backupResult.success ? '#34d399' : '#f87171',
            fontSize: '0.84rem',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
          }}
        >
          {backupResult.success ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
          <span>{backupResult.mensaje}</span>
        </div>
      )}

      {/* ─── FORMULARIO DE CONFIGURACIÓN ─── */}
      <div
        style={{
          background: '#0e1526',
          border: '1px solid #1f2b45',
          borderRadius: 14,
          padding: 20,
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
        }}
      >
        <h4 style={{ margin: 0, color: '#f8fafc', fontSize: '0.96rem', fontWeight: 800 }}>
          ⚙️ Ajustes de Programación y Credenciales
        </h4>

        {/* Fila 1: Activar Respaldo Automático + Frecuencia */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: 14,
          }}
        >
          {/* Activar / Desactivar Switch */}
          <div
            style={{
              background: '#12192c',
              border: '1px solid #222e49',
              borderRadius: 10,
              padding: '12px 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.88rem', color: '#f8fafc' }}>
                Respaldo Automático
              </div>
              <div style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
                Guarda una copia periódica en segundo plano
              </div>
            </div>
            <label style={{ position: 'relative', display: 'inline-block', width: 44, height: 24, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={config.enabled}
                onChange={(e) => handleSaveConfig({ enabled: e.target.checked })}
                style={{ opacity: 0, width: 0, height: 0 }}
              />
              <span
                style={{
                  position: 'absolute',
                  cursor: 'pointer',
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  backgroundColor: config.enabled ? '#10b981' : '#334155',
                  transition: '0.2s',
                  borderRadius: 24,
                }}
              />
              <span
                style={{
                  position: 'absolute',
                  height: 18,
                  width: 18,
                  left: config.enabled ? 22 : 3,
                  bottom: 3,
                  backgroundColor: '#ffffff',
                  transition: '0.2s',
                  borderRadius: '50%',
                }}
              />
            </label>
          </div>

          {/* Selector de Frecuencia */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#94a3b8' }}>
              Frecuencia de Respaldo
            </label>
            <select
              value={config.frecuencia}
              onChange={(e) => handleSaveConfig({ frecuencia: e.target.value as BackupFrequency })}
              style={{
                width: '100%',
                padding: '10px 12px',
                background: '#12192c',
                border: '1px solid #222e49',
                borderRadius: 8,
                color: '#f8fafc',
                fontSize: '0.86rem',
                fontWeight: 600,
              }}
            >
              <option value="diario">📅 Diario (cada 24 horas - Recomendado)</option>
              <option value="semanal">📅 Semanal (cada 7 días)</option>
              <option value="manual">✋ Solo Manual (a petición)</option>
            </select>
          </div>

          {/* Selector de Proveedor */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#94a3b8' }}>
              Destino en la Nube
            </label>
            <select
              value={config.provider}
              onChange={(e) => handleSaveConfig({ provider: e.target.value as CloudProviderType })}
              style={{
                width: '100%',
                padding: '10px 12px',
                background: '#12192c',
                border: '1px solid #222e49',
                borderRadius: 8,
                color: '#f8fafc',
                fontSize: '0.86rem',
                fontWeight: 600,
              }}
            >
              <option value="dropbox">📦 Dropbox (Recomendado y más simple)</option>
              <option value="gdrive">📁 Google Drive (Token OAuth directo)</option>
              <option value="gdrive_script">⚡ Google Drive (Webhook Apps Script)</option>
            </select>
          </div>
        </div>

        {/* Fila 2: Credenciales según el proveedor seleccionado */}
        <div
          style={{
            background: '#12192c',
            border: '1px solid #222e49',
            borderRadius: 10,
            padding: '16px',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          {/* CASO A: DROPBOX */}
          {config.provider === 'dropbox' && (
            <>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#cbd5e1' }}>
                    Access Token de Dropbox *
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowToken(!showToken)}
                    style={{ background: 'none', border: 'none', color: '#38bdf8', fontSize: '0.74rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}
                  >
                    {showToken ? <EyeOff size={14} /> : <Eye size={14} />}
                    <span>{showToken ? 'Ocultar' : 'Mostrar'}</span>
                  </button>
                </div>
                <input
                  type={showToken ? 'text' : 'password'}
                  placeholder="sl.u.AFxxxxxx... o token de tu Dropbox App"
                  value={config.dropboxToken}
                  onChange={(e) => setConfig({ ...config, dropboxToken: e.target.value })}
                  onBlur={() => handleSaveConfig({ dropboxToken: config.dropboxToken })}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    background: '#0b101e',
                    border: '1px solid #222d47',
                    borderRadius: 8,
                    color: '#f8fafc',
                    fontSize: '0.85rem',
                    fontFamily: 'monospace',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#cbd5e1' }}>
                  Carpeta de Destino en Dropbox
                </label>
                <input
                  type="text"
                  placeholder="/Colmapp_Respaldos"
                  value={config.dropboxFolder}
                  onChange={(e) => setConfig({ ...config, dropboxFolder: e.target.value })}
                  onBlur={() => handleSaveConfig({ dropboxFolder: config.dropboxFolder })}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    background: '#0b101e',
                    border: '1px solid #222d47',
                    borderRadius: 8,
                    color: '#f8fafc',
                    fontSize: '0.85rem',
                    boxSizing: 'border-box',
                  }}
                />
              </div>
            </>
          )}

          {/* CASO B: GOOGLE DRIVE (Direct Token) */}
          {config.provider === 'gdrive' && (
            <>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#cbd5e1' }}>
                    Access Token de Google Drive *
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowToken(!showToken)}
                    style={{ background: 'none', border: 'none', color: '#38bdf8', fontSize: '0.74rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}
                  >
                    {showToken ? <EyeOff size={14} /> : <Eye size={14} />}
                    <span>{showToken ? 'Ocultar' : 'Mostrar'}</span>
                  </button>
                </div>
                <input
                  type={showToken ? 'text' : 'password'}
                  placeholder="ya29.a0Axxxx... (Token con scope de Drive)"
                  value={config.gdriveToken}
                  onChange={(e) => setConfig({ ...config, gdriveToken: e.target.value })}
                  onBlur={() => handleSaveConfig({ gdriveToken: config.gdriveToken })}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    background: '#0b101e',
                    border: '1px solid #222d47',
                    borderRadius: 8,
                    color: '#f8fafc',
                    fontSize: '0.85rem',
                    fontFamily: 'monospace',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#cbd5e1' }}>
                  ID de Carpeta de Google Drive (Opcional - dejar vacío para la raíz)
                </label>
                <input
                  type="text"
                  placeholder="Ej: 1BxiMVs0XRA5nFMdKvBHK9... (ID de la carpeta en la URL)"
                  value={config.gdriveFolderId || ''}
                  onChange={(e) => setConfig({ ...config, gdriveFolderId: e.target.value })}
                  onBlur={() => handleSaveConfig({ gdriveFolderId: config.gdriveFolderId })}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    background: '#0b101e',
                    border: '1px solid #222d47',
                    borderRadius: 8,
                    color: '#f8fafc',
                    fontSize: '0.85rem',
                    boxSizing: 'border-box',
                  }}
                />
              </div>
            </>
          )}

          {/* CASO C: GOOGLE APPS SCRIPT WEBHOOK */}
          {config.provider === 'gdrive_script' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#cbd5e1' }}>
                URL del Webhook de Google Apps Script *
              </label>
              <input
                type="text"
                placeholder="https://script.google.com/macros/s/AKfycby.../exec"
                value={config.gdriveScriptUrl || ''}
                onChange={(e) => setConfig({ ...config, gdriveScriptUrl: e.target.value })}
                onBlur={() => handleSaveConfig({ gdriveScriptUrl: config.gdriveScriptUrl })}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  background: '#0b101e',
                  border: '1px solid #222d47',
                  borderRadius: 8,
                  color: '#f8fafc',
                  fontSize: '0.85rem',
                  fontFamily: 'monospace',
                  boxSizing: 'border-box',
                }}
              />
            </div>
          )}

          {/* Botón de Probar Conexión */}
          <div style={{ display: 'flex', justifyContent: 'flex-start', marginTop: 4 }}>
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={testingConnection}
              style={{
                background: '#1a2238',
                border: '1px solid #2e3d5e',
                color: '#cbd5e1',
                borderRadius: 8,
                padding: '8px 14px',
                fontSize: '0.82rem',
                fontWeight: 700,
                cursor: testingConnection ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              {testingConnection ? (
                <>
                  <RefreshCw size={14} className="animate-spin" />
                  <span>Verificando con {providerName}...</span>
                </>
              ) : (
                <>
                  <ShieldCheck size={14} color="#34d399" />
                  <span>🔍 Probar Conexión con {providerName}</span>
                </>
              )}
            </button>
          </div>

          {/* Resultado de prueba de conexión */}
          {testResult && (
            <div
              style={{
                background: testResult.success ? 'rgba(16, 185, 129, 0.1)' : 'rgba(239, 68, 68, 0.1)',
                border: `1px solid ${testResult.success ? 'rgba(16, 185, 129, 0.25)' : 'rgba(239, 68, 68, 0.25)'}`,
                borderRadius: 8,
                padding: '10px 14px',
                fontSize: '0.82rem',
                color: testResult.success ? '#34d399' : '#f87171',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              {testResult.success ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
              <span>{testResult.mensaje}</span>
            </div>
          )}
        </div>
      </div>

      {/* ─── HISTORIAL DE RESPALDOS RECIENTES ─── */}
      <div
        style={{
          background: '#0e1526',
          border: '1px solid #1f2b45',
          borderRadius: 14,
          padding: 20,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h4 style={{ margin: 0, color: '#f8fafc', fontSize: '0.96rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Clock size={16} color="#38bdf8" />
            <span>Historial de Respaldos en la Nube ({config.historial.length})</span>
          </h4>

          {config.historial.length > 0 && (
            <button
              type="button"
              onClick={handleClearHistory}
              style={{
                background: 'none',
                border: 'none',
                color: '#64748b',
                cursor: 'pointer',
                fontSize: '0.76rem',
                display: 'flex',
                alignItems: 'center',
                gap: 4,
              }}
              title="Vaciar historial"
            >
              <Trash2 size={13} />
              <span>Limpiar Historial</span>
            </button>
          )}
        </div>

        {config.historial.length === 0 ? (
          <div
            style={{
              padding: '28px 16px',
              textAlign: 'center',
              color: '#64748b',
              fontSize: '0.86rem',
              background: 'rgba(15, 23, 42, 0.5)',
              borderRadius: 10,
              border: '1px dashed #1e293b',
            }}
          >
            Aún no se han ejecutado respaldos en la nube. Configura tu cuenta arriba y presiona <strong>⚡ Respaldar Ahora</strong>.
          </div>
        ) : (
          <div style={{ overflowX: 'auto', width: '100%', borderRadius: 8, border: '1px solid #1e293b' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem', textAlign: 'left' }}>
              <thead>
                <tr style={{ background: '#12192c', borderBottom: '1px solid #1e293b', color: '#94a3b8' }}>
                  <th style={{ padding: '10px 12px' }}>FECHA Y HORA</th>
                  <th style={{ padding: '10px 12px' }}>PROVEEDOR</th>
                  <th style={{ padding: '10px 12px' }}>ARCHIVO</th>
                  <th style={{ padding: '10px 12px', textAlign: 'center' }}>ITEMS</th>
                  <th style={{ padding: '10px 12px', textAlign: 'right' }}>TAMAÑO</th>
                  <th style={{ padding: '10px 12px', textAlign: 'center' }}>ESTADO</th>
                </tr>
              </thead>
              <tbody>
                {config.historial.map((item) => (
                  <tr
                    key={item.id}
                    style={{ borderBottom: '1px solid #162035', transition: 'background 0.12s' }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = '#141d33')}
                    onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                  >
                    <td style={{ padding: '10px 12px', color: '#cbd5e1', whiteSpace: 'nowrap' }}>
                      {new Date(item.fecha).toLocaleString('es-DO', { dateStyle: 'short', timeStyle: 'short' })}
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      <span
                        style={{
                          padding: '2px 8px',
                          borderRadius: 6,
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          background: item.provider === 'dropbox' ? 'rgba(59, 130, 246, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                          color: item.provider === 'dropbox' ? '#60a5fa' : '#34d399',
                        }}
                      >
                        {item.provider === 'dropbox' ? '📦 Dropbox' : '📁 Drive'}
                      </span>
                    </td>
                    <td style={{ padding: '10px 12px', color: '#f8fafc', fontWeight: 600 }}>
                      {item.archivo}
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'center', color: '#cbd5e1' }}>
                      {item.totalProductos}
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'right', color: '#94a3b8' }}>
                      {(item.tamanoBytes / 1024).toFixed(1)} KB
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                      <span
                        style={{
                          padding: '2px 8px',
                          borderRadius: 999,
                          fontSize: '0.72rem',
                          fontWeight: 800,
                          background: item.estado === 'exito' ? 'rgba(16, 185, 129, 0.18)' : 'rgba(239, 68, 68, 0.18)',
                          color: item.estado === 'exito' ? '#34d399' : '#f87171',
                        }}
                      >
                        {item.estado === 'exito' ? '✔ Éxito' : '✖ Error'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
