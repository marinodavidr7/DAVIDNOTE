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
  generarNumeroCuentaCliente,
  esFiadoReal,
  esCompraContado,
  extraerReciboDeMovimiento
} from '../types';
import {
  calcularEstadoPago,
  calcularProximoPago,
  calcularUltimoPagoEsperado,
  getUltimoAbonoCliente,
  formatearFechaHora,
  formatoMoneda,
  parseDiasPago,
  obtenerComponentesFechaRD,
  obtenerFechaLocalIso,
  parsearFechaSegura
} from '../utils/paymentCycle';
import { validarTelefonoRD } from '../utils/phoneValidation';
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient';
import {
  signInStaffSupabase,
  registerStaffSupabase,
  updateStaffPasswordSupabase,
  adminChangeUserPasswordSupabase
} from './supabaseAuthService';
import { generarCodigoQrCliente } from '../utils/qrCode';
import { timeSyncService } from './timeSyncService';
import {
  esEmailValido,
  resolveCachedClientEmail,
  setCachedClientEmail
} from '../utils/clientEmailCache';

function safeParse<T>(key: string, fallback: T): T {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch (e) {
    console.warn(`JSON no válido en ${key}, usando valor inicial:`, e);
    return fallback;
  }
}

const STORAGE_KEY_PREFIX = 'colmado_david_';
const DEMO_STORAGE_KEY_PREFIX = 'colmado_demo_';
const MIGRATION_KEY_CLARIBEL_DEMO = 'colmado_david_migration_v5_claribel_demo';
const SPREADSHEET_ID_DEFAULT = '1Jj7sEsDccarKgC55yMHFrF7ilsO33z2-3asxzRZTiJE';
const DEVELOPER_EMAIL = 'marinodavidr06@de.com';

