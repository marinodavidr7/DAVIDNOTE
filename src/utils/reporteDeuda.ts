import { ClienteCalculado, Movimiento } from '../types';
import { formatoMoneda } from './paymentCycle';
import { normalizarTelefonoWhatsApp } from './whatsapp';
import { guardarArchivoConDestino } from './fileSaver';

export interface ItemDeudaCliente {
  id: number;
  nombre: string;
  apodo?: string;
  telefono: string;
  saldo: number;
  limite: number;
  diasPago: string;
  fiadosMes: number;
  abonosMes: number;
  diasAtraso: number;
  bloqueada: boolean;
  estadoMora: 'Al día' | '0-15 días' | '16-30 días' | '+30 días';
}

export interface ResumenDeudaMensual {
  mesStr: string; // ej. "2026-10"
  mesNombre: string; // ej. "Octubre 2026"
  mesTextoCorto: string; // ej. "oct 2026"
  anio: number;
  mesNumero: number;
  fechaGeneracion: string;
  totalCartera: number;
  totalClientes: number;
  clientesConDeuda: number;
  clientesAlDia: number;
  totalFiadosMes: number;
  totalAbonosMes: number;
  promedioDeuda: number;
  limiteTotal: number;
  ocupacionCreditoPct: number;
  items: ItemDeudaCliente[];
  distribucionMora: {
    alDia: { count: number; total: number };
    reciente: { count: number; total: number };
    atencion: { count: number; total: number };
    moraAlta: { count: number; total: number };
  };
}

export interface OpcionesReporteDeuda {
  soloConDeuda?: boolean;
  ordenarPor?: 'mayor_saldo' | 'nombre' | 'dias_pago' | 'mayor_fiado';
}

const NOMBRES_MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

/**
 * Obtiene la lista de meses disponibles en el historial ordenados del más reciente al más antiguo
 */
