import { ErpProducto, ErpProveedor } from '../components/pos/ProductFormModal';
import { inventoryService, LoteFIFO } from './inventoryService';
import { store } from './storeService';

export type EstadoOrdenCompra = 'Borrador' | 'Confirmada' | 'Registrada en Inventario';

export type TipoLineaOrden = 'compra' | 'bonificacion';

export interface LineaOrdenCompra {
  id: string;
  producto_id: number;
  producto_nombre: string;
  codigo_barras?: string;
  unidad_medida?: string;
  tipo: TipoLineaOrden; // 'compra' = Pagada, 'bonificacion' = Regalo/Gratis
  cantidad: number; // Unidades físicas reales recibidas (cuenta en stock para ambos tipos)
  costo_unitario: number; // 0.00 obligatorio si es bonificación
  itbis_pct: number; // Por defecto 18%, permitir 0% (exento)
  subtotal: number; // 0 si es bonificación
  itbis_monto: number; // 0 si es bonificación
  total: number; // 0 si es bonificación
  notas?: string;
}

export interface OrdenCompra {
  id: string; // ej: OC-0001
  correlativo: number;
  fecha: string; // YYYY-MM-DD
  proveedor_id: number | string;
  proveedor_nombre: string;
  proveedor_rnc?: string;
  proveedor_telefono?: string;
  factura_referencia?: string; // ej: B01-00000045
  estado: EstadoOrdenCompra;
  lineas: LineaOrdenCompra[];
  // Resumen Financiero (solo compras pagadas)
  subtotal: number;
  total_itbis: number;
  total_general: number;
  // Resumen Físico (unidades reales que ingresarán a inventario)
  unidades_pagadas: number;
  unidades_bonificadas: number;
  unidades_totales: number;
  // Bloqueo y auditoría de registro en inventario
  registrada_en_inventario: boolean;
  fecha_registro_inventario?: string;
  usuario_registro?: string;
  cuenta_pago?: string;
  notas?: string;
  creado_el: string;
  actualizado_el: string;
}

export interface ProveedorPrecioItem {
  proveedor_id: string | number;
  proveedor_nombre: string;
  ultimo_costo: number;
  fecha: string;
  referencia?: string;
}

export interface ComparativaPreciosProducto {
  producto_id: number;
  producto_nombre: string;
  ultimo_costo: number;
  costo_promedio: number; // Excluye bonificaciones de costo 0 para no distorsionar
  costo_minimo: number; // Menor costo pagado real (> 0)
  costo_maximo: number;
  total_entradas_pagadas: number;
  total_bonificaciones_recibidas: number;
  precios_por_proveedor: ProveedorPrecioItem[];
}

const STORAGE_KEYS = {
  ORDENES: 'colmapp_ordenes_compra_v1',
  CORRELATIVO: 'colmapp_correlativo_oc',
};

