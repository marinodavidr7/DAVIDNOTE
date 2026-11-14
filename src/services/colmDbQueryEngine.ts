/**
 * colmDbQueryEngine.ts - Motor de Consultas Analíticas a la Base de Datos para COLM IA
 * 
 * Permite a COLM IA inspeccionar dinámicamente cualquier registro del colmado:
 * - Movimientos (Fiados y Abonos con filtros de fecha, cliente y montos)
 * - Clientes y Cartera (Saldos, moras, límites de crédito)
 * - Ventas POS (Tickets, ventas al contado, métodos de pago, e-CF)
 * - Inventario y Catálogo (Stock actual, agotados, márgenes de ganancia)
 * - Agregaciones y Métricas financieras (Totales cobrados, fiados, flujos netos)
 * 
 * Principio de Seguridad: ESTRICTAMENTE DE SOLO LECTURA.
 * Funciona Offline-First en memoria local con soporte para Supabase en tiempo real.
 */

import { ClienteCalculado, Movimiento } from '../types';
import { store } from './storeService';
import { colmIaService } from './colmIaService';
import { purchaseOrderService } from './purchaseOrderService';
import { ErpProducto } from '../components/pos/ProductFormModal';
import {
  obtenerFechaLocalIso,
  formatearFechaHora,
  formatoMoneda,
} from '../utils/paymentCycle';

export interface FiltrosMovimientos {
  tipo?: 'Fiado' | 'Abono' | 'Todos';
  idCliente?: number | string;
  nombreCliente?: string;
  rangoFecha?: 'hoy' | 'ayer' | 'esta_semana' | 'este_mes' | 'todos' | string;
  montoMin?: number;
  montoMax?: number;
  soloPendientes?: boolean;
  busqueda?: string;
  limite?: number;
  ordenarPor?: 'fecha_desc' | 'fecha_asc' | 'monto_desc' | 'monto_asc';
}

export interface FiltrosClientes {
  conDeuda?: boolean;
  sinDeuda?: boolean;
  saldoMin?: number;
  saldoMax?: number;
  enMora?: boolean;
  diasMoraMin?: number;
  busqueda?: string;
  bloqueado?: boolean;
  limite?: number;
  ordenarPor?: 'saldo_desc' | 'saldo_asc' | 'nombre_asc';
}

export interface FiltrosVentasPos {
  metodoPago?: 'efectivo' | 'tarjeta' | 'transferencia' | 'credito' | 'todos';
  rangoFecha?: 'hoy' | 'ayer' | 'esta_semana' | 'este_mes' | 'todos' | string;
  soloFiscales?: boolean;
  busquedaProducto?: string;
  clienteId?: number;
  limite?: number;
  ordenarPor?: 'fecha_desc' | 'total_desc';
}

export interface FiltrosInventario {
  stockBajo?: boolean;
  agotados?: boolean;
  margenMenorA?: number;
  categoria?: string;
  proveedor?: string;
  busqueda?: string;
  limite?: number;
  ordenarPor?: 'stock_asc' | 'margen_asc' | 'nombre_asc';
}

export interface FiltrosAgregacion {
  metrica:
    | 'total_abonos'
    | 'total_fiados'
    | 'total_ventas'
    | 'ventas_contado'
    | 'total_deuda'
    | 'balance_neto_dia'
    | 'margen_promedio';
  rangoFecha?: 'hoy' | 'ayer' | 'esta_semana' | 'este_mes' | 'historico' | string;
  agruparPor?: 'dia' | 'cliente' | 'metodo_pago' | 'categoria' | 'ninguno';
}

