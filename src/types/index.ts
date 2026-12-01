export interface DatosColmado {
  nombre: string;
  slogan: string;
  direccion: string;
  telefono: string;
  whatsapp: string;
  horario: string;
  diasAtencion: string;
  rnc?: string;
  nota?: string;
  etiquetaCliente?: string; // Etiqueta/badge que se muestra al cliente (ej. "Cliente VIP", "Cliente Oro")
}

export interface CuentaCliente {
  id?: string; // UUID en Supabase (undefined en modo local)
  numeroCuenta: string;
  tipo: 'Principal' | 'Secundaria' | 'Ahorro';
  activa: boolean;
  createdAt?: string;
}

export interface IdentificadorCliente {
  id?: string; // UUID en Supabase
  tipo: 'QR' | 'NFC' | 'CodigoBarras';
  valor: string;
  etiqueta?: string;
  activo: boolean;
  createdAt?: string;
}

export interface Cliente {
  id: number;
  uuid?: string; // UUID en Supabase
  nombre: string;
  apodo?: string; // Sobrenombre / Apodo (ej. "Ñangon")
  telefono: string;
  email?: string; // Correo electrónico registrado para envío quincenal de reportes de deuda
  pin: string;
  saldo: number;
  limite: number;
  diasPago: string; // e.g. "15,30"
  bloqueada?: boolean;
  nfcUid?: string; // Identificador / serial de tarjeta o llavero NFC
  codigoQR?: string; // Código QR del cliente
  foto?: string; // Foto de perfil del cliente (data URL base64 o URL)
  numeroCuenta?: string; // Formato requerido: CU-27001-161001 ... CU-27001-161009, luego CU-27001-171001 ...
  cuentas?: CuentaCliente[]; // Todas las cuentas/tarjetas del cliente (tabla cuentas en Supabase)
  identificadores?: IdentificadorCliente[]; // QR/NFC/códigos de barras (tabla identificadores_cliente)
}

/**
 * Genera el número de cuenta de tarjeta según el formato solicitado:
 * Bloques de 9 clientes:
 * 1..9:   CU-27001-161001 hasta CU-27001-161009
 * 10..18: CU-27001-171001 hasta CU-27001-171009
 * 19..27: CU-27001-181001 hasta CU-27001-181009
 * Cuentas Demo:
 * En sesiones Demo o IDs de demo (>= 100), se asigna el prefijo CU-DEMO- para no mostrar secuencias reales.
 */
export function generarNumeroCuentaCliente(clienteIdOrIndex: number, isDemo = false): string {
  const num = Number(clienteIdOrIndex);
  const index = Math.max(0, isNaN(num) ? 0 : Math.floor(num - 1));
  const blockNumber = 16 + Math.floor(index / 9);
  const posInBlock = (index % 9) + 1; // 1 to 9
  const suffix = `100${posInBlock}`; // "1001" .. "1009"
  const prefix = isDemo || num >= 100 ? 'CU-DEMO' : 'CU-27001';
  return `${prefix}-${blockNumber}${suffix}`;
}

export interface Autorizado {
  id: number;
  uuid?: string;
  idCliente: number;
  nombre: string;
  parentesco: string;
  telefono?: string;
  bloqueado?: boolean;
}

export interface ItemReciboPOS {
  producto_id?: number;
  nombre: string;
  cantidad: number;
  precio_unitario: number;
}

