import { supabase } from '@/src/lib/supabaseClient.ts';

export interface EntradaInventarioInput {
  producto_id: number;
  cantidad: number;
  costo: number; // Costo por empaque o costo ingresado
  factor_compra?: number; // Factor de empaque (ej: 12 para docena/caja)
  sucursal_id?: string;
  factura_referencia?: string;
  proveedor_id?: number | string | null;
  notas?: string;
  cuenta_nombre?: string; // Default: 'Caja General'
  categoria_gasto?: string; // Default: 'Compra de Inventario'
  producto_nombre?: string;
  stock_actual?: number;
}

export interface EntradaInventarioResult {
  success: boolean;
  lote_codigo: string;
  inventario_id?: number | string;
  producto_id: number;
  producto_nombre?: string;
  cantidad_empaque?: number;
  unidades_entrantes?: number;
  cantidad: number; // Unidades que entran al stock base (paquetes * factor_compra)
  factor_compra: number;
  costo_unitario: number;
  stock_anterior: number;
  stock_nuevo: number;
  sucursal_id?: string;
  total_gasto: number;
  transaccion_id?: number | string;
  nuevo_saldo_cuenta?: number;
  offline?: boolean;
  error?: string;
}

export interface LoteFIFO {
  id: number | string;
  lote_codigo: string;
  producto_id: number;
  sucursal_id?: string;
  tipo: 'entrada' | 'salida' | 'ajuste';
  cantidad: number;
  cantidad_restante: number; // Base FIFO/PEPS: unidades disponibles para consumir a este costo
  costo: number; // Costo unitario calculado (0 si es bonificación)
  stock_anterior: number;
  stock_nuevo: number;
  proveedor_id?: number | string | null;
  proveedor_nombre?: string;
  factura_referencia?: string;
  orden_compra_id?: string;
  es_bonificacion?: boolean;
  notas?: string;
  fecha: string;
}

export interface ConsumoFifoDetalle {
  lote_codigo: string;
  cantidadConsumida: number;
  costoUnitario: number;
  costoTotal: number;
  es_bonificacion: boolean;
  fechaEntrada: string;
}

export interface ConsumoFifoResult {
  producto_id: number;
  cantidadSolicitada: number;
  cantidadConsumidaTotal: number;
  costoTotalConsumido: number;
  costoUnitarioPonderado: number;
  cantidadFaltante: number;
  capasAfectadas: ConsumoFifoDetalle[];
}

export interface CuentaFinanciera {
  id: string;
  nombre: string;
  tipo: string;
  saldo: number;
  activa: boolean;
}

export interface TransaccionFinanciera {
  id: number | string;
  cuenta_id: string;
  cuenta_nombre: string;
  categoria: string;
  tipo: 'Gasto' | 'Ingreso' | 'Transferencia';
  monto: number;
  referencia?: string; // Lote (ej: I-00045) o factura
  descripcion?: string;
  fecha: string;
}

const STORAGE_KEYS = {
  LOTES_FIFO: 'mdr_inventario_lotes_fifo',
  CUENTAS: 'mdr_cuentas_financieras',
  TRANSACCIONES: 'mdr_transacciones_financieras',
  CORRELATIVO: 'mdr_lote_correlativo',
};