function uuidToNumeroId(uuid: string): number {
  let hash = 0;
  const texto = String(uuid || '');
  for (let i = 0; i < texto.length; i++) {
    hash = ((hash << 5) - hash + texto.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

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
      numeroCuenta: 'CU-DEMO-161001'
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
      numeroCuenta: 'CU-DEMO-161002'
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
      numeroCuenta: 'CU-DEMO-161003'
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
      numeroCuenta: 'CU-DEMO-161004'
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

/**
 * Motor FIFO cronológico único para movimientos de un cliente (Admin y Portal).
 * Reparte los abonos sobre los fiados reales (esFiadoReal: Fiado que no es compra de contado)
 * del más antiguo al más reciente, reescribe saldoPendiente/montoPagado/pagado y
 * devuelve el saldo total pendiente. El admin y el portal usan exactamente este motor.
 */
export function aplicarFifoMovimientos(movs: Movimiento[]): number {
  const fiados: Movimiento[] = [];
  const abonos: Movimiento[] = [];

  for (const m of movs) {
    if (m.tipo === 'Fiado' && esFiadoReal(m)) {
      m.saldoPendiente = m.monto;
      m.montoPagado = 0;
      m.pagado = false;
      m.fiadosPagadosIds = undefined;
      fiados.push(m);
    } else if (m.tipo === 'Abono') {
      m.fiadosPagadosIds = [];
      abonos.push(m);
    }
  }

  // Aplicar FIFO de los abonos sobre los fiados
  for (const abono of abonos) {
    let abonoRestante = abono.monto;
    const pagadosIds: number[] = [];

    for (const fiado of fiados) {
      if (abonoRestante <= 0) break;
      if ((fiado.saldoPendiente || 0) <= 0) continue;

      const pend = fiado.saldoPendiente || 0;
      const aplicar = Math.min(abonoRestante, pend);

      fiado.saldoPendiente = Math.max(0, Math.round((pend - aplicar) * 100) / 100);
      fiado.montoPagado = Math.round(((fiado.montoPagado || 0) + aplicar) * 100) / 100;
      fiado.pagado = (fiado.saldoPendiente <= 0.009);

      pagadosIds.push(fiado.idMov);

      abonoRestante = Math.round((abonoRestante - aplicar) * 100) / 100;
    }

    abono.fiadosPagadosIds = pagadosIds;
  }

  // El saldo exacto del cliente es la suma de los saldos pendientes de sus fiados
  const nuevoSaldo = fiados.reduce((acc, f) => acc + (f.saldoPendiente || 0), 0);
  return Math.max(0, Math.round(nuevoSaldo * 100) / 100);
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

// Resultado de la auditoría/recálculo masivo de saldos (cliente, vista y remota usan este formato).
export interface ClienteAuditadoSaldo {
  idCliente: number;
  nombre: string;
  fiadosTotal: number;
  abonosTotal: number;
  saldoAnterior: number;
  saldoNuevo: number;
  diferencia: number;
}
export interface AuditoriaSaldosMasivoResultado {
  revisados: number;
  corregidos: ClienteAuditadoSaldo[];
  errores: string[];
  origen?: 'local' | 'rpc' | 'fallback';
}

class StoreService {
  private demoMode: boolean = false;
  private developerMode: boolean = false;
  private realClientes: Cliente[] = [];
  private realAutorizados: Autorizado[] = [];
  private realMovimientos: Movimiento[] = [];
  private realAuditoria: AuditoriaLog[] = [];
  private realUsuarios: Usuario[] = [];
  private realDatosColmado: DatosColmado = getInitialDatosColmado();
  private recentlyCreatedMovUuids = new Map<string, number>();
  private recentlyDeletedMovUuids = new Map<string, number>();
  private recentlyUpdatedMovs = new Map<
    string,
    { monto: number; observaciones: string; pagado: boolean; montoPagado: number; saldoPendiente: number; at: number }
  >();
  private hasSavedDemoOnce: boolean = false;
  private lastPosVentasRawSynced: string | null = null;
  private lastPosMovCount: number = -1;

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

  private webAppUrl: string = '';
  private offlineQueue: { id: string; action: string; payload: Record<string, any>; timestamp: string }[] = [];
  private deletedClientIds: number[] = [...DEFAULT_DELETED_CLIENT_IDS];
  private deletedClientPhones: string[] = [...DEFAULT_DELETED_CLIENT_PHONES];
  private deletedClientAccounts: string[] = [];

  public isEnforcedDemo(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      const host = (window.location.hostname || '').toLowerCase();
      // Subdominio exacto solicitado por el usuario: colmappdemo.cloud.run
      if (
        host === 'colmappdemo.cloud.run' ||
        host.startsWith('colmappdemo.') ||
        host.includes('colmappdemo')
      ) {
        return true;
      }
    } catch {}
    return false;
  }

  public isDemoSession(): boolean {
    if (this.isEnforcedDemo()) return true;
    return this.demoMode;
  }

  public setDemoSession(isDemo: boolean) {
    if (this.isEnforcedDemo()) {
      // Bloqueo estricto: en el subdominio demo está PROHIBIDO desactivar la demo
      this.demoMode = true;
      return;
    }
    this.demoMode = isDemo;
    try {
      localStorage.setItem(STORAGE_KEY_PREFIX + 'is_demo_session', isDemo ? 'true' : 'false');
    } catch {}
  }

  public isDeveloperSession(): boolean {
    if (this.isEnforcedDemo()) return false;
    return this.developerMode;
  }

  public setDeveloperSession(isDev: boolean) {
    if (this.isEnforcedDemo()) {
      this.developerMode = false;
      return;
    }
    this.developerMode = isDev;
    try {
      localStorage.setItem(STORAGE_KEY_PREFIX + 'is_dev_session', isDev ? 'true' : 'false');
    } catch {}
  }

  public canAdminManageRecords(): boolean {
    if (this.tienePortalActivo()) return false;
    if (this.developerMode) return true;
    const active = this.getActiveAdminUser();
    return active.rol === 'Admin' || active.rol === 'Desarrollador';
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
      // Auto background sync con Supabase cada 60 segundos (solo visible y fuera de demo/portal)
      setInterval(() => {
        if (
          navigator.onLine &&
          !this.demoMode &&
          !this.tienePortalActivo() &&
          (typeof document === 'undefined' || !document.hidden)
        ) {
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
    const prevEmailPorId = new Map<number, string>();
    const prevEmailPorTel = new Map<string, string>();
    for (const prevCli of this.realClientes) {
      if (prevCli.email) {
        prevEmailPorId.set(Number(prevCli.id), prevCli.email);
        const telKey = (prevCli.telefono || '').replace(/[^0-9]/g, '');
        if (telKey) prevEmailPorTel.set(telKey, prevCli.email);
      }
    }

    const clientesLimpios = clientes
      .filter(cli => !esClienteDemoRemoto(cli))
      .map(cli => {
        const telKey = (cli.telefono || '').replace(/[^0-9]/g, '');
        const emailResuelto =
          cli.email ||
          resolveCachedClientEmail({ uuid: cli.uuid, telefono: cli.telefono, id: cli.id }) ||
          prevEmailPorId.get(Number(cli.id)) ||
          (telKey ? prevEmailPorTel.get(telKey) : undefined);
        return emailResuelto ? { ...cli, email: emailResuelto } : cli;
      });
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

    // Preservar movimientos creados offline (sin UUID) o cuyo UUID sigue pendiente/en tránsito hacia Supabase.
    // Si un movimiento ya tenía UUID confirmado en remoto y fue eliminado luego, no debe resucitar.
    const remoteMovUuids = new Set(movimientos.map(m => m.uuid).filter((u): u is string => Boolean(u)));
    for (const remoteUuid of remoteMovUuids) {
      this.recentlyCreatedMovUuids.delete(remoteUuid);
    }
    const offlineQueuedUuids = new Set<string>();
    try {
      const rawQueue = typeof localStorage !== 'undefined' ? localStorage.getItem('colmado_supabase_offline_movs') : null;
      if (rawQueue) {
        const parsedQueue = JSON.parse(rawQueue);
        if (Array.isArray(parsedQueue)) {
          for (const item of parsedQueue) {
            if (item?.mov?.uuid) offlineQueuedUuids.add(String(item.mov.uuid));
          }
        }
      }
    } catch {}
    const nowMs = Date.now();
    const remoteMovKeys = new Set(movimientos.map(m => `${m.idCliente}|${m.monto}|${m.fechaHora}`));
    const localesPendientesMov = this.realMovimientos.filter(lm => {
      if (!idsValidos.has(Number(lm.idCliente))) return false;
      if (lm.uuid && remoteMovUuids.has(lm.uuid)) return false;
      if (remoteMovKeys.has(`${lm.idCliente}|${lm.monto}|${lm.fechaHora}`)) return false;
      if (!lm.uuid) return true;
      if (offlineQueuedUuids.has(lm.uuid)) return true;
      const createdAt = this.recentlyCreatedMovUuids.get(lm.uuid);
      return typeof createdAt === 'number' && nowMs - createdAt < 30000;
    });

    const offlineDeleteUuids = new Set<string>();
    try {
      const rawDelQueue = typeof localStorage !== 'undefined' ? localStorage.getItem('colmado_supabase_offline_mov_deletes') : null;
      if (rawDelQueue) {
        const parsedDel = JSON.parse(rawDelQueue);
        if (Array.isArray(parsedDel)) {
          for (const item of parsedDel) {
            if (item?.uuid) offlineDeleteUuids.add(String(item.uuid));
          }
        }
      }
    } catch {}

    const remoteMovsNormalizados = movimientos
      .filter(mov => {
        if (!idsValidos.has(Number(mov.idCliente))) return false;
        if (mov.uuid) {
          if (offlineDeleteUuids.has(mov.uuid)) return false;
          const deletedAt = this.recentlyDeletedMovUuids.get(mov.uuid);
          if (typeof deletedAt === 'number') {
            if (nowMs - deletedAt < 30000) return false;
            this.recentlyDeletedMovUuids.delete(mov.uuid);
          }
        }
        return true;
      })
      .map(mov => {
        if (!mov.uuid) return mov;
        const pendingPatch = this.recentlyUpdatedMovs.get(mov.uuid);
        if (!pendingPatch) return mov;
        if (Math.abs(mov.monto - pendingPatch.monto) < 0.01 || nowMs - pendingPatch.at > 20000) {
          this.recentlyUpdatedMovs.delete(mov.uuid);
          return mov;
        }
        return {
          ...mov,
          monto: pendingPatch.monto,
          observaciones: pendingPatch.observaciones,
          pagado: pendingPatch.pagado,
          montoPagado: pendingPatch.montoPagado,
          saldoPendiente: pendingPatch.saldoPendiente
        };
      });

    this.realMovimientos = [...remoteMovsNormalizados, ...localesPendientesMov];

    // Recalcular saldo de cada cliente en un solo barrido O(C + M)
    this.recalcularSaldosYUltimosAbonosBatch(this.realClientes);

    // Filtrar deletedClientIds preservando exclusión si el cliente aún no se borró en Supabase
    const remoteIds = new Set(clientesLimpios.map(cli => Number(cli.id)));
    this.deletedClientIds = this.deletedClientIds.filter(id => remoteIds.has(id));
    this.deletedClientPhones = this.deletedClientPhones.filter(tel => clientesLimpios.some(c => c.telefono === tel));

    if (usuarios && usuarios.length > 0) {
      // El rol viene de usuarios.rol en Supabase; no se promueve ni reinyecta ningún usuario fijo.
      this.realUsuarios = usuarios;
    }

    if (!this.demoMode) {
      this.asegurarTitularesBatch(this.realClientes);
    }

    this.save();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('colmado_store_updated'));
    }
  }

  public async hydrateFromCache(): Promise<boolean> {
    if (this.demoMode) return false;
    try {
      const syncMod = await import('./supabaseSyncService');
      return await syncMod.supabaseSync.hydrateCoreFromCache();
    } catch {
      return false;
    }
  }

  public async loadDataFromSupabase(): Promise<void> {
    if (this.demoMode) return;
    try {
      const syncMod = await import('./supabaseSyncService');
      if (this.realClientes.length === 0) {
        await syncMod.supabaseSync.hydrateCoreFromCache();
      }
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
            if (emailNorm === 'admin@colmado.com') {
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
            cli.codigoQR = generarCodigoQrCliente();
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
            mov.observaciones !== 'Ajuste desarrollador' &&
            !['Arroz, aceite, salami y pan', 'Compra de la semana', 'Víveres y embutidos', 'Queso y jugos', 'Desayuno y refrescos', 'Pago completo de deuda anterior'].includes(mov.observaciones) &&
            !mov.uuid?.endsWith('-resta') &&
            !mov.codigo?.endsWith('-R') &&
            !mov.observaciones?.includes('Pendiente del abono pasado (Resta de ticket')
        );
        if (this.realMovimientos.length === 0 && !tieneBaseRemota) {
          this.realMovimientos = getInitialMovimientos();
        }

        // Recalcular saldo exacto para todos los clientes en un solo barrido O(C + M)
        this.recalcularSaldosYUltimosAbonosBatch(this.realClientes);

        // Corregir fechas futuras anómalas causadas por el antiguo desfase artificial de +16h
        const ahoraReal = Date.now();
        let movimientosCorregidos = false;
        this.realMovimientos.forEach(mov => {
          if (mov.fechaHora) {
            const ts = new Date(mov.fechaHora).getTime();
            if (!isNaN(ts) && ts > ahoraReal + 10 * 60 * 1000) {
              mov.fechaHora = new Date(ahoraReal).toISOString();
              movimientosCorregidos = true;
            }
          }
        });
        if (movimientosCorregidos && typeof localStorage !== 'undefined') {
          try {
            localStorage.setItem(STORAGE_KEY_PREFIX + 'movimientos', JSON.stringify(this.realMovimientos));
          } catch {}
        }

        const aud = localStorage.getItem(STORAGE_KEY_PREFIX + 'auditoria');
        this.realAuditoria = aud ? JSON.parse(aud) : getInitialAuditoria();

        // Cargar datos Demo
        const dc = localStorage.getItem(DEMO_STORAGE_KEY_PREFIX + 'clientes');
        this.demoClientes = dc ? JSON.parse(dc) : getInitialDemoClientes();
        if (this.demoClientes.length === 0) {
          this.demoClientes = getInitialDemoClientes();
        }

        // Sanitización rigurosa: los clientes demo nunca deben usar la serie real CU-27001-
        let demoCuentasMigradas = false;
        this.demoClientes = this.demoClientes.map((cli, idx) => {
          if (!cli.numeroCuenta || cli.numeroCuenta.startsWith('CU-27001-')) {
            demoCuentasMigradas = true;
            return {
              ...cli,
              numeroCuenta: `CU-DEMO-16100${(idx % 9) + 1}`
            };
          }
          return cli;
        });
        if (demoCuentasMigradas && typeof localStorage !== 'undefined') {
          try {
            localStorage.setItem(DEMO_STORAGE_KEY_PREFIX + 'clientes', JSON.stringify(this.demoClientes));
          } catch {}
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
            password: '',
            rol: 'Admin',
            activo: true,
            cargo: 'Administrador General',
            telefono: '829-555-0101',
            fechaCreacion: new Date().toISOString()
          });
        } else {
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
          filteredDemoUsers[demoAdminIdx].rol = 'Admin';
          filteredDemoUsers[demoAdminIdx].activo = true;
        }
        this.demoUsuarios = filteredDemoUsers;
      }

      // El modo desarrollador nunca se restaura desde localStorage: se activa
      // únicamente tras verificar la sesión de Supabase (ver App.tsx).
      const savedDemoFlag = localStorage.getItem(STORAGE_KEY_PREFIX + 'is_demo_session');
      const savedAdmin = localStorage.getItem('colmado_current_admin_user');

      this.developerMode = false;
      this.demoMode = savedDemoFlag === 'true';

      if (savedAdmin) {
        try {
          const parsed = JSON.parse(savedAdmin);
          const em = (parsed?.email || '').trim().toLowerCase();
          this.demoMode = em.endsWith('@demo.com') || savedDemoFlag === 'true';
        } catch {
          this.demoMode = savedDemoFlag === 'true';
        }
      }

      const dCol = localStorage.getItem(STORAGE_KEY_PREFIX + 'datos_colmado');
      this.realDatosColmado = dCol ? JSON.parse(dCol) : getInitialDatosColmado();

      const ddCol = localStorage.getItem(DEMO_STORAGE_KEY_PREFIX + 'datos_colmado');
      this.demoDatosColmado = ddCol ? JSON.parse(ddCol) : getInitialDatosColmado();

      this.webAppUrl = localStorage.getItem(STORAGE_KEY_PREFIX + 'webapp_url') || '';
      this.save();
    } catch (err) {
      console.warn('Advertencia en carga de storeService, preservando datos en memoria:', err);
    }
  }

  private save() {
    try {
      // El PIN nunca se persiste en localStorage: solo vive en memoria durante la sesión.
      const clientesSinPin = JSON.stringify(this.realClientes, (clave, valor) =>
        clave === 'pin' ? undefined : valor
      );
      localStorage.setItem(STORAGE_KEY_PREFIX + 'clientes', clientesSinPin);
      localStorage.setItem(STORAGE_KEY_PREFIX + 'autorizados', JSON.stringify(this.realAutorizados));
      localStorage.setItem(STORAGE_KEY_PREFIX + 'movimientos', JSON.stringify(this.realMovimientos));
      // auditoria y usuarios NO se persisten en localStorage (viven en Supabase);
      localStorage.removeItem(STORAGE_KEY_PREFIX + 'auditoria');
      localStorage.removeItem(STORAGE_KEY_PREFIX + 'usuarios');
      localStorage.setItem(STORAGE_KEY_PREFIX + 'datos_colmado', JSON.stringify(this.realDatosColmado));
      localStorage.setItem(STORAGE_KEY_PREFIX + 'deleted_client_ids', JSON.stringify(this.deletedClientIds));
      localStorage.setItem(STORAGE_KEY_PREFIX + 'deleted_client_phones', JSON.stringify(this.deletedClientPhones));
      localStorage.setItem(STORAGE_KEY_PREFIX + 'deleted_client_accounts', JSON.stringify(this.deletedClientAccounts));

      if (this.demoMode || !this.hasSavedDemoOnce) {
        localStorage.setItem(DEMO_STORAGE_KEY_PREFIX + 'clientes', JSON.stringify(this.demoClientes));
        localStorage.setItem(DEMO_STORAGE_KEY_PREFIX + 'autorizados', JSON.stringify(this.demoAutorizados));
        localStorage.setItem(DEMO_STORAGE_KEY_PREFIX + 'movimientos', JSON.stringify(this.demoMovimientos));
        localStorage.removeItem(DEMO_STORAGE_KEY_PREFIX + 'auditoria');
        localStorage.removeItem(DEMO_STORAGE_KEY_PREFIX + 'usuarios');
        localStorage.setItem(DEMO_STORAGE_KEY_PREFIX + 'datos_colmado', JSON.stringify(this.demoDatosColmado));
        this.hasSavedDemoOnce = true;
      }
    } catch (e: any) {
      console.warn('Error saving to localStorage:', e);
      if (typeof window !== 'undefined') {
        const isQuota = e?.name === 'QuotaExceededError' || e?.code === 22 || e?.code === 1014;
        window.dispatchEvent(
          new CustomEvent('colmado_storage_error', {
            detail: {
              error: isQuota ? 'Espacio de almacenamiento local lleno (QuotaExceeded).' : e?.message,
              isQuotaExceeded: isQuota
            }
          })
        );
      }
    }
  }

  // Borrado de datos sensibles en localStorage al cerrar sesión.
  // La app sigue operativa contra Supabase; los datos se rehidratarán en el próximo login.
  public purgarDatosSensiblesLocales(): void {
    try {
      const keys = [
        'clientes', 'movimientos', 'auditoria', 'autorizados', 'usuarios',
        'deleted_client_ids', 'deleted_client_phones', 'deleted_client_accounts',
        'initialized', 'colmado_current_view'
      ];
      for (const k of keys) {
        try { localStorage.removeItem(STORAGE_KEY_PREFIX + k); } catch {}
        try { localStorage.removeItem(DEMO_STORAGE_KEY_PREFIX + k); } catch {}
      }
      try { localStorage.removeItem('colmapp_persistent_session'); } catch {}
      try { localStorage.removeItem('colmapp_colmadero_jwt'); } catch {}
      try { localStorage.removeItem('colmado_current_admin_user'); } catch {}
      this.realClientes = [];
      this.realMovimientos = [];
      this.realAuditoria = [];
      this.realUsuarios = [];
      this.deletedClientIds = [];
      this.deletedClientPhones = [];
      this.deletedClientAccounts = [];
    } catch (e) {
      console.warn('purgarDatosSensiblesLocales:', e);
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
            pin: String(c.pin || prev?.pin || ''),
            saldo: parseFloat(c.saldo) || 0,
            limite: parseFloat(c.limite) || 5000,
            diasPago: diasNorm,
            codigoQR: c.codigoQR || prev?.codigoQR || generarCodigoQrCliente(),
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

    if (this.isEnforcedDemo()) {
      return {
        success: false,
        message: 'Este subdominio es de demostración pública. Solo se permite el acceso con la cuenta demo (demo@colmado.com / demo123).'
      };
    }

    // Personal real: la fuente de verdad es Supabase Auth + tabla usuarios.
    const authResult = await signInStaffSupabase(eB, pB);

    if (!authResult.success || !authResult.usuario) {
      this.registrarLog('Desconocido', 'Admin', 'Login Fallido', `Supabase Auth: ${email} - ${authResult.message || 'sin detalle'}`);
      return { success: false, message: authResult.message || 'Credenciales incorrectas.' };
    }

    const usuario = authResult.usuario;
    const esDesarrollador = usuario.rol === 'Desarrollador';

    if (esDesarrollador) {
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

    return cleanReal;
  }

  public getUsuarioById(id: number): Usuario | undefined {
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
          'Crear, editar y eliminar clientes, autorizados y productos (con registro en Auditoría)',
          'Editar y eliminar fiados/abonos con recálculo de saldo y registro obligatorio en Auditoría',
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
          descripcion: 'Superusuario invisible para los administradores. Posee acceso exclusivo a las APIs sensibles (Supabase DB, Google Sheets API, Generador APK) y control absoluto sobre todos los usuarios.',
          badgeColor: 'text-amber-800 bg-amber-100 border-amber-300',
          badgeBg: 'bg-amber-600',
          nivelAcceso: 'Super',
          permisos: [
            'Invisible en Usuarios y Roles y en Auditoría para cualquier Administrador',
            'Acceso exclusivo a Base de Datos Supabase y Google Sheets API',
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
          const res = await registerStaffSupabase(
            nuevoUsuario.email,
            nuevoUsuario.password || '1234',
            nuevoUsuario.nombre,
            nuevoUsuario.rol
          );
          if (!res.success) {
            console.warn('Supabase registerStaffSupabase aviso:', res.message);
          } else if (res.authUserId) {
            nuevoUsuario.uuid = res.authUserId;
            this.save();
          }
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

    if (!this.demoMode && isSupabaseConfigured) {
      try {
        const updatePayload: Record<string, any> = {
          nombre: user.nombre,
          email: user.email,
          rol: user.rol === 'Desarrollador' ? 'Admin' : user.rol,
          activo: user.activo
        };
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

    if (!this.demoMode && isSupabaseConfigured) {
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
    if (!this.demoMode && isSupabaseConfigured) {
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

    const user = this.usuarios.find(u => Number(u.id) === idNum);
    if (!user) {
      return { success: false, message: 'Usuario no encontrado.' };
    }

    user.password = passLimpio;
    this.save();

    if (!this.demoMode) {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const activeUserId = sessionData.session?.user?.id;
        const targetUserId = user.uuid;

        if (activeUserId && targetUserId && activeUserId === targetUserId) {
          // El usuario cambia su propia contraseña en su sesión activa
          await updateStaffPasswordSupabase(passLimpio);
        } else if (targetUserId) {
          // El Administrador cambia la contraseña de otro colaborador mediante RPC seguro
          const rpcRes = await adminChangeUserPasswordSupabase(targetUserId, passLimpio);
          if (!rpcRes.success) {
            console.warn('Aviso cambio de contraseña vía RPC:', rpcRes.message);
          }
        } else {
          await updateStaffPasswordSupabase(passLimpio);
        }
      } catch (err) {
        console.warn('Fallo de red actualizando contraseña en Supabase Auth:', err);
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

  // ---------------------------------------------------------------------------
  // Portal del cliente: credenciales y persistencia segura
  // ---------------------------------------------------------------------------
  private static readonly CLIENT_SESSION_STORAGE_KEY = 'colmado_client_session';
  private portalCredenciales: { telefono: string; pin: string } | null = null;
  private portalClienteId: number | null = null;
  private portalAutorizadoUuids = new Map<number, string>();

  public savePortalSession(telefono: string, pin: string): void {
    const cleanTel = telefono.replace(/[^0-9]/g, '');
    const cleanPin = pin.trim();
    // El PIN vive SOLO en memoria durante la sesión SPA; jamás persiste en disco/localStorage.
    this.portalCredenciales = { telefono: cleanTel, pin: cleanPin };
    try {
      const payload = JSON.stringify({
        telefono: cleanTel,
        savedAt: Date.now()
      });
      localStorage.setItem(StoreService.CLIENT_SESSION_STORAGE_KEY, btoa(payload));
    } catch (e) {
      console.warn('Error guardando persistencia de sesión cliente:', e);
    }
  }

  public getPersistedPortalSession(): { telefono: string } | null {
    try {
      const raw = localStorage.getItem(StoreService.CLIENT_SESSION_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(atob(raw));
      // Solo se persiste el teléfono (para prellenar el login); el PIN nunca persiste.
      if (parsed && typeof parsed.telefono === 'string' && parsed.telefono) {
        return { telefono: parsed.telefono };
      }
    } catch {
      try {
        localStorage.removeItem(StoreService.CLIENT_SESSION_STORAGE_KEY);
      } catch {}
    }
    return null;
  }

  public tienePortalActivo(): boolean {
    return !!this.portalCredenciales;
  }

  public clearPortalSession(): void {
    this.portalCredenciales = null;
    try {
      localStorage.removeItem(StoreService.CLIENT_SESSION_STORAGE_KEY);
      localStorage.removeItem('colmado_current_client_id');
    } catch {}
    if (this.portalClienteId !== null) {
      const id = this.portalClienteId;
      this.realClientes = this.realClientes.filter(c => Number(c.id) !== id);
      this.realMovimientos = this.realMovimientos.filter(m => Number(m.idCliente) !== id);
      this.realAutorizados = this.realAutorizados.filter(a => Number(a.idCliente) !== id);
      this.portalClienteId = null;
      this.portalAutorizadoUuids.clear();
      this.save();
    }
  }

  public verificarPinCliente(clienteId: number, pinIngresado: string): boolean {
    const pinLimpio = pinIngresado.trim();
    if (!pinLimpio) return false;

    // 1. Credenciales activas del portal
    if (this.portalCredenciales && this.portalCredenciales.pin.trim() === pinLimpio) {
      return true;
    }

    // 2. Cliente en la lista regular
    const cli = this.clientes.find(c => c.id === Number(clienteId));
    if (cli && cli.pin && cli.pin.trim() === pinLimpio) {
      return true;
    }

    // 3. Cliente de demo
    const demoCli = this.demoClientes.find(c => c.id === Number(clienteId));
    if (demoCli && demoCli.pin && demoCli.pin.trim() === pinLimpio) {
      return true;
    }

    return false;
  }

  public getClienteById(id: number): ClienteCalculado | null {
    const raw = this.clientes.find(c => Number(c.id) === Number(id));
    if (!raw) return null;
    return this.calcularClientePortal(raw, this.movimientos);
  }

  private calcularClientePortal(c: Cliente, movimientos: Movimiento[]): ClienteCalculado {
    const hoy = new Date();
    const movsCliente = movimientos.filter(m => Number(m.idCliente) === Number(c.id));
    const ultimoAbono = getUltimoAbonoCliente(c.id, movsCliente);

    // Calcular el saldo efectivo a partir de los movimientos reales del cliente
    const fiados = movsCliente.filter(m => m.tipo === 'Fiado');
    const saldoCalculado = fiados.reduce(
      (acc, f) => acc + (f.saldoPendiente !== undefined ? f.saldoPendiente : (f.pagado ? 0 : f.monto)),
      0
    );
    const saldoEfectivo = movsCliente.length === 0 ? 0 : Math.max(0, Math.round(saldoCalculado * 100) / 100);

    let numCuenta = c.numeroCuenta || generarNumeroCuentaCliente(c.id, this.isDemoSession());
    if (this.isDemoSession() && numCuenta.startsWith('CU-27001-')) {
      numCuenta = numCuenta.replace('CU-27001-', 'CU-DEMO-');
    }

    return {
      ...c,
      numeroCuenta: numCuenta,
      saldo: saldoEfectivo,
      disponible: c.limite > 0 ? Math.max(0, c.limite - saldoEfectivo) : Infinity,
      alLimite: c.limite > 0 && saldoEfectivo >= c.limite,
      ultimoAbono: ultimoAbono ? ultimoAbono.toISOString() : null,
      estadoPago: calcularEstadoPago(saldoEfectivo, ultimoAbono, c.diasPago, hoy),
      proximoPago: calcularProximoPago(c.diasPago, hoy).toISOString(),
      ultimoPagoEsperado: calcularUltimoPagoEsperado(c.diasPago, hoy).toISOString()
    };
  }

  /** Vuelca en el store lo que devuelve portal_dashboard (cliente + movimientos + autorizados). */
  private aplicarPortal(datos: any): ClienteCalculado | null {
    const jsonCliente = datos?.cliente;
    if (!jsonCliente) return null;

    const clienteId = uuidToNumeroId(String(jsonCliente.id));
    const dias = Array.isArray(jsonCliente.dias_pago)
      ? jsonCliente.dias_pago.join(',')
      : (jsonCliente.dias_pago || '15,30');

    const cliente: Cliente = {
      id: clienteId,
      uuid: String(jsonCliente.id),
      nombre: jsonCliente.nombre || 'Cliente',
      apodo: jsonCliente.apodo || undefined,
      telefono: String(jsonCliente.telefono || ''),
      pin: this.portalCredenciales?.pin || '',
      saldo: Number(jsonCliente.saldo) || 0,
      limite: Number(jsonCliente.limite) || 0,
      diasPago: dias,
      bloqueada: !!jsonCliente.bloqueada,
      numeroCuenta: jsonCliente.numero_cuenta || undefined,
      nfcUid: jsonCliente.nfc_uid || undefined,
      codigoQR: jsonCliente.codigo_qr || undefined
    };

    const movimientos: Movimiento[] = (datos.movimientos || []).map((m: any) => ({
      idMov: uuidToNumeroId(String(m.codigo || '')),
      idCliente: clienteId,
      idAutorizado: null,
      tipo: m.tipo === 'Abono' ? 'Abono' : 'Fiado',
      monto: Number(m.monto) || 0,
      fechaHora: m.fecha_hora,
      observaciones: m.observaciones || '',
      pagado: m.pagado === null ? undefined : !!m.pagado,
      montoPagado: m.monto_pagado === null ? undefined : Number(m.monto_pagado),
      saldoPendiente: m.saldo_pendiente === null ? undefined : Number(m.saldo_pendiente),
      uuid: m.codigo || undefined,
      codigo: m.codigo || undefined
    }));

    const autorizados: Autorizado[] = (datos.autorizados || []).map((a: any) => {
      const idNum = uuidToNumeroId(String(a.id));
      this.portalAutorizadoUuids.set(idNum, String(a.id));
      return {
        id: idNum,
        idCliente: clienteId,
        nombre: a.nombre || 'Autorizado',
        parentesco: a.parentesco || 'Autorizado',
        telefono: a.telefono || undefined,
        bloqueado: !!a.bloqueado
      };
    });

    if (!autorizados.some(a => normalizarComparacion(a.parentesco) === 'titular')) {
      autorizados.unshift({
        id: uuidToNumeroId(`titular-${clienteId}`),
        idCliente: clienteId,
        nombre: cliente.nombre,
        parentesco: 'Titular',
        telefono: cliente.telefono
      });
    }

    this.portalClienteId = clienteId;
    this.realClientes = [...this.realClientes.filter(c => Number(c.id) !== clienteId), cliente];
    this.realMovimientos = [
      ...this.realMovimientos.filter(m => Number(m.idCliente) !== clienteId),
      ...movimientos
    ];
    this.realAutorizados = [
      ...this.realAutorizados.filter(a => Number(a.idCliente) !== clienteId),
      ...autorizados
    ];
    this.save();

    return this.calcularClientePortal(cliente, movimientos);
  }

  /** Relee el dashboard del portal con las credenciales en memoria. */
  public async refrescarPortal(): Promise<ClienteCalculado | null> {
    if (!isSupabaseConfigured || !this.portalCredenciales) return null;
    try {
      const { data, error } = await supabase.rpc('portal_dashboard', {
        p_telefono: this.portalCredenciales.telefono,
        p_pin: this.portalCredenciales.pin
      });
      if (error || !data) return null;
      return this.aplicarPortal(data);
    } catch {
      return null;
    }
  }

  private async portalGestionarAutorizado(
    accion: 'crear' | 'editar' | 'bloquear' | 'eliminar',
    campos: { uuid?: string; nombre?: string; parentesco?: string; telefono?: string; bloqueado?: boolean } = {}
  ): Promise<{ ok: boolean; message?: string; autorizado?: any }> {
    if (!isSupabaseConfigured) {
      return { ok: false, message: 'Supabase no está configurado. La gestión de autorizados en el portal requiere conexión con la base de datos.' };
    }
    if (!this.portalCredenciales) {
      return { ok: false, message: 'La sesión del portal expiró. Vuelve a iniciar sesión.' };
    }
    try {
      const { data, error } = await supabase.rpc('portal_gestionar_autorizado', {
        p_telefono: this.portalCredenciales.telefono,
        p_pin: this.portalCredenciales.pin,
        p_accion: accion,
        p_autorizado_id: campos.uuid ?? null,
        p_nombre: campos.nombre ?? null,
        p_parentesco: campos.parentesco ?? null,
        p_telefono_autorizado: campos.telefono ?? null,
        p_bloqueado: campos.bloqueado ?? null
      });
      if (error) {
        return { ok: false, message: 'No se pudo actualizar el autorizado en el servidor.' };
      }
      const resultado = data as any;
      return { ok: !!resultado?.ok, message: resultado?.message, autorizado: resultado?.autorizado };
    } catch {
      return { ok: false, message: 'Sin conexión con el servidor. Intenta de nuevo.' };
    }
  }

  public async loginCliente(telefono: string, pin: string): Promise<{ encontrado: boolean; mensaje?: string; cliente?: ClienteCalculado }> {
    const telLimpio = telefono.toString().replace(/[^0-9]/g, '');
    const pinLimpio = pin.toString().trim();

    this.setDeveloperSession(false);

    // Clientes de demostración (datos aislados, sin backend)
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

      this.portalCredenciales = { telefono: telLimpio, pin: pinLimpio };
      this.portalClienteId = demoCli.id;
      const calculado = this.calcularClientePortal(demoCli, this.demoMovimientos);
      this.registrarLog(demoCli.nombre, 'Cliente', 'Login Cliente Demo Exitoso', `Tel: ${telefono}`);
      return { encontrado: true, cliente: calculado };
    }

    if (this.isEnforcedDemo()) {
      return {
        encontrado: false,
        mensaje: 'Este subdominio es de demostración pública. Utilice los teléfonos de prueba (ej. 8090000001 / PIN 1234).'
      };
    }

    // Modo offline / local cuando Supabase no está configurado
    if (!isSupabaseConfigured) {
      this.setDemoSession(false);
      const localCli = this.realClientes.find(cli => {
        const cTel = (cli.telefono || '').toString().replace(/[^0-9]/g, '');
        return cTel === telLimpio && String(cli.pin || '').trim() === pinLimpio;
      });
      if (localCli) {
        this.portalCredenciales = { telefono: telLimpio, pin: pinLimpio };
        this.portalClienteId = localCli.id;
        const movs = this.realMovimientos.filter(m => Number(m.idCliente) === Number(localCli.id));
        const calculado = this.calcularClientePortal(localCli, movs);
        this.registrarLog(localCli.nombre, 'Cliente', 'Login Cliente Local Exitoso', `Tel: ${telefono}`);
        return { encontrado: true, cliente: calculado };
      }
      this.portalCredenciales = null;
      this.registrarLog('Desconocido', 'Cliente', 'Login Cliente Fallido (Local)', `Tel: ${telefono}`);
      return { encontrado: false, mensaje: 'Teléfono o PIN incorrecto (Modo Local/Offline).' };
    }

    this.setDemoSession(false);
    this.portalCredenciales = { telefono: telLimpio, pin: pinLimpio };

    try {
      const { data, error } = await supabase.rpc('portal_dashboard', {
        p_telefono: telLimpio,
        p_pin: pinLimpio
      });

      if (!error) {
        if (data && (data as any).bloqueado_intentos) {
          this.portalCredenciales = null;
          this.registrarLog('Desconocido', 'Cliente', 'Login Cliente Bloqueado por Intentos', `Tel: ${telefono}`);
          return {
            encontrado: false,
            mensaje: (data as any).message || 'Demasiados intentos fallidos. Espera 15 minutos o solicita al colmado que actualice tu PIN.'
          };
        }
        const cliente = data ? this.aplicarPortal(data) : null;
        if (!cliente) {
          this.portalCredenciales = null;
          this.registrarLog('Desconocido', 'Cliente', 'Login Cliente Fallido', `Tel: ${telefono}`);
          return { encontrado: false, mensaje: 'Teléfono o PIN incorrecto' };
        }
        this.registrarLog(cliente.nombre, 'Cliente', 'Login Cliente Exitoso', `Tel: ${telefono}`);
        return { encontrado: true, cliente };
      }

      // Si portal_dashboard aún no está desplegado, se intenta el RPC básico.
      if (error.code !== 'PGRST202') {
        this.portalCredenciales = null;
        this.registrarLog('Desconocido', 'Cliente', 'Login Cliente Fallido', `Tel: ${telefono} - ${error.message}`);
        return { encontrado: false, mensaje: 'No se pudo validar el PIN en línea. Intenta de nuevo.' };
      }

      const { data: fila, error: errorBasico } = await supabase.rpc('portal_consultar_cliente', {
        p_pin: pinLimpio,
        p_telefono: telLimpio
      });

      if (errorBasico) {
        this.portalCredenciales = null;
        this.registrarLog('Desconocido', 'Cliente', 'Login Cliente Fallido', `Tel: ${telefono} - ${errorBasico.message}`);
        return { encontrado: false, mensaje: 'No se pudo validar el PIN en línea. Intenta de nuevo.' };
      }

      const remoto = Array.isArray(fila) ? fila[0] : fila;
      if (!remoto) {
        this.portalCredenciales = null;
        this.registrarLog('Desconocido', 'Cliente', 'Login Cliente Fallido', `Tel: ${telefono}`);
        return { encontrado: false, mensaje: 'Teléfono o PIN incorrecto' };
      }

      const cliente = this.aplicarPortal({ cliente: remoto, movimientos: [], autorizados: [] });
      if (!cliente) {
        this.portalCredenciales = null;
        return { encontrado: false, mensaje: 'Teléfono o PIN incorrecto' };
      }

      this.registrarLog(cliente.nombre, 'Cliente', 'Login Cliente Exitoso', `Tel: ${telefono}`);
      return { encontrado: true, cliente };
    } catch {
      this.portalCredenciales = null;
      this.registrarLog('Desconocido', 'Cliente', 'Login Cliente Fallido', `Tel: ${telefono} (sin conexión)`);
      return {
        encontrado: false,
        mensaje: 'No se pudo validar el PIN en línea. Verifica tu conexión e intenta de nuevo.'
      };
    }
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

    const saldosYAbonos = this.recalcularSaldosYUltimosAbonosBatch(clientesValidos);
    const ultimoAbonoMap = saldosYAbonos.ultimoAbonoMap;

    const listaCalculada: ClienteCalculado[] = clientesValidos.map(c => {
      const saldoExacto = c.saldo;
      const ultimoAbono = ultimoAbonoMap.get(Number(c.id)) ?? null;
      const estadoPago = calcularEstadoPago(saldoExacto, ultimoAbono, c.diasPago, hoy);
      const proximoPago = calcularProximoPago(c.diasPago, hoy);
      const ultimoEsperado = calcularUltimoPagoEsperado(c.diasPago, hoy);

      if (estadoPago === 'pendiente' || estadoPago === 'sin_pago') pendientes++;
      else if (estadoPago === 'al_dia' && saldoExacto > 0) alDia++;

      totalCobrar += saldoExacto;

      let numCuenta = c.numeroCuenta || generarNumeroCuentaCliente(c.id, this.isDemoSession());
      if (this.isDemoSession() && numCuenta.startsWith('CU-27001-')) {
        numCuenta = numCuenta.replace('CU-27001-', 'CU-DEMO-');
      }

      return {
        ...c,
        numeroCuenta: numCuenta,
        saldo: saldoExacto,
        disponible: c.limite > 0 ? Math.max(0, c.limite - saldoExacto) : Infinity,
        alLimite: c.limite > 0 && saldoExacto >= c.limite,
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

    const ultimoAbonoMap = new Map<number, Date>();
    for (const m of this.movimientos) {
      if (m.tipo === 'Abono') {
        const cid = Number(m.idCliente);
        const f = parsearFechaSegura(m.fechaHora);
        if (f) {
          const prev = ultimoAbonoMap.get(cid);
          if (!prev || f > prev) ultimoAbonoMap.set(cid, f);
        }
      }
    }

    const autPorCliente = new Map<number, Autorizado[]>();
    for (const a of this.autorizados) {
      const cid = Number(a.idCliente);
      let arr = autPorCliente.get(cid);
      if (!arr) {
        arr = [];
        autPorCliente.set(cid, arr);
      }
      arr.push(a);
    }

    const listaClientes = clientesValidos.map(c => {
      const ultimoAbono = ultimoAbonoMap.get(Number(c.id)) ?? null;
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
      const rawList = autPorCliente.get(Number(c.id));
      const tieneTitularExacto = rawList?.some(a => normalizarComparacion(a.parentesco) === 'titular');
      const list = rawList && tieneTitularExacto ? rawList : this.getAutorizadosDeCliente(c.id);
      if (list.length > 0) {
        autorizadosMap[c.id] = list.map(a => ({ id: a.id, nombre: a.nombre, parentesco: a.parentesco }));
      } else {
        autorizadosMap[c.id] = [{ id: 99999 + c.id, nombre: c.nombre, parentesco: 'Titular' }];
      }
    }

    return { clientes: listaClientes, autorizados: autorizadosMap };
  }

  public getClientesRaw(): Cliente[] {
    const pool = this.tieneBaseSincronizada()
      ? this.clientes
      : this.clientes.filter(c => !this.isClientDeleted(c.id, c.telefono, c.numeroCuenta));
    if (this.isDemoSession()) {
      return pool.map(c => ({
        ...c,
        numeroCuenta: (c.numeroCuenta || generarNumeroCuentaCliente(c.id, true)).replace('CU-27001-', 'CU-DEMO-')
      }));
    }
    return pool;
  }

  public getClientesCalculados(): ClienteCalculado[] {
    const hoy = new Date();
    const pool = this.getClientesRaw();
    const { ultimoAbonoMap } = this.recalcularSaldosYUltimosAbonosBatch(pool);
    return pool.map(c => {
      const saldoExacto = c.saldo;
      const ultimoAbono = ultimoAbonoMap.get(Number(c.id)) ?? null;
      const estadoPago = calcularEstadoPago(saldoExacto, ultimoAbono, c.diasPago, hoy);
      const proximoPago = calcularProximoPago(c.diasPago, hoy);
      const ultimoEsperado = calcularUltimoPagoEsperado(c.diasPago, hoy);

      return {
        ...c,
        saldo: saldoExacto,
        disponible: c.limite > 0 ? Math.max(0, c.limite - saldoExacto) : Infinity,
        alLimite: c.limite > 0 && saldoExacto >= c.limite,
        ultimoAbono: ultimoAbono ? ultimoAbono.toISOString() : null,
        estadoPago,
        proximoPago: proximoPago.toISOString(),
        ultimoPagoEsperado: ultimoEsperado.toISOString()
      };
    });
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
    observaciones: string,
    posMeta?: Partial<Movimiento>
  ): Promise<{
    success: boolean;
    idMov?: number;
    uuid?: string;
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
    const fechaHoraFinal = (posMeta && posMeta.fechaHora) ? posMeta.fechaHora : timeSyncService.nowIso();
    const dates = formatearFechaHora(fechaHoraFinal);

    const nuevoMov: Movimiento = {
      idMov: nextMovId,
      uuid: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : undefined,
      idCliente: Number(idCliente),
      idAutorizado: idAutorizadoSeguro,
      tipo: 'Fiado',
      monto: montoNum,
      fechaHora: fechaHoraFinal,
      observaciones: observaciones || '',
      pagado: false,
      montoPagado: 0,
      saldoPendiente: montoNum,
      nombreCliente: c.nombre,
      autorizadoNombre: autorizadoNombreSnapshot,
      autorizadoParentesco: autorizadoParentescoSnapshot,
      fechaTexto: dates.fechaTexto,
      fechaLarga: dates.fechaLarga,
      hora: dates.hora,
      ...(posMeta
        ? {
            ticketNumero: posMeta.ticketNumero,
            metodoPago: posMeta.metodoPago || 'Crédito',
            subtotal: posMeta.subtotal,
            impuesto: posMeta.impuesto,
            descuento: posMeta.descuento,
            montoRecibido: posMeta.montoRecibido,
            cambio: posMeta.cambio,
            itemsCompra: posMeta.itemsCompra
          }
        : {})
    };

    if (nuevoMov.uuid) {
      this.recentlyCreatedMovUuids.set(nuevoMov.uuid, Date.now());
    }
    this.movimientos.push(nuevoMov);
    this.registrarLog('Colmadero', 'Admin', 'Registrar Fiado', `Cliente: ${c.nombre}, Retirado por: ${autorizadoNombreSnapshot} (${autorizadoParentescoSnapshot}), Monto: $${montoNum}`);
    this.save();

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('colmado_store_updated'));
    }

    this.callRemoteApi('registrarFiado', { idCliente, idAutorizado: idAutorizadoSeguro, monto: montoNum, observaciones }).catch(() => {});

    // Sincronizar con Supabase en segundo plano
    import('./supabaseSyncService')
      .then(m => m.supabaseSync.syncMovimientoToSupabase(nuevoMov, c.telefono, c.numeroCuenta, c.saldo))
      .catch(() => {});

    return {
      success: true,
      idMov: nextMovId,
      uuid: nuevoMov.uuid,
      total: montoNum,
      fecha: timeSyncService.nowLocaleString()
    };
  }

  // REGISTRAR VARIOS FIADOS EN LOTE (Modo Ráfaga: Lista seguida)
  public async registrarFiadosLote(
    idCliente: number,
    idAutorizado: number,
    items: Array<{ monto: number; observaciones?: string }>
  ): Promise<{
    success: boolean;
    movimientos?: Movimiento[];
    count?: number;
    limiteSuperado?: boolean;
    message?: string;
    total?: number;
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

    const itemsLimpios = items
      .map(it => ({
        monto: Math.round((parseFloat(String(it.monto)) || 0) * 100) / 100,
        observaciones: (it.observaciones || '').trim()
      }))
      .filter(it => !isNaN(it.monto) && it.monto > 0);

    if (itemsLimpios.length === 0) {
      return { success: false, message: 'Agrega al menos un monto válido mayor a 0' };
    }

    const totalSum = Math.round(itemsLimpios.reduce((acc, it) => acc + it.monto, 0) * 100) / 100;

    if (c.limite > 0 && c.saldo + totalSum > c.limite) {
      return {
        success: false,
        limiteSuperado: true,
        message: 'El lote de fiados supera el límite de crédito del cliente',
        nombreCliente: c.nombre,
        telefonoCliente: c.telefono,
        limite: c.limite,
        saldoActual: c.saldo,
        disponible: Math.max(0, c.limite - c.saldo),
        montoIntentado: totalSum
      };
    }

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

    let nextMovId = this.movimientos.length > 0 ? Math.max(...this.movimientos.map(m => m.idMov)) + 1 : 1;
    const baseTimeMs = timeSyncService.now().getTime();
    const nowCreatedMs = Date.now();
    const nuevosMovs: Movimiento[] = itemsLimpios.map((item, idx) => {
      const fechaHoraFinal = new Date(baseTimeMs + idx).toISOString();
      const dates = formatearFechaHora(fechaHoraFinal);
      const uuid = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : undefined;
      if (uuid) {
        this.recentlyCreatedMovUuids.set(uuid, nowCreatedMs);
      }
      const mov: Movimiento = {
        idMov: nextMovId++,
        uuid,
        idCliente: Number(idCliente),
        idAutorizado: idAutorizadoSeguro,
        tipo: 'Fiado',
        monto: item.monto,
        fechaHora: fechaHoraFinal,
        observaciones: item.observaciones,
        pagado: false,
        montoPagado: 0,
        saldoPendiente: item.monto,
        nombreCliente: c.nombre,
        autorizadoNombre: autorizadoNombreSnapshot,
        autorizadoParentesco: autorizadoParentescoSnapshot,
        fechaTexto: dates.fechaTexto,
        fechaLarga: dates.fechaLarga,
        hora: dates.hora
      };
      return mov;
    });

    c.saldo = Math.round((c.saldo + totalSum) * 100) / 100;
    this.movimientos.push(...nuevosMovs);
    this.registrarLog(
      'Colmadero',
      'Admin',
      'Registrar Fiados en Lote (Modo Ráfaga)',
      `Cliente: ${c.nombre}, Retirado por: ${autorizadoNombreSnapshot} (${autorizadoParentescoSnapshot}), Cantidad: ${nuevosMovs.length}, Total: $${totalSum}`
    );
    this.save();

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('colmado_store_updated'));
    }

    // Sincronizar todos los fiados en UNA sola petición batch a Supabase
    import('./supabaseSyncService')
      .then(m => m.supabaseSync.syncMovimientosBatchToSupabase(nuevosMovs, c.telefono, c.numeroCuenta))
      .catch(() => {});

    return {
      success: true,
      movimientos: nuevosMovs,
      count: nuevosMovs.length,
      total: totalSum
    };
  }

  /**
   * Registra una compra de contado (Efectivo, Tarjeta, Transferencia) realizada en el POS
   * por un cliente asignado, para que aparezca en el detalle y en el historial del cliente
   * con su recibo detallado sin incrementar la deuda del cliente.
   */
  public async registrarCompraContadoPos(
    idCliente: number,
    monto: number,
    observaciones: string,
    posMeta?: Partial<Movimiento>
  ): Promise<{ success: boolean; idMov?: number; message?: string }> {
    const c = this.clientes.find(cli => cli.id === Number(idCliente));
    if (!c) return { success: false, message: 'Cliente no encontrado' };

    const montoNum = parseFloat(String(monto));
    if (isNaN(montoNum) || montoNum <= 0) return { success: false, message: 'Monto inválido' };

    const listaAut = this.getAutorizadosDeCliente(Number(idCliente));
    const titularAut = listaAut.find(a => (a.parentesco || '').toLowerCase() === 'titular') || listaAut[0];
    const idAutorizadoSeguro = titularAut?.id ?? 0;
    const autorizadoNombreSnapshot = titularAut?.nombre || c.nombre;
    const autorizadoParentescoSnapshot = titularAut?.parentesco || 'Titular';

    const nextMovId = this.movimientos.length > 0 ? Math.max(...this.movimientos.map(m => m.idMov)) + 1 : 1;
    const fechaHoraFinal = timeSyncService.nowIso();
    const dates = formatearFechaHora(fechaHoraFinal);

    const nuevoMov: Movimiento = {
      idMov: nextMovId,
      uuid: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : undefined,
      idCliente: Number(idCliente),
      idAutorizado: idAutorizadoSeguro,
      tipo: 'Fiado',
      monto: montoNum,
      fechaHora: fechaHoraFinal,
      observaciones: observaciones || '',
      pagado: true,
      montoPagado: montoNum,
      saldoPendiente: 0,
      nombreCliente: c.nombre,
      autorizadoNombre: autorizadoNombreSnapshot,
      autorizadoParentesco: autorizadoParentescoSnapshot,
      fechaTexto: dates.fechaTexto,
      fechaLarga: dates.fechaLarga,
      hora: dates.hora,
      ticketNumero: posMeta?.ticketNumero,
      metodoPago: posMeta?.metodoPago || 'Efectivo',
      subtotal: posMeta?.subtotal,
      impuesto: posMeta?.impuesto,
      descuento: posMeta?.descuento,
      montoRecibido: posMeta?.montoRecibido,
      cambio: posMeta?.cambio,
      itemsCompra: posMeta?.itemsCompra,
      esCompraContado: true
    };

    this.movimientos.push(nuevoMov);
    this.registrarLog(
      'Colmadero',
      'Admin',
      'Venta POS Contado',
      `Cliente: ${c.nombre}, Método: ${nuevoMov.metodoPago}, Ticket: ${nuevoMov.ticketNumero || 'S/N'}, Monto: $${montoNum}`
    );
    this.save();

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('colmado_store_updated'));
    }

    return { success: true, idMov: nextMovId };
  }

  /**
   * Método de compatibilidad: no inserta ni duplica movimientos.
   */
  public autoCorregirMovimientosConFechaFutura(): number {
    return 0;
  }

  /**
   * Crea un movimiento directamente con fecha/hora, autorizado y estado elegidos por el Desarrollador.
   * NO registra trazas en la auditoría ("sin dejar rastros").
   */
  public async developerCrearMovimiento(datos: {
    idCliente: number;
    tipo: 'Fiado' | 'Abono';
    monto: number;
    fechaHora?: string;
    idAutorizado?: number | null;
    observaciones?: string;
    pagado?: boolean;
    saldoPendiente?: number;
    montoPagado?: number;
  }): Promise<{ success: boolean; idMov?: number; message?: string }> {
    if (this.tienePortalActivo() || !this.canAdminManageRecords()) {
      return { success: false, message: 'Operación denegada. Se requieren permisos administrativos.' };
    }
    const c = this.clientes.find(cli => cli.id === Number(datos.idCliente));
    if (!c) return { success: false, message: 'Cliente no encontrado' };

    const montoNum = parseFloat(String(datos.monto));
    if (isNaN(montoNum) || montoNum <= 0) return { success: false, message: 'Monto inválido' };

    const nextMovId = this.movimientos.length > 0 ? Math.max(...this.movimientos.map(m => m.idMov)) + 1 : 1;
    const esFiado = datos.tipo === 'Fiado';
    const pagado = !!datos.pagado;
    const saldoPendiente = datos.saldoPendiente !== undefined 
      ? Number(datos.saldoPendiente) 
      : (pagado ? 0 : montoNum);
    const montoPagado = datos.montoPagado !== undefined 
      ? Number(datos.montoPagado) 
      : (pagado ? montoNum : 0);

    let autNombre = c.nombre;
    let autParentesco = 'Titular';
    let idAutFinal = datos.idAutorizado ?? null;

    if (esFiado) {
      if (datos.idAutorizado && datos.idAutorizado > 0) {
        const aut = this.autorizados.find(a => a.id === datos.idAutorizado);
        if (aut) {
          autNombre = aut.nombre;
          autParentesco = aut.parentesco || 'Autorizado';
        }
      } else {
        const auts = this.getAutorizadosDeCliente(c.id);
        const tit = auts.find(a => (a.parentesco || '').toLowerCase() === 'titular') || auts[0];
        if (tit) {
          idAutFinal = tit.id;
          autNombre = tit.nombre;
          autParentesco = tit.parentesco || 'Titular';
        }
      }
    } else {
      autNombre = 'Colmado';
      autParentesco = '-';
      idAutFinal = null;
    }

    // Actualizar saldo del cliente
    if (esFiado) {
      if (!pagado) {
        c.saldo += saldoPendiente;
      }
    } else {
      c.saldo = Math.max(0, Math.round((c.saldo - montoNum) * 100) / 100);
    }

    const nuevoMov: Movimiento = {
      idMov: nextMovId,
      idCliente: c.id,
      idAutorizado: idAutFinal,
      tipo: datos.tipo,
      monto: montoNum,
      fechaHora: datos.fechaHora || timeSyncService.nowIso(),
      observaciones: datos.observaciones || '',
      pagado,
      montoPagado,
      saldoPendiente,
      nombreCliente: c.nombre,
      autorizadoNombre: autNombre,
      autorizadoParentesco: autParentesco
    };

    this.movimientos.push(nuevoMov);

    if (!this.developerMode) {
      const actor = this.getActiveAdminUser().nombre;
      this.registrarLog(
        actor,
        'Admin',
        `Crear ${datos.tipo} Manual #${nextMovId}`,
        `Cliente: ${c.nombre} | Tipo: ${datos.tipo} | Monto: RD$ ${montoNum.toFixed(2)} | Fecha: ${new Date(nuevoMov.fechaHora).toLocaleString('es-DO')} | Estado: ${pagado ? 'Pagado' : 'Pendiente'} | Saldo cliente: RD$ ${c.saldo.toFixed(2)}${datos.observaciones ? ` | Obs: ${datos.observaciones}` : ''}`
      );
    }

    this.save();

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('colmado_store_updated'));
    }

    // Sincronizar a Supabase
    if (!this.demoMode) {
      try {
        const { supabaseSync } = await import('./supabaseSyncService');
        const res = await supabaseSync.developerSyncCrearMovimiento(nuevoMov, c.telefono, c.numeroCuenta);
        if (res.success && res.uuid) {
          nuevoMov.uuid = res.uuid;
          nuevoMov.codigo = res.codigo;
          this.save();
        }
      } catch (err) {
        console.warn('Error sincronizando creación retroactiva en Supabase:', err);
      }
    }

    return { success: true, idMov: nextMovId };
  }

  /**
   * Recalcula el FIFO local del cliente y, si hay conexión, pide a Supabase que recalcule
   * el saldo y el estado FIFO remotos (movimientos + clientes.saldo) con el RPC
   * recalcular_fifo_cliente. Devuelve el saldo resultante.
   */
  public async recalcularYSyncCliente(
    idCliente: number
  ): Promise<{ saldo: number; sincronizado: boolean; mensaje?: string }> {
    const saldo = this.recalcularSaldoCliente(idCliente);
    this.save();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('colmado_store_updated'));
    }
    try {
      const syncMod = await import('./supabaseSyncService');
      const c = this.clientes.find(cli =>
        Number(cli.id) === Number(idCliente) ||
        (cli.uuid && String(idCliente) === cli.uuid)
      );
      if (c?.uuid && syncMod.supabaseSync) {
        const res = await syncMod.supabaseSync.recalcularClienteEnSupabase(c.uuid);
        return { saldo: res.saldo ?? saldo, sincronizado: !!res.success, mensaje: res.error };
      }
      return { saldo, sincronizado: false, mensaje: 'El cliente no tiene UUID remoto' };
    } catch (e: any) {
      return { saldo, sincronizado: false, mensaje: e?.message || 'Error al sincronizar' };
    }
  }

  /**
   * Auditoría y recálculo masivo de saldos: recorre todos los clientes (o uno concreto),
   * suma sus fiados de crédito reales, aplica el FIFO sobre sus abonos, corrige
   * saldoPendiente/montoPagado/pagado/fiadosPagadosIds y fija el saldo exacto.
   * Registra en bitácora las correcciones y devuelve un reporte por cliente.
   */
  public auditarYRecalcularSaldosMasivo(clienteId?: number): AuditoriaSaldosMasivoResultado {
    const lista = clienteId !== undefined
      ? this.clientes.filter(cli => Number(cli.id) === Number(clienteId))
      : [...this.clientes];

    const corregidos: ClienteAuditadoSaldo[] = [];
    const errores: string[] = [];

    for (const c of lista) {
      try {
        const saldoAnterior = Number(c.saldo) || 0;
        const movsCliente = this.movimientos.filter(m =>
          Number(m.idCliente) === Number(c.id) ||
          m.idCliente === c.id ||
          (c.uuid && (m as any).cliente_id === c.uuid) ||
          (m.nombreCliente && normalizarComparacion(m.nombreCliente) === normalizarComparacion(c.nombre))
        );

        const ordenados = [...movsCliente].sort(
          (a, b) => new Date(a.fechaHora).getTime() - new Date(b.fechaHora).getTime() || a.idMov - b.idMov
        );

        // Suma de fiados de crédito reales y de abonos (excluye compras al contado)
        const round2 = (n: number) => Math.round(n * 100) / 100;
        const fiadosTotal = round2(
          movsCliente
            .filter(m => esFiadoReal(m))
            .reduce((sum, m) => sum + (Number(m.monto) || 0), 0)
        );
        const abonosTotal = round2(
          movsCliente
            .filter(m => m.tipo === 'Abono')
            .reduce((sum, m) => sum + (Number(m.monto) || 0), 0)
        );

        const saldoNuevo = aplicarFifoMovimientos(ordenados);
        c.saldo = saldoNuevo;

        const diferencia = round2(saldoNuevo - saldoAnterior);
        if (Math.abs(diferencia) >= 0.01) {
          corregidos.push({
            idCliente: c.id,
            nombre: c.nombre,
            fiadosTotal,
            abonosTotal,
            saldoAnterior,
            saldoNuevo,
            diferencia
          });
          this.registrarLog(
            'Colmadero',
            'Admin',
            'Auditoría de Saldos',
            `Cliente: ${c.nombre} (#${c.id}), Saldo anterior: $${saldoAnterior.toFixed(2)} → Nuevo saldo: $${saldoNuevo.toFixed(2)}`
          );
        }
      } catch (err: any) {
        errores.push(`Cliente #${c.id} (${c.nombre}): ${err?.message || err}`);
      }
    }

    if (corregidos.length > 0) {
      this.save();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('colmado_store_updated'));
      }
    }

    return { revisados: lista.length, corregidos, errores, origen: 'local' };
  }

  private recalcularSaldosYUltimosAbonosBatch(
    clientesList: Cliente[]
  ): { ultimoAbonoMap: Map<number, Date | null> } {
    const ultimoAbonoMap = new Map<number, Date | null>();
    if (clientesList.length === 0) return { ultimoAbonoMap };

    const byId = new Map<number, Cliente>();
    const byUuid = new Map<string, Cliente>();
    const byNombre = new Map<string, Cliente>();
    const buckets = new Map<number, Movimiento[]>();

    for (const c of clientesList) {
      const cid = Number(c.id);
      byId.set(cid, c);
      if (c.uuid) byUuid.set(c.uuid, c);
      const normNombre = normalizarComparacion(c.nombre);
      if (normNombre && !byNombre.has(normNombre)) byNombre.set(normNombre, c);
      buckets.set(cid, []);
    }

    for (const m of this.movimientos) {
      const mid = Number(m.idCliente);
      let target = byId.get(mid);
      if (!target && (m as any).cliente_id) {
        target = byUuid.get(String((m as any).cliente_id));
      }
      if (!target && m.nombreCliente) {
        target = byNombre.get(normalizarComparacion(m.nombreCliente));
      }
      if (!target) continue;

      const cid = Number(target.id);
      buckets.get(cid)!.push(m);

      if (m.tipo === 'Abono') {
        const f = parsearFechaSegura(m.fechaHora);
        if (f) {
          const prev = ultimoAbonoMap.get(cid);
          if (!prev || f > prev) ultimoAbonoMap.set(cid, f);
        }
      }
    }

    for (const c of clientesList) {
      const cid = Number(c.id);
      const movs = buckets.get(cid)!;
      if (movs.length > 1) {
        movs.sort((a, b) => new Date(a.fechaHora).getTime() - new Date(b.fechaHora).getTime());
      }
      c.saldo = aplicarFifoMovimientos(movs);
    }

    return { ultimoAbonoMap };
  }

  private asegurarTitularesBatch(clientesList: Cliente[]): void {
    const clientesConTitular = new Set<number>();
    let maxAutId = 0;
    for (const a of this.realAutorizados) {
      if (a.id > maxAutId) maxAutId = a.id;
      if (normalizarComparacion(a.parentesco) === 'titular') {
        clientesConTitular.add(Number(a.idCliente));
      }
    }
    for (const cli of clientesList) {
      const cid = Number(cli.id);
      if (!clientesConTitular.has(cid)) {
        const existing = this.realAutorizados.filter(a => Number(a.idCliente) === cid);
        const byName = existing.find(a => normalizarComparacion(a.nombre) === normalizarComparacion(cli.nombre));
        if (byName) {
          byName.parentesco = 'Titular';
        } else {
          maxAutId += 1;
          this.realAutorizados.push({
            id: maxAutId,
            idCliente: cid,
            nombre: cli.nombre,
            parentesco: 'Titular',
            telefono: cli.telefono
          });
        }
        clientesConTitular.add(cid);
      }
    }
  }

  public recalcularSaldoCliente(idCliente: number): number {
    const c = this.clientes.find(cli =>
      Number(cli.id) === Number(idCliente) ||
      (cli.uuid && String(idCliente) === cli.uuid)
    );
    if (!c) return 0;

    // Obtener todos los movimientos de este cliente ordenados cronológicamente
    const movs = this.movimientos
      .filter(m =>
        Number(m.idCliente) === Number(idCliente) ||
        Number(m.idCliente) === Number(c.id) ||
        (c.uuid && (m as any).cliente_id && (m as any).cliente_id === c.uuid) ||
        (m.nombreCliente && normalizarComparacion(m.nombreCliente) === normalizarComparacion(c.nombre))
      )
      .sort((a, b) => new Date(a.fechaHora).getTime() - new Date(b.fechaHora).getTime());

    const nuevoSaldo = aplicarFifoMovimientos(movs);
    c.saldo = nuevoSaldo;
    return nuevoSaldo;
  }

  /**
   * Modifica cualquier dato o estado de un movimiento existente sin registrar auditoría.
   */
  /**
   * Modifica cualquier dato o estado de un movimiento existente sin registrar auditoría.
   */
  public async developerEditarMovimiento(
    idMov: number,
    cambios: {
      monto?: number;
      fechaHora?: string;
      observaciones?: string;
      idAutorizado?: number | null;
      pagado?: boolean;
      saldoPendiente?: number;
      montoPagado?: number;
    }
  ): Promise<{ success: boolean; message?: string }> {
    if (this.tienePortalActivo() || !this.canAdminManageRecords()) {
      return { success: false, message: 'Operación denegada. Se requieren permisos administrativos.' };
    }
    const mov = this.movimientos.find(m => m.idMov === Number(idMov));
    if (!mov) return { success: false, message: 'Movimiento no encontrado' };

    const c = this.clientes.find(cli => Number(cli.id) === Number(mov.idCliente));
    const saldoAntes = c ? c.saldo : 0;
    const montoAntes = mov.monto;
    const fechaAntes = mov.fechaHora;
    const estadoAntes = mov.pagado ? 'Pagado' : (mov.montoPagado || 0) > 0 ? 'Parcial' : 'Pendiente';

    const nuevoMonto = cambios.monto !== undefined ? parseFloat(String(cambios.monto)) : mov.monto;
    const nuevoPagado = cambios.pagado !== undefined ? !!cambios.pagado : !!mov.pagado;
    const nuevoSaldoPendiente = cambios.saldoPendiente !== undefined 
      ? parseFloat(String(cambios.saldoPendiente)) 
      : (cambios.pagado !== undefined ? (cambios.pagado ? 0 : nuevoMonto) : mov.saldoPendiente);
    const nuevoMontoPagado = cambios.montoPagado !== undefined 
      ? parseFloat(String(cambios.montoPagado)) 
      : (cambios.pagado !== undefined ? (cambios.pagado ? nuevoMonto : 0) : mov.montoPagado);

    // Aplicar cambios al movimiento
    if (cambios.monto !== undefined) mov.monto = nuevoMonto;
    if (cambios.fechaHora !== undefined) mov.fechaHora = cambios.fechaHora;
    if (cambios.observaciones !== undefined) mov.observaciones = cambios.observaciones;
    if (cambios.pagado !== undefined) mov.pagado = nuevoPagado;
    if (cambios.saldoPendiente !== undefined || cambios.pagado !== undefined) mov.saldoPendiente = nuevoSaldoPendiente;
    if (cambios.montoPagado !== undefined || cambios.pagado !== undefined) mov.montoPagado = nuevoMontoPagado;

    if (cambios.idAutorizado !== undefined && mov.tipo === 'Fiado' && c) {
      mov.idAutorizado = cambios.idAutorizado;
      if (cambios.idAutorizado && cambios.idAutorizado > 0) {
        const aut = this.autorizados.find(a => a.id === cambios.idAutorizado);
        if (aut) {
          mov.autorizadoNombre = aut.nombre;
          mov.autorizadoParentesco = aut.parentesco || 'Autorizado';
        }
      } else {
        mov.autorizadoNombre = c.nombre;
        mov.autorizadoParentesco = 'Titular';
      }
    }

    // Recalcular saldo y estados de fiados/abonos para consistencia total en todos los clientes
    let clienteSaldoFinal = 0;
    if (c) {
      clienteSaldoFinal = this.recalcularSaldoCliente(c.id);
    }
    for (const cli of this.clientes) {
      this.recalcularSaldoCliente(cli.id);
    }
    const deltaSaldo = Math.round((clienteSaldoFinal - saldoAntes) * 100) / 100;

    if (!this.developerMode) {
      const actor = this.getActiveAdminUser().nombre;
      const estadoDespues = mov.pagado ? 'Pagado' : (mov.montoPagado || 0) > 0 ? 'Parcial' : 'Pendiente';
      const partesCambio: string[] = [
        `Cliente: ${c?.nombre || mov.nombreCliente || 'Cliente'}`,
        `Tipo: ${mov.tipo}`,
        `Monto: RD$ ${montoAntes.toFixed(2)} -> RD$ ${mov.monto.toFixed(2)}`,
        `Estado: ${estadoAntes} -> ${estadoDespues}`,
        `Saldo cliente: RD$ ${saldoAntes.toFixed(2)} -> RD$ ${clienteSaldoFinal.toFixed(2)}`,
      ];
      if (fechaAntes !== mov.fechaHora) {
        partesCambio.push(
          `Fecha: ${new Date(fechaAntes).toLocaleString('es-DO')} -> ${new Date(mov.fechaHora).toLocaleString('es-DO')}`
        );
      }
      if (cambios.observaciones !== undefined) {
        partesCambio.push(`Obs: ${mov.observaciones || 'Sin nota'}`);
      }
      this.registrarLog(actor, 'Admin', `Editar Movimiento #${mov.idMov}`, partesCambio.join(' | '));
    }

    this.save();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('colmado_store_updated'));
    }

    // Sincronizar en Supabase de forma atómica antes de retornar
    if (!this.demoMode) {
      try {
        const { supabaseSync } = await import('./supabaseSyncService');
        const idRemoto = mov.uuid || mov.codigo || String(mov.idMov);
        await supabaseSync.developerSyncEditarMovimiento(
          idRemoto,
          {
            monto: mov.monto,
            fechaHora: mov.fechaHora,
            observaciones: mov.observaciones,
            pagado: mov.pagado,
            montoPagado: mov.montoPagado,
            saldoPendiente: mov.saldoPendiente
          },
          deltaSaldo,
          c?.uuid,
          c?.saldo
        );
      } catch (err) {
        console.warn('Error sincronizando edición en Supabase:', err);
      }
    }

    return { success: true };
  }

  /**
   * Elimina un movimiento existente, revierte su impacto en el saldo del cliente y no deja auditoría.
   */
  public async developerEliminarMovimiento(idMov: number): Promise<{ success: boolean; message?: string }> {
    if (this.tienePortalActivo() || !this.canAdminManageRecords()) {
      return { success: false, message: 'Operación denegada. Se requieren permisos administrativos.' };
    }
    const idx = this.movimientos.findIndex(m => m.idMov === Number(idMov));
    if (idx === -1) return { success: false, message: 'Movimiento no encontrado' };

    const mov = this.movimientos[idx];
    const c = this.clientes.find(cli => Number(cli.id) === Number(mov.idCliente));
    const saldoAntes = c ? c.saldo : 0;

    const movUuidOrCodigo = mov.uuid || mov.codigo || String(mov.idMov);
    const clienteUuid = c?.uuid;

    // Eliminar el movimiento de la lista
    this.movimientos.splice(idx, 1);

    // Si hubiera algún residuo con uuid relacionado o con sufijo '-resta' / '-R'
    if (mov.uuid) {
      const baseUuid = mov.uuid.replace(/-resta$|-R$/i, '');
      this.movimientos = this.movimientos.filter(m => {
        if (!m.uuid) return true;
        const mBase = m.uuid.replace(/-resta$|-R$/i, '');
        return mBase !== baseUuid;
      });
    }

    // Recalcular el saldo y FIFO del cliente a partir de los movimientos restantes
    let clienteSaldoFinal = 0;
    if (c) {
      clienteSaldoFinal = this.recalcularSaldoCliente(c.id);
    }
    // Asegurar que todos los clientes en la lista tengan su saldo recalculado
    for (const cli of this.clientes) {
      this.recalcularSaldoCliente(cli.id);
    }

    const deltaSaldo = Math.round((clienteSaldoFinal - saldoAntes) * 100) / 100;

    if (!this.developerMode) {
      const actor = this.getActiveAdminUser().nombre;
      this.registrarLog(
        actor,
        'Admin',
        `Eliminar Movimiento #${mov.idMov}`,
        `Eliminó ${mov.tipo} de ${c?.nombre || mov.nombreCliente || 'Cliente'} por RD$ ${Number(mov.monto || 0).toFixed(2)} (Fecha: ${new Date(mov.fechaHora).toLocaleString('es-DO')}) | Saldo cliente: RD$ ${saldoAntes.toFixed(2)} -> RD$ ${clienteSaldoFinal.toFixed(2)}${mov.observaciones ? ` | Obs: ${mov.observaciones}` : ''}`
      );
    }

    this.save();

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('colmado_store_updated'));
    }

    // Sincronizar a Supabase de forma atómica antes de retornar
    if (!this.demoMode && movUuidOrCodigo) {
      try {
        const { supabaseSync } = await import('./supabaseSyncService');
        await supabaseSync.developerSyncEliminarMovimiento(
          movUuidOrCodigo,
          deltaSaldo,
          clienteUuid,
          clienteSaldoFinal
        );
      } catch (err) {
        console.warn('Error sincronizando eliminación en Supabase:', err);
      }
    }

    return { success: true };
  }

  // BLOQUEAR / DESBLOQUEAR CUENTA
  public async bloquearCliente(idCliente: number, bloqueada: boolean): Promise<{ success: boolean; message?: string; bloqueada?: boolean }> {
    const c = this.clientes.find(cli => cli.id === Number(idCliente));
    if (!c) return { success: false, message: 'Cliente no encontrado' };

    c.bloqueada = bloqueada;
    this.registrarLog(this.getActiveAdminUser().nombre, 'Admin', bloqueada ? 'Bloquear Cuenta' : 'Desbloquear Cuenta', `Cliente: ${c.nombre}`);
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
    uuid?: string;
    message?: string;
    nuevoSaldo?: number;
    movPendiente?: Movimiento;
    pendienteMovId?: number;
    pendienteUuid?: string;
    pendienteMonto?: number;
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
    const deudaAntes = c.saldo;
    if (montoNum > deudaAntes) return { success: false, message: `El abono supera la deuda (RD$ ${deudaAntes.toFixed(2)})` };

    c.saldo = Math.max(0, Math.round((deudaAntes - montoNum) * 100) / 100);
    const nextMovId = this.movimientos.length > 0 ? Math.max(...this.movimientos.map(m => m.idMov)) + 1 : 1;

    // Obtener todos los fiados de crédito pendientes del cliente, ordenados cronológicamente (los más antiguos primero)
    const todosFiadosPendientes = this.movimientos
      .filter(m => m.idCliente === Number(idCliente) && esFiadoReal(m) && !m.pagado && (m.saldoPendiente === undefined || m.saldoPendiente > 0))
      .sort((a, b) => new Date(a.fechaHora).getTime() - new Date(b.fechaHora).getTime() || a.idMov - b.idMov);

    let fiadosAProcesar: Movimiento[] = [];
    if (fiadosPagadosIds.length > 0) {
      // Priorizar los fiados seleccionados expresamente por el usuario
      const seleccionados = fiadosPagadosIds
        .map(id => this.movimientos.find(m => m.idMov === id && m.idCliente === Number(idCliente) && esFiadoReal(m)))
        .filter((m): m is Movimiento => !!m && !m.pagado);

      // Si sobra abono tras los seleccionados, continuar con los pendientes restantes
      const noSeleccionados = todosFiadosPendientes.filter(f => !fiadosPagadosIds.includes(f.idMov));
      fiadosAProcesar = [...seleccionados, ...noSeleccionados];
    } else {
      fiadosAProcesar = todosFiadosPendientes;
    }

    const ahoraMs = new Date(timeSyncService.nowIso()).getTime();
    const baseMs = Number.isFinite(ahoraMs) ? ahoraMs : Date.now();
    let maxKeptFechaMs = 0;

    let restante = montoNum;
    let totalPendienteConsolidado = 0;
    const targetFiadosIds: number[] = [];
    const detalleAplicacion: {
      idMov: number;
      montoOriginal: number;
      aplicado: number;
      saldoPendiente: number;
      pagadoCompleto: boolean;
    }[] = [];

    const fiadosActualizados: Array<{
      mov: Movimiento;
      previo: {
        monto: number;
        observaciones: string;
        pagado?: boolean;
        montoPagado?: number;
        saldoPendiente?: number;
      };
    }> = [];
    const idsAEliminarLocal = new Set<number>();
    const uuidsAEliminar: string[] = [];

    for (const f of fiadosAProcesar) {
      const fMs = new Date(f.fechaHora).getTime();
      const pendActual = typeof f.saldoPendiente === 'number'
        ? f.saldoPendiente
        : (f.pagado ? 0 : f.monto);

      if (pendActual <= 0) {
        f.pagado = true;
        f.saldoPendiente = 0;
        continue;
      }

      if (restante > 0 && restante >= pendActual) {
        // PAGO COMPLETO de este fiado
        if (Number.isFinite(fMs)) maxKeptFechaMs = Math.max(maxKeptFechaMs, fMs);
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
      } else if (restante > 0) {
        // PAGO PARCIAL: cerrar este fiado por lo abonado y sumar el restante al movimiento único consolidado
        if (Number.isFinite(fMs)) maxKeptFechaMs = Math.max(maxKeptFechaMs, fMs);
        const aplicado = restante;
        const pendRestante = Math.round((pendActual - aplicado) * 100) / 100;
        const montoAnteriorFiado = f.monto;
        const nuevoMontoOriginal = Math.max(0.01, Math.round((montoAnteriorFiado - pendRestante) * 100) / 100);

        const previo = {
          monto: f.monto,
          observaciones: f.observaciones || '',
          pagado: f.pagado,
          montoPagado: f.montoPagado,
          saldoPendiente: f.saldoPendiente
        };

        const reciboPos = extraerReciboDeMovimiento(f);
        const obsLimpiaPrev = (f.observaciones || '')
          .replace(/\s*\(Abonado RD\$[^)]*quincena anterior\)/gi, '')
          .replace(/\s*\(Abonado RD\$[^)]*pasó a nuevo movimiento\)/gi, '')
          .trim();
        const detalleOriginal = reciboPos.esVentaPos
          ? (reciboPos.ticketNumero ? `Compra POS #${reciboPos.ticketNumero}` : 'Compra POS')
          : obsLimpiaPrev;

        const notaCierre = `Abonado RD$ ${aplicado.toFixed(2)} de RD$ ${montoAnteriorFiado.toFixed(2)}; restante RD$ ${pendRestante.toFixed(2)} pasó a Pendiente de la quincena anterior`;
        f.monto = nuevoMontoOriginal;
        f.montoPagado = nuevoMontoOriginal;
        f.saldoPendiente = 0;
        f.pagado = true;
        f.observaciones = detalleOriginal ? `${detalleOriginal} (${notaCierre})` : notaCierre;

        if (f.uuid) {
          this.recentlyUpdatedMovs.set(f.uuid, {
            monto: f.monto,
            observaciones: f.observaciones,
            pagado: true,
            montoPagado: f.monto,
            saldoPendiente: 0,
            at: Date.now()
          });
        }
        fiadosActualizados.push({ mov: f, previo });

        totalPendienteConsolidado = Math.round((totalPendienteConsolidado + pendRestante) * 100) / 100;
        restante = 0;
        targetFiadosIds.push(f.idMov);
        detalleAplicacion.push({
          idMov: f.idMov,
          montoOriginal: montoAnteriorFiado,
          aplicado,
          saldoPendiente: pendRestante,
          pagadoCompleto: false
        });
      } else {
        // FIADO RESTANTE SIN CUBRIR: consolidar su saldo pendiente en el único movimiento "Pendiente de la quincena anterior"
        const pagadoPrevio = Math.max(0, Math.round((f.monto - pendActual) * 100) / 100);
        totalPendienteConsolidado = Math.round((totalPendienteConsolidado + pendActual) * 100) / 100;

        if (pagadoPrevio >= 0.01) {
          if (Number.isFinite(fMs)) maxKeptFechaMs = Math.max(maxKeptFechaMs, fMs);
          const previo = {
            monto: f.monto,
            observaciones: f.observaciones || '',
            pagado: f.pagado,
            montoPagado: f.montoPagado,
            saldoPendiente: f.saldoPendiente
          };
          const notaCierre = `Abonado previamente RD$ ${pagadoPrevio.toFixed(2)}; restante RD$ ${pendActual.toFixed(2)} pasó a Pendiente de la quincena anterior`;
          const obsBase = (f.observaciones || '').trim();
          f.monto = pagadoPrevio;
          f.montoPagado = pagadoPrevio;
          f.saldoPendiente = 0;
          f.pagado = true;
          f.observaciones = obsBase ? `${obsBase} (${notaCierre})` : notaCierre;

          if (f.uuid) {
            this.recentlyUpdatedMovs.set(f.uuid, {
              monto: f.monto,
              observaciones: f.observaciones,
              pagado: true,
              montoPagado: f.monto,
              saldoPendiente: 0,
              at: Date.now()
            });
          }
          fiadosActualizados.push({ mov: f, previo });
        } else {
          idsAEliminarLocal.add(f.idMov);
          if (f.uuid) {
            uuidsAEliminar.push(f.uuid);
            this.recentlyDeletedMovUuids.set(f.uuid, Date.now());
          }
        }
      }
    }

    if (idsAEliminarLocal.size > 0) {
      this.movimientos = this.movimientos.filter(m => !idsAEliminarLocal.has(m.idMov));
    }

    const pendienteMs = Math.max(baseMs, maxKeptFechaMs + 10);
    const abonoMs = pendienteMs + 10;
    const fechaHoraPendiente = new Date(pendienteMs).toISOString();
    const datesPendiente = formatearFechaHora(fechaHoraPendiente);
    const fechaHoraFinal = new Date(abonoMs).toISOString();
    const dates = formatearFechaHora(fechaHoraFinal);

    const totalPendienteFinal = Math.round(totalPendienteConsolidado * 100) / 100;
    let movPendiente: Movimiento | null = null;
    if (totalPendienteFinal > 0) {
      movPendiente = {
        idMov: nextMovId + 1,
        uuid: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : undefined,
        idCliente: Number(idCliente),
        idAutorizado: null,
        autorizadoNombre: c.nombre,
        autorizadoParentesco: 'Titular',
        tipo: 'Fiado',
        monto: totalPendienteFinal,
        fechaHora: fechaHoraPendiente,
        observaciones: `Pendiente de la quincena anterior (debía RD$ ${deudaAntes.toFixed(2)}, abonó RD$ ${montoNum.toFixed(2)})`,
        pagado: false,
        montoPagado: 0,
        saldoPendiente: totalPendienteFinal,
        fechaTexto: datesPendiente.fechaTexto,
        fechaLarga: datesPendiente.fechaLarga,
        hora: datesPendiente.hora
      };
    }

    const obsAbonoFinal = observaciones?.trim()
      ? (movPendiente
          ? `${observaciones.trim()} (Quedó pendiente RD$ ${movPendiente.monto.toFixed(2)} de la quincena anterior)`
          : observaciones.trim())
      : (movPendiente
          ? `Abono parcial (pendiente RD$ ${movPendiente.monto.toFixed(2)} de la quincena anterior)`
          : 'Pago recibido');

    const nuevoMov: Movimiento = {
      idMov: nextMovId,
      uuid: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : undefined,
      idCliente: Number(idCliente),
      idAutorizado: null,
      autorizadoNombre: 'Colmado',
      autorizadoParentesco: '-',
      tipo: 'Abono',
      monto: montoNum,
      fechaHora: fechaHoraFinal,
      observaciones: obsAbonoFinal,
      fiadosPagadosIds: targetFiadosIds,
      fechaTexto: dates.fechaTexto,
      fechaLarga: dates.fechaLarga,
      hora: dates.hora
    };

    if (nuevoMov.uuid) {
      this.recentlyCreatedMovUuids.set(nuevoMov.uuid, Date.now());
    }
    this.movimientos.push(nuevoMov);

    if (movPendiente) {
      if (movPendiente.uuid) {
        this.recentlyCreatedMovUuids.set(movPendiente.uuid, Date.now());
      }
      this.movimientos.push(movPendiente);
    }

    // Recalcular localmente para asegurar saldo exacto y estado pagado uniforme
    this.recalcularSaldoCliente(c.id);

    this.registrarLog(
      'Colmadero',
      'Admin',
      'Registrar Abono',
      `Cliente: ${c.nombre}, Monto: $${montoNum}${targetFiadosIds.length > 0 ? ` (Fiados: #${targetFiadosIds.join(', #')})` : ''}${movPendiente ? ` · Pendiente total $${movPendiente.monto.toFixed(2)} en nuevo mov #${movPendiente.idMov}` : ''}`
    );
    this.save();

    this.callRemoteApi('registrarAbono', { idCliente, monto: montoNum, observaciones: obsAbonoFinal, fiadosPagadosIds: targetFiadosIds }).catch(() => {});

    // Sincronizar con Supabase en segundo plano
    import('./supabaseSyncService')
      .then(m =>
        m.supabaseSync.syncAbonoConPendienteToSupabase({
          abonoMov: nuevoMov,
          fiadosActualizados,
          uuidsAEliminar,
          movPendiente,
          clienteTelefono: c.telefono,
          clienteNumeroCuenta: c.numeroCuenta,
          nuevoSaldo: c.saldo
        })
      )
      .catch(() => {});

    return {
      success: true,
      idMov: nextMovId,
      uuid: nuevoMov.uuid,
      nuevoSaldo: c.saldo,
      movPendiente: movPendiente || undefined,
      pendienteMovId: movPendiente?.idMov,
      pendienteUuid: movPendiente?.uuid,
      pendienteMonto: movPendiente?.monto,
      detalleAplicacion
    };
  }

  // CREAR CLIENTE
  public async crearCliente(
    nombre: string,
    telefono: string,
    pin: string,
    limite: number | string,
    autorizados: { nombre: string; parentesco: string }[],
    diasPago: string,
    apodo: string = '',
    email: string = ''
  ): Promise<{ success: boolean; message?: string; id?: number; nombre?: string }> {
    if (!nombre.trim() || !telefono.trim()) {
      return { success: false, message: 'Nombre y teléfono son requeridos' };
    }

    const emailLimpio = email.trim().toLowerCase();
    if (emailLimpio && !esEmailValido(emailLimpio)) {
      return { success: false, message: 'El correo electrónico ingresado no tiene un formato válido.' };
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
      email: emailLimpio || undefined,
      pin: pinStr,
      saldo: 0,
      limite: limiteNum,
      diasPago: diasPagoFinal,
      codigoQR: generarCodigoQrCliente(),
      nfcUid: `NFC-${nuevoId.toString().padStart(4, '0')}`,
      numeroCuenta: numeroCuentaNuevo,
      cuentas: [{ numeroCuenta: numeroCuentaNuevo, tipo: 'Principal', activa: true }]
    };

    if (emailLimpio) {
      setCachedClientEmail({ id: nuevoId, telefono: telLimpio }, emailLimpio);
    }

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

  // FOTO DE PERFIL
  public async actualizarFotoCliente(idCliente: number, foto: string): Promise<{ success: boolean; message?: string }> {
    const c = this.clientes.find(cli => cli.id === Number(idCliente));
    if (!c) return { success: false, message: 'Cliente no encontrado' };
    c.foto = foto;
    this.save();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('colmado_store_updated'));
    }
    import('./supabaseSyncService')
      .then(m => m.supabaseSync.syncClienteToSupabase(c))
      .catch(() => {});
    return { success: true };
  }

  // CORREO ELECTRÓNICO DEL CLIENTE (para reportes quincenales automáticos)
  public async actualizarEmailCliente(
    idCliente: number,
    email: string
  ): Promise<{ success: boolean; message?: string; email?: string }> {
    const c = this.clientes.find(cli => Number(cli.id) === Number(idCliente));
    if (!c) return { success: false, message: 'Cliente no encontrado' };

    const limpio = (email || '').trim().toLowerCase();
    if (limpio && !esEmailValido(limpio)) {
      return { success: false, message: 'Ingresa un correo electrónico válido (ej. cliente@correo.com).' };
    }

    c.email = limpio || undefined;
    setCachedClientEmail({ id: c.id, uuid: c.uuid, telefono: c.telefono }, limpio);

    this.registrarLog(
      this.getActiveAdminUser().nombre,
      'Admin',
      'Actualizar Correo Cliente',
      `Cliente: ${c.nombre} - Correo: ${limpio || 'Sin correo'}`
    );
    this.save();

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('colmado_store_updated'));
    }

    if (!this.demoMode) {
      import('./supabaseSyncService')
        .then(m => m.supabaseSync.syncClienteToSupabase(c))
        .catch(() => {});
    }

    return { success: true, email: c.email };
  }

  // EDITAR CLIENTE (Nombre, Apodo, Teléfono, Correo, Límite, Días de pago, PIN)
  public async editarCliente(
    idCliente: number,
    datos: {
      nombre: string;
      apodo?: string;
      telefono: string;
      email?: string;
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

    if (datos.email !== undefined) {
      const emailCheck = datos.email.trim().toLowerCase();
      if (emailCheck && !esEmailValido(emailCheck)) {
        return { success: false, message: 'El correo electrónico no tiene un formato válido.' };
      }
    }

    // Verificar que otro cliente no tenga ya ese teléfono
    const telExistente = this.clientes.find(
      cli => cli.id !== Number(idCliente) && cli.telefono.replace(/[^0-9]/g, '') === telLimpio
    );
    if (telExistente) {
      return { success: false, message: `Ya existe otro cliente (${telExistente.nombre}) con el teléfono ${telLimpio}` };
    }

    const pinNuevo = datos.pin !== undefined ? datos.pin.trim() : '';
    if (pinNuevo && !/^\d{4}$/.test(pinNuevo)) {
      return { success: false, message: 'El PIN debe tener exactamente 4 dígitos numéricos.' };
    }

    if (pinNuevo && !this.demoMode && isSupabaseConfigured && typeof navigator !== 'undefined' && !navigator.onLine) {
      return {
        success: false,
        message: 'Sin conexión a internet. Conéctate para cambiar el PIN del cliente en el servidor.'
      };
    }

    this.deletedClientPhones = this.deletedClientPhones.filter(p => p !== telLimpio);
    this.deletedClientIds = this.deletedClientIds.filter(id => id !== Number(idCliente));

    const anteriorNombre = c.nombre;
    const anteriorTelefono = c.telefono;
    const anteriorPin = c.pin;
    c.nombre = nombreLimpio;
    c.apodo = datos.apodo && datos.apodo.trim() ? datos.apodo.trim() : undefined;
    c.telefono = telLimpio;
    if (datos.email !== undefined) {
      const emailNorm = datos.email.trim().toLowerCase();
      c.email = emailNorm || undefined;
      setCachedClientEmail({ id: c.id, uuid: c.uuid, telefono: telLimpio }, emailNorm);
    }
    const parsedLimite = parseFloat(String(datos.limite));
    c.limite = !isNaN(parsedLimite) && parsedLimite >= 0 ? parsedLimite : (c.limite ?? 5000);
    c.diasPago = parseDiasPago(datos.diasPago || '15,30').join(',');

    if (pinNuevo) {
      c.pin = pinNuevo;
    }

    // Actualizar nombre y teléfono del Titular en la lista de personas autorizadas y purgar duplicados residuales
    let titularEncontrado = false;
    this.autorizados = this.autorizados.filter(a => {
      if (a.idCliente !== Number(idCliente)) return true;
      if (a.parentesco.toLowerCase() === 'titular') {
        if (!titularEncontrado) {
          a.nombre = nombreLimpio;
          a.telefono = telLimpio;
          titularEncontrado = true;
          return true;
        }
        return false; // Descartar titular duplicado
      }
      return true;
    });

    // Actualizar nombre del cliente en sus movimientos
    for (const mov of this.movimientos) {
      if (Number(mov.idCliente) === Number(idCliente)) {
        mov.nombreCliente = nombreLimpio;
      }
    }

    // Sincronizar con Supabase de forma atómica antes de confirmar cuando hay cambio de PIN
    if (!this.demoMode && isSupabaseConfigured) {
      try {
        const { supabaseSync } = await import('./supabaseSyncService');
        const syncRes = await supabaseSync.syncClienteToSupabaseDetallado(
          c,
          undefined,
          pinNuevo || undefined,
          anteriorTelefono
        );
        if (!syncRes.success && pinNuevo) {
          c.pin = anteriorPin;
          this.save();
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('colmado_store_updated'));
          }
          return {
            success: false,
            message: syncRes.message || 'No se pudo actualizar el PIN del cliente en el servidor.'
          };
        }
      } catch (err: any) {
        console.warn('Error sincronizando edición de cliente en Supabase:', err);
        if (pinNuevo) {
          c.pin = anteriorPin;
          this.save();
          return {
            success: false,
            message: err?.message || 'Error al actualizar el PIN del cliente en el servidor.'
          };
        }
      }
    }

    this.registrarLog(
      this.getActiveAdminUser().nombre,
      'Admin',
      'Editar Cliente',
      `Actualizado cliente #${c.id}: ${c.nombre} (antes: ${anteriorNombre}), Apodo: ${c.apodo || 'Sin apodo'}, Tel: ${c.telefono} (antes: ${anteriorTelefono}), Límite: $${c.limite}${pinNuevo ? ', PIN actualizado' : ''}`
    );
    this.save();

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('colmado_store_updated'));
    }

    this.callRemoteApi('editarCliente', { idCliente, ...datos }).catch(() => {});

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
      if (activeClientId) {
        const activoComoUuid = !!c.uuid && String(activeClientId) === String(c.uuid);
        const activoComoNumero = Number(activeClientId) === idNum;
        if (activoComoUuid || activoComoNumero) {
          localStorage.removeItem('colmado_current_client_id');
        }
      }
    }

    this.registrarLog(
      this.getActiveAdminUser().nombre,
      'Admin',
      'Eliminar Cliente',
      `Cliente #${idCliente} (${nombreEliminado}) eliminado. Saldo pendiente al eliminar: $${saldoEliminado}`
    );
    this.save();

    if (!this.demoMode) {
      // Eliminar en Supabase en segundo plano si está disponible
      import('./supabaseSyncService')
        .then(m => m.supabaseSync.deleteClienteFromSupabase({ id: idNum, uuid: c.uuid || null, telefono: cleanTel, numeroCuenta: numCuenta, nombre: nombreEliminado }))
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
    this.registrarLog(this.getActiveAdminUser().nombre, 'Admin', 'Actualizar Dias Pago', `Cliente: ${c.nombre}, Dias: ${c.diasPago}`);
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

    // Si es una solicitud iniciada por el cliente desde su propio portal (y límite > 0),
    // no permitimos que baje el límite por debajo de su deuda actual.
    // Para el Colmadero / Admin, se permite ajustar el límite libremente (0 = sin límite restrictivo).
    if (esCliente && limiteNum > 0 && c.saldo > limiteNum) {
      return { success: false, message: `La deuda (${c.saldo.toFixed(2)}) supera el nuevo límite solicitado` };
    }

    c.limite = limiteNum;
    const quien = esCliente ? `${c.nombre} (Cliente)` : this.getActiveAdminUser().nombre;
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

    if (!this.demoMode && isSupabaseConfigured && typeof navigator !== 'undefined' && !navigator.onLine) {
      return {
        success: false,
        message: 'Sin conexión a internet. Conéctate para cambiar el PIN del cliente en el servidor.'
      };
    }

    const pin = Math.floor(1000 + Math.random() * 9000).toString();

    if (!this.demoMode && isSupabaseConfigured) {
      try {
        const { supabaseSync } = await import('./supabaseSyncService');
        const syncRes = await supabaseSync.syncPinClienteDetallado({
          telefono: c.telefono,
          pin,
          supabaseClientId: c.uuid
        });
        if (!syncRes.success) {
          return {
            success: false,
            message: syncRes.message || 'No se pudo actualizar el PIN del cliente en el servidor.'
          };
        }
      } catch (err: any) {
        return {
          success: false,
          message: err?.message || 'Error al actualizar el PIN del cliente en el servidor.'
        };
      }
    }

    c.pin = pin;
    this.registrarLog(this.getActiveAdminUser().nombre, 'Admin', 'Generar PIN', `Cliente: ${c.nombre}`);
    this.save();

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('colmado_store_updated'));
    }

    this.callRemoteApi('generarPINCliente', { idCliente }).catch(() => {});

    return { success: true, pin, nombre: c.nombre };
  }

  public async cambiarPINCliente(idCliente: number, nuevoPin: string, pinActual?: string): Promise<{ success: boolean; message?: string; pin?: string }> {
    const cleanPin = String(nuevoPin).trim();
    if (!/^\d{4}$/.test(cleanPin)) {
      return { success: false, message: 'El nuevo PIN debe tener exactamente 4 dígitos numéricos' };
    }
    const c = this.clientes.find(cli => cli.id === Number(idCliente));
    if (!c) return { success: false, message: 'Cliente no encontrado' };

    // El PIN actual es obligatorio: lo valida el servidor (nunca el cliente).
    const cleanActual = String(pinActual || '').trim();
    if (!cleanActual) {
      return { success: false, message: 'Ingresa el PIN actual para cambiarlo' };
    }
    if (cleanPin === cleanActual) {
      return { success: false, message: 'El nuevo PIN debe ser diferente al PIN actual' };
    }
    if (c.pin && c.pin.trim() && c.pin.trim() !== cleanActual) {
      return { success: false, message: 'El PIN actual ingresado es incorrecto' };
    }

    if (!this.demoMode && isSupabaseConfigured) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        return {
          success: false,
          message: 'Sin conexión a internet. Conéctate para cambiar tu PIN en el servidor.'
        };
      }
      try {
        const cleanTel = c.telefono.replace(/[^0-9]/g, '');
        const { data, error } = await supabase.rpc('portal_cambiar_pin', {
          p_telefono: cleanTel,
          p_pin_actual: cleanActual,
          p_pin_nuevo: cleanPin
        });
        if (error) {
          console.warn('Error cambiando el PIN en Supabase:', error.message);
          return {
            success: false,
            message: error.message || 'No se pudo actualizar el PIN en el servidor.'
          };
        }
        if (data !== true) {
          return { success: false, message: 'El PIN actual no coincide con el registrado en el servidor.' };
        }
        if (this.portalCredenciales && this.portalCredenciales.telefono === cleanTel) {
          this.portalCredenciales.pin = cleanPin;
          if (this.getPersistedPortalSession()) {
            this.savePortalSession(this.portalCredenciales.telefono, cleanPin);
          }
        }
      } catch (err: any) {
        console.warn('Error cambiando el PIN en Supabase:', err);
        return {
          success: false,
          message: err?.message || 'No se pudo actualizar el PIN en el servidor. Intenta nuevamente.'
        };
      }
    }

    c.pin = cleanPin;
    this.registrarLog(c.nombre, 'Cliente', 'Cambio de PIN', `El cliente ${c.nombre} (#${c.id}) actualizó su PIN de seguridad`);
    this.save();

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('colmado_store_updated'));
    }

    this.callRemoteApi('actualizarPinCliente', { idCliente, pin: cleanPin }).catch(() => {});

    return { success: true, pin: cleanPin };
  }

  public getNumeroCuentaCliente(idCliente: number): string {
    const c = this.clientes.find(cli => cli.id === Number(idCliente));
    let cuenta = (c && c.numeroCuenta) ? c.numeroCuenta : generarNumeroCuentaCliente(idCliente, this.isDemoSession());
    if (this.isDemoSession() && cuenta.startsWith('CU-27001-')) {
      cuenta = cuenta.replace('CU-27001-', 'CU-DEMO-');
    }
    return cuenta;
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

    if (esCliente && this.tienePortalActivo()) {
      const res = await this.portalGestionarAutorizado('crear', { nombre, parentesco, telefono });
      if (!res.ok) return { success: false, message: res.message || 'No se pudo agregar el autorizado' };
      await this.refrescarPortal();
      return { success: true };
    }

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

    if (esCliente && this.tienePortalActivo()) {
      const uuid = this.portalAutorizadoUuids.get(Number(idAutorizado));
      if (!uuid) return { success: false, message: 'No se puede editar al titular desde el portal' };
      const res = await this.portalGestionarAutorizado('editar', { uuid, nombre, parentesco, telefono });
      if (!res.ok) return { success: false, message: res.message || 'No se pudo actualizar el autorizado' };
      await this.refrescarPortal();
      return { success: true };
    }

    a.nombre = nombre.trim();
    a.parentesco = parentesco.trim();
    if (telefono !== undefined) {
      a.telefono = telefono.trim() || undefined;
    }

    this.registrarLog(esCliente ? 'Cliente' : this.getActiveAdminUser().nombre, esCliente ? 'Cliente' : 'Admin', 'Editar Autorizado', `ID: ${idAutorizado}, ${nombre}`);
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

    if (esCliente && this.tienePortalActivo()) {
      const uuid = this.portalAutorizadoUuids.get(Number(idAutorizado));
      if (!uuid) return { success: false, message: 'Autorizado no encontrado en el servidor' };
      const res = await this.portalGestionarAutorizado('bloquear', { uuid, bloqueado });
      if (!res.ok) return { success: false, message: res.message || 'No se pudo actualizar el autorizado' };
      await this.refrescarPortal();
      return { success: true };
    }

    a.bloqueado = bloqueado;
    this.registrarLog(
      esCliente ? 'Cliente' : this.getActiveAdminUser().nombre,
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

    if (esCliente && this.tienePortalActivo()) {
      const uuid = this.portalAutorizadoUuids.get(Number(idAutorizado));
      if (!uuid) return { success: false, message: 'Autorizado no encontrado en el servidor' };
      const res = await this.portalGestionarAutorizado('eliminar', { uuid });
      if (!res.ok) return { success: false, message: res.message || 'No se pudo eliminar el autorizado' };
      await this.refrescarPortal();
      return { success: true };
    }

    const autorizadoEliminado = this.autorizados[idx];
    this.autorizados.splice(idx, 1);
    this.registrarLog(
      esCliente ? 'Cliente' : this.getActiveAdminUser().nombre,
      esCliente ? 'Cliente' : 'Admin',
      'Eliminar Autorizado',
      `Autorizado eliminado: ${autorizadoEliminado.nombre} (${autorizadoEliminado.parentesco}) - ID: ${idAutorizado}`
    );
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

  /**
   * Asegura que cualquier venta del POS guardada en `mdr_ventas_history_tsx` con `cliente_id`
   * esté vinculada y enriquecida en `this.movimientos` con su recibo completo (`itemsCompra`, `ticketNumero`, etc.).
   */
  private sincronizarVentasPosLocales(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem('mdr_ventas_history_tsx');
      if (!raw) {
        this.lastPosVentasRawSynced = null;
        this.lastPosMovCount = this.movimientos.length;
        return;
      }
      if (raw === this.lastPosVentasRawSynced && this.movimientos.length === this.lastPosMovCount) {
        return;
      }
      const ventas = JSON.parse(raw);
      if (!Array.isArray(ventas) || ventas.length === 0) {
        this.lastPosVentasRawSynced = raw;
        this.lastPosMovCount = this.movimientos.length;
        return;
      }

      let huboCambios = false;
      for (const v of ventas) {
        const cid = Number(v.cliente_id);
        if (!cid || isNaN(cid)) continue;
        const c = this.clientes.find(cli => Number(cli.id) === cid);
        if (!c) continue;

        const ticketStr = String(v.numero_ticket || '').trim();
        const itemsList = Array.isArray(v.items)
          ? v.items.map((it: any) => ({
              producto_id: it.producto_id,
              nombre: String(it.nombre || 'Producto'),
              cantidad: Number(it.cantidad || 1),
              precio_unitario: Number(it.precio_unitario || 0)
            }))
          : [];

        // Buscar si ya existe el movimiento para este ticket
        const existente = this.movimientos.find(
          m =>
            Number(m.idCliente) === cid &&
            ((ticketStr && (m.ticketNumero === ticketStr || (m.observaciones || '').includes(`[${ticketStr}]`))) ||
              (Math.abs(Number(m.monto || 0) - Number(v.total || 0)) < 0.05 &&
                Math.abs(new Date(m.fechaHora).getTime() - new Date(v.fecha).getTime()) < 90000))
        );

        if (existente) {
          if (!existente.itemsCompra && itemsList.length > 0) {
            existente.itemsCompra = itemsList;
            existente.ticketNumero = existente.ticketNumero || ticketStr || undefined;
            existente.metodoPago = existente.metodoPago || v.metodo_pago || (existente.pagado ? 'Efectivo' : 'Crédito');
            existente.subtotal = existente.subtotal ?? Number(v.subtotal || v.total || 0);
            existente.impuesto = existente.impuesto ?? Number(v.impuesto || 0);
            existente.descuento = existente.descuento ?? Number(v.descuento || 0);
            existente.montoRecibido = existente.montoRecibido ?? Number(v.monto_recibido || 0);
            existente.cambio = existente.cambio ?? Number(v.cambio || 0);
            huboCambios = true;
          }
        } else {
          // Crear movimiento para ventas hechas previamente en el POS a este cliente
          const esCredito = v.metodo_pago === 'Crédito';
          const montoTotal = Number(v.total || 0);
          if (montoTotal <= 0) continue;
          const nextMovId = this.movimientos.length > 0 ? Math.max(...this.movimientos.map(m => m.idMov)) + 1 : 1;
          const detalleTxt = itemsList
            .map((it: any) => `${it.cantidad}x ${it.nombre} (RD$${(it.cantidad * it.precio_unitario).toFixed(2)})`)
            .join(', ');
          const obs = `POS [${ticketStr || 'POS'}] (${v.metodo_pago || 'Efectivo'}) - ${detalleTxt}`;

          this.movimientos.push({
            idMov: nextMovId,
            uuid: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : undefined,
            idCliente: cid,
            idAutorizado: 0,
            tipo: 'Fiado',
            monto: montoTotal,
            fechaHora: v.fecha || timeSyncService.nowIso(),
            observaciones: obs,
            pagado: !esCredito,
            montoPagado: esCredito ? 0 : montoTotal,
            saldoPendiente: esCredito ? montoTotal : 0,
            nombreCliente: c.nombre,
            autorizadoNombre: c.nombre,
            autorizadoParentesco: 'Titular',
            ticketNumero: ticketStr || undefined,
            metodoPago: v.metodo_pago || 'Efectivo',
            subtotal: Number(v.subtotal ?? montoTotal),
            impuesto: Number(v.impuesto ?? 0),
            descuento: Number(v.descuento ?? 0),
            montoRecibido: Number(v.monto_recibido ?? montoTotal),
            cambio: Number(v.cambio ?? 0),
            itemsCompra: itemsList,
            esCompraContado: !esCredito
          });
          huboCambios = true;
        }
      }

      if (huboCambios) {
        this.save();
      }
      this.lastPosVentasRawSynced = raw;
      this.lastPosMovCount = this.movimientos.length;
    } catch {}
  }

  // HISTORIAL
  public getHistorialAdmin(): Movimiento[] {
    this.sincronizarVentasPosLocales();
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
    this.sincronizarVentasPosLocales();
    const clientesActivos = this.tieneBaseSincronizada()
      ? this.clientes
      : this.clientes.filter(c => !this.isClientDeleted(c.id, c.telefono, c.numeroCuenta));
    const mapaClientes = new Map(clientesActivos.map(c => [c.id, c.nombre]));
    const mapaAut = new Map(this.autorizados.map(a => [a.id, a]));
    const diasMap: Record<string, DiaGastoCliente> = {};

    for (const m of this.movimientos) {
      if (Number(m.idCliente) === Number(idCliente)) {
        const dates = formatearFechaHora(m.fechaHora);
        const key = obtenerFechaLocalIso(m.fechaHora) || (m.fechaHora ? m.fechaHora.slice(0, 10) : 'sin-fecha');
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
            fecha: dates.fechaLarga || dates.fechaTexto,
            totalFiados: 0,
            totalAbonos: 0,
            movimientos: []
          };
        }

        const monto = m.monto || 0;
        if (m.tipo === 'Fiado') {
          if (esFiadoReal(m)) {
            diasMap[key].totalFiados += monto;
          }
        }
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
    const { anio, mes, dia } = obtenerComponentesFechaRD(new Date());
    const inicioHoy = new Date(anio, mes, dia, 0, 0, 0);
    const finHoy = new Date(anio, mes, dia, 23, 59, 59, 999);

    let hoyFiados = 0;
    let hoyAbonos = 0;

    for (const m of this.movimientos) {
      const f = parsearFechaSegura(m.fechaHora);
      if (f && f >= inicioHoy && f <= finHoy) {
        if (m.tipo === 'Fiado') hoyFiados++;
        if (m.tipo === 'Abono') hoyAbonos++;
      }
    }

    return { hoyFiados, hoyAbonos };
  }

  public getEstadisticasAuditoria(): { totalLogs: number; hoy: number; admin: number } {
    const { anio, mes, dia } = obtenerComponentesFechaRD(new Date());
    const inicioHoy = new Date(anio, mes, dia, 0, 0, 0);
    const finHoy = new Date(anio, mes, dia, 23, 59, 59, 999);

    let hoyCount = 0;
    let adminCount = 0;

    const visibleAuditoria = this.developerMode
      ? this.auditoria
      : this.auditoria.filter(
          a => !a.detalle.toLowerCase().includes('desarrollador')
        );

    for (const a of visibleAuditoria) {
      const f = parsearFechaSegura(a.fecha);
      if (f && f >= inicioHoy && f <= finHoy) hoyCount++;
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
            !(l.usuario || '').toLowerCase().includes('desarrollador') &&
            !(l.detalle || '').toLowerCase().includes('desarrollador')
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

  // ══════════════════════════════════════════════════════════════════════════
  // GESTIÓN DE INVENTARIO: MULTIPLICADOR DE UNIDAD DE VENTA Y CAMBIOS DE PRECIOS
  // ══════════════════════════════════════════════════════════════════════════

  public getActiveAdminUser(): { nombre: string; email?: string; rol?: string } {
    if (this.tienePortalActivo()) {
      return { nombre: 'Cliente', rol: 'Cliente' };
    }
    try {
      const saved = localStorage.getItem('colmado_current_admin_user');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && (parsed.nombre || parsed.email)) {
          return {
            nombre: parsed.nombre || parsed.email || 'Administrador',
            email: parsed.email,
            rol: parsed.rol || 'Admin'
          };
        }
      }
    } catch {}
    return { nombre: 'Invitado', rol: 'Invitado' };
  }

  public getHistorialCambiosPrecios(productoId?: number): HistorialCambioPrecio[] {
    try {
      const raw = localStorage.getItem('colmapp_historial_cambios_precios');
      if (!raw) return [];
      const list: HistorialCambioPrecio[] = JSON.parse(raw);
      if (!Array.isArray(list)) return [];
      const filtered = productoId !== undefined
        ? list.filter((item) => Number(item.producto_id) === Number(productoId))
        : list;

      return filtered.map(item => {
        const pAnt = Number(item.precio_anterior ?? item.precioAnterior ?? 0);
        const pNuevo = Number(item.precio_nuevo ?? item.precioNuevo ?? 0);
        const dif = pNuevo - pAnt;
        const pct = pAnt > 0 ? (dif / pAnt) * 100 : 0;
        return {
          ...item,
          productoNombre: item.productoNombre || item.producto_nombre,
          usuarioNombre: item.usuarioNombre || item.usuario,
          usuarioRol: item.usuarioRol || item.usuario_rol || 'Admin',
          precioAnterior: pAnt,
          precioNuevo: pNuevo,
          costoAnterior: item.costoAnterior ?? item.costo_anterior,
          costoNuevo: item.costoNuevo ?? item.costo_nuevo,
          diferenciaPrecio: item.diferenciaPrecio ?? dif,
          porcentajeVariacion: item.porcentajeVariacion ?? pct
        };
      });
    } catch {
      return [];
    }
  }

  public getHistorialPrecios(productoId?: number): ErpPriceHistoryEntry[] {
    return this.getHistorialCambiosPrecios(productoId) as ErpPriceHistoryEntry[];
  }

  public registrarCambioPrecio(data: Omit<HistorialCambioPrecio, 'id' | 'fecha'>): HistorialCambioPrecio {
    const activeAdmin = this.getActiveAdminUser();
    const nuevo: HistorialCambioPrecio = {
      id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : 'HP-' + Date.now(),
      fecha: new Date().toISOString(),
      ...data,
      usuario: data.usuario || activeAdmin.nombre,
      usuario_rol: data.usuario_rol || activeAdmin.rol || 'Admin',
    };

    try {
      const actual = this.getHistorialCambiosPrecios();
      actual.unshift(nuevo);
      const recortado = actual.slice(0, 500);
      localStorage.setItem('colmapp_historial_cambios_precios', JSON.stringify(recortado));
    } catch (e) {
      console.warn('Error guardando historial de cambio de precio:', e);
    }

    const difPrecio = nuevo.precio_nuevo - nuevo.precio_anterior;
    const signo = difPrecio >= 0 ? '+' : '';
    const detalleMsg = `Precio: RD$ ${nuevo.precio_anterior.toFixed(2)} ➔ RD$ ${nuevo.precio_nuevo.toFixed(2)} (${signo}${difPrecio.toFixed(2)})${nuevo.costo_nuevo !== undefined && nuevo.costo_anterior !== undefined ? ` | Costo: RD$ ${nuevo.costo_anterior.toFixed(2)} ➔ RD$ ${nuevo.costo_nuevo.toFixed(2)}` : ''} - ${nuevo.motivo}`;

    this.registrarLog(
      nuevo.usuario,
      'Admin',
      `Cambio de Precio: ${nuevo.producto_nombre}`,
      detalleMsg
    );

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('colmapp_historial_precios_updated', { detail: nuevo }));
    }

    return nuevo;
  }

  public getProductoById(id: number | string): any | null {
    const storageKey = this.isDemoSession() ? 'mdr_pos_demo_products' : 'mdr_pos_real_products';
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const productos: any[] = JSON.parse(raw);
        return productos.find((p) => Number(p.id) === Number(id)) || null;
      }
    } catch {}
    return null;
  }

  public registrarMovimientoInventario(input: MovimientoInventarioInput): MovimientoInventarioResult {
    const storageKey = this.isDemoSession() ? 'mdr_pos_demo_products' : 'mdr_pos_real_products';
    let productos: any[] = [];
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) productos = JSON.parse(raw);
    } catch {}

    const prodIndex = productos.findIndex((p: any) => Number(p.id) === Number(input.productoId));
    const prod = prodIndex >= 0 ? productos[prodIndex] : null;

    const productoNombre = prod?.nombre || `Producto #${input.productoId}`;
    const stockAnterior = prod ? Number(prod.stock || 0) : 0;

    // Consultar la propiedad 'unidad_venta' (y factor_venta/factor_compra)
    const multiplicador = input.modoPresentacion !== false ? resolverMultiplicadorUnidad(prod) : 1;
    // Si la unidad es 32 (caja) y el usuario ingresa 1, se convierte en 32 unidades
    const unidadesEfectivas = Math.max(0, input.cantidad * multiplicador);

    const tipoNorm = (input.tipo || 'entrada').toLowerCase();
    let stockNuevo = stockAnterior;

    if (tipoNorm === 'entrada' || tipoNorm === 'devolucion') {
      stockNuevo = stockAnterior + unidadesEfectivas;
    } else if (tipoNorm === 'salida' || tipoNorm === 'merma') {
      stockNuevo = Math.max(0, stockAnterior - unidadesEfectivas);
    } else if (tipoNorm === 'ajuste') {
      stockNuevo = unidadesEfectivas;
    } else {
      stockNuevo = stockAnterior + unidadesEfectivas;
    }

    // Actualizar producto en almacenamiento local
    if (prod && prodIndex >= 0) {
      const precioAnterior = Number(prod.precio || 0);
      const costoAnterior = Number(prod.costo || 0);

      prod.stock = stockNuevo;
      if (input.costoUnitario !== undefined && input.costoUnitario > 0) {
        prod.costo = input.costoUnitario;
        if (multiplicador > 1) {
          prod.costo_bruto = input.costoUnitario * multiplicador;
        }
      }
      if (input.precioUnitario !== undefined && input.precioUnitario > 0) {
        prod.precio = input.precioUnitario;
      }

      productos[prodIndex] = prod;
      try {
        localStorage.setItem(storageKey, JSON.stringify(productos));
      } catch {}

      // Si cambió el precio o el costo, registrarlo en el historial de cambios de precio
      const precioNuevo = Number(prod.precio || 0);
      const costoNuevo = Number(prod.costo || 0);
      if ((input.precioUnitario !== undefined && precioNuevo !== precioAnterior) ||
          (input.costoUnitario !== undefined && costoNuevo !== costoAnterior)) {
        this.registrarCambioPrecio({
          producto_id: prod.id,
          producto_nombre: prod.nombre,
          precio_anterior: precioAnterior,
          precio_nuevo: precioNuevo,
          costo_anterior: costoAnterior,
          costo_nuevo: costoNuevo,
          usuario: input.usuario || this.getActiveAdminUser().nombre,
          motivo: `Movimiento de ${tipoNorm} (${unidadesEfectivas} unds)`
        });
      }

      // Sincronizar en segundo plano con Supabase si no está en demo
      if (!this.isDemoSession()) {
        import('./supabaseSyncService').then((m) => {
          m.supabaseSync.syncProductToSupabase(prod).catch(() => {});
        }).catch(() => {});
      }
    }

    // Registrar movimiento en el historial de movimientos de inventario (mdr_stock_movements_tsx)
    const activeUser = input.usuario || this.getActiveAdminUser().nombre;
    const movimientoLog = {
      id: Date.now(),
      tipo: tipoNorm,
      producto_id: input.productoId,
      producto_nombre: productoNombre,
      cantidad_ingresada: input.cantidad,
      multiplicador,
      cantidad: unidadesEfectivas,
      costo_unitario: input.costoUnitario || prod?.costo || 0,
      precio_unitario: input.precioUnitario || prod?.precio || 0,
      proveedor: input.proveedor,
      factura_referencia: input.facturaReferencia,
      notas: input.notas,
      fecha: new Date().toISOString(),
      stock_anterior: stockAnterior,
      stock_nuevo: stockNuevo,
      usuario: activeUser,
    };

    try {
      const rawMovs = localStorage.getItem('mdr_stock_movements_tsx') || '[]';
      const parsedMovs = JSON.parse(rawMovs);
      parsedMovs.unshift(movimientoLog);
      localStorage.setItem('mdr_stock_movements_tsx', JSON.stringify(parsedMovs.slice(0, 1000)));
    } catch {}

    // Auditoría general
    this.registrarLog(
      activeUser,
      'Admin',
      `Inventario (${tipoNorm.toUpperCase()})`,
      `${productoNombre}: ${input.cantidad} ${multiplicador > 1 ? `caja(s)/paq (${multiplicador} unds) = ${unidadesEfectivas} unds` : 'unds'}. Stock: ${stockAnterior} ➔ ${stockNuevo}`
    );

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('colmapp_pos_stock_updated', {
        detail: {
          productoId: input.productoId,
          stockNuevo,
          stockAnterior,
          unidadesEfectivas
        }
      }));
      window.dispatchEvent(new CustomEvent('colmado_store_updated'));
    }

    return {
      success: true,
      productoId: input.productoId,
      productoNombre,
      tipo: tipoNorm,
      cantidadIngresada: input.cantidad,
      multiplicadorAplicado: multiplicador,
      unidadesEfectivas,
      stockAnterior,
      stockNuevo,
      costoUnitario: input.costoUnitario,
      precioUnitario: input.precioUnitario,
      mensaje: `Movimiento de ${tipoNorm} procesado exitosamente: ${unidadesEfectivas} unidades registradas.`
    };
  }
}

