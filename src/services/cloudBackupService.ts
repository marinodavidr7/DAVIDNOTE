import { ErpProducto } from '../components/pos/ProductFormModal';
import { excelService } from './excelService';

export type CloudProviderType = 'dropbox' | 'gdrive' | 'gdrive_script';
export type BackupFrequency = 'diario' | 'semanal' | 'manual';

export interface CloudBackupLogItem {
  id: string;
  fecha: string;
  provider: CloudProviderType;
  archivo: string;
  tamanoBytes: number;
  totalProductos: number;
  estado: 'exito' | 'error';
  detalles?: string;
  urlDescarga?: string;
}

export interface CloudBackupConfig {
  enabled: boolean;
  provider: CloudProviderType;
  frecuencia: BackupFrequency;
  
  // Configuración Dropbox
  dropboxToken: string;
  dropboxFolder: string; // ej: '/Colmapp_Respaldos'
  
  // Configuración Google Drive (OAuth Token directo)
  gdriveToken: string;
  gdriveFolderId?: string; // ID de carpeta opcional
  
  // Configuración Google Drive vía Webhook (Google Apps Script)
  gdriveScriptUrl?: string;

  // Estado del último respaldo
  ultimoRespaldo?: string; // ISO String
  ultimoEstado?: 'exito' | 'error';
  ultimoMensaje?: string;
  
  // Historial de respaldos
  historial: CloudBackupLogItem[];
}

const STORAGE_KEY = 'colmapp_cloud_backup_config';

const DEFAULT_CONFIG: CloudBackupConfig = {
  enabled: false,
  provider: 'dropbox',
  frecuencia: 'diario',
  dropboxToken: '',
  dropboxFolder: '/Colmapp_Respaldos',
  gdriveToken: '',
  gdriveFolderId: '',
  gdriveScriptUrl: '',
  historial: [],
};

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return typeof window !== 'undefined' ? window.btoa(binary) : Buffer.from(bytes).toString('base64');
}

