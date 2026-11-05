import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Movimiento, DatosColmado, extraerReciboDeMovimiento, esFiadoReal } from '../types';
import { formatoMoneda, obtenerQuincenaActual, obtenerFechaLocalIso } from './paymentCycle';
import { store } from '../services/storeService';
import type { ResumenDeudaMensual } from './reporteDeuda';
import { guardarArchivoConDestino } from './fileSaver';

async function guardarPdfDoc(doc: jsPDF, nombreArchivo: string): Promise<void> {
  try {
    const blob = doc.output('blob');
    await guardarArchivoConDestino(blob, nombreArchivo, 'application/pdf');
  } catch (err) {
    void guardarPdfDoc(doc, nombreArchivo);
  }
}

/**
 * Genera y descarga un recibo en PDF para un movimiento individual (Fiado o Abono)
 */
export function generarReciboPDF(mov: Movimiento): void {
  const datosColmado = store.getDatosColmado();
  const reciboPos = extraerReciboDeMovimiento(mov);
  const numItems = reciboPos.items.length;
  const altoTicket = Math.max(160, 115 + (numItems > 0 ? numItems * 5.5 + 40 : 25));

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [80, altoTicket]
  });

  const esFiado = mov.tipo === 'Fiado';
  const colorPrimario = !esFiado ? [16, 185, 129] : (mov.pagado ? [14, 165, 233] : [220, 38, 38]);

  // Encabezado
  doc.setFillColor(30, 58, 138); // Azul marino colmado
  doc.rect(0, 0, 80, 24, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(datosColmado.nombre.toUpperCase(), 40, 9, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(219, 234, 254);
  doc.text(`${datosColmado.slogan} · Tel: ${datosColmado.telefono}`, 40, 14, { align: 'center' });
  doc.text(datosColmado.direccion.substring(0, 42), 40, 18, { align: 'center' });

  // Tipo de comprobante
  doc.setFillColor(colorPrimario[0], colorPrimario[1], colorPrimario[2]);
  doc.roundedRect(10, 28, 60, 9, 2, 2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  const tituloComprobante = !esFiado
    ? 'RECIBO DE ABONO'
    : numItems > 0
      ? (mov.pagado ? 'TICKET DE VENTA (PAGADO)' : 'COMPROBANTE DE COMPRA')
      : 'COMPROBANTE DE FIADO';
  doc.text(tituloComprobante, 40, 34, { align: 'center' });

  // Línea divisoria decorativa
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.5);
  doc.line(8, 41, 72, 41);

  // Datos del movimiento
  let y = 47;
  const paso = 5.5;

  doc.setFontSize(8);

  // ID Movimiento o Ticket
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'normal');
  doc.text(reciboPos.ticketNumero ? 'Ticket / No.:' : 'No. Comprobante:', 8, y);
  doc.setTextColor(30, 41, 59);
  doc.setFont('helvetica', 'bold');
  doc.text(reciboPos.ticketNumero || `#${mov.idMov}`, 72, y, { align: 'right' });
  y += paso;

  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'normal');
  doc.text('Fecha:', 8, y);
  doc.setTextColor(30, 41, 59);
  doc.setFont('helvetica', 'bold');
  doc.text(mov.fechaTexto || 'Hoy', 72, y, { align: 'right' });
  y += paso;

  if (mov.hora) {
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.text('Hora:', 8, y);
    doc.setTextColor(30, 41, 59);
    doc.setFont('helvetica', 'bold');
    doc.text(mov.hora, 72, y, { align: 'right' });
    y += paso;
  }

  // Cliente
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'normal');
  doc.text('Cliente:', 8, y);
  doc.setTextColor(30, 41, 59);
  doc.setFont('helvetica', 'bold');
  const clienteCorto = (mov.nombreCliente || 'Cliente').substring(0, 22);
  doc.text(clienteCorto, 72, y, { align: 'right' });
  y += paso;

  // Autorizado si aplica
  if (esFiado && mov.autorizadoNombre && mov.autorizadoNombre !== '-') {
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.text('Retirado por:', 8, y);
    doc.setTextColor(30, 41, 59);
    doc.setFont('helvetica', 'bold');
    const autInfo = `${mov.autorizadoNombre} (${mov.autorizadoParentesco || 'Aut.'})`.substring(0, 22);
    doc.text(autInfo, 72, y, { align: 'right' });
    y += paso;
  }

  // Si tiene items de compra desglosados
  if (numItems > 0) {
    y += 2;
    doc.setDrawColor(203, 213, 225);
    doc.line(8, y, 72, y);
    y += 3.5;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(71, 85, 105);
    doc.text('CANT', 8, y);
    doc.text('PRODUCTO', 20, y);
    doc.text('TOTAL', 72, y, { align: 'right' });
    y += 2;
    doc.line(8, y, 72, y);
    y += 4;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    reciboPos.items.forEach(it => {
      doc.setTextColor(30, 41, 59);
      doc.text(`${it.cantidad}x`, 8, y);
      const nombreCorto = it.nombre.length > 20 ? it.nombre.substring(0, 19) + '…' : it.nombre;
      doc.text(nombreCorto, 20, y);
      doc.text(formatoMoneda(it.cantidad * it.precio_unitario), 72, y, { align: 'right' });
      y += 4.2;
    });

    doc.line(8, y, 72, y);
    y += 3.5;

    if (reciboPos.metodoPago) {
      doc.setFontSize(7);
      doc.setTextColor(100, 116, 139);
      doc.text('Método de Pago:', 8, y);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(30, 41, 59);
      doc.text(reciboPos.metodoPago, 72, y, { align: 'right' });
      y += 5;
    }
  } else if (mov.observaciones && mov.observaciones.trim()) {
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.text('Detalle/Nota:', 8, y);
    y += 4;
    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'italic');
    const splitObs = doc.splitTextToSize(mov.observaciones, 64);
    doc.text(splitObs, 8, y);
    y += splitObs.length * 4 + 2;
  } else {
    y += 2;
  }

  // Monto total destacado
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(8, y, 64, 18, 3, 3, 'FD');

  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('MONTO TOTAL:', 40, y + 5.5, { align: 'center' });

  doc.setTextColor(colorPrimario[0], colorPrimario[1], colorPrimario[2]);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(formatoMoneda(mov.monto), 40, y + 13.5, { align: 'center' });
  y += 24;

  // Pie de recibo
  doc.setTextColor(148, 163, 184);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.text('¡Gracias por su preferencia!', 40, y, { align: 'center' });
  doc.text('Súper Colmado DAVID · Sistema Digital de Fiados', 40, y + 4, { align: 'center' });

  // Descargar archivo
  void guardarPdfDoc(doc, `Recibo_ColmadoDAVID_${mov.tipo}_${reciboPos.ticketNumero || mov.idMov}.pdf`);
}

/**
 * Genera y descarga un informe en PDF con el listado filtrado de movimientos
 */