export interface Movimiento {
  idMov: number;
  idCliente: number;
  idAutorizado: number | null;
  tipo: 'Fiado' | 'Abono';
  monto: number;
  fechaHora: string; // ISO string
  observaciones: string;
  pagado?: boolean; // True if this fiado has been fully paid (saldoPendiente === 0)
  montoPagado?: number; // Cuánto se ha abonado a este fiado específico
  saldoPendiente?: number; // Cuánto resta por pagar de este fiado
  fiadosPagadosIds?: number[]; // For Abonos, list of fiado idMovs paid with this abono
  nombreCliente?: string;
  autorizadoNombre?: string;
  autorizadoParentesco?: string;
  fechaTexto?: string;
  fechaLarga?: string;
  hora?: string;
  uuid?: string;
  codigo?: string;
  // Campos de recibo POS (cuando la venta proviene del Punto de Venta)
  ticketNumero?: string;
  metodoPago?: string;
  subtotal?: number;
  impuesto?: number;
  descuento?: number;
  montoRecibido?: number;
  cambio?: number;
  itemsCompra?: ItemReciboPOS[];
  esCompraContado?: boolean;
}

export interface ReciboExtraidoPOS {
  esVentaPos: boolean;
  ticketNumero?: string;
  metodoPago?: string;
  items: ItemReciboPOS[];
  subtotal: number;
  impuesto: number;
  descuento: number;
  total: number;
  montoRecibido?: number;
  cambio?: number;
  notaLimpia?: string;
}

/**
 * Extrae o reconstruye el desglose de productos comprados de un movimiento,
 * ya sea desde `mov.itemsCompra`, desde el historial local del POS (`mdr_ventas_history_tsx`)
 * o parseando `mov.observaciones` (compatible con sincronización remota vía Supabase).
 */