export interface ErpPriceHistoryEntry extends HistorialCambioPrecio {
  productoNombre: string;
  usuarioNombre: string;
  precioAnterior: number;
  precioNuevo: number;
  diferenciaPrecio: number;
  porcentajeVariacion: number;
}

export interface HistorialCambioPrecio {
  id: string;
  producto_id: number;
  producto_nombre: string;
  productoNombre?: string;
  precio_anterior: number;
  precioAnterior?: number;
  precio_nuevo: number;
  precioNuevo?: number;
  costo_anterior?: number;
  costoAnterior?: number;
  costo_nuevo?: number;
  costoNuevo?: number;
  precio_mayorista_anterior?: number;
  precio_mayorista_nuevo?: number;
  usuario: string;
  usuarioNombre?: string;
  usuario_rol?: string;
  usuarioRol?: string;
  fecha: string;
  motivo: string;
  detalles?: string;
  diferenciaPrecio?: number;
  porcentajeVariacion?: number;
}

export interface MovimientoInventarioInput {
  productoId: number;
  tipo: 'entrada' | 'salida' | 'devolucion' | 'ajuste' | 'merma' | string;
  cantidad: number;
  costoUnitario?: number;
  precioUnitario?: number;
  proveedor?: string;
  facturaReferencia?: string;
  notas?: string;
  usuario?: string;
  modoPresentacion?: boolean;
}

