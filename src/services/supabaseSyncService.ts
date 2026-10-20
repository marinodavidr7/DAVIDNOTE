import { supabase, testSupabaseConnection, SupabaseConnectionStatus } from '../lib/supabaseClient';
import { store } from './storeService';
import { Cliente, CuentaCliente, IdentificadorCliente, Movimiento, Autorizado, DatosColmado, Usuario, RolUsuario, generarNumeroCuentaCliente } from '../types';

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

  public async getStatus(): Promise<SupabaseConnectionStatus> {
    const status = await testSupabaseConnection();
    this.lastCheckStatus = status;
    return status;
  }

  public getCachedStatus(): SupabaseConnectionStatus | null {
    return this.lastCheckStatus;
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
    if (this.isSyncing) {
      return { success: false, message: 'Ya hay una sincronización en progreso.' };
    }

    this.isSyncing = true;
    const detalles = {
      clientesSubidos: 0,
      movimientosSubidos: 0,
      autorizadosSubidos: 0,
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
            nombre: colmado.nombre || 'Colmado La Solución',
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
          .select('id, telefono, numero_cuenta')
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
              numero_cuenta: cli.numeroCuenta || null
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
            const { error: autErr } = await supabase
              .from('autorizados')
              .upsert(
                {
                  cliente_id: supabaseCliId,
                  nombre: aut.nombre,
                  parentesco: aut.parentesco || 'Autorizado',
                  telefono: aut.telefono || null,
                  bloqueado: aut.bloqueado || false
                },
                { onConflict: 'cliente_id,nombre' }
              );

            if (autErr) {
              detalles.errores.push(`Autorizado ${aut.nombre}: ${autErr.message}`);
            } else {
              detalles.autorizadosSubidos++;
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

        const { error: movErr } = await supabase
          .from('movimientos')
          .insert({
            cliente_id: supabaseCliId,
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

      const hasErrors = detalles.errores.length > 0;
      if (detalles.clientesSubidos > 0) {
        store.marcarBaseSincronizada();
      }
      return {
        success: !hasErrors || detalles.clientesSubidos > 0,
        message: hasErrors
          ? `Sincronización parcial: ${detalles.clientesSubidos} clientes, ${detalles.movimientosSubidos} movimientos. Hubo algunos avisos.`
          : `¡Sincronización completada! ${detalles.clientesSubidos} clientes y ${detalles.movimientosSubidos} movimientos cargados a Supabase.`,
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
    autorizados?: { nombre: string; parentesco: string; telefono?: string; bloqueado?: boolean }[]
  ): Promise<boolean> {
    try {
      if (!cliente.telefono) return false;
      const diasArray = (cliente.diasPago || '15,30')
        .split(',')
        .map((d: string) => parseInt(d.trim(), 10))
        .filter((d: number) => !isNaN(d));

      const cleanTel = cliente.telefono.replace(/[^0-9]/g, '');
      const filterConditions = [`telefono.eq.${cleanTel}`];
      if (cliente.numeroCuenta) {
        filterConditions.push(`numero_cuenta.eq.${cliente.numeroCuenta}`);
      }

      const { data: existing } = await supabase
        .from('clientes')
        .select('id')
        .or(filterConditions.join(','))
        .maybeSingle();

      let supabaseCliId: string | null = null;

      if (existing?.id) {
        supabaseCliId = existing.id;
        await supabase
          .from('clientes')
          .update({
            nombre: cliente.nombre,
            apodo: cliente.apodo || null,
            saldo: cliente.saldo || 0,
            limite: cliente.limite || 5000,
            dias_pago: diasArray.length > 0 ? diasArray : [15, 30],
            nfc_uid: cliente.nfcUid || null,
            codigo_qr: cliente.codigoQR || null,
            numero_cuenta: cliente.numeroCuenta || null
          })
          .eq('id', supabaseCliId);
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
            numero_cuenta: cliente.numeroCuenta || null
          })
          .select('id')
          .single();

        if (!error && inserted) {
          supabaseCliId = inserted.id;
        }
      }

      if (supabaseCliId) {
        await this.syncCuentasDeCliente(supabaseCliId, cliente);
        await this.syncIdentificadoresDeCliente(supabaseCliId, cliente);
      }

      if (supabaseCliId && autorizados && autorizados.length > 0) {
        for (const aut of autorizados) {
          if (aut.nombre && aut.nombre.trim()) {
            await supabase
              .from('autorizados')
              .upsert(
                {
                  cliente_id: supabaseCliId,
                  nombre: aut.nombre.trim(),
                  parentesco: aut.parentesco || 'Autorizado',
                  telefono: aut.telefono || null,
                  bloqueado: aut.bloqueado || false
                },
                { onConflict: 'cliente_id,nombre' }
              );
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
   * Guarda los datos del colmado en Supabase (tabla singleton id=1).
   */
  public async syncDatosColmadoToSupabase(datos: DatosColmado): Promise<boolean> {
    try {
      const { error } = await supabase
        .from('datos_colmado')
        .upsert(
          {
            id: 1,
            nombre: datos.nombre || 'Colmado La Solución',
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

      // 1. Insertar el movimiento
      await supabase
        .from('movimientos')
        .insert({
          cliente_id: existing.id,
          tipo: mov.tipo === 'Fiado' ? 'Fiado' : 'Abono',
          monto: mov.monto,
          fecha_hora: mov.fechaHora || new Date().toISOString(),
          observaciones: mov.observaciones || null,
          pagado: mov.pagado || false,
          monto_pagado: mov.montoPagado || 0,
          saldo_pendiente: mov.saldoPendiente !== undefined ? mov.saldoPendiente : mov.monto
        });

      // 2. Actualizar el saldo en Supabase si se provee o calcularlo
      const saldoFinal = nuevoSaldo !== undefined ? nuevoSaldo : (
        mov.tipo === 'Fiado' ? (existing.saldo || 0) + mov.monto : Math.max(0, (existing.saldo || 0) - mov.monto)
      );

      await supabase
        .from('clientes')
        .update({ saldo: saldoFinal })
        .eq('id', existing.id);

      return true;
    } catch (e) {
      console.warn('Error sincronizando movimiento a Supabase:', e);
      return false;
    }
  }

  /**
   * Descarga los datos remotos de Supabase e inicializa/actualiza la tienda local.
   */
  public async pullDataFromSupabase(): Promise<SyncResult> {
    try {
      // 1. Clientes
      const { data: dbClientes, error: cliErr } = await supabase
        .from('clientes')
        .select('*')
        .order('numero_cuenta', { ascending: true, nullsFirst: false });

      if (cliErr) {
        return { success: false, message: `Error al leer clientes: ${cliErr.message}` };
      }

      if (!dbClientes || dbClientes.length === 0) {
        // Si nunca se ha sincronizado, no borrar datos locales por si falta subirlos.
        if (!store.tieneBaseSincronizada() && store.getClientesRaw().length > 0) {
          return {
            success: false,
            message:
              'Supabase no tiene clientes. No se borraron los datos locales; sube los datos desde el modal de Supabase.'
          };
        }
        store.setRealDataFromSupabase([], [], [], []);
        return { success: true, message: 'No hay clientes aún en la base de datos de Supabase.' };
      }

      // 2. Movimientos
      const { data: dbMovimientos } = await supabase
        .from('movimientos')
        .select('*')
        .order('fecha_hora', { ascending: false });

      // 3. Autorizados
      const { data: dbAutorizados } = await supabase
        .from('autorizados')
        .select('*');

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
          nombre: dbDatosColmado.nombre || 'Colmado La Solución',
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

      // UUID to numeric ID mapping
      const uuidToNumId = new Map<string, number>();
      const mappedClientes: Cliente[] = dbClientes.map((c: any, index: number) => {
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
          nombre: c.nombre,
          apodo: c.apodo || undefined,
          telefono: c.telefono,
          pin: '1234',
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

      const mappedAutorizados: Autorizado[] = (dbAutorizados || []).map((a: any, index: number) => {
        const numClientId = uuidToNumId.get(a.cliente_id) || 1;
        return {
          id: index + 1,
          idCliente: numClientId,
          nombre: a.nombre,
          parentesco: a.parentesco || 'Autorizado',
          telefono: a.telefono || undefined,
          bloqueado: !!a.bloqueado
        };
      });

      const mappedMovimientos: Movimiento[] = (dbMovimientos || []).map((m: any, index: number) => {
        const numClientId = uuidToNumId.get(m.cliente_id) || 0;
        return {
          idMov: (dbMovimientos?.length || 0) - index,
          idCliente: numClientId,
          idAutorizado: null,
          tipo: m.tipo === 'Abono' ? 'Abono' : 'Fiado',
          monto: Number(m.monto),
          fechaHora: m.fecha_hora,
          observaciones: m.observaciones || '',
          pagado: !!m.pagado,
          montoPagado: Number(m.monto_pagado) || 0,
          saldoPendiente: Number(m.saldo_pendiente) || 0,
          nombreCliente: clientNameMap.get(numClientId) || 'Cliente'
        };
      });

      const mappedUsuarios: Usuario[] = (dbUsuarios || []).map((u: any, index: number) => ({
        id: index + 1,
        nombre: u.nombre,
        email: u.email,
        password: u.password_hash || '1234',
        rol: (u.rol || 'Cajero') as RolUsuario,
        activo: u.activo !== false,
        cargo: u.rol === 'Admin' ? 'Administrador' : u.rol === 'Supervisor' ? 'Supervisor' : 'Cajero',
        fechaCreacion: u.created_at,
        ultimoAcceso: u.ultimo_acceso
      }));

      store.setRealDataFromSupabase(
        mappedClientes,
        mappedAutorizados,
        mappedMovimientos,
        mappedUsuarios
      );
      store.marcarBaseSincronizada();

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
}

export const supabaseSync = new SupabaseSyncService();
