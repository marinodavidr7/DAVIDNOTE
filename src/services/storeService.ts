import {
  Cliente,
  Autorizado,
  Movimiento,
  Usuario,
  RolUsuario,
  PermisosRol,
  AuditoriaLog,
  DashboardAdminData,
  DiaGastoCliente,
  ClienteCalculado,
  DatosColmado,
  generarNumeroCuentaCliente
} from '../types';
import {
  calcularEstadoPago,
  calcularProximoPago,
  calcularUltimoPagoEsperado,
  getUltimoAbonoCliente,
  formatearFechaHora,
  parseDiasPago
} from '../utils/paymentCycle';
import { validarTelefonoRD } from '../utils/phoneValidation';
import { supabase } from '../lib/supabaseClient';
import { signInStaffSupabase } from './supabaseAuthService';
import { timeSyncService } from './timeSyncService';

const STORAGE_KEY_PREFIX = 'colmado_david_';
const DEMO_STORAGE_KEY_PREFIX = 'colmado_demo_';
const MIGRATION_KEY_CLARIBEL_DEMO = 'colmado_david_migration_v5_claribel_demo';
const SPREADSHEET_ID_DEFAULT = '1Jj7sEsDccarKgC55yMHFrF7ilsO33z2-3asxzRZTiJE';
const DEVELOPER_EMAIL = 'marinodavidr06@de.com';

const DEFAULT_DELETED_CLIENT_IDS: number[] = [];
const DEFAULT_DELETED_CLIENT_PHONES: string[] = [];
const DEFAULT_DELETED_CLIENT_NAMES: string[] = [];

export const DEMO_CLIENT_PHONES = ['8090000000', '8090000001', '8090000002', '8090000003'];

