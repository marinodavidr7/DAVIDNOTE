/**
 * colmIaService.ts - COLM IA: Asistente Analítico-Financiero y Consejero Operativo del Colmado
 * 
 * Dialecto: Español Dominicano auténtico, cercano, directo, con ejemplos en pesos (RD$).
 * Módulo: ANÁLISIS DEL NEGOCIO.
 * Modo de acceso: SOLO LECTURA sobre productos, órdenes de compra, proveedores y movimientos.
 * Toda acción es sugerida al colmadero; nunca escribe sobre las bases operativas.
 */

import { ClienteCalculado, Movimiento } from '../types';
import { purchaseOrderService, OrdenCompra, ProveedorPrecioItem } from './purchaseOrderService';
import { ErpProducto } from '../components/pos/ProductFormModal';
import { store } from './storeService';
import { DEFAULT_ERP_PRODUCTS } from '../components/AdminPosView';
import {
  obtenerFechaLocalIso,
  formatearFechaHora,
  formatoMoneda,
} from '../utils/paymentCycle';
import { COLM_IA_TOOLS } from './colmIaTools';
import { colmDbQueryEngine } from './colmDbQueryEngine';

export interface ColmIaDecision {
  id: string;
  fecha: string;
  recomendacion: string;
  modulo: string; // 'margen' | 'granel' | 'redondeo' | 'proveedores' | 'fiado' | 'stock'
  estado: 'aplicada' | 'descartada' | 'pendiente' | 'objetada';
  motivoObjecion?: string;
  precioMencionado?: number;
  ahorroEstimadoRD: number;
}

export interface AccionPlan {
  id: string;
  texto: string;
  metaRD: number;
  completada: boolean;
  categoria: string;
  prioridad: 'alta' | 'media' | 'normal';
}

export interface PlanAccionSemanal {
  id: string;
  fechaGenerado: string;
  semana: string;
  acciones: AccionPlan[];
  metaTotalRD: number;
  estado: 'activo' | 'cumplido' | 'archivado';
}

export interface ColmIaMemory {
  colmadoNombre: string;
  decisiones: ColmIaDecision[];
  planesSemanales: PlanAccionSemanal[];
  historicoMetricas: Array<{
    fecha: string;
    totalFiadosRD: number;
    margenPromedioPct: number;
    deudaTotalRD: number;
  }>;
  preferencias: {
    aplicaRecargoFiado?: boolean;
    usaPesos?: boolean;
    redondearArriba?: boolean;
  };
  ultimoSeguimientoPendiente?: string;
}

export interface ColmIaRespuesta {
  texto: string;
  tieneRecomendacion: boolean;
  recomendacionCorta?: string;
  modulo?: string;
  ahorroEstimadoRD?: number;
}

export interface ColmIaMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
  moduloReferenciado?: string;
  tieneRecomendacion?: boolean;
  recomendacionCorta?: string;
  decisionTomada?: 'aplicada' | 'descartada';
  ahorroEstimadoRD?: number;
  sugerenciasAccion?: Array<{
    label: string;
    tipo: 'aplicar' | 'descartar' | 'objetar' | 'simular';
    payload?: any;
  }>;
}

export interface AnalisisMargenBajoItem {
  id: number;
  nombre: string;
  precio: number;
  costo: number;
  margenRD: number;
  margenPct: number;
  esNegativo: boolean;
  recomendacion: string;
  precioSugeridoRD: number;
}

export interface AnalisisFugaGranelItem {
  id: number;
  nombre: string;
  unidad: string;
  costoLibra: number;
  precioLibra: number;
  ventasEstimadasSemana: number;
  onzasRegaladasVenta: number;
  perdidaSemanalRD: number;
  perdidaMensualRD: number;
  recomendacion: string;
}

export interface AnalisisRedondeoVentaItem {
  importeOriginal: number;
  importeRedondeado: number;
  perdidaPorVentaRD: number;
  frecuenciaEstimadaMes: number;
  recuperacionMensualRD: number;
  ejemplo: string;
}

export interface AnalisisComparativaProveedorItem {
  productoId: number;
  productoNombre: string;
  proveedorCaro: string;
  costoCaro: number;
  proveedorBarato: string;
  costoBarato: number;
  diferenciaRD: number;
  diferenciaPct: number;
  volumenMensualEstimado: number;
  perdidaMensualRD: number;
  mensajeDirecto: string;
}

export interface AnalisisClienteRiesgoItem {
  id: number;
  nombre: string;
  deudaRD: number;
  diasAtraso: number;
  limiteCredito: number;
  esMoraCritica: boolean;
  recomendacion: string;
}

const STORAGE_KEY_MEMORIA = 'colmapp_colm_ia_memoria_v2';
const STORAGE_KEY_CHAT = 'colmapp_colm_ia_chat_history_v2';