export function extraerReciboDeMovimiento(mov: Movimiento): ReciboExtraidoPOS {
  const obs = (mov.observaciones || '').trim();

  // 1. Detectar número de ticket si viene en observaciones: POS [T-0001]
  const ticketMatch = obs.match(/\[([A-Za-z0-9-]+)\]/);
  const ticketNum = mov.ticketNumero || (ticketMatch ? ticketMatch[1] : undefined);

  // 2. Detectar método de pago si viene en observaciones: POS [T-0001] (Efectivo) - ...
  const metodoMatch = obs.match(/\]\s*\(([^)]+)\)\s*-/);
  const metodoDetectado = mov.metodoPago || (metodoMatch ? metodoMatch[1].trim() : undefined);

  // 3. Si el movimiento ya trae itemsCompra directamente
  if (mov.itemsCompra && mov.itemsCompra.length > 0) {
    const calcSub = mov.itemsCompra.reduce((acc, it) => acc + it.cantidad * it.precio_unitario, 0);
    const sub = mov.subtotal !== undefined ? mov.subtotal : calcSub;
    const desc = mov.descuento !== undefined ? mov.descuento : 0;
    const imp = mov.impuesto !== undefined ? mov.impuesto : Math.max(0, mov.monto - (sub - desc));
    return {
      esVentaPos: true,
      ticketNumero: ticketNum,
      metodoPago: metodoDetectado || (mov.pagado ? 'Contado' : 'Crédito'),
      items: mov.itemsCompra,
      subtotal: sub,
      impuesto: imp,
      descuento: desc,
      total: mov.monto,
      montoRecibido: mov.montoRecibido,
      cambio: mov.cambio,
    };
  }

  // 4. Buscar en mdr_ventas_history_tsx por número de ticket o coincidencia de cliente + fecha/monto
  if (typeof localStorage !== 'undefined') {
    try {
      const rawVentas = localStorage.getItem('mdr_ventas_history_tsx');
      if (rawVentas) {
        const ventas = JSON.parse(rawVentas);
        if (Array.isArray(ventas)) {
          const found = ventas.find((v: any) => {
            if (ticketNum && v.numero_ticket === ticketNum) return true;
            if (
              Number(v.cliente_id) === Number(mov.idCliente) &&
              Math.abs(Number(v.total || 0) - Number(mov.monto || 0)) < 0.05 &&
              Math.abs(new Date(v.fecha).getTime() - new Date(mov.fechaHora).getTime()) < 120000
            ) {
              return true;
            }
            return false;
          });
          if (found && Array.isArray(found.items) && found.items.length > 0) {
            return {
              esVentaPos: true,
              ticketNumero: found.numero_ticket || ticketNum,
              metodoPago: found.metodo_pago || metodoDetectado || (mov.pagado ? 'Contado' : 'Crédito'),
              items: found.items.map((it: any) => ({
                producto_id: it.producto_id,
                nombre: it.nombre,
                cantidad: Number(it.cantidad || 1),
                precio_unitario: Number(it.precio_unitario || 0),
              })),
              subtotal: Number(found.subtotal ?? mov.monto),
              impuesto: Number(found.impuesto ?? 0),
              descuento: Number(found.descuento ?? 0),
              total: Number(found.total ?? mov.monto),
              montoRecibido: found.monto_recibido !== undefined ? Number(found.monto_recibido) : undefined,
              cambio: found.cambio !== undefined ? Number(found.cambio) : undefined,
            };
          }
        }
      }
    } catch {}
  }

  // 5. Parsear desde el texto de observaciones (ej: "POS [T-0001] - 2x Coca Cola 20 Oz (RD$100.00), 1x Hot dog (RD$50.00)")
  if (obs) {
    // Quitar prefijo "POS [T-0001] (Método) - " o "POS [T-0001] - "
    const cuerpo = obs.replace(/^POS\s*\[[^\]]+\]\s*(?:\([^)]+\)\s*)?-\s*/i, '').trim();
    const partes = cuerpo.split(/\s*,\s*/);
    const itemsParseados: ItemReciboPOS[] = [];

    for (const parte of partes) {
      // Formato: "2x Nombre Producto (RD$ 100.00)" o "2x Nombre Producto ($100.00)" o "2x Nombre Producto"
      const m = parte.match(/^(\d+(?:\.\d+)?)\s*x\s+(.+?)(?:\s*\((?:RD\$|\$)?\s*([\d,]+(?:\.\d+)?)\))?$/i);
      if (m) {
        const cant = parseFloat(m[1]) || 1;
        const nombreProd = m[2].trim();
        const importeLinea = m[3] ? parseFloat(m[3].replace(/,/g, '')) : 0;
        const unitario = cant > 0 && importeLinea > 0 ? Math.round((importeLinea / cant) * 100) / 100 : 0;
        itemsParseados.push({
          nombre: nombreProd,
          cantidad: cant,
          precio_unitario: unitario,
        });
      }
    }

    if (itemsParseados.length > 0) {
      const sumLineas = itemsParseados.reduce((acc, it) => acc + it.cantidad * it.precio_unitario, 0);
      const subtotalCalc = sumLineas > 0 ? sumLineas : mov.monto;
      const impuestoCalc = sumLineas > 0 && mov.monto > sumLineas ? Math.round((mov.monto - sumLineas) * 100) / 100 : 0;
      return {
        esVentaPos: true,
        ticketNumero: ticketNum,
        metodoPago: metodoDetectado || (mov.pagado ? 'Contado' : 'Crédito'),
        items: itemsParseados,
        subtotal: subtotalCalc,
        impuesto: impuestoCalc,
        descuento: 0,
        total: mov.monto,
      };
    }
  }

  return {
    esVentaPos: false,
    ticketNumero: ticketNum,
    metodoPago: metodoDetectado,
    items: [],
    subtotal: mov.monto,
    impuesto: 0,
    descuento: 0,
    total: mov.monto,
    notaLimpia: obs,
  };
}

/**
 * Determina si un movimiento corresponde a una compra de contado pagada en caja/POS
 * (en efectivo, tarjeta o transferencia), la cual no genera deuda crediticia y por ende
 * no debe sumarse al "Total Fiado" a crédito del cliente.
 */