class PurchaseOrderService {
  /**
   * Obtiene la lista completa de órdenes de compra
   */
  public getOrdenes(): OrdenCompra[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.ORDENES);
      if (!raw) return [];
      const parsed: OrdenCompra[] = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      console.warn('Error leyendo órdenes de compra:', e);
      return [];
    }
  }

  /**
   * Obtiene una orden por su identificador único (ej: OC-0001)
   */
  public getOrdenById(id: string): OrdenCompra | null {
    const ordenes = this.getOrdenes();
    return ordenes.find((o) => o.id === id) || null;
  }

  /**
   * Genera el siguiente correlativo para formato OC-0001
   */
  public getSiguienteCodigoOrden(): { codigo: string; correlativo: number } {
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.CORRELATIVO);
      let count = stored ? parseInt(stored, 10) : 1;
      if (isNaN(count) || count < 1) count = 1;

      // Asegurar que no colisione con órdenes existentes
      const ordenes = this.getOrdenes();
      const maxExistente = ordenes.reduce((max, o) => Math.max(max, o.correlativo || 0), 0);
      if (maxExistente >= count) {
        count = maxExistente + 1;
      }

      return {
        codigo: `OC-${String(count).padStart(4, '0')}`,
        correlativo: count,
      };
    } catch {
      return {
        codigo: `OC-0001`,
        correlativo: 1,
      };
    }
  }

  private incrementarCorrelativo(count: number): void {
    try {
      localStorage.setItem(STORAGE_KEYS.CORRELATIVO, String(count + 1));
    } catch {}
  }

  /**
   * Calcula con rigor los importes de una línea individual
   * Si es bonificación: costo = 0, subtotal = 0, itbis = 0, total = 0
   */
  public calcularTotalesLinea(linea: Partial<LineaOrdenCompra>): {
    subtotal: number;
    itbis_monto: number;
    total: number;
  } {
    const qty = Math.max(0, Number(linea.cantidad) || 0);
    const esBoni = linea.tipo === 'bonificacion';

    if (esBoni) {
      return {
        subtotal: 0,
        itbis_monto: 0,
        total: 0,
      };
    }

    const costo = Math.max(0, Number(linea.costo_unitario) || 0);
    const itbisPct = Number(linea.itbis_pct ?? 18);

    const subtotal = Math.round(qty * costo * 100) / 100;
    const itbis_monto = itbisPct > 0 ? Math.round(subtotal * (itbisPct / 100) * 100) / 100 : 0;
    const total = Math.round((subtotal + itbis_monto) * 100) / 100;

    return { subtotal, itbis_monto, total };
  }

  /**
   * Recalcula los totales de una orden completa
   */
  public normalizarOrden(orden: OrdenCompra): OrdenCompra {
    let subtotalGen = 0;
    let totalItbisGen = 0;
    let totalGeneralGen = 0;
    let unidadesPagadas = 0;
    let unidadesBonificadas = 0;

    const lineasNormalizadas = orden.lineas.map((l) => {
      const esBoni = l.tipo === 'bonificacion';
      const cantidad = Math.max(0, Number(l.cantidad) || 0);
      const costo_unitario = esBoni ? 0 : Math.max(0, Number(l.costo_unitario) || 0);
      const itbis_pct = esBoni ? 0 : Number(l.itbis_pct ?? 18);

      const { subtotal, itbis_monto, total } = this.calcularTotalesLinea({
        tipo: l.tipo,
        cantidad,
        costo_unitario,
        itbis_pct,
      });

      if (esBoni) {
        unidadesBonificadas += cantidad;
      } else {
        unidadesPagadas += cantidad;
        subtotalGen += subtotal;
        totalItbisGen += itbis_monto;
        totalGeneralGen += total;
      }

      return {
        ...l,
        cantidad,
        costo_unitario,
        itbis_pct,
        subtotal,
        itbis_monto,
        total,
      };
    });

    return {
      ...orden,
      lineas: lineasNormalizadas,
      subtotal: Math.round(subtotalGen * 100) / 100,
      total_itbis: Math.round(totalItbisGen * 100) / 100,
      total_general: Math.round(totalGeneralGen * 100) / 100,
      unidades_pagadas: unidadesPagadas,
      unidades_bonificadas: unidadesBonificadas,
      unidades_totales: unidadesPagadas + unidadesBonificadas,
      actualizado_el: new Date().toISOString(),
    };
  }

  /**
   * Crea una nueva estructura de orden en estado Borrador
   */
  public crearNuevaOrden(proveedorId?: number | string, proveedores: ErpProveedor[] = []): OrdenCompra {
    const { codigo, correlativo } = this.getSiguienteCodigoOrden();
    const hoy = new Date().toISOString().slice(0, 10);

    let provNombre = '';
    let provRnc = '';
    let provTel = '';
    if (proveedorId !== undefined && proveedorId !== null) {
      const match = proveedores.find((p) => String(p.id) === String(proveedorId));
      if (match) {
        provNombre = match.nombre;
        provRnc = match.rnc || '';
        provTel = match.telefono || '';
      }
    }

    const nueva: OrdenCompra = {
      id: codigo,
      correlativo,
      fecha: hoy,
      proveedor_id: proveedorId ?? '',
      proveedor_nombre: provNombre,
      proveedor_rnc: provRnc,
      proveedor_telefono: provTel,
      factura_referencia: '',
      estado: 'Borrador',
      lineas: [],
      subtotal: 0,
      total_itbis: 0,
      total_general: 0,
      unidades_pagadas: 0,
      unidades_bonificadas: 0,
      unidades_totales: 0,
      registrada_en_inventario: false,
      creado_el: new Date().toISOString(),
      actualizado_el: new Date().toISOString(),
    };

    return nueva;
  }

  /**
   * Guarda o actualiza una orden.
   * Si la orden ya está registrada en inventario, se bloquea para evitar ediciones posteriores.
   */
  public guardarOrden(ordenInput: OrdenCompra): OrdenCompra {
    const ordenes = this.getOrdenes();
    const existenteIndex = ordenes.findIndex((o) => o.id === ordenInput.id);

    if (existenteIndex >= 0) {
      const existente = ordenes[existenteIndex];
      // REQUERIMIENTO: Bloqueo estricto tras registrar en inventario
      if (existente.registrada_en_inventario || existente.estado === 'Registrada en Inventario') {
        throw new Error('Esta orden de compra ya fue registrada en inventario y se encuentra bloqueada en modo solo lectura.');
      }
    }

    const ordenFinal = this.normalizarOrden(ordenInput);

    if (existenteIndex >= 0) {
      ordenes[existenteIndex] = ordenFinal;
    } else {
      ordenes.unshift(ordenFinal);
      this.incrementarCorrelativo(ordenFinal.correlativo);
    }

    try {
      localStorage.setItem(STORAGE_KEYS.ORDENES, JSON.stringify(ordenes));
    } catch (e) {
      console.warn('Error guardando orden en localStorage:', e);
    }

    return ordenFinal;
  }

  /**
   * Cambia el estado de una orden a 'Confirmada'
   */
  public confirmarOrden(id: string): OrdenCompra {
    const orden = this.getOrdenById(id);
    if (!orden) throw new Error(`Orden ${id} no encontrada`);
    if (orden.registrada_en_inventario) {
      throw new Error('La orden ya está registrada en inventario.');
    }
    if (orden.lineas.length === 0) {
      throw new Error('No puedes confirmar una orden sin líneas de productos.');
    }

    orden.estado = 'Confirmada';
    return this.guardarOrden(orden);
  }

  /**
   * Regresa la orden al estado 'Borrador' para permitir correcciones (solo si no fue registrada)
   */
  public revertirABorrador(id: string): OrdenCompra {
    const orden = this.getOrdenById(id);
    if (!orden) throw new Error(`Orden ${id} no encontrada`);
    if (orden.registrada_en_inventario) {
      throw new Error('No es posible modificar una orden que ya ingresó al inventario físico.');
    }

    orden.estado = 'Borrador';
    return this.guardarOrden(orden);
  }

  /**
   * Elimina una orden (solo permitido si está en estado Borrador)
   */
  public eliminarOrden(id: string): boolean {
    const ordenes = this.getOrdenes();
    const target = ordenes.find((o) => o.id === id);
    if (!target) return false;
    if (target.estado !== 'Borrador') {
      throw new Error('Solo se pueden eliminar órdenes en estado Borrador.');
    }

    const filtradas = ordenes.filter((o) => o.id !== id);
    try {
      localStorage.setItem(STORAGE_KEYS.ORDENES, JSON.stringify(filtradas));
      return true;
    } catch {
      return false;
    }
  }

  /**
   * ══════════════════════════════════════════════════════════════════════════
   * REGISTRAR EN INVENTARIO (FIFO + KARDEX + ACTUALIZACIÓN DE STOCK FÍSICO)
   * ══════════════════════════════════════════════════════════════════════════
   * Requerimientos críticos cumplidos:
   * 1. Solo habilitado si la orden está Confirmada y no registrada previamente.
   * 2. Crear capas FIFO por cada línea, incluidas las bonificaciones (costo = 0, es_bonificacion = true).
   * 3. Actualizar stock físico sumando TODAS las cantidades (pagadas + bonificadas).
   * 4. Registrar movimientos de kardex diferenciando bonificaciones.
   * 5. Bloquear la orden a solo lectura permanentemente.
   */
  public registrarEnInventario(
    ordenId: string,
    usuario?: string,
    cuentaPago = 'Caja General'
  ): {
    success: boolean;
    orden: OrdenCompra;
    capasFifoCreadas: LoteFIFO[];
    error?: string;
  } {
    const orden = this.getOrdenById(ordenId);
    if (!orden) {
      return { success: false, orden: null as any, capasFifoCreadas: [], error: 'Orden no encontrada' };
    }

    // Validación 1: Debe estar Confirmada
    if (orden.estado !== 'Confirmada') {
      return {
        success: false,
        orden,
        capasFifoCreadas: [],
        error: `La orden debe estar en estado 'Confirmada' para poder registrarse (Estado actual: ${orden.estado}).`,
      };
    }

    // Validación 2: Idempotencia estricta (no registrar dos veces)
    if (orden.registrada_en_inventario) {
      return {
        success: false,
        orden,
        capasFifoCreadas: [],
        error: 'Esta orden de compra ya fue registrada en inventario anteriormente.',
      };
    }

    if (!orden.lineas || orden.lineas.length === 0) {
      return {
        success: false,
        orden,
        capasFifoCreadas: [],
        error: 'La orden no tiene productos para ingresar a inventario.',
      };
    }

    const capasCreadas: LoteFIFO[] = [];
    const fechaRegistro = new Date().toISOString();
    const usuarioActivo = usuario || store.getActiveAdminUser().nombre;

    // Iterar cada línea del detalle de la orden de compra
    for (const linea of orden.lineas) {
      const cantidadUnidades = Math.max(0, Number(linea.cantidad) || 0);
      if (cantidadUnidades <= 0) continue;

      const esBoni = linea.tipo === 'bonificacion';
      // Costo unitario real: 0 si es bonificación, o el costo acordado si es compra pagada
      const costoUnitarioCapa = esBoni ? 0 : Math.max(0, Number(linea.costo_unitario) || 0);

      // Obtener producto maestro para registrar stock previo
      const prod = store.getProductoById(linea.producto_id);
      const stockAnterior = prod ? Number(prod.stock || 0) : 0;
      // b) Actualizar stock físico sumando TODAS las cantidades (incluidas bonificaciones)
      const stockNuevo = stockAnterior + cantidadUnidades;

      // a) Crear capa FIFO con correlativo único
      const loteCodigo = inventoryService.incrementarCorrelativoLote();
      const nuevaCapa: LoteFIFO = {
        id: Date.now() + Math.floor(Math.random() * 1000),
        lote_codigo: loteCodigo,
        producto_id: linea.producto_id,
        tipo: 'entrada',
        cantidad: cantidadUnidades,
        cantidad_restante: cantidadUnidades, // Base FIFO: unidades disponibles para consumir
        costo: costoUnitarioCapa, // Cero si es bonificación
        stock_anterior: stockAnterior,
        stock_nuevo: stockNuevo,
        proveedor_id: orden.proveedor_id,
        proveedor_nombre: orden.proveedor_nombre,
        factura_referencia: orden.factura_referencia || orden.id,
        orden_compra_id: orden.id,
        es_bonificacion: esBoni,
        notas: esBoni
          ? `[BONIFICACIÓN] Regalo de proveedor en ${orden.id}`
          : `[COMPRA] Factura ${orden.factura_referencia || orden.id} - ${orden.proveedor_nombre}`,
        fecha: fechaRegistro,
      };

      inventoryService.guardarLoteDirecto(nuevaCapa);
      capasCreadas.push(nuevaCapa);

      // c) Registrar movimiento en kardex y actualizar maestro de producto
      store.registrarMovimientoInventario({
        productoId: linea.producto_id,
        cantidad: cantidadUnidades,
        tipo: 'entrada',
        costoUnitario: esBoni ? undefined : costoUnitarioCapa, // Si es bonificación, no alterar el costo de reposición maestro
        modoPresentacion: false, // Ya está expresado en unidades físicas reales
        proveedor: orden.proveedor_nombre,
        facturaReferencia: orden.factura_referencia || orden.id,
        notas: esBoni
          ? `Entrada por Bonificación/Regalo de proveedor (Costo RD$ 0.00) vía ${orden.id}`
          : `Entrada por Compra según ${orden.id} (Factura: ${orden.factura_referencia || 'S/N'})`,
        usuario: usuarioActivo,
      });
    }

    // Registrar egreso financiero si hubo monto monetario pagado (> 0)
    if (orden.total_general > 0) {
      try {
        const cuentas = inventoryService.getCuentasFinancieras();
        let cuenta = cuentas.find((c) => c.nombre.trim().toLowerCase() === cuentaPago.trim().toLowerCase());
        if (!cuenta) {
          cuenta = inventoryService.getCuenta(cuentaPago);
        }
        cuenta.saldo = Math.round((cuenta.saldo - orden.total_general) * 100) / 100;
        localStorage.setItem('mdr_cuentas_financieras', JSON.stringify(cuentas));

        const transacciones = inventoryService.getTransaccionesFinancieras(200);
        transacciones.unshift({
          id: Date.now(),
          cuenta_id: cuenta.id,
          cuenta_nombre: cuenta.nombre,
          categoria: 'Compra de Inventario',
          tipo: 'Gasto',
          monto: orden.total_general,
          referencia: orden.id,
          descripcion: `Pago Orden de Compra ${orden.id} (${orden.proveedor_nombre}) - Fact: ${orden.factura_referencia || 'S/N'}`,
          fecha: fechaRegistro,
        });
        localStorage.setItem('mdr_transacciones_financieras', JSON.stringify(transacciones));
      } catch (e) {
        console.warn('Error registrando transacción financiera:', e);
      }
    }

    // d) Bloquear la orden a Solo Lectura
    orden.estado = 'Registrada en Inventario';
    orden.registrada_en_inventario = true;
    orden.fecha_registro_inventario = fechaRegistro;
    orden.usuario_registro = usuarioActivo;
    orden.cuenta_pago = cuentaPago;
    orden.actualizado_el = fechaRegistro;

    const ordenes = this.getOrdenes();
    const idx = ordenes.findIndex((o) => o.id === orden.id);
    if (idx >= 0) {
      ordenes[idx] = orden;
      try {
        localStorage.setItem(STORAGE_KEYS.ORDENES, JSON.stringify(ordenes));
      } catch {}
    }

    // Notificar al sistema para refrescar catálogos y paneles POS
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('colmapp_pos_stock_updated', {
          detail: { ordenId: orden.id, unidadesTotales: orden.unidades_totales },
        })
      );
    }

    return {
      success: true,
      orden,
      capasFifoCreadas: capasCreadas,
    };
  }

  /**
   * ══════════════════════════════════════════════════════════════════════════
   * COMPARACIÓN DE PRECIOS HISTÓRICA POR PRODUCTO
   * ══════════════════════════════════════════════════════════════════════════
   * Requerimiento:
   * - Mostrar último costo, costo promedio histórico y comparativa por proveedor.
   * - Las líneas de bonificación (costo 0) NO deben distorsionar el cálculo
   *   del costo promedio ni las alertas de sobreprecio.
   */
  public obtenerComparativaPrecios(productoId: number, products: ErpProducto[] = []): ComparativaPreciosProducto {
    const prod = products.find((p) => p.id === productoId) || store.getProductoById(productoId);
    const prodNombre = prod?.nombre || `Producto #${productoId}`;

    let movimientos: any[] = [];
    try {
      const raw = localStorage.getItem('mdr_stock_movements_tsx');
      if (raw) movimientos = JSON.parse(raw);
    } catch {}

    const lotesFifo = inventoryService.getLotesFifo(productoId);

    // Filtrar entradas reales de este producto
    const entradasProd = movimientos.filter(
      (m) => Number(m.producto_id) === Number(productoId) && (m.tipo === 'entrada' || m.tipo === 'compra')
    );

    // Contar bonificaciones recibidas
    let totalBonificaciones = 0;
    entradasProd.forEach((m) => {
      if (m.notas?.includes('[BONIFICACIÓN]') || m.costo_unitario === 0) {
        totalBonificaciones += Number(m.cantidad || 0);
      }
    });

    // CRÍTICO: Filtrar compras pagadas con costo real (> 0) para promedio y mínimo
    const comprasPagadas = entradasProd.filter((m) => {
      const c = Number(m.costo_unitario || 0);
      const esBoni = m.notas?.includes('[BONIFICACIÓN]');
      return c > 0 && !esBoni;
    });

    let costoPromedio = 0;
    let costoMinimo = 0;
    let costoMaximo = 0;
    let ultimoCosto = prod?.costo ? Number(prod.costo) : 0;

    if (comprasPagadas.length > 0) {
      let sumaPonderada = 0;
      let totalUnidadesPagadas = 0;
      let min = Infinity;
      let max = -Infinity;

      comprasPagadas.forEach((cp) => {
        const c = Number(cp.costo_unitario);
        const q = Math.max(1, Number(cp.cantidad || 1));
        sumaPonderada += c * q;
        totalUnidadesPagadas += q;
        if (c < min) min = c;
        if (c > max) max = c;
      });

      costoPromedio = totalUnidadesPagadas > 0 ? Math.round((sumaPonderada / totalUnidadesPagadas) * 100) / 100 : 0;
      costoMinimo = min !== Infinity ? min : ultimoCosto;
      costoMaximo = max !== -Infinity ? max : ultimoCosto;
      ultimoCosto = Number(comprasPagadas[0].costo_unitario || ultimoCosto);
    } else if (ultimoCosto > 0) {
      costoPromedio = ultimoCosto;
      costoMinimo = ultimoCosto;
      costoMaximo = ultimoCosto;
    }

    // Comparativa por proveedor
    const mapaProveedores = new Map<string, ProveedorPrecioItem>();

    // 1. Tomar compras pagadas del historial
    comprasPagadas.forEach((cp) => {
      const provNombre = (cp.proveedor || '').trim() || 'Proveedor no especificado';
      if (!mapaProveedores.has(provNombre)) {
        mapaProveedores.set(provNombre, {
          proveedor_id: provNombre,
          proveedor_nombre: provNombre,
          ultimo_costo: Number(cp.costo_unitario),
          fecha: cp.fecha ? cp.fecha.slice(0, 10) : '—',
          referencia: cp.factura_referencia || 'S/N',
        });
      }
    });

    // 2. Tomar lotes FIFO de compras si aportan proveedores no registrados en kardex
    lotesFifo.forEach((l) => {
      if (!l.es_bonificacion && Number(l.costo) > 0 && l.proveedor_nombre) {
        const provNombre = l.proveedor_nombre.trim();
        if (!mapaProveedores.has(provNombre)) {
          mapaProveedores.set(provNombre, {
            proveedor_id: String(l.proveedor_id || provNombre),
            proveedor_nombre: provNombre,
            ultimo_costo: Number(l.costo),
            fecha: l.fecha ? l.fecha.slice(0, 10) : '—',
            referencia: l.factura_referencia || 'S/N',
          });
        }
      }
    });

    return {
      producto_id: productoId,
      producto_nombre: prodNombre,
      ultimo_costo: ultimoCosto,
      costo_promedio: costoPromedio,
      costo_minimo: costoMinimo,
      costo_maximo: costoMaximo,
      total_entradas_pagadas: comprasPagadas.length,
      total_bonificaciones_recibidas: totalBonificaciones,
      precios_por_proveedor: Array.from(mapaProveedores.values()),
    };
  }
}

export const purchaseOrderService = new PurchaseOrderService();