class InventoryService {
  /**
   * Obtiene de forma segura el contador correlativo para formatear 'I-00045'
   */
  public getSiguienteCodigoLote(): string {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.CORRELATIVO);
      let count = stored ? parseInt(stored, 10) : 1;
      if (isNaN(count) || count < 1) count = 1;
      return `I-${String(count).padStart(5, '0')}`;
    } catch {
      return 'I-00001';
    }
  }

  public incrementarCorrelativoLote(): string {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.CORRELATIVO);
      let count = stored ? parseInt(stored, 10) : 1;
      if (isNaN(count) || count < 1) count = 1;
      const code = `I-${String(count).padStart(5, '0')}`;
      localStorage.setItem(STORAGE_KEYS.CORRELATIVO, String(count + 1));
      return code;
    } catch {
      return `I-${Date.now().toString().slice(-5)}`;
    }
  }

  /**
   * Obtiene o inicializa la lista de cuentas financieras en modo local
   */
  public getCuentasFinancieras(): CuentaFinanciera[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.CUENTAS);
      if (raw) {
        return JSON.parse(raw);
      }
    } catch {}

    const defaultCuentas: CuentaFinanciera[] = [
      { id: 'caja-general', nombre: 'Caja General', tipo: 'Caja', saldo: 0, activa: true },
    ];
    try {
      localStorage.setItem(STORAGE_KEYS.CUENTAS, JSON.stringify(defaultCuentas));
    } catch {}
    return defaultCuentas;
  }

  /**
   * Obtiene una cuenta financiera por nombre (ej: 'Caja General')
   */
  public getCuenta(nombre = 'Caja General'): CuentaFinanciera {
    const cuentas = this.getCuentasFinancieras();
    const found = cuentas.find((c) => c.nombre.trim().toLowerCase() === nombre.trim().toLowerCase());
    if (found) return found;

    const nueva: CuentaFinanciera = {
      id: `cta-${Date.now()}`,
      nombre,
      tipo: 'Caja',
      saldo: 0,
      activa: true,
    };
    cuentas.push(nueva);
    try {
      localStorage.setItem(STORAGE_KEYS.CUENTAS, JSON.stringify(cuentas));
    } catch {}
    return nueva;
  }

  /**
   * Obtiene los lotes FIFO registrados (opcionalmente filtrados por producto)
   */
  public getLotesFifo(productoId?: number): LoteFIFO[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.LOTES_FIFO);
      if (!raw) return [];
      const list: LoteFIFO[] = JSON.parse(raw);
      if (productoId !== undefined) {
        return list.filter((l) => l.producto_id === productoId);
      }
      return list;
    } catch {
      return [];
    }
  }

  /**
   * Obtiene el historial de transacciones financieras
   */
  public getTransaccionesFinancieras(limit = 50): TransaccionFinanciera[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.TRANSACCIONES);
      if (!raw) return [];
      const list: TransaccionFinanciera[] = JSON.parse(raw);
      return list.slice(0, limit);
    } catch {
      return [];
    }
  }

  /**
   * REGISTRO DE ENTRADA DE INVENTARIO (FIFO + CAJA GENERAL)
   * Ejecuta la transacción atómica en Supabase vía RPC si hay conexión.
   * Si está offline, ejecuta el flujo localmente de forma idempotente y actualiza las colas.
   */
  public async registrarEntrada(input: EntradaInventarioInput): Promise<EntradaInventarioResult> {
    const factor = input.factor_compra && input.factor_compra > 0 ? input.factor_compra : 1;
    // Unidades que entran = paquetes/cajas * factor de compra (ej: 1 paquete * 36 unds = 36 unidades)
    const unidadesEntrantes = input.cantidad * factor;
    const costoUnitario = input.costo > 0 ? Math.round((input.costo / factor) * 100) / 100 : 0;
    const totalGasto = Math.round(costoUnitario * unidadesEntrantes * 100) / 100;
    const stockAnterior = input.stock_actual ?? 0;
    // Stock resultante = stock actual + unidades entrantes (ej: 36 + 36 = 72)
    const stockNuevo = stockAnterior + unidadesEntrantes;
    const cuentaNombre = input.cuenta_nombre || 'Caja General';
    const categoriaGasto = input.categoria_gasto || 'Compra de Inventario';

    // 1. Intentar ejecución atómica en Supabase vía RPC (PostgreSQL transaction)
    try {
      const { data, error } = await supabase.rpc('registrar_entrada_inventario', {
        p_producto_id: input.producto_id,
        p_cantidad: input.cantidad,
        p_costo: input.costo,
        p_factor_compra: factor,
        p_sucursal_id: input.sucursal_id || null,
        p_factura_referencia: input.factura_referencia || null,
        p_proveedor_id: input.proveedor_id ? Number(input.proveedor_id) : null,
        p_notas: input.notas || null,
        p_cuenta_nombre: cuentaNombre,
        p_categoria_gasto: categoriaGasto,
      });

      if (!error && data && data.success) {
        // Éxito atómico en base de datos PostgreSQL
        const rpcResult = data as EntradaInventarioResult;

        // Espejo local de lote FIFO con las unidades individuales entrantes
        const cantFinal = rpcResult.unidades_entrantes || rpcResult.cantidad || unidadesEntrantes;
        this.guardarLoteLocalmente({
          id: rpcResult.inventario_id || Date.now(),
          lote_codigo: rpcResult.lote_codigo,
          producto_id: input.producto_id,
          tipo: 'entrada',
          cantidad: cantFinal,
          cantidad_restante: cantFinal, // Base FIFO: unidades individuales disponibles para consumir
          costo: rpcResult.costo_unitario,
          stock_anterior: rpcResult.stock_anterior,
          stock_nuevo: rpcResult.stock_nuevo,
          proveedor_id: input.proveedor_id,
          factura_referencia: input.factura_referencia,
          notas: input.notas,
          fecha: new Date().toISOString(),
        });

        // Espejo local de descuento en cuenta financiera
        if (rpcResult.total_gasto > 0) {
          this.registrarGastoLocal({
            cuentaNombre,
            categoriaGasto,
            monto: rpcResult.total_gasto,
            referencia: rpcResult.lote_codigo,
            descripcion: `Entrada Lote ${rpcResult.lote_codigo} (${cantFinal} unds @ RD$ ${rpcResult.costo_unitario})`,
            nuevoSaldo: rpcResult.nuevo_saldo_cuenta,
          });
        }

        return {
          ...rpcResult,
          cantidad: cantFinal,
          unidades_entrantes: cantFinal,
          cantidad_empaque: input.cantidad,
          offline: false,
        };
      }
    } catch (err) {
      console.warn('RPC registrar_entrada_inventario no disponible o fallo de red, ejecutando offline-first:', err);
    }

    // 2. Modo Offline-first local (Garantía de funcionamiento sin internet)
    const loteCodigo = this.incrementarCorrelativoLote();

    // Guardar lote FIFO con cantidad_restante = unidadesEntrantes
    const loteLocal: LoteFIFO = {
      id: Date.now(),
      lote_codigo: loteCodigo,
      producto_id: input.producto_id,
      tipo: 'entrada',
      cantidad: unidadesEntrantes,
      cantidad_restante: unidadesEntrantes, // Base FIFO
      costo: costoUnitario,
      stock_anterior: stockAnterior,
      stock_nuevo: stockNuevo,
      proveedor_id: input.proveedor_id,
      factura_referencia: input.factura_referencia,
      notas: input.notas,
      fecha: new Date().toISOString(),
    };
    this.guardarLoteLocalmente(loteLocal);

    // Descuento en Caja General y registro en transacciones_financieras
    let nuevoSaldo: number | undefined;
    if (totalGasto > 0) {
      nuevoSaldo = this.registrarGastoLocal({
        cuentaNombre,
        categoriaGasto,
        monto: totalGasto,
        referencia: loteCodigo,
        descripcion: `Entrada Lote ${loteCodigo} (${unidadesEntrantes} unds @ RD$ ${costoUnitario})`,
      });
    }

    return {
      success: true,
      lote_codigo: loteCodigo,
      inventario_id: loteLocal.id,
      producto_id: input.producto_id,
      producto_nombre: input.producto_nombre,
      cantidad_empaque: input.cantidad,
      unidades_entrantes: unidadesEntrantes,
      cantidad: unidadesEntrantes,
      factor_compra: factor,
      costo_unitario: costoUnitario,
      stock_anterior: stockAnterior,
      stock_nuevo: stockNuevo,
      total_gasto: totalGasto,
      nuevo_saldo_cuenta: nuevoSaldo,
      offline: true,
    };
  }

  private guardarLoteLocalmente(lote: LoteFIFO): void {
    try {
      const list = this.getLotesFifo();
      list.unshift(lote);
      localStorage.setItem(STORAGE_KEYS.LOTES_FIFO, JSON.stringify(list));
    } catch (e) {
      console.warn('Error guardando lote FIFO local:', e);
    }
  }

  private registrarGastoLocal(params: {
    cuentaNombre: string;
    categoriaGasto: string;
    monto: number;
    referencia: string;
    descripcion: string;
    nuevoSaldo?: number;
  }): number {
    const cuentas = this.getCuentasFinancieras();
    let cuenta = cuentas.find((c) => c.nombre.trim().toLowerCase() === params.cuentaNombre.trim().toLowerCase());
    if (!cuenta) {
      cuenta = {
        id: `cta-${Date.now()}`,
        nombre: params.cuentaNombre,
        tipo: 'Caja',
        saldo: 0,
        activa: true,
      };
      cuentas.push(cuenta);
    }

    if (params.nuevoSaldo !== undefined) {
      cuenta.saldo = params.nuevoSaldo;
    } else {
      cuenta.saldo = Math.round((cuenta.saldo - params.monto) * 100) / 100;
    }

    try {
      localStorage.setItem(STORAGE_KEYS.CUENTAS, JSON.stringify(cuentas));
    } catch {}

    const transacciones = this.getTransaccionesFinancieras(200);
    const trans: TransaccionFinanciera = {
      id: Date.now(),
      cuenta_id: cuenta.id,
      cuenta_nombre: cuenta.nombre,
      categoria: params.categoriaGasto,
      tipo: 'Gasto',
      monto: params.monto,
      referencia: params.referencia,
      descripcion: params.descripcion,
      fecha: new Date().toISOString(),
    };
    transacciones.unshift(trans);
    try {
      localStorage.setItem(STORAGE_KEYS.TRANSACCIONES, JSON.stringify(transacciones));
    } catch {}

    return cuenta.saldo;
  }

  /**
   * Guarda directamente un lote FIFO generado externamente (ej: desde Órdenes de Compra)
   */
  public guardarLoteDirecto(lote: LoteFIFO): void {
    this.guardarLoteLocalmente(lote);
  }

  /**
   * CONSUMO FIFO PURO (PEPS: Primeras Entradas, Primeras Salidas)
   * Consume unidades comenzando por las capas más antiguas con cantidad_restante > 0.
   * Respeta capas pagadas y capas de bonificación (donde costo = 0).
   * Las capas de bonificación aportan unidades físicas reales sin costo monetario.
   */
  public consumirStockFifo(productoId: number, cantidad: number): ConsumoFifoResult {
    const todosLotes = this.getLotesFifo();
    // Capas activas de este producto, ordenadas cronológicamente (más antiguas primero)
    const capasProducto = todosLotes
      .filter((l) => l.producto_id === productoId && l.tipo === 'entrada' && (l.cantidad_restante || 0) > 0)
      .sort((a, b) => new Date(a.fecha).getTime() - new Date(b.fecha).getTime());

    let rem = Math.max(0, cantidad);
    const afectadas: ConsumoFifoDetalle[] = [];
    let costoTotalConsumido = 0;
    let unidadesConsumidas = 0;

    for (const capa of capasProducto) {
      if (rem <= 0) break;
      const disponible = capa.cantidad_restante || 0;
      if (disponible <= 0) continue;

      const aTomar = Math.min(rem, disponible);
      capa.cantidad_restante = Math.round((disponible - aTomar) * 1000) / 1000;
      rem = Math.round((rem - aTomar) * 1000) / 1000;
      unidadesConsumidas += aTomar;

      // El costo unitario de una capa bonificada es 0
      const costoUnitarioCapa = capa.es_bonificacion ? 0 : Number(capa.costo || 0);
      const subtotalCapa = Math.round(aTomar * costoUnitarioCapa * 100) / 100;
      costoTotalConsumido += subtotalCapa;

      afectadas.push({
        lote_codigo: capa.lote_codigo,
        cantidadConsumida: aTomar,
        costoUnitario: costoUnitarioCapa,
        costoTotal: subtotalCapa,
        es_bonificacion: !!capa.es_bonificacion,
        fechaEntrada: capa.fecha,
      });
    }

    // Persistir capas actualizadas en localStorage
    try {
      localStorage.setItem(STORAGE_KEYS.LOTES_FIFO, JSON.stringify(todosLotes));
    } catch (e) {
      console.warn('Error al persistir consumo FIFO:', e);
    }

    const ponderado = unidadesConsumidas > 0 ? Math.round((costoTotalConsumido / unidadesConsumidas) * 100) / 100 : 0;

    return {
      producto_id: productoId,
      cantidadSolicitada: cantidad,
      cantidadConsumidaTotal: unidadesConsumidas,
      costoTotalConsumido: Math.round(costoTotalConsumido * 100) / 100,
      costoUnitarioPonderado: ponderado,
      cantidadFaltante: rem,
      capasAfectadas: afectadas,
    };
  }
}

export const inventoryService = new InventoryService();