class ColmIaService {
  /**
   * Carga la memoria persistente del colmado.
   */
  public obtenerMemoria(nombreColmado = 'Mi Colmado'): ColmIaMemory {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_MEMORIA);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return {
            colmadoNombre: parsed.colmadoNombre || nombreColmado,
            decisiones: Array.isArray(parsed.decisiones) ? parsed.decisiones : [],
            planesSemanales: Array.isArray(parsed.planesSemanales) ? parsed.planesSemanales : [],
            historicoMetricas: Array.isArray(parsed.historicoMetricas) ? parsed.historicoMetricas : [],
            preferencias: parsed.preferencias || {},
            ultimoSeguimientoPendiente: parsed.ultimoSeguimientoPendiente,
          };
        }
      }
    } catch {}

    const memoriaInicial: ColmIaMemory = {
      colmadoNombre: nombreColmado,
      decisiones: [],
      planesSemanales: [],
      historicoMetricas: [],
      preferencias: {
        aplicaRecargoFiado: false,
        usaPesos: true,
        redondearArriba: true,
      },
    };
    this.guardarMemoria(memoriaInicial);
    return memoriaInicial;
  }

  /**
   * Guarda la memoria persistente.
   */
  public guardarMemoria(memoria: ColmIaMemory): void {
    try {
      localStorage.setItem(STORAGE_KEY_MEMORIA, JSON.stringify(memoria));
    } catch (e) {
      console.warn('Error al persistir memoria de COLM IA:', e);
    }
  }

  /**
   * Registra una decisión tomada por el colmadero (aplicó, descartó, objetó).
   */
  public registrarDecision(decision: Omit<ColmIaDecision, 'id' | 'fecha'>): ColmIaDecision {
    const memoria = this.obtenerMemoria();
    const nueva: ColmIaDecision = {
      ...decision,
      id: `dec-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      fecha: new Date().toISOString(),
    };
    memoria.decisiones.unshift(nueva);
    if (memoria.decisiones.length > 100) memoria.decisiones.pop();
    this.guardarMemoria(memoria);
    return nueva;
  }

  /**
   * Carga los mensajes de chat guardados.
   */
  public obtenerHistorialChat(): ColmIaMessage[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_CHAT);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  }

  /**
   * Guarda los mensajes de chat.
   */
  public guardarHistorialChat(mensajes: ColmIaMessage[]): void {
    try {
      localStorage.setItem(STORAGE_KEY_CHAT, JSON.stringify(mensajes.slice(-50)));
    } catch (e) {
      console.warn('Error al guardar chat COLM IA:', e);
    }
  }

  /**
   * Limpia el chat pero preserva la memoria de decisiones.
   */
  public reiniciarChat(): void {
    localStorage.removeItem(STORAGE_KEY_CHAT);
  }

  /**
   * Limpia el registro de decisiones acordadas en memoria.
   */
  public limpiarDecisiones(): void {
    const memoria = this.obtenerMemoria();
    memoria.decisiones = [];
    this.guardarMemoria(memoria);
  }

  // =========================================================================
  // MÓDULO DE LECTURA DE DATOS (SOLO LECTURA ESTRICTO)
  // =========================================================================

  public leerProductos(): ErpProducto[] {
    const isDemo = store.isDemoSession();
    try {
      const key = isDemo ? 'mdr_pos_demo_products' : 'mdr_pos_real_products';
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}

    // Si estamos en demo y aún no se guardó en localStorage, usar los productos demo precargados
    if (isDemo) {
      return DEFAULT_ERP_PRODUCTS;
    }

    // En modo real, si aún no tiene productos, retorna arreglo vacío
    return [];
  }

  public leerMovimientos(): Movimiento[] {
    return store.getHistorialAdmin();
  }

  public leerMovimientosInventario(): any[] {
    try {
      const raw = localStorage.getItem('mdr_stock_movements_tsx');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {}
    return [];
  }

  public leerOrdenesCompra(): OrdenCompra[] {
    return purchaseOrderService.getOrdenes();
  }

  // =========================================================================
  // FUNCIONES DE ANÁLISIS OPERATIVO Y FINANCIERO (A - U)
  // =========================================================================

  /**
   * A) MARGEN BAJO: Detecta productos con margen bajo (<15%) o negativo (precio <= costo).
   */
  public analizarMargenBajo(productos: ErpProducto[]): AnalisisMargenBajoItem[] {
    const resultados: AnalisisMargenBajoItem[] = [];

    for (const p of productos) {
      const precio = Number(p.precio || 0);
      const costo = Number(p.costo || 0);
      if (precio <= 0) continue;

      const margenRD = Math.round((precio - costo) * 100) / 100;
      const margenPct = precio > 0 ? Math.round((margenRD / precio) * 1000) / 10 : 0;
      const esNegativo = margenRD <= 0;

      // Alerta si el margen es menor al 16% o negativo
      if (esNegativo || margenPct < 16) {
        const precioMinimoSugerido = Math.ceil(costo * 1.25); // Margen sano del 25%
        resultados.push({
          id: p.id,
          nombre: p.nombre,
          precio,
          costo,
          margenRD,
          margenPct,
          esNegativo,
          precioSugeridoRD: precioMinimoSugerido,
          recomendacion: esNegativo
            ? `Estás perdiendo RD$ ${Math.abs(margenRD).toFixed(2)} por cada uno que vendes. Sube de una vez a RD$ ${precioMinimoSugerido} o déjalo ir.`
            : `El margen es de apenas ${margenPct}%. Sube a RD$ ${precioMinimoSugerido} para ganarle al menos el 20-25% limpio.`,
        });
      }
    }

    return resultados.sort((a, b) => a.margenPct - b.margenPct);
  }

  /**
   * B) GRANEL (onzas regaladas): Estima la fuga por peso de productos a granel.
   */
  public analizarFugaGranel(productos: ErpProducto[], movimientos: Movimiento[]): AnalisisFugaGranelItem[] {
    const resultados: AnalisisFugaGranelItem[] = [];
    const palabrasGranel = ['libra', 'lb', 'granel', 'azucar', 'aceite', 'arroz', 'habichuela', 'cafe', 'sal', 'harina'];

    const prodsGranel = productos.filter((p) => {
      const um = (p.unidad_medida || '').toLowerCase();
      const nom = (p.nombre || '').toLowerCase();
      return (
        um.includes('lb') ||
        um.includes('libra') ||
        um.includes('oz') ||
        um.includes('granel') ||
        palabrasGranel.some((w) => nom.includes(w))
      );
    });

    for (const p of prodsGranel) {
      const costo = Number(p.costo || 0);
      const precio = Number(p.precio || 0);
      if (costo <= 0) continue;

      // Estimación conservadora en colmado: 0.8 oz de fuga por libra despachada
      const onzasPorLibra = 16;
      const onzasRegaladasVenta = 0.8;
      const costoPorOnza = costo / onzasPorLibra;
      const perdidaPorLibraRD = onzasRegaladasVenta * costoPorOnza;

      // Ventas semanales estimadas según historial o stock base
      const ventasSemanaEstimadas = Math.max(15, Math.min(80, Math.round(Number(p.stock || 20) * 1.2)));
      const perdidaSemanalRD = Math.round(ventasSemanaEstimadas * perdidaPorLibraRD);
      const perdidaMensualRD = perdidaSemanalRD * 4;

      if (perdidaMensualRD >= 100) {
        resultados.push({
          id: p.id,
          nombre: p.nombre,
          unidad: p.unidad_medida || 'Libra',
          costoLibra: costo,
          precioLibra: precio,
          ventasEstimadasSemana: ventasSemanaEstimadas,
          onzasRegaladasVenta,
          perdidaSemanalRD,
          perdidaMensualRD,
          recomendacion: p.nombre.toLowerCase().includes('aceite')
            ? `Enfunda y amarra el aceite en cuartos y medias libras con embudo; no lo sirvas al ojo. Te ahorras RD$ ${perdidaMensualRD.toLocaleString()} al mes.`
            : `Ajusta el cero de la balanza o sube RD$ 2 a la libra para compensar la colmada. Estás botando RD$ ${perdidaMensualRD.toLocaleString()} al mes en onzas de más.`,
        });
      }
    }

    return resultados.sort((a, b) => b.perdidaMensualRD - a.perdidaMensualRD);
  }

  /**
   * C) REDONDEO EN VENTAS (25 → 27 → 30): Pérdida por cobrar de menos en fracciones.
   */
  public analizarRedondeoVentas(movimientos: Movimiento[]): AnalisisRedondeoVentaItem[] {
    const casos = [
      { importeOriginal: 27, importeRedondeado: 30, perdida: 3, freq: 45, ejemplo: 'Picoteo de queso y salami que da RD$ 27 y se cobra 25' },
      { importeOriginal: 28, importeRedondeado: 30, perdida: 2, freq: 50, ejemplo: 'Ventas de RD$ 28 redondeadas a 25 al colmadero dudar' },
      { importeOriginal: 32, importeRedondeado: 35, perdida: 3, freq: 35, ejemplo: 'Papas y sazón que dan RD$ 32 y se dejan en 30' },
      { importeOriginal: 48, importeRedondeado: 50, perdida: 2, freq: 40, ejemplo: 'Pan con embutido que da RD$ 48 y se cobra 45 o 50' },
    ];

    return casos.map((c) => ({
      importeOriginal: c.importeOriginal,
      importeRedondeado: c.importeRedondeado,
      perdidaPorVentaRD: c.perdida,
      frecuenciaEstimadaMes: c.freq,
      recuperacionMensualRD: c.perdida * c.freq,
      ejemplo: c.ejemplo,
    }));
  }

  /**
   * F) COMPARACIÓN ENTRE PROVEEDORES (PRIORITARIA):
   * Detecta cuándo el MISMO producto lo venden dos o más proveedores a precios distintos.
   */
  public analizarComparacionProveedores(
    productos: ErpProducto[],
    ordenes: OrdenCompra[]
  ): AnalisisComparativaProveedorItem[] {
    const resultados: AnalisisComparativaProveedorItem[] = [];

    for (const prod of productos) {
      const comp = purchaseOrderService.obtenerComparativaPrecios(prod.id, productos);
      const listaProvs = comp.precios_por_proveedor || [];
      if (listaProvs.length >= 2) {
        // Ordenar de más barato a más caro
        const provsOrdenados = [...listaProvs].sort((a, b) => a.ultimo_costo - b.ultimo_costo);
        const barato = provsOrdenados[0];
        const caro = provsOrdenados[provsOrdenados.length - 1];

        if (caro.ultimo_costo > barato.ultimo_costo) {
          const diferenciaRD = Math.round((caro.ultimo_costo - barato.ultimo_costo) * 100) / 100;
          const diferenciaPct = Math.round((diferenciaRD / barato.ultimo_costo) * 1000) / 10;

          // Estimamos volumen mensual basado en stock y ventas
          const volumenMensual = Math.max(10, Math.round(Number(prod.stock || 10) * 2));
          const perdidaMensualRD = Math.round(diferenciaRD * volumenMensual);

          const mensaje = `El proveedor "${caro.proveedor_nombre}" te vende "${prod.nombre}" a RD$ ${caro.ultimo_costo.toFixed(2)} y "${barato.proveedor_nombre}" a RD$ ${barato.ultimo_costo.toFixed(2)}. Compras aprox. ${volumenMensual} unidades al mes. Estás pagando RD$ ${perdidaMensualRD.toLocaleString()} de más. Mi recomendación: DEJA DE COMPRARLE a ${caro.proveedor_nombre} y cómprale a ${barato.proveedor_nombre}, o dile a ${caro.proveedor_nombre} que te iguale el precio.`;

          resultados.push({
            productoId: prod.id,
            productoNombre: prod.nombre,
            proveedorCaro: caro.proveedor_nombre,
            costoCaro: caro.ultimo_costo,
            proveedorBarato: barato.proveedor_nombre,
            costoBarato: barato.ultimo_costo,
            diferenciaRD,
            diferenciaPct,
            volumenMensualEstimado: volumenMensual,
            perdidaMensualRD,
            mensajeDirecto: mensaje,
          });
        }
      }
    }

    return resultados.sort((a, b) => b.perdidaMensualRD - a.perdidaMensualRD);
  }

  /**
   * I) CLIENTES DE FIADO: Detecta los fiados más críticos y con mayor riesgo de impago
   * realizando consultas exactas sobre los saldos y fechas de la base de datos.
   */
  public analizarRiesgoClientes(
    clientes: ClienteCalculado[],
    movimientos: Movimiento[] = []
  ): AnalisisClienteRiesgoItem[] {
    const movs = movimientos.length > 0 ? movimientos : store.getHistorialAdmin();
    const hoy = new Date();

    // Mapeo del fiado pendiente más antiguo por cliente para cálculo preciso de mora real
    const fiadoMasAntiguoPorCliente = new Map<number, Date>();
    for (const m of movs) {
      if (m.tipo === 'Fiado' && !m.pagado && (m.saldoPendiente === undefined || m.saldoPendiente > 0)) {
        const f = m.fechaHora ? new Date(m.fechaHora) : null;
        if (f && !isNaN(f.getTime())) {
          const prev = fiadoMasAntiguoPorCliente.get(m.idCliente);
          if (!prev || f < prev) {
            fiadoMasAntiguoPorCliente.set(m.idCliente, f);
          }
        }
      }
    }

    return clientes
      .filter((c) => Number(c.saldo || 0) > 0)
      .map((c) => {
        const deudaRD = Number(c.saldo || 0);
        let diasAtraso = 0;

        if (c.estadoPago !== 'al_dia' && c.ultimoPagoEsperado) {
          const diffMs = hoy.getTime() - new Date(c.ultimoPagoEsperado).getTime();
          diasAtraso = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
        }

        const fechaAntigua = fiadoMasAntiguoPorCliente.get(c.id);
        if (fechaAntigua) {
          const diasDesdeOrigen = Math.max(
            0,
            Math.floor((hoy.getTime() - fechaAntigua.getTime()) / (1000 * 60 * 60 * 24))
          );
          if (diasDesdeOrigen > diasAtraso) {
            diasAtraso = diasDesdeOrigen;
          }
        }

        const limite = Number(c.limite || 0);
        const esMoraCritica = diasAtraso > 30 || (limite > 0 && deudaRD > limite * 1.1);

        let recomendacion = 'Cliente con cuenta activa al día.';
        if (diasAtraso > 60) {
          recomendacion = 'Mora severa (+60 días). Detener entregas a crédito y exigir abono inmediato.';
        } else if (diasAtraso > 30) {
          recomendacion = 'Mora crítica (+30 días). Cobrar abono sustancial antes de autorizar nuevos pedidos.';
        } else if (limite > 0 && deudaRD >= limite) {
          recomendacion = 'Límite de crédito alcanzado. Congelar despacho fiado hasta recibir abono.';
        }

        return {
          id: c.id,
          nombre: c.nombre,
          deudaRD,
          diasAtraso,
          limiteCredito: limite,
          esMoraCritica,
          recomendacion,
        };
      })
      .sort((a, b) => b.deudaRD - a.deudaRD);
  }

  /**
   * P) PLAN DE ACCIÓN SEMANAL: Genera 3 a 5 prioridades con metas cuantificadas en RD$.
   */
  public generarPlanAccionSemanal(
    productos: ErpProducto[],
    clientes: ClienteCalculado[],
    ordenes: OrdenCompra[]
  ): PlanAccionSemanal {
    const memoria = this.obtenerMemoria();
    const margenesBajos = this.analizarMargenBajo(productos);
    const fugaGranel = this.analizarFugaGranel(productos, []);
    const compProveedores = this.analizarComparacionProveedores(productos, ordenes);
    const clientesRiesgo = this.analizarRiesgoClientes(clientes);

    const acciones: AccionPlan[] = [];
    let metaTotal = 0;

    // Prioridad 1: Proveedor más caro (si existe)
    if (compProveedores.length > 0) {
      const topP = compProveedores[0];
      const ahorro = topP.perdidaMensualRD;
      acciones.push({
        id: 'acc-prov-1',
        texto: `Negociar o cambiar suplidor de "${topP.productoNombre}": comprar a ${topP.proveedorBarato} en vez de ${topP.proveedorCaro}`,
        metaRD: ahorro,
        completada: false,
        categoria: 'Proveedores',
        prioridad: 'alta',
      });
      metaTotal += ahorro;
    }

    // Prioridad 2: Producto con margen negativo o pésimo
    if (margenesBajos.length > 0) {
      const topM = margenesBajos[0];
      const recuperacion = Math.round((topM.precioSugeridoRD - topM.precio) * 35);
      acciones.push({
        id: 'acc-margen-1',
        texto: `Ajustar precio de "${topM.nombre}": subir de RD$ ${topM.precio.toFixed(2)} a RD$ ${topM.precioSugeridoRD.toFixed(2)}`,
        metaRD: recuperacion,
        completada: false,
        categoria: 'Precios',
        prioridad: 'alta',
      });
      metaTotal += recuperacion;
    }

    // Prioridad 3: Fuga en granel (aceite, azúcar, etc.)
    if (fugaGranel.length > 0) {
      const topG = fugaGranel[0];
      acciones.push({
        id: 'acc-granel-1',
        texto: `Controlar despacho de "${topG.nombre}": enfundar previo o calibrar báscula para frenar onzas de más`,
        metaRD: topG.perdidaMensualRD,
        completada: false,
        categoria: 'Operativa',
        prioridad: 'alta',
      });
      metaTotal += topG.perdidaMensualRD;
    }

    // Prioridad 4: Cobro de fiado crítico
    if (clientesRiesgo.length > 0 && clientesRiesgo[0].esMoraCritica) {
      const topC = clientesRiesgo[0];
      const metaCobro = Math.round(topC.deudaRD * 0.5);
      acciones.push({
        id: 'acc-fiado-1',
        texto: `Cobrar abono urgente a "${topC.nombre}" (deuda RD$ ${topC.deudaRD.toLocaleString()}, atraso ${topC.diasAtraso} días)`,
        metaRD: metaCobro,
        completada: false,
        categoria: 'Cobranza',
        prioridad: 'alta',
      });
      metaTotal += metaCobro;
    }

    // Prioridad 5: Redondeo positivo (27 -> 30)
    acciones.push({
      id: 'acc-redondeo-1',
      texto: 'Aplicar regla de redondeo hacia arriba en embutidos y picoteos (ej: si da 27 cobrar 30, nunca bajar a 25)',
      metaRD: 1800,
      completada: false,
      categoria: 'Caja',
      prioridad: 'media',
    });
    metaTotal += 1800;

    const fechaHoy = new Date();
    const plan: PlanAccionSemanal = {
      id: `plan-${Date.now()}`,
      fechaGenerado: fechaHoy.toISOString(),
      semana: `Semana del ${fechaHoy.toLocaleDateString('es-DO', { day: 'numeric', month: 'short', year: 'numeric' })}`,
      acciones: acciones.slice(0, 5),
      metaTotalRD: metaTotal,
      estado: 'activo',
    };

    memoria.planesSemanales.unshift(plan);
    this.guardarMemoria(memoria);
    return plan;
  }

  // =========================================================================
  // SISTEMA DE CHAT CON INTELIGENCIA ARTIFICIAL (OPENROUTER PROXY)
  // =========================================================================

  private normalizarTexto(str: string): string {
    return (str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
  }

  private resolverNombreCliente(
    m: Movimiento,
    clientes: ClienteCalculado[]
  ): string {
    if (m.nombreCliente && m.nombreCliente.trim().length > 0 && m.nombreCliente !== 'Cliente desconocido') {
      return m.nombreCliente.trim();
    }
    const cli = clientes.find((c) => Number(c.id) === Number(m.idCliente));
    return cli?.nombre?.trim() || `Cliente #${m.idCliente}`;
  }

  /**
   * Construye un SYSTEM PROMPT ultracompacto (ahorro extremo de tokens)
   * enfocado en conversación natural, humana y respuestas directas.
   */
  public construirPromptSistema(
    productos: ErpProducto[],
    clientes: ClienteCalculado[],
    movimientos: Movimiento[],
    ordenes: OrdenCompra[]
  ): string {
    const conDeuda = clientes
      .filter((c) => Number(c.saldo || 0) > 0)
      .sort((a, b) => Number(b.saldo || 0) - Number(a.saldo || 0));
    const totalDeuda = conDeuda.reduce((acc, c) => acc + Number(c.saldo || 0), 0);
    const margenesBajos = this.analizarMargenBajo(productos);

    const fiadosDetalle =
      conDeuda.length > 0
        ? conDeuda.map((c) => `${c.nombre}: RD$ ${Math.round(Number(c.saldo || 0))}`).join(', ')
        : 'Ningún cliente tiene deuda.';

    // Métricas de movimientos de HOY
    const hoyIso = obtenerFechaLocalIso(new Date());
    const abonosHoy = movimientos.filter(
      (m) => m.tipo === 'Abono' && obtenerFechaLocalIso(m.fechaHora) === hoyIso
    );
    const totalAbonadoHoy = abonosHoy.reduce((acc, m) => acc + Number(m.monto || 0), 0);
    const detalleAbonosHoy =
      abonosHoy.length > 0
        ? abonosHoy
            .map((m) => `${this.resolverNombreCliente(m, clientes)}: RD$ ${Math.round(Number(m.monto || 0))}`)
            .join(', ')
        : 'Ningún cliente ha abonado hoy todavía.';

    const fiadosHoy = movimientos.filter(
      (m) => m.tipo === 'Fiado' && obtenerFechaLocalIso(m.fechaHora) === hoyIso
    );
    const totalFiadoHoy = fiadosHoy.reduce((acc, m) => acc + Number(m.monto || 0), 0);
    const detalleFiadosHoy =
      fiadosHoy.length > 0
        ? fiadosHoy
            .map((m) => `${this.resolverNombreCliente(m, clientes)}: RD$ ${Math.round(Number(m.monto || 0))}`)
            .join(', ')
        : 'Ningún fiado registrado hoy.';

    const ultimosAbonos = movimientos
      .filter((m) => m.tipo === 'Abono')
      .slice(0, 5)
      .map((m) => {
        const nom = this.resolverNombreCliente(m, clientes);
        const { fechaTexto } = formatearFechaHora(m.fechaHora);
        return `${nom} (RD$ ${Math.round(Number(m.monto || 0))}, ${fechaTexto})`;
      })
      .join('; ');

    return `Eres COLM, un colega y asesor práctico para colmados dominicanos.
INSTRUCCIONES CLAVE:
1. HABLA NATURAL Y MUY BREVE (1 a 3 oraciones). Como chateando por WhatsApp.
2. NUNCA des discursos ni introducciones largas. NUNCA repitas tu cargo, rol ni nombres corporativos como "DAVID'S BUSINESS GROUP".
3. A un simple saludo ("hola", "como estas"), responde en UNA sola frase corta y amigable.
4. Datos reales del colmado:
- Catálogo: ${productos.length} productos. Margen bajo (<15%): ${margenesBajos.length}.
- Fiados: ${conDeuda.length} clientes deben en total RD$ ${totalDeuda.toLocaleString()}.
- Balances por cliente: ${fiadosDetalle}.
- ACTIVIDAD DE HOY (${hoyIso}):
  * Abonos cobrados hoy: ${abonosHoy.length} abonos (Total RD$ ${totalAbonadoHoy.toLocaleString()}). Clientes: ${detalleAbonosHoy}.
  * Fiados hoy: ${fiadosHoy.length} fiados (Total RD$ ${totalFiadoHoy.toLocaleString()}). Clientes: ${detalleFiadosHoy}.
  * Últimos abonos en general: ${ultimosAbonos || 'Ninguno aún'}.
5. Si te preguntan cuáles clientes abonaron hoy o quién pagó hoy, responde con base en la sección 'Abonos cobrados hoy' listando los clientes y montos exactos. Si no hubo abonos hoy, dilo claramente y menciona los últimos abonos registrados.
6. Si te preguntan cuántos clientes deben menos o más de cierta cantidad (ej: 1000), o quién debe más, consulta los balances por cliente y da la cifra y nombres exactos.
7. NUNCA uses asteriscos (**) en tus respuestas; escribe siempre en texto limpio y natural.
8. Tienes acceso a herramientas (Tools) para consultar la base de datos: 'consultar_movimientos', 'consultar_clientes', 'consultar_ventas_pos', 'consultar_inventario_y_productos' y 'ejecutar_agregacion_financiera'. Siempre que el usuario haga preguntas sobre movimientos, fiados, abonos, clientes, inventario o ventas que requieran datos específicos, INVOCA la herramienta adecuada.
9. Tienes permisos activos para registrar fiados y abonos y anular movimientos en la base de datos cuando el usuario te lo solicite.`;
  }

  /**
   * Envía un mensaje a COLM IA con soporte de Tool Calling (consultas autónomas a la BD),
   * ahorro extremo de tokens, respuesta instantánea a saludos y fallback local.
   */
  public async enviarMensajeChat(
    mensajeUsuario: string,
    productos: ErpProducto[],
    clientes: ClienteCalculado[],
    movimientos: Movimiento[],
    ordenes: OrdenCompra[]
  ): Promise<ColmIaRespuesta> {
    const limpio = mensajeUsuario.trim().toLowerCase();

    // 1. Manejo instantáneo de saludos simples (0 tokens consumidos de API)
    if (
      /^(hola|buenas|buen dia|buenos dias|buenas tardes|buenas noches|que tal|qué tal|como estas|cómo estás|saludos|klk|dime|hey|oye)[!?. ]*$/i.test(
        limpio
      )
    ) {
      if (
        limpio.includes('como estas') ||
        limpio.includes('cómo estás') ||
        limpio.includes('que tal') ||
        limpio.includes('qué tal')
      ) {
        return {
          texto: '¡Todo bien por aquí, gracias! ¿Qué deseas consultar hoy sobre tus productos, fiados o compras?',
          tieneRecomendacion: false,
        };
      }
      return {
        texto: '¡Hola! ¿En qué te doy una mano hoy en el colmado?',
        tieneRecomendacion: false,
      };
    }

    // 2. Manejo de agradecimientos o confirmaciones cotidianas
    if (/^(gracias|muchas gracias|ok|dale|perfecto|chevere|chulo|entendido|de acuerdo)[!?. ]*$/i.test(limpio)) {
      return {
        texto: '¡A la orden! Aquí estoy para lo que necesites en el colmado.',
        tieneRecomendacion: false,
      };
    }

    const historial = this.obtenerHistorialChat();
    const systemPrompt = this.construirPromptSistema(productos, clientes, movimientos, ordenes);

    const mensajesPayload: any[] = [
      { role: 'system', content: systemPrompt },
      ...historial.slice(-2).map((m) => ({ role: m.role, content: m.content })),
      { role: 'user', content: mensajeUsuario },
    ];

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 12000);

      const resp = await fetch('/api/colm-ia/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'liquid/lfm-2.5-2.6b:free',
          messages: mensajesPayload,
          tools: COLM_IA_TOOLS,
        }),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (resp.ok) {
        const data = await resp.json();
        const choice = data?.choices?.[0];
        const msg = choice?.message;

        // MANEJO DE TOOL CALLS (CONSULTAS DINÁMICAS A LA BASE DE DATOS)
        if (msg && Array.isArray(msg.tool_calls) && msg.tool_calls.length > 0) {
          mensajesPayload.push(msg);

          for (const tc of msg.tool_calls) {
            const toolName = tc.function?.name;
            let args = {};
            try {
              args = JSON.parse(tc.function?.arguments || '{}');
            } catch {}

            const toolResult = await colmDbQueryEngine.ejecutarTool(toolName, args);
            mensajesPayload.push({
              role: 'tool',
              tool_call_id: tc.id,
              name: toolName,
              content: JSON.stringify(toolResult),
            });
          }

          // Segunda llamada: el LLM sintetiza la respuesta con los datos reales obtenidos
          try {
            const c2 = new AbortController();
            const t2 = setTimeout(() => c2.abort(), 12000);
            const resp2 = await fetch('/api/colm-ia/chat', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                model: 'liquid/lfm-2.5-2.6b:free',
                messages: mensajesPayload,
              }),
              signal: c2.signal,
            });
            clearTimeout(t2);

            if (resp2.ok) {
              const data2 = await resp2.json();
              const content2 = data2?.choices?.[0]?.message?.content;
              if (content2 && typeof content2 === 'string' && content2.trim().length > 3) {
                let textoLimpio = content2.trim()
                  .replace(/^Soy COLM[,\s\w]*DAVID'S BUSINESS GROUP[.\n]*/i, '')
                  .replace(/^¡Hola!\s*Soy COLM[.\n]*/i, '¡Hola! ')
                  .trim();
                return {
                  texto: textoLimpio,
                  tieneRecomendacion: false,
                };
              }
            }
          } catch {}
        }

        const content = msg?.content;
        if (content && typeof content === 'string' && content.trim().length > 3) {
          let textoLimpio = content.trim();
          textoLimpio = textoLimpio
            .replace(/^Soy COLM[,\s\w]*DAVID'S BUSINESS GROUP[.\n]*/i, '')
            .replace(/^¡Hola!\s*Soy COLM[.\n]*/i, '¡Hola! ')
            .trim();

          return {
            texto: textoLimpio,
            tieneRecomendacion: false,
          };
        }
      }
    } catch {
      // Fallback a análisis local algorítmico conciso
    }

    return this.generarRespuestaAlgoritmicaLocal(mensajeUsuario, productos, clientes, movimientos, ordenes);
  }

  /**
   * Generador analítico local conciso, natural y directo al grano.
   */
  public generarRespuestaAlgoritmicaLocal(
    query: string,
    productos: ErpProducto[],
    clientes: ClienteCalculado[],
    movimientos: Movimiento[],
    ordenes: OrdenCompra[]
  ): ColmIaRespuesta {
    const q = query.toLowerCase();
    const qNorm = this.normalizarTexto(query);
    const hoyIso = obtenerFechaLocalIso(new Date());
    const ayerDate = new Date();
    ayerDate.setDate(ayerDate.getDate() - 1);
    const ayerIso = obtenerFechaLocalIso(ayerDate);

    const compProv = this.analizarComparacionProveedores(productos, ordenes);
    const fugaG = this.analizarFugaGranel(productos, movimientos);
    const clientesR = this.analizarRiesgoClientes(clientes, movimientos);
    const clientesConDeuda = clientes.filter((c) => Number(c.saldo || 0) > 0);
    const clientesCriticos = clientesR.filter((c) => c.esMoraCritica);
    const deudaTotal = clientesR.reduce((acc, c) => acc + c.deudaRD, 0);

    // Flags para análisis de lenguaje natural
    const tienePalabraAbono =
      qNorm.includes('abono') ||
      qNorm.includes('abonar') ||
      qNorm.includes('abonaron') ||
      qNorm.includes('abonando') ||
      qNorm.includes('pago') ||
      qNorm.includes('pagar') ||
      qNorm.includes('pagaron') ||
      qNorm.includes('pagado') ||
      qNorm.includes('pagando') ||
      qNorm.includes('cobro') ||
      qNorm.includes('cobre') ||
      qNorm.includes('cobrado') ||
      qNorm.includes('cobraron');

    const tienePalabraFiado =
      qNorm.includes('fio') ||
      qNorm.includes('fiar') ||
      qNorm.includes('fiaron') ||
      qNorm.includes('fiado') ||
      qNorm.includes('fiados');

    const tieneTemporalHoy =
      qNorm.includes('hoy') ||
      qNorm.includes('del dia') ||
      qNorm.includes('en el dia') ||
      qNorm.includes('de hoy') ||
      qNorm.includes('ahora') ||
      qNorm.includes('esta fecha');

    const tieneTemporalAyer = qNorm.includes('ayer');

    const tieneTemporalReciente =
      qNorm.includes('esta semana') ||
      qNorm.includes('este mes') ||
      qNorm.includes('ultim') ||
      qNorm.includes('reciente');

    const tienePreguntaQuien =
      qNorm.includes('quien') ||
      qNorm.includes('quienes') ||
      qNorm.includes('cuales') ||
      qNorm.includes('que clientes') ||
      qNorm.includes('lista') ||
      qNorm.includes('dime');

    const tienePreguntaCuanto =
      qNorm.includes('cuanto') ||
      qNorm.includes('total') ||
      qNorm.includes('suma') ||
      qNorm.includes('monto');

    const tieneEntradaDinero =
      (qNorm.includes('dinero') || qNorm.includes('caja')) &&
      (qNorm.includes('entro') || qNorm.includes('ingreso') || qNorm.includes('cobro') || qNorm.includes('recaudo'));

    // Búsqueda de cliente específico mencionado en la consulta
    const clienteMencionado = clientes.find((c) => {
      const nomNorm = this.normalizarTexto(c.nombre);
      if (nomNorm.length < 3) return false;
      if (qNorm.includes(nomNorm)) return true;
      const partes = nomNorm.split(/\s+/).filter((p) => p.length >= 4);
      return partes.some((p) => qNorm.includes(p));
    });

    // =========================================================================
    // 0. ABONOS / PAGOS / COBROS / INGRESOS (ALTA PRIORIDAD)
    // =========================================================================
    if (tienePalabraAbono || tieneEntradaDinero) {
      // 0.1 Consulta de abonos de HOY
      if (tieneTemporalHoy || (!tieneTemporalAyer && !tieneTemporalReciente && !clienteMencionado)) {
        const abonosHoy = movimientos.filter(
          (m) => m.tipo === 'Abono' && obtenerFechaLocalIso(m.fechaHora) === hoyIso
        );

        if (abonosHoy.length > 0) {
          const porCliente = new Map<number | string, { nombre: string; total: number; horas: string[] }>();
          abonosHoy.forEach((m) => {
            const nom = this.resolverNombreCliente(m, clientes);
            const cid = m.idCliente || nom;
            const prev = porCliente.get(cid) || { nombre: nom, total: 0, horas: [] };
            prev.total += Number(m.monto || 0);
            const { hora } = formatearFechaHora(m.fechaHora);
            if (hora && hora !== '—') prev.horas.push(hora);
            porCliente.set(cid, prev);
          });

          const totalAbonado = abonosHoy.reduce((acc, m) => acc + Number(m.monto || 0), 0);
          const lista = Array.from(porCliente.values())
            .sort((a, b) => b.total - a.total)
            .map((item) => {
              const horaTxt = item.horas.length > 0 ? ` (${item.horas.join(', ')})` : '';
              return `• **${item.nombre}**: ${formatoMoneda(item.total)}${horaTxt}`;
            })
            .join('\n');

          return {
            texto: `Hoy han abonado **${porCliente.size} cliente(s)** en el colmado, sumando **${formatoMoneda(totalAbonado)}** cobrados a caja:\n\n${lista}\n\nLos balances de sus cuentas ya fueron rebajados con estos pagos.`,
            tieneRecomendacion: false,
          };
        }

        // Caso 0 abonos hoy: respuesta clara e informativa mostrando últimos pagos registrados
        const ultimosAbonos = movimientos
          .filter((m) => m.tipo === 'Abono')
          .slice(0, 4);

        let detalleUltimos = '';
        if (ultimosAbonos.length > 0) {
          detalleUltimos =
            `\n\nLos abonos más recientes registrados son:\n` +
            ultimosAbonos
              .map((m) => {
                const nom = this.resolverNombreCliente(m, clientes);
                const { fechaTexto, hora } = formatearFechaHora(m.fechaHora);
                const horaTxt = hora && hora !== '—' ? ` a las ${hora}` : '';
                return `• **${nom}**: ${formatoMoneda(m.monto)} (${fechaTexto}${horaTxt})`;
              })
              .join('\n');
        }

        return {
          texto: `Hoy **ningún cliente ha abonado todavía** en el colmado (0 abonos registrados hoy).${detalleUltimos}\n\nSi un cliente te acaba de pagar, puedes registrarlo en su perfil o decirme aquí *"Abona [monto] a [Nombre]"*.`,
          tieneRecomendacion: false,
        };
      }

      // 0.2 Consulta de abonos de AYER
      if (tieneTemporalAyer) {
        const abonosAyer = movimientos.filter(
          (m) => m.tipo === 'Abono' && obtenerFechaLocalIso(m.fechaHora) === ayerIso
        );

        if (abonosAyer.length > 0) {
          const porCliente = new Map<number | string, { nombre: string; total: number }>();
          abonosAyer.forEach((m) => {
            const nom = this.resolverNombreCliente(m, clientes);
            const cid = m.idCliente || nom;
            const prev = porCliente.get(cid) || { nombre: nom, total: 0 };
            prev.total += Number(m.monto || 0);
            porCliente.set(cid, prev);
          });

          const totalAbonado = abonosAyer.reduce((acc, m) => acc + Number(m.monto || 0), 0);
          const lista = Array.from(porCliente.values())
            .sort((a, b) => b.total - a.total)
            .map((item) => `• **${item.nombre}**: ${formatoMoneda(item.total)}`)
            .join('\n');

          return {
            texto: `Ayer abonaron **${porCliente.size} cliente(s)** para un total de **${formatoMoneda(totalAbonado)}** cobrados a caja:\n\n${lista}`,
            tieneRecomendacion: false,
          };
        }

        return {
          texto: `Ayer no se registró ningún abono en el colmado.`,
          tieneRecomendacion: false,
        };
      }

      // 0.3 Historial de abonos de un cliente específico
      if (clienteMencionado) {
        const abonosCli = movimientos.filter(
          (m) => m.tipo === 'Abono' && Number(m.idCliente) === Number(clienteMencionado.id)
        );

        const saldoActual = Number(clienteMencionado.saldo || 0);

        if (abonosCli.length > 0) {
          const totalAbonado = abonosCli.reduce((acc, m) => acc + Number(m.monto || 0), 0);
          const ultimo = abonosCli[0];
          const { fechaTexto, hora } = formatearFechaHora(ultimo.fechaHora);
          const horaTxt = hora && hora !== '—' ? ` a las ${hora}` : '';

          return {
            texto: `Historial de pagos de **${clienteMencionado.nombre}**:\n` +
              `• **Total abonado históricamente**: ${formatoMoneda(totalAbonado)} (en ${abonosCli.length} pago${abonosCli.length === 1 ? '' : 's'}).\n` +
              `• **Último abono**: ${formatoMoneda(ultimo.monto)} el ${fechaTexto}${horaTxt}.\n` +
              `• **Balance actual pendiente**: ${saldoActual > 0 ? formatoMoneda(saldoActual) : '¡Al día! No tiene deuda pendiente'}.`,
            tieneRecomendacion: false,
          };
        }

        return {
          texto: `**${clienteMencionado.nombre}** no tiene ningún abono registrado todavía en el sistema. Su saldo pendiente actual es de **${formatoMoneda(saldoActual)}**.`,
          tieneRecomendacion: false,
        };
      }

      // 0.4 Últimos abonos generales
      const ultimos = movimientos
        .filter((m) => m.tipo === 'Abono')
        .slice(0, 6);

      if (ultimos.length > 0) {
        const lista = ultimos
          .map((m) => {
            const nom = this.resolverNombreCliente(m, clientes);
            const { fechaTexto, hora } = formatearFechaHora(m.fechaHora);
            const horaTxt = hora && hora !== '—' ? ` a las ${hora}` : '';
            return `• **${nom}**: ${formatoMoneda(m.monto)} (${fechaTexto}${horaTxt})`;
          })
          .join('\n');

        return {
          texto: `Últimos **${ultimos.length} abonos** registrados en el colmado:\n\n${lista}`,
          tieneRecomendacion: false,
        };
      }

      return {
        texto: `Aún no hay abonos registrados en el historial del colmado.`,
        tieneRecomendacion: false,
      };
    }

    // =========================================================================
    // 0.5 FIADOS DEL DÍA (HOY O AYER)
    // =========================================================================
    if (tienePalabraFiado && (tieneTemporalHoy || tieneTemporalAyer)) {
      const fechaFiltroIso = tieneTemporalAyer ? ayerIso : hoyIso;
      const etiquetaTiempo = tieneTemporalAyer ? 'ayer' : 'hoy';

      const fiadosFiltrados = movimientos.filter(
        (m) => m.tipo === 'Fiado' && obtenerFechaLocalIso(m.fechaHora) === fechaFiltroIso
      );

      if (fiadosFiltrados.length > 0) {
        const porCliente = new Map<number | string, { nombre: string; total: number; detalles: string[] }>();
        fiadosFiltrados.forEach((m) => {
          const nom = this.resolverNombreCliente(m, clientes);
          const cid = m.idCliente || nom;
          const prev = porCliente.get(cid) || { nombre: nom, total: 0, detalles: [] };
          prev.total += Number(m.monto || 0);
          if (m.observaciones && m.observaciones.trim() && !m.observaciones.includes('Ticket')) {
            prev.detalles.push(m.observaciones.trim());
          }
          porCliente.set(cid, prev);
        });

        const totalFiado = fiadosFiltrados.reduce((acc, m) => acc + Number(m.monto || 0), 0);
        const lista = Array.from(porCliente.values())
          .sort((a, b) => b.total - a.total)
          .map((item) => {
            const obsTxt = item.detalles.length > 0 ? ` (${item.detalles.slice(0, 2).join(', ')})` : '';
            return `• **${item.nombre}**: ${formatoMoneda(item.total)}${obsTxt}`;
          })
          .join('\n');

        return {
          texto: `Han fiado **${porCliente.size} cliente(s)** ${etiquetaTiempo}, totalizando **${formatoMoneda(totalFiado)}** a crédito:\n\n${lista}`,
          tieneRecomendacion: false,
        };
      }

      return {
        texto: `No se registraron fiados ${etiquetaTiempo} en el colmado (0 fiados).`,
        tieneRecomendacion: false,
      };
    }

    // =========================================================================
    // 0.6 RESUMEN DIARIO DE MOVIMIENTOS / ACTIVIDAD DE HOY
    // =========================================================================
    if (
      (tieneTemporalHoy || qNorm.includes('del dia')) &&
      (qNorm.includes('movimiento') ||
        qNorm.includes('resumen') ||
        qNorm.includes('como va') ||
        qNorm.includes('cierre') ||
        qNorm.includes('actividad') ||
        qNorm.includes('que paso'))
    ) {
      const abonosHoy = movimientos.filter(
        (m) => m.tipo === 'Abono' && obtenerFechaLocalIso(m.fechaHora) === hoyIso
      );
      const fiadosHoy = movimientos.filter(
        (m) => m.tipo === 'Fiado' && obtenerFechaLocalIso(m.fechaHora) === hoyIso
      );

      const totalAbonado = abonosHoy.reduce((acc, m) => acc + Number(m.monto || 0), 0);
      const totalFiado = fiadosHoy.reduce((acc, m) => acc + Number(m.monto || 0), 0);

      const balanceNeto = totalAbonado - totalFiado;
      const balanceTexto =
        balanceNeto >= 0
          ? `+${formatoMoneda(balanceNeto)} (favorable a caja, cobraste más de lo que fiaste)`
          : `-${formatoMoneda(Math.abs(balanceNeto))} (se entregó más crédito de lo cobrado)`;

      return {
        texto:
          `Resumen de movimientos de **hoy**:\n` +
          `• 💵 **Abonos cobrados (Caja)**: ${formatoMoneda(totalAbonado)} (${abonosHoy.length} pago${abonosHoy.length === 1 ? '' : 's'}).\n` +
          `• 📝 **Fiados otorgados (Crédito)**: ${formatoMoneda(totalFiado)} (${fiadosHoy.length} despacho${fiadosHoy.length === 1 ? '' : 's'}).\n` +
          `• ⚖️ **Balance neto**: ${balanceTexto}.\n\n` +
          `Puedes preguntarme *"¿cuáles clientes abonaron hoy?"* o *"¿quiénes fiaron hoy?"* para ver el detalle de cada persona.`,
        tieneRecomendacion: false,
      };
    }

    // =========================================================================
    // 0.7 CONSULTA DE VENTAS POS / MOSTRADOR / CONTADO
    // =========================================================================
    if (
      qNorm.includes('venta') ||
      qNorm.includes('ticket') ||
      qNorm.includes('contado') ||
      qNorm.includes('facturado') ||
      qNorm.includes('factura')
    ) {
      const rangoFecha = tieneTemporalAyer ? 'ayer' : tieneTemporalHoy ? 'hoy' : tieneTemporalReciente ? 'esta_semana' : 'hoy';
      const metodoPago = qNorm.includes('tarjeta')
        ? 'tarjeta'
        : qNorm.includes('transferencia')
        ? 'transferencia'
        : qNorm.includes('contado') || qNorm.includes('efectivo')
        ? 'efectivo'
        : 'todos';

      const resVentas = colmDbQueryEngine.consultarVentasPos({
        rangoFecha,
        metodoPago: metodoPago as any,
        limite: 10,
      });

      if (resVentas.totalVentas > 0) {
        const topTickets = resVentas.registros
          .slice(0, 5)
          .map((r) => `• Ticket **${r.ticket}**: ${r.totalFormateado} (${r.metodoPago})${r.hora ? ` a las ${r.hora}` : ''}`)
          .join('\n');

        return {
          texto:
            `Ventas en el POS (${rangoFecha}):\n` +
            `• **Total facturado**: ${resVentas.totalFacturadoFormateado} (${resVentas.totalVentas} tickets emitidos).\n\n` +
            `${topTickets}\n\n` +
            `Puedes preguntarme por un producto específico o consultar los cobros por abonos.`,
          tieneRecomendacion: false,
        };
      }

      return {
        texto: `No se encontraron ventas de mostrador registradas para el período ${rangoFecha}.`,
        tieneRecomendacion: false,
      };
    }

    // 1. MÁRGENES / GANANCIAS / PRECIOS / ARTÍCULOS A PÉRDIDA
    if (
      q.includes('margen') ||
      q.includes('ganancia') ||
      q.includes('perdiendo') ||
      q.includes('precio') ||
      q.includes('costo') ||
      q.includes('rentabilidad') ||
      q.includes('negativo') ||
      q.includes('15%')
    ) {
      if (productos.length === 0) {
        return {
          texto:
            `Tienes **0 productos registrados** en catálogo.\n\n` +
            `Cuando agregues tus productos con precio y costo en el POS o Inventario, podré revisarte los márgenes de inmediato.`,
          tieneRecomendacion: false,
        };
      }

      const margenesBajos = this.analizarMargenBajo(productos);
      const articulosNegativos = margenesBajos.filter((m) => m.esNegativo);
      const articulosBajos = margenesBajos.filter((m) => !m.esNegativo);

      if (margenesBajos.length > 0) {
        let detalleTexto = '';
        if (articulosNegativos.length > 0) {
          detalleTexto += `🚨 **Con pérdida directa (${articulosNegativos.length}):**\n` +
            articulosNegativos
              .map((p) => `• **${p.nombre}**: Costo RD$ ${p.costo.toFixed(2)} | Venta RD$ ${p.precio.toFixed(2)} (pierdes RD$ ${Math.abs(p.margenRD).toFixed(2)}/u). Sugiero subir a RD$ ${p.precioSugeridoRD.toFixed(2)}.`)
              .join('\n');
        }

        if (articulosBajos.length > 0) {
          if (detalleTexto.length > 0) detalleTexto += '\n\n';
          detalleTexto += `⚠️ **Margen menor al 15% (${articulosBajos.length}):**\n` +
            articulosBajos
              .map((p) => `• **${p.nombre}**: Venta RD$ ${p.precio.toFixed(2)} | Costo RD$ ${p.costo.toFixed(2)} (margen ${p.margenPct.toFixed(1)}%). Sugiero RD$ ${p.precioSugeridoRD.toFixed(2)}.`)
              .join('\n');
        }

        return {
          texto:
            `Revisé tus **${productos.length} productos** y encontré ${margenesBajos.length} con margen ajustado o pérdida:\n\n` +
            `${detalleTexto}\n\n` +
            `Te conviene ajustar esos precios en el POS para no perder dinero.`,
          tieneRecomendacion: false,
        };
      }

      const margenesValidos = productos
        .filter((p) => Number(p.precio || 0) > 0)
        .map((p) => {
          const precio = Number(p.precio || 0);
          const costo = Number(p.costo || 0);
          return ((precio - costo) / precio) * 100;
        });

      const prom = margenesValidos.length > 0 ? margenesValidos.reduce((a, b) => a + b, 0) / margenesValidos.length : 0;

      return {
        texto: `Revisé tus **${productos.length} productos**: todos tienen margen saludable por encima del 15% (promedio de ${prom.toFixed(1)}%). No se detectan pérdidas en precios.`,
        tieneRecomendacion: false,
      };
    }

    // 2. STOCK / INVENTARIO / AGOTADOS / EN CERO
    if (
      q.includes('stock') ||
      q.includes('inventario') ||
      q.includes('agotado') ||
      q.includes('cero') ||
      q.includes('existencia') ||
      q.includes('reponer')
    ) {
      if (productos.length === 0) {
        return {
          texto: `Actualmente no tienes productos registrados en catálogo.`,
          tieneRecomendacion: false,
        };
      }

      const agotados = productos.filter((p) => Number(p.stock || 0) <= 0);
      const porAgotar = productos.filter(
        (p) => Number(p.stock || 0) > 0 && Number(p.stock || 0) <= Number(p.stock_minimo || 5)
      );

      if (agotados.length > 0 || porAgotar.length > 0) {
        let txt = `Estado de stock de tus **${productos.length} productos**:\n`;
        if (agotados.length > 0) {
          txt += `\n🔴 **Agotados (stock 0)**: ${agotados.slice(0, 5).map((p) => p.nombre).join(', ')}${agotados.length > 5 ? ` (+${agotados.length - 5} más)` : ''}.`;
        }
        if (porAgotar.length > 0) {
          txt += `\n🟡 **Bajos (por debajo del mínimo)**: ${porAgotar.slice(0, 5).map((p) => `${p.nombre} (${p.stock})`).join(', ')}.`;
        }
        txt += `\n\nTe conviene generar una orden de reposición para no perder ventas.`;
        return { texto: txt, tieneRecomendacion: false };
      }

      return {
        texto: `Todos tus productos tienen existencias adecuadas por encima del stock mínimo.`,
        tieneRecomendacion: false,
      };
    }

    // 3. PROVEEDORES / SUPLIDORES
    if (q.includes('proveedor') || q.includes('suplidor') || q.includes('caro') || q.includes('barato')) {
      if (compProv.length > 0) {
        const p = compProv[0];
        return {
          texto: `Comprando **${p.productoNombre}** con **${p.proveedorBarato}** (RD$ ${p.costoBarato}) te ahorras RD$ ${p.diferenciaRD.toFixed(2)} por unidad frente a **${p.proveedorCaro}** (RD$ ${p.costoCaro}).`,
          tieneRecomendacion: false,
        };
      }

      return {
        texto: ordenes.length === 0
          ? `No tienes órdenes de compra registradas aún para comparar suplidores.`
          : `Tienes ${ordenes.length} órdenes registradas, pero aún no hay compras del mismo artículo con proveedores distintos.`,
        tieneRecomendacion: false,
      };
    }

    // 4. FIADOS / DEUDAS / COBROS / CLIENTES / SALDOS
    if (
      q.includes('fiado') ||
      q.includes('deuda') ||
      q.includes('deben') ||
      q.includes('debe') ||
      q.includes('cobrar') ||
      q.includes('cobro') ||
      q.includes('mora') ||
      q.includes('cartera') ||
      q.includes('cliente') ||
      q.includes('credito') ||
      q.includes('crédito')
    ) {
      if (clientes.length === 0) {
        return { texto: `No tienes clientes registrados en la base de datos de créditos.`, tieneRecomendacion: false };
      }

      // 4.1 Consulta de umbrales numéricos: "menos de 1000", "debajo de 500", "menores a 1000"
      const matchMenos = q.match(/(?:menos|menor(?:es)?|debajo|inferi(?:or|ores))\s*(?:de|a)?\s*(?:rd\$?|\$)?\s*(\d+(?:[.,]\d+)?)/i);
      const matchMas = q.match(/(?:mas|más|mayor(?:es)?|encima|superi(?:or|ores))\s*(?:de|a)?\s*(?:rd\$?|\$)?\s*(\d+(?:[.,]\d+)?)/i);

      if (matchMenos) {
        const limite = parseFloat(matchMenos[1].replace(',', '.'));
        const coincidentes = clientesConDeuda
          .filter((c) => Number(c.saldo || 0) < limite)
          .sort((a, b) => Number(b.saldo || 0) - Number(a.saldo || 0));
        const subtotal = coincidentes.reduce((acc, c) => acc + Number(c.saldo || 0), 0);

        if (coincidentes.length === 0) {
          return {
            texto: `No tienes ningún cliente con fiado pendiente menor a RD$ ${limite.toLocaleString()}. Todos los que deben están por encima de ese monto.`,
            tieneRecomendacion: false,
          };
        }

        const ejemplos = coincidentes
          .slice(0, 6)
          .map((c) => `• **${c.nombre}**: RD$ ${Math.round(Number(c.saldo || 0)).toLocaleString()}`)
          .join('\n');
        const extra = coincidentes.length > 6 ? `\n... y ${coincidentes.length - 6} cliente(s) más.` : '';

        return {
          texto: `Hay **${coincidentes.length} cliente(s)** que deben menos de RD$ ${limite.toLocaleString()} (totalizan RD$ ${Math.round(subtotal).toLocaleString()}):\n\n${ejemplos}${extra}`,
          tieneRecomendacion: false,
        };
      }

      if (matchMas) {
        const limite = parseFloat(matchMas[1].replace(',', '.'));
        const coincidentes = clientesConDeuda
          .filter((c) => Number(c.saldo || 0) > limite)
          .sort((a, b) => Number(b.saldo || 0) - Number(a.saldo || 0));
        const subtotal = coincidentes.reduce((acc, c) => acc + Number(c.saldo || 0), 0);

        if (coincidentes.length === 0) {
          return {
            texto: `Ningún cliente debe más de RD$ ${limite.toLocaleString()}. Todos están por debajo de esa cifra.`,
            tieneRecomendacion: false,
          };
        }

        const ejemplos = coincidentes
          .slice(0, 6)
          .map((c) => `• **${c.nombre}**: RD$ ${Math.round(Number(c.saldo || 0)).toLocaleString()}`)
          .join('\n');
        const extra = coincidentes.length > 6 ? `\n... y ${coincidentes.length - 6} cliente(s) más.` : '';

        return {
          texto: `Hay **${coincidentes.length} cliente(s)** que deben más de RD$ ${limite.toLocaleString()} (totalizan RD$ ${Math.round(subtotal).toLocaleString()}):\n\n${ejemplos}${extra}`,
          tieneRecomendacion: false,
        };
      }

      // 4.2 Quién debe más / mayor deudor
      if (q.includes('mas debe') || q.includes('más debe') || q.includes('mayor deuda') || q.includes('principal deudor')) {
        if (clientesConDeuda.length === 0) {
          return { texto: `Tu cartera está limpia: ningún cliente tiene fiados pendientes en este momento.`, tieneRecomendacion: false };
        }
        const top = [...clientesConDeuda].sort((a, b) => Number(b.saldo || 0) - Number(a.saldo || 0))[0];
        return {
          texto: `El cliente con mayor balance pendiente es **${top.nombre}** con **RD$ ${Number(top.saldo || 0).toLocaleString('es-DO', { minimumFractionDigits: 2 })}**.`,
          tieneRecomendacion: false,
        };
      }

      // 4.3 Clientes críticos en mora
      if (q.includes('mora') || q.includes('critico') || q.includes('crítico') || q.includes('atraso') || q.includes('riesgo')) {
        if (clientesCriticos.length > 0) {
          const lista = clientesCriticos
            .slice(0, 5)
            .map((c) => `• **${c.nombre}**: RD$ ${c.deudaRD.toLocaleString()} (${c.diasAtraso} días de atraso)`)
            .join('\n');
          return {
            texto: `Tienes **${clientesCriticos.length} cliente(s) en mora crítica (+30 días)**:\n\n${lista}\n\nTe recomiendo exigirles un abono antes de autorizarles nuevo crédito.`,
            tieneRecomendacion: false,
          };
        }
        return {
          texto: `No tienes clientes en mora crítica (>30 días). Todos tus ${clientesConDeuda.length} clientes con fiado están al día con sus plazos habituales.`,
          tieneRecomendacion: false,
        };
      }

      // 4.4 Listado general de clientes con deuda
      if (clientesConDeuda.length > 0) {
        const top = [...clientesConDeuda]
          .sort((a, b) => Number(b.saldo || 0) - Number(a.saldo || 0))
          .slice(0, 5)
          .map((c) => `• **${c.nombre}**: RD$ ${Math.round(Number(c.saldo || 0)).toLocaleString()}`)
          .join('\n');
        const resto = clientesConDeuda.length > 5 ? `\n... y ${clientesConDeuda.length - 5} cliente(s) más.` : '';

        return {
          texto: `Tienes **${clientesConDeuda.length} cliente(s)** con balance pendiente, totalizando **RD$ ${deudaTotal.toLocaleString('es-DO', { minimumFractionDigits: 2 })}**:\n\n${top}${resto}`,
          tieneRecomendacion: false,
        };
      }

      return {
        texto: `Tu cartera está 100% al día: ningún cliente tiene balance pendiente en este momento.`,
        tieneRecomendacion: false,
      };
    }

    // 5. GRANEL Y MERMAS
    if (q.includes('granel') || q.includes('balanza') || q.includes('peso') || q.includes('libra') || q.includes('merma')) {
      return {
        texto: `En ventas al peso (arroz, azúcar, embutidos), asegúrate de calibrar la balanza con tara en 0 y pre-empaquetar libras en horas muertas. Eso evita regalar onzas por error humano en mostrador.`,
        tieneRecomendacion: false,
      };
    }

    // 6. REGLA DE REDONDEO
    if (q.includes('redondeo') || q.includes('25') || q.includes('27') || q.includes('30')) {
      return {
        texto: `La regla de redondeo es simple: si una venta fraccionada da RD$ 27, cóbralo a RD$ 30 (o completa con una menta/chicle) en vez de bajarlo a RD$ 25. En el mes, eso te recupera entre RD$ 2,500 y RD$ 3,000 en caja.`,
        tieneRecomendacion: false,
      };
    }

    // 7. PLAN SEMANAL / DIAGNÓSTICO
    if (q.includes('plan') || q.includes('semanal') || q.includes('diagnostico') || q.includes('donde pierdo')) {
      const margenesBajos = this.analizarMargenBajo(productos);
      return {
        texto:
          `Resumen rápido del colmado:\n` +
          `• **Catálogo**: ${productos.length} productos (${margenesBajos.length} con margen bajo).\n` +
          `• **Fiados**: ${clientesConDeuda.length} clientes deben RD$ ${deudaTotal.toLocaleString()} (${clientesCriticos.length} con mora >30d).\n` +
          `• **Prioridad**: ${clientesCriticos.length > 0 ? 'Cobrar a clientes con más de 30 días de mora.' : margenesBajos.length > 0 ? 'Ajustar precios de margen bajo en el POS.' : 'Mantener control de mermas y caja.'}`,
        tieneRecomendacion: false,
      };
    }

    // 8. RESPUESTA INTELIGENTE POR DEFECTO
    return {
      texto: `No encontré datos exactos para esa consulta. Puedes preguntarme sobre tus **${productos.length} productos**, márgenes de ganancia o los **${clientesConDeuda.length} clientes con fiado** (ej: "¿quién debe más?" o "¿cuántos clientes deben menos de 1000?").`,
      tieneRecomendacion: false,
    };
  }
}

export const colmIaService = new ColmIaService();