export function generarReporteHistorialPDF(
  movimientos: Movimiento[],
  filtro: 'todos' | 'Fiado' | 'Abono' | 'Contado',
  totalCobrar?: number
): void {
  const datosColmado = store.getDatosColmado();
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4' // Formato estándar A4 para reportes
  });

  const fechaHoy = new Date().toLocaleDateString('es-DO', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });

  // Encabezado corporativo
  doc.setFillColor(30, 58, 138); // #1e3a8a
  doc.rect(0, 0, 210, 32, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(datosColmado.nombre.toUpperCase(), 14, 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(219, 234, 254);
  doc.text('Reporte Oficial de Movimientos y Fiados', 14, 22);
  doc.text(`${datosColmado.slogan} · ${datosColmado.direccion.substring(0, 50)}`, 14, 27);

  // Fecha generación en esquina superior derecha
  doc.setFontSize(8);
  doc.text(`Generado: ${fechaHoy}`, 196, 15, { align: 'right' });
  doc.text(`Filtro aplicado: ${filtro === 'todos' ? 'TODOS' : filtro.toUpperCase() + 'S'}`, 196, 20, { align: 'right' });

  // Tarjetas de Resumen
  const totalFiados = movimientos.filter(m => esFiadoReal(m)).reduce((acc, m) => acc + m.monto, 0);
  const totalAbonos = movimientos.filter(m => m.tipo === 'Abono').reduce((acc, m) => acc + m.monto, 0);

  // Card 1: Cantidad
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(14, 38, 42, 20, 2, 2, 'F');
  doc.setTextColor(100, 116, 139);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.text('TOTAL REGISTROS', 18, 44);
  doc.setTextColor(30, 41, 59);
  doc.setFontSize(13);
  doc.text(`${movimientos.length}`, 18, 52);

  // Card 2: Total Fiados
  doc.setFillColor(254, 242, 242);
  doc.roundedRect(60, 38, 44, 20, 2, 2, 'F');
  doc.setTextColor(220, 38, 38);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.text('TOTAL EN FIADOS', 64, 44);
  doc.setFontSize(11);
  doc.text(formatoMoneda(totalFiados), 64, 52);

  // Card 3: Total Abonos
  doc.setFillColor(236, 253, 245);
  doc.roundedRect(108, 38, 44, 20, 2, 2, 'F');
  doc.setTextColor(5, 150, 105);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.text('TOTAL EN ABONOS', 112, 44);
  doc.setFontSize(11);
  doc.text(formatoMoneda(totalAbonos), 112, 52);

  // Card 4: Deuda Total en Sistema (si se pasa)
  if (totalCobrar !== undefined) {
    doc.setFillColor(239, 246, 255);
    doc.roundedRect(156, 38, 40, 20, 2, 2, 'F');
    doc.setTextColor(37, 99, 235);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.text('DEUDA COBRAR', 160, 44);
    doc.setFontSize(11);
    doc.text(formatoMoneda(totalCobrar), 160, 52);
  }

  // Tabla con autoTable
  const tablaDatos = movimientos.map(m => [
    `#${m.idMov}`,
    `${m.fechaTexto || ''}\n${m.hora || ''}`.trim(),
    m.tipo,
    m.nombreCliente || 'Cliente',
    m.autorizadoNombre && m.autorizadoNombre !== '-' ? `${m.autorizadoNombre} (${m.autorizadoParentesco || ''})` : '-',
    m.observaciones || '-',
    formatoMoneda(m.monto)
  ]);

  autoTable(doc, {
    startY: 64,
    head: [['ID', 'Fecha/Hora', 'Tipo', 'Cliente', 'Autorizado', 'Observaciones', 'Monto']],
    body: tablaDatos,
    theme: 'grid',
    headStyles: {
      fillColor: [30, 58, 138],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
      halign: 'left'
    },
    styles: {
      fontSize: 8,
      cellPadding: 2.5,
      textColor: [30, 41, 59],
      valign: 'middle'
    },
    columnStyles: {
      0: { cellWidth: 14, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: 26 },
      2: { cellWidth: 18, halign: 'center', fontStyle: 'bold' },
      3: { cellWidth: 36, fontStyle: 'bold' },
      4: { cellWidth: 32 },
      5: { cellWidth: 'auto' },
      6: { cellWidth: 26, halign: 'right', fontStyle: 'bold' }
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252]
    },
    didParseCell: (data) => {
      // Colorear el Tipo según sea Fiado o Abono
      if (data.section === 'body' && data.column.index === 2) {
        if (data.cell.raw === 'Fiado') {
          data.cell.styles.textColor = [220, 38, 38];
        } else if (data.cell.raw === 'Abono') {
          data.cell.styles.textColor = [5, 150, 105];
        }
      }
      if (data.section === 'body' && data.column.index === 6) {
        const rowType = data.row.raw && (data.row.raw as string[])[2];
        if (rowType === 'Fiado') {
          data.cell.styles.textColor = [220, 38, 38];
        } else if (rowType === 'Abono') {
          data.cell.styles.textColor = [5, 150, 105];
        }
      }
    }
  });

  // Pie de página con número de páginas
  const totalPages = (doc as any).internal.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Página ${i} de ${totalPages} · Súper Colmado DAVID · Sistema Digital de Fiados`,
      105,
      290,
      { align: 'center' }
    );
  }

  // Guardar archivo PDF
  doc.save(`Reporte_Movimientos_ColmadoDAVID_${filtro}_${new Date().toISOString().split('T')[0]}.pdf`);
}

/**
 * Genera y descarga un PDF con todos los gastos de la quincena:
 * Columnas: Id, Fecha y Hora, Quién fue a comprar, Monto
 */
export function generarGastosQuincenaPDF(
  movimientos: Movimiento[],
  opciones?: {
    nombreCliente?: string;
    telefonoCliente?: string;
    quincenaTexto?: string;
    soloQuincenaActual?: boolean;
  }
): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const quincenaInfo = obtenerQuincenaActual();
  const tituloQuincena = opciones?.quincenaTexto || quincenaInfo.nombre;
  const esClienteIndividual = !!opciones?.nombreCliente;

  // Filtrar solo los fiados (gastos de compra)
  let fiadosQuincena = movimientos.filter(m => m.tipo === 'Fiado');

  // Si se solicita filtrar por fecha de la quincena actual
  if (opciones?.soloQuincenaActual !== false) {
    fiadosQuincena = fiadosQuincena.filter(m => {
      const f = new Date(m.fechaHora);
      return f >= quincenaInfo.inicio && f <= quincenaInfo.fin;
    });
    // Si la quincena actual aún no tiene movimientos suficientes, fallback a los fiados disponibles
    if (fiadosQuincena.length === 0) {
      fiadosQuincena = movimientos.filter(m => m.tipo === 'Fiado');
    }
  }

  const totalGastos = fiadosQuincena.reduce((acc, m) => acc + m.monto, 0);

  const datosColmado = store.getDatosColmado();

  // Encabezado institucional azul marino #1e3a8a
  doc.setFillColor(30, 58, 138);
  doc.rect(0, 0, 210, 36, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(datosColmado.nombre.toUpperCase(), 14, 13);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(250, 204, 21); // Amarillo dorado
  doc.text(`GASTOS DE LA QUINCENA · ${tituloQuincena.toUpperCase()}`, 14, 20);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(219, 234, 254);
  doc.text(`Período: ${quincenaInfo.rangoTexto} · ${datosColmado.direccion.substring(0, 45)}`, 14, 26);
  doc.text(
    `Fecha de emisión: ${new Date().toLocaleDateString('es-DO', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })}`,
    14,
    31
  );

  // Tarjeta de información / cliente
  let startY = 42;
  if (esClienteIndividual) {
    doc.setFillColor(241, 245, 249);
    doc.roundedRect(14, startY, 182, 18, 3, 3, 'F');
    doc.setTextColor(100, 116, 139);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.text('CLIENTE TITULAR:', 18, startY + 6);
    doc.setTextColor(30, 41, 59);
    doc.setFontSize(11);
    doc.text(`${opciones?.nombreCliente} ${opciones?.telefonoCliente ? `(${opciones.telefonoCliente})` : ''}`, 18, startY + 13);

    doc.setTextColor(100, 116, 139);
    doc.setFontSize(8);
    doc.text('TOTAL GASTOS QUINCENA:', 130, startY + 6);
    doc.setTextColor(220, 38, 38);
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text(formatoMoneda(totalGastos), 130, startY + 13);
    startY += 24;
  } else {
    doc.setFillColor(254, 242, 242);
    doc.roundedRect(14, startY, 182, 16, 3, 3, 'F');
    doc.setTextColor(220, 38, 38);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.text('TOTAL DE GASTOS (FIADOS) DE LA QUINCENA:', 18, startY + 6);
    doc.setFontSize(12);
    doc.text(`${formatoMoneda(totalGastos)}  (${fiadosQuincena.length} compras en total)`, 18, startY + 12);
    startY += 22;
  }

  // Columnas exactas solicitadas:
  // Id, fecha y hora, Monto y quien fue a comprar (+ Cliente si es listado global)
  const headColumns = esClienteIndividual
    ? ['ID', 'Fecha y Hora', 'Quién fue a comprar', 'Monto']
    : ['ID', 'Fecha y Hora', 'Cliente Titular', 'Quién fue a comprar', 'Monto'];

  const rows = fiadosQuincena.map(m => {
    const fechaHora = `${m.fechaTexto || ''} ${m.hora || ''}`.trim() || new Date(m.fechaHora).toLocaleString('es-DO');
    const quienFue =
      m.autorizadoNombre && m.autorizadoNombre !== '-'
        ? `${m.autorizadoNombre} (${m.autorizadoParentesco || 'Titular'})`
        : (m.nombreCliente || 'Titular');

    if (esClienteIndividual) {
      return [`#${m.idMov}`, fechaHora, quienFue, formatoMoneda(m.monto)];
    } else {
      return [`#${m.idMov}`, fechaHora, m.nombreCliente || 'Cliente', quienFue, formatoMoneda(m.monto)];
    }
  });

  autoTable(doc, {
    startY: startY,
    head: [headColumns],
    body: rows,
    theme: 'striped',
    headStyles: {
      fillColor: [30, 58, 138],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 9,
      halign: 'left'
    },
    styles: {
      fontSize: 8.5,
      cellPadding: 3,
      textColor: [30, 41, 59],
      valign: 'middle'
    },
    columnStyles: esClienteIndividual
      ? {
          0: { cellWidth: 20, halign: 'center', fontStyle: 'bold' },
          1: { cellWidth: 42 },
          2: { cellWidth: 'auto', fontStyle: 'bold' },
          3: { cellWidth: 35, halign: 'right', fontStyle: 'bold', textColor: [220, 38, 38] }
        }
      : {
          0: { cellWidth: 16, halign: 'center', fontStyle: 'bold' },
          1: { cellWidth: 38 },
          2: { cellWidth: 42, fontStyle: 'bold' },
          3: { cellWidth: 'auto' },
          4: { cellWidth: 32, halign: 'right', fontStyle: 'bold', textColor: [220, 38, 38] }
        },
    alternateRowStyles: {
      fillColor: [248, 250, 252]
    },
    foot: [
      esClienteIndividual
        ? ['', '', 'TOTAL DE LA QUINCENA:', formatoMoneda(totalGastos)]
        : ['', '', '', 'TOTAL DE LA QUINCENA:', formatoMoneda(totalGastos)]
    ],
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [30, 41, 59],
      fontStyle: 'bold',
      fontSize: 9,
      halign: 'right'
    }
  });

  // Footer con paginación
  const totalPages = (doc as any).internal.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Página ${i} de ${totalPages} · Gastos de la Quincena · Súper Colmado DAVID`,
      105,
      290,
      { align: 'center' }
    );
  }

  const nombreArchivo = esClienteIndividual
    ? `Gastos_Quincena_${opciones.nombreCliente?.replace(/\s+/g, '_')}.pdf`
    : `Gastos_Quincena_ColmadoDAVID_${new Date().toISOString().split('T')[0]}.pdf`;

  void guardarPdfDoc(doc, nombreArchivo);
}

/**
 * Genera un reporte PDF con la lista completa de abonos de un cliente para máxima transparencia
 */
export function generarReporteAbonosClientePDF(
  abonos: Movimiento[],
  opciones: { nombreCliente: string; telefonoCliente?: string }
): void {
  const datosColmado = store.getDatosColmado();
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const totalAbonado = abonos.reduce((sum, a) => sum + a.monto, 0);

  // Encabezado
  doc.setFillColor(16, 185, 129); // Verde esmeralda para abonos
  doc.rect(0, 0, 210, 32, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(datosColmado.nombre.toUpperCase(), 14, 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(236, 253, 245);
  doc.text(`${datosColmado.slogan} · Tel: ${datosColmado.telefono} · ${datosColmado.direccion}`, 14, 21);
  doc.text(`HISTORIAL OFICIAL DE ABONOS Y PAGOS RECIBIDOS`, 14, 27);

  // Subtítulo con datos del cliente
  doc.setTextColor(30, 41, 59);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(`Cliente: ${opciones.nombreCliente}`, 14, 42);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  if (opciones.telefonoCliente) {
    doc.text(`Teléfono: ${opciones.telefonoCliente}`, 14, 48);
  }
  const tzEmision = typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Santo_Domingo' : 'America/Santo_Domingo';
  doc.text(`Fecha de emisión: ${new Date().toLocaleDateString('es-DO', { timeZone: tzEmision })} · ${new Date().toLocaleTimeString('es-DO', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: tzEmision })}`, 14, opciones.telefonoCliente ? 54 : 48);

  // Resumen en caja
  const startBoxY = opciones.telefonoCliente ? 60 : 54;
  doc.setFillColor(240, 253, 244);
  doc.setDrawColor(187, 247, 208);
  doc.roundedRect(14, startBoxY, 182, 16, 2, 2, 'FD');

  doc.setTextColor(22, 101, 52);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(`Total Pagado: ${formatoMoneda(totalAbonado)}`, 20, startBoxY + 10.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(`Cantidad de Abonos: ${abonos.length}`, 130, startBoxY + 10.5);

  const startTableY = startBoxY + 22;

  // Filas de la tabla
  const rows = abonos.map((a, idx) => {
    const fechaHora = `${a.fechaTexto || obtenerFechaLocalIso(a.fechaHora)} ${a.hora || ''}`.trim();
    const obs = a.observaciones || 'Pago recibido';
    const fiadosTxt = a.fiadosPagadosIds && a.fiadosPagadosIds.length > 0 ? ` (Fiados: #${a.fiadosPagadosIds.join(', #')})` : '';
    return [
      String(idx + 1),
      `#${a.idMov}`,
      fechaHora,
      obs + fiadosTxt,
      formatoMoneda(a.monto)
    ];
  });

  autoTable(doc, {
    startY: startTableY,
    head: [['#', 'Recibo', 'Fecha y Hora', 'Observaciones / Detalle', 'Monto Pagado']],
    body: rows,
    theme: 'striped',
    headStyles: {
      fillColor: [16, 185, 129],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 9
    },
    styles: {
      fontSize: 8.5,
      cellPadding: 3,
      textColor: [30, 41, 59],
      valign: 'middle'
    },
    columnStyles: {
      0: { cellWidth: 12, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: 22, halign: 'center', fontStyle: 'bold' },
      2: { cellWidth: 38 },
      3: { cellWidth: 'auto' },
      4: { cellWidth: 34, halign: 'right', fontStyle: 'bold', textColor: [16, 185, 129] }
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252]
    },
    foot: [['', '', '', 'TOTAL ABONADO:', formatoMoneda(totalAbonado)]],
    footStyles: {
      fillColor: [240, 253, 244],
      textColor: [22, 101, 52],
      fontStyle: 'bold',
      fontSize: 9.5,
      halign: 'right'
    }
  });

  // Footer con paginación
  const totalPages = (doc as any).internal.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Página ${i} de ${totalPages} · Historial de Abonos · Súper Colmado DAVID`,
      105,
      290,
      { align: 'center' }
    );
  }

  const nombreArchivo = `Historial_Abonos_${opciones.nombreCliente.replace(/\s+/g, '_')}.pdf`;
  void guardarPdfDoc(doc, nombreArchivo);
}


/**
 * Genera y descarga un PDF con el historial detallado de un cliente específico:
 * - Datos del Colmado y fecha de emisión
 * - Perfil del cliente (nombre, teléfono, límite, balance actual, días de cobro, NFC)
 * - Tarjetas de resumen financiero (Saldo Actual, Total Fiados, Total Abonos, Total Transacciones)
 * - Tabla completa de movimientos (ID, Fecha/Hora, Tipo, Quién Realizó, Detalle, Estado, Monto)
 */
export function generarHistorialCompletoClientePDF(
  cliente: any,
  movimientos: Movimiento[]
): void {
  const datosColmado = store.getDatosColmado();
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const fechaHoy = new Date().toLocaleDateString('es-DO', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });

  // Filtrar solo movimientos de este cliente y ordenar por fecha/ID descendente
  const movsCliente = (movimientos || [])
    .filter(m => m.idCliente === cliente.id)
    .sort((a, b) => new Date(b.fechaHora).getTime() - new Date(a.fechaHora).getTime());

  const totalFiados = movsCliente.filter(m => esFiadoReal(m)).reduce((acc, m) => acc + m.monto, 0);
  const totalAbonos = movsCliente.filter(m => m.tipo === 'Abono').reduce((acc, m) => acc + m.monto, 0);
  const saldoActual = Number(cliente.saldo || 0);

  // Encabezado corporativo azul marino #1e3a8a
  doc.setFillColor(30, 58, 138);
  doc.rect(0, 0, 210, 36, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(datosColmado.nombre.toUpperCase(), 14, 13);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(250, 204, 21); // Dorado
  doc.text('ESTADO DE CUENTA E HISTORIAL DETALLADO DE CLIENTE', 14, 20);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(219, 234, 254);
  doc.text(`${datosColmado.slogan} · Tel: ${datosColmado.telefono} · ${datosColmado.direccion.substring(0, 48)}`, 14, 26);
  doc.text(`Fecha y hora de emisión: ${fechaHoy}`, 14, 31);

  // Ficha del Cliente (tarjeta superior)
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.4);
  doc.roundedRect(14, 41, 182, 26, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(30, 41, 59);
  doc.text(String(cliente.nombre || 'Cliente').toUpperCase(), 18, 48);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Teléfono: ${cliente.telefono || 'No registrado'}`, 18, 54);
  doc.text(`Días de Cobro Acordados: ${cliente.diasPago || '15, 30'}`, 18, 60);

  // Límite y Estado a la derecha
  doc.text(`Límite de Crédito: ${formatoMoneda(cliente.limite || 0)}`, 110, 48);
  if (cliente.nfcUid) {
    doc.text(`Tag NFC Vinculado: ${cliente.nfcUid}`, 110, 54);
  }

  // Badge Estado
  const conDeuda = saldoActual > 0;
  if (conDeuda) {
    doc.setFillColor(254, 242, 242);
    doc.roundedRect(110, 56, 56, 7, 1.5, 1.5, 'F');
    doc.setTextColor(220, 38, 38);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text('ESTADO: CON DEUDA PENDIENTE', 113, 61);
  } else {
    doc.setFillColor(236, 253, 245);
    doc.roundedRect(110, 56, 48, 7, 1.5, 1.5, 'F');
    doc.setTextColor(5, 150, 105);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text('ESTADO: AL DÍA (SIN DEUDA)', 113, 61);
  }

  // Tarjetas Resumen Financiero
  const startY = 71;
  // Card 1: Balance Pendiente
  doc.setFillColor(conDeuda ? 254 : 240, conDeuda ? 242 : 253, conDeuda ? 242 : 244);
  doc.roundedRect(14, startY, 42, 18, 2, 2, 'F');
  doc.setTextColor(conDeuda ? 220 : 5, conDeuda ? 38 : 150, conDeuda ? 38 : 105);
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'bold');
  doc.text('SALDO ACTUAL:', 18, startY + 5.5);
  doc.setFontSize(11);
  doc.text(formatoMoneda(saldoActual), 18, startY + 13);

  // Card 2: Total Fiados
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(60, startY, 42, 18, 2, 2, 'F');
  doc.setTextColor(100, 116, 139);
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'bold');
  doc.text('TOTAL FIADOS HIST.:', 64, startY + 5.5);
  doc.setTextColor(30, 41, 59);
  doc.setFontSize(11);
  doc.text(formatoMoneda(totalFiados), 64, startY + 13);

  // Card 3: Total Abonos
  doc.setFillColor(236, 253, 245);
  doc.roundedRect(106, startY, 42, 18, 2, 2, 'F');
  doc.setTextColor(5, 150, 105);
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'bold');
  doc.text('TOTAL ABONADO:', 110, startY + 5.5);
  doc.setFontSize(11);
  doc.text(formatoMoneda(totalAbonos), 110, startY + 13);

  // Card 4: Total Transacciones
  doc.setFillColor(239, 246, 255);
  doc.roundedRect(152, startY, 44, 18, 2, 2, 'F');
  doc.setTextColor(37, 99, 235);
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'bold');
  doc.text('TOTAL MOVIMIENTOS:', 156, startY + 5.5);
  doc.setFontSize(11);
  doc.text(`${movsCliente.length} registros`, 156, startY + 13);

  // Tabla con autoTable
  const tablaDatos = movsCliente.map(m => {
    const esFiado = m.tipo === 'Fiado';
    const quien = m.autorizadoNombre && m.autorizadoNombre !== '-'
      ? `${m.autorizadoNombre} (${m.autorizadoParentesco || 'Aut.'})`
      : 'Titular';
    
    let estadoTexto = '-';
    if (esFiado) {
      if (m.pagado) {
        estadoTexto = 'Saldado (Pagado)';
      } else if (m.saldoPendiente !== undefined && m.saldoPendiente < m.monto) {
        estadoTexto = `Pend. ${formatoMoneda(m.saldoPendiente)}`;
      } else {
        estadoTexto = 'Pendiente';
      }
    } else {
      estadoTexto = 'Aplicado';
    }

    const obsTexto = m.observaciones || (esFiado ? 'Compra a crédito' : 'Abono a cuenta');

    return [
      `#${m.idMov}`,
      `${m.fechaTexto || ''}\n${m.hora || ''}`.trim() || new Date(m.fechaHora).toLocaleDateString('es-DO'),
      m.tipo,
      quien,
      obsTexto,
      estadoTexto,
      `${esFiado ? '+' : '-'}${formatoMoneda(m.monto)}`
    ];
  });

  autoTable(doc, {
    startY: 94,
    head: [['ID', 'Fecha / Hora', 'Tipo', 'Quién Realizó', 'Observaciones / Detalle', 'Estado', 'Monto']],
    body: tablaDatos.length > 0 ? tablaDatos : [['-', '-', '-', 'Sin movimientos registrados', '-', '-', '-']],
    theme: 'grid',
    headStyles: {
      fillColor: [30, 58, 138],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
      halign: 'left'
    },
    styles: {
      fontSize: 8,
      cellPadding: 2.5,
      textColor: [30, 41, 59],
      valign: 'middle'
    },
    columnStyles: {
      0: { cellWidth: 14, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: 26 },
      2: { cellWidth: 18, halign: 'center', fontStyle: 'bold' },
      3: { cellWidth: 32 },
      4: { cellWidth: 'auto' },
      5: { cellWidth: 28, halign: 'center' },
      6: { cellWidth: 26, halign: 'right', fontStyle: 'bold' }
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252]
    },
    didParseCell: (data) => {
      if (data.section === 'body') {
        const rowData = data.row.raw as string[];
        const tipo = rowData && rowData[2];
        if (data.column.index === 2) {
          if (tipo === 'Fiado') data.cell.styles.textColor = [220, 38, 38];
          if (tipo === 'Abono') data.cell.styles.textColor = [5, 150, 105];
        }
        if (data.column.index === 5) {
          const estado = String(data.cell.raw || '');
          if (estado.includes('Saldado') || estado.includes('Aplicado')) {
            data.cell.styles.textColor = [5, 150, 105];
            data.cell.styles.fontStyle = 'bold';
          } else if (estado.includes('Pend')) {
            data.cell.styles.textColor = [220, 38, 38];
            data.cell.styles.fontStyle = 'bold';
          }
        }
        if (data.column.index === 6) {
          if (tipo === 'Fiado') data.cell.styles.textColor = [220, 38, 38];
          if (tipo === 'Abono') data.cell.styles.textColor = [5, 150, 105];
        }
      }
    },
    foot: [
      ['', '', '', '', 'SALDO PENDIENTE ACTUAL:', '', formatoMoneda(saldoActual)]
    ],
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: conDeuda ? [220, 38, 38] : [5, 150, 105],
      fontStyle: 'bold',
      fontSize: 9,
      halign: 'right'
    }
  });

  // Footer con paginación
  const totalPages = (doc as any).internal.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Página ${i} de ${totalPages} · Historial Detallado de Cliente · ${datosColmado.nombre} · Tel: ${datosColmado.telefono}`,
      105,
      290,
      { align: 'center' }
    );
  }

  const safeNombre = String(cliente.nombre || 'Cliente').replace(/[^a-zA-Z0-9]/g, '_');
  doc.save(`Historial_Detallado_${safeNombre}_${new Date().toISOString().split('T')[0]}.pdf`);
}

/**
 * Genera y descarga un PDF con el resumen detallado de movimientos de TODO el mes actual,
 * incluyendo totales de fiados y abonos, balance neto, y formato optimizado para impresión (A4).
 */
export function generarResumenMensualPDF(
  movimientosFuente?: Movimiento[],
  opciones?: {
    fechaReferencia?: Date;
    tituloPersonalizado?: string;
  }
): void {
  const ref = opciones?.fechaReferencia || new Date();
  const anio = ref.getFullYear();
  const mesIndex = ref.getMonth(); // 0-11
  const meses = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
  ];
  const nombreMes = meses[mesIndex];
  const ultimoDiaNum = new Date(anio, mesIndex + 1, 0).getDate();
  const periodoTexto = `01 al ${ultimoDiaNum} de ${nombreMes} de ${anio}`;

  const datosColmado = store.getDatosColmado();

  // Obtener movimientos base
  const listaBase = (movimientosFuente && movimientosFuente.length > 0)
    ? movimientosFuente
    : store.getHistorialAdmin();

  // Filtrar movimientos pertenecientes al mes actual
  let movsMes = listaBase.filter(m => {
    if (!m.fechaHora) return false;
    const f = new Date(m.fechaHora);
    return f.getFullYear() === anio && f.getMonth() === mesIndex;
  });

  // Si no hay registrados con esa fecha específica pero hay historial general disponible,
  // se muestran los movimientos disponibles para no entregar una hoja vacía
  let avisoPeriodo = '';
  if (movsMes.length === 0 && listaBase.length > 0) {
    movsMes = [...listaBase];
    avisoPeriodo = ' (Movimientos disponibles del período)';
  }

  // Ordenar cronológicamente (del 1ro al último del mes) para secuencia contable clara
  movsMes = [...movsMes].sort((a, b) => new Date(a.fechaHora).getTime() - new Date(b.fechaHora).getTime());

  // Métricas financieras
  const totalFiados = movsMes.filter(m => m.tipo === 'Fiado').reduce((acc, m) => acc + (Number(m.monto) || 0), 0);
  const totalAbonos = movsMes.filter(m => m.tipo === 'Abono').reduce((acc, m) => acc + (Number(m.monto) || 0), 0);
  const cantFiados = movsMes.filter(m => m.tipo === 'Fiado').length;
  const cantAbonos = movsMes.filter(m => m.tipo === 'Abono').length;
  const balanceNeto = totalFiados - totalAbonos;
  const clientesSet = new Set(movsMes.map(m => m.idCliente));
  const cantClientes = clientesSet.size;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = 210;
  const marginX = 14;
  const contentWidth = pageWidth - (marginX * 2); // 182mm

  // ================= ENCABEZADO OPTIMIZADO PARA IMPRESIÓN =================
  // Banda institucional superior #1e3a8a
  doc.setFillColor(30, 58, 138);
  doc.rect(0, 0, pageWidth, 32, 'F');

  // Nombre del Colmado
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text((datosColmado.nombre || 'SÚPER COLMADO DAVID').toUpperCase(), marginX, 11);

  // Título del Reporte
  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(250, 204, 21); // Amarillo dorado
  doc.text(
    opciones?.tituloPersonalizado || `RESUMEN DE MOVIMIENTOS · MES DE ${nombreMes.toUpperCase()} ${anio}`,
    marginX,
    18
  );

  // Datos fiscales y de contacto
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(219, 234, 254);
  const detallesHeader = [
    datosColmado.rnc ? `RNC: ${datosColmado.rnc}` : '',
    datosColmado.telefono ? `Tel: ${datosColmado.telefono}` : '',
    datosColmado.whatsapp ? `WhatsApp: ${datosColmado.whatsapp}` : '',
    datosColmado.direccion ? datosColmado.direccion.substring(0, 48) : ''
  ].filter(Boolean).join(' · ');
  doc.text(detallesHeader, marginX, 23);

  const fechaImpresion = new Date().toLocaleDateString('es-DO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
  doc.text(`Período: ${periodoTexto}${avisoPeriodo} · Emisión: ${fechaImpresion}`, marginX, 28);

  // ================= TARJETAS RESUMEN DE TOTALES (KPIS) =================
  const yKpi = 36;
  const cardH = 17;
  const cardGap = 3.3;
  const cardW = (contentWidth - (cardGap * 3)) / 4; // ~43mm

  // Tarjeta 1: Total Fiados (+)
  doc.setFillColor(254, 242, 242);
  doc.setDrawColor(252, 165, 165);
  doc.roundedRect(marginX, yKpi, cardW, cardH, 2, 2, 'FD');
  doc.setFontSize(6.8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(185, 28, 28);
  doc.text('TOTAL EN FIADOS (+)', marginX + 3, yKpi + 4.5);
  doc.setFontSize(10.5);
  doc.text(formatoMoneda(totalFiados), marginX + 3, yKpi + 10.5);
  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(127, 29, 29);
  doc.text(`${cantFiados} compras / fiados`, marginX + 3, yKpi + 14.5);

  // Tarjeta 2: Total Abonos (-)
  const xCard2 = marginX + cardW + cardGap;
  doc.setFillColor(240, 253, 244);
  doc.setDrawColor(134, 239, 172);
  doc.roundedRect(xCard2, yKpi, cardW, cardH, 2, 2, 'FD');
  doc.setFontSize(6.8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(4, 120, 87);
  doc.text('TOTAL EN ABONOS (-)', xCard2 + 3, yKpi + 4.5);
  doc.setFontSize(10.5);
  doc.text(formatoMoneda(totalAbonos), xCard2 + 3, yKpi + 10.5);
  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(6, 95, 70);
  doc.text(`${cantAbonos} abonos cobrados`, xCard2 + 3, yKpi + 14.5);

  // Tarjeta 3: Balance Neto del Mes
  const xCard3 = xCard2 + cardW + cardGap;
  const esAumentoCartera = balanceNeto > 0;
  if (esAumentoCartera) {
    doc.setFillColor(255, 251, 235);
    doc.setDrawColor(252, 211, 77);
  } else {
    doc.setFillColor(240, 249, 255);
    doc.setDrawColor(147, 197, 253);
  }
  doc.roundedRect(xCard3, yKpi, cardW, cardH, 2, 2, 'FD');
  doc.setFontSize(6.8);
  doc.setFont('helvetica', 'bold');
  if (esAumentoCartera) {
    doc.setTextColor(180, 83, 9);
  } else {
    doc.setTextColor(30, 64, 175);
  }
  doc.text('BALANCE NETO DEL MES', xCard3 + 3, yKpi + 4.5);
  doc.setFontSize(10.5);
  doc.text(formatoMoneda(Math.abs(balanceNeto)), xCard3 + 3, yKpi + 10.5);
  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text(esAumentoCartera ? '↑ Fiado > Cobrado' : '↓ Cobrado > Fiado', xCard3 + 3, yKpi + 14.5);

  // Tarjeta 4: Resumen de Operaciones
  const xCard4 = xCard3 + cardW + cardGap;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(xCard4, yKpi, cardW, cardH, 2, 2, 'FD');
  doc.setFontSize(6.8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(71, 85, 105);
  doc.text('REGISTROS Y CLIENTES', xCard4 + 3, yKpi + 4.5);
  doc.setFontSize(10.5);
  doc.text(`${movsMes.length} operaciones`, xCard4 + 3, yKpi + 10.5);
  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text(`${cantClientes} clientes activos`, xCard4 + 3, yKpi + 14.5);

  // ================= TABLA DE MOVIMIENTOS DETALLADA =================
  const tablaDatos = movsMes.map(m => {
    const esFiado = m.tipo === 'Fiado';
    const fecha = m.fechaHora ? new Date(m.fechaHora) : null;
    const fechaFmt = fecha
      ? `${fecha.getDate().toString().padStart(2, '0')}/${(fecha.getMonth() + 1).toString().padStart(2, '0')} ${fecha.getHours().toString().padStart(2, '0')}:${fecha.getMinutes().toString().padStart(2, '0')}`
      : (m.fechaTexto || '-');
    const clienteStr = m.nombreCliente || 'Cliente';
    const quien = (m.autorizadoNombre && m.autorizadoNombre !== '-')
      ? `${m.autorizadoNombre} (${m.autorizadoParentesco || 'Aut.'})`
      : 'Titular';
    const obs = m.observaciones || (esFiado ? 'Compra a crédito' : 'Abono recibido');

    return [
      `#${m.idMov}`,
      fechaFmt,
      clienteStr,
      quien,
      obs,
      esFiado ? formatoMoneda(m.monto) : '—',
      !esFiado ? formatoMoneda(m.monto) : '—'
    ];
  });

  autoTable(doc, {
    startY: 57,
    margin: { left: marginX, right: marginX, bottom: 20 },
    head: [[
      'No.',
      'Fecha / Hora',
      'Cliente Titular',
      'Quién Retiró / Pagó',
      'Detalle / Observaciones',
      'Fiado (+)',
      'Abono (-)'
    ]],
    body: tablaDatos.length > 0 ? tablaDatos : [
      ['—', '—', 'No se registran movimientos en el mes seleccionado', '—', '—', '—', '—']
    ],
    foot: [
      [
        '',
        '',
        '',
        '',
        'TOTALES DEL MES:',
        formatoMoneda(totalFiados),
        formatoMoneda(totalAbonos)
      ],
      [
        '',
        '',
        '',
        '',
        `BALANCE NETO (${nombreMes.toUpperCase()}):`,
        formatoMoneda(balanceNeto),
        esAumentoCartera ? 'Crédito Neto ↑' : 'Recuperación Neta ↓'
      ]
    ],
    theme: 'grid',
    showHead: 'everyPage',
    headStyles: {
      fillColor: [30, 58, 138],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
      cellPadding: 2,
      halign: 'left'
    },
    styles: {
      fontSize: 7.5,
      cellPadding: 2,
      textColor: [30, 41, 59],
      valign: 'middle',
      lineColor: [226, 232, 240],
      lineWidth: 0.1
    },
    columnStyles: {
      0: { cellWidth: 12, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: 26 },
      2: { cellWidth: 38, fontStyle: 'bold' },
      3: { cellWidth: 30 },
      4: { cellWidth: 'auto' },
      5: { cellWidth: 24, halign: 'right', fontStyle: 'bold', textColor: [185, 28, 28] },
      6: { cellWidth: 24, halign: 'right', fontStyle: 'bold', textColor: [4, 120, 87] }
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252]
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [30, 41, 59],
      fontStyle: 'bold',
      fontSize: 8,
      cellPadding: 2.2
    }
  });

  // Espacio para firmas en la última página
  const lastY = (doc as any).lastAutoTable?.finalY || 200;
  let firmaY = lastY + 12;
  if (firmaY > 255) {
    doc.addPage();
    firmaY = 30;
  }

  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);

  // Línea firma 1
  doc.line(marginX + 8, firmaY + 12, marginX + 70, firmaY + 12);
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('Elaborado y Revisado (Cajero / Admin)', marginX + 9, firmaY + 16);

  // Línea firma 2
  doc.line(pageWidth - marginX - 70, firmaY + 12, pageWidth - marginX - 8, firmaY + 12);
  doc.text('Aprobado y Conforme (Propietario)', pageWidth - marginX - 69, firmaY + 16);

  // Paginación y pie institucional en todas las páginas
  const totalPages = (doc as any).internal.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(marginX, 286, pageWidth - marginX, 286);

    doc.setFontSize(7);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Página ${i} de ${totalPages} · Resumen Mensual de Movimientos · ${datosColmado.nombre} · Tel: ${datosColmado.telefono}`,
      marginX,
      290
    );
    doc.text(
      `Documento Contable Interno · Sistema de Fiados`,
      pageWidth - marginX,
      290,
      { align: 'right' }
    );
  }

  const mesNum = String(mesIndex + 1).padStart(2, '0');
  const nombreArchivo = `Resumen_Mensual_ColmadoDAVID_${anio}_${mesNum}.pdf`;
  void guardarPdfDoc(doc, nombreArchivo);
}

/**
 * Genera y descarga un Reporte Formal de Deuda y Cartera Mensual en formato PDF (A4)
 */
export function generarReporteDeudaMensualPDF(
  resumen: ResumenDeudaMensual,
  datosColmadoParam?: DatosColmado
): void {
  const datosColmado = datosColmadoParam || store.getDatosColmado();
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4' // 210 x 297 mm
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 12;
  const contenidoW = pageWidth - marginX * 2;

  // ================= ENCABEZADO INSTITUCIONAL =================
  // Bloque azul marino
  doc.setFillColor(30, 58, 138);
  doc.rect(0, 0, pageWidth, 28, 'F');

  // Acento dorado inferior
  doc.setFillColor(245, 158, 11);
  doc.rect(0, 28, pageWidth, 2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(datosColmado.nombre.toUpperCase(), marginX, 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(219, 234, 254);
  doc.text(
    `${datosColmado.slogan || 'Control de Fiados y Crédito Comercial'} · RNC/Reg: ${datosColmado.rnc || 'Colmado Registrado'} · Tel: ${datosColmado.telefono}`,
    marginX,
    16
  );
  doc.text(
    `${datosColmado.direccion || 'República Dominicana'} · Moneda Oficial: Peso Dominicano (DOP / RD$)`,
    marginX,
    21
  );

  // Etiqueta del documento a la derecha
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(pageWidth - marginX - 58, 6, 58, 16, 2, 2, 'F');
  doc.setTextColor(30, 58, 138);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('REPORTE DE DEUDA', pageWidth - marginX - 29, 12, { align: 'center' });
  doc.setFontSize(7.5);
  doc.setTextColor(180, 83, 9);
  doc.text('ESTADO DE CUENTAS POR COBRAR', pageWidth - marginX - 29, 17, { align: 'center' });

  // ================= BARRA DE PERÍODO Y EMISIÓN =================
  const yMeta = 34;
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(marginX, yMeta, contenidoW, 8.5, 1.5, 1.5, 'F');

  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'normal');
  doc.text('PERÍODO ANALIZADO:', marginX + 3, yMeta + 5.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(30, 41, 59);
  doc.text(resumen.mesNombre.toUpperCase(), marginX + 36, yMeta + 5.5);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text('FECHA DE EMISIÓN:', pageWidth / 2 + 5, yMeta + 5.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(30, 41, 59);
  doc.text(resumen.fechaGeneracion, pageWidth / 2 + 37, yMeta + 5.5);

  // ================= 4 TARJETAS KPI RESUMEN DE CARTERA =================
  const yKpi = 46;
  const cardH = 17;
  const cardGap = 3;
  const cardW = (contenidoW - cardGap * 3) / 4;

  // Tarjeta 1: Cartera Total Pendiente
  doc.setFillColor(254, 242, 242);
  doc.setDrawColor(254, 202, 202);
  doc.roundedRect(marginX, yKpi, cardW, cardH, 2, 2, 'FD');
  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(153, 27, 27);
  doc.text('TOTAL CARTERA PENDIENTE', marginX + 3, yKpi + 4.5);
  doc.setFontSize(10.5);
  doc.text(formatoMoneda(resumen.totalCartera), marginX + 3, yKpi + 10.5);
  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(185, 28, 28);
  doc.text(`${resumen.clientesConDeuda} clientes con balance`, marginX + 3, yKpi + 14.5);

  // Tarjeta 2: Clientes y Distribución
  const xCard2 = marginX + cardW + cardGap;
  doc.setFillColor(239, 246, 255);
  doc.setDrawColor(191, 219, 254);
  doc.roundedRect(xCard2, yKpi, cardW, cardH, 2, 2, 'FD');
  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(30, 64, 175);
  doc.text('CLIENTES REGISTRADOS', xCard2 + 3, yKpi + 4.5);
  doc.setFontSize(10.5);
  doc.text(`${resumen.totalClientes} Clientes`, xCard2 + 3, yKpi + 10.5);
  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(29, 78, 216);
  doc.text(`${resumen.clientesAlDia} clientes al día (RD$0)`, xCard2 + 3, yKpi + 14.5);

  // Tarjeta 3: Fiado en el Mes
  const xCard3 = xCard2 + cardW + cardGap;
  doc.setFillColor(255, 251, 235);
  doc.setDrawColor(253, 230, 138);
  doc.roundedRect(xCard3, yKpi, cardW, cardH, 2, 2, 'FD');
  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(146, 64, 14);
  doc.text(`FIADO EN ${resumen.mesTextoCorto.toUpperCase()}`, xCard3 + 3, yKpi + 4.5);
  doc.setFontSize(10.5);
  doc.text(formatoMoneda(resumen.totalFiadosMes), xCard3 + 3, yKpi + 10.5);
  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(180, 83, 9);
  doc.text(`Cobrado: ${formatoMoneda(resumen.totalAbonosMes)}`, xCard3 + 3, yKpi + 14.5);

  // Tarjeta 4: Promedio de Saldo
  const xCard4 = xCard3 + cardW + cardGap;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(xCard4, yKpi, cardW, cardH, 2, 2, 'FD');
  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(71, 85, 105);
  doc.text('PROMEDIO POR DEUDOR', xCard4 + 3, yKpi + 4.5);
  doc.setFontSize(10.5);
  doc.text(formatoMoneda(resumen.promedioDeuda), xCard4 + 3, yKpi + 10.5);
  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text(`Cupo usado: ${resumen.ocupacionCreditoPct}% total`, xCard4 + 3, yKpi + 14.5);

  // ================= TABLA DE DEUDORES DETALLADA =================
  let sumaFiadosMes = 0;
  let sumaAbonosMes = 0;
  let sumaSaldoTotal = 0;

  const tablaDatos = resumen.items.map((item, idx) => {
    sumaFiadosMes += item.fiadosMes;
    sumaAbonosMes += item.abonosMes;
    sumaSaldoTotal += item.saldo;

    const apodoStr = item.apodo?.trim() ? ` “${item.apodo.trim()}”` : '';
    const clienteStr = `${item.nombre}${apodoStr}`;
    const telStr = item.telefono || '—';
    const diasStr = item.diasPago || '15,30';
    const limiteStr = item.limite > 0 ? formatoMoneda(item.limite) : '—';
    const fiadosMesStr = item.fiadosMes > 0 ? formatoMoneda(item.fiadosMes) : '—';
    const abonosMesStr = item.abonosMes > 0 ? formatoMoneda(item.abonosMes) : '—';
    const saldoStr = item.saldo > 0 ? formatoMoneda(item.saldo) : 'RD$ 0.00';

    return [
      String(idx + 1),
      clienteStr,
      telStr,
      diasStr,
      limiteStr,
      fiadosMesStr,
      abonosMesStr,
      saldoStr,
      item.estadoMora
    ];
  });

  autoTable(doc, {
    startY: 67,
    margin: { left: marginX, right: marginX, bottom: 22 },
    head: [[
      '#',
      'Cliente Titular',
      'Teléfono',
      'Días Pago',
      'Límite',
      `Fiado (${resumen.mesTextoCorto})`,
      `Abono (${resumen.mesTextoCorto})`,
      'Saldo Pendiente',
      'Antigüedad / Estado'
    ]],
    body: tablaDatos.length > 0 ? tablaDatos : [
      ['—', 'No se registran clientes con saldo pendiente en los criterios seleccionados', '—', '—', '—', '—', '—', '—', '—']
    ],
    foot: [
      [
        '',
        'TOTALES GENERALES:',
        '',
        '',
        `${resumen.items.length} clientes`,
        formatoMoneda(sumaFiadosMes),
        formatoMoneda(sumaAbonosMes),
        formatoMoneda(sumaSaldoTotal),
        resumen.clientesConDeuda > 0 ? `${resumen.clientesConDeuda} deudores` : 'Cartera al día'
      ]
    ],
    theme: 'grid',
    showHead: 'everyPage',
    headStyles: {
      fillColor: [30, 58, 138],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.5,
      cellPadding: 2,
      halign: 'left'
    },
    styles: {
      fontSize: 7,
      cellPadding: 1.8,
      textColor: [30, 41, 59],
      valign: 'middle',
      lineColor: [226, 232, 240],
      lineWidth: 0.1
    },
    columnStyles: {
      0: { cellWidth: 7, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: 42, fontStyle: 'bold' },
      2: { cellWidth: 22 },
      3: { cellWidth: 16, halign: 'center' },
      4: { cellWidth: 20, halign: 'right' },
      5: { cellWidth: 20, halign: 'right', textColor: [185, 28, 28] },
      6: { cellWidth: 20, halign: 'right', textColor: [4, 120, 87] },
      7: { cellWidth: 23, halign: 'right', fontStyle: 'bold', textColor: [185, 28, 28] },
      8: { cellWidth: 'auto', halign: 'center', fontStyle: 'bold' }
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252]
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [30, 41, 59],
      fontStyle: 'bold',
      fontSize: 7.5,
      cellPadding: 2.2
    },
    didParseCell: (data) => {
      // Resaltar celdas según estado de mora
      if (data.section === 'body' && data.column.index === 8) {
        const val = String(data.cell.raw);
        if (val === '+30 días') {
          data.cell.styles.textColor = [185, 28, 28]; // Rojo
        } else if (val === '16-30 días') {
          data.cell.styles.textColor = [217, 119, 6]; // Ámbar
        } else if (val === '0-15 días') {
          data.cell.styles.textColor = [59, 130, 246]; // Azul
        } else if (val === 'Al día') {
          data.cell.styles.textColor = [16, 185, 129]; // Verde
        }
      }
    }
  });

  // ================= SECCIÓN DE FIRMAS CONTABLES =================
  const lastY = (doc as any).lastAutoTable?.finalY || 200;
  let firmaY = lastY + 10;
  if (firmaY > 255) {
    doc.addPage();
    firmaY = 30;
  }

  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);

  // Línea firma 1
  doc.line(marginX + 8, firmaY + 12, marginX + 70, firmaY + 12);
  doc.setFontSize(7.2);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('Elaborado por (Cajero / Administrador)', marginX + 9, firmaY + 16);

  // Línea firma 2
  doc.line(pageWidth - marginX - 70, firmaY + 12, pageWidth - marginX - 8, firmaY + 12);
  doc.text('Aprobado y Conforme (Propietario / Gerencia)', pageWidth - marginX - 69, firmaY + 16);

  // ================= PAGINACIÓN Y PIE INSTITUCIONAL =================
  const totalPages = (doc as any).internal.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(marginX, 286, pageWidth - marginX, 286);

    doc.setFontSize(6.8);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Página ${i} de ${totalPages} · Reporte de Deuda Mensual · ${datosColmado.nombre} · Tel: ${datosColmado.telefono}`,
      marginX,
      290
    );
    doc.text(
      `Colmapp v2.2 · Documento de Control y Cobranza Comercial`,
      pageWidth - marginX,
      290,
      { align: 'right' }
    );
  }

  const cleanColmado = datosColmado.nombre.replace(/[^a-zA-Z0-9]/g, '_');
  const nombreArchivo = `Reporte_Deuda_Mensual_${cleanColmado}_${resumen.anio}_${String(resumen.mesNumero).padStart(2, '0')}.pdf`;
  void guardarPdfDoc(doc, nombreArchivo);
}


