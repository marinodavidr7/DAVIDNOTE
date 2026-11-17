import * as XLSX from 'xlsx';
import { ErpProducto } from '../components/pos/ProductFormModal';
import { store } from './storeService';
import { supabaseSync } from './supabaseSyncService';
import { guardarArchivoConDestino } from '../utils/fileSaver';

/**
 * Normaliza una cadena para comparaciones flexibles:
 * minúsculas, sin tildes, sin signos de puntuación y sin espacios duplicados.
 */
function normalizarTexto(txt: string | null | undefined): string {
  if (!txt) return '';
  return txt
    .toString()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Mapeo inteligente de encabezados de columnas de Excel a campos de ErpProducto
 */
const MAPEO_COLUMNAS: Record<keyof ErpProducto | 'id_alias', string[]> = {
  id: ['id', 'id_producto', 'identificador', 'codigo_id', 'id_item', 'codigo_interno', 'prod_id'],
  id_alias: ['id', 'id_producto', 'identificador'],
  nombre: ['nombre', 'producto', 'articulo', 'item', 'descripcion_producto', 'nombre_producto', 'name', 'title'],
  codigo_barras: ['codigo_barras', 'codigo_de_barras', 'barcode', 'codigo', 'cod_barra', 'cod_barras', 'upc', 'ean', 'sku'],
  categoria: ['categoria', 'category', 'rubro', 'grupo'],
  subcategoria: ['subcategoria', 'subcategory', 'sub_rubro', 'familia'],
  marca: ['marca', 'brand', 'fabricante', 'brand_name'],
  departamento: ['departamento', 'department', 'depto', 'seccion', 'area'],
  unidad_medida: ['unidad_medida', 'unidad_de_medida', 'unidad', 'uom', 'um', 'medida', 'unit'],
  stock: ['stock', 'stock_actual', 'existencia', 'existencias', 'cantidad', 'cantidad_stock', 'qty', 'inventory', 'unidades'],
  stock_minimo: ['stock_minimo', 'stock_min', 'minimo', 'min', 'min_stock'],
  stock_maximo: ['stock_maximo', 'stock_max', 'maximo', 'max', 'max_stock'],
  costo: ['costo_unitario', 'costo_unitario_rd', 'costo', 'costo_compra', 'cost', 'unit_cost', 'costo_u', 'costo_unit'],
  costo_bruto: ['costo_bruto', 'costo_empaque', 'costo_caja', 'costo_paquete'],
  precio: ['precio_de_venta', 'precio_de_venta_rd', 'precio_venta', 'precio', 'precio_unitario', 'pvp', 'price', 'unit_price', 'precio_publico'],
  precio_mayorista: ['precio_mayorista', 'precio_mayorista_rd', 'mayorista', 'precio_por_mayor', 'wholesale_price', 'precio_volumen'],
  unidad_compra: ['unidad_compra', 'unidad_de_compra', 'presentacion_compra', 'empaque_compra', 'compra_por'],
  factor_compra: ['factor_compra', 'factor_de_compra', 'factor_empaque', 'uds_caja', 'cant_por_presentacion', 'unidades_por_caja', 'factor'],
  unidad_venta: ['unidad_venta', 'unidad_de_venta', 'presentacion_venta'],
  factor_venta: ['factor_venta', 'factor_de_venta'],
  estado: ['estado', 'status', 'condicion', 'activo'],
  ubicacion: ['ubicacion', 'pasillo', 'tramo', 'estante', 'anaquel', 'location', 'posicion'],
  descripcion: ['descripcion', 'detalle', 'notas', 'especificaciones', 'description', 'observaciones'],
  proveedor_default: ['proveedor', 'proveedor_id', 'suplidor', 'supplier', 'vendor'],
  usa_envase: ['usa_envase', 'envase', 'retornable', 'lleva_envase'],
  botellas_por_huacal: ['botellas_por_huacal', 'botellas_huacal'],
  costo_huacal: ['costo_huacal'],
  costo_botella: ['costo_botella'],
  costo_envase: ['costo_envase'],
  pack_cantidad: ['pack_cantidad', 'cantidad_pack', 'oferta_cantidad', 'cantidad_lote', 'lote_cantidad'],
  pack_precio: ['pack_precio', 'precio_pack', 'oferta_precio', 'precio_lote', 'lote_precio'],
  imagen: [
    'url_de_la_imagen',
    'url_imagen',
    'url_de_imagen',
    'url_foto',
    'enlace_imagen',
    'link_imagen',
    'imagen',
    'foto',
    'image',
    'image_url',
    'img_url',
    'foto_url',
    'url',
  ],
};

export interface ItemImportacionExcel {
  tipo: 'nuevo' | 'existente';
  filaOriginal: number;
  productoActual?: ErpProducto;
  datos: Partial<ErpProducto>;
  diferencias: {
    precioAnterior?: number;
    precioNuevo?: number;
    costoAnterior?: number;
    costoNuevo?: number;
    stockAnterior?: number;
    stockNuevo?: number;
  };
  advertencias: string[];
}

export interface ResultadoParseoExcel {
  totalFilas: number;
  itemsValidos: ItemImportacionExcel[];
  filasInvalidas: { fila: number; motivo: string; datos?: any }[];
  totalNuevos: number;
  totalExistentes: number;
  totalCambiosPrecio: number;
  totalCambiosCosto: number;
}

export interface OpcionesImportacionExcel {
  actualizarPrecios: boolean;
  actualizarCostos: boolean;
  modoStock: 'reemplazar' | 'sumar' | 'mantener';
  actualizarDatosGenerales: boolean;
  incorporarNuevos: boolean;
}

export const excelService = {
  /**
   * 1. EXPORTACIÓN A EXCEL (.xlsx)
   * Genera un libro con 2 hojas:
   * - Hoja 1: Catálogo de Productos con todas las columnas estructuradas
   * - Hoja 2: Resumen Ejecutivo de Inventario y Capital con métricas financieras
   */
  /**
   * 1. CREACIÓN DEL LIBRO EXCEL (.xlsx)
   */
  crearLibroProductos(productos: ErpProducto[]): XLSX.WorkBook {
    if (!productos || productos.length === 0) {
      throw new Error('No hay productos para exportar.');
    }

    const headers = [
      'ID',
      'Nombre',
      'Código de Barras',
      'Categoría',
      'Subcategoría',
      'Marca',
      'Departamento',
      'Unidad de Medida',
      'Stock Actual',
      'Stock Mínimo',
      'Stock Máximo',
      'Costo Unitario (RD$)',
      'Precio de Venta (RD$)',
      'Precio Mayorista (RD$)',
      'Unidad de Compra',
      'Factor de Compra',
      'Unidad de Venta',
      'Factor de Venta',
      'Estado',
      'Ubicación',
      'Descripción',
      'URL de la Imagen',
    ];

    const dataRows = productos.map((p) => [
      p.id,
      p.nombre || '',
      p.codigo_barras || '',
      p.categoria || 'General',
      p.subcategoria || '',
      p.marca || '',
      p.departamento || 'Alimentos y Bebidas',
      p.unidad_medida || 'Unidad',
      Number(p.stock || 0),
      Number(p.stock_minimo ?? 5),
      Number(p.stock_maximo ?? 0),
      Number(p.costo || 0),
      Number(p.precio || 0),
      Number(p.precio_mayorista ?? 0),
      p.unidad_compra || 'Unidad',
      Number(p.factor_compra ?? 1),
      p.unidad_venta || 'Unidad',
      Number(p.factor_venta ?? 1),
      p.estado || 'Activo',
      p.ubicacion || '',
      p.descripcion || '',
      p.imagen || '',
    ]);

    // Crear libro de trabajo
    const wb = XLSX.utils.book_new();

    // ─── Hoja 1: Catálogo Completo ───
    const wsProductos = XLSX.utils.aoa_to_sheet([headers, ...dataRows]);

    // Anchos automáticos de columna
    const colWidths = headers.map((h, colIdx) => {
      let maxLen = h.length;
      dataRows.forEach((row) => {
        const val = row[colIdx];
        const str = val !== undefined && val !== null ? String(val) : '';
        if (str.length > maxLen) {
          maxLen = str.length;
        }
      });
      return { wch: Math.min(Math.max(maxLen + 3, 11), 50) };
    });
    wsProductos['!cols'] = colWidths;

    XLSX.utils.book_append_sheet(wb, wsProductos, 'Catálogo de Productos');

    // ─── Hoja 2: Resumen de Inventario y Capital ───
    let totalStock = 0;
    let totalCostoVal = 0;
    let totalPrecioVal = 0;
    let bajosCount = 0;
    let agotadosCount = 0;
    const catsSet = new Set<string>();

    productos.forEach((p) => {
      const st = Math.max(0, Number(p.stock || 0));
      const c = Math.max(0, Number(p.costo || 0));
      const pr = Math.max(0, Number(p.precio || 0));
      const sMin = Number(p.stock_minimo ?? 5);

      totalStock += st;
      totalCostoVal += st * c;
      totalPrecioVal += st * pr;

      if (p.estado !== 'Inactivo') {
        if (st <= 0) agotadosCount++;
        else if (st <= sMin) bajosCount++;
      }

      if (p.categoria) catsSet.add(p.categoria);
    });

    const gananciaEstimada = totalPrecioVal - totalCostoVal;
    const margenProm = totalPrecioVal > 0 ? (gananciaEstimada / totalPrecioVal) * 100 : 0;
    const fechaActual = new Date().toLocaleString('es-DO', {
      dateStyle: 'full',
      timeStyle: 'medium',
    });

    const resumenData: (string | number)[][] = [
      ['COLMAPP - RESUMEN EJECUTIVO DE INVENTARIO Y CAPITAL', ''],
      ['Fecha de Generación', fechaActual],
      ['Sistema', 'Colmapp v2.2 - ERP y Punto de Venta'],
      ['', ''],
      ['MÉTRICA / INDICADOR', 'VALOR'],
      ['Total de Productos Registrados', productos.length],
      ['Total de Unidades Físicas en Almacén', totalStock],
      ['Categorías / Departamentos Activos', catsSet.size],
      ['', ''],
      ['VALORIZACIÓN FINANCIERA', 'VALOR (RD$)'],
      ['Valor Total del Stock (a Costo Unitario)', Math.round(totalCostoVal * 100) / 100],
      ['Valor Total Estimado (a Precio de Venta)', Math.round(totalPrecioVal * 100) / 100],
      ['Ganancia Bruta Potencial Proyectada', Math.round(gananciaEstimada * 100) / 100],
      ['Margen de Ganancia Promedio Proyectado (%)', `${margenProm.toFixed(1)}%`],
      ['', ''],
      ['ESTADO DE EXISTENCIAS Y ALERTAS', 'CANTIDAD'],
      ['Productos con Nivel Bajo (≤ Mínimo)', bajosCount],
      ['Productos Agotados (Stock 0)', agotadosCount],
      ['Productos con Existencia Normal', productos.length - (bajosCount + agotadosCount)],
    ];

    const wsResumen = XLSX.utils.aoa_to_sheet(resumenData);
    wsResumen['!cols'] = [{ wch: 45 }, { wch: 30 }];
    XLSX.utils.book_append_sheet(wb, wsResumen, 'Resumen de Inventario');

    return wb;
  },

  /**
   * Genera el archivo XLSX en memoria (Uint8Array y Blob) para respaldos en la nube.
   */
  generarXlsxBuffer(productos: ErpProducto[], nombreArchivo?: string): { buffer: Uint8Array; blob: Blob; filename: string; totalItems: number } {
    const wb = this.crearLibroProductos(productos);
    const arrayBuf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
    const buffer = new Uint8Array(arrayBuf);
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const fechaCorta = new Date().toISOString().slice(0, 10);
    const filename = nombreArchivo || `Colmapp_Inventario_${fechaCorta}.xlsx`;
    return { buffer, blob, filename, totalItems: productos.length };
  },

  /**
   * 2. EXPORTACIÓN DIRECTA A EXCEL (.xlsx)
   * Pregunta al usuario la ubicación donde guardar (Save File Picker o Share nativo de Android)
   */
  async exportarProductosExcel(productos: ErpProducto[], nombreArchivo?: string): Promise<void> {
    const wb = this.crearLibroProductos(productos);
    const fechaCorta = new Date().toISOString().slice(0, 10);
    const filename = nombreArchivo || `Colmapp_Inventario_${fechaCorta}.xlsx`;
    const arrayBuf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
    await guardarArchivoConDestino(
      arrayBuf,
      filename,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
  },

  /**
   * 3. DESCARGA DE PLANTILLA OFICIAL (.xlsx)
   * Genera un archivo modelo con ejemplos de colmados dominicanos
   * y una hoja completa de instrucciones campo por campo.
   */
  async descargarPlantillaOficial(): Promise<void> {
    const wb = XLSX.utils.book_new();

    const headers = [
      'ID',
      'Nombre',
      'Código de Barras',
      'Categoría',
      'Subcategoría',
      'Marca',
      'Departamento',
      'Unidad de Medida',
      'Stock Actual',
      'Stock Mínimo',
      'Stock Máximo',
      'Costo Unitario (RD$)',
      'Precio de Venta (RD$)',
      'Precio Mayorista (RD$)',
      'Unidad de Compra',
      'Factor de Compra',
      'Unidad de Venta',
      'Factor de Venta',
      'Estado',
      'Ubicación',
      'Descripción',
      'URL de la Imagen',
    ];

    // Ejemplos realistas para colmados
    const ejemplos = [
      [
        '',
        'Arroz Campo 10 lbs',
        '7461234567890',
        'Abarrotes',
        'Arroz',
        'Campo',
        'Alimentos y Bebidas',
        'Saco',
        25,
        5,
        50,
        360.0,
        425.0,
        400.0,
        'Saco',
        1,
        'Saco',
        1,
        'Activo',
        'Pasillo A-01',
        'Arroz blanco selecto 10 lbs',
        'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=400',
      ],
      [
        '',
        'Cerveza Presidente Regular 650ml',
        '7460001002003',
        'Bebidas Alcohólicas',
        'Cervezas',
        'Presidente',
        'Bebidas',
        'Botella',
        96,
        16,
        160,
        155.0,
        190.0,
        180.0,
        'Caja',
        16,
        'Botella',
        1,
        'Activo',
        'Nevera 1',
        'Cerveza rubia 650ml retornable (Caja de 16 botellas)',
        'https://images.unsplash.com/photo-1608270191873-1991ea407c03?w=400',
      ],
      [
        '',
        'Afeitadora Bic Sensitive',
        '703307195140',
        'Higiene',
        'Afeitado',
        'Bic',
        'Cuidado Personal',
        'Unidad',
        72,
        10,
        120,
        20.28,
        30.0,
        25.0,
        'Paquete',
        36,
        'Unidad',
        1,
        'Activo',
        'Tramo B-03',
        'Máquina de afeitar desechable paquete de 36 unidades',
        '',
      ],
      [
        '',
        'Aceite Crisol 1 Galón',
        '7460123987456',
        'Abarrotes',
        'Aceites',
        'Crisol',
        'Alimentos y Bebidas',
        'Galón',
        18,
        4,
        30,
        485.0,
        560.0,
        530.0,
        'Caja',
        4,
        'Galón',
        1,
        'Activo',
        'Pasillo A-02',
        'Aceite vegetal 128 oz (Caja de 4 galones)',
        'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=400',
      ],
      [
        '',
        'Leche Rica Entera 1 Litro',
        '7460111223344',
        'Lácteos',
        'Leche',
        'Rica',
        'Alimentos y Bebidas',
        'Litro',
        48,
        12,
        96,
        68.5,
        85.0,
        80.0,
        'Caja',
        12,
        'Litro',
        1,
        'Activo',
        'Tramo L-01',
        'Leche pasteurizada UHT 1L (Caja de 12 unidades)',
        'https://images.unsplash.com/photo-1550583724-b2692b85b150?w=400',
      ],
    ];

    const wsPlantilla = XLSX.utils.aoa_to_sheet([headers, ...ejemplos]);
    wsPlantilla['!cols'] = headers.map((h) => ({ wch: Math.max(h.length + 3, 14) }));
    XLSX.utils.book_append_sheet(wb, wsPlantilla, 'Plantilla Catálogo');

    // ─── Hoja 2: Instrucciones y Factores de Empaque ───
    const instrucciones = [
      ['COLMAPP - GUÍA OFICIAL PARA LLENADO DE PLANTILLA EXCEL', '', '', ''],
      ['', '', '', ''],
      ['COLUMNA', 'OBLIGATORIO', 'TIPO / VALOR', 'DESCRIPCIÓN Y CONSEJOS CLAVE'],
      ['ID', 'No (Opcional)', 'Número entero', 'Dejar vacío para PRODUCTOS NUEVOS. Si colocas un ID existente de Colmapp, el sistema actualizará ese producto específico.'],
      ['Nombre', 'SÍ', 'Texto', 'Nombre comercial claro del producto (ej: "Arroz Campo 10 lbs", "Afeitadora Bic").'],
      ['Código de Barras', 'No', 'Texto o números', 'Código de barras de la etiqueta o empaque. Si coincide con un producto existente, el sistema lo asociará automáticamente para evitar duplicados.'],
      ['Categoría', 'Recomendado', 'Texto', 'Categoría principal (ej: Abarrotes, Bebidas, Higiene, Lácteos, Limpieza).'],
      ['Subcategoría', 'No', 'Texto', 'Subgrupo específico (ej: Cervezas, Aceites, Arroz, Desodorantes).'],
      ['Marca', 'No', 'Texto', 'Marca del fabricante (ej: Presidente, Baldom, Frito Lay, Bic).'],
      ['Departamento', 'No', 'Texto', 'Departamento general (ej: Alimentos y Bebidas, Cuidado Personal).'],
      ['Unidad de Medida', 'Recomendado', 'Texto', 'Unidad de venta base (Unidad, Libra, Galón, Caja, Paquete, Six Pack, Fardo, Saco, Botella).'],
      ['Stock Actual', 'SÍ', 'Número', 'Cantidad de UNIDADES INDIVIDUALES actualmente disponibles en el colmado.'],
      ['Stock Mínimo', 'No', 'Número (Default: 5)', 'Nivel mínimo para generar alertas amarillas en el módulo de inventario.'],
      ['Stock Máximo', 'No', 'Número (Default: 0)', 'Límite máximo recomendado para evitar sobrestock.'],
      ['Costo Unitario (RD$)', 'SÍ', 'Número decimal', 'Costo de compra por CADA UNIDAD INDIVIDUAL de venta. (Ej: si la caja de 36 cuesta RD$ 730.08, el costo unitario es 730.08 / 36 = 20.28).'],
      ['Precio de Venta (RD$)', 'SÍ', 'Número decimal', 'Precio cobrado al cliente al detalle por 1 unidad individual.'],
      ['Precio Mayorista (RD$)', 'No', 'Número decimal', 'Precio especial para ventas por volumen o clientes preferenciales.'],
      ['Unidad de Compra', 'Recomendado', 'Texto', 'Cómo compras al mayorista (ej: Caja, Paquete, Six Pack, Fardo, Saco).'],
      ['Factor de Compra', 'MUY IMPORTANTE', 'Número entero', 'Cantidad de unidades individuales que vienen dentro de la Unidad de Compra. Ejemplo: Si compras caja de 32 afeitadoras, coloca 32. Al registrar entrada de 1 caja, el sistema ingresará automáticamente 32 unidades al stock.'],
      ['Unidad de Venta', 'Recomendado', 'Texto', 'Cómo vendes al cliente al detalle (Unidad, Botella, Libra).'],
      ['Factor de Venta', 'No', 'Número entero', 'Factor de venta individual (normalmente 1).'],
      ['Estado', 'No', 'Activo o Inactivo', 'Por defecto "Activo". Si colocas "Inactivo", no saldrá en el POS para vender.'],
      ['Ubicación', 'No', 'Texto', 'Ubicación física en el colmado (ej: Pasillo A-01, Nevera 1, Tramo B).'],
      ['Descripción', 'No', 'Texto', 'Notas o detalles adicionales del producto.'],
      ['URL de la Imagen', 'No (Opcional)', 'Texto / Enlace URL', 'Enlace directo o ruta a la foto del producto (ej: https://.../foto.jpg o /assets/products/arroz.jpg). Se mostrará automáticamente en el Punto de Venta (POS).'],
    ];

    const wsInstrucciones = XLSX.utils.aoa_to_sheet(instrucciones);
    wsInstrucciones['!cols'] = [{ wch: 25 }, { wch: 18 }, { wch: 22 }, { wch: 75 }];
    XLSX.utils.book_append_sheet(wb, wsInstrucciones, 'Guía de Llenado');

    const arrayBuf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
    await guardarArchivoConDestino(
      arrayBuf,
      'Plantilla_Oficial_Productos_Colmapp.xlsx',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
  },

  /**
   * 2. PARSEO INTELIGENTE DE EXCEL (.xlsx)
   * Lee el archivo binario, reconoce encabezados de columnas con mapeo flexible,
   * y detecta productos existentes vs nuevos.
   */
  async parsearExcelProductos(
    file: File,
    productosActuales: ErpProducto[]
  ): Promise<ResultadoParseoExcel> {
    const buffer = await file.arrayBuffer();
    const wb = XLSX.read(buffer, { type: 'array' });

    if (!wb.SheetNames || wb.SheetNames.length === 0) {
      throw new Error('El archivo Excel no contiene ninguna hoja.');
    }

    // Buscar la hoja de catálogo (o la primera hoja por defecto)
    let sheetName = wb.SheetNames[0];
    const candName = wb.SheetNames.find(
      (n) => n.toLowerCase().includes('cat') || n.toLowerCase().includes('prod') || n.toLowerCase().includes('plant')
    );
    if (candName) sheetName = candName;

    const ws = wb.Sheets[sheetName];
    if (!ws) {
      throw new Error(`No se pudo leer la hoja "${sheetName}" del Excel.`);
    }

    // Convertir hoja a matriz de arreglos crudos
    const rawData = XLSX.utils.sheet_to_json<any[]>(ws, { header: 1, defval: '' });
    if (!rawData || rawData.length === 0) {
      throw new Error('La hoja seleccionada está vacía.');
    }

    // Encontrar la fila de encabezados (buscar la fila que contenga palabras clave como 'nombre', 'precio', 'producto')
    let headerRowIdx = -1;
    let columnaMap: Record<number, keyof ErpProducto> = {};

    for (let r = 0; r < Math.min(rawData.length, 10); r++) {
      const row = rawData[r];
      if (!Array.isArray(row)) continue;

      const tempMap: Record<number, keyof ErpProducto> = {};
      let matches = 0;

      row.forEach((colVal, colIdx) => {
        const norm = normalizarTexto(colVal);
        if (!norm) return;

        // Buscar coincidencia en MAPEO_COLUMNAS
        for (const [campo, aliases] of Object.entries(MAPEO_COLUMNAS)) {
          if (aliases.some((alias) => norm === normalizarTexto(alias) || norm.includes(normalizarTexto(alias)))) {
            const campoKey = campo === 'id_alias' ? 'id' : (campo as keyof ErpProducto);
            tempMap[colIdx] = campoKey;
            matches++;
            break;
          }
        }
      });

      // Si detectamos al menos 'nombre' o 'precio' o al menos 3 columnas reconocidas
      const hasNombre = Object.values(tempMap).includes('nombre');
      const hasPrecio = Object.values(tempMap).includes('precio');
      if ((hasNombre && hasPrecio) || matches >= 3) {
        headerRowIdx = r;
        columnaMap = tempMap;
        break;
      }
    }

    if (headerRowIdx === -1) {
      throw new Error(
        'No se encontraron encabezados reconocibles en las primeras filas del archivo. Asegúrate de incluir al menos "Nombre" y "Precio".'
      );
    }

    // Indexar productos actuales para matching rápido:
    // 1) Por ID numérico
    const indexById = new Map<number, ErpProducto>();
    // 2) Por Código de Barras (trim y lowercase)
    const indexByBarcode = new Map<string, ErpProducto>();
    // 3) Por Nombre normalizado
    const indexByName = new Map<string, ErpProducto>();

    productosActuales.forEach((p) => {
      if (p.id) indexById.set(Number(p.id), p);
      if (p.codigo_barras && p.codigo_barras.trim()) {
        indexByBarcode.set(p.codigo_barras.trim().toLowerCase(), p);
      }
      if (p.nombre && p.nombre.trim()) {
        indexByName.set(normalizarTexto(p.nombre), p);
      }
    });

    const itemsValidos: ItemImportacionExcel[] = [];
    const filasInvalidas: { fila: number; motivo: string; datos?: any }[] = [];

    // Procesar filas de datos
    for (let r = headerRowIdx + 1; r < rawData.length; r++) {
      const row = rawData[r];
      if (!Array.isArray(row) || row.every((c) => c === '' || c === null || c === undefined)) {
        continue; // Fila vacía
      }

      const parsed: Partial<ErpProducto> = {};
      const advertencias: string[] = [];

      row.forEach((cellVal, colIdx) => {
        const campo = columnaMap[colIdx];
        if (!campo) return;

        let strVal = cellVal !== undefined && cellVal !== null ? String(cellVal).trim() : '';

        switch (campo) {
          case 'id': {
            const num = parseInt(strVal, 10);
            if (!isNaN(num) && num > 0) parsed.id = num;
            break;
          }
          case 'nombre':
            parsed.nombre = strVal;
            break;
          case 'codigo_barras':
            parsed.codigo_barras = strVal;
            break;
          case 'stock':
          case 'stock_minimo':
          case 'stock_maximo':
          case 'factor_compra':
          case 'factor_venta':
          case 'costo':
          case 'costo_bruto':
          case 'precio':
          case 'precio_mayorista':
          case 'pack_cantidad':
          case 'pack_precio': {
            // Limpiar signos como RD$, $, comas
            const cleaned = strVal.replace(/[^\d.-]/g, '');
            const num = parseFloat(cleaned);
            if (!isNaN(num)) {
              (parsed as any)[campo] = num;
            }
            break;
          }
          case 'estado': {
            const normEst = normalizarTexto(strVal);
            if (normEst.includes('inac') || normEst === '0' || normEst === 'no') {
              parsed.estado = 'Inactivo';
            } else {
              parsed.estado = 'Activo';
            }
            break;
          }
          default:
            (parsed as any)[campo] = strVal;
            break;
        }
      });

      // Validar que tenga al menos un nombre
      if (!parsed.nombre || parsed.nombre.trim().length === 0) {
        filasInvalidas.push({
          fila: r + 1,
          motivo: 'El producto no tiene nombre especificado.',
          datos: parsed,
        });
        continue;
      }

      // Matching: identificar si es existente o nuevo
      let productoExistente: ErpProducto | undefined;

      // 1. Match por ID
      if (parsed.id && indexById.has(parsed.id)) {
        productoExistente = indexById.get(parsed.id);
      }

      // 2. Match por Código de Barras
      if (!productoExistente && parsed.codigo_barras && parsed.codigo_barras.trim()) {
        const cleanBar = parsed.codigo_barras.trim().toLowerCase();
        if (indexByBarcode.has(cleanBar)) {
          productoExistente = indexByBarcode.get(cleanBar);
        }
      }

      // 3. Match por Nombre normalizado
      if (!productoExistente && parsed.nombre) {
        const normNom = normalizarTexto(parsed.nombre);
        if (indexByName.has(normNom)) {
          productoExistente = indexByName.get(normNom);
        }
      }

      const tipo: 'nuevo' | 'existente' = productoExistente ? 'existente' : 'nuevo';

      const diferencias: ItemImportacionExcel['diferencias'] = {};
      if (productoExistente) {
        if (parsed.precio !== undefined && Number(parsed.precio) !== Number(productoExistente.precio || 0)) {
          diferencias.precioAnterior = Number(productoExistente.precio || 0);
          diferencias.precioNuevo = Number(parsed.precio);
        }
        if (parsed.costo !== undefined && Number(parsed.costo) !== Number(productoExistente.costo || 0)) {
          diferencias.costoAnterior = Number(productoExistente.costo || 0);
          diferencias.costoNuevo = Number(parsed.costo);
        }
        if (parsed.stock !== undefined && Number(parsed.stock) !== Number(productoExistente.stock || 0)) {
          diferencias.stockAnterior = Number(productoExistente.stock || 0);
          diferencias.stockNuevo = Number(parsed.stock);
        }
      }

      itemsValidos.push({
        tipo,
        filaOriginal: r + 1,
        productoActual: productoExistente,
        datos: parsed,
        diferencias,
        advertencias,
      });
    }

    const totalNuevos = itemsValidos.filter((i) => i.tipo === 'nuevo').length;
    const totalExistentes = itemsValidos.filter((i) => i.tipo === 'existente').length;
    const totalCambiosPrecio = itemsValidos.filter((i) => i.diferencias.precioNuevo !== undefined).length;
    const totalCambiosCosto = itemsValidos.filter((i) => i.diferencias.costoNuevo !== undefined).length;

    return {
      totalFilas: rawData.length - (headerRowIdx + 1),
      itemsValidos,
      filasInvalidas,
      totalNuevos,
      totalExistentes,
      totalCambiosPrecio,
      totalCambiosCosto,
    };
  },

  /**
   * 4. APLICACIÓN DE LA IMPORTACIÓN
   * Combina los productos importados con el catálogo actual,
   * respetando las opciones seleccionadas, registrando logs de auditoría
   * y sincronizando con Supabase.
   */
  async aplicarImportacionExcel(
    items: ItemImportacionExcel[],
    productosActuales: ErpProducto[],
    opciones: OpcionesImportacionExcel,
    usuarioNombre?: string
  ): Promise<{
    productosResultado: ErpProducto[];
    creados: number;
    actualizados: number;
    cambiosPreciosRegistrados: number;
  }> {
    const adminUser = usuarioNombre || store.getActiveAdminUser().nombre || 'Administrador';
    const listaActual = [...productosActuales];
    let maxId = listaActual.reduce((max, p) => Math.max(max, Number(p.id) || 0), 0);

    let creados = 0;
    let actualizados = 0;
    let cambiosPreciosRegistrados = 0;

    const productosParaSincronizar: ErpProducto[] = [];

    const indexByIdMap = new Map<number, number>();
    for (let i = 0; i < listaActual.length; i++) {
      indexByIdMap.set(Number(listaActual[i].id), i);
    }

    for (const item of items) {
      if (item.tipo === 'existente' && item.productoActual) {
        const prodIndex = indexByIdMap.get(Number(item.productoActual.id)) ?? -1;
        if (prodIndex === -1) continue;

        const actual = { ...listaActual[prodIndex] };
        const precioAnterior = Number(actual.precio || 0);
        const costoAnterior = Number(actual.costo || 0);

        let huboCambio = false;

        // Actualizar datos generales si está activo
        if (opciones.actualizarDatosGenerales) {
          if (item.datos.nombre) actual.nombre = item.datos.nombre;
          if (item.datos.codigo_barras !== undefined) actual.codigo_barras = item.datos.codigo_barras;
          if (item.datos.categoria) actual.categoria = item.datos.categoria;
          if (item.datos.subcategoria !== undefined) actual.subcategoria = item.datos.subcategoria;
          if (item.datos.marca !== undefined) actual.marca = item.datos.marca;
          if (item.datos.departamento !== undefined) actual.departamento = item.datos.departamento;
          if (item.datos.unidad_medida) actual.unidad_medida = item.datos.unidad_medida;
          if (item.datos.unidad_compra) actual.unidad_compra = item.datos.unidad_compra;
          if (item.datos.factor_compra) actual.factor_compra = item.datos.factor_compra;
          if (item.datos.unidad_venta) actual.unidad_venta = item.datos.unidad_venta;
          if (item.datos.factor_venta) actual.factor_venta = item.datos.factor_venta;
          if (item.datos.stock_minimo !== undefined) actual.stock_minimo = item.datos.stock_minimo;
          if (item.datos.stock_maximo !== undefined) actual.stock_maximo = item.datos.stock_maximo;
          if (item.datos.ubicacion !== undefined) actual.ubicacion = item.datos.ubicacion;
          if (item.datos.descripcion !== undefined) actual.descripcion = item.datos.descripcion;
          if (item.datos.estado) actual.estado = item.datos.estado;
          if (item.datos.imagen !== undefined && item.datos.imagen) actual.imagen = item.datos.imagen;
          huboCambio = true;
        }

        // Actualizar precios si está activo
        if (opciones.actualizarPrecios) {
          if (item.datos.precio !== undefined) {
            actual.precio = Number(item.datos.precio);
            huboCambio = true;
          }
          if (item.datos.precio_mayorista !== undefined) {
            actual.precio_mayorista = Number(item.datos.precio_mayorista);
            huboCambio = true;
          }
          if (item.datos.pack_cantidad !== undefined) {
            actual.pack_cantidad = Number(item.datos.pack_cantidad);
            huboCambio = true;
          }
          if (item.datos.pack_precio !== undefined) {
            actual.pack_precio = Number(item.datos.pack_precio);
            huboCambio = true;
          }
        }

        // Actualizar costos si está activo
        if (opciones.actualizarCostos && item.datos.costo !== undefined) {
          actual.costo = Number(item.datos.costo);
          if (actual.factor_compra && actual.factor_compra > 1) {
            actual.costo_bruto = actual.costo * actual.factor_compra;
          }
          huboCambio = true;
        }

        // Modo de Stock
        if (item.datos.stock !== undefined && opciones.modoStock !== 'mantener') {
          const incomingStock = Number(item.datos.stock || 0);
          if (opciones.modoStock === 'reemplazar') {
            actual.stock = incomingStock;
            huboCambio = true;
          } else if (opciones.modoStock === 'sumar') {
            actual.stock = Number(actual.stock || 0) + incomingStock;
            huboCambio = true;
          }
        }

        if (huboCambio) {
          listaActual[prodIndex] = actual;
          actualizados++;
          productosParaSincronizar.push(actual);

          // Auditoría: si varió precio o costo, registrar en historial
          const precioNuevo = Number(actual.precio || 0);
          const costoNuevo = Number(actual.costo || 0);
          if (
            (opciones.actualizarPrecios && precioNuevo !== precioAnterior) ||
            (opciones.actualizarCostos && costoNuevo !== costoAnterior)
          ) {
            try {
              store.registrarCambioPrecio({
                producto_id: actual.id,
                producto_nombre: actual.nombre,
                precio_anterior: precioAnterior,
                precio_nuevo: precioNuevo,
                costo_anterior: costoAnterior,
                costo_nuevo: costoNuevo,
                usuario: adminUser,
                motivo: 'Importación masiva Excel (.xlsx)',
              });
              cambiosPreciosRegistrados++;
            } catch (err) {
              console.warn('Error registrando cambio de precio en auditoría:', err);
            }
          }
        }
      } else if (item.tipo === 'nuevo' && opciones.incorporarNuevos) {
        maxId++;
        const nuevoProd: ErpProducto = {
          id: item.datos.id && item.datos.id > maxId ? item.datos.id : maxId,
          nombre: item.datos.nombre || `Producto Nuevo #${maxId}`,
          codigo_barras: item.datos.codigo_barras || '',
          categoria: item.datos.categoria || 'General',
          subcategoria: item.datos.subcategoria || '',
          marca: item.datos.marca || '',
          departamento: item.datos.departamento || 'Alimentos y Bebidas',
          unidad_medida: item.datos.unidad_medida || 'Unidad',
          stock: Number(item.datos.stock ?? 0),
          stock_minimo: Number(item.datos.stock_minimo ?? 5),
          stock_maximo: Number(item.datos.stock_maximo ?? 0),
          costo: Number(item.datos.costo ?? 0),
          costo_bruto: Number(item.datos.costo_bruto ?? 0),
          precio: Number(item.datos.precio ?? 0),
          precio_mayorista: Number(item.datos.precio_mayorista ?? 0),
          unidad_compra: item.datos.unidad_compra || 'Unidad',
          factor_compra: Number(item.datos.factor_compra ?? 1),
          unidad_venta: item.datos.unidad_venta || 'Unidad',
          factor_venta: Number(item.datos.factor_venta ?? 1),
          pack_cantidad: item.datos.pack_cantidad !== undefined ? Number(item.datos.pack_cantidad) : undefined,
          pack_precio: item.datos.pack_precio !== undefined ? Number(item.datos.pack_precio) : undefined,
          estado: item.datos.estado || 'Activo',
          ubicacion: item.datos.ubicacion || '',
          descripcion: item.datos.descripcion || '',
          imagen: item.datos.imagen || '',
        };

        listaActual.push(nuevoProd);
        creados++;
        productosParaSincronizar.push(nuevoProd);
      }
    }

    // Auto-registrar categorías y departamentos nuevos descubiertos en el archivo
    try {
      const rawCats = localStorage.getItem('mdr_categorias_tsx');
      let catalogoCategorias: any[] = rawCats ? JSON.parse(rawCats) : [];
      if (!Array.isArray(catalogoCategorias)) catalogoCategorias = [];

      const rawDeptos = localStorage.getItem('mdr_departamentos_tsx');
      let catalogoDeptos: string[] = rawDeptos ? JSON.parse(rawDeptos) : [];
      if (!Array.isArray(catalogoDeptos)) catalogoDeptos = [];

      let huboCambioCategorias = false;
      let huboCambioDeptos = false;
      let maxCatId = catalogoCategorias.reduce((max, c) => Math.max(max, Number(c.id) || 0), 0);
      const deptosSet = new Set(catalogoDeptos.map((d) => String(d).toLowerCase()));
      const catsSet = new Set(catalogoCategorias.map((c) => String(c.nombre || '').toLowerCase()));

      listaActual.forEach((p) => {
        if (p.departamento && p.departamento.trim()) {
          const deptoTrim = p.departamento.trim();
          const low = deptoTrim.toLowerCase();
          if (!deptosSet.has(low)) {
            deptosSet.add(low);
            catalogoDeptos.push(deptoTrim);
            huboCambioDeptos = true;
          }
        }

        if (p.categoria && p.categoria.trim()) {
          const catTrim = p.categoria.trim();
          const low = catTrim.toLowerCase();
          if (!catsSet.has(low)) {
            catsSet.add(low);
            maxCatId++;
            catalogoCategorias.push({
              id: maxCatId,
              nombre: catTrim,
              departamento: p.departamento || 'Alimentos y Bebidas',
              subcategorias: p.subcategoria ? [p.subcategoria] : [],
              marcas: p.marca ? [p.marca] : [],
              activa: true,
              estado: 'Activo',
            });
            huboCambioCategorias = true;
          }
        }
      });

      if (huboCambioDeptos) {
        localStorage.setItem('mdr_departamentos_tsx', JSON.stringify(catalogoDeptos));
      }
      if (huboCambioCategorias) {
        localStorage.setItem('mdr_categorias_tsx', JSON.stringify(catalogoCategorias));
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('colmapp_categorias_updated'));
        }
      }
    } catch (e) {
      console.warn('Error auto-registrando categorías o departamentos nuevos:', e);
    }

    // Persistir en almacenamiento local (respetando si es demo o real)
    try {
      const storageKey = store.isDemoSession() ? 'mdr_pos_demo_products' : 'mdr_pos_real_products';
      localStorage.setItem(storageKey, JSON.stringify(listaActual));
    } catch (e) {
      console.warn('Error persistiendo productos en localStorage:', e);
    }

    // Sincronizar en Supabase si no es sesión demo
    if (!store.isDemoSession() && productosParaSincronizar.length > 0) {
      try {
        void supabaseSync.syncAllProductsToSupabase(listaActual);
      } catch (e) {
        console.warn('Error sincronizando productos con Supabase:', e);
      }
    }

    return {
      productosResultado: listaActual,
      creados,
      actualizados,
      cambiosPreciosRegistrados,
    };
  },
};