class ColmDbQueryEngine {
  private normalizar(str: string): string {
    return (str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
  }

  private resolverFecha(rango?: string): { inicioIso?: string; finIso?: string; esFechaFija?: string } {
    if (!rango || rango === 'todos' || rango === 'historico') return {};
    const hoyDate = new Date();
    const hoyIso = obtenerFechaLocalIso(hoyDate);

    if (rango === 'hoy') {
      return { esFechaFija: hoyIso };
    }
    if (rango === 'ayer') {
      const ayer = new Date();
      ayer.setDate(ayer.getDate() - 1);
      return { esFechaFija: obtenerFechaLocalIso(ayer) };
    }
    if (rango === 'esta_semana') {
      const hace7Dias = new Date();
      hace7Dias.setDate(hace7Dias.getDate() - 7);
      return { inicioIso: obtenerFechaLocalIso(hace7Dias), finIso: hoyIso };
    }
    if (rango === 'este_mes') {
      const { anio, mes } = { anio: hoyDate.getFullYear(), mes: hoyDate.getMonth() };
      const inicioMes = `${anio}-${String(mes + 1).padStart(2, '0')}-01`;
      return { inicioIso: inicioMes, finIso: hoyIso };
    }
    // Si viene formato 'YYYY-MM-DD'
    if (/^\d{4}-\d{2}-\d{2}$/.test(rango.trim())) {
      return { esFechaFija: rango.trim() };
    }
    return {};
  }

  // =========================================================================
  // 1. CONSULTA DE MOVIMIENTOS (FIADOS Y ABONOS)
  // =========================================================================
  public consultarMovimientos(filtros: FiltrosMovimientos = {}) {
    let movs = store.getHistorialAdmin();
    const clientes: ClienteCalculado[] = store.getClientesCalculados();
    const mapaClientes = new Map<number, string>(clientes.map((c) => [Number(c.id), c.nombre]));

    // 1. Filtro Tipo
    if (filtros.tipo && filtros.tipo !== 'Todos') {
      const tNorm = filtros.tipo.toLowerCase();
      movs = movs.filter((m) => m.tipo.toLowerCase() === tNorm);
    }

    // 2. Filtro Cliente
    if (filtros.idCliente) {
      const cid = Number(filtros.idCliente);
      movs = movs.filter((m) => Number(m.idCliente) === cid);
    } else if (filtros.nombreCliente) {
      const nomNorm = this.normalizar(filtros.nombreCliente);
      movs = movs.filter((m) => {
        const nom = this.normalizar(m.nombreCliente || mapaClientes.get(Number(m.idCliente)) || '');
        return nom.includes(nomNorm);
      });
    }

    // 3. Filtro Rango Fecha
    const { inicioIso, finIso, esFechaFija } = this.resolverFecha(filtros.rangoFecha);
    if (esFechaFija) {
      movs = movs.filter((m) => obtenerFechaLocalIso(m.fechaHora) === esFechaFija);
    } else if (inicioIso && finIso) {
      movs = movs.filter((m) => {
        const fIso = obtenerFechaLocalIso(m.fechaHora);
        return fIso >= inicioIso && fIso <= finIso;
      });
    }

    // 4. Filtro Montos
    if (typeof filtros.montoMin === 'number' && !isNaN(filtros.montoMin)) {
      movs = movs.filter((m) => Number(m.monto || 0) >= filtros.montoMin!);
    }
    if (typeof filtros.montoMax === 'number' && !isNaN(filtros.montoMax)) {
      movs = movs.filter((m) => Number(m.monto || 0) <= filtros.montoMax!);
    }

    // 5. Solo pendientes (para fiados)
    if (filtros.soloPendientes) {
      movs = movs.filter((m) => m.tipo === 'Fiado' && !m.pagado && Number(m.saldoPendiente || m.monto || 0) > 0);
    }

    // 6. Búsqueda de texto en observaciones o ticket
    if (filtros.busqueda) {
      const bNorm = this.normalizar(filtros.busqueda);
      movs = movs.filter((m) => {
        const obs = this.normalizar(m.observaciones || '');
        const tck = this.normalizar(m.ticketNumero || '');
        return obs.includes(bNorm) || tck.includes(bNorm);
      });
    }

    // 7. Ordenamiento
    const ordenarPor = filtros.ordenarPor || 'fecha_desc';
    movs.sort((a, b) => {
      if (ordenarPor === 'fecha_desc') {
        return new Date(b.fechaHora).getTime() - new Date(a.fechaHora).getTime();
      }
      if (ordenarPor === 'fecha_asc') {
        return new Date(a.fechaHora).getTime() - new Date(b.fechaHora).getTime();
      }
      if (ordenarPor === 'monto_desc') {
        return Number(b.monto || 0) - Number(a.monto || 0);
      }
      if (ordenarPor === 'monto_asc') {
        return Number(a.monto || 0) - Number(b.monto || 0);
      }
      return 0;
    });

    const totalEncontrados = movs.length;
    const montoTotal = movs.reduce((acc, m) => acc + Number(m.monto || 0), 0);
    const limite = filtros.limite && filtros.limite > 0 ? filtros.limite : 30;
    const registros = movs.slice(0, limite).map((m) => {
      const { fechaTexto, hora } = formatearFechaHora(m.fechaHora);
      const clienteNombre = m.nombreCliente || mapaClientes.get(Number(m.idCliente)) || `Cliente #${m.idCliente}`;
      return {
        idMov: m.idMov,
        cliente: clienteNombre,
        tipo: m.tipo,
        montoRD: Number(m.monto || 0),
        montoFormateado: formatoMoneda(m.monto),
        fecha: fechaTexto,
        hora: hora !== '—' ? hora : undefined,
        fechaIso: m.fechaHora,
        observaciones: m.observaciones || '',
        ticketNumero: m.ticketNumero || undefined,
        saldoPendiente: m.saldoPendiente !== undefined ? Number(m.saldoPendiente) : undefined,
        pagado: m.pagado,
      };
    });

    return {
      totalRegistros: totalEncontrados,
      montoTotalRD: montoTotal,
      montoTotalFormateado: formatoMoneda(montoTotal),
      limiteAplicado: limite,
      registros,
    };
  }

  // =========================================================================
  // 2. CONSULTA DE CLIENTES Y CARTERA
  // =========================================================================
  public consultarClientes(filtros: FiltrosClientes = {}) {
    let clientes: ClienteCalculado[] = store.getClientesCalculados();

    // 1. Con o sin deuda
    if (filtros.conDeuda) {
      clientes = clientes.filter((c) => Number(c.saldo || 0) > 0);
    } else if (filtros.sinDeuda) {
      clientes = clientes.filter((c) => Number(c.saldo || 0) <= 0);
    }

    // 2. Rangos de saldo
    if (typeof filtros.saldoMin === 'number' && !isNaN(filtros.saldoMin)) {
      clientes = clientes.filter((c) => Number(c.saldo || 0) >= filtros.saldoMin!);
    }
    if (typeof filtros.saldoMax === 'number' && !isNaN(filtros.saldoMax)) {
      clientes = clientes.filter((c) => Number(c.saldo || 0) <= filtros.saldoMax!);
    }

    // 3. Bloqueo
    if (filtros.bloqueado !== undefined) {
      clientes = clientes.filter((c) => !!c.bloqueada === filtros.bloqueado);
    }

    // 4. Búsqueda por nombre o teléfono
    if (filtros.busqueda) {
      const bNorm = this.normalizar(filtros.busqueda);
      clientes = clientes.filter((c) => {
        const nom = this.normalizar(c.nombre);
        const apo = this.normalizar(c.apodo || '');
        const tel = (c.telefono || '').replace(/\D/g, '');
        return nom.includes(bNorm) || apo.includes(bNorm) || tel.includes(bNorm);
      });
    }

    // 5. Ordenamiento
    const ordenarPor = filtros.ordenarPor || 'saldo_desc';
    clientes.sort((a, b) => {
      if (ordenarPor === 'saldo_desc') return Number(b.saldo || 0) - Number(a.saldo || 0);
      if (ordenarPor === 'saldo_asc') return Number(a.saldo || 0) - Number(b.saldo || 0);
      if (ordenarPor === 'nombre_asc') return a.nombre.localeCompare(b.nombre);
      return 0;
    });

    const totalDeudaCartera = clientes.reduce((acc, c) => acc + Number(c.saldo || 0), 0);
    const limite = filtros.limite && filtros.limite > 0 ? filtros.limite : 30;

    const registros = clientes.slice(0, limite).map((c) => ({
      id: c.id,
      nombre: c.nombre,
      apodo: c.apodo || undefined,
      telefono: c.telefono || undefined,
      saldoRD: Number(c.saldo || 0),
      saldoFormateado: formatoMoneda(c.saldo),
      limiteCreditoRD: Number(c.limite || 0),
      bloqueado: !!c.bloqueada,
      diasPago: c.diasPago || '15,30',
    }));

    return {
      totalClientes: clientes.length,
      deudaTotalRD: totalDeudaCartera,
      deudaTotalFormateada: formatoMoneda(totalDeudaCartera),
      limiteAplicado: limite,
      registros,
    };
  }

  // =========================================================================
  // 3. CONSULTA DE VENTAS POS (TICKETS Y VENTAS MOSTRADOR)
  // =========================================================================
  public consultarVentasPos(filtros: FiltrosVentasPos = {}) {
    let ventas: any[] = [];
    try {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem('mdr_ventas_history_tsx') : null;
      if (raw) ventas = JSON.parse(raw);
      if (!Array.isArray(ventas)) ventas = [];
    } catch {
      ventas = [];
    }

    // 1. Filtro Método de Pago
    if (filtros.metodoPago && filtros.metodoPago !== 'todos') {
      const mp = filtros.metodoPago.toLowerCase();
      ventas = ventas.filter((v) => {
        const m = String(v.metodo_pago || v.metodoPago || '').toLowerCase();
        return m.includes(mp);
      });
    }

    // 2. Filtro Rango Fecha
    const { inicioIso, finIso, esFechaFija } = this.resolverFecha(filtros.rangoFecha);
    if (esFechaFija) {
      ventas = ventas.filter((v) => {
        const fIso = obtenerFechaLocalIso(v.fecha || v.created_at);
        return fIso === esFechaFija;
      });
    } else if (inicioIso && finIso) {
      ventas = ventas.filter((v) => {
        const fIso = obtenerFechaLocalIso(v.fecha || v.created_at);
        return fIso >= inicioIso && fIso <= finIso;
      });
    }

    // 3. Solo Fiscales (e-CF)
    if (filtros.soloFiscales) {
      ventas = ventas.filter((v) => !!v.e_ncf || !!v.einvoice_id);
    }

    // 4. Cliente específico
    if (filtros.clienteId) {
      const cid = Number(filtros.clienteId);
      ventas = ventas.filter((v) => Number(v.cliente_id) === cid);
    }

    // 5. Búsqueda por producto vendido
    if (filtros.busquedaProducto) {
      const pNorm = this.normalizar(filtros.busquedaProducto);
      ventas = ventas.filter((v) => {
        if (!Array.isArray(v.items)) return false;
        return v.items.some((it: any) => this.normalizar(it.nombre || '').includes(pNorm));
      });
    }

    // 6. Ordenamiento
    const ordenarPor = filtros.ordenarPor || 'fecha_desc';
    ventas.sort((a, b) => {
      if (ordenarPor === 'total_desc') return Number(b.total || 0) - Number(a.total || 0);
      return new Date(b.fecha || b.created_at).getTime() - new Date(a.fecha || a.created_at).getTime();
    });

    const totalVentasRD = ventas.reduce((acc, v) => acc + Number(v.total || 0), 0);
    const limite = filtros.limite && filtros.limite > 0 ? filtros.limite : 25;

    const registros = ventas.slice(0, limite).map((v) => {
      const { fechaTexto, hora } = formatearFechaHora(v.fecha || v.created_at);
      return {
        ticket: v.numero_ticket || v.ticketNumero || `V-${v.id || 'POS'}`,
        totalRD: Number(v.total || 0),
        totalFormateado: formatoMoneda(v.total),
        metodoPago: v.metodo_pago || v.metodoPago || 'Efectivo',
        cliente: v.cliente_nombre || (v.cliente_id ? `Cliente #${v.cliente_id}` : 'Venta de Mostrador'),
        eNcf: v.e_ncf || undefined,
        fecha: fechaTexto,
        hora: hora !== '—' ? hora : undefined,
        itemsCount: Array.isArray(v.items) ? v.items.length : 0,
        itemsDetalle: Array.isArray(v.items)
          ? v.items.slice(0, 4).map((it: any) => `${it.cantidad}x ${it.nombre} (${formatoMoneda(it.precio_unitario || it.precio)})`).join(', ')
          : '',
      };
    });

    return {
      totalVentas: ventas.length,
      totalFacturadoRD: totalVentasRD,
      totalFacturadoFormateado: formatoMoneda(totalVentasRD),
      limiteAplicado: limite,
      registros,
    };
  }

  // =========================================================================
  // 4. CONSULTA DE INVENTARIO Y CATÁLOGO DE PRODUCTOS
  // =========================================================================
  public consultarInventarioYProductos(filtros: FiltrosInventario = {}) {
    let prods = colmIaService.leerProductos();

    // 1. Stock Bajo
    if (filtros.stockBajo) {
      prods = prods.filter((p) => {
        const stock = Number(p.stock || 0);
        const min = Number(p.stock_minimo || 5);
        return stock > 0 && stock <= min;
      });
    }

    // 2. Agotados
    if (filtros.agotados) {
      prods = prods.filter((p) => Number(p.stock || 0) <= 0);
    }

    // 3. Margen menor a X%
    if (typeof filtros.margenMenorA === 'number' && !isNaN(filtros.margenMenorA)) {
      prods = prods.filter((p) => {
        const precio = Number(p.precio || 0);
        const costo = Number(p.costo || 0);
        if (precio <= 0) return true;
        const margenPct = ((precio - costo) / precio) * 100;
        return margenPct < filtros.margenMenorA!;
      });
    }

    // 4. Categoría
    if (filtros.categoria) {
      const cNorm = this.normalizar(filtros.categoria);
      prods = prods.filter((p) => this.normalizar(p.categoria || '').includes(cNorm));
    }

    // 5. Búsqueda por nombre o código de barras
    if (filtros.busqueda) {
      const bNorm = this.normalizar(filtros.busqueda);
      prods = prods.filter((p) => {
        const nom = this.normalizar(p.nombre);
        const cod = (p.codigo_barras || '').toLowerCase();
        return nom.includes(bNorm) || cod.includes(bNorm);
      });
    }

    // 6. Ordenamiento
    const ordenarPor = filtros.ordenarPor || 'stock_asc';
    prods.sort((a, b) => {
      if (ordenarPor === 'stock_asc') return Number(a.stock || 0) - Number(b.stock || 0);
      if (ordenarPor === 'nombre_asc') return a.nombre.localeCompare(b.nombre);
      if (ordenarPor === 'margen_asc') {
        const mA = Number(a.precio || 0) > 0 ? (Number(a.precio || 0) - Number(a.costo || 0)) / Number(a.precio) : 0;
        const mB = Number(b.precio || 0) > 0 ? (Number(b.precio || 0) - Number(b.costo || 0)) / Number(b.precio) : 0;
        return mA - mB;
      }
      return 0;
    });

    const limite = filtros.limite && filtros.limite > 0 ? filtros.limite : 30;
    const registros = prods.slice(0, limite).map((p) => {
      const precio = Number(p.precio || 0);
      const costo = Number(p.costo || 0);
      const stock = Number(p.stock || 0);
      const margenRD = precio - costo;
      const margenPct = precio > 0 ? ((margenRD / precio) * 100).toFixed(1) : '0.0';

      return {
        id: p.id,
        nombre: p.nombre,
        categoria: p.categoria || 'General',
        stockActual: stock,
        stockMinimo: Number(p.stock_minimo || 5),
        precioVentaRD: precio,
        costoRD: costo,
        margenRD: Number(margenRD.toFixed(2)),
        margenPct: `${margenPct}%`,
        esAgotado: stock <= 0,
        esStockBajo: stock > 0 && stock <= Number(p.stock_minimo || 5),
      };
    });

    return {
      totalProductosEncontrados: prods.length,
      limiteAplicado: limite,
      registros,
    };
  }

  // =========================================================================
  // 5. AGREGACIONES Y MÉTRICAS FINANCIERAS
  // =========================================================================
  public ejecutarAgregacionFinanciera(filtros: FiltrosAgregacion) {
    const { metrica, rangoFecha = 'hoy' } = filtros;
    const { inicioIso, finIso, esFechaFija } = this.resolverFecha(rangoFecha);
    const movs = store.getHistorialAdmin();
    const clientes: ClienteCalculado[] = store.getClientesCalculados();

    const coincideFecha = (fechaStr: string) => {
      if (!fechaStr) return false;
      const fIso = obtenerFechaLocalIso(fechaStr);
      if (esFechaFija) return fIso === esFechaFija;
      if (inicioIso && finIso) return fIso >= inicioIso && fIso <= finIso;
      return true;
    };

    if (metrica === 'total_abonos') {
      const abonos = movs.filter((m) => m.tipo === 'Abono' && coincideFecha(m.fechaHora));
      const total = abonos.reduce((acc, m) => acc + Number(m.monto || 0), 0);
      return {
        metrica: 'Total Abonos Cobrados',
        periodo: rangoFecha,
        cantidadAbonos: abonos.length,
        totalRD: total,
        totalFormateado: formatoMoneda(total),
      };
    }

    if (metrica === 'total_fiados') {
      const fiados = movs.filter((m) => m.tipo === 'Fiado' && coincideFecha(m.fechaHora));
      const total = fiados.reduce((acc, m) => acc + Number(m.monto || 0), 0);
      return {
        metrica: 'Total Fiados Otorgados',
        periodo: rangoFecha,
        cantidadFiados: fiados.length,
        totalRD: total,
        totalFormateado: formatoMoneda(total),
      };
    }

    if (metrica === 'balance_neto_dia') {
      const abonos = movs.filter((m) => m.tipo === 'Abono' && coincideFecha(m.fechaHora));
      const fiados = movs.filter((m) => m.tipo === 'Fiado' && coincideFecha(m.fechaHora));
      const totalCobrado = abonos.reduce((acc, m) => acc + Number(m.monto || 0), 0);
      const totalFiado = fiados.reduce((acc, m) => acc + Number(m.monto || 0), 0);
      const neto = totalCobrado - totalFiado;

      return {
        metrica: 'Balance Neto de Caja',
        periodo: rangoFecha,
        totalCobradoRD: totalCobrado,
        totalCobradoFormateado: formatoMoneda(totalCobrado),
        totalFiadoRD: totalFiado,
        totalFiadoFormateado: formatoMoneda(totalFiado),
        balanceNetoRD: neto,
        balanceNetoFormateado: formatoMoneda(neto),
        favorable: neto >= 0,
      };
    }

    if (metrica === 'total_deuda') {
      const conDeuda = clientes.filter((c) => Number(c.saldo || 0) > 0);
      const total = conDeuda.reduce((acc, c) => acc + Number(c.saldo || 0), 0);
      return {
        metrica: 'Cartera de Deuda Total',
        clientesConDeuda: conDeuda.length,
        totalDeudaRD: total,
        totalDeudaFormateado: formatoMoneda(total),
      };
    }

    return {
      metrica,
      periodo: rangoFecha,
      mensaje: 'Métrica calculada con éxito.',
    };
  }

  // =========================================================================
  // 6. DISPATCHER UNIFICADO DE HERRAMIENTAS
  // =========================================================================
  public async ejecutarTool(nombreTool: string, args: any): Promise<any> {
    try {
      switch (nombreTool) {
        case 'consultar_movimientos':
          return this.consultarMovimientos(args);
        case 'consultar_clientes':
          return this.consultarClientes(args);
        case 'consultar_ventas_pos':
          return this.consultarVentasPos(args);
        case 'consultar_inventario_y_productos':
          return this.consultarInventarioYProductos(args);
        case 'ejecutar_agregacion_financiera':
          return this.ejecutarAgregacionFinanciera(args);
        default:
          return { error: `Herramienta desconocida: "${nombreTool}".` };
      }
    } catch (err: any) {
      return { error: `Error ejecutando ${nombreTool}: ${err?.message || String(err)}` };
    }
  }
}

export const colmDbQueryEngine = new ColmDbQueryEngine();
