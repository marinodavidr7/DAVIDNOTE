import React, { useState, useEffect } from 'react';
import {
  Database,
  CheckCircle2,
  XCircle,
  RefreshCw,
  UploadCloud,
  FileCode,
  Copy,
  Check,
  X,
  ExternalLink,
  ShieldCheck,
  Server
} from 'lucide-react';
import { supabaseSync, type AccionReparacionTitular } from '../services/supabaseSyncService';
import { store } from '../services/storeService';
import { SupabaseConnectionStatus, isSupabaseConfigured, SUPABASE_URL, SUPABASE_KEY } from '../lib/supabaseClient';

interface SupabaseConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSynced?: () => void;
}

export const SupabaseConfigModal: React.FC<SupabaseConfigModalProps> = ({
  isOpen,
  onClose,
  onSynced
}) => {
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [status, setStatus] = useState<SupabaseConnectionStatus | null>(null);
  const [message, setMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [copiedScript, setCopiedScript] = useState(false);
  const [showScriptModal, setShowScriptModal] = useState(false);

  const supabaseUrl = SUPABASE_URL;
  const supabaseKey = SUPABASE_KEY;

  const checkConnection = async () => {
    setLoading(true);
    setMessage(null);
    try {
      const res = await supabaseSync.getStatus();
      setStatus(res);
      if (res.connected) {
        setMessage({
          type: 'success',
          text: '¡Conectado exitosamente con Supabase!'
        });
      } else {
        setMessage({
          type: 'error',
          text: res.error || 'No se pudo conectar a las tablas. Asegúrate de haber ejecutado el script en el SQL Editor de Supabase.'
        });
      }
    } catch (err: any) {
      setMessage({
        type: 'error',
        text: err?.message || 'Error de conexión'
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      checkConnection();
    }
  }, [isOpen]);

  const handleSyncData = async () => {
    setSyncing(true);
    setMessage(null);
    try {
      const res = await supabaseSync.uploadLocalDataToSupabase();
      if (res.success) {
        setMessage({ type: 'success', text: res.message });
        if (onSynced) onSynced();
      } else {
        setMessage({ type: 'error', text: res.message });
      }
    } catch (err: any) {
      setMessage({ type: 'error', text: err?.message || 'Error al sincronizar' });
    } finally {
      setSyncing(false);
      checkConnection();
    }
  };

  const [pulling, setPulling] = useState(false);
  const [copiedUnlock, setCopiedUnlock] = useState(false);
  const [copiedSeed, setCopiedSeed] = useState(false);
  const [planReparacion, setPlanReparacion] = useState<AccionReparacionTitular[] | null>(null);
  const [cargandoPlan, setCargandoPlan] = useState(false);
  const [aplicandoReparacion, setAplicandoReparacion] = useState(false);
  const [mensajeReparacion, setMensajeReparacion] = useState<string | null>(null);
  const [auditandoRecalcular, setAuditandoRecalcular] = useState(false);

  const handleAuditarYRecalcularTodos = async () => {
    setAuditandoRecalcular(true);
    setMessage(null);
    try {
      const resultado = await supabaseSync.auditarYRecalcularSaldosMasivoSupabase();
      // Refrescar el store local con el estado ya saneado
      try {
        await store.loadDataFromSupabase();
      } catch (e) {
        console.warn('No se pudo refrescar el store tras la auditoría:', e);
      }
      if (!resultado.ok) {
        setMessage({
          type: 'error',
          text: `Auditoría con avisos (${resultado.errores.length}). Revisados: ${resultado.revisados}. Corregidos: ${resultado.corregidos.length}. ${resultado.errores.slice(0, 3).join(' · ')}`
        });
      } else if (resultado.corregidos.length === 0) {
        setMessage({
          type: 'success',
          text: `✅ Auditoría completada: ${resultado.revisados} cliente(s) revisados, todos los saldos correctos.`
        });
      } else {
        setMessage({
          type: 'success',
          text: `✅ ${resultado.revisados} revisado(s) · ${resultado.corregidos.length} corregido(s). Saldo FIFO sincronizado en Supabase.`
        });
      }
      if (onSynced) onSynced();
    } catch (err: any) {
      setMessage({ type: 'error', text: err?.message || 'Error al auditar y recalcular saldos' });
    } finally {
      setAuditandoRecalcular(false);
    }
  };

  const handlePreviewReparacion = async () => {
    setCargandoPlan(true);
    setMensajeReparacion(null);
    setPlanReparacion(null);
    try {
      const res = await supabaseSync.previewReparacionTitulares();
      if (res.error) {
        setMensajeReparacion(`⚠️ ${res.error}`);
        return;
      }
      if (res.total === 0) {
        setMensajeReparacion('✅ No se detectaron titulares duplicados o desactualizados en Supabase.');
        return;
      }
      setPlanReparacion(res.acciones);
    } catch (err: any) {
      setMensajeReparacion(err?.message || 'Error al analizar los titulares');
    } finally {
      setCargandoPlan(false);
    }
  };

  const handleAplicarReparacion = async () => {
    setAplicandoReparacion(true);
    setMensajeReparacion(null);
    try {
      const res = await supabaseSync.ejecutarReparacionTitulares();
      if (res.errores.length > 0) {
        setMensajeReparacion(`Se aplicaron ${res.aplicados} cambio(s). Errores: ${res.errores.join('; ')}`);
      } else {
        setMensajeReparacion(`✅ Se aplicaron ${res.aplicados} cambio(s) correctamente.`);
      }
      setPlanReparacion(null);
      if (onSynced) onSynced();
    } catch (err: any) {
      setMensajeReparacion(err?.message || 'Error al reparar titulares');
    } finally {
      setAplicandoReparacion(false);
    }
  };

  const handlePullData = async () => {
    setPulling(true);
    setMessage(null);
    try {
      const res = await supabaseSync.pullDataFromSupabase();
      if (res.success) {
        setMessage({ type: 'success', text: res.message });
        if (onSynced) onSynced();
      } else {
        setMessage({ type: 'error', text: res.message });
      }
    } catch (err: any) {
      setMessage({ type: 'error', text: err?.message || 'Error al descargar datos de Supabase' });
    } finally {
      setPulling(false);
      checkConnection();
    }
  };

  const handleCopyUnlockScript = async () => {
    try {
      const response = await fetch('/supabase_unlock_anon.sql');
      const text = await response.text();
      await navigator.clipboard.writeText(text);
      setCopiedUnlock(true);
      setTimeout(() => setCopiedUnlock(false), 3000);
    } catch {
      setCopiedUnlock(true);
      setTimeout(() => setCopiedUnlock(false), 3000);
    }
  };

  const handleCopySeedScript = async () => {
    try {
      const response = await fetch('/supabase_seed_data.sql');
      const text = await response.text();
      await navigator.clipboard.writeText(text);
      setCopiedSeed(true);
      setTimeout(() => setCopiedSeed(false), 3000);
    } catch {
      setCopiedSeed(true);
      setTimeout(() => setCopiedSeed(false), 3000);
    }
  };

  const handleCopySchemaScript = async () => {
    try {
      const response = await fetch('/supabase_schema.sql');
      const text = await response.text();
      await navigator.clipboard.writeText(text);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 3000);
    } catch {
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 3000);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-gray-100 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-emerald-600 via-teal-700 to-emerald-800 text-white flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center backdrop-blur-md">
              <Database className="w-6 h-6 text-emerald-200" />
            </div>
            <div>
              <h2 className="text-lg font-bold">Base de Datos Supabase</h2>
              <p className="text-xs text-emerald-100/90">PostgreSQL · Tablas con códigos CLI-, AUT-, MOV-, USR-</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-white/80 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-6">
          {/* Connection Status Card */}
          <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/70 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-gray-500">Credenciales del Proyecto</span>
              {isSupabaseConfigured ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                  Configurado
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200">
                  <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                  Modo Local / Offline
                </span>
              )}
            </div>

            <div className="space-y-2 text-xs">
              <div>
                <label className="text-gray-500 font-medium">URL de Supabase:</label>
                <div className="mt-0.5 font-mono text-gray-800 bg-white px-3 py-2 rounded-lg border border-gray-200 break-all select-all">
                  {supabaseUrl || 'No configurada (usando almacenamiento local offline)'}
                </div>
              </div>
              <div>
                <label className="text-gray-500 font-medium">Publishable / Anon Key:</label>
                <div className="mt-0.5 font-mono text-gray-800 bg-white px-3 py-2 rounded-lg border border-gray-200 break-all select-all">
                  {supabaseKey ? `${supabaseKey.slice(0, 24)}...${supabaseKey.slice(-12)}` : 'No configurada en .env'}
                </div>
              </div>
            </div>
          </div>

          {/* Status Message */}
          {message && (
            <div
              className={`p-4 rounded-xl flex items-start gap-3 text-sm ${
                message.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : message.type === 'error'
                  ? 'bg-rose-50 text-rose-800 border border-rose-200'
                  : 'bg-blue-50 text-blue-800 border border-blue-200'
              }`}
            >
              {message.type === 'success' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              ) : message.type === 'error' ? (
                <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              ) : (
                <Server className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
              )}
              <div className="flex-1">
                <p className="font-semibold">{message.text}</p>
              </div>
            </div>
          )}

          {/* Table Readiness Status */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-gray-800 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                Estado de las Tablas en Supabase
              </h3>
              <button
                onClick={checkConnection}
                disabled={loading}
                className="text-xs text-emerald-700 hover:text-emerald-800 font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                {loading ? 'Verificando...' : 'Revisar tablas'}
              </button>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5">
              {[
                { name: 'clientes', label: 'CLIENTES (CLI-)', active: status?.tables.clientes },
                { name: 'movimientos', label: 'MOVIMIENTOS (MOV-)', active: status?.tables.movimientos },
                { name: 'autorizados', label: 'AUTORIZADOS (AUT-)', active: status?.tables.autorizados },
                { name: 'usuarios', label: 'USUARIOS (USR-)', active: status?.tables.usuarios },
                { name: 'datos_colmado', label: 'DATOS COLMADO', active: status?.tables.datos_colmado }
              ].map(t => (
                <div
                  key={t.name}
                  className={`p-3 rounded-xl border flex items-center justify-between ${
                    t.active
                      ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
                      : 'bg-gray-50 border-gray-200 text-gray-500'
                  }`}
                >
                  <div className="text-xs font-semibold truncate pr-1">{t.label}</div>
                  {t.active ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <span className="w-2.5 h-2.5 rounded-full bg-gray-300 shrink-0" />
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Action 1: Use Real Supabase Data (Fuente de Verdad) */}
          <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/60 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h4 className="text-sm font-bold text-blue-950 flex items-center gap-2">
                <RefreshCw className="w-4 h-4 text-blue-700" />
                Cargar y Usar Datos Reales de Supabase
              </h4>
              <span className="text-[11px] font-semibold text-blue-800 bg-blue-100/90 px-2.5 py-0.5 rounded-full">
                Fuente Principal
              </span>
            </div>
            <p className="text-xs text-blue-900 leading-relaxed">
              Descarga directamente tus clientes reales, números de cuenta, movimientos y autorizados que tienes guardados en Supabase y reemplaza los datos temporales del almacenamiento local.
            </p>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
              <button
                onClick={handlePullData}
                disabled={pulling}
                className="px-5 py-2.5 bg-blue-700 hover:bg-blue-800 active:scale-[0.98] text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${pulling ? 'animate-spin' : ''}`} />
                {pulling ? 'Descargando desde Supabase...' : 'Descargar Datos Reales de Supabase Ahora'}
              </button>
            </div>
          </div>

          {/* Action 2: Upload Local Data to Supabase */}
          <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/50 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h4 className="text-sm font-bold text-emerald-950 flex items-center gap-2">
                <UploadCloud className="w-4 h-4 text-emerald-700" />
                Subir Datos Locales a Supabase
              </h4>
              <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-100/80 px-2.5 py-0.5 rounded-full">
                Copia hacia la Nube
              </span>
            </div>
            <p className="text-xs text-emerald-800">
              Sube tus clientes, compras fiadas y configuración desde este dispositivo hacia tu base de datos en Supabase.
            </p>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
              <button
                onClick={handleSyncData}
                disabled={syncing}
                className="px-5 py-2.5 bg-emerald-700 hover:bg-emerald-800 active:scale-[0.98] text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <UploadCloud className={`w-4 h-4 ${syncing ? 'animate-bounce' : ''}`} />
                {syncing ? 'Sincronizando con Supabase...' : 'Subir Todos los Datos a Supabase'}
              </button>
            </div>
          </div>

          {/* Action 2.5: Explicit Data Repair (Titleholders) */}
          <div className="p-4 rounded-xl border border-violet-200 bg-violet-50/50 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h4 className="text-sm font-bold text-violet-950 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-violet-700" />
                Reparar Datos: Titulares Duplicados
              </h4>
              <span className="text-[11px] font-semibold text-violet-800 bg-violet-100/90 px-2.5 py-0.5 rounded-full">
                Acción Explícita
              </span>
            </div>
            <p className="text-xs text-violet-900 leading-relaxed">
              La descarga de datos nunca toca Supabase. Si detectas titulares de autorizados duplicados o desactualizados en la nube, puedes revisarlos aquí y corregirlos con un solo toque.
            </p>
            {mensajeReparacion && (
              <p className="text-xs font-medium text-violet-900 bg-violet-100/70 border border-violet-200 rounded-lg px-3 py-2">
                {mensajeReparacion}
              </p>
            )}
            {planReparacion && planReparacion.length > 0 && (
              <div className="rounded-lg border border-violet-200 bg-white overflow-hidden">
                <div className="px-3 py-2 border-b border-violet-100 text-[11px] font-bold uppercase tracking-wider text-violet-800">
                  Cambios que se aplicarán ({planReparacion.length})
                </div>
                <ul className="max-h-44 overflow-y-auto divide-y divide-violet-100">
                  {planReparacion.slice(0, 8).map((accion) => (
                    <li key={`${accion.accion}-${accion.autorizadoId}`} className="px-3 py-2 text-xs text-violet-950">
                      {accion.accion === 'eliminar_duplicado' ? (
                        <span><strong>{accion.nombreCliente}</strong>: se eliminará el duplicado «{accion.nombreActual}» (ya existe un titular correcto)</span>
                      ) : (
                        <span><strong>{accion.nombreCliente}</strong>: «{accion.nombreActual}» → «{accion.nombreCorregido}»</span>
                      )}
                    </li>
                  ))}
                  {planReparacion.length > 8 && (
                    <li className="px-3 py-2 text-[11px] text-violet-700">…y {planReparacion.length - 8} cambio(s) más</li>
                  )}
                </ul>
              </div>
            )}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
              {!planReparacion || planReparacion.length === 0 ? (
                <button
                  onClick={handlePreviewReparacion}
                  disabled={cargandoPlan}
                  className="px-5 py-2.5 bg-violet-700 hover:bg-violet-800 active:scale-[0.98] text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <ShieldCheck className={`w-4 h-4 ${cargandoPlan ? 'animate-spin' : ''}`} />
                  {cargandoPlan ? 'Analizando titulares...' : 'Previsualizar cambios'}
                </button>
              ) : (
                <>
                  <button
                    onClick={handleAplicarReparacion}
                    disabled={aplicandoReparacion}
                    className="px-5 py-2.5 bg-violet-800 hover:bg-violet-900 active:scale-[0.98] text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <ShieldCheck className={`w-4 h-4 ${aplicandoReparacion ? 'animate-bounce' : ''}`} />
                    {aplicandoReparacion ? 'Reparando...' : `Aplicar ${planReparacion.length} cambio(s)`}
                  </button>
                  <button
                    onClick={() => setPlanReparacion(null)}
                    disabled={aplicandoReparacion}
                    className="px-4 py-2.5 border border-violet-300 text-violet-900 hover:bg-violet-100 rounded-xl text-xs font-bold transition-colors disabled:opacity-50"
                  >
                    Descartar
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Action 2.8: Auditoría y Recalculo Masivo de Saldos */}
          <div className="p-4 rounded-xl border border-teal-200 bg-teal-50/50 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h4 className="text-sm font-bold text-teal-950 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-teal-700" />
                Auditoría y Recalculo de Saldos
              </h4>
              <span className="text-[11px] font-semibold text-teal-800 bg-teal-100/90 px-2.5 py-0.5 rounded-full">
                FIFO Completo
              </span>
            </div>
            <p className="text-xs text-teal-900 leading-relaxed">
              Recorre todos los clientes de Supabase, aplica el FIFO cronológico sobre sus fiados de crédito y abonos, y fija el saldo exacto en cada cuenta. Corrige discrepancias por movimientos o abonos borrados o editados.
            </p>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
              <button
                onClick={handleAuditarYRecalcularTodos}
                disabled={auditandoRecalcular}
                className="px-5 py-2.5 bg-teal-700 hover:bg-teal-800 active:scale-[0.98] text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <ShieldCheck className={`w-4 h-4 ${auditandoRecalcular ? 'animate-spin' : ''}`} />
                {auditandoRecalcular ? 'Auditando y recalculando...' : 'Auditar y Recalcular Todos los Saldos'}
              </button>
            </div>
          </div>

          {/* Action 3: RLS Unlock Script */}
          <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/50 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-amber-950 flex items-center gap-2">
                <FileCode className="w-4 h-4 text-amber-700" />
                ¿Tus datos en Supabase no aparecen en la App? (Desbloquear RLS)
              </h4>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleCopyUnlockScript}
                  className="px-3 py-1.5 bg-amber-700 hover:bg-amber-800 text-white rounded-lg text-xs font-bold transition-all shadow-xs flex items-center gap-1.5"
                >
                  {copiedUnlock ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-300" />
                      <span>¡SQL Desbloqueo Copiado!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar SQL de Desbloqueo RLS</span>
                    </>
                  )}
                </button>
              </div>
            </div>
            <p className="text-xs text-amber-900 leading-relaxed">
              Por defecto, PostgreSQL oculta tus datos si no existe una política que le permita a la App leerlos con la clave anónima. Para que la App lea y use tus datos reales:
            </p>
            <ol className="text-xs text-amber-900 list-decimal list-inside space-y-1">
              <li>Haz clic en <strong>Copiar SQL de Desbloqueo RLS</strong>.</li>
              <li>Abre el <a href="https://supabase.com/dashboard/project/njigifrvmpipsqbljuhx/sql/new" target="_blank" rel="noopener noreferrer" className="font-bold underline text-amber-950 hover:text-amber-800 inline-flex items-center gap-0.5">SQL Editor de Supabase <ExternalLink className="w-3 h-3" /></a>.</li>
              <li>Pega el código y presiona <strong>Run</strong>. ¡La app leerá tus datos de inmediato!</li>
            </ol>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-gray-50 border-t border-gray-100 flex items-center justify-between">
          <a
            href="https://supabase.com/dashboard/project/njigifrvmpipsqbljuhx"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 flex items-center gap-1"
          >
            Abrir Supabase Dashboard
            <ExternalLink className="w-3 h-3" />
          </a>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-gray-800 hover:bg-gray-900 text-white rounded-xl text-xs font-bold transition-colors"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