class CloudBackupService {
  /**
   * Obtiene la configuración actual de respaldo en la nube
   */
  public getConfig(): CloudBackupConfig {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          ...DEFAULT_CONFIG,
          ...parsed,
          historial: Array.isArray(parsed.historial) ? parsed.historial : [],
        };
      }
    } catch {}
    return { ...DEFAULT_CONFIG };
  }

  /**
   * Guarda o actualiza la configuración de respaldo
   */
  public saveConfig(partial: Partial<CloudBackupConfig>): CloudBackupConfig {
    const current = this.getConfig();
    const updated: CloudBackupConfig = {
      ...current,
      ...partial,
      historial: partial.historial || current.historial,
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch {}
    return updated;
  }

  /**
   * 1. PROBAR CONEXIÓN CON DROPBOX
   */
  public async testDropbox(token: string): Promise<{ success: boolean; mensaje: string; user?: string }> {
    const cleanToken = token.trim();
    if (!cleanToken) {
      return { success: false, mensaje: 'Por favor ingresa un Access Token de Dropbox.' };
    }

    try {
      const res = await fetch('https://api.dropboxapi.com/2/users/get_current_account', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cleanToken}`,
        },
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        const errTag = errJson?.error_summary || res.statusText || 'Token inválido o expirado';
        return { success: false, mensaje: `Error de Dropbox (${res.status}): ${errTag}` };
      }

      const account = await res.json();
      const userName = account?.name?.display_name || account?.email || 'Cuenta conectada';
      return {
        success: true,
        mensaje: `Conexión exitosa con Dropbox. Cuenta: ${userName}`,
        user: userName,
      };
    } catch (err: any) {
      return { success: false, mensaje: `Fallo de red al conectar con Dropbox: ${err?.message || err}` };
    }
  }

  /**
   * 2. PROBAR CONEXIÓN CON GOOGLE DRIVE (Directo API)
   */
  public async testGoogleDrive(token: string): Promise<{ success: boolean; mensaje: string; user?: string }> {
    const cleanToken = token.trim();
    if (!cleanToken) {
      return { success: false, mensaje: 'Por favor ingresa un Access Token de Google Drive.' };
    }

    try {
      const res = await fetch('https://www.googleapis.com/drive/v3/about?fields=user', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${cleanToken}`,
        },
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        const errDesc = errJson?.error?.message || res.statusText || 'Token de Google Drive inválido';
        return { success: false, mensaje: `Error de Google Drive (${res.status}): ${errDesc}` };
      }

      const data = await res.json();
      const userName = data?.user?.displayName || data?.user?.emailAddress || 'Cuenta Google conectada';
      return {
        success: true,
        mensaje: `Conexión exitosa con Google Drive. Cuenta: ${userName}`,
        user: userName,
      };
    } catch (err: any) {
      return { success: false, mensaje: `Fallo de red al conectar con Google Drive: ${err?.message || err}` };
    }
  }

  /**
   * 3. PROBAR CONEXIÓN CON GOOGLE APPS SCRIPT WEBHOOK
   */
  public async testGoogleScript(url: string): Promise<{ success: boolean; mensaje: string }> {
    const cleanUrl = url.trim();
    if (!cleanUrl || !cleanUrl.startsWith('https://')) {
      return { success: false, mensaje: 'Ingresa una URL válida de Google Apps Script (iniciando con https://).' };
    }

    try {
      const res = await fetch(cleanUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'ping' }),
      });

      if (!res.ok) {
        return { success: false, mensaje: `El script de Google respondió con código ${res.status}` };
      }

      const json = await res.json().catch(() => ({}));
      if (json.success || json.ok || json.status === 'ok') {
        return { success: true, mensaje: 'Conexión verificada con el webhook de Google Drive.' };
      }

      return { success: true, mensaje: 'Respuesta recibida del webhook de Google Apps Script.' };
    } catch (err: any) {
      return { success: false, mensaje: `Error de conexión con Google Apps Script: ${err?.message || err}` };
    }
  }

  /**
   * SUBIDA A DROPBOX
   */
  private async uploadToDropbox(
    token: string,
    folder: string,
    filename: string,
    blob: Blob
  ): Promise<{ success: boolean; path?: string; error?: string }> {
    const cleanFolder = (folder || '/Colmapp_Respaldos').trim().replace(/\/+$/, '');
    const fullPath = `${cleanFolder}/${filename}`;

    const res = await fetch('https://content.dropboxapi.com/2/files/upload', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token.trim()}`,
        'Dropbox-API-Arg': JSON.stringify({
          path: fullPath,
          mode: 'overwrite',
          autorename: true,
          mute: false,
          strict_conflict: false,
        }),
        'Content-Type': 'application/octet-stream',
      },
      body: blob,
    });

    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      return {
        success: false,
        error: errJson?.error_summary || `Error HTTP ${res.status} al subir a Dropbox`,
      };
    }

    const data = await res.json();
    return {
      success: true,
      path: data?.path_display || fullPath,
    };
  }

  /**
   * SUBIDA A GOOGLE DRIVE (Direct API Multipart)
   */
  private async uploadToGoogleDrive(
    token: string,
    folderId: string | undefined,
    filename: string,
    blob: Blob
  ): Promise<{ success: boolean; fileId?: string; error?: string }> {
    const boundary = 'colmapp_boundary_' + Date.now();
    const delimiter = `\r\n--${boundary}\r\n`;
    const closeDelimiter = `\r\n--${boundary}--`;

    const metadata: Record<string, any> = {
      name: filename,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    };
    if (folderId && folderId.trim()) {
      metadata.parents = [folderId.trim()];
    }

    const metaBlob = new Blob([
      `${delimiter}Content-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`
    ]);
    const fileHeaderBlob = new Blob([
      `--${boundary}\r\nContent-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet\r\n\r\n`
    ]);
    const closeBlob = new Blob([closeDelimiter]);

    const multipart = new Blob([metaBlob, fileHeaderBlob, blob, closeBlob], {
      type: `multipart/related; boundary=${boundary}`,
    });

    const res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token.trim()}`,
      },
      body: multipart,
    });

    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      return {
        success: false,
        error: errJson?.error?.message || `Error HTTP ${res.status} al subir a Google Drive`,
      };
    }

    const data = await res.json();
    return {
      success: true,
      fileId: data?.id,
    };
  }

  /**
   * SUBIDA A GOOGLE DRIVE VÍA APPS SCRIPT WEBHOOK
   */
  private async uploadToGoogleScript(
    url: string,
    filename: string,
    bytes: Uint8Array
  ): Promise<{ success: boolean; fileId?: string; error?: string }> {
    const base64 = uint8ArrayToBase64(bytes);

    const res = await fetch(url.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'backupXlsx',
        filename,
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        base64,
        timestamp: Date.now(),
      }),
    });

    if (!res.ok) {
      return { success: false, error: `Error ${res.status} desde Google Apps Script Webhook` };
    }

    const json = await res.json().catch(() => ({}));
    if (json.success || json.ok || json.fileId) {
      return { success: true, fileId: json.fileId };
    }

    return { success: false, error: json.error || 'Respuesta fallida del webhook de Google Drive' };
  }

  /**
   * EJECUTA EL RESPALDO (MANUAL O AUTOMÁTICO)
   */
  public async realizarRespaldo(
    productos: ErpProducto[],
    manual = false
  ): Promise<{ success: boolean; mensaje: string; archivo?: string }> {
    const config = this.getConfig();

    if (!manual && !config.enabled) {
      return { success: false, mensaje: 'El respaldo automático está desactivado en la configuración.' };
    }

    if (!productos || productos.length === 0) {
      return { success: false, mensaje: 'No hay productos en el catálogo para respaldar.' };
    }

    // 1. Validar credenciales según proveedor
    if (config.provider === 'dropbox' && !config.dropboxToken) {
      return { success: false, mensaje: 'No se ha configurado el Access Token de Dropbox.' };
    }
    if (config.provider === 'gdrive' && !config.gdriveToken) {
      return { success: false, mensaje: 'No se ha configurado el Access Token de Google Drive.' };
    }
    if (config.provider === 'gdrive_script' && !config.gdriveScriptUrl) {
      return { success: false, mensaje: 'No se ha configurado la URL del Webhook de Google Apps Script.' };
    }

    // 2. Generar archivo XLSX en memoria
    const now = new Date();
    const fechaStr = now.toISOString().slice(0, 10);
    const horaStr = now.toTimeString().slice(0, 8).replace(/:/g, '-');
    const filename = `Colmapp_Inventario_${fechaStr}_${horaStr}.xlsx`;

    let buffer: Uint8Array;
    let blob: Blob;
    try {
      const generated = excelService.generarXlsxBuffer(productos, filename);
      buffer = generated.buffer;
      blob = generated.blob;
    } catch (err: any) {
      return { success: false, mensaje: `Error generando archivo Excel: ${err?.message || err}` };
    }

    // 3. Subir al proveedor configurado
    let subidaResult: { success: boolean; path?: string; fileId?: string; error?: string };

    if (config.provider === 'dropbox') {
      subidaResult = await this.uploadToDropbox(config.dropboxToken, config.dropboxFolder, filename, blob);
    } else if (config.provider === 'gdrive') {
      subidaResult = await this.uploadToGoogleDrive(config.gdriveToken, config.gdriveFolderId, filename, blob);
    } else {
      subidaResult = await this.uploadToGoogleScript(config.gdriveScriptUrl!, filename, buffer);
    }

    const logItem: CloudBackupLogItem = {
      id: `bk_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      fecha: now.toISOString(),
      provider: config.provider,
      archivo: filename,
      tamanoBytes: buffer.byteLength,
      totalProductos: productos.length,
      estado: subidaResult.success ? 'exito' : 'error',
      detalles: subidaResult.success
        ? (subidaResult.path || subidaResult.fileId || 'Guardado exitosamente')
        : subidaResult.error,
    };

    // 4. Actualizar historial (mantener últimos 25)
    const nuevoHistorial = [logItem, ...(config.historial || [])].slice(0, 25);

    const providerNombre =
      config.provider === 'dropbox'
        ? 'Dropbox'
        : config.provider === 'gdrive'
        ? 'Google Drive'
        : 'Google Drive (Script)';

    if (subidaResult.success) {
      this.saveConfig({
        ultimoRespaldo: now.toISOString(),
        ultimoEstado: 'exito',
        ultimoMensaje: `Respaldo exitoso en ${providerNombre}: ${filename}`,
        historial: nuevoHistorial,
      });

      return {
        success: true,
        mensaje: `☁️ ¡Respaldo completado en ${providerNombre}! Archivo: ${filename} (${(buffer.byteLength / 1024).toFixed(1)} KB)`,
        archivo: filename,
      };
    } else {
      this.saveConfig({
        ultimoRespaldo: now.toISOString(),
        ultimoEstado: 'error',
        ultimoMensaje: `Fallo al respaldar en ${providerNombre}: ${subidaResult.error}`,
        historial: nuevoHistorial,
      });

      return {
        success: false,
        mensaje: `❌ Error al respaldar en ${providerNombre}: ${subidaResult.error}`,
      };
    }
  }

  /**
   * VERIFICADOR PERIÓDICO DE RESPALDO PROGRAMADO
   * Revisa si ha pasado el intervalo diario o semanal para ejecutar el respaldo de forma silenciosa.
   */
  public async checkAndRunScheduledBackup(
    productos: ErpProducto[]
  ): Promise<{ executed: boolean; success?: boolean; mensaje?: string }> {
    const config = this.getConfig();

    if (!config.enabled || config.frecuencia === 'manual') {
      return { executed: false };
    }

    const now = Date.now();
    const ultimo = config.ultimoRespaldo ? Date.parse(config.ultimoRespaldo) : 0;
    const elapsedMs = now - ultimo;

    const unDiaMs = 24 * 60 * 60 * 1000;
    const unaSemanaMs = 7 * unDiaMs;

    const intervaloRequerido = config.frecuencia === 'semanal' ? unaSemanaMs : unDiaMs;

    // Si aún no ha pasado el intervalo requerido, no ejecutar
    if (elapsedMs < intervaloRequerido) {
      return { executed: false };
    }

    // Ejecutar respaldo automático
    const res = await this.realizarRespaldo(productos, false);
    return {
      executed: true,
      success: res.success,
      mensaje: res.mensaje,
    };
  }

  /**
   * Limpia el registro de historial de respaldos
   */
  public limpiarHistorial(): void {
    this.saveConfig({ historial: [] });
  }
}

export const cloudBackupService = new CloudBackupService();
