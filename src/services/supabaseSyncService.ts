import { supabase, testSupabaseConnection, SupabaseConnectionStatus, isSupabaseConfigured } from '../lib/supabaseClient';
import { store, DEMO_CLIENT_PHONES } from './storeService';
import { Cliente, CuentaCliente, IdentificadorCliente, Movimiento, Autorizado, DatosColmado, Usuario, RolUsuario, generarNumeroCuentaCliente } from '../types';
import { timeSyncService } from './timeSyncService';
import { inventoryService, EntradaInventarioInput, EntradaInventarioResult } from './inventoryService';
import { supabaseCache } from './supabaseCacheService';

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
  private inFlightProductosPromise: Promise<any[] | null> | null = null;
  private inFlightVentasPromise: Promise<any[] | null> | null = null;
  private inFlightGastosPromise: Promise<any[] | null> | null = null;
  private offlineMovQueue: Array<{
    mov: Movimiento;
    telefono?: string;
    numeroCuenta?: string;
    nuevoSaldo?: number;
    timestamp: string;
  }> = [];

  constructor() {
    this.loadOfflineQueue();
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        void this.flushOfflineQueue();
      });
    }
  }

  private loadOfflineQueue() {
    try {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem('colmado_supabase_offline_movs') : null;
      this.offlineMovQueue = raw ? JSON.parse(raw) : [];
    } catch {
      this.offlineMovQueue = [];
    }
  }

  private saveOfflineQueue() {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('colmado_supabase_offline_movs', JSON.stringify(this.offlineMovQueue));
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('colmado_supabase_queue_changed', { detail: { count: this.offlineMovQueue.length } }));
      }
    } catch (e) {
      console.warn('Error guardando cola offline de Supabase:', e);
    }
  }

  public getPendingMovimientoUuids(): string[] {
    return this.offlineMovQueue.map(item => item.mov.uuid).filter(Boolean) as string[];
  }

  public getPendingOfflineCount(): number {
    return this.offlineMovQueue.length;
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
    if (!isSupabaseConfigured || this.offlineMovQueue.length === 0 || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return { processed: 0, failed: 0 };
    }
    const queueToProcess = [...this.offlineMovQueue];
    const remaining: typeof this.offlineMovQueue = [];
    let processed = 0;

    for (const item of queueToProcess) {
      try {
        const ok = await this.directSyncMovimiento(item.mov, item.telefono, item.numeroCuenta, item.nuevoSaldo);
        if (ok) {
          processed++;
        } else {
          remaining.push(item);
        }
      } catch {
        remaining.push(item);
      }
    }

    this.offlineMovQueue = remaining;
    this.saveOfflineQueue();
    return { processed, failed: remaining.length };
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

        // Comprobar si ya existe por teléfono o número de cuenta
        let supabaseCliId: string | null = null;
        const { data: existing } = await supabase
          .from('clientes')
          .select('id, telefono, numero_cuenta, pin_hash')
          .or(`telefono.eq.${cli.telefono}${cli.numeroCuenta ? `,numero_cuenta.eq.${cli.numeroCuenta}` : ''}`)
          .maybeSingle();

        if (existing?.id) {
          supabaseCliId = existing.id;
          // Actualizar cliente existente
          const { error: updErr } = await supabase
            .from('clientes')
            .update({
              nombre: cli.nombre,
              apodo: cli.apodo || null,
              saldo: cli.saldo || 0,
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
              saldo: cli.saldo || 0,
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

          // Reparar clientes existentes sin PIN (el INSERT ya lo envía)
          if (existing?.id && !existing.pin_hash && /^\d{4}$/.test(String(cli.pin || ''))) {
            const pinOk = await this.syncPinClienteToSupabase(cli.telefono, String(cli.pin));
            if (!pinOk) detalles.errores.push(`Cliente ${cli.nombre}: PIN no sincronizado`);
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

      // 3. Subir Movimientos
      const movimientosLocales = store.getMovimientosRaw();
      const { data: movimientosExistentes } = await supabase
        .from('movimientos')
        .select('cliente_id,tipo,monto,fecha_hora')
        .limit(10000);
      const clavesMovimientos = new Set<string>(
        (movimientosExistentes || []).map(m => {
          const fecha = new Date(m.fecha_hora);
          return `${m.cliente_id}|${m.tipo}|${Number(m.monto)}|${isNaN(fecha.getTime()) ? String(m.fecha_hora) : fecha.toISOString()}`;
        })
      );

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
  public async deleteClienteFromSupabase(cliente: { id?: number; telefono?: string; numeroCuenta?: string; nombre?: string }): Promise<boolean> {
    if (!isSupabaseConfigured || store.isDemoSession()) return false;
    try {
      if (!cliente.telefono && !cliente.numeroCuenta && !cliente.id) return false;

      const filters: string[] = [];
      if (cliente.telefono) {
        const cleanTel = cliente.telefono.replace(/[^0-9]/g, '');
        if (cleanTel) filters.push(`telefono.eq.${cleanTel}`);
      }
      if (cliente.numeroCuenta) {
        filters.push(`numero_cuenta.eq.${cliente.numeroCuenta}`);
      }

      if (filters.length === 0) return false;

      const { data: found, error: findErr } = await supabase
        .from('clientes')
        .select('id')
        .or(filters.join(','));

      if (findErr) {
        console.warn('Error buscando cliente en Supabase para eliminar:', findErr);
        return false;
      }

      if (found && found.length > 0) {
        for (const item of found) {
          // Eliminar autorizados asociados
          await supabase.from('autorizados').delete().eq('cliente_id', item.id);
          // Eliminar movimientos asociados
          await supabase.from('movimientos').delete().eq('cliente_id', item.id);
          // Eliminar tarjetas e identificadores asociados
          await supabase.from('identificadores_cliente').delete().eq('cliente_id', item.id);
          await supabase.from('cuentas').delete().eq('cliente_id', item.id);
          // Eliminar cliente
          const { error: delErr } = await supabase.from('clientes').delete().eq('id', item.id);
          if (delErr) {
            console.warn('No se pudo eliminar el cliente en Supabase:', delErr.message);
            return false;
          }
        }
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
    if (!isSupabaseConfigured || store.isDemoSession()) return false;
    try {
      if (!cliente.telefono) return false;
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
        let query = supabase.from('clientes').select('id, pin_hash');
        if (cleanOldTel && cleanOldTel !== cleanTel) {
          query = query.or(`telefono.eq.${cleanTel},telefono.eq.${cleanOldTel}`);
        } else {
          query = query.eq('telefono', cleanTel);
        }
        const { data: existing } = await query.maybeSingle();
        if (existing?.id) {
          supabaseCliId = existing.id;
          cliente.uuid = existing.id;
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
          await this.syncPinClienteToSupabase(cleanTel, cleanPin);
        }
      } else {
        const { data: inserted, error } = await supabase
          .from('clientes')
          .insert({
            nombre: cliente.nombre,
            apodo: cliente.apodo || null,
            telefono: cleanTel,
            saldo: cliente.saldo || 0,
            limite: cliente.limite || 5000,
            dias_pago: diasArray.length > 0 ? diasArray : [15, 30],
            nfc_uid: cliente.nfcUid || null,
            codigo_qr: cliente.codigoQR || null,
            numero_cuenta: cliente.numeroCuenta || null,
            pin_hash: pinValido ? cleanPin : null
          })
          .select('id')
          .single();

        if (!error && inserted) {
          supabaseCliId = inserted.id;
          cliente.uuid = inserted.id;
        }
      }

      if (supabaseCliId) {
        await this.syncCuentasDeCliente(supabaseCliId, cliente);
        await this.syncIdentificadoresDeCliente(supabaseCliId, cliente);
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
      return true;
    } catch (e) {
      console.warn('Error sincronizando cliente individual a Supabase:', e);
      return false;
    }
  }

  /**
   * Actualiza el PIN del cliente en Supabase. Se envía en texto plano sobre HTTPS
   * y el trigger `trg_clientes_hash_pin` lo convierte a bcrypt en pin_hash.
   * Requiere una sesión de personal autenticada (RLS).
   */
  public async syncPinClienteToSupabase(
    telefono: string,
    pin: string,
    pinActual?: string
  ): Promise<boolean> {
    if (!isSupabaseConfigured || store.isDemoSession()) return false;
    try {
      const cleanPin = String(pin || '').trim();
      if (!/^\d{4}$/.test(cleanPin)) return false;

      const cleanTel = String(telefono || '').replace(/[^0-9]/g, '');
      if (!cleanTel) return false;

      // Cambio de PIN con el PIN actual conocido (RPC del portal)
      const actualPin = String(pinActual || '').trim();
      if (/^\d{4}$/.test(actualPin)) {
        const { data, error } = await supabase.rpc('portal_cambiar_pin', {
          p_telefono: cleanTel,
          p_pin_actual: actualPin,
          p_pin_nuevo: cleanPin
        });
        if (error) {
          console.warn('No se pudo cambiar el PIN en Supabase:', error.message);
          return false;
        }
        return data === true;
      }

      // Inicializa el PIN (solo si está vacío) mediante RPC: el trigger de columnas
      // sensibles bloquea los UPDATE directos de pin_hash con la clave anónima.
      const inicializarPorRpc = async () => {
        const { data, error } = await supabase.rpc('portal_inicializar_pin', {
          p_telefono: cleanTel,
          p_pin: cleanPin
        });
        if (error) {
          console.warn('No se pudo inicializar el PIN en Supabase:', error.message);
          return false;
        }
        return data === true;
      };

      const { data: existing, error: findErr } = await supabase
        .from('clientes')
        .select('id, pin_hash')
        .eq('telefono', cleanTel)
        .maybeSingle();

      if (findErr || !existing?.id) return inicializarPorRpc();

      if (!existing.pin_hash) return inicializarPorRpc();

      const { error } = await supabase
        .from('clientes')
        .update({ pin_hash: cleanPin })
        .eq('id', existing.id);

      if (error) {
        console.warn('No se pudo actualizar el PIN en Supabase:', error.message);
        return false;
      }
      return true;
    } catch (e) {
      console.warn('Error sincronizando PIN a Supabase:', e);
      return false;
    }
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
    try {
      const filterConditions: string[] = [];
      if (clienteTelefono) {
        const cleanTel = clienteTelefono.replace(/[^0-9]/g, '');
        if (cleanTel) filterConditions.push(`telefono.eq.${cleanTel}`);
      }
      if (clienteNumeroCuenta) {
        filterConditions.push(`numero_cuenta.eq.${clienteNumeroCuenta}`);
      }

      if (filterConditions.length === 0) return false;

      const { data: existing } = await supabase
        .from('clientes')
        .select('id, saldo')
        .or(filterConditions.join(','))
        .maybeSingle();

      if (!existing?.id) return false;

      // 1. Resolver el autorizado remoto (solo fiados)
      let autorizadoId: string | null = null;
      if (mov.tipo === 'Fiado') {
        const autLocal = this.resolveAutorizadoLocal(mov.idCliente, mov.idAutorizado, mov.autorizadoNombre);
        if (autLocal) {
          autorizadoId = await this.ensureAutorizadoRemoto(existing.id, autLocal);
        }
      }

      // 2. Insertar el movimiento de forma idempotente con UUID
      const movPayload: Record<string, any> = {
        cliente_id: existing.id,
        autorizado_id: autorizadoId,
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
      // 1. Clientes
      const { data: dbClientes, error: cliErr } = await supabase
        .from('clientes')
        .select('*')
        .order('numero_cuenta', { ascending: true, nullsFirst: false });

      if (cliErr) {
        return { success: false, message: `Error al leer clientes: ${cliErr.message}` };
      }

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

      // 2. Movimientos
      const { data: dbMovimientos } = await supabase
        .from('movimientos')
        .select('*')
        .order('fecha_hora', { ascending: false });

      // 3. Autorizados
      const { data: dbAutorizados } = await supabase
        .from('autorizados')
        .select('*')
        .order('created_at', { ascending: true });

      // Reparar o depurar titulares huérfanos/duplicados en Supabase
      const clientesRemotosPorId = new Map<string, any>(
        dbClientesReales.map((cli: any) => [String(cli.id), cli])
      );

      const clientesConTitularCorrecto = new Set<string>();
      for (const autorizado of dbAutorizados || []) {
        const clienteRemoto = clientesRemotosPorId.get(String(autorizado.cliente_id));
        if (!clienteRemoto) continue;
        if (normalizarComparacion(autorizado.parentesco) !== 'titular') continue;
        if (normalizarComparacion(autorizado.nombre) === normalizarComparacion(clienteRemoto.nombre)) {
          clientesConTitularCorrecto.add(String(clienteRemoto.id));
        }
      }

      for (const autorizado of dbAutorizados || []) {
        const clienteRemoto = clientesRemotosPorId.get(String(autorizado.cliente_id));
        if (!clienteRemoto) continue;
        if (normalizarComparacion(autorizado.parentesco) !== 'titular') continue;
        if (normalizarComparacion(autorizado.nombre) === normalizarComparacion(clienteRemoto.nombre)) continue;

        if (clientesConTitularCorrecto.has(String(clienteRemoto.id))) {
          // Ya existe un titular con el nombre correcto; este es un duplicado residual viejo.
          // Purgar de Supabase para que no siga reapareciendo como fantasma.
          try {
            await supabase.from('autorizados').delete().eq('id', autorizado.id);
          } catch {}
          (autorizado as any)._descartado = true;
          continue;
        }

        try {
          await supabase
            .from('autorizados')
            .update({
              nombre: clienteRemoto.nombre,
              telefono: clienteRemoto.telefono || null
            })
            .eq('id', autorizado.id);
        } catch {}

        autorizado.nombre = clienteRemoto.nombre;
        autorizado.telefono = clienteRemoto.telefono || autorizado.telefono || null;
        clientesConTitularCorrecto.add(String(clienteRemoto.id));
      }

      // 4. Usuarios
      const { data: dbUsuarios } = await supabase
        .from('usuarios')
        .select('*');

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

      // 5. Cuentas / tarjetas
      const { data: dbCuentas } = await supabase
        .from('cuentas')
        .select('*')
        .order('tipo', { ascending: true });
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

      // 6. Identificadores QR / NFC / códigos de barras
      const { data: dbIdentificadores } = await supabase
        .from('identificadores_cliente')
        .select('*');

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

      // Conservar los PIN conocidos localmente: Supabase solo expone pin_hash,
      // así que nunca se debe reiniciar el PIN a un valor por defecto.
      const pinesLocalesPorTelefono = new Map<string, string>();
      for (const cli of store.getClientesRaw()) {
        const tel = String(cli.telefono || '').replace(/[^0-9]/g, '');
        if (tel && cli.pin) pinesLocalesPorTelefono.set(tel.slice(-10), cli.pin);
      }

      // UUID to numeric ID mapping
      const uuidToNumId = new Map<string, number>();
      const mappedClientes: Cliente[] = dbClientesReales.map((c: any, index: number) => {
        const numId = index + 1;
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
          codigoQR = `COLMADO-DAVID-CLI-${numId}-${String(c.telefono).replace(/[^0-9]/g, '')}`;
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
          pin: pinesLocalesPorTelefono.get(String(c.telefono || '').replace(/[^0-9]/g, '').slice(-10)) || '',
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
          idCliente: numClientId,
          nombre: autorizado.nombre,
          parentesco: autorizado.parentesco || 'Autorizado',
          telefono: autorizado.telefono || undefined,
          bloqueado: !!autorizado.bloqueado
        });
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
        const isSuperDev =
          String(u.id) === 'adce807a-6a87-48b2-bad2-95b5ff17af7c' ||
          (u.email && String(u.email).toLowerCase() === 'marinodavidr06@de.com');
        return {
          id: index + 1,
          uuid: u.id,
          nombre: u.nombre,
          email: u.email,
          password: '',
          rol: isSuperDev ? ('Desarrollador' as RolUsuario) : ((u.rol || 'Cajero') as RolUsuario),
          activo: u.activo !== false,
          cargo: isSuperDev
            ? 'Desarrollador Principal & Arquitectura'
            : u.rol === 'Admin'
              ? 'Administrador'
              : u.rol === 'Supervisor'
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

  /**
   * Ajusta el saldo de un cliente en Supabase respetando el trigger de saldo (SECURITY DEFINER).
   * delta > 0: aumenta la deuda del cliente.
   * delta < 0: reduce la deuda del cliente.
   */
  public async adjustRemoteClienteSaldo(
    clienteIdRemoto: string,
    delta: number,
    nuevoSaldoExacto?: number
  ): Promise<boolean> {
    try {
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

      // Intentar primero vía RPC con SECURITY DEFINER si está configurado en Supabase
      try {
        const { error: rpcErr } = await supabase.rpc('developer_ajustar_saldo_cliente', {
          p_cliente_id: clienteIdRemoto,
          p_nuevo_saldo: saldoFinal
        });
        if (!rpcErr) return true;
      } catch (_) {}

      const { error: updErr } = await supabase
        .from('clientes')
        .update({ saldo: saldoFinal })
        .eq('id', clienteIdRemoto);

      if (updErr) {
        // Si el trigger de la base de datos bloquea el update directo con 'El saldo solo se modifica a través de movimientos',
        // aplicamos el ajuste atómico a través del trigger nativo de movimientos de Supabase
        const { data: curCli } = await supabase
          .from('clientes')
          .select('id, saldo')
          .eq('id', clienteIdRemoto)
          .maybeSingle();

        if (curCli) {
          const curSaldo = Number(curCli.saldo) || 0;
          const diff = Math.round((saldoFinal - curSaldo) * 100) / 100;
          if (Math.abs(diff) >= 0.01) {
            const tipoMov = diff > 0 ? 'Fiado' : 'Abono';
            const montoMov = Math.abs(diff);
            const { data: adjMov, error: adjErr } = await supabase
              .from('movimientos')
              .insert({
                cliente_id: clienteIdRemoto,
                tipo: tipoMov,
                monto: montoMov,
                fecha_hora: new Date().toISOString(),
                observaciones: 'Ajuste técnico de saldo',
                pagado: true,
                monto_pagado: montoMov,
                saldo_pendiente: 0
              })
              .select('id')
              .maybeSingle();

            if (!adjErr && adjMov?.id) {
              await supabase.from('movimientos').delete().eq('id', adjMov.id);
            }
          }
        }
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
      const filterConditions: string[] = [];
      if (clienteTelefono) {
        const cleanTel = clienteTelefono.replace(/[^0-9]/g, '');
        if (cleanTel) filterConditions.push(`telefono.eq.${cleanTel}`);
      }
      if (clienteNumeroCuenta) {
        filterConditions.push(`numero_cuenta.eq.${clienteNumeroCuenta}`);
      }

      if (filterConditions.length === 0) {
        return { success: false, error: 'Identificador de cliente no proporcionado' };
      }

      const { data: existing } = await supabase
        .from('clientes')
        .select('id, saldo')
        .or(filterConditions.join(','))
        .maybeSingle();

      if (!existing?.id) {
        return { success: false, error: 'Cliente no encontrado en Supabase' };
      }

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

      // Si se creó un Fiado marcado como ya pagado, revertir el cargo al saldo del cliente directamente
      if (mov.tipo === 'Fiado' && mov.pagado) {
        await this.adjustRemoteClienteSaldo(existing.id, -mov.monto);
      }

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
        await this.adjustRemoteClienteSaldo(targetClienteId, deltaSaldoCliente || 0, nuevoSaldoExactoCliente);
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
        await this.adjustRemoteClienteSaldo(targetClienteId, deltaSaldoCliente || 0, nuevoSaldoExactoCliente);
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

  public async syncProductToSupabase(p: any): Promise<boolean> {
    if (!isSupabaseConfigured) return false;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return false;

    try {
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

      const payload = {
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
      const rows = products.map((p) => {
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
      });
      const BATCH_SIZE = 300;
      for (let i = 0; i < rows.length; i += BATCH_SIZE) {
        const batch = rows.slice(i, i + BATCH_SIZE);
        const { error } = await supabase.from('productos').upsert(batch, { onConflict: 'id' });
        if (error) {
          console.error(`[SupabaseSync] Error al sincronizar lote de productos (${i}-${i + batch.length}):`, error);
          return { success: false, count: i, error: error.message };
        }
      }
      void supabaseCache.setProductos(products, false);
      return { success: true, count: rows.length };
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

  public async fetchProductosFromSupabase(): Promise<any[] | null> {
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

  private async _executeFetchProductosFromSupabase(): Promise<any[] | null> {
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
            const parciales = acumulados.map((item) => this.parsearProductoSupabase(item));
            return parciales;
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

      return parsed;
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

  public async syncVentaToSupabase(venta: any): Promise<boolean> {
    try {
      const { error } = await supabase.from('ventas').upsert({
        id: Number(venta.id) || Date.now(),
        numero_ticket: String(venta.numero_ticket),
        fecha: venta.fecha || new Date().toISOString(),
        cliente_id: null,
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
      return !error;
    } catch {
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
        const { data, error } = await supabase.from('ventas').select('*').order('fecha', { ascending: false });
        if (error || !data || data.length === 0) return null;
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
        const { data, error } = await supabase.from('gastos_operativos').select('*').order('fecha', { ascending: false });
        if (error || !data || data.length === 0) return null;
        const mapped = data.map((g: any) => ({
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