export interface MovimientoInventarioResult {
  success: boolean;
  productoId: number;
  productoNombre: string;
  tipo: string;
  cantidadIngresada: number;
  multiplicadorAplicado: number;
  unidadesEfectivas: number;
  stockAnterior: number;
  stockNuevo: number;
  costoUnitario?: number;
  precioUnitario?: number;
  mensaje: string;
}

/**
 * Extrae y resuelve el multiplicador numérico de empaque o unidad de venta de un producto.
 * Si la unidad de venta es "32" o "32 (caja)" o "Caja de 32" o factor_venta es 32,
 * devuelve 32 para que 1 caja = 32 unidades.
 */
export function resolverMultiplicadorUnidad(producto?: {
  unidad_venta?: string | number;
  factor_venta?: number;
  factor_compra?: number;
  unidad_compra?: string | number;
} | null): number {
  if (!producto) return 1;

  // 1. factor_venta numérico directo
  if (producto.factor_venta && Number(producto.factor_venta) > 1) {
    return Number(producto.factor_venta);
  }

  // 2. unidad_venta (si es número o contiene un número como "32", "32 (caja)", "Caja de 32", "Caja (32)")
  if (producto.unidad_venta !== undefined && producto.unidad_venta !== null) {
    if (typeof producto.unidad_venta === 'number' && producto.unidad_venta > 0) {
      return Number(producto.unidad_venta);
    }
    const str = String(producto.unidad_venta).trim();
    const numDirecto = parseFloat(str);
    if (!isNaN(numDirecto) && numDirecto > 1 && /^\d+(\.\d+)?$/.test(str)) {
      return numDirecto;
    }
    const match = str.match(/\b(\d+(?:\.\d+)?)\b/);
    if (match) {
      const extraido = parseFloat(match[1]);
      if (extraido > 1) return extraido;
    }
  }

  // 3. factor_compra numérico si está configurado
  if (producto.factor_compra && Number(producto.factor_compra) > 1) {
    return Number(producto.factor_compra);
  }

  // 4. unidad_compra si contiene número (ej: "Caja de 24")
  if (producto.unidad_compra !== undefined && producto.unidad_compra !== null) {
    const strComp = String(producto.unidad_compra).trim();
    const matchComp = strComp.match(/\b(\d+(?:\.\d+)?)\b/);
    if (matchComp) {
      const extraidoComp = parseFloat(matchComp[1]);
      if (extraidoComp > 1) return extraidoComp;
    }
  }

  return 1;
}

export const store = new StoreService();
