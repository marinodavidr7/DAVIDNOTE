import { supabase, testSupabaseConnection, SupabaseConnectionStatus, isSupabaseConfigured } from '../lib/supabaseClient';
import { store, DEMO_CLIENT_PHONES, aplicarFifoMovimientos, type AuditoriaSaldosMasivoResultado, type ClienteAuditadoSaldo } from './storeService';
import { Cliente, CuentaCliente, IdentificadorCliente, Movimiento, Autorizado, DatosColmado, Usuario, RolUsuario, generarNumeroCuentaCliente } from '../types';
import { timeSyncService } from './timeSyncService';
import { inventoryService, EntradaInventarioInput, EntradaInventarioResult } from './inventoryService';
import { supabaseCache } from './supabaseCacheService';
import { generarCodigoQrCliente } from '../utils/qrCode';

const normalizarComparacion = (valor?: string | null) =>
  (valor || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

const esRegistroDemo = (nombre?: string | null, telefono?: string | null): boolean => {
  const nombreLimpio = (nombre || '').trim();
  if (/\(demo\)\s*$/i.test(nombreLimpio)) return true;
  const telLimpio = (telefono || '').replace(/[^0-9]/g, '');
  return DEMO_CLIENT_PHONES.includes(telLimpio) || DEMO_CLIENT_PHONES.includes(telLimpio.slice(-10));
};

// Plan de reparación de titulares duplicados en Supabase (acción explícita, nunca automática).
export interface AccionReparacionTitular {
  accion: 'renombrar' | 'eliminar_duplicado';
  autorizadoId: string;
  clienteId: string;
  nombreCliente: string;
  nombreActual: string;
  nombreCorregido?: string;
}

export interface SyncResult {
  success: boolean;
  message: string;
  detalles?: {
    clientesSubidos?: number;
    movimientosSubidos?: number;
    autorizadosSubidos?: number;
    datosColmadoActualizados?: boolean;
    errores?: string[];
  };
}

export class SupabaseSyncService {
  private lastCheckStatus: SupabaseConnectionStatus | null = null;
  private isSyncing = false;
  private inFlightPullPromise: Promise<SyncResult> | null = null;
  private inFlightProductosPromise: Promise<{ items: any[]; parcial: boolean } | null> | null = null;
  private inFlightVentasPromise: Promise<any[] | null> | null = null;
  private inFlightGastosPromise: Promise<any[] | null> | null = null;
  private remoteClienteUuidCache = new Map<number, string>();
  private remoteAutorizadoUuidCache = new Map<string, string>();
  private inFlightMovUuids = new Set<string>();
  private offlineMovQueue: Array<{
    mov: Movimiento;
    telefono?: string;
    numeroCuenta?: string;
    nuevoSaldo?: number;
    timestamp: string;
    intentos?: number;
  }> = [];
  private offlineVentasQueue: Array<{
    venta: any;
    timestamp: string;
    intentos?: number;
  }> = [];
  private offlineMovFailed: Array<{
    mov: Movimiento;
    telefono?: string;
    numeroCuenta?: string;
    nuevoSaldo?: number;
    timestamp: string;
    intentos: number;
    fallido: string;
  }> = [];
  private offlineVentasFailed: Array<{
    venta: any;
    timestamp: string;
    intentos: number;
    fallido: string;
  }> = [];
  private offlineMovDeleteQueue: Array<{ uuid: string; clienteIdLocal?: number; timestamp: string }> = [];
  private flushing = false;

  private static readonly MAX_INTENTOS_COLA = 10;
  private static readonly QUEUE_MOVS_KEY = 'colmado_supabase_offline_movs';
  private static readonly QUEUE_MOVS_FALLIDOS_KEY = 'colmado_supabase_offline_movs_fallidos';
  private static readonly QUEUE_MOVS_DELETES_KEY = 'colmado_supabase_offline_mov_deletes';
  private static readonly QUEUE_VENTAS_KEY = 'colmado_supabase_offline_ventas';
  private static readonly QUEUE_VENTAS_FALLIDOS_KEY = 'colmado_supabase_offline_ventas_fallidos';
  private static readonly UUID_TO_CLIENT_ID_KEY = 'colmado_uuid_to_client_local_id';
  private static readonly NEXT_CLIENT_ID_KEY = 'colmado_client_local_id_next';

  constructor() {
    this.loadOfflineQueue();
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        void this.flushOfflineQueue();
      });
    }
  }

  private esArreglo(valor: unknown): valor is any[] {
    return Array.isArray(valor);
  }

  private leerLocalStorageJSON(clave: string): any {
    try {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(clave) : null;
      if (!raw) return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  private loadOfflineQueue() {
    const parsedMovs = this.leerLocalStorageJSON(SupabaseSyncService.QUEUE_MOVS_KEY);
    this.offlineMovQueue = this.esArreglo(parsedMovs)
      ? parsedMovs.filter(
          (item: any) => item && item.mov && typeof item.mov === 'object' && !Number.isNaN(Number(item.mov?.monto))
        )
      : [];

    const parsedVentas = this.leerLocalStorageJSON(SupabaseSyncService.QUEUE_VENTAS_KEY);
    this.offlineVentasQueue = this.esArreglo(parsedVentas)
      ? parsedVentas.filter((item: any) => item && item.venta && typeof item.venta === 'object')
      : [];

    const parsedMovFallidos = this.leerLocalStorageJSON(SupabaseSyncService.QUEUE_MOVS_FALLIDOS_KEY);
    this.offlineMovFailed = this.esArreglo(parsedMovFallidos)
      ? parsedMovFallidos.filter((item: any) => item && item.mov && typeof item.mov === 'object')
      : [];

    const parsedVentasFallidos = this.leerLocalStorageJSON(SupabaseSyncService.QUEUE_VENTAS_FALLIDOS_KEY);
    this.offlineVentasFailed = this.esArreglo(parsedVentasFallidos)
      ? parsedVentasFallidos.filter((item: any) => item && item.venta && typeof item.venta === 'object')
      : [];

    const parsedDeletes = this.leerLocalStorageJSON(SupabaseSyncService.QUEUE_MOVS_DELETES_KEY);
    this.offlineMovDeleteQueue = this.esArreglo(parsedDeletes)
      ? parsedDeletes.filter((item: any) => item && typeof item.uuid === 'string' && item.uuid.length === 36)
      : [];
  }

  private saveOfflineQueue() {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(SupabaseSyncService.QUEUE_MOVS_KEY, JSON.stringify(this.offlineMovQueue));
        localStorage.setItem(SupabaseSyncService.QUEUE_VENTAS_KEY, JSON.stringify(this.offlineVentasQueue));
        localStorage.setItem(SupabaseSyncService.QUEUE_MOVS_FALLIDOS_KEY, JSON.stringify(this.offlineMovFailed));
        localStorage.setItem(SupabaseSyncService.QUEUE_VENTAS_FALLIDOS_KEY, JSON.stringify(this.offlineVentasFailed));
        localStorage.setItem(SupabaseSyncService.QUEUE_MOVS_DELETES_KEY, JSON.stringify(this.offlineMovDeleteQueue));
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('colmado_supabase_queue_changed', { detail: { count: this.offlineMovQueue.length + this.offlineVentasQueue.length + this.offlineMovDeleteQueue.length } }));
        window.dispatchEvent(new CustomEvent('colmado_supabase_failed_changed', { detail: { count: this.getFailedOfflineCount() } }));
      }
    } catch (e) {
      console.warn('Error guardando cola offline de Supabase:', e);
    }
  }

  private moverFallidoMov(item: any, intentos: number) {
    this.offlineMovFailed.push({
      ...item,
      intentos,
      fallido: timeSyncService.nowIso(),
    });
    if (this.offlineMovFailed.length > 50) this.offlineMovFailed = this.offlineMovFailed.slice(-50);
  }

  private moverFallidoVenta(item: any, intentos: number) {
    this.offlineVentasFailed.push({
      ...item,
      intentos,
      fallido: timeSyncService.nowIso(),
    });
    if (this.offlineVentasFailed.length > 50) this.offlineVentasFailed = this.offlineVentasFailed.slice(-50);
  }

  private claveItemMov(item: { mov: Movimiento; timestamp: string }): string {
    return item.mov?.uuid ? String(item.mov.uuid) : `idmov-${item.mov?.idMov}-${item.timestamp}`;
  }

  private claveItemVenta(item: { venta: any; timestamp: string }): string {
    const v = item.venta || {};
    return v.numero_ticket ? `ticket-${v.numero_ticket}` : `venta-${v.id || v.fecha || item.timestamp}`;
  }

  public getPendingMovimientoUuids(): string[] {
    return this.offlineMovQueue.map(item => item.mov.uuid).filter(Boolean) as string[];
  }

  public getPendingOfflineCount(): number {
    return this.offlineMovQueue.length + this.offlineVentasQueue.length + this.offlineMovDeleteQueue.length;
  }

  public getPendingDeleteMovUuids(): Set<string> {
    return new Set(this.offlineMovDeleteQueue.map(d => d.uuid));
  }

  public enqueueDeleteMovimientos(uuids: string[], clienteIdLocal?: number) {
    if (store.isDemoSession() || uuids.length === 0) return;
    let added = false;
    for (const uuid of uuids) {
      if (!uuid || uuid.length !== 36) continue;
      if (!this.offlineMovDeleteQueue.some(d => d.uuid === uuid)) {
        this.offlineMovDeleteQueue.push({
          uuid,
          clienteIdLocal,
          timestamp: timeSyncService.nowIso()
        });
        added = true;
      }
    }
    if (added) this.saveOfflineQueue();
  }

  public getFailedOfflineCount(): number {
    return this.offlineMovFailed.length + this.offlineVentasFailed.length;
  }

  public getFailedOfflineItems(): Array<{ descripcion: string; fallido: string }> {
    const movs = this.offlineMovFailed.map((item) => ({
      descripcion: `${item.mov?.tipo || 'Movimiento'} de ${this.formatearMontoSeguro(item.mov?.monto)} (${item.mov?.uuid ? String(item.mov.uuid).slice(0, 8) : `idMov ${item.mov?.idMov}`})`,
      fallido: item.fallido,
    }));
    const ventas = this.offlineVentasFailed.map((item) => ({
      descripcion: `Venta #${item.venta?.numero_ticket || item.venta?.id || '?'} · ${this.formatearMontoSeguro(item.venta?.total)}`,
      fallido: item.fallido,
    }));
    return [...movs, ...ventas];
  }

  private formatearMontoSeguro(valor: unknown): string {
    const numero = Number(valor);
    return Number.isFinite(numero) ? `RD$${numero.toFixed(2)}` : 'RD$?';
  }

  public async reintentarFallidos(): Promise<number> {
    const total = this.getFailedOfflineCount();
    if (total === 0) return 0;
    for (const item of this.offlineMovFailed) {
      this.offlineMovQueue.push({ ...item, intentos: 0 });
    }
    for (const item of this.offlineVentasFailed) {
      this.offlineVentasQueue.push({ ...item, intentos: 0 });
    }
    this.offlineMovFailed = [];
    this.offlineVentasFailed = [];
    this.saveOfflineQueue();
    await this.flushOfflineQueue();
    return total;
  }

  public clearFailedOfflineItems(): void {
    this.offlineMovFailed = [];
    this.offlineVentasFailed = [];
    this.saveOfflineQueue();
  }

  public getPendingOrInFlightMovUuids(): Set<string> {
    const out = new Set<string>(this.inFlightMovUuids);
    for (const item of this.offlineMovQueue) {
      if (item.mov?.uuid) out.add(item.mov.uuid);
    }
    return out;
  }

  public enqueueMovimiento(mov: Movimiento, telefono?: string, numeroCuenta?: string, nuevoSaldo?: number) {
    if (store.isDemoSession()) return;
    const exists = this.offlineMovQueue.some(item => (item.mov.uuid && item.mov.uuid === mov.uuid) || (item.mov.idMov && item.mov.idMov === mov.idMov));
    if (!exists) {
      this.offlineMovQueue.push({
        mov,
        telefono,
        numeroCuenta,
        nuevoSaldo,
        timestamp: timeSyncService.nowIso()
      });
      this.saveOfflineQueue();
    }
  }

  public async flushOfflineQueue(): Promise<{ processed: number; failed: number }> {
    if (this.flushing) {
      return { processed: 0, failed: 0 };
    }
    if (
      !isSupabaseConfigured ||
      (this.offlineMovQueue.length === 0 && this.offlineVentasQueue.length === 0 && this.offlineMovDeleteQueue.length === 0) ||
      (typeof navigator !== 'undefined' && !navigator.onLine)
    ) {
      return { processed: 0, failed: 0 };
    }

    this.flushing = true;
    const procesadasMov = new Set<string>();
    const procesadasVentas = new Set<string>();
    const procesadosDeletes = new Set<string>();
    let processed = 0;

    try {
      // 0. Eliminaciones pendientes de movimientos consolidados
      if (this.offlineMovDeleteQueue.length > 0) {
        const uuids = this.offlineMovDeleteQueue.map(d => d.uuid);
        const { error: delErr } = await supabase.from('movimientos').delete().in('id', uuids);
        if (!delErr) {
          for (const u of uuids) {
            procesadosDeletes.add(u);
            processed++;
          }
        }
      }
      // 1. Movimientos (end-to-end directo a Supabase, con idempotencia por UUID)
      for (const item of [...this.offlineMovQueue]) {
        try {
          const ok = await this.directSyncMovimiento(item.mov, item.telefono, item.numeroCuenta, item.nuevoSaldo);
          if (ok) {
            processed++;
            procesadasMov.add(this.claveItemMov(item));
            continue;
          }
          item.intentos = (item.intentos ?? 0) + 1;
          if (item.intentos >= SupabaseSyncService.MAX_INTENTOS_COLA) {
            this.moverFallidoMov(item, item.intentos);
            procesadasMov.add(this.claveItemMov(item));
          }
        } catch {
          item.intentos = (item.intentos ?? 0) + 1;
          if (item.intentos >= SupabaseSyncService.MAX_INTENTOS_COLA) {
            this.moverFallidoMov(item, item.intentos);
            procesadasMov.add(this.claveItemMov(item));
          }
        }
      }

      // 2. Ventas del POS (misma mecánica: reintentos con tope y lista de fallidos)
      for (const item of [...this.offlineVentasQueue]) {
        try {
          const ok = await this.directSyncVenta(item.venta);
          if (ok) {
            processed++;
            procesadasVentas.add(this.claveItemVenta(item));
            continue;
          }
          item.intentos = (item.intentos ?? 0) + 1;
          if (item.intentos >= SupabaseSyncService.MAX_INTENTOS_COLA) {
            this.moverFallidoVenta(item, item.intentos);
            procesadasVentas.add(this.claveItemVenta(item));
          }
        } catch {
          item.intentos = (item.intentos ?? 0) + 1;
          if (item.intentos >= SupabaseSyncService.MAX_INTENTOS_COLA) {
            this.moverFallidoVenta(item, item.intentos);
            procesadasVentas.add(this.claveItemVenta(item));
          }
        }
      }

      // Quitar de las colas SOLO lo procesado (éxito o agotado de reintentos),
      // conservando lo encolado mientras tanto.
      if (procesadasMov.size > 0) {
        this.offlineMovQueue = this.offlineMovQueue.filter((item) => !procesadasMov.has(this.claveItemMov(item)));
      }
      if (procesadasVentas.size > 0) {
        this.offlineVentasQueue = this.offlineVentasQueue.filter((item) => !procesadasVentas.has(this.claveItemVenta(item)));
      }
      if (procesadosDeletes.size > 0) {
        this.offlineMovDeleteQueue = this.offlineMovDeleteQueue.filter((d) => !procesadosDeletes.has(d.uuid));
      }

      this.saveOfflineQueue();
      return { processed, failed: this.offlineMovQueue.length + this.offlineVentasQueue.length + this.offlineMovDeleteQueue.length + this.getFailedOfflineCount() };
    } finally {
      this.flushing = false;
    }
  }

  /**
   * Busca UN cliente remoto de forma segura. Prueba en orden: uuid, teléfono, tarjeta.
   * Nunca usa .maybeSingle() sobre un OR de columnas distintas: cada lookup es .eq()
   * y detecta explícitamente conflictos (más de una fila, o teléfono y tarjeta que
   * apuntan a clientes distintos). Devuelve { id } o { error } (nada se modifica).
   */
  private async buscarClienteRemoto(ref: {
    uuid?: string | null;
    telefono?: string | null;
    telefonoAlternativo?: string | null;
    numeroCuenta?: string | null;
  }): Promise<{ id: string | null; error?: string }> {
    try {
      if (ref.uuid) {
        const { data } = await supabase.from('clientes').select('id').eq('id', ref.uuid).limit(2);
        if (data && data.length > 0) return { id: String(data[0].id) };
      }

      let porTelefono: string[] = [];
      const telefonos: string[] = [];
      for (const tel of [ref.telefono, ref.telefonoAlternativo]) {
        const clean = String(tel || '').replace(/[^0-9]/g, '');
        if (clean && !telefonos.includes(clean)) telefonos.push(clean);
      }
      for (const cleanTel of telefonos) {
        const { data } = await supabase.from('clientes').select('id').eq('telefono', cleanTel).limit(2);
        for (const d of data || []) {
          const id = String((d as any).id);
          if (!porTelefono.includes(id)) porTelefono.push(id);
        }
        if (porTelefono.length > 1) {
          return { id: null, error: 'Conflicto: hay más de un cliente remoto con ese teléfono; no se tocó nada.' };
        }
      }

      let porCuenta: string[] = [];
      if (ref.numeroCuenta) {
        const cuenta = String(ref.numeroCuenta).trim();
        if (cuenta) {
          const { data } = await supabase.from('clientes').select('id').eq('numero_cuenta', cuenta).limit(2);
          porCuenta = (data || []).map((d: any) => String(d.id));
          if (porCuenta.length > 1) {
            return { id: null, error: 'Conflicto: hay más de un cliente remoto con esa tarjeta; no se tocó nada.' };
          }
        }
      }

      if (porTelefono.length === 1 && porCuenta.length === 1 && porTelefono[0] !== porCuenta[0]) {
        return { id: null, error: 'Conflicto: el teléfono y la tarjeta pertenecen a clientes remotos distintos; no se tocó nada.' };
      }

      const id = porTelefono[0] || porCuenta[0] || null;
      return { id };
    } catch (e: any) {
      return { id: null, error: e?.message || 'Error buscando el cliente en Supabase' };
    }
  }

  /**
   * Descarga TODAS las filas de una tabla paginando (400 por página).
   * Si una página falla, devuelve error: nunca entrega datos parciales en silencio.
   */
  private async fetchAllRows(
    tabla: string,
    columnas: string,
    orderColumna: string,
    ascendente = true
  ): Promise<{ data: any[] | null; error?: any }> {
    const PAGE_SIZE = 400;
    const acumulados: any[] = [];
    let from = 0;
    while (true) {
      const to = from + PAGE_SIZE - 1;
      const { data, error } = await supabase
        .from(tabla)
        .select(columnas)
        .order(orderColumna, { ascending: ascendente })
        .range(from, to);
      if (error) return { data: null, error };
      const lote = data || [];
      acumulados.push(...lote);
      if (lote.length < PAGE_SIZE) break;
      from += PAGE_SIZE;
    }
    return { data: acumulados };
  }

  /** UUID remoto del cliente local con id numérico dado (o null). */
  private uuidDeClienteLocal(idLocal: number | null | undefined): string | null {
    if (!idLocal) return null;
    try {
      const local = store.getClientesRaw().find((c) => Number(c.id) === Number(idLocal));
      return (local as any)?.uuid || null;
    } catch {
      return null;
    }
  }

  private cargarMapaIdsLocales(clave: string): Record<string, number> {
    try {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(clave) : null;
      const parsed = raw ? JSON.parse(raw) : {};
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
      return {};
    } catch {
      return {};
    }
  }

  private guardarMapaIdsLocales(clave: string, mapa: Record<string, number>): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(clave, JSON.stringify(mapa));
      }
    } catch (e) {
      console.warn('[SupabaseSync] No se pudo guardar el mapa uuid→id local:', e);
    }
  }

  /**
   * Asigna IDs numéricos locales estables por UUID remoto.
   * En el primer arranque siembra el mapa desde el store local (clientes que ya
   * tienen uuid) para no cambiar los IDs existentes; los nuevos reciben el
   * siguiente correlativo.
   */
  private asignarIdsLocalesEstables(
    claveMapa: string,
    claveContador: string,
    uuids: string[]
  ): Map<string, number> {
    const mapa = this.cargarMapaIdsLocales(claveMapa);

    // Semilla inicial desde el store (solo clientes locales con uuid)
    try {
      for (const c of store.getClientesRaw()) {
        const uuid = (c as any)?.uuid;
        const idLocal = Number(c.id);
        if (uuid && Number.isFinite(idLocal) && idLocal > 0 && mapa[String(uuid)] === undefined) {
          mapa[String(uuid)] = idLocal;
        }
      }
    } catch {}

    let siguiente = 1;
    for (const key of Object.keys(mapa)) {
      const valor = Number(mapa[key]);
      if (Number.isFinite(valor) && valor >= siguiente) siguiente = valor + 1;
    }
    try {
      const guardado = typeof localStorage !== 'undefined' ? Number(localStorage.getItem(claveContador)) : NaN;
      if (Number.isFinite(guardado) && guardado >= siguiente) siguiente = guardado;
    } catch {}

    const resultado = new Map<string, number>();
    for (const uuid of uuids) {
      if (!uuid) continue;
      const existente = mapa[String(uuid)];
      if (existente !== undefined) {
        resultado.set(uuid, existente);
        continue;
      }
      mapa[String(uuid)] = siguiente;
      resultado.set(uuid, siguiente);
      siguiente += 1;
    }

    this.guardarMapaIdsLocales(claveMapa, mapa);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(claveContador, String(siguiente));
      }
    } catch {}
    return resultado;
  }

  /**
   * Auditoría y recálculo masivo de saldos directamente en Supabase.
   * Preferencia: RPC auditar_y_recalcular_saldos_masivo (atómico, server-side).
   * Respaldo (si la RPC aún no se ha instalado): recorre clientes y movimientos
   * paginados, aplica FIFO en JavaScript y actualiza clientes.saldo y los campos
   * saldo_pendiente/monto_pagado/pagado de los movimientos modificados.
   */
  public async auditarYRecalcularSaldosMasivoSupabase(clienteIdRemoto?: string | null): Promise<AuditoriaSaldosMasivoResultado & { ok: boolean }> {
    if (!isSupabaseConfigured || store.isDemoSession()) {
      return { ok: false, revisados: 0, corregidos: [], errores: ['Supabase no está disponible en este entorno.'], origen: 'rpc' };
    }

    const rpcResult = await this.auditarSaldosMasivoViaRpc(clienteIdRemoto ?? null);
    if (rpcResult) return rpcResult;

    return this.auditarSaldosMasivoFallback(clienteIdRemoto ?? null);
  }

  private async auditarSaldosMasivoViaRpc(clienteIdRemoto: string | null): Promise<AuditoriaSaldosMasivoResultado & { ok: boolean } | null> {
    try {
      const { data, error } = await supabase.rpc('auditar_y_recalcular_saldos_masivo', {
        p_cliente_id: clienteIdRemoto
      });
      if (error) {
        console.warn('[SupabaseSync] RPC auditar_y_recalcular_saldos_masivo no disponible, usando respaldo local:', error.message);
        return null;
      }
      const parsed = typeof data === 'string' ? JSON.parse(data) : data;
      const corregidosRaw: any[] = Array.isArray(parsed?.corregidos) ? parsed.corregidos : [];
      const corregidos: ClienteAuditadoSaldo[] = [];
      if (corregidosRaw.length > 0) {
        const resNombres = await this.fetchAllRows('clientes', 'id,nombre', 'id');
        const nombrePorId = new Map<string, string>(
          (resNombres.data || []).map((c: any) => [String(c.id), c.nombre])
        );
        for (const item of corregidosRaw) {
          corregidos.push({
            idCliente: Number(item.cliente_id) || 0,
            nombre: nombrePorId.get(String(item.cliente_id)) || `#${String(item.cliente_id).slice(0, 8)}`,
            fiadosTotal: Number(item.total_fiados) || 0,
            abonosTotal: Number(item.total_abonos) || 0,
            saldoAnterior: Number(item.saldo_anterior) || 0,
            saldoNuevo: Number(item.saldo_nuevo) || 0,
            diferencia: Number(item.diferencia) || 0
          });
        }
      }
      return {
        ok: true,
        revisados: Number(parsed?.revisados) || 0,
        corregidos,
        errores: [],
        origen: 'rpc'
      };
    } catch (e: any) {
      console.warn('[SupabaseSync] Excepción en RPC auditar_y_recalcular_saldos_masivo, usando respaldo local:', e?.message || e);
      return null;
    }
  }

  private async auditarSaldosMasivoFallback(clienteIdRemoto: string | null): Promise<AuditoriaSaldosMasivoResultado & { ok: boolean }> {
    const resultado: AuditoriaSaldosMasivoResultado & { ok: boolean } = {
      ok: true,
      revisados: 0,
      corregidos: [],
      errores: [],
      origen: 'fallback'
    };

    const resClientes = await this.fetchAllRows('clientes', 'id,nombre,saldo,limite', 'id');
    if (resClientes.error) {
      return { ...resultado, ok: false, errores: [`No se pudieron leer los clientes: ${resClientes.error?.message || resClientes.error}`] };
    }
    const clientes = (resClientes.data || []).filter((c: any) =>
      !clienteIdRemoto || String(c.id) === String(clienteIdRemoto)
    );

    const resMovs = await this.fetchAllRows(
      'movimientos',
      'id,cliente_id,tipo,monto,fecha_hora,observaciones,metodo_pago,codigo,pagado,saldo_pendiente,monto_pagado',
      'id'
    );
    if (resMovs.error) {
      return { ...resultado, ok: false, errores: [`No se pudieron leer los movimientos: ${resMovs.error?.message || resMovs.error}`] };
    }

    const movsPorCliente = new Map<string, any[]>();
    for (const m of resMovs.data || []) {
      const key = String(m.cliente_id);
      if (!movsPorCliente.has(key)) movsPorCliente.set(key, []);
      movsPorCliente.get(key)!.push(m);
    }

    for (const cliente of clientes) {
      try {
        resultado.revisados += 1;
        const movsCliente: any[] = movsPorCliente.get(String(cliente.id)) || [];
        const ordenados = [...movsCliente].sort(
          (a, b) => new Date(a.fecha_hora).getTime() - new Date(b.fecha_hora).getTime() || String(a.codigo || a.id).localeCompare(String(b.codigo || b.id))
        );

        // Estado anterior por cliente
        const saldoAnterior = Number(cliente.saldo) || 0;
        const round2 = (n: number) => Math.round(n * 100) / 100;
        const fiadosTotal = round2(
          movsCliente
            .filter((m: any) => String(m.tipo).toLowerCase() === 'fiado')
            .reduce((sum: number, m: any) => sum + (Number(m.monto) || 0), 0)
        );
        const abonosTotal = round2(
          movsCliente
            .filter((m: any) => String(m.tipo).toLowerCase() === 'abono')
            .reduce((sum: number, m: any) => sum + (Number(m.monto) || 0), 0)
        );

        // FIFO local sobre copias mutables
        const movs = ordenados.map((m) => ({
          idMov: 0,
          idCliente: 0,
          idAutorizado: null,
          tipo: m.tipo as 'Fiado' | 'Abono' | 'CompraContado',
          monto: Number(m.monto) || 0,
          fechaHora: m.fecha_hora,
          observaciones: m.observaciones || '',
          pagado: !!m.pagado,
          montoPagado: Number(m.monto_pagado) || 0,
          saldoPendiente: typeof m.saldo_pendiente === 'number' ? Number(m.saldo_pendiente) : Number(m.monto) || 0,
          metodoPago: m.metodo_pago || 'Crédito',
          uuid: m.codigo || String(m.id)
        }));
        const saldoNuevo = aplicarFifoMovimientos(movs as any);
        const diferencia = round2(saldoNuevo - saldoAnterior);

        // Actualizar movimientos modificados (lo que la FIFO reescribe) en lotes paralelos.
        const updates: PromiseLike<any>[] = [];
        for (let i = 0; i < movs.length; i++) {
          const m = movs[i];
          const orig = ordenados[i];
          const cambiaEstado =
            Number(orig.saldo_pendiente) !== m.saldoPendiente ||
            Number(orig.monto_pagado || 0) !== m.montoPagado ||
            !!orig.pagado !== !!m.pagado;
          if (cambiaEstado) {
            updates.push(
              supabase
                .from('movimientos')
                .update({
                  saldo_pendiente: m.saldoPendiente,
                  monto_pagado: m.montoPagado,
                  pagado: m.pagado
                })
                .eq('id', orig.id)
            );
          }
        }
        for (let i = 0; i < updates.length; i += 25) {
          const resultados = await Promise.all(updates.slice(i, i + 25));
          for (const r of resultados) {
            if (r?.error) resultado.errores.push(`Movimiento: ${r.error.message || r.error}`);
          }
        }

        if (Math.abs(diferencia) >= 0.005) {
          const { error: clienteErr } = await supabase
            .from('clientes')
            .update({ saldo: saldoNuevo })
            .eq('id', cliente.id);
          if (clienteErr) {
            resultado.errores.push(`Cliente ${cliente.nombre}: ${clienteErr.message}`);
            continue;
          }
          resultado.corregidos.push({
            idCliente: Number(cliente.id) || 0,
            nombre: cliente.nombre,
            fiadosTotal,
            abonosTotal,
            saldoAnterior,
            saldoNuevo,
            diferencia
          });
        }
      } catch (err: any) {
        resultado.errores.push(`Cliente ${cliente.nombre || cliente.id}: ${err?.message || err}`);
      }
    }

    if (resultado.errores.length > 0) resultado.ok = false;
    return resultado;
  }

  public async getStatus(): Promise<SupabaseConnectionStatus> {
    const status = await testSupabaseConnection();
    this.lastCheckStatus = status;
    return status;
  }

  public getCachedStatus(): SupabaseConnectionStatus | null {
    return this.lastCheckStatus;
  }

  /**
   * Devuelve el autorizado local asociado a un movimiento. Prioriza ID numérico,
   * luego el snapshot de nombre del autorizado, y finalmente fallback al titular.
   */
  private resolveAutorizadoLocal(
    idCliente: number,
    idAutorizado: number | null | undefined,
    autorizadoNombre?: string
  ): Autorizado | undefined {
    const lista = store.getAutorizadosDeCliente(Number(idCliente));
    const numId = idAutorizado != null ? Number(idAutorizado) : null;
    if (numId && numId > 0) {
      const directo = lista.find(a => Number(a.id) === numId);
      if (directo) return directo;
    }
    if (autorizadoNombre && autorizadoNombre.trim() && autorizadoNombre !== '-' && autorizadoNombre !== 'Colmado') {
      const porNombre = lista.find(
        a => normalizarComparacion(a.nombre) === normalizarComparacion(autorizadoNombre)
      );
      if (porNombre) return porNombre;
    }
    return lista.find(a => (a.parentesco || '').trim().toLowerCase() === 'titular');
  }

  /**
   * Garantiza que el autorizado exista en Supabase y devuelve su UUID.
   * No se usa upsert porque la tabla no tiene restricción única (cliente_id, nombre).
   */
  private async ensureAutorizadoRemoto(
    supabaseCliId: string,
    aut: { nombre: string; parentesco?: string; telefono?: string; bloqueado?: boolean }
  ): Promise<string | null> {
    const nombre = (aut.nombre || '').trim();
    if (!nombre || esRegistroDemo(nombre, aut.telefono)) return null;
    const esTitular = (aut.parentesco || '').trim().toLowerCase() === 'titular';

    try {
      if (esTitular) {
        // Para el titular de la cuenta, buscar por cliente_id y parentesco 'titular'
        // para que al cambiar de nombre el cliente se ACTUALICE la misma fila en vez de insertar una nueva
        const { data: titularesExistentes } = await supabase
          .from('autorizados')
          .select('id, nombre')
          .eq('cliente_id', supabaseCliId)
          .ilike('parentesco', 'titular');

        if (titularesExistentes && titularesExistentes.length > 0) {
          const titularId = titularesExistentes[0].id;
          const { error: updErr } = await supabase
            .from('autorizados')
            .update({
              nombre,
              parentesco: 'Titular',
              telefono: aut.telefono || null,
              bloqueado: aut.bloqueado || false
            })
            .eq('id', titularId);

          if (updErr) {
            console.warn(`[SupabaseSync] Error actualizando titular ${nombre}:`, updErr.message);
          }

          // Si existían titulares duplicados previos en Supabase para este cliente, purgarlos
          if (titularesExistentes.length > 1) {
            for (let i = 1; i < titularesExistentes.length; i++) {
              try {
                await supabase.from('autorizados').delete().eq('id', titularesExistentes[i].id);
              } catch {}
            }
          }

          return titularId;
        }
      }

      // Para parientes/terceros autorizados (o titular nuevo si no existía fila)
      const { data: existentes } = await supabase
        .from('autorizados')
        .select('id')
        .eq('cliente_id', supabaseCliId)
        .eq('nombre', nombre)
        .limit(1);

      const existenteId = existentes?.[0]?.id as string | undefined;
      if (existenteId) {
        const { error: updErr } = await supabase
          .from('autorizados')
          .update({
            parentesco: aut.parentesco || 'Autorizado',
            telefono: aut.telefono || null,
            bloqueado: aut.bloqueado || false
          })
          .eq('id', existenteId);
        if (updErr) {
          console.warn(`[SupabaseSync] Error actualizando autorizado ${nombre}:`, updErr.message);
        }
        return existenteId;
      }

      const { data: insertado, error: insErr } = await supabase
        .from('autorizados')
        .insert({
          cliente_id: supabaseCliId,
          nombre,
          parentesco: aut.parentesco || 'Autorizado',
          telefono: aut.telefono || null,
          bloqueado: aut.bloqueado || false
        })
        .select('id')
        .maybeSingle();

      if (insErr) {
        console.warn(`[SupabaseSync] Error insertando autorizado ${nombre}:`, insErr.message);
        return null;
      }
      return (insertado?.id as string | undefined) || null;
    } catch (err: any) {
      console.warn(`[SupabaseSync] Excepción en ensureAutorizadoRemoto (${nombre}):`, err?.message || err);
      return null;
    }
  }

  /**
   * Devuelve las cuentas/tarjetas de un cliente. Si aún no tiene el arreglo
   * `cuentas`, usa `numeroCuenta` como cuenta Principal para no perder datos.
   */
  private getCuentasDeCliente(cli: Cliente): CuentaCliente[] {
    if (cli.cuentas && cli.cuentas.length > 0) {
      const rank = (tipo: string) => (tipo === 'Principal' ? 0 : tipo === 'Secundaria' ? 1 : 2);
      return [...cli.cuentas].sort((a, b) => rank(a.tipo) - rank(b.tipo));
    }
    if (cli.numeroCuenta) {
      return [{ numeroCuenta: cli.numeroCuenta, tipo: 'Principal', activa: true }];
    }
    return [];
  }

  /**
   * Sincroniza en la tabla `cuentas` todas las tarjetas del cliente y mantiene
   * `clientes.numero_cuenta` apuntando a la cuenta Principal (compatibilidad).
   */
  private async syncCuentasDeCliente(clienteId: string, cli: Cliente): Promise<string[]> {
    const errores: string[] = [];
    const cuentas = this.getCuentasDeCliente(cli);
    if (cuentas.length === 0) return errores;

    const principal =
      cuentas.find(cu => cu.tipo === 'Principal' && cu.activa) ||
      cuentas.find(cu => cu.tipo === 'Principal') ||
      cuentas.find(cu => cu.activa) ||
      cuentas[0];

    if (principal?.numeroCuenta && principal.numeroCuenta !== cli.numeroCuenta) {
      const { error } = await supabase
        .from('clientes')
        .update({ numero_cuenta: principal.numeroCuenta })
        .eq('id', clienteId);
      if (error) errores.push(`Cuenta principal ${principal.numeroCuenta}: ${error.message}`);
    }

    for (const cu of cuentas) {
      if (!cu.numeroCuenta) continue;

      const { data: existing, error: findErr } = await supabase
        .from('cuentas')
        .select('id')
        .eq('numero_cuenta', cu.numeroCuenta)
        .maybeSingle();

      if (findErr) {
        errores.push(`Cuenta ${cu.numeroCuenta}: ${findErr.message}`);
        continue;
      }

      if (existing?.id) {
        const { error } = await supabase
          .from('cuentas')
          .update({
            cliente_id: clienteId,
            tipo: cu.tipo || 'Principal',
            activa: cu.activa !== false
          })
          .eq('id', existing.id);
        if (error) errores.push(`Cuenta ${cu.numeroCuenta}: ${error.message}`);
      } else {
        const { error } = await supabase.from('cuentas').insert({
          cliente_id: clienteId,
          numero_cuenta: cu.numeroCuenta,
          tipo: cu.tipo || 'Principal',
          activa: cu.activa !== false
        });
        if (error) errores.push(`Cuenta ${cu.numeroCuenta}: ${error.message}`);
      }
    }

    return errores;
  }

  /**
   * Valida el formato NFC exigido por la tabla identificadores_cliente:
   * hex de 4 a 10 bytes, con o sin ":" / "-".
   */
  private esNfcValido(valor: string): boolean {
    return /^([0-9A-Fa-f]{2}[:-]?){4,10}$/.test(valor.trim());
  }

  /**
   * Devuelve los identificadores (QR/NFC) del cliente. Si aún no tiene el
   * arreglo `identificadores`, los deriva de nfcUid/codigoQR validando formatos.
   */
  private getIdentificadoresDeCliente(cli: Cliente): IdentificadorCliente[] {
    const vistos = new Set<string>();
    const resultado: IdentificadorCliente[] = [];

    const agregar = (id: IdentificadorCliente) => {
      const valor = id.tipo === 'NFC' ? id.valor.trim().toUpperCase() : id.valor.trim();
      if (!valor) return;
      if (id.tipo === 'NFC' && !this.esNfcValido(valor)) return;
      if (id.tipo === 'QR' && valor.length < 16) return;
      const key = `${id.tipo}:${valor}`;
      if (vistos.has(key)) return;
      vistos.add(key);
      resultado.push({ ...id, valor });
    };

    if (cli.identificadores && cli.identificadores.length > 0) {
      cli.identificadores.forEach(agregar);
      return resultado;
    }

    if (cli.nfcUid) {
      agregar({ tipo: 'NFC', valor: cli.nfcUid, etiqueta: 'Tag NFC', activo: true });
    }
    if (cli.codigoQR) {
      agregar({ tipo: 'QR', valor: cli.codigoQR, etiqueta: 'Carnet principal', activo: true });
    }
    return resultado;
  }

  /**
   * Sincroniza los identificadores del cliente en `identificadores_cliente`.
   * Un valor revocado se envía con activo=false y revocado_at.
   */
  private async syncIdentificadoresDeCliente(clienteId: string, cli: Cliente): Promise<string[]> {
    const errores: string[] = [];
    const identificadores = this.getIdentificadoresDeCliente(cli);

    for (const id of identificadores) {
      const { error } = await supabase
        .from('identificadores_cliente')
        .upsert(
          {
            cliente_id: clienteId,
            tipo: id.tipo,
            valor: id.valor,
            etiqueta: id.etiqueta || null,
            activo: id.activo !== false,
            revocado_at: id.activo === false ? new Date().toISOString() : null,
            updated_at: new Date().toISOString()
          },
          { onConflict: 'tipo,valor' }
        );

      if (error) {
        errores.push(`Identificador ${id.tipo} ${id.valor}: ${error.message}`);
      }
    }

    return errores;
  }

  /**
   * Sube los datos actuales (Clientes, Autorizados, Movimientos, Datos del Colmado)
   * a la base de datos de Supabase.
   */
  public async uploadLocalDataToSupabase(): Promise<SyncResult> {
    if (!isSupabaseConfigured) {
      return { success: false, message: 'Supabase no está configurado (VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY no definidos). Los datos se mantienen en almacenamiento local seguro.' };
    }
    if (store.isDemoSession()) {
      return { success: false, message: 'La sincronización no está disponible en modo demo.' };
    }
    if (this.isSyncing) {
      return { success: false, message: 'Ya hay una sincronización en progreso.' };
    }

    this.isSyncing = true;
    const detalles = {
      clientesSubidos: 0,
      movimientosSubidos: 0,
      autorizadosSubidos: 0,
      productosSubidos: 0,
      datosColmadoActualizados: false,
      errores: [] as string[]
    };

    try {
      // 0. Pre-cargar las claves de movimientos ya remotos ANTES de tocar nada:
      // si no se puede leer la tabla, se aborta sin escribir un solo registro.
      let clavesMovimientosRemotos: Set<string>;
      try {
        const { data: movimientosExistentes, error: movFetchErr } = await this.fetchAllRows(
          'movimientos',
          'cliente_id,tipo,monto,fecha_hora',
          'id'
        );
        if (movFetchErr) {
          return {
            success: false,
            message: `No se pudieron leer los movimientos remotos (${movFetchErr?.message || movFetchErr}). No se subió ningún dato.`,
            detalles
          };
        }
        clavesMovimientosRemotos = new Set<string>(
          (movimientosExistentes || []).map((m: any) => {
            const fecha = new Date(m.fecha_hora);
            return `${m.cliente_id}|${m.tipo}|${Number(m.monto)}|${isNaN(fecha.getTime()) ? String(m.fecha_hora) : fecha.toISOString()}`;
          })
        );
      } catch (errPreview: any) {
        return {
          success: false,
          message: `Error al leer movimientos remotos: ${errPreview?.message || errPreview}. No se subió ningún dato.`,
          detalles
        };
      }

      // 1. Sincronizar Datos del Colmado
      const colmado = store.getDatosColmado();
      const { error: colmadoErr } = await supabase
        .from('datos_colmado')
        .upsert(
          {
            id: 1,
            nombre: colmado.nombre || 'Súper Colmado DAVID',
            slogan: colmado.slogan || '',
            direccion: colmado.direccion || '',
            telefono: colmado.telefono || '',
            whatsapp: colmado.whatsapp || '',
            horario: colmado.horario || '',
            dias_atencion: colmado.diasAtencion || 'Lunes a Domingo',
            rnc: colmado.rnc || null,
            nota: colmado.nota || '',
            etiqueta_cliente: colmado.etiquetaCliente || 'Cliente VIP',
            updated_at: new Date().toISOString()
          },
          { onConflict: 'id' }
        );

      if (colmadoErr) {
        detalles.errores.push(`Datos colmado: ${colmadoErr.message}`);
      } else {
        detalles.datosColmadoActualizados = true;
      }

      // 2. Subir Clientes
      const clientesLocales = store.getClientesRaw();
      const clientesIdMap = new Map<number, string>(); // Local numeric ID -> Supabase UUID
      const autorizadosRemotosCache = new Map<string, string | null>();

      for (const cli of clientesLocales) {
        // Parsear días de pago a int[]
        const diasArray = (cli.diasPago || '15,30')
          .split(',')
          .map((d: string) => parseInt(d.trim(), 10))
          .filter((d: number) => !isNaN(d));

        // Comprobar si ya existe en remoto (uuid primero, luego teléfono y tarjeta; sin .or())
        let supabaseCliId: string | null = null;
        let existingId: string | null = null;
        const hallado = await this.buscarClienteRemoto({
          uuid: (cli as any).uuid || null,
          telefono: cli.telefono,
          numeroCuenta: cli.numeroCuenta || null
        });

        if (hallado.error) {
          detalles.errores.push(`Cliente ${cli.nombre}: ${hallado.error}`);
          continue;
        }

        if (hallado.id) {
          supabaseCliId = hallado.id;
          existingId = hallado.id;
        }

        // El saldo NO se envía: lo calcula el trigger `aplicar_saldo_movimiento`
        // a partir de los movimientos para no contar doble.
        if (existingId) {
          // Actualizar cliente existente (sin saldo: lo calcula el trigger)
          const { error: updErr } = await supabase
            .from('clientes')
            .update({
              nombre: cli.nombre,
              apodo: cli.apodo || null,
              limite: cli.limite || 5000,
              dias_pago: diasArray.length > 0 ? diasArray : [15, 30],
              nfc_uid: cli.nfcUid || null,
              codigo_qr: cli.codigoQR || null,
              numero_cuenta: cli.numeroCuenta || null
            })
            .eq('id', supabaseCliId);

          if (updErr) {
            detalles.errores.push(`Cliente ${cli.nombre}: ${updErr.message}`);
          } else {
            detalles.clientesSubidos++;
          }
        } else {
          // Insertar nuevo cliente
          const { data: inserted, error: insErr } = await supabase
            .from('clientes')
            .insert({
              nombre: cli.nombre,
              apodo: cli.apodo || null,
              telefono: cli.telefono,
              limite: cli.limite || 5000,
              dias_pago: diasArray.length > 0 ? diasArray : [15, 30],
              nfc_uid: cli.nfcUid || null,
              codigo_qr: cli.codigoQR || null,
              numero_cuenta: cli.numeroCuenta || null,
              pin_hash: /^\d{4}$/.test(String(cli.pin || '')) ? String(cli.pin).trim() : null
            })
            .select('id')
            .single();

          if (insErr) {
            detalles.errores.push(`Cliente ${cli.nombre}: ${insErr.message}`);
          } else if (inserted) {
            supabaseCliId = inserted.id;
            detalles.clientesSubidos++;
          }
        }

        if (supabaseCliId) {
          clientesIdMap.set(cli.id, supabaseCliId);

          // Cliente existente en remoto y pin conocido en local: pedir la inicialización
          // (no-op si ya existe). El INSERT nuevo ya envía el pin (lo hashea el trigger).
          if (existingId && /^\d{4}$/.test(String(cli.pin || ''))) {
            const pinRes = await this.syncPinClienteDetallado({
              telefono: cli.telefono,
              pin: String(cli.pin),
              supabaseClientId: existingId,
              soloSiVacio: true
            });
            if (!pinRes.success) detalles.errores.push(`Cliente ${cli.nombre}: ${pinRes.message || 'PIN no sincronizado'}`);
          }

          // Subir cuentas/tarjetas (tabla cuentas)
          const erroresCuentas = await this.syncCuentasDeCliente(supabaseCliId, cli);
          if (erroresCuentas.length > 0) {
            detalles.errores.push(...erroresCuentas);
          }

          // Subir identificadores QR/NFC (tabla identificadores_cliente)
          const erroresIdentificadores = await this.syncIdentificadoresDeCliente(supabaseCliId, cli);
          if (erroresIdentificadores.length > 0) {
            detalles.errores.push(...erroresIdentificadores);
          }

          // Subir Autorizados de este cliente
          const autorizados = store.getAutorizadosDeCliente(cli.id);
          for (const aut of autorizados) {
            const autId = await this.ensureAutorizadoRemoto(supabaseCliId, aut);
            if (autId) {
              detalles.autorizadosSubidos++;
            } else {
              detalles.errores.push(`Autorizado ${aut.nombre}: no se pudo guardar`);
            }
          }
        }
      }

      // 3. Subir Movimientos (el listado de claves ya remotas se pre-cargó al inicio)
      const movimientosLocales = store.getMovimientosRaw();
      const clavesMovimientos = clavesMovimientosRemotos;

      for (const mov of movimientosLocales) {
        const supabaseCliId = clientesIdMap.get(mov.idCliente);
        if (!supabaseCliId) continue;

        const tipo = mov.tipo === 'Fiado' ? 'Fiado' : 'Abono';
        const fecha = mov.fechaHora ? new Date(mov.fechaHora) : new Date();
        const isoFecha = isNaN(fecha.getTime()) ? new Date().toISOString() : fecha.toISOString();
        const clave = `${supabaseCliId}|${tipo}|${Number(mov.monto)}|${isoFecha}`;
        if (clavesMovimientos.has(clave)) continue;

        let autorizadoId: string | null = null;
        if (mov.tipo === 'Fiado') {
          const autLocal = this.resolveAutorizadoLocal(mov.idCliente, mov.idAutorizado, mov.autorizadoNombre);
          if (autLocal) {
            const cacheKey = `${mov.idCliente}|${(autLocal.nombre || '').trim().toLowerCase()}`;
            if (autorizadosRemotosCache.has(cacheKey)) {
              autorizadoId = autorizadosRemotosCache.get(cacheKey) || null;
            } else {
              autorizadoId = await this.ensureAutorizadoRemoto(supabaseCliId, autLocal);
              autorizadosRemotosCache.set(cacheKey, autorizadoId);
            }
          }
        }

        const { error: movErr } = await supabase
          .from('movimientos')
          .insert({
            cliente_id: supabaseCliId,
            autorizado_id: autorizadoId,
            tipo,
            monto: mov.monto,
            fecha_hora: isoFecha,
            observaciones: mov.observaciones || null,
            pagado: mov.pagado || false,
            monto_pagado: mov.montoPagado || 0,
            saldo_pendiente: mov.saldoPendiente !== undefined ? mov.saldoPendiente : mov.monto
          });

        if (movErr) {
          detalles.errores.push(`Movimiento ${mov.idMov}: ${movErr.message}`);
        } else {
          clavesMovimientos.add(clave);
          detalles.movimientosSubidos++;
        }
      }

      // 4. Subir Catálogo de Productos
      try {
        const rawProds = localStorage.getItem('mdr_pos_real_products');
        if (rawProds) {
          const prodsParsed = JSON.parse(rawProds);
          if (Array.isArray(prodsParsed) && prodsParsed.length > 0) {
            const resProd = await this.syncAllProductsToSupabase(prodsParsed);
            detalles.productosSubidos = resProd.count;
            if (resProd.error) {
              detalles.errores.push(`Productos: ${resProd.error}`);
            }
          }
        }
      } catch (errProd: any) {
        detalles.errores.push(`Error al leer productos locales: ${errProd?.message || errProd}`);
      }

      const hasErrors = detalles.errores.length > 0;
      if (detalles.clientesSubidos > 0) {
        store.marcarBaseSincronizada();
      }
      return {
        success: !hasErrors || detalles.clientesSubidos > 0 || detalles.productosSubidos > 0,
        message: hasErrors
          ? `Sincronización parcial: ${detalles.clientesSubidos} clientes, ${detalles.movimientosSubidos} movimientos, ${detalles.productosSubidos} productos. Hubo algunos avisos.`
          : `¡Sincronización completada! ${detalles.clientesSubidos} clientes, ${detalles.movimientosSubidos} movimientos y ${detalles.productosSubidos} productos cargados a Supabase.`,
        detalles
      };
    } catch (err: any) {
      return {
        success: false,
        message: err?.message || 'Error general al sincronizar con Supabase',
        detalles
      };
    } finally {
      this.isSyncing = false;
    }
  }

  /**
   * Elimina un cliente y sus registros asociados de la base de datos de Supabase.
   */
  public async deleteClienteFromSupabase(cliente: { id?: number; uuid?: string | null; telefono?: string; numeroCuenta?: string; nombre?: string }): Promise<boolean> {
    if (!isSupabaseConfigured || store.isDemoSession()) return false;
    try {
      if (!cliente.telefono && !cliente.numeroCuenta && !cliente.uuid) return false;

      let supabaseCliId: string | null = null;
      if (cliente.uuid) {
        const { data } = await supabase
          .from('clientes')
          .select('id')
          .eq('id', cliente.uuid)
          .limit(2);
        supabaseCliId = data?.length === 1 ? String(data[0].id) : null;
        if (!supabaseCliId && data && data.length > 1) {
          console.warn('[SupabaseSync] UUID remoto devolvió más de una fila; no se borró nada.');
          return false;
        }
      }

      if (!supabaseCliId) {
        const hallado = await this.buscarClienteRemoto({
          telefono: cliente.telefono || null,
          numeroCuenta: cliente.numeroCuenta || null
        });
        if (hallado.error) {
          console.warn('[SupabaseSync] Búsqueda de cliente remoto ambigua; no se borró nada:', hallado.error);
          return false;
        }
        supabaseCliId = hallado.id;
      }

      if (!supabaseCliId) return true; // No hay nada que borrar en Supabase.

      const { error: errAut } = await supabase.from('autorizados').delete().eq('cliente_id', supabaseCliId);
      if (errAut) console.warn('[SupabaseSync] Error eliminando autorizados remotos:', errAut.message);

      const { error: errMov } = await supabase.from('movimientos').delete().eq('cliente_id', supabaseCliId);
      if (errMov) console.warn('[SupabaseSync] Error eliminando movimientos remotos:', errMov.message);

      const { error: errIdent } = await supabase.from('identificadores_cliente').delete().eq('cliente_id', supabaseCliId);
      if (errIdent) console.warn('[SupabaseSync] Error eliminando identificadores remotos:', errIdent.message);

      const { error: errCuentas } = await supabase.from('cuentas').delete().eq('cliente_id', supabaseCliId);
      if (errCuentas) console.warn('[SupabaseSync] Error eliminando cuentas remotas:', errCuentas.message);

      const { error: delErr } = await supabase.from('clientes').delete().eq('id', supabaseCliId);
      if (delErr) {
        console.warn('No se pudo eliminar el cliente en Supabase:', delErr.message);
        return false;
      }
      return true;
    } catch (e) {
      console.warn('Error al eliminar cliente de Supabase:', e);
      return false;
    }
  }

  /**
   * Guarda o actualiza un cliente individual en Supabase en tiempo real.
   */
  public async syncClienteToSupabase(
    cliente: Cliente,
    autorizados?: { nombre: string; parentesco: string; telefono?: string; bloqueado?: boolean }[],
    pin?: string,
    anteriorTelefono?: string
  ): Promise<boolean> {
    const res = await this.syncClienteToSupabaseDetallado(cliente, autorizados, pin, anteriorTelefono);
    return res.success;
  }

  /**
   * Variante detallada de syncClienteToSupabase que retorna el motivo de error si falla.
   */
  public async syncClienteToSupabaseDetallado(
    cliente: Cliente,
    autorizados?: { nombre: string; parentesco: string; telefono?: string; bloqueado?: boolean }[],
    pin?: string,
    anteriorTelefono?: string
  ): Promise<{ success: boolean; message?: string }> {
    if (!isSupabaseConfigured || store.isDemoSession()) {
      return { success: false, message: 'Supabase no configurado o sesión en modo demo.' };
    }
    try {
      if (!cliente.telefono) {
        return { success: false, message: 'El cliente no tiene teléfono válido.' };
      }
      const cleanPin = String(pin || '').trim();
      const pinValido = /^\d{4}$/.test(cleanPin);
      const diasArray = (cliente.diasPago || '15,30')
        .split(',')
        .map((d: string) => parseInt(d.trim(), 10))
        .filter((d: number) => !isNaN(d));

      const cleanTel = cliente.telefono.replace(/[^0-9]/g, '');
      const cleanOldTel = anteriorTelefono ? anteriorTelefono.replace(/[^0-9]/g, '') : null;

      let supabaseCliId: string | null = cliente.uuid || null;

      // Si no tenemos UUID guardado, buscar por teléfono nuevo, anterior o número de cuenta
      if (!supabaseCliId) {
        const hallado = await this.buscarClienteRemoto({
          telefono: cleanTel,
          telefonoAlternativo: cleanOldTel,
          numeroCuenta: cliente.numeroCuenta || null
        });
        if (hallado.error) {
          console.warn('[Sync] Búsqueda ambigua del cliente remoto:', hallado.error);
          return { success: false, message: hallado.error };
        }
        if (hallado.id) {
          supabaseCliId = hallado.id;
          cliente.uuid = hallado.id;
        }
      }

      if (supabaseCliId) {
        const updatePayload: Record<string, any> = {
          nombre: cliente.nombre,
          apodo: cliente.apodo || null,
          telefono: cleanTel,
          limite: typeof cliente.limite === 'number' && cliente.limite >= 0 ? cliente.limite : 5000,
          dias_pago: diasArray.length > 0 ? diasArray : [15, 30],
          nfc_uid: cliente.nfcUid || null,
          codigo_qr: cliente.codigoQR || null,
          numero_cuenta: cliente.numeroCuenta || null
        };

        const { error: updateError } = await supabase
          .from('clientes')
          .update(updatePayload)
          .eq('id', supabaseCliId);

        if (updateError) {
          console.warn('[Sync] Advertencia al actualizar cliente en Supabase:', updateError.message);
          return { success: false, message: updateError.message };
        }

        // Actualizar datos del Titular en la tabla autorizados de Supabase
        try {
          await supabase
            .from('autorizados')
            .update({
              nombre: cliente.nombre,
              telefono: cleanTel
            })
            .eq('cliente_id', supabaseCliId)
            .ilike('parentesco', 'titular');
        } catch (autErr) {
          console.warn('[Sync] Advertencia actualizando titular en Supabase:', autErr);
        }

        if (pinValido) {
          const pinRes = await this.syncPinClienteDetallado({
            telefono: cleanTel,
            pin: cleanPin,
            supabaseClientId: supabaseCliId
          });
          if (!pinRes.success) {
            return {
              success: false,
              message: pinRes.message || 'No se pudo actualizar el PIN del cliente en el servidor.'
            };
          }
        }
      } else {
        // El saldo no se envía: lo calcula el trigger de movimientos en remoto.
        const { data: inserted, error } = await supabase
          .from('clientes')
          .insert({
            nombre: cliente.nombre,
            apodo: cliente.apodo || null,
            telefono: cleanTel,
            limite: cliente.limite || 5000,
            dias_pago: diasArray.length > 0 ? diasArray : [15, 30],
            nfc_uid: cliente.nfcUid || null,
            codigo_qr: cliente.codigoQR || null,
            numero_cuenta: cliente.numeroCuenta || null,
            pin_hash: pinValido ? cleanPin : null
          })
          .select('id')
          .single();

        if (error || !inserted) {
          console.warn('[Sync] Error insertando cliente en Supabase:', error?.message);
          return { success: false, message: error?.message || 'Error insertando cliente en Supabase' };
        }
        supabaseCliId = inserted.id;
        cliente.uuid = inserted.id;
      }

      if (supabaseCliId) {
        await this.syncCuentasDeCliente(supabaseCliId, cliente);
        await this.syncIdentificadoresDeCliente(supabaseCliId, cliente);
        if (cliente.email !== undefined) {
          await supabase
            .from('clientes')
            .update({ email: cliente.email || null })
            .eq('id', supabaseCliId)
            .then(() => {}, () => {});
        }
      }

      if (supabaseCliId) {
        const autorizadosLocales = store.getAutorizadosDeCliente(cliente.id);
        const listaAutorizados = autorizadosLocales.length > 0 ? autorizadosLocales : (autorizados || []);
        for (const aut of listaAutorizados) {
          if (!esRegistroDemo(aut.nombre, aut.telefono)) {
            await this.ensureAutorizadoRemoto(supabaseCliId, aut);
          }
        }
      }
      return { success: true };
    } catch (e: any) {
      console.warn('Error sincronizando cliente individual a Supabase:', e);
      return { success: false, message: e?.message || 'Error sincronizando cliente en Supabase' };
    }
  }

  /**
   * Actualiza el PIN del cliente en Supabase.
   * - Si se envía `pinActual`, usa el RPC `portal_cambiar_pin` (flujo del portal cliente).
   * - Si `soloSiVacio` es true, usa `portal_inicializar_pin` (carga masiva sin sobrescribir).
   * - En edición/reseteo administrativo, actualiza `pin_hash` en `public.clientes` para que
   *   `trg_clientes_field_permissions` valide el rol Admin y `trg_clientes_hash_pin` lo cifre con bcrypt.
   */
  public async syncPinClienteDetallado(params: {
    telefono: string;
    pin: string;
    pinActual?: string;
    supabaseClientId?: string | null;
    soloSiVacio?: boolean;
  }): Promise<{ success: boolean; message?: string }> {
    if (!isSupabaseConfigured || store.isDemoSession()) {
      return { success: false, message: 'Supabase no configurado o sesión en modo demo.' };
    }
    try {
      const cleanPin = String(params.pin || '').trim();
      if (!/^\d{4}$/.test(cleanPin)) {
        return { success: false, message: 'El PIN debe tener exactamente 4 dígitos numéricos.' };
      }

      const cleanTel = String(params.telefono || '').replace(/[^0-9]/g, '');

      // Cambio de PIN con el PIN actual conocido (RPC del portal)
      const actualPin = String(params.pinActual || '').trim();
      if (/^\d{4}$/.test(actualPin)) {
        if (!cleanTel) {
          return { success: false, message: 'El teléfono del cliente es obligatorio para cambiar el PIN.' };
        }
        const { data, error } = await supabase.rpc('portal_cambiar_pin', {
          p_telefono: cleanTel,
          p_pin_actual: actualPin,
          p_pin_nuevo: cleanPin
        });
        if (error) {
          console.warn('No se pudo cambiar el PIN en Supabase:', error.message);
          return { success: false, message: error.message };
        }
        if (data !== true) {
          return { success: false, message: 'El PIN actual no coincide con el registrado en el servidor.' };
        }
        return { success: true };
      }

      // Inicialización exclusiva para clientes sin PIN (solo carga masiva)
      if (params.soloSiVacio) {
        if (!cleanTel) {
          return { success: false, message: 'El teléfono del cliente es obligatorio.' };
        }
        const { error } = await supabase.rpc('portal_inicializar_pin', {
          p_telefono: cleanTel,
          p_pin: cleanPin
        });
        if (error) {
          console.warn('No se pudo inicializar el PIN en Supabase:', error.message);
          return { success: false, message: error.message };
        }
        return { success: true };
      }

      // Edición o reseteo por Admin: sobrescribe pin_hash directamente (trigger lo hashea a bcrypt)
      let targetId: string | null = params.supabaseClientId || null;
      if (!targetId && cleanTel) {
        const hallado = await this.buscarClienteRemoto({ telefono: cleanTel });
        if (hallado.error) {
          return { success: false, message: hallado.error };
        }
        targetId = hallado.id;
      }

      if (!targetId) {
        return {
          success: false,
          message: 'No se encontró el cliente en el servidor para actualizar el PIN.'
        };
      }

      const { data: updatedRows, error } = await supabase
        .from('clientes')
        .update({ pin_hash: cleanPin })
        .eq('id', targetId)
        .select('id');

      if (error) {
        console.warn('No se pudo actualizar el PIN del cliente en Supabase:', error.message);
        if (error.message.toLowerCase().includes('solo admin puede cambiar el pin')) {
          return {
            success: false,
            message: 'Solo un usuario con rol Admin puede cambiar el PIN de un cliente.'
          };
        }
        return { success: false, message: error.message };
      }

      if (!updatedRows || updatedRows.length === 0) {
        return {
          success: false,
          message: 'No tienes permisos o sesión activa para actualizar el PIN en el servidor.'
        };
      }

      return { success: true };
    } catch (e: any) {
      console.warn('Error sincronizando PIN a Supabase:', e);
      return { success: false, message: e?.message || 'Error actualizando el PIN en Supabase.' };
    }
  }

  public async syncPinClienteToSupabase(
    telefono: string,
    pin: string,
    pinActual?: string,
    supabaseClientId?: string | null
  ): Promise<boolean> {
    const res = await this.syncPinClienteDetallado({
      telefono,
      pin,
      pinActual,
      supabaseClientId
    });
    return res.success;
  }

  /**
   * Guarda los datos del colmado en Supabase (tabla singleton id=1).
   */
  public async syncDatosColmadoToSupabase(datos: DatosColmado): Promise<boolean> {
    if (!isSupabaseConfigured || store.isDemoSession()) return false;
    try {
      const { error } = await supabase
        .from('datos_colmado')
        .upsert(
          {
            id: 1,
            nombre: datos.nombre || 'Súper Colmado DAVID',
            slogan: datos.slogan || '',
            direccion: datos.direccion || '',
            telefono: datos.telefono || '',
            whatsapp: datos.whatsapp || '',
            horario: datos.horario || '',
            dias_atencion: datos.diasAtencion || 'Lunes a Domingo',
            rnc: datos.rnc || null,
            nota: datos.nota || '',
            etiqueta_cliente: datos.etiquetaCliente || 'Cliente VIP',
            updated_at: new Date().toISOString()
          },
          { onConflict: 'id' }
        );
      return !error;
    } catch {
      return false;
    }
  }

  /**
   * Elimina un autorizado en Supabase (por cliente + nombre).
   */
  public async deleteAutorizadoFromSupabase(clienteTelefono: string, nombre: string): Promise<boolean> {
    if (!isSupabaseConfigured || store.isDemoSession()) return false;
    try {
      const cleanTel = clienteTelefono.replace(/[^0-9]/g, '');
      if (!cleanTel || !nombre.trim()) return false;

      const { data: cli } = await supabase
        .from('clientes')
        .select('id')
        .eq('telefono', cleanTel)
        .maybeSingle();

      if (!cli?.id) return false;

      const { error } = await supabase
        .from('autorizados')
        .delete()
        .eq('cliente_id', cli.id)
        .eq('nombre', nombre.trim());

      return !error;
    } catch {
      return false;
    }
  }

  private async resolveClienteAndAutorizadoFast(
    idCliente: number,
    idAutorizado: number | null | undefined,
    autorizadoNombre?: string,
    clienteTelefono?: string,
    clienteNumeroCuenta?: string,
    requiereAutorizado = false
  ): Promise<{ clienteId: string | null; autorizadoId: string | null; error?: string }> {
    const numCliId = Number(idCliente);
    let clienteId = this.uuidDeClienteLocal(numCliId) || this.remoteClienteUuidCache.get(numCliId) || null;

    if (!clienteId) {
      const hallado = await this.buscarClienteRemoto({
        telefono: clienteTelefono || null,
        numeroCuenta: clienteNumeroCuenta || null
      });
      if (hallado.error) {
        return { clienteId: null, autorizadoId: null, error: hallado.error };
      }
      clienteId = hallado.id;
      if (clienteId && numCliId) {
        this.remoteClienteUuidCache.set(numCliId, clienteId);
      }
    }

    if (!clienteId) {
      return { clienteId: null, autorizadoId: null };
    }

    let autorizadoId: string | null = null;
    if (requiereAutorizado) {
      const autLocal = this.resolveAutorizadoLocal(numCliId, idAutorizado, autorizadoNombre);
      if (autLocal) {
        const cacheKey = `${clienteId}|${autLocal.id}|${normalizarComparacion(autLocal.nombre)}`;
        autorizadoId = autLocal.uuid || this.remoteAutorizadoUuidCache.get(cacheKey) || null;
        if (!autorizadoId) {
          autorizadoId = await this.ensureAutorizadoRemoto(clienteId, autLocal);
          if (autorizadoId) {
            this.remoteAutorizadoUuidCache.set(cacheKey, autorizadoId);
            autLocal.uuid = autorizadoId;
          }
        }
      }
    }

    return { clienteId, autorizadoId };
  }

  /**
   * Guarda un movimiento (fiado o abono) en Supabase en tiempo real
   * y actualiza el saldo del cliente en la base de datos.
   */
  public async syncMovimientoToSupabase(
    mov: Movimiento,
    clienteTelefono?: string,
    clienteNumeroCuenta?: string,
    nuevoSaldo?: number
  ): Promise<boolean> {
    if (!isSupabaseConfigured || store.isDemoSession()) return false;

    // Si no hay red, encolar inmediatamente
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this.enqueueMovimiento(mov, clienteTelefono, clienteNumeroCuenta, nuevoSaldo);
      return false;
    }

    try {
      const ok = await this.directSyncMovimiento(mov, clienteTelefono, clienteNumeroCuenta, nuevoSaldo);
      if (!ok) {
        this.enqueueMovimiento(mov, clienteTelefono, clienteNumeroCuenta, nuevoSaldo);
      }
      return ok;
    } catch {
      this.enqueueMovimiento(mov, clienteTelefono, clienteNumeroCuenta, nuevoSaldo);
      return false;
    }
  }

  /**
   * Sincroniza un lote de movimientos del mismo cliente en una sola petición HTTP `upsert`.
   * Ideal para Modo Ráfaga (Lista seguida) con respuesta casi instantánea.
   */
  public async syncMovimientosBatchToSupabase(
    movs: Movimiento[],
    clienteTelefono?: string,
    clienteNumeroCuenta?: string
  ): Promise<boolean> {
    if (!isSupabaseConfigured || store.isDemoSession() || movs.length === 0) return false;

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      for (const m of movs) {
        this.enqueueMovimiento(m, clienteTelefono, clienteNumeroCuenta);
      }
      return false;
    }

    for (const m of movs) {
      if (m.uuid) this.inFlightMovUuids.add(m.uuid);
    }

    try {
      const primero = movs[0];
      const resuelto = await this.resolveClienteAndAutorizadoFast(
        primero.idCliente,
        primero.idAutorizado,
        primero.autorizadoNombre,
        clienteTelefono,
        clienteNumeroCuenta,
        movs.some(m => m.tipo === 'Fiado')
      );

      if (resuelto.error || !resuelto.clienteId) {
        for (const m of movs) {
          this.enqueueMovimiento(m, clienteTelefono, clienteNumeroCuenta);
        }
        return false;
      }

      const payloads = movs.map(mov => {
        const row: Record<string, any> = {
          cliente_id: resuelto.clienteId,
          autorizado_id: mov.tipo === 'Fiado' ? resuelto.autorizadoId : null,
          tipo: mov.tipo === 'Fiado' ? 'Fiado' : 'Abono',
          monto: mov.monto,
          fecha_hora: mov.fechaHora || timeSyncService.nowIso(),
          observaciones: mov.observaciones || null,
          pagado: mov.pagado || false,
          monto_pagado: mov.montoPagado || 0,
          saldo_pendiente: mov.saldoPendiente !== undefined ? mov.saldoPendiente : mov.monto
        };
        if (mov.uuid && mov.uuid.length === 36) {
          row.id = mov.uuid;
        }
        return row;
      });

      const { error: insErr } = await supabase
        .from('movimientos')
        .upsert(payloads, { onConflict: 'id' });

      if (insErr) {
        console.warn('[SupabaseSync] Error en upsert por lote:', insErr.message);
        for (const m of movs) {
          this.enqueueMovimiento(m, clienteTelefono, clienteNumeroCuenta);
        }
        return false;
      }

      return true;
    } catch (e) {
      console.warn('[SupabaseSync] Excepción en syncMovimientosBatchToSupabase:', e);
      for (const m of movs) {
        this.enqueueMovimiento(m, clienteTelefono, clienteNumeroCuenta);
      }
      return false;
    } finally {
      for (const m of movs) {
        if (m.uuid) this.inFlightMovUuids.delete(m.uuid);
      }
    }
  }

  /**
   * Envía directamente un movimiento a Supabase utilizando UUID para idempotencia.
   * Respeta el trigger de base de datos `aplicar_saldo_movimiento` para no desfasar el saldo.
   */
  public async directSyncMovimiento(
    mov: Movimiento,
    clienteTelefono?: string,
    clienteNumeroCuenta?: string,
    _nuevoSaldoIgnorado?: number
  ): Promise<boolean> {
    if (!isSupabaseConfigured) return false;
    if (mov.uuid) this.inFlightMovUuids.add(mov.uuid);
    try {
      const resuelto = await this.resolveClienteAndAutorizadoFast(
        mov.idCliente,
        mov.idAutorizado,
        mov.autorizadoNombre,
        clienteTelefono,
        clienteNumeroCuenta,
        mov.tipo === 'Fiado'
      );

      if (resuelto.error) {
        console.warn('[SupabaseSync] directSyncMovimiento abortado por búsqueda ambigua:', resuelto.error);
        return false;
      }
      if (!resuelto.clienteId) return false;

      // Insertar el movimiento de forma idempotente con UUID
      const movPayload: Record<string, any> = {
        cliente_id: resuelto.clienteId,
        autorizado_id: mov.tipo === 'Fiado' ? resuelto.autorizadoId : null,
        tipo: mov.tipo === 'Fiado' ? 'Fiado' : 'Abono',
        monto: mov.monto,
        fecha_hora: mov.fechaHora || timeSyncService.nowIso(),
        observaciones: mov.observaciones || null,
        pagado: mov.pagado || false,
        monto_pagado: mov.montoPagado || 0,
        saldo_pendiente: mov.saldoPendiente !== undefined ? mov.saldoPendiente : mov.monto
      };

      if (mov.uuid && mov.uuid.length === 36) {
        movPayload.id = mov.uuid;
      }

      const { error: insErr } = await supabase
        .from('movimientos')
        .upsert(movPayload, { onConflict: 'id' });

      if (insErr) {
        console.warn('Error insertando movimiento en Supabase:', insErr.message);
        return false;
      }

      // El trigger oficial en Postgres `aplicar_saldo_movimiento` actualiza el balance atómicamente.
      return true;
    } catch (e) {
      console.warn('Error en directSyncMovimiento a Supabase:', e);
      return false;
    } finally {
      if (mov.uuid) this.inFlightMovUuids.delete(mov.uuid);
    }
  }

  /**
   * Sincroniza un abono junto con el ajuste de los fiados cubiertos parcialmente,
   * la eliminación de los fiados consolidados y el nuevo movimiento de saldo pendiente,
   * manteniendo la integridad del balance en Supabase.
   */
  public async syncAbonoConPendienteToSupabase(params: {
    abonoMov: Movimiento;
    fiadosActualizados?: Array<{
      mov: Movimiento;
      previo: { monto: number; observaciones: string; pagado?: boolean; montoPagado?: number; saldoPendiente?: number };
    }>;
    uuidsAEliminar?: string[];
    movPendiente?: Movimiento | null;
    clienteTelefono?: string;
    clienteNumeroCuenta?: string;
    nuevoSaldo?: number;
  }): Promise<boolean> {
    const {
      abonoMov,
      fiadosActualizados = [],
      uuidsAEliminar = [],
      movPendiente,
      clienteTelefono,
      clienteNumeroCuenta,
      nuevoSaldo
    } = params;

    if (!isSupabaseConfigured || store.isDemoSession()) return false;

    if (fiadosActualizados.length === 0 && uuidsAEliminar.length === 0 && !movPendiente) {
      return this.syncMovimientoToSupabase(abonoMov, clienteTelefono, clienteNumeroCuenta, nuevoSaldo);
    }

    const encolarTodos = () => {
      if (uuidsAEliminar.length > 0) {
        this.enqueueDeleteMovimientos(uuidsAEliminar, abonoMov.idCliente);
      }
      for (const item of fiadosActualizados) {
        this.enqueueMovimiento(item.mov, clienteTelefono, clienteNumeroCuenta, nuevoSaldo);
      }
      this.enqueueMovimiento(abonoMov, clienteTelefono, clienteNumeroCuenta, nuevoSaldo);
      if (movPendiente) this.enqueueMovimiento(movPendiente, clienteTelefono, clienteNumeroCuenta, nuevoSaldo);
    };

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      encolarTodos();
      return false;
    }

    for (const item of fiadosActualizados) {
      if (item.mov.uuid) this.inFlightMovUuids.add(item.mov.uuid);
    }
    if (abonoMov.uuid) this.inFlightMovUuids.add(abonoMov.uuid);
    if (movPendiente?.uuid) this.inFlightMovUuids.add(movPendiente.uuid);

    try {
      const resuelto = await this.resolveClienteAndAutorizadoFast(
        abonoMov.idCliente,
        movPendiente?.idAutorizado ?? null,
        movPendiente?.autorizadoNombre,
        clienteTelefono,
        clienteNumeroCuenta,
        Boolean(movPendiente && movPendiente.idAutorizado)
      );

      if (resuelto.error || !resuelto.clienteId) {
        encolarTodos();
        return false;
      }

      // 1. Ajustar los fiados cerrados por abono parcial (si los hay)
      const revertirActualizados = async () => {
        for (const item of fiadosActualizados) {
          if (item.mov.uuid && item.mov.uuid.length === 36) {
            await supabase
              .from('movimientos')
              .update({
                monto: item.previo.monto,
                observaciones: item.previo.observaciones || null,
                pagado: Boolean(item.previo.pagado),
                monto_pagado: item.previo.montoPagado ?? 0,
                saldo_pendiente: item.previo.saldoPendiente ?? item.previo.monto
              })
              .eq('id', item.mov.uuid);
          }
        }
      };

      for (const item of fiadosActualizados) {
        if (item.mov.uuid && item.mov.uuid.length === 36) {
          const { error: updErr } = await supabase
            .from('movimientos')
            .update({
              monto: item.mov.monto,
              observaciones: item.mov.observaciones || null,
              pagado: true,
              monto_pagado: item.mov.montoPagado ?? item.mov.monto,
              saldo_pendiente: 0
            })
            .eq('id', item.mov.uuid);

          if (updErr) {
            console.warn('[SupabaseSync] Error actualizando fiado ajustado:', updErr.message);
            encolarTodos();
            return false;
          }
        } else {
          const okFiado = await this.directSyncMovimiento(item.mov, clienteTelefono, clienteNumeroCuenta);
          if (!okFiado) {
            encolarTodos();
            return false;
          }
        }
      }

      // 2. Eliminar de Supabase los fiados sin abono consolidados en "Pendiente de la quincena anterior"
      const uuidsDelValidos = uuidsAEliminar.filter(u => typeof u === 'string' && u.length === 36);
      if (uuidsDelValidos.length > 0) {
        const { error: delErr } = await supabase
          .from('movimientos')
          .delete()
          .in('id', uuidsDelValidos);
        if (delErr) {
          console.warn('[SupabaseSync] Error eliminando fiados consolidados:', delErr.message);
          this.enqueueDeleteMovimientos(uuidsDelValidos, abonoMov.idCliente);
        }
      }

      // 3. Insertar el Abono
      const abonoPayload: Record<string, any> = {
        cliente_id: resuelto.clienteId,
        autorizado_id: null,
        tipo: 'Abono',
        monto: abonoMov.monto,
        fecha_hora: abonoMov.fechaHora || timeSyncService.nowIso(),
        observaciones: abonoMov.observaciones || null,
        pagado: true,
        monto_pagado: abonoMov.monto,
        saldo_pendiente: 0
      };
      if (abonoMov.uuid && abonoMov.uuid.length === 36) {
        abonoPayload.id = abonoMov.uuid;
      }

      const { error: abonoErr } = await supabase
        .from('movimientos')
        .upsert(abonoPayload, { onConflict: 'id' });

      if (abonoErr) {
        console.warn('[SupabaseSync] Error insertando abono:', abonoErr.message);
        await revertirActualizados();
        encolarTodos();
        return false;
      }

      // 4. Insertar el movimiento único consolidado ("Pendiente de la quincena anterior")
      if (movPendiente) {
        const pendPayload: Record<string, any> = {
          cliente_id: resuelto.clienteId,
          autorizado_id: resuelto.autorizadoId ?? null,
          tipo: 'Fiado',
          monto: movPendiente.monto,
          fecha_hora: movPendiente.fechaHora || timeSyncService.nowIso(),
          observaciones: movPendiente.observaciones || null,
          pagado: false,
          monto_pagado: 0,
          saldo_pendiente: movPendiente.monto
        };
        if (movPendiente.uuid && movPendiente.uuid.length === 36) {
          pendPayload.id = movPendiente.uuid;
        }

        const { error: pendErr } = await supabase
          .from('movimientos')
          .upsert(pendPayload, { onConflict: 'id' });

        if (pendErr) {
          console.warn('[SupabaseSync] Error insertando movimiento de pendiente:', pendErr.message);
          await revertirActualizados();
          for (const item of fiadosActualizados) {
            this.enqueueMovimiento(item.mov, clienteTelefono, clienteNumeroCuenta, nuevoSaldo);
          }
          this.enqueueMovimiento(movPendiente, clienteTelefono, clienteNumeroCuenta, nuevoSaldo);
          return false;
        }
      }

      // 5. Garantizar saldo y reparto FIFO consistente en servidor
      await this.recalcularClienteEnSupabase(resuelto.clienteId);
      return true;
    } catch (e) {
      console.warn('[SupabaseSync] Excepción en syncAbonoConPendienteToSupabase:', e);
      encolarTodos();
      return false;
    } finally {
      for (const item of fiadosActualizados) {
        if (item.mov.uuid) this.inFlightMovUuids.delete(item.mov.uuid);
      }
      if (abonoMov.uuid) this.inFlightMovUuids.delete(abonoMov.uuid);
      if (movPendiente?.uuid) this.inFlightMovUuids.delete(movPendiente.uuid);
    }
  }

  /**
   * Hidrata instantáneamente los datos principales desde IndexedDB si el store local está vacío.
   */
  public async hydrateCoreFromCache(): Promise<boolean> {
    if (store.isDemoSession()) return false;
    try {
      const snap = await supabaseCache.getCorePullSnapshot();
      if (!snap || !Array.isArray(snap.clientes) || snap.clientes.length === 0) {
        return false;
      }
      if (store.getClientesRaw().length === 0) {
        if (snap.datosColmado) {
          store.setDatosColmadoFromSupabase(snap.datosColmado);
        }
        store.setRealDataFromSupabase(
          snap.clientes,
          snap.autorizados || [],
          snap.movimientos || [],
          snap.usuarios || []
        );
        store.marcarBaseSincronizada();
      }
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Descarga los datos remotos de Supabase e inicializa/actualiza la tienda local.
   * Deduplica llamadas concurrentes y guarda snapshot en IndexedDB para carga instantánea.
   */
  public async pullDataFromSupabase(): Promise<SyncResult> {
    if (!isSupabaseConfigured) {
      return { success: false, message: 'Supabase no está configurado (VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY ausentes).' };
    }
    if (store.isDemoSession()) {
      return { success: false, message: 'La sincronización no está disponible en modo demo.' };
    }
    if (this.inFlightPullPromise) {
      return this.inFlightPullPromise;
    }

    this.inFlightPullPromise = this._executePullDataFromSupabase().finally(() => {
      this.inFlightPullPromise = null;
    });
    return this.inFlightPullPromise;
  }

  private async _executePullDataFromSupabase(): Promise<SyncResult> {
    try {
      // 1. Clientes (paginado; si una página falla se aborta sin tocar nada local)
      //    Sin pin_hash: el hash jamás debe llegar a la memoria del navegador.
      const resClientes = await this.fetchAllRows(
        'clientes',
        'id,nombre,apodo,telefono,saldo,limite,dias_pago,bloqueada,nfc_uid,codigo_qr,numero_cuenta',
        'id'
      );
      if (resClientes.error) {
        return { success: false, message: `Error al leer clientes: ${resClientes.error?.message || resClientes.error}` };
      }
      const dbClientes = resClientes.data || [];

      // Lectura opcional de columna email (no falla si la migración SQL aún no se ha aplicado)
      const emailRemotoPorId = new Map<string, string>();
      try {
        const resEmails = await supabase.from('clientes').select('id,email');
        if (!resEmails.error && Array.isArray(resEmails.data)) {
          for (const row of resEmails.data as any[]) {
            if (row?.id && row?.email) {
              emailRemotoPorId.set(String(row.id), String(row.email).trim().toLowerCase());
            }
          }
        }
      } catch {}

      const dbClientesReales = (dbClientes || []).filter(
        (cli: any) => !esRegistroDemo(cli.nombre, cli.telefono)
      );

      if (dbClientesReales.length === 0) {
        // Nunca borrar datos locales solo porque el remoto quedó vacío o contiene únicamente demo.
        if (store.getClientesRaw().length > 0) {
          return {
            success: false,
            message:
              'Supabase no tiene clientes reales. No se borraron los datos locales; sube los datos desde el modal de Supabase.'
          };
        }
        store.setRealDataFromSupabase([], [], [], []);
        return { success: true, message: 'No hay clientes reales aún en la base de datos de Supabase.' };
      }

      // 2. Movimientos (paginado; aborto limpio si falla)
      const resMovimientos = await this.fetchAllRows('movimientos', '*', 'id');
      if (resMovimientos.error) {
        return { success: false, message: `Error al leer movimientos: ${resMovimientos.error?.message || resMovimientos.error}` };
      }
      const dbMovimientos = resMovimientos.data || [];

      // 3. Autorizados (paginado; aborto limpio si falla)
      const resAutorizados = await this.fetchAllRows('autorizados', '*', 'id');
      if (resAutorizados.error) {
        return { success: false, message: `Error al leer autorizados: ${resAutorizados.error?.message || resAutorizados.error}` };
      }
      const dbAutorizados = resAutorizados.data || [];

      // El pull SOLO LEE. La reparación de titulares duplicados (renombrar/borrar)
      // se ejecuta explícitamente con previewReparacionTitulares() + ejecutarReparacionTitulares().
      // Aquí únicamente se filtran los duplicados en memoria para el mapeo local.
      const clientesRemotosPorId = new Map<string, any>(
        dbClientesReales.map((cli: any) => [String(cli.id), cli])
      );

      const clientesConTitularCorrecto = new Set<string>();
      for (const autorizado of dbAutorizados) {
        const clienteRemoto = clientesRemotosPorId.get(String(autorizado.cliente_id));
        if (!clienteRemoto) continue;
        if (normalizarComparacion(autorizado.parentesco) !== 'titular') continue;
        if (normalizarComparacion(autorizado.nombre) === normalizarComparacion(clienteRemoto.nombre)) {
          clientesConTitularCorrecto.add(String(clienteRemoto.id));
        }
      }

      for (const autorizado of dbAutorizados) {
        const clienteRemoto = clientesRemotosPorId.get(String(autorizado.cliente_id));
        if (!clienteRemoto) continue;
        if (normalizarComparacion(autorizado.parentesco) !== 'titular') continue;
        if (normalizarComparacion(autorizado.nombre) === normalizarComparacion(clienteRemoto.nombre)) continue;

        if (clientesConTitularCorrecto.has(String(clienteRemoto.id))) {
          // Duplicado residual viejo: se omite del mapeo local (sin escribir en remoto).
          (autorizado as any)._descartado = true;
          continue;
        }

        // Titular con nombre desactualizado: corregir solo en memoria para la vista.
        autorizado.nombre = clienteRemoto.nombre;
        autorizado.telefono = clienteRemoto.telefono || autorizado.telefono || null;
        clientesConTitularCorrecto.add(String(clienteRemoto.id));
      }

      // 4. Usuarios (paginado; aborto limpio si falla)
      const resUsuarios = await this.fetchAllRows('usuarios', '*', 'id');
      if (resUsuarios.error) {
        return { success: false, message: `Error al leer usuarios: ${resUsuarios.error?.message || resUsuarios.error}` };
      }
      const dbUsuarios = resUsuarios.data || [];

      // 4. Datos del colmado
      const { data: dbDatosColmado } = await supabase
        .from('datos_colmado')
        .select('*')
        .eq('id', 1)
        .maybeSingle();

      if (dbDatosColmado) {
        store.setDatosColmadoFromSupabase({
          nombre: dbDatosColmado.nombre || store.getDatosColmado().nombre || 'Súper Colmado DAVID',
          slogan: dbDatosColmado.slogan || '',
          direccion: dbDatosColmado.direccion || '',
          telefono: dbDatosColmado.telefono || '',
          whatsapp: dbDatosColmado.whatsapp || '',
          horario: dbDatosColmado.horario || '',
          diasAtencion: dbDatosColmado.dias_atencion || 'Lunes a Domingo',
          rnc: dbDatosColmado.rnc || undefined,
          nota: dbDatosColmado.nota || '',
          etiquetaCliente: dbDatosColmado.etiqueta_cliente || 'Cliente VIP'
        });
      }

      // 5. Cuentas / tarjetas (paginado; aborto limpio si falla)
      const resCuentas = await this.fetchAllRows('cuentas', '*', 'id');
      if (resCuentas.error) {
        return { success: false, message: `Error al leer cuentas: ${resCuentas.error?.message || resCuentas.error}` };
      }
      const dbCuentas = resCuentas.data || [];
      const cuentasPorCliente = new Map<string, CuentaCliente[]>();
      for (const cu of dbCuentas || []) {
        const lista = cuentasPorCliente.get(cu.cliente_id) || [];
        lista.push({
          id: cu.id,
          numeroCuenta: cu.numero_cuenta,
          tipo: (cu.tipo || 'Principal') as CuentaCliente['tipo'],
          activa: cu.activa !== false,
          createdAt: cu.created_at
        });
        cuentasPorCliente.set(cu.cliente_id, lista);
      }

      // 6. Identificadores QR / NFC / códigos de barras (paginado; aborto limpio si falla)
      const resIdentificadores = await this.fetchAllRows('identificadores_cliente', '*', 'id');
      if (resIdentificadores.error) {
        return { success: false, message: `Error al leer identificadores: ${resIdentificadores.error?.message || resIdentificadores.error}` };
      }
      const dbIdentificadores = resIdentificadores.data || [];

      const identificadoresPorCliente = new Map<string, IdentificadorCliente[]>();
      for (const ident of dbIdentificadores || []) {
        const lista = identificadoresPorCliente.get(ident.cliente_id) || [];
        lista.push({
          id: ident.id,
          tipo: (ident.tipo || 'QR') as IdentificadorCliente['tipo'],
          valor: ident.valor,
          etiqueta: ident.etiqueta || undefined,
          activo: ident.activo !== false,
          createdAt: ident.created_at
        });
        identificadoresPorCliente.set(ident.cliente_id, lista);
      }

      // El PIN ya no se conserva ni se restaura en el estado local (pin_hash no viaja al navegador).

      // UUID → ID numérico local ESTABLE (persistido entre pulls; la primera vez se
      // siembra desde el store local para no cambiar los IDs existentes).
      const uuidToNumId = new Map<string, number>();
      const idsPorUuid = this.asignarIdsLocalesEstables(
        SupabaseSyncService.UUID_TO_CLIENT_ID_KEY,
        SupabaseSyncService.NEXT_CLIENT_ID_KEY,
        dbClientesReales.map((c: any) => String(c.id))
      );
      const idsFallback = new Set<number>(idsPorUuid.values());
      const siguienteIdFallback = (): number => {
        let cand = 1;
        while (idsFallback.has(cand)) cand += 1;
        idsFallback.add(cand);
        return cand;
      };
      const mappedClientes: Cliente[] = dbClientesReales.map((c: any) => {
        const numId = idsPorUuid.get(String(c.id)) ?? siguienteIdFallback();
        uuidToNumId.set(c.id, numId);
        const diasArr = Array.isArray(c.dias_pago) ? c.dias_pago.join(',') : (c.dias_pago || '15,30');

        const cuentasCliente = cuentasPorCliente.get(c.id) || [];
        const principal =
          cuentasCliente.find(cu => cu.activa && cu.tipo === 'Principal') ||
          cuentasCliente.find(cu => cu.activa) ||
          cuentasCliente[0];
        const numeroCuenta = principal?.numeroCuenta || c.numero_cuenta || generarNumeroCuentaCliente(numId);
        const cuentasFinales =
          cuentasCliente.length > 0
            ? cuentasCliente
            : [{ numeroCuenta, tipo: 'Principal' as const, activa: true }];

        const identificadoresCliente = [...(identificadoresPorCliente.get(c.id) || [])];
        const nfcActivo = identificadoresCliente.find(i => i.activo && i.tipo === 'NFC');
        const qrActivo = identificadoresCliente.find(i => i.activo && i.tipo === 'QR');

        let nfcUid = nfcActivo?.valor || c.nfc_uid || undefined;
        if (!nfcActivo && nfcUid && this.esNfcValido(nfcUid)) {
          identificadoresCliente.push({
            tipo: 'NFC',
            valor: nfcUid.trim().toUpperCase(),
            etiqueta: 'Tag NFC',
            activo: true
          });
        } else if (!nfcActivo && nfcUid && !this.esNfcValido(nfcUid)) {
          nfcUid = c.nfc_uid || undefined;
        }

        let codigoQR = qrActivo?.valor || c.codigo_qr || '';
        if (!codigoQR || codigoQR.trim().length < 16) {
          // Nunca generar un QR predecible: token aleatorio (se sincroniza a
          // identificadores_cliente en la próxima subida de datos).
          codigoQR = generarCodigoQrCliente();
        }
        if (!qrActivo) {
          identificadoresCliente.push({
            tipo: 'QR',
            valor: codigoQR,
            etiqueta: 'Carnet principal',
            activo: true
          });
        }

        return {
          id: numId,
          uuid: c.id,
          nombre: c.nombre,
          apodo: c.apodo || undefined,
          telefono: c.telefono,
          email: emailRemotoPorId.get(String(c.id)) || undefined,
          pin: '',
          saldo: Number(c.saldo) || 0,
          limite: Number(c.limite) || 5000,
          diasPago: diasArr,
          bloqueada: !!c.bloqueada,
          nfcUid,
          codigoQR,
          numeroCuenta,
          cuentas: cuentasFinales,
          identificadores: identificadoresCliente
        };
      });

      const clientNameMap = new Map<number, string>();
      mappedClientes.forEach(c => clientNameMap.set(c.id, c.nombre));

      const autUuidToNumId = new Map<string, number>();
      const autPorUuid = new Map<string, any>();
      const mappedAutorizados: Autorizado[] = [];
      const clientesConTitularMapeado = new Set<number>();

      for (const autorizado of dbAutorizados || []) {
        if ((autorizado as any)._descartado) continue;
        const numClientId = uuidToNumId.get(autorizado.cliente_id);
        if (!numClientId) continue;
        if (esRegistroDemo(autorizado.nombre, autorizado.telefono)) continue;

        const esTitular = normalizarComparacion(autorizado.parentesco) === 'titular';
        if (esTitular) {
          if (clientesConTitularMapeado.has(numClientId)) {
            // Ya se mapeó un titular para este cliente, descartar clones duplicados
            continue;
          }
          clientesConTitularMapeado.add(numClientId);
        }

        const localId = mappedAutorizados.length + 1;
        if (autorizado.id) {
          autUuidToNumId.set(String(autorizado.id), localId);
          autPorUuid.set(String(autorizado.id), autorizado);
        }

        mappedAutorizados.push({
          id: localId,
          uuid: autorizado.id ? String(autorizado.id) : undefined,
          idCliente: numClientId,
          nombre: autorizado.nombre,
          parentesco: autorizado.parentesco || 'Autorizado',
          telefono: autorizado.telefono || undefined,
          bloqueado: !!autorizado.bloqueado
        });
      }

      this.remoteClienteUuidCache.clear();
      for (const mc of mappedClientes) {
        if (mc.uuid) this.remoteClienteUuidCache.set(Number(mc.id), mc.uuid);
      }
      this.remoteAutorizadoUuidCache.clear();
      for (const ma of mappedAutorizados) {
        const cliUuid = this.remoteClienteUuidCache.get(Number(ma.idCliente));
        if (cliUuid && ma.uuid) {
          this.remoteAutorizadoUuidCache.set(`${cliUuid}|${ma.id}|${normalizarComparacion(ma.nombre)}`, ma.uuid);
        }
      }

      const mappedMovimientos: Movimiento[] = [];
      for (const [index, movimiento] of (dbMovimientos || []).entries()) {
        // Ignorar movimientos fantasma de ajustes antiguos
        if (movimiento.observaciones === 'Ajuste desarrollador') {
          continue;
        }

        const numClientId = uuidToNumId.get(movimiento.cliente_id);
        if (!numClientId) continue;

        const autCand = movimiento.autorizado_id
          ? autPorUuid.get(String(movimiento.autorizado_id))
          : null;
        const autorizado = autCand && String(autCand.cliente_id) === String(movimiento.cliente_id)
          ? autCand
          : null;
        const esFiado = movimiento.tipo !== 'Abono';
        const clienteNom = clientNameMap.get(numClientId) || 'Cliente';
        const clientObj = mappedClientes.find(c => c.id === numClientId);
        const clientSaldoCero = clientObj ? (clientObj.saldo <= 0) : false;
        const montoNum = Number(movimiento.monto);
        const pagadoFinal = clientSaldoCero ? true : !!movimiento.pagado;
        const montoPagadoFinal = clientSaldoCero ? montoNum : (Number(movimiento.monto_pagado) || 0);
        const saldoPendienteFinal = clientSaldoCero ? 0 : (Number(movimiento.saldo_pendiente) || 0);

        mappedMovimientos.push({
          idMov: (dbMovimientos?.length || 0) - index,
          idCliente: numClientId,
          idAutorizado: movimiento.autorizado_id
            ? (autUuidToNumId.get(String(movimiento.autorizado_id)) ?? null)
            : null,
          tipo: esFiado ? 'Fiado' : 'Abono',
          monto: montoNum,
          fechaHora: movimiento.fecha_hora,
          observaciones: movimiento.observaciones || '',
          pagado: pagadoFinal,
          montoPagado: montoPagadoFinal,
          saldoPendiente: saldoPendienteFinal,
          nombreCliente: clienteNom,
          autorizadoNombre: esFiado ? (autorizado?.nombre || clienteNom) : 'Colmado',
          autorizadoParentesco: esFiado ? (autorizado?.parentesco || 'Titular') : '-',
          uuid: movimiento.id,
          codigo: movimiento.codigo
        });
      }

      const mappedUsuarios: Usuario[] = (dbUsuarios || []).map((u: any, index: number) => {
        const rolRemoto = (u.rol || 'Cajero') as RolUsuario;
        return {
          id: index + 1,
          uuid: u.id,
          nombre: u.nombre,
          email: u.email,
          password: '',
          rol: rolRemoto,
          activo: u.activo !== false,
          cargo: rolRemoto === 'Desarrollador'
            ? 'Desarrollador'
            : rolRemoto === 'Admin'
              ? 'Administrador'
              : rolRemoto === 'Supervisor'
                ? 'Supervisor'
                : 'Cajero',
          fechaCreacion: u.created_at,
          ultimoAcceso: u.ultimo_acceso
        };
      });

      store.setRealDataFromSupabase(
        mappedClientes,
        mappedAutorizados,
        mappedMovimientos,
        mappedUsuarios
      );
      store.marcarBaseSincronizada();

      void supabaseCache.setCorePullSnapshot({
        clientes: mappedClientes,
        autorizados: mappedAutorizados,
        movimientos: mappedMovimientos,
        usuarios: mappedUsuarios,
        datosColmado: dbDatosColmado
          ? {
              nombre: dbDatosColmado.nombre || store.getDatosColmado().nombre || 'Súper Colmado DAVID',
              slogan: dbDatosColmado.slogan || '',
              direccion: dbDatosColmado.direccion || '',
              telefono: dbDatosColmado.telefono || '',
              whatsapp: dbDatosColmado.whatsapp || '',
              horario: dbDatosColmado.horario || '',
              diasAtencion: dbDatosColmado.dias_atencion || 'Lunes a Domingo',
              rnc: dbDatosColmado.rnc || undefined,
              nota: dbDatosColmado.nota || '',
              etiquetaCliente: dbDatosColmado.etiqueta_cliente || 'Cliente VIP'
            }
          : undefined,
        updatedAt: Date.now()
      });

      return {
        success: true,
        message: `Sincronizados ${mappedClientes.length} clientes, ${mappedMovimientos.length} movimientos y ${mappedUsuarios.length} usuarios desde Supabase.`,
        detalles: {
          clientesSubidos: mappedClientes.length,
          movimientosSubidos: mappedMovimientos.length
        }
      };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Error al conectar con Supabase' };
    }
  }

  // ─── Reparación explícita de titulares duplicados (NO destructiva por defecto) ───

  private async calcularPlanReparacionTitulares(): Promise<{
    acciones: AccionReparacionTitular[];
    error?: string;
  }> {
    const resClientes = await this.fetchAllRows('clientes', 'id,nombre,telefono', 'id');
    if (resClientes.error) {
      return { acciones: [], error: `No se pudieron leer los clientes: ${resClientes.error?.message || resClientes.error}` };
    }
    const resAutorizados = await this.fetchAllRows('autorizados', 'id,cliente_id,nombre,parentesco,telefono', 'id');
    if (resAutorizados.error) {
      return { acciones: [], error: `No se pudieron leer los autorizados: ${resAutorizados.error?.message || resAutorizados.error}` };
    }

    const clientesPorId = new Map<string, any>(
      (resClientes.data || []).map((cli: any) => [String(cli.id), cli])
    );

    const clientesConTitularCorrecto = new Set<string>();
    for (const autorizado of resAutorizados.data || []) {
      const clienteRemoto = clientesPorId.get(String(autorizado.cliente_id));
      if (!clienteRemoto) continue;
      if (normalizarComparacion(autorizado.parentesco) !== 'titular') continue;
      if (normalizarComparacion(autorizado.nombre) === normalizarComparacion(clienteRemoto.nombre)) {
        clientesConTitularCorrecto.add(String(clienteRemoto.id));
      }
    }

    const acciones: AccionReparacionTitular[] = [];
    for (const autorizado of resAutorizados.data || []) {
      const clienteRemoto = clientesPorId.get(String(autorizado.cliente_id));
      if (!clienteRemoto) continue;
      if (normalizarComparacion(autorizado.parentesco) !== 'titular') continue;
      if (normalizarComparacion(autorizado.nombre) === normalizarComparacion(clienteRemoto.nombre)) continue;

      if (clientesConTitularCorrecto.has(String(clienteRemoto.id))) {
        acciones.push({
          accion: 'eliminar_duplicado',
          autorizadoId: String(autorizado.id),
          clienteId: String(clienteRemoto.id),
          nombreCliente: clienteRemoto.nombre,
          nombreActual: autorizado.nombre
        });
        continue;
      }

      acciones.push({
        accion: 'renombrar',
        autorizadoId: String(autorizado.id),
        clienteId: String(clienteRemoto.id),
        nombreCliente: clienteRemoto.nombre,
        nombreActual: autorizado.nombre,
        nombreCorregido: clienteRemoto.nombre
      });
      clientesConTitularCorrecto.add(String(clienteRemoto.id));
    }

    return { acciones };
  }

  /**
   * Previsualiza qué titulares duplicados o desactualizados hay en remoto.
   * NO modifica nada: solo lee y devuelve el plan.
   */
  public async previewReparacionTitulares(): Promise<{
    total: number;
    acciones: AccionReparacionTitular[];
    error?: string;
  }> {
    if (!isSupabaseConfigured || store.isDemoSession()) {
      return { total: 0, acciones: [], error: 'Supabase no está disponible en este entorno.' };
    }
    const { acciones, error } = await this.calcularPlanReparacionTitulares();
    return { total: acciones.length, acciones, error };
  }

  /**
   * Aplica la reparación previsualizada: renombra titulares desactualizados y
   * elimina duplicados residuales. Ejecuta exactamente el plan calculado en
   * este momento (no el de una previsualización vieja).
   */
  public async ejecutarReparacionTitulares(): Promise<{ aplicados: number; errores: string[] }> {
    if (!isSupabaseConfigured || store.isDemoSession()) {
      return { aplicados: 0, errores: ['Supabase no está disponible en este entorno.'] };
    }
    const { acciones, error } = await this.calcularPlanReparacionTitulares();
    if (error) return { aplicados: 0, errores: [error] };

    let aplicados = 0;
    const errores: string[] = [];

    for (const accion of acciones) {
      try {
        if (accion.accion === 'eliminar_duplicado') {
          const { error: delErr } = await supabase.from('autorizados').delete().eq('id', accion.autorizadoId);
          if (delErr) errores.push(`Duplicado de ${accion.nombreCliente}: ${delErr.message}`);
          else aplicados++;
        } else {
          const clienteRemoto = (await supabase
            .from('clientes')
            .select('nombre, telefono')
            .eq('id', accion.clienteId)
            .maybeSingle()).data;
          const { error: updErr } = await supabase
            .from('autorizados')
            .update({
              nombre: accion.nombreCorregido || accion.nombreCliente,
              telefono: clienteRemoto?.telefono || null
            })
            .eq('id', accion.autorizadoId);
          if (updErr) errores.push(`Rename de ${accion.nombreCliente}: ${updErr.message}`);
          else aplicados++;
        }
      } catch (e: any) {
        errores.push(`${accion.nombreCliente}: ${e?.message || e}`);
      }
    }

    return { aplicados, errores };
  }

  /**
   * Ajusta el saldo de un cliente en Supabase respetando el trigger de saldo (SECURITY DEFINER).
   * delta > 0: aumenta la deuda del cliente.
   * delta < 0: reduce la deuda del cliente.
   */
  /**
   * Fuerza el recálculo FIFO completo de un cliente en Supabase (saldo del cliente y
   * estado saldo_pendiente/monto_pagado/pagado de sus movimientos). Diseñado para
   * después de crear/editar/eliminar un movimiento o abono.
   */
  public async recalcularClienteEnSupabase(clienteIdRemoto: string): Promise<{ success: boolean; saldo?: number; error?: string }> {
    try {
      if (!isSupabaseConfigured || store.isDemoSession()) {
        return { success: false, error: 'Supabase no disponible' };
      }
      if (!clienteIdRemoto) return { success: false, error: 'Cliente no proporcionado' };

      const { data, error } = await supabase.rpc('recalcular_fifo_cliente', {
        p_cliente_id: clienteIdRemoto
      });
      if (!error) {
        return { success: true, saldo: typeof data === 'number' ? data : Number(data) };
      }

      console.warn('[SupabaseSync] RPC recalcular_fifo_cliente no disponible, usando respaldo directo:', error.message);
      const fb = await this.auditarSaldosMasivoFallback(clienteIdRemoto);
      if (fb.ok) {
        const corr = fb.corregidos[0];
        return { success: true, saldo: corr ? corr.saldoNuevo : undefined };
      }
      return { success: false, error: fb.errores[0] || error.message };
    } catch (e: any) {
      return { success: false, error: e?.message || 'Error al recalcular en Supabase' };
    }
  }

  public async adjustRemoteClienteSaldo(
    clienteIdRemoto: string,
    delta: number,
    nuevoSaldoExacto?: number
  ): Promise<boolean> {
    try {
      if (!clienteIdRemoto) return false;
      let saldoFinal: number;
      if (typeof nuevoSaldoExacto === 'number' && !isNaN(nuevoSaldoExacto)) {
        saldoFinal = Math.max(0, Math.round(nuevoSaldoExacto * 100) / 100);
      } else {
        if (Math.abs(delta) < 0.01) return true;
        const { data: cli, error: cliErr } = await supabase
          .from('clientes')
          .select('id, saldo')
          .eq('id', clienteIdRemoto)
          .maybeSingle();

        if (cliErr || !cli) {
          console.warn('No se encontró el cliente remoto para ajustar saldo:', cliErr?.message);
          return false;
        }
        saldoFinal = Math.max(0, Math.round(((Number(cli.saldo) || 0) + delta) * 100) / 100);
      }

      // Camino oficial: RPC SECURITY DEFINER que aplica el ajuste de forma atómica.
      // El saldo NO admite valores negativos (CHECK chk_cliente_saldo + GREATEST en trigger/RPC),
      // así que no hay "saldo a favor" mientras la base de datos lo impida.
      const { error: rpcErr } = await supabase.rpc('developer_ajustar_saldo_cliente', {
        p_cliente_id: clienteIdRemoto,
        p_nuevo_saldo: saldoFinal
      });
      if (!rpcErr) return true;
      console.warn('[SupabaseSync] RPC developer_ajustar_saldo_cliente falló:', rpcErr.message);

      // Reserva: UPDATE directo (puede ser bloqueado por el trigger de protección de saldo).
      const { error: updErr } = await supabase
        .from('clientes')
        .update({ saldo: saldoFinal })
        .eq('id', clienteIdRemoto);

      if (updErr) {
        console.warn('[SupabaseSync] No se pudo ajustar el saldo remoto:', updErr.message);
        return false;
      }
      return true;
    } catch (e) {
      console.warn('Error ajustando saldo remoto:', e);
      return false;
    }
  }

  /**
   * Creación manual / retroactiva de un movimiento en Supabase por el Desarrollador.
   */
  public async developerSyncCrearMovimiento(
    mov: Movimiento,
    clienteTelefono?: string,
    clienteNumeroCuenta?: string
  ): Promise<{ success: boolean; uuid?: string; codigo?: string; error?: string }> {
    try {
      if (!clienteTelefono && !clienteNumeroCuenta) {
        return { success: false, error: 'Identificador de cliente no proporcionado' };
      }

      const hallado = await this.buscarClienteRemoto({
        telefono: clienteTelefono || null,
        numeroCuenta: clienteNumeroCuenta || null
      });

      if (hallado.error) {
        return { success: false, error: hallado.error };
      }
      if (!hallado.id) {
        return { success: false, error: 'Cliente no encontrado en Supabase' };
      }

      const existing = { id: hallado.id };

      let autorizadoId: string | null = null;
      if (mov.tipo === 'Fiado') {
        const autLocal = this.resolveAutorizadoLocal(mov.idCliente, mov.idAutorizado, mov.autorizadoNombre);
        if (autLocal) {
          autorizadoId = await this.ensureAutorizadoRemoto(existing.id, autLocal);
        }
      }

      const saldoPendienteFinal = mov.saldoPendiente !== undefined 
        ? mov.saldoPendiente 
        : (mov.pagado ? 0 : mov.monto);
      const montoPagadoFinal = mov.montoPagado !== undefined 
        ? mov.montoPagado 
        : (mov.pagado ? mov.monto : 0);

      const movPayload: Record<string, any> = {
        cliente_id: existing.id,
        autorizado_id: autorizadoId,
        tipo: mov.tipo === 'Fiado' ? 'Fiado' : 'Abono',
        monto: mov.monto,
        fecha_hora: mov.fechaHora || timeSyncService.nowIso(),
        observaciones: mov.observaciones || null,
        pagado: !!mov.pagado,
        monto_pagado: montoPagadoFinal,
        saldo_pendiente: saldoPendienteFinal
      };

      if (mov.uuid && mov.uuid.length === 36) {
        movPayload.id = mov.uuid;
      }

      const { data: inserted, error: insErr } = await supabase
        .from('movimientos')
        .insert(movPayload)
        .select('id, codigo')
        .single();

      if (insErr) {
        return { success: false, error: insErr.message };
      }

      // Recalcular FIFO completo en remoto (saldo + estado de fiados)
      await this.recalcularClienteEnSupabase(existing.id);

      return { success: true, uuid: inserted?.id, codigo: inserted?.codigo };
    } catch (e: any) {
      return { success: false, error: e?.message || 'Error al crear movimiento remoto' };
    }
  }

  /**
   * Edición directa de cualquier campo y estado de un movimiento en Supabase por el Desarrollador.
   */
  public async developerSyncEditarMovimiento(
    movUuidOrCodigo: string,
    cambios: {
      monto?: number;
      fechaHora?: string;
      observaciones?: string;
      pagado?: boolean;
      montoPagado?: number;
      saldoPendiente?: number;
    },
    deltaSaldoCliente?: number,
    clienteIdRemoto?: string,
    nuevoSaldoExactoCliente?: number
  ): Promise<boolean> {
    try {
      const updateData: Record<string, any> = {};
      if (cambios.monto !== undefined) updateData.monto = cambios.monto;
      if (cambios.fechaHora !== undefined) updateData.fecha_hora = cambios.fechaHora;
      if (cambios.observaciones !== undefined) updateData.observaciones = cambios.observaciones || null;
      if (cambios.pagado !== undefined) updateData.pagado = cambios.pagado;
      if (cambios.montoPagado !== undefined) updateData.monto_pagado = cambios.montoPagado;
      if (cambios.saldoPendiente !== undefined) updateData.saldo_pendiente = cambios.saldoPendiente;

      let querySelect = supabase.from('movimientos').select('id, cliente_id');
      if (movUuidOrCodigo.includes('-') && movUuidOrCodigo.length > 20) {
        querySelect = querySelect.eq('id', movUuidOrCodigo);
      } else {
        querySelect = querySelect.eq('codigo', movUuidOrCodigo);
      }
      const { data: existing } = await querySelect.maybeSingle();

      const targetId = existing?.id || (movUuidOrCodigo.includes('-') && movUuidOrCodigo.length > 20 ? movUuidOrCodigo : undefined);

      let query = supabase.from('movimientos').update(updateData);
      if (targetId) {
        query = query.eq('id', targetId);
      } else {
        query = query.eq('codigo', movUuidOrCodigo);
      }

      const { data: updated, error } = await query.select('id, cliente_id').maybeSingle();
      if (error) {
        console.warn('Error al editar movimiento en Supabase:', error.message);
        return false;
      }

      const targetClienteId = clienteIdRemoto || existing?.cliente_id || updated?.cliente_id;
      if (targetClienteId) {
        // Recalcular FIFO completo en remoto en lugar del ajuste incremental
        await this.recalcularClienteEnSupabase(targetClienteId);
      }

      return true;
    } catch (e) {
      console.warn('Error en developerSyncEditarMovimiento:', e);
      return false;
    }
  }

  /**
   * Eliminación directa de un movimiento en Supabase por el Desarrollador.
   * Elimina el movimiento de forma limpia y ajusta el saldo del cliente directamente
   * sin generar movimientos ficticios de Abono.
   */
  public async developerSyncEliminarMovimiento(
    movUuidOrCodigo: string,
    deltaSaldoCliente?: number,
    clienteIdRemoto?: string,
    nuevoSaldoExactoCliente?: number
  ): Promise<boolean> {
    try {
      const cleanId = (movUuidOrCodigo || '').replace(/-resta$/i, '').trim();
      const cleanCodigo = (movUuidOrCodigo || '').replace(/-R$/i, '').trim();

      let querySelect = supabase.from('movimientos').select('id, cliente_id, monto, tipo');
      if (cleanId.includes('-') && cleanId.length > 20) {
        querySelect = querySelect.eq('id', cleanId);
      } else {
        querySelect = querySelect.eq('codigo', cleanCodigo);
      }

      const { data: existing } = await querySelect.maybeSingle();

      let queryDel = supabase.from('movimientos').delete();
      if (existing?.id) {
        queryDel = queryDel.eq('id', existing.id);
      } else if (cleanId.includes('-') && cleanId.length > 20) {
        queryDel = queryDel.eq('id', cleanId);
      } else {
        queryDel = queryDel.eq('codigo', cleanCodigo);
      }

      const { error } = await queryDel;
      if (error) {
        console.warn('Error al eliminar movimiento en Supabase:', error.message);
        return false;
      }

      const targetClienteId = clienteIdRemoto || existing?.cliente_id;
      if (targetClienteId) {
        // Recalcular FIFO completo en remoto en lugar del ajuste incremental
        await this.recalcularClienteEnSupabase(targetClienteId);
      }

      return true;
    } catch (e) {
      console.warn('Error en developerSyncEliminarMovimiento:', e);
      return false;
    }
  }

  // ══════════════════════════════════════════════════════════════════════════
  // SINCRONIZACIÓN DE ERP, PRODUCTOS, VENTAS Y GASTOS OPERATIVOS
  // ══════════════════════════════════════════════════════════════════════════

  /** Normaliza un producto local al formato de fila de la tabla `productos`,
   * incluyendo los metadatos [META:...] embebidos en la descripción. */
  private productoARow(p: any): any {
    let descFinal = p.descripcion || '';
    const metaObj: Record<string, any> = {};
    if (p.factor_compra !== undefined) metaObj.fc = Number(p.factor_compra);
    if (p.unidad_compra) metaObj.uc = p.unidad_compra;
    if (p.factor_venta !== undefined) metaObj.fv = Number(p.factor_venta);
    if (p.unidad_venta) metaObj.uv = p.unidad_venta;
    if (p.costo_bruto !== undefined) metaObj.cb = Number(p.costo_bruto);
    if (p.pack_cantidad !== undefined && p.pack_cantidad !== null && Number(p.pack_cantidad) > 0) metaObj.pkc = Number(p.pack_cantidad);
    if (p.pack_precio !== undefined && p.pack_precio !== null && Number(p.pack_precio) > 0) metaObj.pkp = Number(p.pack_precio);

    descFinal = descFinal.replace(/\[META:\{.*?\}\]/g, '').trim();
    if (Object.keys(metaObj).length > 0) {
      descFinal = (descFinal ? descFinal + ' ' : '') + `[META:${JSON.stringify(metaObj)}]`;
    }

    return {
      id: p.id,
      codigo_barras: p.codigo_barras || null,
      nombre: p.nombre,
      descripcion: descFinal || null,
      departamento: p.departamento || 'General',
      categoria: p.categoria || 'General',
      subcategoria: p.subcategoria || null,
      marca: p.marca || null,
      precio: Number(p.precio) || 0,
      precio_mayorista: Number(p.precio_mayorista) || 0,
      costo: Number(p.costo) || 0,
      stock: Number(p.stock) || 0,
      stock_minimo: Number(p.stock_minimo) || 5,
      stock_maximo: Number(p.stock_maximo) || 50,
      ubicacion: p.ubicacion || null,
      unidad_medida: p.unidad_medida || 'Unidad',
      usa_envase: !!p.usa_envase,
      imagen: p.imagen || null,
      estado: p.estado || 'Activo',
      updated_at: new Date().toISOString()
    };
  }

  public async syncProductToSupabase(p: any): Promise<boolean> {
    if (!isSupabaseConfigured) return false;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return false;

    try {
      const payload = this.productoARow(p);

      for (let intento = 1; intento <= 2; intento++) {
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timeoutId = controller ? setTimeout(() => controller.abort(), 12000) : null;
        try {
          let query = supabase.from('productos').upsert(payload, { onConflict: 'id' });
          if (controller && typeof (query as any).abortSignal === 'function') {
            query = (query as any).abortSignal(controller.signal);
          }
          const { error } = await query;
          if (!error) {
            void supabaseCache.upsertProducto(p, false);
            return true;
          }

          const esRed = /networkerror|failed to fetch|load failed|fetch|abort/i.test(String(error.message || ''));
          if (intento < 2 && esRed) {
            await new Promise((r) => setTimeout(r, 400));
            continue;
          }
          console.error('[SupabaseSync] Error al sincronizar producto individual:', error);
          return false;
        } finally {
          if (timeoutId) clearTimeout(timeoutId);
        }
      }
      return false;
    } catch (err) {
      console.error('[SupabaseSync] Excepción al sincronizar producto individual:', err);
      return false;
    }
  }

  public async syncAllProductsToSupabase(products: any[]): Promise<{ success: boolean; count: number; error?: string }> {
    try {
      if (!products || products.length === 0) return { success: true, count: 0 };
      const rows = products.map((p) => this.productoARow(p));

      // Lotes limitados también por tamaño en bytes (~2 MB) además de 300 filas,
      // porque las imágenes base64 inflan la petición.
      const MAX_FILAS_POR_LOTE = 300;
      const MAX_BYTES_POR_LOTE = 2 * 1024 * 1024;

      let enviados = 0;
      let lote: any[] = [];
      let loteBytes = 2; // corchetes '[]' del array JSON

      const vaciarLote = async (): Promise<{ error?: { message?: string } } | null> => {
        if (lote.length === 0) return null;
        const inicio = enviados;
        const { error } = await supabase.from('productos').upsert(lote, { onConflict: 'id' });
        if (error) {
          console.error(`[SupabaseSync] Error al sincronizar lote de productos (${inicio}-${inicio + lote.length}):`, error);
          return { error };
        }
        enviados += lote.length;
        lote = [];
        loteBytes = 2;
        return null;
      };

      for (const row of rows) {
        const rowBytes = JSON.stringify(row).length + 1;
        if (lote.length >= 1 && (lote.length >= MAX_FILAS_POR_LOTE || loteBytes + rowBytes > MAX_BYTES_POR_LOTE)) {
          const fallo = await vaciarLote();
          if (fallo?.error) {
            return { success: false, count: enviados, error: fallo.error.message };
          }
        }
        lote.push(row);
        loteBytes += rowBytes + 1; // coma separadora aproximada
      }

      const fallo = await vaciarLote();
      if (fallo?.error) {
        return { success: false, count: enviados, error: fallo.error.message };
      }
      const count = enviados;
      void supabaseCache.setProductos(products, false);
      return { success: true, count };
    } catch (err: any) {
      console.error('[SupabaseSync] Excepción al sincronizar catálogo completo de productos:', err);
      return { success: false, count: 0, error: err?.message || 'Error de conexión' };
    }
  }

  private parsearProductoSupabase(item: any): any {
    let desc = item.descripcion || '';
    let factor_compra = 1;
    let unidad_compra = 'Unidad';
    let factor_venta = 1;
    let unidad_venta = 'Unidad';
    let costo_bruto = item.costo || 0;
    let pack_cantidad: number | undefined;
    let pack_precio: number | undefined;

    const match = desc.match(/\[META:(\{.*?\})\]/);
    if (match) {
      try {
        const m = JSON.parse(match[1]);
        if (m.fc !== undefined) factor_compra = Number(m.fc);
        if (m.uc) unidad_compra = m.uc;
        if (m.fv !== undefined) factor_venta = Number(m.fv);
        if (m.uv) unidad_venta = m.uv;
        if (m.cb !== undefined) costo_bruto = Number(m.cb);
        if (m.pkc !== undefined && Number(m.pkc) > 0) pack_cantidad = Number(m.pkc);
        if (m.pkp !== undefined && Number(m.pkp) > 0) pack_precio = Number(m.pkp);
        desc = desc.replace(match[0], '').trim();
      } catch {}
    }
    return {
      ...item,
      descripcion: desc,
      factor_compra,
      unidad_compra,
      factor_venta,
      unidad_venta,
      costo_bruto,
      pack_cantidad,
      pack_precio,
    };
  }

  private esErrorRedSupabase(error: any): boolean {
    const msg = String(error?.message || error || '').toLowerCase();
    return (
      msg.includes('networkerror') ||
      msg.includes('failed to fetch') ||
      msg.includes('load failed') ||
      msg.includes('network request failed') ||
      msg.includes('err_network') ||
      msg.includes('aborted')
    );
  }

  public async getCachedProductosInstant(): Promise<any[] | null> {
    return supabaseCache.getProductos(store.isDemoSession());
  }

  public async getCachedVentasInstant(): Promise<any[] | null> {
    return supabaseCache.getVentas();
  }

  public async getCachedGastosInstant(): Promise<any[] | null> {
    return supabaseCache.getGastos();
  }

  public async fetchProductosFromSupabase(): Promise<{ items: any[]; parcial: boolean } | null> {
    if (!isSupabaseConfigured || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return null;
    }
    if (this.inFlightProductosPromise) {
      return this.inFlightProductosPromise;
    }

    this.inFlightProductosPromise = this._executeFetchProductosFromSupabase().finally(() => {
      this.inFlightProductosPromise = null;
    });
    return this.inFlightProductosPromise;
  }

  private async _executeFetchProductosFromSupabase(): Promise<{ items: any[]; parcial: boolean } | null> {
    const PAGE_SIZE = 400;
    const COLUMNAS_SIN_IMAGEN =
      'id,codigo_barras,nombre,descripcion,departamento,categoria,subcategoria,marca,precio,precio_mayorista,costo,stock,stock_minimo,stock_maximo,ubicacion,unidad_medida,usa_envase,estado,updated_at';

    const consultarPagina = async (from: number, to: number, incluirImagen: boolean): Promise<{ data: any[] | null; error: any }> => {
      const cols = incluirImagen ? '*' : COLUMNAS_SIN_IMAGEN;
      let ultimoError: any = null;
      for (let intento = 0; intento < 3; intento++) {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          return { data: null, error: { message: 'Sin conexión a internet' } };
        }
        try {
          const { data, error } = await supabase
            .from('productos')
            .select(cols)
            .order('id', { ascending: true })
            .range(from, to);

          if (!error) {
            return { data: data || [], error: null };
          }
          ultimoError = error;
          if (!this.esErrorRedSupabase(error)) {
            return { data: null, error };
          }
        } catch (err) {
          ultimoError = err;
          if (!this.esErrorRedSupabase(err)) {
            return { data: null, error: err };
          }
        }
        if (intento < 2) {
          await new Promise((r) => setTimeout(r, 450 * (intento + 1)));
        }
      }
      return { data: null, error: ultimoError };
    };

    try {
      const acumulados: any[] = [];
      let huboLoteSinImagen = false;
      let from = 0;

      while (true) {
        const to = from + PAGE_SIZE - 1;
        let res = await consultarPagina(from, to, true);

        // Si falla por red con imágenes base64 pesadas, reintentar el lote sin la columna imagen
        if (res.error && this.esErrorRedSupabase(res.error)) {
          res = await consultarPagina(from, to, false);
          if (!res.error) huboLoteSinImagen = true;
        }

        if (res.error) {
          if (typeof navigator === 'undefined' || navigator.onLine) {
            console.warn('Error al consultar productos de Supabase:', res.error);
          }
          if (acumulados.length > 0) {
            // Página fallando a mitad de la descarga: catálogo PARCIAL.
            // Se devuelve marcado como parcial y NO se pisa la caché local;
            // el caller debe conservar su catálogo actual.
            const parciales = acumulados.map((item) => this.parsearProductoSupabase(item));
            return { items: parciales, parcial: true };
          }
          return null;
        }

        const lote = res.data || [];
        acumulados.push(...lote);
        if (lote.length < PAGE_SIZE) break;
        from += PAGE_SIZE;
      }

      let parsed = acumulados.map((item) => this.parsearProductoSupabase(item));

      // Preservar imágenes cacheadas localmente si algún lote cayó en modo sin imagen
      if (huboLoteSinImagen && parsed.length > 0) {
        const cached = await supabaseCache.getProductos(false);
        if (cached && cached.length > 0) {
          const imgMap = new Map<number, string>();
          for (const cp of cached) {
            if (cp?.id && cp?.imagen) imgMap.set(Number(cp.id), cp.imagen);
          }
          parsed = parsed.map((p) => (!p.imagen && imgMap.has(Number(p.id)) ? { ...p, imagen: imgMap.get(Number(p.id)) } : p));
        }
      }

      if (parsed.length > 0) {
        void supabaseCache.setProductos(parsed, false);
      }

      return { items: parsed, parcial: false };
    } catch (err) {
      if (typeof navigator === 'undefined' || navigator.onLine) {
        console.warn('Error al consultar productos de Supabase:', err);
      }
      return null;
    }
  }

  public async deleteProductFromSupabase(id: number): Promise<boolean> {
    void supabaseCache.removeProducto(id, false);
    try {
      const { error } = await supabase.from('productos').delete().eq('id', id);
      return !error;
    } catch {
      return false;
    }
  }

  public enqueueVenta(venta: any): void {
    if (store.isDemoSession()) return;
    const ticket = String(venta?.numero_ticket ?? '').trim();
    if (!ticket) return;
    const exists =
      this.offlineVentasQueue.some((item) => String(item.venta?.numero_ticket) === ticket) ||
      this.offlineVentasFailed.some((item) => String(item.venta?.numero_ticket) === ticket);
    if (!exists) {
      this.offlineVentasQueue.push({ venta, timestamp: timeSyncService.nowIso(), intentos: 0 });
      this.saveOfflineQueue();
    }
  }

  /**
   * Envía una venta directamente a Supabase. Resuelve el uuid remoto del cliente
   * (cuando la venta identifica uno) y usa el id estable local (no Date.now()).
   */
  public async directSyncVenta(venta: any): Promise<boolean> {
    if (!isSupabaseConfigured || !venta) return false;
    try {
      const numeroTicket = String(venta.numero_ticket ?? '').trim();
      if (!numeroTicket) return false;
      const idEstable = Number.isFinite(Number(venta.id)) && Number(venta.id) > 0 ? Number(venta.id) : Date.now();

      let clienteRemotoUuid: string | null = null;
      if (venta.cliente_uuid) {
        clienteRemotoUuid = String(venta.cliente_uuid);
      } else if (venta.cliente_id != null && venta.cliente_id !== '') {
        const comoTexto = String(venta.cliente_id);
        if (/^[0-9a-f-]{36}$/i.test(comoTexto)) {
          clienteRemotoUuid = comoTexto;
        } else {
          clienteRemotoUuid = this.uuidDeClienteLocal(Number(venta.cliente_id));
        }
      }

      const { error } = await supabase.from('ventas').upsert({
        id: idEstable,
        numero_ticket: numeroTicket,
        fecha: venta.fecha || new Date().toISOString(),
        cliente_id: clienteRemotoUuid,
        cliente_nombre: venta.cliente_nombre || 'Consumidor Final',
        metodo_pago: venta.metodo_pago || 'Efectivo',
        subtotal: Number(venta.subtotal) || 0,
        impuesto: Number(venta.impuesto) || 0,
        descuento: Number(venta.descuento) || 0,
        total: Number(venta.total) || 0,
        monto_recibido: Number(venta.monto_recibido) || 0,
        cambio: Number(venta.cambio) || 0,
        items: venta.items || [],
      }, { onConflict: 'numero_ticket' });
      if (error) {
        console.warn('[SupabaseSync] Error sincronizando venta:', error.message);
        return false;
      }
      return true;
    } catch (err: any) {
      console.warn('[SupabaseSync] Excepción sincronizando venta:', err?.message || err);
      return false;
    }
  }

  /**
   * Sincroniza una venta. Si no hay red o el envío falla, la encola para
   * reintentar igual que los movimientos (hasta MAX_INTENTOS_COLA).
   */
  public async syncVentaToSupabase(venta: any): Promise<boolean> {
    if (!isSupabaseConfigured || store.isDemoSession()) return false;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this.enqueueVenta(venta);
      return false;
    }
    try {
      const ok = await this.directSyncVenta(venta);
      if (!ok) this.enqueueVenta(venta);
      return ok;
    } catch {
      this.enqueueVenta(venta);
      return false;
    }
  }

  public async fetchVentasFromSupabase(): Promise<any[] | null> {
    if (!isSupabaseConfigured || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return null;
    }
    if (this.inFlightVentasPromise) {
      return this.inFlightVentasPromise;
    }
    this.inFlightVentasPromise = (async () => {
      try {
        const res = await this.fetchAllRows('ventas', '*', 'id');
        if (res.error || !res.data || res.data.length === 0) return null;
        const data = res.data.slice().sort(
          (a: any, b: any) => new Date(b.fecha || 0).getTime() - new Date(a.fecha || 0).getTime()
        );
        void supabaseCache.setVentas(data);
        return data;
      } catch {
        return null;
      }
    })().finally(() => {
      this.inFlightVentasPromise = null;
    });
    return this.inFlightVentasPromise;
  }

  public async syncGastoOperativoToSupabase(gasto: any): Promise<boolean> {
    try {
      const { error } = await supabase.from('gastos_operativos').upsert({
        id: gasto.id,
        fecha: gasto.fecha,
        categoria: gasto.categoria,
        concepto: gasto.concepto,
        monto: Number(gasto.monto) || 0,
        metodo_pago: gasto.metodoPago || gasto.metodo_pago || 'Efectivo',
      }, { onConflict: 'id' });
      return !error;
    } catch {
      return false;
    }
  }

  public async deleteGastoOperativoFromSupabase(id: string): Promise<boolean> {
    try {
      const { error } = await supabase.from('gastos_operativos').delete().eq('id', id);
      return !error;
    } catch {
      return false;
    }
  }

  public async syncAllGastosOperativosToSupabase(gastos: any[]): Promise<boolean> {
    try {
      void supabaseCache.setGastos(gastos);
      if (!gastos || gastos.length === 0) return true;
      const rows = gastos.map((g) => ({
        id: g.id,
        fecha: g.fecha,
        categoria: g.categoria,
        concepto: g.concepto,
        monto: Number(g.monto) || 0,
        metodo_pago: g.metodoPago || g.metodo_pago || 'Efectivo',
      }));
      const { error } = await supabase.from('gastos_operativos').upsert(rows, { onConflict: 'id' });
      return !error;
    } catch {
      return false;
    }
  }

  public async fetchGastosOperativosFromSupabase(): Promise<any[] | null> {
    if (!isSupabaseConfigured || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return null;
    }
    if (this.inFlightGastosPromise) {
      return this.inFlightGastosPromise;
    }
    this.inFlightGastosPromise = (async () => {
      try {
        const res = await this.fetchAllRows('gastos_operativos', '*', 'id');
        if (res.error || !res.data || res.data.length === 0) return null;
        const ordenados = res.data.slice().sort(
          (a: any, b: any) => new Date(b.fecha || 0).getTime() - new Date(a.fecha || 0).getTime()
        );
        const mapped = ordenados.map((g: any) => ({
          id: g.id,
          fecha: g.fecha,
          categoria: g.categoria,
          concepto: g.concepto,
          monto: Number(g.monto) || 0,
          metodoPago: g.metodo_pago || 'Efectivo',
        }));
        void supabaseCache.setGastos(mapped);
        return mapped;
      } catch {
        return null;
      }
    })().finally(() => {
      this.inFlightGastosPromise = null;
    });
    return this.inFlightGastosPromise;
  }

  /**
   * Registra una entrada de inventario ejecutando las reglas de negocio (FIFO + Caja General)
   */
  public async registrarEntradaInventario(input: EntradaInventarioInput): Promise<EntradaInventarioResult> {
    return inventoryService.registrarEntrada(input);
  }
}

export const supabaseSync = new SupabaseSyncService();