export function obtenerMesesDisponibles(historial: Movimiento[]): { valor: string; etiqueta: string }[] {
  const setMeses = new Set<string>();
  
  // Agregar mes actual por defecto
  const hoy = new Date();
  const mesActual = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`;
  setMeses.add(mesActual);

  historial.forEach(m => {
    const ym = (m.fechaHora || '').slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(ym)) {
      setMeses.add(ym);
    }
  });

  return Array.from(setMeses)
    .sort((a, b) => b.localeCompare(a))
    .map(ym => {
      const [anioStr, mesStr] = ym.split('-');
      const mesIdx = parseInt(mesStr, 10) - 1;
      const nombre = NOMBRES_MESES[mesIdx] || mesStr;
      return {
        valor: ym,
        etiqueta: `${nombre} ${anioStr}`
      };
    });
}

/**
 * Calcula el resumen de deuda mensual y consolida los datos por cliente
 */
export function calcularResumenDeudaMensual(
  clientes: ClienteCalculado[],
  historial: Movimiento[],
  mesStr?: string,
  opciones?: OpcionesReporteDeuda
): ResumenDeudaMensual {
  const { soloConDeuda = true, ordenarPor = 'mayor_saldo' } = opciones || {};

  const hoy = new Date();
  const mesSeleccionado = mesStr && /^\d{4}-\d{2}$/.test(mesStr)
    ? mesStr
    : `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`;

  const [anioStr, mesNumeroStr] = mesSeleccionado.split('-');
  const anio = parseInt(anioStr, 10);
  const mesNumero = parseInt(mesNumeroStr, 10);
  const mesIdx = mesNumero - 1;
  const mesNombre = `${NOMBRES_MESES[mesIdx] || mesNumeroStr} ${anio}`;
  const mesTextoCorto = `${(NOMBRES_MESES[mesIdx] || mesNumeroStr).slice(0, 3).toLowerCase()} ${anio}`;

  // Filtrar movimientos del mes seleccionado
  const movsMes = historial.filter(m => (m.fechaHora || '').slice(0, 7) === mesSeleccionado);

  const fiadosPorCliente: Record<number, number> = {};
  const abonosPorCliente: Record<number, number> = {};
  let totalFiadosMes = 0;
  let totalAbonosMes = 0;

  movsMes.forEach(m => {
    const idC = Number(m.idCliente);
    if (m.tipo === 'Fiado') {
      fiadosPorCliente[idC] = (fiadosPorCliente[idC] || 0) + m.monto;
      totalFiadosMes += m.monto;
    } else if (m.tipo === 'Abono') {
      abonosPorCliente[idC] = (abonosPorCliente[idC] || 0) + m.monto;
      totalAbonosMes += m.monto;
    }
  });

  const distribucionMora = {
    alDia: { count: 0, total: 0 },
    reciente: { count: 0, total: 0 },
    atencion: { count: 0, total: 0 },
    moraAlta: { count: 0, total: 0 }
  };

  let totalCartera = 0;
  let limiteTotal = 0;

  const itemsMapeados: ItemDeudaCliente[] = clientes.map(c => {
    const saldo = Math.max(0, c.saldo || 0);
    const limite = Math.max(0, c.limite || 0);
    let diasAtraso = 0;
    if (c.estadoPago !== 'al_dia' && c.ultimoPagoEsperado) {
      const expDate = new Date(c.ultimoPagoEsperado);
      if (!isNaN(expDate.getTime())) {
        const diffMs = hoy.getTime() - expDate.getTime();
        diasAtraso = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
      }
    }
    totalCartera += saldo;
    limiteTotal += limite;

    let estadoMora: ItemDeudaCliente['estadoMora'] = 'Al día';
    if (saldo <= 0) {
      estadoMora = 'Al día';
      distribucionMora.alDia.count += 1;
    } else if (diasAtraso <= 15) {
      estadoMora = '0-15 días';
      distribucionMora.reciente.count += 1;
      distribucionMora.reciente.total += saldo;
    } else if (diasAtraso <= 30) {
      estadoMora = '16-30 días';
      distribucionMora.atencion.count += 1;
      distribucionMora.atencion.total += saldo;
    } else {
      estadoMora = '+30 días';
      distribucionMora.moraAlta.count += 1;
      distribucionMora.moraAlta.total += saldo;
    }

    return {
      id: c.id,
      nombre: c.nombre,
      apodo: c.apodo,
      telefono: c.telefono,
      saldo,
      limite,
      diasPago: c.diasPago || '15,30',
      fiadosMes: fiadosPorCliente[c.id] || 0,
      abonosMes: abonosPorCliente[c.id] || 0,
      diasAtraso,
      bloqueada: !!c.bloqueada,
      estadoMora
    };
  });

  // Filtrar según preferencia
  let itemsFiltrados = soloConDeuda
    ? itemsMapeados.filter(item => item.saldo > 0)
    : itemsMapeados;

  // Ordenar
  itemsFiltrados.sort((a, b) => {
    if (ordenarPor === 'mayor_saldo') {
      return b.saldo - a.saldo || a.nombre.localeCompare(b.nombre);
    }
    if (ordenarPor === 'nombre') {
      return a.nombre.localeCompare(b.nombre);
    }
    if (ordenarPor === 'dias_pago') {
      return a.diasPago.localeCompare(b.diasPago) || b.saldo - a.saldo;
    }
    if (ordenarPor === 'mayor_fiado') {
      return b.fiadosMes - a.fiadosMes || b.saldo - a.saldo;
    }
    return b.saldo - a.saldo;
  });

  const clientesConDeuda = itemsMapeados.filter(c => c.saldo > 0).length;
  const clientesAlDia = itemsMapeados.length - clientesConDeuda;
  const promedioDeuda = clientesConDeuda > 0 ? Math.round(totalCartera / clientesConDeuda) : 0;
  const ocupacionCreditoPct = limiteTotal > 0 ? Math.round((totalCartera / limiteTotal) * 100) : 0;

  const fechaGeneracion = new Date().toLocaleString('es-DO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  });

  return {
    mesStr: mesSeleccionado,
    mesNombre,
    mesTextoCorto,
    anio,
    mesNumero,
    fechaGeneracion,
    totalCartera,
    totalClientes: clientes.length,
    clientesConDeuda,
    clientesAlDia,
    totalFiadosMes,
    totalAbonosMes,
    promedioDeuda,
    limiteTotal,
    ocupacionCreditoPct,
    items: itemsFiltrados,
    distribucionMora
  };
}

/**
 * Genera el texto optimizado para WhatsApp del Reporte de Deuda Mensual
 */
export function generarTextoWhatsAppDeuda(
  resumen: ResumenDeudaMensual,
  nombreColmado: string = 'Súper Colmado'
): string {
  const lineas: string[] = [];

  lineas.push(`📊 *REPORTE DE DEUDA Y CARTERA MENSUAL*`);
  lineas.push(`🏪 *${nombreColmado.toUpperCase()}*`);
  lineas.push(`📅 *Período:* ${resumen.mesNombre}`);
  lineas.push(`⏰ *Emisión:* ${resumen.fechaGeneracion}`);
  lineas.push(`─────────────────────────────`);
  lineas.push(`💰 *Cartera Pendiente:* *${formatoMoneda(resumen.totalCartera)}*`);
  lineas.push(`👥 *Deudores Activos:* *${resumen.clientesConDeuda}* de ${resumen.totalClientes} clientes`);
  lineas.push(`🛒 *Fiado en el mes:* ${formatoMoneda(resumen.totalFiadosMes)}`);
  lineas.push(`💵 *Cobrado en el mes:* ${formatoMoneda(resumen.totalAbonosMes)}`);
  lineas.push(`📈 *Promedio por deudor:* ${formatoMoneda(resumen.promedioDeuda)}`);
  lineas.push(`─────────────────────────────`);
  lineas.push(`📋 *DETALLE DE SALDOS PENDIENTES:*`);
  lineas.push(``);

  if (resumen.items.length === 0) {
    lineas.push(`✨ *¡Excelente noticia! No hay deudores pendientes en este período.*`);
  } else {
    resumen.items.forEach((item, index) => {
      const iconoEstado =
        item.saldo <= 0
          ? '🟢'
          : item.diasAtraso > 30
          ? '🔴'
          : item.diasAtraso > 15
          ? '🟡'
          : '🟠';

      const apodoStr = item.apodo?.trim() ? ` (“${item.apodo.trim()}”)` : '';
      lineas.push(`${index + 1}. ${iconoEstado} *${item.nombre.trim()}*${apodoStr}`);
      lineas.push(`   💰 *Debe:* *${formatoMoneda(item.saldo)}*`);
      lineas.push(`   📞 Tel: ${item.telefono || 'Sin teléfono'}`);
      
      const extras: string[] = [];
      if (item.diasPago) extras.push(`Pago: ${item.diasPago}`);
      if (item.limite > 0) extras.push(`Límite: ${formatoMoneda(item.limite)}`);
      if (extras.length > 0) {
        lineas.push(`   💳 ${extras.join(' | ')}`);
      }

      if (item.fiadosMes > 0 || item.abonosMes > 0) {
        lineas.push(`   📊 Mes: +${formatoMoneda(item.fiadosMes)} fiado / -${formatoMoneda(item.abonosMes)} abono`);
      }
      lineas.push(``);
    });
  }

  lineas.push(`─────────────────────────────`);
  lineas.push(`📌 *Antigüedad de Mora:*`);
  lineas.push(`• 🟠 0-15 días: ${resumen.distribucionMora.reciente.count} clientes (${formatoMoneda(resumen.distribucionMora.reciente.total)})`);
  lineas.push(`• 🟡 16-30 días: ${resumen.distribucionMora.atencion.count} clientes (${formatoMoneda(resumen.distribucionMora.atencion.total)})`);
  lineas.push(`• 🔴 +31 días (Riesgo): ${resumen.distribucionMora.moraAlta.count} clientes (${formatoMoneda(resumen.distribucionMora.moraAlta.total)})`);
  lineas.push(`• 🟢 Al día: ${resumen.clientesAlDia} clientes`);
  lineas.push(`─────────────────────────────`);
  lineas.push(`🏪 _${nombreColmado} · Reporte contable emitido desde Colmapp_`);

  return lineas.join('\n');
}

/**
 * Abre WhatsApp con el texto del reporte pre-cargado para compartir a cualquier contacto o grupo
 */
export function compartirReportePorWhatsApp(
  texto: string,
  telefonoDestino?: string
): { ok: boolean; url: string; error?: string } {
  try {
    const encodedText = encodeURIComponent(texto);
    let url = `https://api.whatsapp.com/send?text=${encodedText}`;

    if (telefonoDestino) {
      const telNorm = normalizarTelefonoWhatsApp(telefonoDestino);
      if (telNorm) {
        url = `https://api.whatsapp.com/send?phone=${telNorm}&text=${encodedText}`;
      }
    }

    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      try {
        if (link.parentNode) link.parentNode.removeChild(link);
      } catch {}
    }, 200);

    return { ok: true, url };
  } catch (err: any) {
    return { ok: false, url: '', error: err?.message || 'No se pudo abrir WhatsApp' };
  }
}

/**
 * Copia el texto al portapapeles con compatibilidad amplia
 */
export async function copiarAlPortapapeles(texto: string): Promise<boolean> {
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(texto);
      return true;
    }
  } catch {}

  // Fallback con textarea temporal
  try {
    const textarea = document.createElement('textarea');
    textarea.value = texto;
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.top = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const exito = document.execCommand('copy');
    document.body.removeChild(textarea);
    return exito;
  } catch {
    return false;
  }
}

/**
 * Descarga el resumen de deuda como archivo de texto plano (.txt) codificado en UTF-8
 * preguntando al usuario la ubicación de guardado.
 */
export async function descargarReporteDeudaTXT(
  texto: string,
  nombreArchivo: string = 'Reporte_Deuda_Mensual.txt'
): Promise<void> {
  const blob = new Blob(['\uFEFF' + texto], { type: 'text/plain;charset=utf-8' });
  await guardarArchivoConDestino(blob, nombreArchivo, 'text/plain;charset=utf-8');
}