export function esCompraContado(mov: Movimiento): boolean {
  if (mov.tipo !== 'Fiado') return false;
  if (mov.esCompraContado === true) return true;

  // Si tiene método de pago explícito del POS distinto de Crédito
  const metodo = (mov.metodoPago || '').trim().toLowerCase();
  if (metodo === 'efectivo' || metodo === 'tarjeta' || metodo === 'transferencia') {
    return true;
  }

  // Si las observaciones traen el método de contado del ticket POS: POS [T-0001] (Efectivo) ...
  const obs = (mov.observaciones || '').trim();
  const metodoMatch = obs.match(/\]\s*\(([^)]+)\)\s*-/);
  if (metodoMatch) {
    const met = metodoMatch[1].trim().toLowerCase();
    if (met === 'efectivo' || met === 'tarjeta' || met === 'transferencia') {
      return true;
    }
  }

  if (obs.toLowerCase().startsWith('compra de contado')) {
    return true;
  }

  return false;
}

/**
 * Determina si un movimiento es un fiado a crédito real (que generó o formó parte de la deuda).
 */
export function esFiadoReal(mov: Movimiento): boolean {
  return mov.tipo === 'Fiado' && !esCompraContado(mov);
}

/**
 * Centraliza el título principal de cada movimiento para las listas de transacciones.
 * - Fiado (crédito): "Compra a crédito"
 * - Compra de contado: "Compra al contado"
 * - Abono: "Abono en efectivo" (o "Abono en transferencia", según método)
 *
 * El detalle de los productos no se expone en la lista general para mantener una UI limpia;
 * se consulta dentro del recibo al pulsar "Ver recibo".
 */
export function getMovementTitle(mov: Movimiento): string {
  if (mov.tipo === 'Fiado') {
    const obs = (mov.observaciones || '').trim();
    if (/^pendiente de la quincena anterior/i.test(obs)) {
      return 'Pendiente de la quincena anterior';
    }
    if (esCompraContado(mov)) {
      return 'Compra al contado';
    }
    return 'Compra a crédito';
  }

  if (mov.tipo === 'Abono') {
    const obs = (mov.observaciones || '').trim();
    if (obs && /^abono\s+en\s+/i.test(obs)) {
      return obs;
    }
    const metodo = (mov.metodoPago || '').trim();
    if (metodo && metodo.toLowerCase() !== 'crédito') {
      return `Abono en ${metodo.toLowerCase()}`;
    }
    return 'Abono en efectivo';
  }

  return (mov as any).titulo || (mov.tipo === 'Fiado' ? 'Compra a crédito' : 'Abono en efectivo');
}

export type RolUsuario = 'Desarrollador' | 'Admin' | 'Supervisor' | 'Cajero';

export interface PermisosRol {
  rol: RolUsuario;
  titulo: string;
  descripcion: string;
  badgeColor: string;
  badgeBg: string;
  permisos: string[];
  nivelAcceso: 'Super' | 'Total' | 'Medio' | 'Operativo';
}

export interface Usuario {
  id: number;
  uuid?: string;
  nombre: string;
  email: string;
  password?: string;
  rol: RolUsuario | string;
  activo: boolean;
  telefono?: string;
  cargo?: string;
  fechaCreacion?: string;
  ultimoAcceso?: string | null;
}

export interface AuditoriaLog {
  id: number;
  fecha: string;
  usuario: string;
  tipo: 'Admin' | 'Cliente';
  accion: string;
  detalle: string;
  ipAddress?: string;
}

export type EstadoPago = 'al_dia' | 'pendiente' | 'sin_pago';

export interface ClienteCalculado extends Cliente {
  disponible: number;
  alLimite: boolean;
  ultimoAbono: string | null;
  estadoPago: EstadoPago;
  proximoPago: string;
  ultimoPagoEsperado: string;
}

export interface DiaGastoCliente {
  key: string;
  fecha: string;
  totalFiados: number;
  totalAbonos: number;
  movimientos: Movimiento[];
}

export interface DashboardAdminData {
  totalCobrar: number;
  totalClientes: number;
  clientes: ClienteCalculado[];
  pendientesPago: number;
  alDiaPago: number;
  hoyFiados: number;
  hoyAbonos: number;
}