const normalizarComparacion = (valor?: string | null) =>
  (valor || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

const esNombreDemo = (nombre?: string | null) => /\(demo\)\s*$/i.test((nombre || '').trim());

const esTelefonoDemo = (telefono?: string | null) => {
  const limpio = (telefono || '').replace(/[^0-9]/g, '');
  return DEMO_CLIENT_PHONES.includes(limpio) || DEMO_CLIENT_PHONES.includes(limpio.slice(-10));
};

const esClienteDemoLocal = (cliente: Cliente) =>
  esNombreDemo(cliente.nombre) || esTelefonoDemo(cliente.telefono);

const esClienteDemoRemoto = (cliente: Cliente) =>
  esNombreDemo(cliente.nombre) || esTelefonoDemo(cliente.telefono);

const esAutorizadoDemo = (autorizado: Autorizado) =>
  esNombreDemo(autorizado.nombre) || esTelefonoDemo(autorizado.telefono);

// Datos reales: únicamente Claribel Amador y sus datos
function getInitialClientes(): Cliente[] {
  return [
    {
      id: 6,
      nombre: 'Claribel Amador',
      telefono: '8094957437',
      pin: '1234',
      saldo: 0,
      limite: 3000,
      diasPago: '15,30',
      codigoQR: 'QR-6-8094957437',
      nfcUid: 'NFC-0006',
      numeroCuenta: generarNumeroCuentaCliente(1)
    }
  ];
}

function getInitialAutorizados(): Autorizado[] {
  return [
    {
      id: 1,
      idCliente: 6,
      nombre: 'Claribel Amador',
      parentesco: 'Titular'
    }
  ];
}

function getInitialMovimientos(): Movimiento[] {
  return [
    {
      idMov: 1,
      idCliente: 6,
      idAutorizado: 1,
      tipo: 'Fiado',
      monto: 2045,
      fechaHora: '2026-10-17T22:19:04.987Z',
      observaciones: 'Suma total en el cuaderno',
      nombreCliente: 'Claribel Amador',
      autorizadoNombre: 'Claribel Amador',
      autorizadoParentesco: 'Titular',
      pagado: true,
      saldoPendiente: 0,
      montoPagado: 2045
    },
    {
      idMov: 2,
      idCliente: 6,
      idAutorizado: null,
      tipo: 'Abono',
      monto: 2045,
      fechaHora: '2026-10-17T23:13:40.701Z',
      observaciones: 'Pago recibido',
      nombreCliente: 'Claribel Amador',
      autorizadoNombre: 'Colmado',
      autorizadoParentesco: '-',
      fiadosPagadosIds: [1]
    }
  ];
}

// Datos Demo para presentaciones (admin@demo.com y los 4 clientes demo)
function getInitialDemoClientes(): Cliente[] {
  return [
    {
      id: 101,
      nombre: 'Juan Carlos Pérez (Demo)',
      apodo: 'Juancito',
      telefono: '809-000-0000',
      pin: '1234',
      saldo: 1450,
      limite: 5000,
      diasPago: '15,30',
      codigoQR: 'QR-101-8090000000',
      nfcUid: 'NFC-0101',
      numeroCuenta: 'CU-27001-161001'
    },
    {
      id: 102,
      nombre: 'María Altagracia Gómez (Demo)',
      apodo: 'Doña María',
      telefono: '809-000-0001',
      pin: '4567',
      saldo: 820,
      limite: 4000,
      diasPago: '15,30',
      codigoQR: 'QR-102-8090000001',
      nfcUid: 'NFC-0102',
      numeroCuenta: 'CU-27001-161002'
    },
    {
      id: 103,
      nombre: 'Roberto Antonio Santos (Demo)',
      apodo: 'El Maestro',
      telefono: '809-000-0002',
      pin: '7890',
      saldo: 0,
      limite: 6000,
      diasPago: '15,30',
      codigoQR: 'QR-103-8090000002',
      nfcUid: 'NFC-0103',
      numeroCuenta: 'CU-27001-161003'
    },
    {
      id: 104,
      nombre: 'Ana Lucía Díaz (Demo)',
      apodo: 'Lucy',
      telefono: '809-000-0003',
      pin: '0123',
      saldo: 2350,
      limite: 3500,
      diasPago: '15,30',
      codigoQR: 'QR-104-8090000003',
      nfcUid: 'NFC-0104',
      numeroCuenta: 'CU-27001-161004'
    }
  ];
}

function getInitialDemoAutorizados(): Autorizado[] {
  return [
    { id: 101, idCliente: 101, nombre: 'Juan Carlos Pérez (Demo)', parentesco: 'Titular' },
    { id: 102, idCliente: 101, nombre: 'Laura Pérez', parentesco: 'Esposa' },
    { id: 103, idCliente: 102, nombre: 'María Altagracia Gómez (Demo)', parentesco: 'Titular' },
    { id: 104, idCliente: 102, nombre: 'Carlos Gómez', parentesco: 'Hijo' },
    { id: 105, idCliente: 103, nombre: 'Roberto Antonio Santos (Demo)', parentesco: 'Titular' },
    { id: 106, idCliente: 104, nombre: 'Ana Lucía Díaz (Demo)', parentesco: 'Titular' },
    { id: 107, idCliente: 104, nombre: 'Elena Díaz', parentesco: 'Hermana' }
  ];
}

function getInitialDemoMovimientos(): Movimiento[] {
  const ahora = Date.now();
  const haceUnDia = new Date(ahora - 24 * 60 * 60 * 1000).toISOString();
  const haceDosDias = new Date(ahora - 2 * 24 * 60 * 60 * 1000).toISOString();
  const haceTresDias = new Date(ahora - 3 * 24 * 60 * 60 * 1000).toISOString();
  const hoyIso = new Date(ahora - 2 * 60 * 60 * 1000).toISOString();

  return [
    {
      idMov: 1001,
      idCliente: 101,
      idAutorizado: 101,
      tipo: 'Fiado',
      monto: 1950,
      fechaHora: haceDosDias,
      observaciones: 'Arroz selecto 10 lb, aceite, huevos y leche',
      pagado: false,
      montoPagado: 500,
      saldoPendiente: 1450
    },
    {
      idMov: 1002,
      idCliente: 101,
      idAutorizado: null,
      tipo: 'Abono',
      monto: 500,
      fechaHora: haceUnDia,
      observaciones: 'Abono en efectivo',
      fiadosPagadosIds: [1001]
    },
    {
      idMov: 1003,
      idCliente: 102,
      idAutorizado: 103,
      tipo: 'Fiado',
      monto: 820,
      fechaHora: hoyIso,
      observaciones: 'Pollo, plátanos, queso y refresco 2L',
      pagado: false,
      montoPagado: 0,
      saldoPendiente: 820
    },
    {
      idMov: 1004,
      idCliente: 103,
      idAutorizado: 105,
      tipo: 'Fiado',
      monto: 1200,
      fechaHora: haceTresDias,
      observaciones: 'Compra quincenal de despensa',
      pagado: true,
      montoPagado: 1200,
      saldoPendiente: 0
    },
    {
      idMov: 1005,
      idCliente: 103,
      idAutorizado: null,
      tipo: 'Abono',
      monto: 1200,
      fechaHora: haceUnDia,
      observaciones: 'Pago total de cuenta',
      fiadosPagadosIds: [1004]
    },
    {
      idMov: 1006,
      idCliente: 104,
      idAutorizado: 106,
      tipo: 'Fiado',
      monto: 2350,
      fechaHora: haceDosDias,
      observaciones: 'Salami, café, azúcar, pan y botellón de agua',
      pagado: false,
      montoPagado: 0,
      saldoPendiente: 2350
    }
  ];
}

function getInitialUsuarios(): Usuario[] {
  return [
    {
      id: 1,
      nombre: 'Administrador ColmaApp',
      email: 'colmadmin@colmaapp.com',
      password: '8734',
      rol: 'Admin',
      activo: true,
      cargo: 'Administrador General',
      telefono: '829-555-0101',
      fechaCreacion: new Date().toISOString()
    }
  ];
}

function getInitialDemoUsuarios(): Usuario[] {
  return [
    {
      id: 101,
      nombre: 'Administrador Demo',
      email: 'admin@demo.com',
      password: '1234',
      rol: 'Admin',
      activo: true,
      cargo: 'Cuenta de Demostración',
      telefono: '809-000-0000',
      fechaCreacion: new Date().toISOString()
    },
    {
      id: 102,
      nombre: 'Carlos Supervisor (Demo)',
      email: 'supervisor@demo.com',
      password: '1234',
      rol: 'Supervisor',
      activo: true,
      cargo: 'Supervisor de Turno',
      telefono: '809-000-0010',
      fechaCreacion: new Date().toISOString()
    },
    {
      id: 103,
      nombre: 'Ana Cajera (Demo)',
      email: 'cajero@demo.com',
      password: '1234',
      rol: 'Cajero',
      activo: true,
      cargo: 'Cajera de Mostrador',
      telefono: '809-000-0011',
      fechaCreacion: new Date().toISOString()
    }
  ];
}

function getInitialAuditoria(): AuditoriaLog[] {
  return [
    {
      id: 1,
      fecha: new Date().toISOString(),
      usuario: 'Administrador ColmaApp',
      tipo: 'Admin',
      accion: 'Inicialización',
      detalle: 'Sistema de Súper Colmado DAVID iniciado'
    }
  ];
}

function getInitialDatosColmado(): DatosColmado {
  return {
    nombre: 'Súper Colmado DAVID',
    slogan: 'Tu colmado de confianza',
    direccion: 'Calle Principal #45, Ensanche La Fe, Santo Domingo, D.N.',
    telefono: '829-555-0101',
    whatsapp: '829-555-0101',
    horario: '6:30 AM - 11:00 PM',
    diasAtencion: 'Lunes a Domingo',
    rnc: '131-98765-4',
    etiquetaCliente: 'Cliente VIP',
    nota: '¡Gracias por su preferencia! Servicio a domicilio disponible.'
  };
}

class StoreService {
  private demoMode: boolean = false;
  private developerMode: boolean = false;
  private developerUser: Usuario = {
    id: 999999,
    uuid: 'adce807a-6a87-48b2-bad2-95b5ff17af7c',
    nombre: 'Marino David Rincón',
    email: 'marinodavidr06@de.com',
    password: '4021',
    rol: 'Desarrollador',
    activo: true,
    cargo: 'Desarrollador Principal & Arquitectura',
    telefono: '829-000-0000',
    fechaCreacion: new Date().toISOString()
  };
  private realClientes: Cliente[] = [];
  private realAutorizados: Autorizado[] = [];
  private realMovimientos: Movimiento[] = [];
  private realAuditoria: AuditoriaLog[] = [];
  private realUsuarios: Usuario[] = [];
  private realDatosColmado: DatosColmado = getInitialDatosColmado();

  private demoClientes: Cliente[] = [];
  private demoAutorizados: Autorizado[] = [];
  private demoMovimientos: Movimiento[] = [];
  private demoAuditoria: AuditoriaLog[] = [];
  private demoUsuarios: Usuario[] = [];
  private demoDatosColmado: DatosColmado = getInitialDatosColmado();

  private get clientes(): Cliente[] {
    return this.demoMode ? this.demoClientes : this.realClientes;
  }
  private set clientes(val: Cliente[]) {
    if (this.demoMode) {
      this.demoClientes = val;
    } else {
      this.realClientes = val;
    }
  }

  private get autorizados(): Autorizado[] {
    return this.demoMode ? this.demoAutorizados : this.realAutorizados;
  }
  private set autorizados(val: Autorizado[]) {
    if (this.demoMode) {
      this.demoAutorizados = val;
    } else {
      this.realAutorizados = val;
    }
  }

  private get movimientos(): Movimiento[] {
    return this.demoMode ? this.demoMovimientos : this.realMovimientos;
  }
  private set movimientos(val: Movimiento[]) {
    if (this.demoMode) {
      this.demoMovimientos = val;
    } else {
      this.realMovimientos = val;
    }
  }

  private get auditoria(): AuditoriaLog[] {
    return this.demoMode ? this.demoAuditoria : this.realAuditoria;
  }
  private set auditoria(val: AuditoriaLog[]) {
    if (this.demoMode) {
      this.demoAuditoria = val;
    } else {
      this.realAuditoria = val;
    }
  }

  private get usuarios(): Usuario[] {
    return this.demoMode ? this.demoUsuarios : this.realUsuarios;
  }
  private set usuarios(val: Usuario[]) {
    if (this.demoMode) {
      this.demoUsuarios = val;
    } else {
      this.realUsuarios = val;
    }
  }

  private get datosColmado(): DatosColmado {
    return this.demoMode ? this.demoDatosColmado : this.realDatosColmado;
  }
  private set datosColmado(val: DatosColmado) {
    if (this.demoMode) {
      this.demoDatosColmado = val;
    } else {
      this.realDatosColmado = val;
    }
  }

  private webAppUrl: string = 'https://script.google.com/macros/s/AKfycbwpFNZz5oxhwUHrrckxQl-ytnUFmr3FK6ABq_QiZ1JQr48LkaiBr-pLVi_PJj0a8Hu9/exec';
  private offlineQueue: { id: string; action: string; payload: Record<string, any>; timestamp: string }[] = [];
  private deletedClientIds: number[] = [...DEFAULT_DELETED_CLIENT_IDS];
  private deletedClientPhones: string[] = [...DEFAULT_DELETED_CLIENT_PHONES];
  private deletedClientAccounts: string[] = [];

  public isDemoSession(): boolean {
    return this.demoMode;
  }

  public setDemoSession(isDemo: boolean) {
    this.demoMode = isDemo;
    try {
      localStorage.setItem(STORAGE_KEY_PREFIX + 'is_demo_session', isDemo ? 'true' : 'false');
    } catch {}
  }

  public isDeveloperSession(): boolean {
    return this.developerMode;
  }

  public setDeveloperSession(isDev: boolean) {
    this.developerMode = isDev;
    try {
      localStorage.setItem(STORAGE_KEY_PREFIX + 'is_dev_session', isDev ? 'true' : 'false');
    } catch {}
  }

  public isClientDeleted(
    id?: number | string | null,
    telefono?: string | null,
    numeroCuenta?: string | null,
    nombre?: string | null
  ): boolean {
    if (this.demoMode) return false;
    // Si la base está sincronizada con Supabase, la base de datos remota es la única fuente de verdad:
    // los clientes que existen en Supabase NO deben ser ocultados por listas locales obsoletas.
    if (this.tieneBaseSincronizada() || this.developerMode) {
      return false;
    }
    if (id !== undefined && id !== null && this.deletedClientIds.includes(Number(id))) return true;
    if (telefono) {
      const cleanTel = telefono.toString().replace(/[^0-9]/g, '');
      if (cleanTel && this.deletedClientPhones.includes(cleanTel)) return true;
    }
    if (numeroCuenta && this.deletedClientAccounts.includes(numeroCuenta.toString().trim())) return true;
    if (nombre && DEFAULT_DELETED_CLIENT_NAMES.includes(nombre.toString().trim().toLowerCase())) return true;
    return false;
  }

  constructor() {
    this.loadFromStorage();
    this.loadOfflineQueue();
    if (typeof window !== 'undefined') {
      if (navigator.onLine) {
        setTimeout(() => {
          this.loadDataFromSupabase().catch(() => {});
        }, 500);
      }
      // Auto background sync con Supabase cada 60 segundos
      setInterval(() => {
        if (navigator.onLine && !this.demoMode) {
          this.loadDataFromSupabase().catch(() => {});
        }
      }, 60000);

      window.addEventListener('online', () => {
        this.loadDataFromSupabase().catch(() => {});
      });
      if ('navigator' in window && 'serviceWorker' in navigator) {
        navigator.serviceWorker.addEventListener('message', (event) => {
          if (event.data && event.data.type === 'TRIGGER_OFFLINE_SYNC') {
            this.syncOfflineQueue();
          }
        });
      }
    }
  }

  public marcarBaseSincronizada() {
    try {
      localStorage.setItem(STORAGE_KEY_PREFIX + 'synced_once', 'true');
    } catch {
      // Sin almacenamiento disponible.
    }
  }

  public setDatosColmadoFromSupabase(datos: DatosColmado) {
    const actualizados = { ...this.realDatosColmado, ...datos };

    if (JSON.stringify(actualizados) !== JSON.stringify(this.realDatosColmado)) {
      try {
        localStorage.setItem(
          STORAGE_KEY_PREFIX + 'datos_colmado_backup',
          JSON.stringify(this.realDatosColmado)
        );
      } catch {}
    }

    this.realDatosColmado = actualizados;
    this.save();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('colmado_store_updated'));
    }
  }

  public tieneBaseSincronizada(): boolean {
    try {
      return localStorage.getItem(STORAGE_KEY_PREFIX + 'synced_once') === 'true';
    } catch {
      return false;
    }
  }

  public setRealDataFromSupabase(
    clientes: Cliente[],
    autorizados: Autorizado[],
    movimientos: Movimiento[],
    usuarios: Usuario[]
  ) {
    // Supabase es la fuente de verdad: se preservan tambien autorizados locales
    // recientemente agregados cuyos clientes existen, para que no se pierdan por latencia del pull.
    const clientesLimpios = clientes.filter(cli => !esClienteDemoRemoto(cli));
    const idsValidos = new Set(clientesLimpios.map(cli => Number(cli.id)));
    this.realClientes = clientesLimpios;

    const autorizadosRemotosLimpios = autorizados.filter(
      aut => idsValidos.has(Number(aut.idCliente)) && !esAutorizadoDemo(aut)
    );
    const autorizadosRemotosKeys = new Set(
      autorizadosRemotosLimpios.map(a => `${a.idCliente}|${normalizarComparacion(a.nombre)}`)
    );
    const clientesConTitularRemoto = new Set(
      autorizadosRemotosLimpios
        .filter(a => normalizarComparacion(a.parentesco) === 'titular')
        .map(a => Number(a.idCliente))
    );
    const localesPendientes = this.realAutorizados.filter(
      localAut =>
        idsValidos.has(Number(localAut.idCliente)) &&
        !esAutorizadoDemo(localAut) &&
        !autorizadosRemotosKeys.has(`${localAut.idCliente}|${normalizarComparacion(localAut.nombre)}`) &&
        !(normalizarComparacion(localAut.parentesco) === 'titular' && clientesConTitularRemoto.has(Number(localAut.idCliente)))
    );

    this.realAutorizados = [...autorizadosRemotosLimpios, ...localesPendientes];
    this.realMovimientos = movimientos.filter(mov => idsValidos.has(Number(mov.idCliente)));

    // Limpiar listas de exclusión locales para que ningún cliente real de Supabase sea ocultado
    this.deletedClientIds = [];
    this.deletedClientPhones = [];
    this.deletedClientAccounts = [];
    try {
      localStorage.removeItem(STORAGE_KEY_PREFIX + 'deleted_client_ids');
      localStorage.removeItem(STORAGE_KEY_PREFIX + 'deleted_client_phones');
      localStorage.removeItem(STORAGE_KEY_PREFIX + 'deleted_client_accounts');
    } catch {}

    if (usuarios && usuarios.length > 0) {
      this.realUsuarios = usuarios;
      const devIndex = this.realUsuarios.findIndex(
        u => u.uuid === 'adce807a-6a87-48b2-bad2-95b5ff17af7c' || u.email.toLowerCase() === DEVELOPER_EMAIL
      );
      if (devIndex !== -1) {
        this.realUsuarios[devIndex].rol = 'Desarrollador';
        this.realUsuarios[devIndex].uuid = 'adce807a-6a87-48b2-bad2-95b5ff17af7c';
        if (this.realUsuarios[devIndex].password) {
          this.developerUser.password = this.realUsuarios[devIndex].password;
        }
      } else {
        this.realUsuarios.unshift({ ...this.developerUser });
      }
    }

    if (!this.demoMode) {
      this.realClientes.forEach(cli => this.getAutorizadosDeCliente(cli.id));
    }

    this.save();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('colmado_store_updated'));
    }
  }

  public async loadDataFromSupabase(): Promise<void> {
    if (this.demoMode) return;
    try {
      const syncMod = await import('./supabaseSyncService');
      await syncMod.supabaseSync.pullDataFromSupabase();
    } catch (e) {
      console.warn('Error cargando datos desde Supabase:', e);
    }
  }

  private loadOfflineQueue() {
    try {
      const q = localStorage.getItem(STORAGE_KEY_PREFIX + 'offline_queue');
      this.offlineQueue = q ? JSON.parse(q) : [];
    } catch {
      this.offlineQueue = [];
    }
  }

  private saveOfflineQueue() {
    try {
      localStorage.setItem(STORAGE_KEY_PREFIX + 'offline_queue', JSON.stringify(this.offlineQueue));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('colmado_offline_queue_changed', { detail: { count: this.offlineQueue.length } }));
      }
    } catch (e) {
      console.warn('Error saving offline queue:', e);
    }
  }

  public getOfflineQueueCount(): number {
    return this.offlineQueue.length;
  }

  public getPendingOfflineCount(): number {
    return this.offlineQueue.length;
  }

  public async queueOfflineAction(action: string, payload: Record<string, any>) {
    if (this.demoMode) return;
    const item = {
      id: 'off_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
      action,
      payload,
      timestamp: timeSyncService.nowIso()
    };
    this.offlineQueue.push(item);
    this.saveOfflineQueue();

    if (typeof window !== 'undefined' && 'navigator' in window && 'serviceWorker' in navigator && 'SyncManager' in window) {
      try {
        const reg = await navigator.serviceWorker.ready;
        await (reg as any).sync.register('sync-fiados-abonos');
      } catch (e) {
        // Fallback
      }
    }
  }

  public async syncOfflineQueue(): Promise<{ success: boolean; syncedCount: number; message: string }> {
    if (this.demoMode || !this.isGoogleSheetConnected() || this.offlineQueue.length === 0) {
      return { success: true, syncedCount: 0, message: 'No hay operaciones pendientes o Google Sheets no está conectado.' };
    }

    let syncedCount = 0;
    const remainingQueue: typeof this.offlineQueue = [];

    for (const item of this.offlineQueue) {
      try {
        const result = await this.callRemoteApiDirect(item.action, item.payload);
        if (result) {
          syncedCount++;
        } else {
          remainingQueue.push(item);
        }
      } catch {
        remainingQueue.push(item);
      }
    }

    this.offlineQueue = remainingQueue;
    this.saveOfflineQueue();

    if (syncedCount > 0) {
      await this.syncWithGoogleSheet();
    }

    return {
      success: true,
      syncedCount,
      message: syncedCount > 0 ? `Se sincronizaron ${syncedCount} operaciones pendientes correctamente con Google Sheets.` : 'No se pudo sincronizar en este momento.'
    };
  }

  private loadFromStorage() {
    try {
      const migrated = localStorage.getItem(MIGRATION_KEY_CLARIBEL_DEMO) === 'true';

      if (this.tieneBaseSincronizada()) {
        this.deletedClientIds = [];
        this.deletedClientPhones = [];
        this.deletedClientAccounts = [];
      } else {
        const delIds = localStorage.getItem(STORAGE_KEY_PREFIX + 'deleted_client_ids');
        const parsedDelIds: number[] = delIds ? JSON.parse(delIds) : [];
        this.deletedClientIds = Array.from(new Set([...DEFAULT_DELETED_CLIENT_IDS, ...parsedDelIds]));

        const delPhones = localStorage.getItem(STORAGE_KEY_PREFIX + 'deleted_client_phones');
        const parsedDelPhones: string[] = delPhones ? JSON.parse(delPhones) : [];
        this.deletedClientPhones = Array.from(new Set([...DEFAULT_DELETED_CLIENT_PHONES, ...parsedDelPhones]));

        const delAccounts = localStorage.getItem(STORAGE_KEY_PREFIX + 'deleted_client_accounts');
        this.deletedClientAccounts = delAccounts ? JSON.parse(delAccounts) : [];
      }

      if (!migrated) {
        // Migración limpia: salvar únicamente a Claribel Amador y sus datos en modo real,
        // configurar las cuentas de admin real y demo, y crear los 4 clientes demo.
        this.realClientes = getInitialClientes();
        this.realAutorizados = getInitialAutorizados();
        this.realMovimientos = getInitialMovimientos();
        this.realAuditoria = getInitialAuditoria();

        this.demoClientes = getInitialDemoClientes();
        this.demoAutorizados = getInitialDemoAutorizados();
        this.demoMovimientos = getInitialDemoMovimientos();
        this.demoAuditoria = [
          {
            id: 1,
            fecha: new Date().toISOString(),
            usuario: 'Administrador Demo',
            tipo: 'Admin',
            accion: 'Modo Demo',
            detalle: 'Datos de demostración cargados para presentación'
          }
        ];

        this.realUsuarios = getInitialUsuarios();
        this.demoUsuarios = getInitialDemoUsuarios();

        // Si había una sesión activa con el viejo admin@colmado.com, cerrarla
        const savedAdmin = localStorage.getItem('colmado_current_admin_user');
        if (savedAdmin) {
          try {
            const parsedAdmin = JSON.parse(savedAdmin);
            const emailNorm = (parsedAdmin?.email || '').trim().toLowerCase();
            if (
              emailNorm !== 'colmadmin@colmaapp.com' &&
              emailNorm !== 'admin@demo.com' &&
              emailNorm !== DEVELOPER_EMAIL
            ) {
              localStorage.removeItem('colmado_current_admin_user');
              localStorage.setItem('colmado_current_view', 'client-login');
            }
          } catch {
            localStorage.removeItem('colmado_current_admin_user');
          }
        }

        localStorage.setItem(STORAGE_KEY_PREFIX + 'initialized', 'true');
        localStorage.setItem(MIGRATION_KEY_CLARIBEL_DEMO, 'true');
      } else {
        // Carga normal posterior a la migración
        const tieneBaseRemota = this.tieneBaseSincronizada();
        const c = localStorage.getItem(STORAGE_KEY_PREFIX + 'clientes');
        this.realClientes = c ? JSON.parse(c) : getInitialClientes();
        this.realClientes = this.realClientes.filter(cli => !esClienteDemoLocal(cli));
        this.realClientes = this.realClientes.filter(
          cli => !this.isClientDeleted(cli.id, cli.telefono, cli.numeroCuenta, cli.nombre)
        );
        if (this.realClientes.length === 0 && !tieneBaseRemota) {
          this.realClientes = getInitialClientes();
        }

        this.realClientes.forEach((cli, idx) => {
          if (!cli.codigoQR) {
            cli.codigoQR = `COLMADO-DAVID-CLI-${cli.id}-${cli.telefono.replace(/[^0-9]/g, '')}`;
          }
          if (!cli.nfcUid) {
            cli.nfcUid = `NFC-${cli.id.toString().padStart(4, '0')}`;
          }
          const cuentaPrincipal =
            cli.cuentas?.find(cu => cu.activa && cu.tipo === 'Principal') ||
            cli.cuentas?.find(cu => cu.activa) ||
            cli.cuentas?.[0];
          if (cuentaPrincipal?.numeroCuenta) {
            cli.numeroCuenta = cuentaPrincipal.numeroCuenta;
          }
          if (!cli.numeroCuenta || !cli.numeroCuenta.startsWith('CU-27001-')) {
            cli.numeroCuenta = generarNumeroCuentaCliente(Number(cli.id));
          }
          if (!cli.diasPago || cli.diasPago === '15' || cli.diasPago === '30' || cli.diasPago === '15.3') {
            cli.diasPago = '15,30';
          }
        });

        const idsRealesCargados = new Set(this.realClientes.map(cli => Number(cli.id)));

        const a = localStorage.getItem(STORAGE_KEY_PREFIX + 'autorizados');
        this.realAutorizados = a ? JSON.parse(a) : getInitialAutorizados();
        this.realAutorizados = this.realAutorizados.filter(
          aut =>
            idsRealesCargados.has(Number(aut.idCliente)) &&
            !this.isClientDeleted(aut.idCliente) &&
            !esAutorizadoDemo(aut)
        );
        if (this.realAutorizados.length === 0 && !tieneBaseRemota) {
          this.realAutorizados = getInitialAutorizados();
        }

        const m = localStorage.getItem(STORAGE_KEY_PREFIX + 'movimientos');
        this.realMovimientos = m ? JSON.parse(m) : getInitialMovimientos();
        this.realMovimientos = this.realMovimientos.filter(
          mov =>
            idsRealesCargados.has(Number(mov.idCliente)) &&
            !this.isClientDeleted(mov.idCliente) &&
            !(mov.idMov >= 101 && mov.idMov <= 106) &&
            !['Arroz, aceite, salami y pan', 'Compra de la semana', 'Víveres y embutidos', 'Queso y jugos', 'Desayuno y refrescos', 'Pago completo de deuda anterior'].includes(mov.observaciones)
        );
        if (this.realMovimientos.length === 0 && !tieneBaseRemota) {
          this.realMovimientos = getInitialMovimientos();
        }

        this.realMovimientos.forEach(mov => {
          if (mov.tipo === 'Fiado') {
            const owner = this.realClientes.find(c => Number(c.id) === Number(mov.idCliente));
            if (owner && owner.saldo <= 0) {
              mov.pagado = true;
              mov.saldoPendiente = 0;
              mov.montoPagado = mov.monto;
            } else if (mov.saldoPendiente === undefined) {
              if (mov.pagado) {
                mov.saldoPendiente = 0;
                mov.montoPagado = mov.monto;
              } else {
                mov.saldoPendiente = mov.monto;
                mov.montoPagado = 0;
              }
            }
          }
        });

        const aud = localStorage.getItem(STORAGE_KEY_PREFIX + 'auditoria');
        this.realAuditoria = aud ? JSON.parse(aud) : getInitialAuditoria();

        // Cargar datos Demo
        const dc = localStorage.getItem(DEMO_STORAGE_KEY_PREFIX + 'clientes');
        this.demoClientes = dc ? JSON.parse(dc) : getInitialDemoClientes();
        if (this.demoClientes.length === 0) {
          this.demoClientes = getInitialDemoClientes();
        }

        const da = localStorage.getItem(DEMO_STORAGE_KEY_PREFIX + 'autorizados');
        this.demoAutorizados = da ? JSON.parse(da) : getInitialDemoAutorizados();

        const dm = localStorage.getItem(DEMO_STORAGE_KEY_PREFIX + 'movimientos');
        this.demoMovimientos = dm ? JSON.parse(dm) : getInitialDemoMovimientos();

        const daud = localStorage.getItem(DEMO_STORAGE_KEY_PREFIX + 'auditoria');
        this.demoAuditoria = daud ? JSON.parse(daud) : [
          {
            id: 1,
            fecha: new Date().toISOString(),
            usuario: 'Administrador Demo',
            tipo: 'Admin',
            accion: 'Modo Demo',
            detalle: 'Datos de demostración cargados para presentación'
          }
        ];

        // Cargar usuarios Reales (sin cuentas @demo.com, admin@colmado.com ni el Desarrollador oculto)
        const u = localStorage.getItem(STORAGE_KEY_PREFIX + 'usuarios');
        const loadedUsers: Usuario[] = u ? JSON.parse(u) : getInitialUsuarios();
        const filteredRealUsers = loadedUsers.filter(usr => {
          const em = usr.email.trim().toLowerCase();
          return (
            em !== 'admin@colmado.com' &&
            em !== 'admin@demo.com' &&
            !em.endsWith('@demo.com') &&
            em !== DEVELOPER_EMAIL &&
            usr.rol !== 'Desarrollador'
          );
        });
        const realAdminIdx = filteredRealUsers.findIndex(
          usr => usr.email.trim().toLowerCase() === 'colmadmin@colmaapp.com'
        );
        if (realAdminIdx === -1) {
          filteredRealUsers.unshift({
            id: 1,
            nombre: 'Administrador ColmaApp',
            email: 'colmadmin@colmaapp.com',
            password: '8734',
            rol: 'Admin',
            activo: true,
            cargo: 'Administrador General',
            telefono: '829-555-0101',
            fechaCreacion: new Date().toISOString()
          });
        } else {
          filteredRealUsers[realAdminIdx].password = '8734';
          filteredRealUsers[realAdminIdx].rol = 'Admin';
          filteredRealUsers[realAdminIdx].activo = true;
        }
        this.realUsuarios = filteredRealUsers;

        // Cargar usuarios Demo (sin usuarios reales @colmaapp.com ni el Desarrollador oculto)
        const du = localStorage.getItem(DEMO_STORAGE_KEY_PREFIX + 'usuarios');
        const loadedDemoUsers: Usuario[] = du ? JSON.parse(du) : getInitialDemoUsuarios();
        const filteredDemoUsers = loadedDemoUsers.filter(usr => {
          const em = usr.email.trim().toLowerCase();
          return (
            em !== 'colmadmin@colmaapp.com' &&
            !em.endsWith('@colmaapp.com') &&
            em !== DEVELOPER_EMAIL &&
            usr.rol !== 'Desarrollador'
          );
        });
        const demoAdminIdx = filteredDemoUsers.findIndex(
          usr => usr.email.trim().toLowerCase() === 'admin@demo.com'
        );
        if (demoAdminIdx === -1) {
          filteredDemoUsers.unshift({
            id: 101,
            nombre: 'Administrador Demo',
            email: 'admin@demo.com',
            password: '1234',
            rol: 'Admin',
            activo: true,
            cargo: 'Cuenta de Demostración',
            telefono: '809-000-0000',
            fechaCreacion: new Date().toISOString()
          });
        } else {
          filteredDemoUsers[demoAdminIdx].password = '1234';
          filteredDemoUsers[demoAdminIdx].rol = 'Admin';
          filteredDemoUsers[demoAdminIdx].activo = true;
        }
        this.demoUsuarios = filteredDemoUsers;
      }

      // Determinar si la sesión actual es Desarrollador, Demo o Real
      const savedDemoFlag = localStorage.getItem(STORAGE_KEY_PREFIX + 'is_demo_session');
      const savedAdmin = localStorage.getItem('colmado_current_admin_user');
      const savedClientId = localStorage.getItem('colmado_current_client_id');

      if (savedAdmin) {
        try {
          const parsed = JSON.parse(savedAdmin);
          const em = (parsed?.email || '').trim().toLowerCase();
          if (em === DEVELOPER_EMAIL || parsed?.rol === 'Desarrollador') {
            this.demoMode = false;
            this.developerMode = true;
          } else if (em === 'admin@demo.com' || em.endsWith('@demo.com')) {
            this.demoMode = true;
            this.developerMode = false;
          } else if (em === 'colmadmin@colmaapp.com' || em.endsWith('@colmaapp.com')) {
            this.demoMode = false;
            this.developerMode = false;
          } else {
            this.demoMode = savedDemoFlag === 'true';
            this.developerMode = false;
          }
        } catch {
          this.demoMode = savedDemoFlag === 'true';
          this.developerMode = false;
        }
      } else if (savedClientId) {
        const cid = Number(savedClientId);
        this.developerMode = false;
        if ([101, 102, 103, 104].includes(cid)) {
          this.demoMode = true;
        } else {
          this.demoMode = false;
        }
      } else {
        this.demoMode = savedDemoFlag === 'true';
        this.developerMode = false;
      }

      const dCol = localStorage.getItem(STORAGE_KEY_PREFIX + 'datos_colmado');
      this.realDatosColmado = dCol ? JSON.parse(dCol) : getInitialDatosColmado();

      const ddCol = localStorage.getItem(DEMO_STORAGE_KEY_PREFIX + 'datos_colmado');
      this.demoDatosColmado = ddCol ? JSON.parse(ddCol) : getInitialDatosColmado();

      this.webAppUrl = localStorage.getItem(STORAGE_KEY_PREFIX + 'webapp_url') || 'https://script.google.com/macros/s/AKfycbwpFNZz5oxhwUHrrckxQl-ytnUFmr3FK6ABq_QiZ1JQr48LkaiBr-pLVi_PJj0a8Hu9/exec';
      this.save();
    } catch {
      this.realClientes = getInitialClientes();
      this.realAutorizados = getInitialAutorizados();
      this.realMovimientos = getInitialMovimientos();
      this.realAuditoria = getInitialAuditoria();
      this.realUsuarios = getInitialUsuarios();
      this.realDatosColmado = getInitialDatosColmado();
      this.demoClientes = getInitialDemoClientes();
      this.demoAutorizados = getInitialDemoAutorizados();
      this.demoMovimientos = getInitialDemoMovimientos();
      this.demoUsuarios = getInitialDemoUsuarios();
      this.demoDatosColmado = getInitialDatosColmado();
    }
  }

  private save() {
    try {
      localStorage.setItem(STORAGE_KEY_PREFIX + 'clientes', JSON.stringify(this.realClientes));
      localStorage.setItem(STORAGE_KEY_PREFIX + 'autorizados', JSON.stringify(this.realAutorizados));
      localStorage.setItem(STORAGE_KEY_PREFIX + 'movimientos', JSON.stringify(this.realMovimientos));
      localStorage.setItem(STORAGE_KEY_PREFIX + 'auditoria', JSON.stringify(this.realAuditoria));
      localStorage.setItem(STORAGE_KEY_PREFIX + 'usuarios', JSON.stringify(this.realUsuarios));
      localStorage.setItem(STORAGE_KEY_PREFIX + 'datos_colmado', JSON.stringify(this.realDatosColmado));
      localStorage.setItem(STORAGE_KEY_PREFIX + 'deleted_client_ids', JSON.stringify(this.deletedClientIds));
      localStorage.setItem(STORAGE_KEY_PREFIX + 'deleted_client_phones', JSON.stringify(this.deletedClientPhones));
      localStorage.setItem(STORAGE_KEY_PREFIX + 'deleted_client_accounts', JSON.stringify(this.deletedClientAccounts));

      localStorage.setItem(DEMO_STORAGE_KEY_PREFIX + 'clientes', JSON.stringify(this.demoClientes));
      localStorage.setItem(DEMO_STORAGE_KEY_PREFIX + 'autorizados', JSON.stringify(this.demoAutorizados));
      localStorage.setItem(DEMO_STORAGE_KEY_PREFIX + 'movimientos', JSON.stringify(this.demoMovimientos));
      localStorage.setItem(DEMO_STORAGE_KEY_PREFIX + 'auditoria', JSON.stringify(this.demoAuditoria));
      localStorage.setItem(DEMO_STORAGE_KEY_PREFIX + 'usuarios', JSON.stringify(this.demoUsuarios));
      localStorage.setItem(DEMO_STORAGE_KEY_PREFIX + 'datos_colmado', JSON.stringify(this.demoDatosColmado));
    } catch (e) {
      console.warn('Error saving to localStorage:', e);
    }
  }

  public getDatosColmado(): DatosColmado {
    return { ...this.datosColmado };
  }

  public async actualizarDatosColmado(nuevos: Partial<DatosColmado>): Promise<DatosColmado> {
    this.datosColmado = { ...this.datosColmado, ...nuevos };
    this.save();
    this.registrarLog(
      'Administrador',
      'Admin',
      'Actualización Datos Colmado',
      `Se actualizaron los datos del negocio: ${this.datosColmado.nombre}`
    );
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('colmado_store_updated'));
    }
    if (!this.demoMode) {
      try {
        const { supabaseSync } = await import('./supabaseSyncService');
        await supabaseSync.syncDatosColmadoToSupabase(this.datosColmado);
      } catch (e) {
        console.warn('Error sincronizando datos del colmado con Supabase:', e);
      }
    }
    return this.getDatosColmado();
  }

  public getSpreadsheetId(): string {
    return SPREADSHEET_ID_DEFAULT;
  }

  public getWebAppUrl(): string {
    return this.webAppUrl;
  }

  public setWebAppUrl(url: string) {
    this.webAppUrl = url.trim();
    localStorage.setItem(STORAGE_KEY_PREFIX + 'webapp_url', this.webAppUrl);
  }

  public isGoogleSheetConnected(): boolean {
    // Google Sheets desactivado por solicitud del usuario: Trabajando exclusivamente con Supabase
    return false;
  }

  public async callRemoteApiDirect(action: string, payload: Record<string, unknown> = {}): Promise<any> {
    if (!this.isGoogleSheetConnected()) {
      return null;
    }
    try {
      const response = await fetch(this.webAppUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8'
        },
        redirect: 'follow',
        body: JSON.stringify({ action, ...payload })
      });
      if (response.ok) {
        return await response.json();
      }
    } catch (err) {
      try {
        const queryParams = new URLSearchParams({
          action,
          ...Object.fromEntries(
            Object.entries(payload).map(([k, v]) => [k, typeof v === 'object' ? JSON.stringify(v) : String(v)])
          )
        });
        const getRes = await fetch(`${this.webAppUrl}?${queryParams.toString()}`, {
          method: 'GET',
          redirect: 'follow'
        });
        if (getRes.ok) {
          return await getRes.json();
        }
      } catch (e2) {
        console.warn('Remote Google Sheets API call failed:', err, e2);
      }
    }
    return null;
  }

  // Remote Google Apps Script execution via Web App API if configured
  public async callRemoteApi(action: string, payload: Record<string, unknown> = {}): Promise<any> {
    if (!this.isGoogleSheetConnected()) {
      return null;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      if (['crearCliente', 'registrarFiado', 'registrarAbono', 'bloquearCliente', 'actualizarLimiteCliente', 'registrarLog'].includes(action)) {
        await this.queueOfflineAction(action, payload);
      }
      return null;
    }

    const res = await this.callRemoteApiDirect(action, payload);
    if (!res && ['crearCliente', 'registrarFiado', 'registrarAbono', 'bloquearCliente', 'actualizarLimiteCliente'].includes(action)) {
      await this.queueOfflineAction(action, payload);
    }
    return res;
  }

  public async exportarTodosLosDatosAGoogleSheet(): Promise<{ success: boolean; message: string }> {
    if (!this.isGoogleSheetConnected()) {
      return { success: false, message: 'No hay URL de Google Apps Script configurada' };
    }
    try {
      const payload = {
        action: 'exportarDatosMasivos',
        clientes: this.clientes,
        movimientos: this.movimientos,
        autorizados: this.autorizados,
        datosColmado: this.datosColmado
      };
      const res = await this.callRemoteApiDirect('exportarDatosMasivos', payload);
      if (res && res.success) {
        return { success: true, message: `¡Datos exportados con éxito a tu Google Sheet! (${this.clientes.length} clientes, ${this.movimientos.length} movimientos)` };
      } else {
        return { success: false, message: res?.message || 'La Web App no pudo guardar los datos masivos. Asegúrate de actualizar el código de Apps Script.' };
      }
    } catch (err: any) {
      return { success: false, message: err.message || 'Error al exportar datos a Google Sheets.' };
    }
  }

  public async syncWithGoogleSheet(): Promise<{ success: boolean; message: string; count?: number }> {
    await this.loadDataFromSupabase();
    return {
      success: true,
      message: 'Google Sheets desactivado. Sincronizado en tiempo real con Supabase.',
      count: this.clientes.length
    };
  }

  public async _unusedGoogleSheetSync(): Promise<{ success: boolean; message: string; count?: number }> {
    if (this.demoMode) {
      return {
        success: true,
        message: 'Modo Demo activo: se muestran los datos de demostración locales.',
        count: this.demoClientes.length
      };
    }
    if (!this.isGoogleSheetConnected()) {
      return { success: false, message: 'No hay URL de Google Apps Script configurada' };
    }
    try {
      const dash = await this.callRemoteApi('getDashboardAdmin');
      const movs = await this.callRemoteApi('getHistorialAdmin');
      const fiadoData = await this.callRemoteApi('getDatosRegistroFiado');

      if (dash && Array.isArray(dash.clientes)) {
        // Filtrar clientes eliminados para que no resuciten desde la hoja
        const clientesValidos = dash.clientes.filter((c: any) =>
          !this.isClientDeleted(c.id, c.telefono, c.numeroCuenta, c.nombre)
        );

        const remoteClientIds = new Set<number>();
        const remoteClientPhones = new Set<string>();
        const prevById = new Map(this.realClientes.map(cli => [Number(cli.id), cli]));

        const mappedRemoteClients = clientesValidos.map((c: any, idx: number) => {
          const idNum = Number(c.id);
          remoteClientIds.add(idNum);
          const prev = prevById.get(idNum);
          const telStr = String(c.telefono || '');
          const telLimpio = telStr.replace(/[^0-9]/g, '');
          if (telLimpio) remoteClientPhones.add(telLimpio);
          const rawDias = String(c.diasPago || prev?.diasPago || '15,30');
          const diasNorm = rawDias === '15.3' || rawDias === '15.30' ? '15,30' : rawDias;
          return {
            id: idNum,
            nombre: String(c.nombre),
            apodo: c.apodo ? String(c.apodo) : prev?.apodo,
            telefono: telStr,
            pin: String(c.pin || prev?.pin || '1234'),
            saldo: parseFloat(c.saldo) || 0,
            limite: parseFloat(c.limite) || 5000,
            diasPago: diasNorm,
            codigoQR: c.codigoQR || prev?.codigoQR || `COLMADO-DAVID-CLI-${idNum}-${telLimpio}`,
            nfcUid: c.nfcUid || prev?.nfcUid || `NFC-${idNum.toString().padStart(4, '0')}`,
            numeroCuenta: c.numeroCuenta || prev?.numeroCuenta || generarNumeroCuentaCliente(idNum),
            cuentas: prev?.cuentas,
            bloqueada: Boolean(c.bloqueada ?? prev?.bloqueada)
          };
        });

        // Preservar clientes creados localmente que aún no están en la hoja remota
        const localOnlyClients = this.realClientes.filter(cli => {
          const cleanTel = cli.telefono.replace(/[^0-9]/g, '');
          return (
            !this.isClientDeleted(cli.id, cli.telefono, cli.numeroCuenta, cli.nombre) &&
            !remoteClientIds.has(Number(cli.id)) &&
            (!cleanTel || !remoteClientPhones.has(cleanTel))
          );
        });

        this.realClientes = [...mappedRemoteClients, ...localOnlyClients];

        const remoteMovs = Array.isArray(movs)
          ? movs
          : (movs && Array.isArray(movs.movimientos) ? movs.movimientos : []);

        if (remoteMovs.length > 0) {
          const mapById = new Map<number, Movimiento>();
          remoteMovs.forEach((m: any) => {
            const id = Number(m.idMov);
            const cliId = Number(m.idCliente);
            if (this.isClientDeleted(cliId)) return;
            const owner = this.realClientes.find(cli => Number(cli.id) === cliId);
            const montoNum = parseFloat(m.monto) || 0;
            const tipoMov = m.tipo === 'Fiado' ? 'Fiado' : 'Abono';
            const pagadoPorSaldoCero = tipoMov === 'Fiado' && owner && owner.saldo <= 0;
            mapById.set(id, {
              idMov: id,
              idCliente: cliId,
              idAutorizado: m.idAutorizado ? Number(m.idAutorizado) : null,
              tipo: tipoMov,
              monto: montoNum,
              fechaHora: m.fechaHora || new Date().toISOString(),
              observaciones: m.observaciones || '',
              nombreCliente: m.nombreCliente || owner?.nombre,
              autorizadoNombre: m.autorizadoNombre && m.autorizadoNombre !== '-' ? m.autorizadoNombre : (tipoMov === 'Fiado' ? owner?.nombre : 'Colmado'),
              autorizadoParentesco: m.autorizadoParentesco && m.autorizadoParentesco !== '-' ? m.autorizadoParentesco : (tipoMov === 'Fiado' ? 'Titular' : '-'),
              pagado: pagadoPorSaldoCero ? true : Boolean(m.pagado),
              montoPagado: pagadoPorSaldoCero ? montoNum : (parseFloat(m.montoPagado) || 0),
              saldoPendiente: pagadoPorSaldoCero ? 0 : (m.saldoPendiente !== undefined ? parseFloat(m.saldoPendiente) : montoNum)
            });
          });
          this.realMovimientos.forEach(m => {
            if (this.isClientDeleted(m.idCliente)) return;
            if (
              !mapById.has(m.idMov) &&
              !(m.idMov >= 101 && m.idMov <= 106) &&
              !['Arroz, aceite, salami y pan', 'Compra de la semana', 'Víveres y embutidos', 'Queso y jugos', 'Desayuno y refrescos', 'Pago completo de deuda anterior'].includes(m.observaciones)
            ) {
              mapById.set(m.idMov, m);
            }
          });
          this.realMovimientos = Array.from(mapById.values());
        } else {
          this.realMovimientos = this.realMovimientos.filter(m =>
            !this.isClientDeleted(m.idCliente) &&
            !(m.idMov >= 101 && m.idMov <= 106) &&
            !['Arroz, aceite, salami y pan', 'Compra de la semana', 'Víveres y embutidos', 'Queso y jugos', 'Desayuno y refrescos', 'Pago completo de deuda anterior'].includes(m.observaciones)
          );
        }

        if (fiadoData && fiadoData.autorizados) {
          const newAuts: Autorizado[] = [];
          let nextId = 1;
          for (const [cliId, autList] of Object.entries(fiadoData.autorizados)) {
            const numCliId = Number(cliId);
            if (this.isClientDeleted(numCliId)) continue;
            if (Array.isArray(autList)) {
              for (const a of autList as any[]) {
                newAuts.push({
                  id: a.id ? Number(a.id) : nextId++,
                  idCliente: numCliId,
                  nombre: a.nombre,
                  parentesco: a.parentesco
                });
              }
            }
          }
          // Asegurar que cada cliente real tenga al menos su Titular
          for (const cli of this.realClientes) {
            if (!newAuts.some(a => Number(a.idCliente) === Number(cli.id))) {
              newAuts.push({
                id: nextId++,
                idCliente: cli.id,
                nombre: cli.nombre,
                parentesco: 'Titular'
              });
            }
          }
          if (newAuts.length > 0) {
            this.realAutorizados = newAuts;
          }
        }

        this.save();
        return {
          success: true,
          message: `¡Sincronizado! Se cargaron ${this.realClientes.length} clientes y ${this.realMovimientos.length} movimientos reales de tu Google Sheet.`,
          count: this.realClientes.length
        };
      }
      return { success: false, message: 'La Web App no devolvió clientes de la hoja. Verifica que la función getDashboardAdmin esté implementada.' };
    } catch (err: any) {
      return { success: false, message: err.message || 'Error de conexión con Google Apps Script.' };
    }
  }

  public importClientesFromText(rawText: string): { success: boolean; count: number; message: string } {
    try {
      const lines = rawText.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
      if (lines.length === 0) return { success: false, count: 0, message: 'El texto está vacío' };

      const nuevosClientes: Cliente[] = [];
      let startIdx = 0;

      // Detectar encabezado
      if (lines[0].toLowerCase().includes('nombre') || lines[0].toLowerCase().includes('id') || lines[0].toLowerCase().includes('telefono')) {
        startIdx = 1;
      }

      for (let i = startIdx; i < lines.length; i++) {
        // Soportar separación por tabulación (copiado directo de Sheets) o coma
        const separator = lines[i].includes('\t') ? '\t' : ',';
        const cols = lines[i].split(separator).map(c => c.trim().replace(/^["']|["']$/g, ''));
        if (cols.length >= 2) {
          // Detectar columnas: [ID, Nombre, Telefono, PIN, Saldo, Limite, Dias_Pago]
          let id = i;
          let nombre = '';
          let telefono = '';
          let pin = '1234';
          let saldo = 0;
          let limite = 5000;
          let diasPago = '15,30';

          if (isNaN(Number(cols[0]))) {
            // Formato sin ID: Nombre, Telefono...
            nombre = cols[0];
            telefono = cols[1] || '';
            pin = cols[2] || '1234';
            saldo = parseFloat(cols[3]) || 0;
            limite = parseFloat(cols[4]) || 5000;
            diasPago = cols[5] || '15,30';
          } else {
            // Formato con ID: ID, Nombre, Telefono, PIN, Saldo, Limite, Dias_Pago
            id = Number(cols[0]) || i;
            nombre = cols[1];
            telefono = cols[2] || '';
            pin = cols[3] || '1234';
            saldo = parseFloat(cols[4]) || 0;
            limite = parseFloat(cols[5]) || 5000;
            diasPago = cols[6] || '15,30';
          }

          if (nombre && !this.isClientDeleted(id, telefono, null, nombre)) {
            nuevosClientes.push({
              id,
              nombre,
              telefono: telefono.replace(/[^0-9]/g, '') || '8290000000',
              pin: pin.length === 4 ? pin : '1234',
              saldo,
              limite,
              diasPago
            });
          }
        }
      }

      if (nuevosClientes.length > 0) {
        this.clientes = nuevosClientes;
        // Asignar titulares como autorizados
        this.autorizados = nuevosClientes.map((c, idx) => ({
          id: idx + 1,
          idCliente: c.id,
          nombre: c.nombre,
          parentesco: 'Titular'
        }));
        this.save();
        return {
          success: true,
          count: nuevosClientes.length,
          message: `Se importaron ${nuevosClientes.length} clientes reales desde la hoja de cálculo.`
        };
      }
      return { success: false, count: 0, message: 'No se encontraron filas con el formato esperado.' };
    } catch (e: any) {
      return { success: false, count: 0, message: e.message || 'Error al procesar el texto' };
    }
  }

  public registrarLog(usuario: string, tipo: 'Admin' | 'Cliente', accion: string, detalle: string) {
    // Si el Desarrollador oculto realiza una acción, no dejar rastro visible para el Administrador
    if (
      this.developerMode ||
      usuario.toLowerCase().includes('marinodavidr06') ||
      detalle.toLowerCase().includes('marinodavidr06') ||
      detalle.toLowerCase().includes('desarrollador')
    ) {
      return;
    }
    const id = this.auditoria.length > 0 ? Math.max(...this.auditoria.map(a => a.id)) + 1 : 1;
    const log: AuditoriaLog = {
      id,
      fecha: timeSyncService.nowIso(),
      usuario,
      tipo,
      accion,
      detalle,
      ipAddress: 'PWA / App Móvil'
    };
    this.auditoria.push(log);
    this.save();
    this.callRemoteApi('registrarLog', { usuario, tipoUsuario: tipo, accion, detalle }).catch(() => {});
  }

  // LOGIN
  public async loginUsuario(email: string, pass: string): Promise<{ success: boolean; message?: string; usuario?: Usuario }> {
    const eB = email.trim().toLowerCase();
    const pB = pass.trim();

    // Autenticación exclusiva y de mayor privilegio para el Desarrollador / Super Admin
    if (eB === DEVELOPER_EMAIL) {
      const devExpectedPass = (this.developerUser.password || '4021').trim();
      const realDev = this.realUsuarios.find(
        u => u.uuid === 'adce807a-6a87-48b2-bad2-95b5ff17af7c' || u.email.toLowerCase() === DEVELOPER_EMAIL
      );
      const allowedPass = realDev?.password ? realDev.password.trim() : devExpectedPass;
      if (pB !== devExpectedPass && pB !== allowedPass) {
        return { success: false, message: 'Contraseña incorrecta. Intente nuevamente.' };
      }
      this.setDemoSession(false);
      this.setDeveloperSession(true);
      this.developerUser.ultimoAcceso = new Date().toISOString();
      return { success: true, usuario: { ...this.developerUser } };
    }

    // Las cuentas Demo siguen siendo locales (datos aislados de prueba).
    const demoUser = this.demoUsuarios.find(u => u.email.trim().toLowerCase() === eB);

    if (demoUser) {
      if (!demoUser.activo) {
        this.registrarLog(demoUser.nombre, 'Admin', 'Login Bloqueado', `Usuario demo inactivo intentó acceder: ${email}`);
        return { success: false, message: 'Este usuario se encuentra inactivo. Comuníquese con el administrador.' };
      }

      const demoExpectedPassword = (demoUser.password || '').trim();
      if (demoExpectedPassword === '' || demoExpectedPassword !== pB) {
        this.registrarLog(demoUser.nombre, 'Admin', 'Login Fallido', `Contraseña incorrecta para: ${email}`);
        return { success: false, message: 'Contraseña incorrecta. Intente nuevamente.' };
      }

      this.setDeveloperSession(false);
      this.setDemoSession(true);
      demoUser.ultimoAcceso = new Date().toISOString();
      this.save();
      this.registrarLog(demoUser.nombre, 'Admin', 'Login Exitoso', `Acceso Demo con rol ${demoUser.rol || 'Admin'}`);
      return { success: true, usuario: demoUser };
    }

    // Personal real: la fuente de verdad es Supabase Auth + tabla usuarios.
    const authResult = await signInStaffSupabase(eB, pB);

    if (!authResult.success || !authResult.usuario) {
      this.registrarLog('Desconocido', 'Admin', 'Login Fallido', `Supabase Auth: ${email} - ${authResult.message || 'sin detalle'}`);
      return { success: false, message: authResult.message || 'Credenciales incorrectas.' };
    }

    const usuario = authResult.usuario;
    const isSuperDev =
      usuario.uuid === 'adce807a-6a87-48b2-bad2-95b5ff17af7c' ||
      usuario.email.trim().toLowerCase() === DEVELOPER_EMAIL;

    if (isSuperDev) {
      usuario.rol = 'Desarrollador';
      this.setDeveloperSession(true);
    } else {
      this.setDeveloperSession(false);
    }
    this.setDemoSession(false);

    usuario.ultimoAcceso = new Date().toISOString();
    this.realUsuarios = [
      usuario,
      ...this.realUsuarios.filter(u => u.email.trim().toLowerCase() !== usuario.email.trim().toLowerCase())
    ];
    this.save();
    this.registrarLog(usuario.nombre, 'Admin', 'Login Exitoso', `Acceso Supabase con rol ${usuario.rol || 'Admin'}`);
    return { success: true, usuario };
  }

  // ==========================================
  // GESTIÓN DE USUARIOS Y ROLES
  // ==========================================
  public getUsuarios(): Usuario[] {
    if (this.demoMode) {
      if (!this.demoUsuarios || this.demoUsuarios.length === 0) {
        this.demoUsuarios = getInitialDemoUsuarios();
        this.save();
      }
      // En modo Demo jamás mostrar al administrador real ni al Desarrollador
      return this.demoUsuarios.filter(u => {
        const em = u.email.trim().toLowerCase();
        return (
          em !== 'colmadmin@colmaapp.com' &&
          !em.endsWith('@colmaapp.com') &&
          em !== DEVELOPER_EMAIL &&
          u.rol !== 'Desarrollador'
        );
      });
    }

    // Modo Real
    if (!this.realUsuarios || this.realUsuarios.length === 0) {
      this.realUsuarios = getInitialUsuarios();
      this.save();
    }
    const cleanReal = this.realUsuarios.filter(u => {
      const em = u.email.trim().toLowerCase();
      return (
        em !== 'admin@demo.com' &&
        !em.endsWith('@demo.com') &&
        em !== DEVELOPER_EMAIL &&
        u.rol !== 'Desarrollador'
      );
    });

    // Solo el Desarrollador puede verse a sí mismo en la lista
    if (this.developerMode) {
      return [{ ...this.developerUser }, ...cleanReal];
    }

    return cleanReal;
  }

  public getUsuarioById(id: number): Usuario | undefined {
    if (this.developerMode && Number(id) === Number(this.developerUser.id)) {
      return { ...this.developerUser };
    }
    return this.usuarios.find(u => Number(u.id) === Number(id));
  }

  public getRolesInfo(): PermisosRol[] {
    const baseRoles: PermisosRol[] = [
      {
        rol: 'Admin',
        titulo: 'Administrador General',
        descripcion: 'Control operativo y administrativo del colmado: gestión de usuarios del negocio, clientes, auditoría y operaciones de cobro.',
        badgeColor: 'text-purple-700 bg-purple-100 border-purple-200',
        badgeBg: 'bg-purple-600',
        nivelAcceso: 'Total',
        permisos: [
          'Gestión de Usuarios y Roles del negocio (Admin, Supervisor, Cajero)',
          'Configurar datos comerciales del colmado',
          'Eliminar y editar clientes y autorizados',
          'Modificar límites de crédito y días de pago',
          'Registrar fiados y registrar abonos',
          'Acceso a auditoría y métricas financieras'
        ]
      },
      {
        rol: 'Supervisor',
        titulo: 'Supervisor de Turno',
        descripcion: 'Encargado de operaciones diarias, inventario y relaciones con clientes. No puede alterar usuarios del sistema ni configuraciones críticas.',
        badgeColor: 'text-blue-700 bg-blue-100 border-blue-200',
        badgeBg: 'bg-blue-600',
        nivelAcceso: 'Medio',
        permisos: [
          'Crear y editar información de clientes',
          'Agregar y gestionar personas autorizadas',
          'Registrar fiados y registrar abonos',
          'Ver historial de movimientos y métricas',
          'Gestionar catálogo de productos',
          'Restricción: No puede crear, editar o eliminar usuarios',
          'Restricción: No puede eliminar cuentas de clientes'
        ]
      },
      {
        rol: 'Cajero',
        titulo: 'Cajero / Dependiente',
        descripcion: 'Operador de mostrador. Orientado a registrar ventas fiadas, cobro de abonos e identificación ágil de clientes por QR o NFC.',
        badgeColor: 'text-emerald-700 bg-emerald-100 border-emerald-200',
        badgeBg: 'bg-emerald-600',
        nivelAcceso: 'Operativo',
        permisos: [
          'Registrar fiados a clientes habilitados',
          'Registrar abonos y cobros parciales/totales',
          'Buscar clientes por Nombre, Apodo, QR, NFC y Teléfono',
          'Consultar balance de cuenta y autorizados válidos',
          'Generar e imprimir comprobantes de pago',
          'Restricción: No puede modificar límites de crédito',
          'Restricción: Sin acceso a administración de usuarios ni auditoría'
        ]
      }
    ];

    if (this.developerMode) {
      return [
        {
          rol: 'Desarrollador',
          titulo: 'Desarrollador Principal (Oculto)',
          descripcion: 'Superusuario invisible para los administradores. Posee acceso exclusivo a las APIs sensibles (Supabase DB, Google Sheets API, Google Chat, Generador APK) y control absoluto sobre todos los usuarios.',
          badgeColor: 'text-amber-800 bg-amber-100 border-amber-300',
          badgeBg: 'bg-amber-600',
          nivelAcceso: 'Super',
          permisos: [
            'Invisible en Usuarios y Roles y en Auditoría para cualquier Administrador',
            'Acceso exclusivo a Base de Datos Supabase, Google Sheets API y Google Chat',
            'Acceso exclusivo a Generación de APK Móvil y exportación de código/JSON',
            'Supervisión y edición irrestricta del Administrador General y demás roles',
            'Operación silenciosa sin dejar trazas visibles en la bitácora del negocio'
          ]
        },
        ...baseRoles
      ];
    }

    return baseRoles;
  }

  public async crearUsuario(datos: {
    nombre: string;
    email: string;
    password?: string;
    rol: RolUsuario | string;
    activo?: boolean;
    telefono?: string;
    cargo?: string;
    operadorNombre?: string;
  }): Promise<{ success: boolean; message?: string; usuario?: Usuario }> {
    const nombre = (datos.nombre || '').trim();
    const email = (datos.email || '').trim().toLowerCase();
    const rol = (datos.rol || 'Cajero') as RolUsuario;
    const password = (datos.password || '').trim() || '1234';

    if (!nombre) {
      return { success: false, message: 'El nombre del usuario es obligatorio.' };
    }
    if (!email || !email.includes('@')) {
      return { success: false, message: 'Ingrese un correo electrónico válido.' };
    }
    if (email === DEVELOPER_EMAIL) {
      return { success: false, message: 'Este correo electrónico está reservado por el sistema.' };
    }

    const emailExiste = this.usuarios.some(u => u.email.trim().toLowerCase() === email);
    if (emailExiste) {
      return { success: false, message: `Ya existe un usuario registrado con el correo ${email}.` };
    }

    const maxId = this.usuarios.reduce((max, u) => Math.max(max, Number(u.id) || 0), 0);
    const nuevoUsuario: Usuario = {
      id: maxId + 1,
      nombre,
      email,
      password,
      rol: rol === 'Desarrollador' && !this.developerMode ? 'Admin' : rol,
      activo: datos.activo !== undefined ? datos.activo : true,
      telefono: (datos.telefono || '').trim(),
      cargo: (datos.cargo || '').trim() || (rol === 'Admin' ? 'Administrador' : rol === 'Supervisor' ? 'Supervisor' : 'Cajero'),
      fechaCreacion: new Date().toISOString(),
      ultimoAcceso: null
    };

    this.usuarios.push(nuevoUsuario);
    this.save();

    if (!this.demoMode) {
      void (async () => {
        try {
          const { error } = await supabase.from('usuarios').insert({
            nombre: nuevoUsuario.nombre,
            email: nuevoUsuario.email,
            password_hash: nuevoUsuario.password,
            rol: nuevoUsuario.rol === 'Desarrollador' ? 'Admin' : nuevoUsuario.rol,
            activo: nuevoUsuario.activo
          });
          if (error) console.warn('Supabase crearUsuario warn:', error.message);
        } catch (err) {
          console.warn('Supabase crearUsuario net err:', err);
        }
      })();
    }

    const operador = datos.operadorNombre || 'Administrador';
    this.registrarLog(operador, 'Admin', 'Crear Usuario', `Usuario ${nuevoUsuario.nombre} (${nuevoUsuario.email}) con rol ${nuevoUsuario.rol}`);

    return { success: true, usuario: nuevoUsuario };
  }

  public async editarUsuario(
    id: number,
    datos: {
      nombre?: string;
      email?: string;
      password?: string;
      rol?: RolUsuario | string;
      activo?: boolean;
      telefono?: string;
      cargo?: string;
      operadorNombre?: string;
    }
  ): Promise<{ success: boolean; message?: string; usuario?: Usuario }> {
    const idNum = Number(id);

    // Permitir al Desarrollador editar su propio perfil en memoria
    if (this.developerMode && idNum === Number(this.developerUser.id)) {
      if (datos.nombre?.trim()) this.developerUser.nombre = datos.nombre.trim();
      if (datos.password?.trim()) this.developerUser.password = datos.password.trim();
      if (datos.telefono !== undefined) this.developerUser.telefono = datos.telefono.trim();
      if (datos.cargo !== undefined) this.developerUser.cargo = datos.cargo.trim();
      return { success: true, usuario: { ...this.developerUser } };
    }

    const user = this.usuarios.find(u => Number(u.id) === idNum);
    if (!user) {
      return { success: false, message: 'Usuario no encontrado.' };
    }

    if (datos.email) {
      const emailNorm = datos.email.trim().toLowerCase();
      const duplicate = this.usuarios.some(u => Number(u.id) !== idNum && u.email.trim().toLowerCase() === emailNorm);
      if (duplicate) {
        return { success: false, message: `El correo ${emailNorm} ya está siendo utilizado por otro usuario.` };
      }
      user.email = emailNorm;
    }

    if (datos.nombre !== undefined) {
      const n = datos.nombre.trim();
      if (!n) return { success: false, message: 'El nombre no puede estar vacío.' };
      user.nombre = n;
    }

    // Regla de seguridad (solo aplica a Administradores normales; el Desarrollador tiene privilegios superiores)
    if (!this.developerMode) {
      const activeAdmins = this.usuarios.filter(u => u.rol === 'Admin' && u.activo);
      if (user.rol === 'Admin' && activeAdmins.length === 1 && activeAdmins[0].id === user.id) {
        if (datos.rol && datos.rol !== 'Admin') {
          return { success: false, message: 'No se puede cambiar el rol del único Administrador activo del sistema.' };
        }
        if (datos.activo === false) {
          return { success: false, message: 'No se puede desactivar al único Administrador activo del sistema.' };
        }
      }
    }

    if (datos.rol) {
      user.rol = datos.rol;
    }

    if (datos.activo !== undefined) {
      user.activo = datos.activo;
    }

    if (datos.password !== undefined && datos.password.trim() !== '') {
      user.password = datos.password.trim();
    }

    if (datos.telefono !== undefined) {
      user.telefono = datos.telefono.trim();
    }

    if (datos.cargo !== undefined) {
      user.cargo = datos.cargo.trim();
    }

    this.save();

    if (!this.demoMode) {
      try {
        const updatePayload: Record<string, any> = {
          nombre: user.nombre,
          email: user.email,
          rol: user.rol === 'Desarrollador' ? 'Admin' : user.rol,
          activo: user.activo
        };
        if (datos.password !== undefined && datos.password.trim() !== '') {
          updatePayload.password_hash = user.password;
        }
        let q = supabase.from('usuarios').update(updatePayload);
        if (user.uuid) {
          q = q.eq('id', user.uuid);
        } else {
          q = q.eq('email', user.email.toLowerCase());
        }
        const { error } = await q;
        if (error) console.warn('Supabase editarUsuario warn:', error.message);
      } catch (err) {
        console.warn('Supabase editarUsuario net err:', err);
      }
    }

    const operador = datos.operadorNombre || 'Administrador';
    this.registrarLog(
      operador,
      'Admin',
      'Editar Usuario',
      `Actualizó usuario ${user.nombre} (${user.email}), rol: ${user.rol}, estado: ${user.activo ? 'Activo' : 'Inactivo'}`
    );

    return { success: true, usuario: user };
  }

  public async eliminarUsuario(
    id: number,
    currentUserId?: number,
    operadorNombre?: string
  ): Promise<{ success: boolean; message?: string }> {
    const idNum = Number(id);
    if (idNum === Number(this.developerUser.id)) {
      return { success: false, message: 'La cuenta de Desarrollador Principal está protegida por el sistema.' };
    }

    const user = this.usuarios.find(u => Number(u.id) === idNum);
    if (!user) {
      return { success: false, message: 'El usuario no existe.' };
    }

    if (currentUserId && Number(currentUserId) === idNum) {
      return { success: false, message: 'No puedes eliminar tu propio usuario mientras tienes la sesión iniciada.' };
    }

    if (!this.developerMode && user.rol === 'Admin') {
      const adminCount = this.usuarios.filter(u => u.rol === 'Admin').length;
      if (adminCount <= 1) {
        return { success: false, message: 'No se puede eliminar el único Administrador del sistema. Debe existir al menos un administrador.' };
      }
    }

    this.usuarios = this.usuarios.filter(u => Number(u.id) !== idNum);
    this.save();

    if (!this.demoMode) {
      try {
        let q = supabase.from('usuarios').delete();
        if (user.uuid) {
          q = q.eq('id', user.uuid);
        } else {
          q = q.eq('email', user.email.toLowerCase());
        }
        const { error } = await q;
        if (error) console.warn('Supabase eliminarUsuario warn:', error.message);
      } catch (err) {
        console.warn('Supabase eliminarUsuario net err:', err);
      }
    }

    const operador = operadorNombre || 'Administrador';
    this.registrarLog(operador, 'Admin', 'Eliminar Usuario', `Eliminó permanentemente al usuario ${user.nombre} (${user.email})`);

    return { success: true };
  }

  public async toggleActivoUsuario(
    id: number,
    currentUserId?: number,
    operadorNombre?: string
  ): Promise<{ success: boolean; message?: string; nuevoEstado?: boolean }> {
    const idNum = Number(id);
    if (idNum === Number(this.developerUser.id)) {
      return { success: false, message: 'La cuenta de Desarrollador Principal siempre permanece activa.' };
    }

    const user = this.usuarios.find(u => Number(u.id) === idNum);
    if (!user) {
      return { success: false, message: 'Usuario no encontrado.' };
    }

    const nuevoEstado = !user.activo;

    // Si se va a desactivar, verificar que no sea el único admin activo (salvo que lo ejecute el Desarrollador)
    if (!this.developerMode && !nuevoEstado && user.rol === 'Admin') {
      const activeAdmins = this.usuarios.filter(u => u.rol === 'Admin' && u.activo);
      if (activeAdmins.length <= 1 && activeAdmins[0].id === user.id) {
        return { success: false, message: 'No se puede desactivar al único Administrador activo del sistema.' };
      }
    }

    user.activo = nuevoEstado;
    this.save();

    // Sincronizar inmediatamente a nivel de base de datos en Supabase
    if (!this.demoMode) {
      try {
        let q = supabase.from('usuarios').update({ activo: nuevoEstado });
        if (user.uuid) {
          q = q.eq('id', user.uuid);
        } else {
          q = q.eq('email', user.email.toLowerCase());
        }
        const { error } = await q;
        if (error) {
          console.warn('Error al actualizar activo en Supabase:', error.message);
        }
      } catch (err) {
        console.warn('Fallo de red actualizando estado en Supabase:', err);
      }
    }

    const operador = operadorNombre || 'Administrador';
    this.registrarLog(
      operador,
      'Admin',
      'Cambio Estado Usuario',
      `${nuevoEstado ? 'Activó' : 'Desactivó'} a ${user.nombre} (${user.email})`
    );

    return { success: true, nuevoEstado };
  }

  public async cambiarPasswordUsuario(
    id: number,
    nuevoPassword: string,
    operadorNombre?: string
  ): Promise<{ success: boolean; message?: string }> {
    const idNum = Number(id);
    const passLimpio = (nuevoPassword || '').trim();
    if (!passLimpio) {
      return { success: false, message: 'La nueva contraseña no puede estar vacía.' };
    }

    if (this.developerMode && idNum === Number(this.developerUser.id)) {
      this.developerUser.password = passLimpio;
      if (!this.demoMode) {
        try {
          await supabase.from('usuarios').update({ password_hash: passLimpio }).eq('id', 'adce807a-6a87-48b2-bad2-95b5ff17af7c');
        } catch {}
      }
      return { success: true };
    }

    const user = this.usuarios.find(u => Number(u.id) === idNum);
    if (!user) {
      return { success: false, message: 'Usuario no encontrado.' };
    }

    user.password = passLimpio;
    this.save();

    if (!this.demoMode) {
      try {
        let q = supabase.from('usuarios').update({ password_hash: passLimpio });
        if (user.uuid) {
          q = q.eq('id', user.uuid);
        } else {
          q = q.eq('email', user.email.toLowerCase());
        }
        const { error } = await q;
        if (error) {
          console.warn('Error actualizando contraseña en Supabase:', error.message);
        }
      } catch (err) {
        console.warn('Fallo de red actualizando contraseña en Supabase:', err);
      }
    }

    const operador = operadorNombre || 'Administrador';
    this.registrarLog(operador, 'Admin', 'Cambio Contraseña', `Actualizó la contraseña del usuario ${user.nombre} (${user.email})`);
    return { success: true };
  }

  public restablecerUsuariosPorDefecto(): Usuario[] {
    if (this.demoMode) {
      this.demoUsuarios = getInitialDemoUsuarios();
    } else {
      this.realUsuarios = getInitialUsuarios();
    }
    this.save();
    this.registrarLog('Administrador', 'Admin', 'Restablecer Usuarios', 'Restableció los usuarios y roles a los valores por defecto del sistema');
    return this.getUsuarios();
  }

  /**
   * Respaldo cuando portal_consultar_cliente falla (por ejemplo, timeout al ejecutar bcrypt).
   * portal_consultar_movimientos también valida el PIN contra pin_hash; si devuelve al menos
   * un movimiento, el PIN es correcto. Luego se leen los datos del cliente por REST.
   */
  private async validarPinPortalAlternativo(
    telefono: string,
    pin: string
  ): Promise<{ ok: boolean; remoto?: any; pinInvalido?: boolean }> {
    try {
      const { data: clientes, error: cliError } = await supabase
        .from('clientes')
        .select('id,codigo,nombre,apodo,saldo,limite,dias_pago,bloqueada,numero_cuenta,telefono')
        .limit(200);
      if (cliError || !Array.isArray(clientes)) {
        return { ok: false };
      }

      const tel10 = String(telefono || '').replace(/[^0-9]/g, '').slice(-10);
      const remoto = clientes.find((c: any) =>
        String(c.telefono || '').replace(/[^0-9]/g, '').slice(-10) === tel10
      );
      if (!remoto) return { ok: false, pinInvalido: true };

      const { data: movimientos, error: movError } = await supabase.rpc('portal_consultar_movimientos', {
        p_pin: pin,
        p_telefono: telefono,
        p_limit: 1
      });
      if (movError) return { ok: false };
      if (Array.isArray(movimientos) && movimientos.length > 0) {
        return { ok: true, remoto };
      }

      // Si tiene movimientos pero el RPC no devolvió ninguno, el PIN es incorrecto.
      const { count } = await supabase
        .from('movimientos')
        .select('id', { count: 'exact', head: true })
        .eq('cliente_id', remoto.id);
      if ((count || 0) > 0) return { ok: false, pinInvalido: true };

      return { ok: false };
    } catch {
      return { ok: false };
    }
  }

  public async loginCliente(telefono: string, pin: string): Promise<{ encontrado: boolean; mensaje?: string; cliente?: ClienteCalculado }> {
    const telLimpio = telefono.toString().replace(/[^0-9]/g, '');
    const pinLimpio = pin.toString().trim();
    const hoy = new Date();

    this.setDeveloperSession(false);

    // Si el teléfono corresponde a uno de los 4 clientes Demo (809-000-0000 .. 809-000-0003), activar Modo Demo
    if (DEMO_CLIENT_PHONES.includes(telLimpio)) {
      this.setDemoSession(true);
      const demoCli = this.demoClientes.find(cli => {
        const cTel = cli.telefono.toString().replace(/[^0-9]/g, '');
        return cTel === telLimpio && cli.pin.toString().trim() === pinLimpio;
      });

      if (!demoCli) {
        this.registrarLog('Desconocido (Demo)', 'Cliente', 'Login Cliente Fallido', `Tel: ${telefono}`);
        return { encontrado: false, mensaje: 'Teléfono o PIN incorrecto' };
      }

      const ultimoAbono = getUltimoAbonoCliente(demoCli.id, this.demoMovimientos);
      const estadoPago = calcularEstadoPago(demoCli.saldo, ultimoAbono, demoCli.diasPago, hoy);
      const proximoPago = calcularProximoPago(demoCli.diasPago, hoy);
      const ultimoEsperado = calcularUltimoPagoEsperado(demoCli.diasPago, hoy);

      const calculado: ClienteCalculado = {
        ...demoCli,
        disponible: demoCli.limite > 0 ? Math.max(0, demoCli.limite - demoCli.saldo) : Infinity,
        alLimite: demoCli.limite > 0 && demoCli.saldo >= demoCli.limite,
        ultimoAbono: ultimoAbono ? ultimoAbono.toISOString() : null,
        estadoPago,
        proximoPago: proximoPago.toISOString(),
        ultimoPagoEsperado: ultimoEsperado.toISOString()
      };

      this.registrarLog(demoCli.nombre, 'Cliente', 'Login Cliente Demo Exitoso', `Tel: ${telefono}`);
      return { encontrado: true, cliente: calculado };
    }

    // Modo Real: el PIN se valida contra el pin_hash de Supabase (RPC del portal).
    this.setDemoSession(false);

    const buscarClienteLocal = () =>
      this.realClientes.find(cli => {
        const cTel = cli.telefono.toString().replace(/[^0-9]/g, '');
        return (
          !this.isClientDeleted(cli.id, cli.telefono, cli.numeroCuenta, cli.nombre) &&
          cTel.slice(-10) === telLimpio.slice(-10)
        );
      });

    let clienteLocal = buscarClienteLocal();
    let remoto: any = null;
    let pinValidadoEnLinea = false;
    let falloRed = false;
    let falloServidor: string | null = null;

    try {
      // Primero se intenta el respaldo rápido (movimientos + clientes).
      // portal_consultar_cliente suele agotar el statement_timeout al ejecutar bcrypt
      // sobre todas las filas, así que no se espera por él si el respaldo ya validó.
      const alternativo = await this.validarPinPortalAlternativo(telLimpio, pinLimpio);
      if (alternativo.ok && alternativo.remoto) {
        pinValidadoEnLinea = true;
        remoto = alternativo.remoto;
      } else if (alternativo.pinInvalido) {
        this.registrarLog('Desconocido', 'Cliente', 'Login Cliente Fallido', `Tel: ${telefono}`);
        return { encontrado: false, mensaje: 'Teléfono o PIN incorrecto' };
      } else {
        const { data, error } = await supabase.rpc('portal_consultar_cliente', {
          p_pin: pinLimpio,
          p_telefono: telLimpio
        });

        if (error) {
          falloServidor = error.message || 'Error al validar el PIN en Supabase';
        } else {
          pinValidadoEnLinea = true;
          remoto = Array.isArray(data) ? data[0] : data;
        }
      }
    } catch (err: any) {
      falloRed = true;
    }

    if (pinValidadoEnLinea) {
      if (!remoto) {
        this.registrarLog('Desconocido', 'Cliente', 'Login Cliente Fallido', `Tel: ${telefono}`);
        return { encontrado: false, mensaje: 'TelǸfono o PIN incorrecto' };
      }

      if (!clienteLocal) {
        await this.loadDataFromSupabase();
        clienteLocal = buscarClienteLocal();
      }

      const diasRemoto = Array.isArray(remoto.dias_pago)
        ? remoto.dias_pago.join(',')
        : (remoto.dias_pago || '15,30');

      if (clienteLocal) {
        clienteLocal.nombre = remoto.nombre || clienteLocal.nombre;
        clienteLocal.apodo = remoto.apodo || clienteLocal.apodo;
        clienteLocal.pin = pinLimpio;
        clienteLocal.saldo =
          remoto.saldo !== null && remoto.saldo !== undefined ? Number(remoto.saldo) : clienteLocal.saldo;
        clienteLocal.limite =
          remoto.limite !== null && remoto.limite !== undefined ? Number(remoto.limite) : clienteLocal.limite;
        clienteLocal.diasPago = diasRemoto;
        clienteLocal.bloqueada = !!remoto.bloqueada;
        clienteLocal.numeroCuenta = remoto.numero_cuenta || clienteLocal.numeroCuenta;
        this.save();
      } else {
        clienteLocal = {
          id: 0,
          nombre: remoto.nombre || 'Cliente',
          apodo: remoto.apodo || undefined,
          telefono: telLimpio,
          pin: pinLimpio,
          saldo: Number(remoto.saldo) || 0,
          limite: Number(remoto.limite) || 5000,
          diasPago: diasRemoto,
          bloqueada: !!remoto.bloqueada,
          numeroCuenta: remoto.numero_cuenta || undefined
        };
      }
    } else {
      const sinConexion = typeof navigator !== 'undefined' && !navigator.onLine;
      if (!sinConexion && !falloRed) {
        this.registrarLog(
          'Desconocido',
          'Cliente',
          'Login Cliente Fallido',
          `Tel: ${telefono} - No se pudo validar el PIN en línea: ${falloServidor || 'error desconocido'}`
        );
        return {
          encontrado: false,
          mensaje: `No se pudo validar el PIN en línea${falloServidor ? `: ${falloServidor}` : ''}.`
        };
      }

      // Sin conexión: se permite el PIN guardado localmente en este dispositivo.
      if (!clienteLocal || !clienteLocal.pin || clienteLocal.pin.trim() !== pinLimpio) {
        this.registrarLog('Desconocido', 'Cliente', 'Login Cliente Fallido', `Tel: ${telefono} (sin conexión)`);
        return {
          encontrado: false,
          mensaje: 'No se pudo validar el PIN en línea. Verifica tu conexión e intenta de nuevo.'
        };
      }
    }

    const c = clienteLocal;
    const ultimoAbono = getUltimoAbonoCliente(c.id, this.realMovimientos);
    const estadoPago = calcularEstadoPago(c.saldo, ultimoAbono, c.diasPago, hoy);
    const proximoPago = calcularProximoPago(c.diasPago, hoy);
    const ultimoEsperado = calcularUltimoPagoEsperado(c.diasPago, hoy);

    const calculado: ClienteCalculado = {
      ...c,
      disponible: c.limite > 0 ? Math.max(0, c.limite - c.saldo) : Infinity,
      alLimite: c.limite > 0 && c.saldo >= c.limite,
      ultimoAbono: ultimoAbono ? ultimoAbono.toISOString() : null,
      estadoPago,
      proximoPago: proximoPago.toISOString(),
      ultimoPagoEsperado: ultimoEsperado.toISOString()
    };

    this.registrarLog(
      c.nombre,
      'Cliente',
      'Login Cliente Exitoso',
      `Tel: ${telefono} (${pinValidadoEnLinea ? 'PIN validado en Supabase' : 'PIN local sin conexión'})`
    );
    return { encontrado: true, cliente: calculado };
  }

  // DASHBOARD ADMIN
  public async getDashboardAdmin(): Promise<DashboardAdminData> {
    const hoy = new Date();
    let totalCobrar = 0;
    let pendientes = 0;
    let alDia = 0;

    const clientesValidos = this.tieneBaseSincronizada()
      ? this.clientes
      : this.clientes.filter(c => !this.isClientDeleted(c.id, c.telefono, c.numeroCuenta));

    const listaCalculada: ClienteCalculado[] = clientesValidos.map(c => {
      const ultimoAbono = getUltimoAbonoCliente(c.id, this.movimientos);
      const estadoPago = calcularEstadoPago(c.saldo, ultimoAbono, c.diasPago, hoy);
      const proximoPago = calcularProximoPago(c.diasPago, hoy);
      const ultimoEsperado = calcularUltimoPagoEsperado(c.diasPago, hoy);

      if (estadoPago === 'pendiente' || estadoPago === 'sin_pago') pendientes++;
      else if (estadoPago === 'al_dia' && c.saldo > 0) alDia++;

      totalCobrar += c.saldo;

      return {
        ...c,
        disponible: c.limite > 0 ? Math.max(0, c.limite - c.saldo) : Infinity,
        alLimite: c.limite > 0 && c.saldo >= c.limite,
        ultimoAbono: ultimoAbono ? ultimoAbono.toISOString() : null,
        estadoPago,
        proximoPago: proximoPago.toISOString(),
        ultimoPagoEsperado: ultimoEsperado.toISOString()
      };
    });

    const statsHoy = this.getEstadisticasHoy();

    return {
      totalCobrar,
      totalClientes: clientesValidos.length,
      clientes: listaCalculada,
      pendientesPago: pendientes,
      alDiaPago: alDia,
      hoyFiados: statsHoy.hoyFiados,
      hoyAbonos: statsHoy.hoyAbonos
    };
  }

  public getDatosRegistroFiado() {
    const hoy = new Date();
    const clientesValidos = this.tieneBaseSincronizada()
      ? this.clientes
      : this.clientes.filter(c => !this.isClientDeleted(c.id, c.telefono, c.numeroCuenta));
    const listaClientes = clientesValidos.map(c => {
      const ultimoAbono = getUltimoAbonoCliente(c.id, this.movimientos);
      return {
        id: c.id,
        nombre: c.nombre,
        telefono: c.telefono,
        saldo: c.saldo,
        limite: c.limite,
        disponible: c.limite > 0 ? Math.max(0, c.limite - c.saldo) : Infinity,
        alLimite: c.limite > 0 && c.saldo >= c.limite,
        diasPago: c.diasPago,
        estadoPago: calcularEstadoPago(c.saldo, ultimoAbono, c.diasPago, hoy)
      };
    });

    const autorizadosMap: Record<number, { id: number; nombre: string; parentesco: string }[]> = {};
    for (const c of clientesValidos) {
      const list = this.getAutorizadosDeCliente(c.id);
      if (list.length > 0) {
        autorizadosMap[c.id] = list.map(a => ({ id: a.id, nombre: a.nombre, parentesco: a.parentesco }));
      } else {
        autorizadosMap[c.id] = [{ id: 99999 + c.id, nombre: c.nombre, parentesco: 'Titular' }];
      }
    }

    return { clientes: listaClientes, autorizados: autorizadosMap };
  }

  public getClientesRaw(): Cliente[] {
    if (this.tieneBaseSincronizada()) {
      return this.clientes;
    }
    return this.clientes.filter(c => !this.isClientDeleted(c.id, c.telefono, c.numeroCuenta));
  }

  public getMovimientosRaw(): Movimiento[] {
    if (this.tieneBaseSincronizada()) {
      return this.movimientos;
    }
    return this.movimientos.filter(m => !this.isClientDeleted(m.idCliente));
  }

  // REGISTRAR FIADO
  public async registrarFiado(
    idCliente: number,
    idAutorizado: number,
    monto: number,
    observaciones: string
  ): Promise<{
    success: boolean;
    idMov?: number;
    limiteSuperado?: boolean;
    message?: string;
    total?: number;
    fecha?: string;
    nombreCliente?: string;
    telefonoCliente?: string;
    limite?: number;
    saldoActual?: number;
    disponible?: number;
    montoIntentado?: number;
  }> {
    const c = this.clientes.find(cli => cli.id === Number(idCliente));
    if (!c) return { success: false, message: 'Cliente no encontrado' };

    if (c.bloqueada) {
      return { success: false, message: 'La cuenta de este cliente está bloqueada por el administrador. No se pueden registrar nuevos fiados.' };
    }

    const montoNum = parseFloat(String(monto));
    if (isNaN(montoNum) || montoNum <= 0) return { success: false, message: 'Monto inválido' };

    const autorizadoValido = this.autorizados.find(
      a => Number(a.id) === Number(idAutorizado) && Number(a.idCliente) === Number(idCliente)
    );
    let idAutorizadoSeguro: number;
    let autorizadoNombreSnapshot: string;
    let autorizadoParentescoSnapshot: string;

    if (autorizadoValido) {
      idAutorizadoSeguro = Number(autorizadoValido.id);
      autorizadoNombreSnapshot = autorizadoValido.nombre;
      autorizadoParentescoSnapshot = autorizadoValido.parentesco || 'Autorizado';
    } else {
      const listaAut = this.getAutorizadosDeCliente(Number(idCliente));
      const titularAut = listaAut.find(a => (a.parentesco || '').toLowerCase() === 'titular') || listaAut[0];
      idAutorizadoSeguro = titularAut?.id ?? 0;
      autorizadoNombreSnapshot = titularAut?.nombre || c.nombre;
      autorizadoParentescoSnapshot = titularAut?.parentesco || 'Titular';
    }

    if (c.limite > 0 && c.saldo + montoNum > c.limite) {
      return {
        success: false,
        limiteSuperado: true,
        message: 'El cliente supera su límite',
        nombreCliente: c.nombre,
        telefonoCliente: c.telefono,
        limite: c.limite,
        saldoActual: c.saldo,
        disponible: Math.max(0, c.limite - c.saldo),
        montoIntentado: montoNum
      };
    }

    c.saldo += montoNum;
    const nextMovId = this.movimientos.length > 0 ? Math.max(...this.movimientos.map(m => m.idMov)) + 1 : 1;

    const nuevoMov: Movimiento = {
      idMov: nextMovId,
      idCliente: Number(idCliente),
      idAutorizado: idAutorizadoSeguro,
      tipo: 'Fiado',
      monto: montoNum,
      fechaHora: timeSyncService.nowIso(),
      observaciones: observaciones || '',
      pagado: false,
      montoPagado: 0,
      saldoPendiente: montoNum,
      nombreCliente: c.nombre,
      autorizadoNombre: autorizadoNombreSnapshot,
      autorizadoParentesco: autorizadoParentescoSnapshot
    };

    this.movimientos.push(nuevoMov);
    this.registrarLog('Colmadero', 'Admin', 'Registrar Fiado', `Cliente: ${c.nombre}, Retirado por: ${autorizadoNombreSnapshot} (${autorizadoParentescoSnapshot}), Monto: $${montoNum}`);
    this.save();

    this.callRemoteApi('registrarFiado', { idCliente, idAutorizado: idAutorizadoSeguro, monto: montoNum, observaciones }).catch(() => {});

    // Sincronizar con Supabase en segundo plano
    import('./supabaseSyncService')
      .then(m => m.supabaseSync.syncMovimientoToSupabase(nuevoMov, c.telefono, c.numeroCuenta, c.saldo))
      .catch(() => {});

    return {
      success: true,
      idMov: nextMovId,
      total: montoNum,
      fecha: timeSyncService.nowLocaleString()
    };
  }

  /**
   * Método de compatibilidad: no inserta ni duplica movimientos.
   */
  public autoCorregirMovimientosConFechaFutura(): number {
    return 0;
  }

  // BLOQUEAR / DESBLOQUEAR CUENTA
  public async bloquearCliente(idCliente: number, bloqueada: boolean): Promise<{ success: boolean; message?: string; bloqueada?: boolean }> {
    const c = this.clientes.find(cli => cli.id === Number(idCliente));
    if (!c) return { success: false, message: 'Cliente no encontrado' };

    c.bloqueada = bloqueada;
    this.registrarLog('Colmadero', 'Admin', bloqueada ? 'Bloquear Cuenta' : 'Desbloquear Cuenta', `Cliente: ${c.nombre}`);
    this.save();

    this.callRemoteApi('bloquearCliente', { idCliente, bloqueada }).catch(() => {});
    import('./supabaseSyncService')
      .then(m => m.supabaseSync.syncClienteToSupabase(c))
      .catch(() => {});

    return { success: true, bloqueada };
  }

  // REGISTRAR ABONO
  public async registrarAbono(
    idCliente: number,
    monto: number,
    observaciones: string,
    fiadosPagadosIds: number[] = []
  ): Promise<{
    success: boolean;
    idMov?: number;
    message?: string;
    nuevoSaldo?: number;
    detalleAplicacion?: {
      idMov: number;
      montoOriginal: number;
      aplicado: number;
      saldoPendiente: number;
      pagadoCompleto: boolean;
    }[];
  }> {
    const c = this.clientes.find(cli => cli.id === Number(idCliente));
    if (!c) return { success: false, message: 'Cliente no encontrado' };

    const montoNum = parseFloat(String(monto));
    if (isNaN(montoNum) || montoNum <= 0) return { success: false, message: 'Monto inválido' };
    if (montoNum > c.saldo) return { success: false, message: `El abono supera la deuda (RD$ ${c.saldo.toFixed(2)})` };

    c.saldo = Math.max(0, Math.round((c.saldo - montoNum) * 100) / 100);
    const nextMovId = this.movimientos.length > 0 ? Math.max(...this.movimientos.map(m => m.idMov)) + 1 : 1;

    // Obtener todos los fiados pendientes del cliente, ordenados cronológicamente (los más antiguos primero)
    const todosFiadosPendientes = this.movimientos
      .filter(m => m.idCliente === Number(idCliente) && m.tipo === 'Fiado' && !m.pagado && (m.saldoPendiente === undefined || m.saldoPendiente > 0))
      .sort((a, b) => new Date(a.fechaHora).getTime() - new Date(b.fechaHora).getTime() || a.idMov - b.idMov);

    let fiadosAProcesar: Movimiento[] = [];
    if (fiadosPagadosIds.length > 0) {
      // Priorizar los fiados seleccionados expresamente por el usuario
      const seleccionados = fiadosPagadosIds
        .map(id => this.movimientos.find(m => m.idMov === id && m.idCliente === Number(idCliente) && m.tipo === 'Fiado'))
        .filter((m): m is Movimiento => !!m && !m.pagado);

      // Si sobra abono tras los seleccionados, continuar con los pendientes restantes
      const noSeleccionados = todosFiadosPendientes.filter(f => !fiadosPagadosIds.includes(f.idMov));
      fiadosAProcesar = [...seleccionados, ...noSeleccionados];
    } else {
      fiadosAProcesar = todosFiadosPendientes;
    }

    let restante = montoNum;
    const targetFiadosIds: number[] = [];
    const detalleAplicacion: {
      idMov: number;
      montoOriginal: number;
      aplicado: number;
      saldoPendiente: number;
      pagadoCompleto: boolean;
    }[] = [];

    for (const f of fiadosAProcesar) {
      if (restante <= 0) break;

      const pendActual = typeof f.saldoPendiente === 'number'
        ? f.saldoPendiente
        : (f.pagado ? 0 : f.monto);

      if (pendActual <= 0) {
        f.pagado = true;
        f.saldoPendiente = 0;
        continue;
      }

      if (restante >= pendActual) {
        // PAGO COMPLETO
        const aplicado = pendActual;
        f.montoPagado = Math.round(((f.montoPagado || (f.monto - pendActual)) + aplicado) * 100) / 100;
        f.saldoPendiente = 0;
        f.pagado = true;
        restante = Math.round((restante - aplicado) * 100) / 100;
        targetFiadosIds.push(f.idMov);
        detalleAplicacion.push({
          idMov: f.idMov,
          montoOriginal: f.monto,
          aplicado,
          saldoPendiente: 0,
          pagadoCompleto: true
        });
      } else {
        // PAGO PARCIAL: queda pendiente para la otra cuenta / próximo cobro
        const aplicado = restante;
        f.montoPagado = Math.round(((f.montoPagado || (f.monto - pendActual)) + aplicado) * 100) / 100;
        f.saldoPendiente = Math.round((pendActual - aplicado) * 100) / 100;
        f.pagado = false;
        restante = 0;
        targetFiadosIds.push(f.idMov);
        detalleAplicacion.push({
          idMov: f.idMov,
          montoOriginal: f.monto,
          aplicado,
          saldoPendiente: f.saldoPendiente,
          pagadoCompleto: false
        });
        break;
      }
    }

    const nuevoMov: Movimiento = {
      idMov: nextMovId,
      idCliente: Number(idCliente),
      idAutorizado: null,
      tipo: 'Abono',
      monto: montoNum,
      fechaHora: timeSyncService.nowIso(),
      observaciones: observaciones || 'Pago recibido',
      fiadosPagadosIds: targetFiadosIds
    };

    this.movimientos.push(nuevoMov);
    this.registrarLog(
      'Colmadero',
      'Admin',
      'Registrar Abono',
      `Cliente: ${c.nombre}, Monto: $${montoNum}${targetFiadosIds.length > 0 ? ` (Fiados: #${targetFiadosIds.join(', #')})` : ''}`
    );
    this.save();

    this.callRemoteApi('registrarAbono', { idCliente, monto: montoNum, observaciones, fiadosPagadosIds: targetFiadosIds }).catch(() => {});

    // Sincronizar con Supabase en segundo plano
    import('./supabaseSyncService')
      .then(m => m.supabaseSync.syncMovimientoToSupabase(nuevoMov, c.telefono, c.numeroCuenta, c.saldo))
      .catch(() => {});

    return { success: true, idMov: nextMovId, nuevoSaldo: c.saldo, detalleAplicacion };
  }

  // CREAR CLIENTE
  public async crearCliente(
    nombre: string,
    telefono: string,
    pin: string,
    limite: number | string,
    autorizados: { nombre: string; parentesco: string }[],
    diasPago: string,
    apodo: string = ''
  ): Promise<{ success: boolean; message?: string; id?: number; nombre?: string }> {
    if (!nombre.trim() || !telefono.trim()) {
      return { success: false, message: 'Nombre y teléfono son requeridos' };
    }

    const valTel = validarTelefonoRD(telefono);
    if (!valTel.valido) {
      return { success: false, message: valTel.error || 'El teléfono debe tener 10 dígitos y comenzar con 809, 829 u 849' };
    }
    const telLimpio = valTel.limpio;

    const pinStr = pin.toString().trim();
    if (pinStr.length !== 4 || isNaN(Number(pinStr))) {
      return { success: false, message: 'El PIN debe tener 4 dígitos' };
    }

    const existente = this.clientes.find(c => c.telefono.replace(/[^0-9]/g, '') === telLimpio);
    if (existente) {
      return { success: false, message: 'Ya existe un cliente con ese teléfono' };
    }

    const nuevoId = this.clientes.length > 0 ? Math.max(...this.clientes.map(c => c.id)) + 1 : 1;
    const limiteNum = parseFloat(String(limite)) || 5000;
    const diasPagoFinal = parseDiasPago(diasPago || '15,30').join(',');
    const numeroCuentaNuevo = generarNumeroCuentaCliente(nuevoId);

    const nuevoCliente: Cliente = {
      id: nuevoId,
      nombre: nombre.trim(),
      apodo: apodo.trim() || undefined,
      telefono: telLimpio,
      pin: pinStr,
      saldo: 0,
      limite: limiteNum,
      diasPago: diasPagoFinal,
      codigoQR: `COLMADO-DAVID-CLI-${nuevoId}-${telLimpio}`,
      nfcUid: `NFC-${nuevoId.toString().padStart(4, '0')}`,
      numeroCuenta: numeroCuentaNuevo,
      cuentas: [{ numeroCuenta: numeroCuentaNuevo, tipo: 'Principal', activa: true }]
    };

    // Desmarcar de listas de eliminados si coincide
    this.deletedClientIds = this.deletedClientIds.filter(id => id !== nuevoId);
    this.deletedClientPhones = this.deletedClientPhones.filter(p => p !== telLimpio);
    if (nuevoCliente.numeroCuenta) {
      this.deletedClientAccounts = this.deletedClientAccounts.filter(acc => acc !== nuevoCliente.numeroCuenta);
    }

    this.clientes.push(nuevoCliente);

    // Titular as default authorized
    let nextAutId = this.autorizados.length > 0 ? Math.max(...this.autorizados.map(a => a.id)) + 1 : 1;
    this.autorizados.push({
      id: nextAutId++,
      idCliente: nuevoId,
      nombre: nombre.trim(),
      parentesco: 'Titular'
    });

    if (autorizados && autorizados.length > 0) {
      for (const a of autorizados) {
        if (a.nombre.trim() && a.parentesco.trim()) {
          this.autorizados.push({
            id: nextAutId++,
            idCliente: nuevoId,
            nombre: a.nombre.trim(),
            parentesco: a.parentesco.trim()
          });
        }
      }
    }

    this.registrarLog('Colmadero', 'Admin', 'Crear Cliente', `Nombre: ${nombre}, Tel: ${telLimpio}`);
    this.save();

    this.callRemoteApi('crearCliente', { nombre, telefono, pin: pinStr, limite, autorizados, diasPago }).catch(() => {});

    // Sincronizar con Supabase en segundo plano
    const nuevoCliObj = this.clientes.find(cli => cli.id === nuevoId);
    if (nuevoCliObj) {
      import('./supabaseSyncService')
        .then(async m => {
          await m.supabaseSync.syncClienteToSupabase(nuevoCliObj, autorizados, pinStr);
        })
        .catch(() => {});
    }

    return { success: true, id: nuevoId, nombre };
  }

  // APODO
  public async actualizarApodoCliente(idCliente: number, apodo: string): Promise<{ success: boolean; message?: string }> {
    const c = this.clientes.find(cli => cli.id === Number(idCliente));
    if (!c) return { success: false, message: 'Cliente no encontrado' };
    c.apodo = apodo.trim() || undefined;
    this.registrarLog('Colmadero', 'Admin', 'Actualizar Apodo', `Cliente: ${c.nombre}, Apodo: ${apodo}`);
    this.save();
    import('./supabaseSyncService')
      .then(m => m.supabaseSync.syncClienteToSupabase(c))
      .catch(() => {});
    return { success: true };
  }

  // EDITAR CLIENTE (Nombre, Apodo, Teléfono, Límite, Días de pago, PIN)
  public async editarCliente(
    idCliente: number,
    datos: {
      nombre: string;
      apodo?: string;
      telefono: string;
      limite: number | string;
      diasPago?: string;
      pin?: string;
    }
  ): Promise<{ success: boolean; message?: string; cliente?: Cliente }> {
    const c = this.clientes.find(cli => cli.id === Number(idCliente));
    if (!c) return { success: false, message: 'Cliente no encontrado' };

    const nombreLimpio = datos.nombre.trim();
    const valTel = validarTelefonoRD(datos.telefono);

    if (!nombreLimpio) {
      return { success: false, message: 'El nombre es requerido' };
    }

    if (!valTel.valido) {
      return { success: false, message: valTel.error || 'El teléfono debe tener 10 dígitos y comenzar con 809, 829 u 849' };
    }
    const telLimpio = valTel.limpio;

    // Verificar que otro cliente no tenga ya ese teléfono
    const telExistente = this.clientes.find(
      cli => cli.id !== Number(idCliente) && cli.telefono.replace(/[^0-9]/g, '') === telLimpio
    );
    if (telExistente) {
      return { success: false, message: `Ya existe otro cliente (${telExistente.nombre}) con el teléfono ${telLimpio}` };
    }

    this.deletedClientPhones = this.deletedClientPhones.filter(p => p !== telLimpio);
    this.deletedClientIds = this.deletedClientIds.filter(id => id !== Number(idCliente));

    const anteriorNombre = c.nombre;
    c.nombre = nombreLimpio;
    c.apodo = datos.apodo && datos.apodo.trim() ? datos.apodo.trim() : undefined;
    c.telefono = telLimpio;
    c.limite = parseFloat(String(datos.limite)) || c.limite || 5000;
    c.diasPago = parseDiasPago(datos.diasPago || '15,30').join(',');

    if (datos.pin && datos.pin.trim().length === 4 && !isNaN(Number(datos.pin.trim()))) {
      c.pin = datos.pin.trim();
    }

    // Actualizar nombre del Titular en la lista de personas autorizadas y purgar duplicados residuales
    let titularEncontrado = false;
    this.autorizados = this.autorizados.filter(a => {
      if (a.idCliente !== Number(idCliente)) return true;
      if (a.parentesco.toLowerCase() === 'titular') {
        if (!titularEncontrado) {
          a.nombre = nombreLimpio;
          titularEncontrado = true;
          return true;
        }
        return false; // Descartar titular duplicado
      }
      return true;
    });

    this.registrarLog(
      'Colmadero',
      'Admin',
      'Editar Cliente',
      `Actualizado cliente #${c.id}: ${c.nombre} (antes: ${anteriorNombre}), Apodo: ${c.apodo || 'Sin apodo'}, Tel: ${c.telefono}, Límite: $${c.limite}`
    );
    this.save();

    this.callRemoteApi('editarCliente', { idCliente, ...datos }).catch(() => {});

    // Sincronizar con Supabase en segundo plano
    import('./supabaseSyncService')
      .then(m => m.supabaseSync.syncClienteToSupabase(c))
      .catch(() => {});

    return { success: true, cliente: c };
  }

  // ELIMINAR CLIENTE
  public async eliminarCliente(
    idCliente: number
  ): Promise<{ success: boolean; message?: string; nombreEliminado?: string; saldoEliminado?: number }> {
    const idNum = Number(idCliente);
    const c = this.clientes.find(cli => Number(cli.id) === idNum);
    if (!c) {
      // Si ya fue eliminado de this.clientes, asegurar que esté en la lista de exclusión permanente
      if (!this.demoMode && !this.deletedClientIds.includes(idNum)) {
        this.deletedClientIds.push(idNum);
        this.save();
      }
      return { success: false, message: 'Cliente no encontrado o ya eliminado' };
    }

    const nombreEliminado = c.nombre;
    const saldoEliminado = c.saldo;
    const cleanTel = c.telefono ? c.telefono.replace(/[^0-9]/g, '') : '';
    const numCuenta = c.numeroCuenta || '';

    // Guardar en listas de exclusión permanente para evitar que cualquier sincronización lo resucite (solo modo Real)
    if (!this.demoMode) {
      if (!this.deletedClientIds.includes(idNum)) {
        this.deletedClientIds.push(idNum);
      }
      if (cleanTel && !this.deletedClientPhones.includes(cleanTel)) {
        this.deletedClientPhones.push(cleanTel);
      }
      if (numCuenta && !this.deletedClientAccounts.includes(numCuenta)) {
        this.deletedClientAccounts.push(numCuenta);
      }
    }

    // Eliminar autorizados asociados
    this.autorizados = this.autorizados.filter(a => Number(a.idCliente) !== idNum);

    // Eliminar movimientos asociados
    this.movimientos = this.movimientos.filter(m => Number(m.idCliente) !== idNum);

    // Eliminar exhaustivamente todas las ocurrencias del cliente (previene duplicados)
    this.clientes = this.clientes.filter(
      cli =>
        Number(cli.id) !== idNum &&
        (!cleanTel || cli.telefono.replace(/[^0-9]/g, '') !== cleanTel) &&
        (!numCuenta || cli.numeroCuenta !== numCuenta)
    );

    // Limpiar sesión local si el cliente eliminado era el que estaba navegando en el portal de cliente
    if (typeof localStorage !== 'undefined') {
      const activeClientId = localStorage.getItem('colmado_current_client_id');
      if (activeClientId && Number(activeClientId) === idNum) {
        localStorage.removeItem('colmado_current_client_id');
      }
    }

    this.registrarLog(
      'Colmadero',
      'Admin',
      'Eliminar Cliente',
      `Cliente #${idCliente} (${nombreEliminado}) eliminado. Saldo pendiente al eliminar: $${saldoEliminado}`
    );
    this.save();

    if (!this.demoMode) {
      // Eliminar en Supabase en segundo plano si está disponible
      import('./supabaseSyncService')
        .then(m => m.supabaseSync.deleteClienteFromSupabase({ id: idNum, telefono: cleanTel, numeroCuenta: numCuenta, nombre: nombreEliminado }))
        .catch(() => {});

      // Eliminar en Google Apps Script si está configurado
      this.callRemoteApi('eliminarCliente', { idCliente: idNum, id: idNum, telefono: cleanTel, numeroCuenta: numCuenta }).catch(() => {});
    }

    return { success: true, nombreEliminado, saldoEliminado };
  }

  // VINCULAR TAG / TARJETA NFC A CLIENTE
  public async vincularNfcCliente(idCliente: number, nfcUid: string): Promise<{ success: boolean; message?: string; nfcUid?: string }> {
    const c = this.clientes.find(cli => cli.id === Number(idCliente));
    if (!c) return { success: false, message: 'Cliente no encontrado' };

    const cleanUid = nfcUid.trim().toUpperCase();
    if (!cleanUid) return { success: false, message: 'El UID del tag NFC no puede estar vacío' };

    // Verificar si otro cliente ya tiene asignado este NFC UID
    const clienteExistente = this.clientes.find(
      cli => cli.id !== Number(idCliente) && cli.nfcUid && cli.nfcUid.trim().toUpperCase() === cleanUid
    );
    if (clienteExistente) {
      return {
        success: false,
        message: `Este tag NFC ya está asignado a ${clienteExistente.nombre} (#${clienteExistente.id})`
      };
    }

    const prevNfc = c.nfcUid;
    const identificadoresActuales = (c.identificadores || []).filter(i => i.tipo !== 'NFC');
    (c.identificadores || [])
      .filter(i => i.tipo === 'NFC')
      .forEach(i => {
        if (i.activo) identificadoresActuales.push({ ...i, activo: false });
        else identificadoresActuales.push(i);
      });
    if (
      prevNfc &&
      prevNfc !== cleanUid &&
      !identificadoresActuales.some(i => i.tipo === 'NFC' && i.valor === prevNfc)
    ) {
      identificadoresActuales.push({ tipo: 'NFC', valor: prevNfc, etiqueta: 'Tag NFC', activo: false });
    }
    identificadoresActuales.push({ tipo: 'NFC', valor: cleanUid, etiqueta: 'Tag NFC', activo: true });

    c.identificadores = identificadoresActuales;
    c.nfcUid = cleanUid;
    this.registrarLog('Colmadero', 'Admin', 'Vincular NFC', `Cliente: ${c.nombre} (#${c.id}), Tag NFC: ${cleanUid}`);
    this.save();

    this.callRemoteApi('actualizarNfcCliente', { idCliente, nfcUid: cleanUid }).catch(() => {});
    import('./supabaseSyncService')
      .then(m => m.supabaseSync.syncClienteToSupabase(c))
      .catch(() => {});

    return { success: true, nfcUid: cleanUid };
  }

  // DESVINCULAR TAG / TARJETA NFC DE CLIENTE
  public async desvincularNfcCliente(idCliente: number): Promise<{ success: boolean; message?: string }> {
    const c = this.clientes.find(cli => cli.id === Number(idCliente));
    if (!c) return { success: false, message: 'Cliente no encontrado' };

    const prevNfc = c.nfcUid;
    c.nfcUid = undefined;
    if (prevNfc) {
      const identificadores = (c.identificadores || []).filter(
        i => !(i.tipo === 'NFC' && i.valor === prevNfc)
      );
      identificadores.push({ tipo: 'NFC', valor: prevNfc, etiqueta: 'Tag NFC', activo: false });
      c.identificadores = identificadores;
    }
    this.registrarLog('Colmadero', 'Admin', 'Desvincular NFC', `Cliente: ${c.nombre} (#${c.id})`);
    this.save();

    this.callRemoteApi('actualizarNfcCliente', { idCliente, nfcUid: '' }).catch(() => {});
    import('./supabaseSyncService')
      .then(m => m.supabaseSync.syncClienteToSupabase(c))
      .catch(() => {});

    return { success: true };
  }

  // DIAS DE PAGO & LIMITE
  public async actualizarDiasPagoCliente(idCliente: number, diasPago: string): Promise<{ success: boolean; message?: string; diasPago?: string }> {
    const parsed = parseDiasPago(diasPago);
    if (parsed.length === 0) return { success: false, message: 'Formato inválido. Ej: 15,30' };

    const c = this.clientes.find(cli => cli.id === Number(idCliente));
    if (!c) return { success: false, message: 'Cliente no encontrado' };

    c.diasPago = parsed.join(',');
    this.registrarLog('Colmadero', 'Admin', 'Actualizar Dias Pago', `Cliente: ${c.nombre}, Dias: ${c.diasPago}`);
    this.save();

    this.callRemoteApi('actualizarDiasPagoCliente', { idCliente, diasPago }).catch(() => {});
    import('./supabaseSyncService')
      .then(m => m.supabaseSync.syncClienteToSupabase(c))
      .catch(() => {});

    return { success: true, diasPago: c.diasPago };
  }

  public async actualizarLimiteCliente(idCliente: number, nuevoLimite: number | string, esCliente: boolean): Promise<{ success: boolean; message?: string; limite?: number }> {
    const limiteNum = parseFloat(String(nuevoLimite));
    if (isNaN(limiteNum) || limiteNum < 0) return { success: false, message: 'Límite inválido' };

    const c = this.clientes.find(cli => cli.id === Number(idCliente));
    if (!c) return { success: false, message: 'Cliente no encontrado' };

    if (c.saldo > limiteNum) {
      return { success: false, message: `La deuda (${c.saldo.toFixed(2)}) supera el nuevo límite` };
    }

    c.limite = limiteNum;
    const quien = esCliente ? `${c.nombre} (Cliente)` : 'Colmadero';
    this.registrarLog(quien, esCliente ? 'Cliente' : 'Admin', 'Actualizar Límite', `Cliente: ${c.nombre}, Nuevo límite: $${limiteNum}`);
    this.save();

    this.callRemoteApi('actualizarLimiteCliente', { idCliente, nuevoLimite: limiteNum, esCliente }).catch(() => {});
    import('./supabaseSyncService')
      .then(m => m.supabaseSync.syncClienteToSupabase(c))
      .catch(() => {});

    return { success: true, limite: limiteNum };
  }

  public async generarPINCliente(idCliente: number): Promise<{ success: boolean; message?: string; pin?: string; nombre?: string }> {
    const c = this.clientes.find(cli => cli.id === Number(idCliente));
    if (!c) return { success: false, message: 'Cliente no encontrado' };

    const pin = Math.floor(1000 + Math.random() * 9000).toString();
    c.pin = pin;
    this.registrarLog('Colmadero', 'Admin', 'Generar PIN', `Cliente: ${c.nombre}`);
    this.save();

    this.callRemoteApi('generarPINCliente', { idCliente }).catch(() => {});
    import('./supabaseSyncService')
      .then(m => m.supabaseSync.syncPinClienteToSupabase(c.telefono, pin))
      .catch(() => {});

    return { success: true, pin, nombre: c.nombre };
  }

  public async cambiarPINCliente(idCliente: number, nuevoPin: string, pinActual?: string): Promise<{ success: boolean; message?: string; pin?: string }> {
    const cleanPin = String(nuevoPin).trim();
    if (!/^\d{4}$/.test(cleanPin)) {
      return { success: false, message: 'El nuevo PIN debe tener exactamente 4 dígitos numéricos' };
    }
    const c = this.clientes.find(cli => cli.id === Number(idCliente));
    if (!c) return { success: false, message: 'Cliente no encontrado' };

    if (pinActual !== undefined && pinActual.trim()) {
      if (c.pin && c.pin.trim() !== pinActual.trim()) {
        return { success: false, message: 'El PIN actual ingresado es incorrecto' };
      }
    }

    let pinSincronizadoEnSupabase = false;
    if (!this.demoMode && pinActual !== undefined && pinActual.trim()) {
      try {
        const { data, error } = await supabase.rpc('portal_cambiar_pin', {
          p_telefono: c.telefono.replace(/[^0-9]/g, ''),
          p_pin_actual: pinActual.trim(),
          p_pin_nuevo: cleanPin
        });
        if (!error && data === false) {
          return { success: false, message: 'El PIN actual no coincide con el registrado en el servidor.' };
        }
        pinSincronizadoEnSupabase = !error && data === true;
      } catch (err) {
        console.warn('No se pudo actualizar el PIN en Supabase; se guardará localmente:', err);
      }
    }

    const pinAnterior = c.pin;
    c.pin = cleanPin;
    this.registrarLog(c.nombre, 'Cliente', 'Cambio de PIN', `El cliente ${c.nombre} (#${c.id}) actualizó su PIN de seguridad`);
    this.save();

    this.callRemoteApi('actualizarPinCliente', { idCliente, pin: cleanPin }).catch(() => {});

    if (!this.demoMode && !pinSincronizadoEnSupabase) {
      import('./supabaseSyncService')
        .then(m => m.supabaseSync.syncPinClienteToSupabase(c.telefono, cleanPin, pinAnterior))
        .catch(() => {});
    }

    return { success: true, pin: cleanPin };
  }

  public getNumeroCuentaCliente(idCliente: number): string {
    const c = this.clientes.find(cli => cli.id === Number(idCliente));
    if (c && c.numeroCuenta) return c.numeroCuenta;
    return generarNumeroCuentaCliente(idCliente);
  }

  // AUTORIZADOS
  public getAutorizadosDeCliente(idCliente: number): Autorizado[] {
    const cid = Number(idCliente);
    const list = this.autorizados.filter(a => Number(a.idCliente) === cid);
    const c = this.clientes.find(cli => Number(cli.id) === cid);
    if (!c) return list;

    const nombreCliente = normalizarComparacion(c.nombre);
    let titular = list.find(a => normalizarComparacion(a.nombre) === nombreCliente);

    if (!titular) {
      // Corregir un titular residual (por ejemplo, un registro demo asociado por error).
      titular = list.find(a => normalizarComparacion(a.parentesco) === 'titular');
      if (titular) {
        titular.nombre = c.nombre;
        titular.parentesco = 'Titular';
        if (!titular.telefono && c.telefono) titular.telefono = c.telefono;
        this.save();
      }
    }

    if (!titular) {
      // Registrar al titular formalmente para que tenga un ID estable y se persista.
      const nextId = this.autorizados.length > 0 ? Math.max(...this.autorizados.map(a => a.id)) + 1 : 1;
      titular = {
        id: nextId,
        idCliente: cid,
        nombre: c.nombre,
        parentesco: 'Titular',
        telefono: c.telefono
      };
      this.autorizados.push(titular);
      this.save();
      const parientesSinTitular = list.filter(a => normalizarComparacion(a.parentesco) !== 'titular');
      return [titular, ...parientesSinTitular];
    }

    if (normalizarComparacion(titular.parentesco) !== 'titular') {
      titular.parentesco = 'Titular';
      this.save();
    }

    // Purgar cualquier titular duplicado/huérfano residual para este cliente
    const titularId = titular.id;
    const titularesExtras = list.filter(
      a => a.id !== titularId && normalizarComparacion(a.parentesco) === 'titular'
    );
    if (titularesExtras.length > 0) {
      const idsBorrar = new Set(titularesExtras.map(a => a.id));
      this.autorizados = this.autorizados.filter(a => !idsBorrar.has(a.id));
      this.save();
    }

    const noTitulares = list.filter(
      a => a.id !== titularId && normalizarComparacion(a.parentesco) !== 'titular'
    );
    return [titular, ...noTitulares];
  }

  public async agregarAutorizadoCliente(
    idCliente: number,
    nombre: string,
    parentesco: string,
    esCliente: boolean,
    telefono?: string
  ): Promise<{ success: boolean; message?: string; id?: number }> {
    if (!nombre.trim() || !parentesco.trim()) return { success: false, message: 'Nombre y parentesco son requeridos' };

    const nextId = this.autorizados.length > 0 ? Math.max(...this.autorizados.map(a => a.id)) + 1 : 1;
    const nuevo: Autorizado = {
      id: nextId,
      idCliente: Number(idCliente),
      nombre: nombre.trim(),
      parentesco: parentesco.trim(),
      telefono: telefono?.trim() || undefined
    };
    this.autorizados.push(nuevo);

    const c = this.clientes.find(cli => cli.id === Number(idCliente));
    this.registrarLog(
      esCliente ? (c ? c.nombre : 'Cliente') : 'Colmadero',
      esCliente ? 'Cliente' : 'Admin',
      'Agregar Autorizado',
      `Cliente ID: ${idCliente}, Nombre: ${nombre}`
    );
    this.save();

    this.callRemoteApi('agregarAutorizadoCliente', { idCliente, nombre, parentesco, esCliente, telefono }).catch(() => {});

    // Sincronizar inmediatamente con Supabase si no estamos en demo
    if (c && !this.demoMode) {
      const autorizadosDelCliente = this.autorizados.filter(x => x.idCliente === c.id);
      import('./supabaseSyncService')
        .then(m => m.supabaseSync.syncClienteToSupabase(c, autorizadosDelCliente))
        .catch(err => console.warn('Error sincronizando nuevo autorizado a Supabase:', err));
    }

    return { success: true, id: nextId };
  }

  public async editarAutorizado(
    idAutorizado: number,
    nombre: string,
    parentesco: string,
    esCliente: boolean,
    telefono?: string
  ): Promise<{ success: boolean; message?: string }> {
    const a = this.autorizados.find(x => x.id === Number(idAutorizado));
    if (!a) return { success: false, message: 'Autorizado no encontrado' };

    a.nombre = nombre.trim();
    a.parentesco = parentesco.trim();
    if (telefono !== undefined) {
      a.telefono = telefono.trim() || undefined;
    }

    this.registrarLog(esCliente ? 'Cliente' : 'Colmadero', esCliente ? 'Cliente' : 'Admin', 'Editar Autorizado', `ID: ${idAutorizado}, ${nombre}`);
    this.save();

    this.callRemoteApi('editarAutorizado', { idAutorizado, nombre, parentesco, esCliente, telefono }).catch(() => {});

    const clienteDelAutorizado = this.clientes.find(c => c.id === Number(a.idCliente));
    if (clienteDelAutorizado && !this.demoMode) {
      const autorizadosDelCliente = this.autorizados.filter(x => x.idCliente === clienteDelAutorizado.id);
      import('./supabaseSyncService')
        .then(m => m.supabaseSync.syncClienteToSupabase(clienteDelAutorizado, autorizadosDelCliente))
        .catch(err => console.warn('Error sincronizando edición de autorizado a Supabase:', err));
    }

    return { success: true };
  }

  public async bloquearAutorizado(idAutorizado: number, bloqueado: boolean, esCliente: boolean): Promise<{ success: boolean; message?: string }> {
    const a = this.autorizados.find(x => x.id === Number(idAutorizado));
    if (!a) return { success: false, message: 'Autorizado no encontrado' };

    if (a.parentesco.toLowerCase() === 'titular') {
      return { success: false, message: 'No se puede bloquear al titular' };
    }

    a.bloqueado = bloqueado;
    this.registrarLog(
      esCliente ? 'Cliente' : 'Colmadero',
      esCliente ? 'Cliente' : 'Admin',
      bloqueado ? 'Bloquear Autorizado' : 'Desbloquear Autorizado',
      `ID: ${idAutorizado}, Nombre: ${a.nombre}`
    );
    this.save();

    this.callRemoteApi('bloquearAutorizado', { idAutorizado, bloqueado, esCliente }).catch(() => {});
    const clienteDelAutorizado = this.clientes.find(c => c.id === Number(a.idCliente));
    if (clienteDelAutorizado) {
      const autorizadosDelCliente = this.autorizados.filter(x => x.idCliente === clienteDelAutorizado.id);
      import('./supabaseSyncService')
        .then(m => m.supabaseSync.syncClienteToSupabase(clienteDelAutorizado, autorizadosDelCliente))
        .catch(() => {});
    }

    return { success: true };
  }

  public async eliminarAutorizado(idAutorizado: number, idCliente: number, esCliente: boolean): Promise<{ success: boolean; message?: string }> {
    const idx = this.autorizados.findIndex(x => x.id === Number(idAutorizado));
    if (idx === -1) return { success: false, message: 'Autorizado no encontrado' };

    if (this.autorizados[idx].parentesco.toLowerCase() === 'titular') {
      return { success: false, message: 'No se puede eliminar al titular' };
    }

    const autorizadoEliminado = this.autorizados[idx];
    this.autorizados.splice(idx, 1);
    this.registrarLog(esCliente ? 'Cliente' : 'Colmadero', esCliente ? 'Cliente' : 'Admin', 'Eliminar Autorizado', `ID: ${idAutorizado}`);
    this.save();

    this.callRemoteApi('eliminarAutorizado', { idAutorizado, idCliente, esCliente }).catch(() => {});
    const clienteDelEliminado = this.clientes.find(c => c.id === Number(autorizadoEliminado.idCliente));
    if (clienteDelEliminado) {
      import('./supabaseSyncService')
        .then(m => m.supabaseSync.deleteAutorizadoFromSupabase(clienteDelEliminado.telefono, autorizadoEliminado.nombre))
        .catch(() => {});
    }

    return { success: true };
  }

  // HISTORIAL
  public getHistorialAdmin(): Movimiento[] {
    const clientesActivos = this.tieneBaseSincronizada()
      ? this.clientes
      : this.clientes.filter(c => !this.isClientDeleted(c.id, c.telefono, c.numeroCuenta));
    const mapaClientes = new Map(clientesActivos.map(c => [c.id, c.nombre]));
    const mapaAut = new Map(this.autorizados.map(a => [a.id, a]));

    const movimientosValidos = this.tieneBaseSincronizada()
      ? this.movimientos
      : this.movimientos.filter(m => !this.isClientDeleted(m.idCliente));

    const resultado: Movimiento[] = movimientosValidos.map(m => {
      const dates = formatearFechaHora(m.fechaHora);
      const clienteNombre = mapaClientes.get(m.idCliente) || m.nombreCliente || 'Cliente desconocido';

      let autNombre = m.autorizadoNombre && m.autorizadoNombre !== '-' && m.autorizadoNombre !== 'Desconocido'
        ? m.autorizadoNombre
        : undefined;
      let autParentesco = m.autorizadoParentesco && m.autorizadoParentesco !== '-'
        ? m.autorizadoParentesco
        : undefined;

      if (m.tipo === 'Abono') {
        autNombre = 'Colmado';
        autParentesco = '-';
      } else if (!autNombre) {
        if (m.idAutorizado === -1 || m.idAutorizado === 0) {
          autNombre = clienteNombre;
          autParentesco = 'Titular';
        } else if (m.idAutorizado) {
          const aut = mapaAut.get(m.idAutorizado);
          if (aut && Number(aut.idCliente) === Number(m.idCliente)) {
            autNombre = aut.nombre;
            autParentesco = aut.parentesco || 'Autorizado';
          } else {
            autNombre = clienteNombre;
            autParentesco = 'Titular';
          }
        } else {
          autNombre = clienteNombre;
          autParentesco = 'Titular';
        }
      }

      return {
        ...m,
        nombreCliente: clienteNombre,
        autorizadoNombre: autNombre || clienteNombre,
        autorizadoParentesco: autParentesco || (m.tipo === 'Abono' ? '-' : 'Titular'),
        fechaTexto: dates.fechaTexto,
        fechaLarga: dates.fechaLarga,
        hora: dates.hora
      };
    });

    return resultado.sort((a, b) => {
      const fechaA = new Date(a.fechaHora).getTime();
      const fechaB = new Date(b.fechaHora).getTime();
      const porFecha = (isNaN(fechaB) ? 0 : fechaB) - (isNaN(fechaA) ? 0 : fechaA);
      return porFecha || b.idMov - a.idMov;
    });
  }

  public getGastosDiariosCliente(idCliente: number): DiaGastoCliente[] {
    const clientesActivos = this.tieneBaseSincronizada()
      ? this.clientes
      : this.clientes.filter(c => !this.isClientDeleted(c.id, c.telefono, c.numeroCuenta));
    const mapaClientes = new Map(clientesActivos.map(c => [c.id, c.nombre]));
    const mapaAut = new Map(this.autorizados.map(a => [a.id, a]));
    const diasMap: Record<string, DiaGastoCliente> = {};

    for (const m of this.movimientos) {
      if (Number(m.idCliente) === Number(idCliente)) {
        const fecha = new Date(m.fechaHora);
        const key = fecha.toISOString().split('T')[0];
        const dates = formatearFechaHora(m.fechaHora);
        const clienteNombre = mapaClientes.get(m.idCliente) || m.nombreCliente || 'Cliente desconocido';

        let autNombre = m.autorizadoNombre && m.autorizadoNombre !== '-' && m.autorizadoNombre !== 'Desconocido'
          ? m.autorizadoNombre
          : undefined;
        let autParentesco = m.autorizadoParentesco && m.autorizadoParentesco !== '-'
          ? m.autorizadoParentesco
          : undefined;

        if (m.tipo === 'Abono') {
          autNombre = 'Colmado';
          autParentesco = '-';
        } else if (!autNombre) {
          if (m.idAutorizado === -1 || m.idAutorizado === 0) {
            autNombre = clienteNombre;
            autParentesco = 'Titular';
          } else if (m.idAutorizado) {
            const aut = mapaAut.get(m.idAutorizado);
            if (aut && Number(aut.idCliente) === Number(idCliente)) {
              autNombre = aut.nombre;
              autParentesco = aut.parentesco || 'Autorizado';
            } else {
              autNombre = clienteNombre;
              autParentesco = 'Titular';
            }
          } else {
            autNombre = clienteNombre;
            autParentesco = 'Titular';
          }
        }

        if (!diasMap[key]) {
          diasMap[key] = {
            key,
            fecha: fecha.toLocaleDateString('es-DO', { year: 'numeric', month: 'long', day: 'numeric' }),
            totalFiados: 0,
            totalAbonos: 0,
            movimientos: []
          };
        }

        const monto = m.monto || 0;
        if (m.tipo === 'Fiado') diasMap[key].totalFiados += monto;
        if (m.tipo === 'Abono') diasMap[key].totalAbonos += monto;

        diasMap[key].movimientos.push({
          ...m,
          fechaTexto: dates.fechaTexto,
          fechaLarga: dates.fechaLarga,
          hora: dates.hora,
          autorizadoNombre: autNombre || (m.tipo === 'Abono' ? 'Colmado' : clienteNombre),
          autorizadoParentesco: autParentesco || (m.tipo === 'Abono' ? '-' : 'Titular')
        });
      }
    }

    return Object.values(diasMap).sort((a, b) => b.key.localeCompare(a.key));
  }

  // ESTADISTICAS & LOGS
  public getEstadisticasHoy(): { hoyFiados: number; hoyAbonos: number } {
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);

    let hoyFiados = 0;
    let hoyAbonos = 0;

    for (const m of this.movimientos) {
      const f = new Date(m.fechaHora);
      if (f >= hoy) {
        if (m.tipo === 'Fiado') hoyFiados++;
        if (m.tipo === 'Abono') hoyAbonos++;
      }
    }

    return { hoyFiados, hoyAbonos };
  }

  public getEstadisticasAuditoria(): { totalLogs: number; hoy: number; admin: number } {
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);

    let hoyCount = 0;
    let adminCount = 0;

    const visibleAuditoria = this.developerMode
      ? this.auditoria
      : this.auditoria.filter(
          a =>
            !a.usuario.toLowerCase().includes('marinodavidr06') &&
            !a.detalle.toLowerCase().includes('marinodavidr06') &&
            !a.detalle.toLowerCase().includes('desarrollador')
        );

    for (const a of visibleAuditoria) {
      if (new Date(a.fecha) >= hoy) hoyCount++;
      if (a.tipo === 'Admin') adminCount++;
    }

    return {
      totalLogs: visibleAuditoria.length,
      hoy: hoyCount,
      admin: adminCount
    };
  }

  public getLogsAuditoria(filtros?: { tipo?: string; accion?: string }): AuditoriaLog[] {
    let logs = this.developerMode
      ? [...this.auditoria]
      : this.auditoria.filter(
          l =>
            !l.usuario.toLowerCase().includes('marinodavidr06') &&
            !l.detalle.toLowerCase().includes('marinodavidr06') &&
            !l.detalle.toLowerCase().includes('desarrollador')
        );
    if (filtros && filtros.tipo) {
      logs = logs.filter(l => l.tipo === filtros.tipo);
    }
    if (filtros && filtros.accion) {
      logs = logs.filter(l => l.accion.toLowerCase().includes(filtros.accion!.toLowerCase()));
    }
    return logs.reverse();
  }

  // Reset or export
  public resetToDefault() {
    if (this.demoMode) {
      this.demoClientes = getInitialDemoClientes();
      this.demoAutorizados = getInitialDemoAutorizados();
      this.demoMovimientos = getInitialDemoMovimientos();
      this.demoUsuarios = getInitialDemoUsuarios();
      this.demoAuditoria = [
        {
          id: 1,
          fecha: new Date().toISOString(),
          usuario: 'Administrador Demo',
          tipo: 'Admin',
          accion: 'Restablecer Demo',
          detalle: 'Datos de demostración restablecidos'
        }
      ];
    } else {
      this.realClientes = getInitialClientes();
      this.realAutorizados = getInitialAutorizados();
      this.realMovimientos = getInitialMovimientos();
      this.realUsuarios = getInitialUsuarios();
      this.realAuditoria = getInitialAuditoria();
    }
    this.save();
  }

  public exportDataJson(): string {
    return JSON.stringify(
      {
        clientes: this.clientes,
        autorizados: this.autorizados,
        movimientos: this.movimientos,
        usuarios: this.usuarios,
        auditoria: this.auditoria,
        version: '2.2',
        spreadsheetId: this.getSpreadsheetId()
      },
      null,
      2
    );
  }
}

export const store = new StoreService();
