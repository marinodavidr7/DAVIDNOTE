import * as XLSX from 'xlsx';
import { ErpProducto } from '../components/pos/ProductFormModal';

export interface ParsedXlsxProduct {
  id?: number;
  nombre: string;
  codigo_barras?: string;
  descripcion?: string;
  departamento?: string;
  categoria?: string;
  subcategoria?: string;
  marca?: string;
  unidad_medida?: string;
  stock?: number;
  stock_minimo?: number;
  stock_maximo?: number;
  costo?: number;
  costo_bruto?: number;
  precio?: number;
  precio_mayorista?: number;
  unidad_compra?: string;
  factor_compra?: number;
  unidad_venta?: string;
  factor_venta?: number;
  estado?: 'Activo' | 'Inactivo';
  ubicacion?: string;
  imagen?: string;
  esExistente?: boolean;
}

export interface ParsedXlsxResult {
  productos: ParsedXlsxProduct[];
  totalFilas: number;
  nuevosCount: number;
  existentesCount: number;
  errores: string[];
}

/**
 * Exporta el catálogo completo de productos a un archivo Excel (.xlsx) estructurado
 */
export function exportProductsToXlsx(products: ErpProducto[], customFilename?: string): string {
  const data = products.map((p) => ({
    'ID': p.id,
    'Nombre': p.nombre || '',
    'Código de Barras': p.codigo_barras || '',
    'Categoría': p.categoria || 'General',
    'Subcategoría': p.subcategoria || '',
    'Marca': p.marca || '',
    'Departamento': p.departamento || 'Alimentos y Bebidas',
    'Unidad de Medida': p.unidad_medida || 'Unidad',
    'Stock Actual': Number(p.stock || 0),
    'Stock Mínimo': Number(p.stock_minimo ?? 5),
    'Stock Máximo': Number(p.stock_maximo ?? 0),
    'Costo Unitario (RD$)': Number(p.costo || 0),
    'Precio de Venta (RD$)': Number(p.precio || 0),
    'Precio Mayorista (RD$)': Number(p.precio_mayorista || 0),
    'Unidad de Compra': p.unidad_compra || 'Unidad',
    'Factor de Compra': Number(p.factor_compra || 1),
    'Unidad de Venta': p.unidad_venta || 'Unidad',
    'Factor de Venta': Number(p.factor_venta || 1),
    'Estado': p.estado || 'Activo',
    'Ubicación': p.ubicacion || '',
    'Descripción': p.descripcion || '',
    'URL de la Imagen': p.imagen || '',
  }));

  const ws = XLSX.utils.json_to_sheet(data);

  // Ajuste de ancho de columnas para lectura cómoda en Excel
  ws['!cols'] = [
    { wch: 8 },  // ID
    { wch: 32 }, // Nombre
    { wch: 18 }, // Código de Barras
    { wch: 18 }, // Categoría
    { wch: 16 }, // Subcategoría
    { wch: 14 }, // Marca
    { wch: 22 }, // Departamento
    { wch: 16 }, // Unidad de Medida
    { wch: 14 }, // Stock Actual
    { wch: 14 }, // Stock Mínimo
    { wch: 14 }, // Stock Máximo
    { wch: 18 }, // Costo Unitario
    { wch: 18 }, // Precio de Venta
    { wch: 20 }, // Precio Mayorista
    { wch: 16 }, // Unidad de Compra
    { wch: 16 }, // Factor de Compra
    { wch: 16 }, // Unidad de Venta
    { wch: 16 }, // Factor de Venta
    { wch: 10 }, // Estado
    { wch: 15 }, // Ubicación
    { wch: 30 }, // Descripción
    { wch: 35 }, // URL de la Imagen
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Productos');

  // Agregar hoja resumen con totales y fecha
  const totalCosto = products.reduce((acc, p) => acc + Number(p.stock || 0) * Number(p.costo || 0), 0);
  const totalVenta = products.reduce((acc, p) => acc + Number(p.stock || 0) * Number(p.precio || 0), 0);
  const totalUnidades = products.reduce((acc, p) => acc + Number(p.stock || 0), 0);

  const resumenData = [
    { 'Métrica de Inventario': 'Fecha de Exportación', 'Valor': new Date().toLocaleString('es-DO') },
    { 'Métrica de Inventario': 'Total de Productos en Catálogo', 'Valor': products.length },
    { 'Métrica de Inventario': 'Total de Unidades Físicas', 'Valor': totalUnidades },
    { 'Métrica de Inventario': 'Valor Total de Stock a Costo (RD$)', 'Valor': Number(totalCosto.toFixed(2)) },
    { 'Métrica de Inventario': 'Valor Total de Stock a Venta (RD$)', 'Valor': Number(totalVenta.toFixed(2)) },
    { 'Métrica de Inventario': 'Margen Bruto Proyectado (RD$)', 'Valor': Number((totalVenta - totalCosto).toFixed(2)) },
  ];
  const wsResumen = XLSX.utils.json_to_sheet(resumenData);
  wsResumen['!cols'] = [{ wch: 35 }, { wch: 25 }];
  XLSX.utils.book_append_sheet(wb, wsResumen, 'Resumen_Inventario');

  const dateStr = new Date().toISOString().split('T')[0];
  const filename = customFilename || `Inventario_Productos_Colmapp_${dateStr}.xlsx`;
  XLSX.writeFile(wb, filename);

  return filename;
}

/**
 * Genera y descarga una plantilla Excel (.xlsx) lista para rellenar
 */
export function downloadProductTemplateXlsx(): string {
  const plantillaEjemplos = [
    {
      'ID': '',
      'Nombre': 'Arroz Selecto Campos 10 lb',
      'Código de Barras': '746001001001',
      'Categoría': 'Granos y Cereales',
      'Subcategoría': 'Arroz',
      'Marca': 'Campos',
      'Departamento': 'Abarrotes y Colmado',
      'Unidad de Medida': 'Fardo',
      'Stock Actual': 25,
      'Stock Mínimo': 5,
      'Stock Máximo': 50,
      'Costo Unitario (RD$)': 380.00,
      'Precio de Venta (RD$)': 450.00,
      'Precio Mayorista (RD$)': 430.00,
      'Unidad de Compra': 'Fardo',
      'Factor de Compra': 1,
      'Unidad de Venta': 'Fardo',
      'Factor de Venta': 1,
      'Estado': 'Activo',
      'Ubicación': 'Pasillo 1 - Estante A',
      'Descripción': 'Saco de 10 libras arroz premiun',
      'URL de la Imagen': 'https://images.unsplash.com/photo-1586201375761-83865001e31c?w=400',
    },
    {
      'ID': '',
      'Nombre': 'Refresco Coca Cola 2 Litros',
      'Código de Barras': '746002002002',
      'Categoría': 'Bebidas',
      'Subcategoría': 'Refrescos',
      'Marca': 'Coca Cola',
      'Departamento': 'Alimentos y Bebidas',
      'Unidad de Medida': 'Unidad',
      'Stock Actual': 48,
      'Stock Mínimo': 12,
      'Stock Máximo': 96,
      'Costo Unitario (RD$)': 85.00,
      'Precio de Venta (RD$)': 110.00,
      'Precio Mayorista (RD$)': 100.00,
      'Unidad de Compra': 'Caja',
      'Factor de Compra': 8,
      'Unidad de Venta': 'Unidad',
      'Factor de Venta': 1,
      'Estado': 'Activo',
      'Ubicación': 'Nevera 2',
      'Descripción': 'Caja de 8 unidades de 2 litros',
      'URL de la Imagen': 'https://images.unsplash.com/photo-1554866585-cd94860890b7?w=400',
    },
    {
      'ID': '',
      'Nombre': 'Aceite Crisol 16 oz',
      'Código de Barras': '746003003003',
      'Categoría': 'Aceites y Grasas',
      'Subcategoría': 'Aceite Vegetal',
      'Marca': 'Crisol',
      'Departamento': 'Abarrotes y Colmado',
      'Unidad de Medida': 'Unidad',
      'Stock Actual': 36,
      'Stock Mínimo': 10,
      'Stock Máximo': 72,
      'Costo Unitario (RD$)': 70.00,
      'Precio de Venta (RD$)': 90.00,
      'Precio Mayorista (RD$)': 82.00,
      'Unidad de Compra': 'Caja',
      'Factor de Compra': 24,
      'Unidad de Venta': 'Unidad',
      'Factor de Venta': 1,
      'Estado': 'Activo',
      'Ubicación': 'Pasillo 2',
      'Descripción': 'Caja de 24 botellas de 16 onzas',
      'URL de la Imagen': 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=400',
    },
  ];

  const ws = XLSX.utils.json_to_sheet(plantillaEjemplos);
  ws['!cols'] = [
    { wch: 8 },  // ID
    { wch: 32 }, // Nombre
    { wch: 18 }, // Código de Barras
    { wch: 18 }, // Categoría
    { wch: 16 }, // Subcategoría
    { wch: 14 }, // Marca
    { wch: 22 }, // Departamento
    { wch: 16 }, // Unidad de Medida
    { wch: 14 }, // Stock Actual
    { wch: 14 }, // Stock Mínimo
    { wch: 14 }, // Stock Máximo
    { wch: 18 }, // Costo Unitario
    { wch: 18 }, // Precio de Venta
    { wch: 20 }, // Precio Mayorista
    { wch: 16 }, // Unidad de Compra
    { wch: 16 }, // Factor de Compra
    { wch: 16 }, // Unidad de Venta
    { wch: 16 }, // Factor de Venta
    { wch: 10 }, // Estado
    { wch: 15 }, // Ubicación
    { wch: 30 }, // Descripción
    { wch: 35 }, // URL de la Imagen
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Plantilla_Productos');

  // Hoja de instrucciones
  const instrucciones = [
    { 'Columna': 'ID', 'Obligatoria': 'No', 'Descripción': 'Déjalo vacío para crear un nuevo producto. Si colocas un ID existente, el sistema actualizará ese producto.' },
    { 'Columna': 'Nombre', 'Obligatoria': 'SÍ', 'Descripción': 'Nombre comercial del producto (ej: Arroz Selecto 10 lb).' },
    { 'Columna': 'Código de Barras', 'Obligatoria': 'Opcional', 'Descripción': 'Código de barras para escaneo en el punto de venta (POS).' },
    { 'Columna': 'Categoría', 'Obligatoria': 'Recomendado', 'Descripción': 'Categoría del colmado (ej: Bebidas, Abarrotes, Lácteos, Granos).' },
    { 'Columna': 'Precio de Venta (RD$)', 'Obligatoria': 'SÍ', 'Descripción': 'Precio en pesos dominicanos que pagará el cliente.' },
    { 'Columna': 'Costo Unitario (RD$)', 'Obligatoria': 'Recomendado', 'Descripción': 'Costo que pagas al proveedor por cada unidad.' },
    { 'Columna': 'Stock Actual', 'Obligatoria': 'Recomendado', 'Descripción': 'Cantidad disponible actualmente en tu inventario.' },
    { 'Columna': 'Stock Mínimo', 'Obligatoria': 'Opcional', 'Descripción': 'Nivel para alerta de stock bajo (por defecto: 5).' },
    { 'Columna': 'Factor de Compra', 'Obligatoria': 'Opcional', 'Descripción': 'Si compras por caja de 32, coloca 32. Al hacer entradas x1 caja sumará 32 unidades.' },
    { 'Columna': 'URL de la Imagen', 'Obligatoria': 'Opcional', 'Descripción': 'Enlace directo o ruta a la foto del producto (ej: https://.../foto.jpg o /assets/products/arroz.jpg). Se mostrará en el POS.' },
  ];

  const wsInstrucciones = XLSX.utils.json_to_sheet(instrucciones);
  wsInstrucciones['!cols'] = [{ wch: 22 }, { wch: 14 }, { wch: 75 }];
  XLSX.utils.book_append_sheet(wb, wsInstrucciones, 'Instrucciones_De_Llenado');

  const filename = 'Plantilla_Importar_Productos_Colmapp.xlsx';
  XLSX.writeFile(wb, filename);
  return filename;
}

/**
 * Lee y valida un archivo Excel (.xlsx) subido por el usuario
 */
export async function parseProductsFromXlsx(
  file: File,
  existingProducts: ErpProducto[] = []
): Promise<ParsedXlsxResult> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });

  // Tomar la primera hoja de cálculo
  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('El archivo Excel no contiene ninguna hoja de cálculo válida.');
  }

  const ws = wb.Sheets[firstSheetName];
  const rawRows: Record<string, any>[] = XLSX.utils.sheet_to_json(ws, { defval: '' });

  if (rawRows.length === 0) {
    throw new Error('La hoja de cálculo está vacía. No contiene filas de productos.');
  }

  const existingMapById = new Map<number, ErpProducto>();
  const existingMapByBarcode = new Map<string, ErpProducto>();
  const existingMapByName = new Map<string, ErpProducto>();

  existingProducts.forEach((p) => {
    if (p.id) existingMapById.set(Number(p.id), p);
    if (p.codigo_barras) existingMapByBarcode.set(String(p.codigo_barras).trim().toLowerCase(), p);
    if (p.nombre) existingMapByName.set(p.nombre.trim().toLowerCase(), p);
  });

  const parsedProducts: ParsedXlsxProduct[] = [];
  const errores: string[] = [];
  let nuevosCount = 0;
  let existentesCount = 0;

  // Función auxiliar para normalizar nombres de columna
  const getValue = (row: Record<string, any>, keys: string[]): any => {
    for (const key of keys) {
      if (row[key] !== undefined && row[key] !== '') {
        return row[key];
      }
    }
    // Buscar case-insensitive
    const rowKeys = Object.keys(row);
    for (const key of keys) {
      const match = rowKeys.find((rk) => rk.trim().toLowerCase() === key.toLowerCase());
      if (match && row[match] !== undefined && row[match] !== '') {
        return row[match];
      }
    }
    return '';
  };

  rawRows.forEach((row, index) => {
    const filaNum = index + 2; // +2 por encabezado y base 1

    const rawNombre = String(getValue(row, ['Nombre', 'nombre', 'Producto', 'producto', 'Name', 'name', 'DESCRIPCION']) || '').trim();
    if (!rawNombre) {
      errores.push(`Fila ${filaNum}: Omitida porque no contiene nombre de producto.`);
      return;
    }

    const rawId = getValue(row, ['ID', 'id', 'Código', 'Codigo', 'IdProducto']);
    const rawBarcode = String(getValue(row, ['Código de Barras', 'Codigo de Barras', 'Codigo_Barras', 'Barcode', 'barcode', 'SKU', 'sku']) || '').trim();
    const rawPrecio = parseFloat(String(getValue(row, ['Precio de Venta (RD$)', 'Precio de Venta', 'Precio', 'precio', 'Price', 'price']) || '0').replace(/[^0-9.-]/g, ''));
    const rawCosto = parseFloat(String(getValue(row, ['Costo Unitario (RD$)', 'Costo Unitario', 'Costo', 'costo', 'Cost', 'cost']) || '0').replace(/[^0-9.-]/g, ''));
    const rawMayorista = parseFloat(String(getValue(row, ['Precio Mayorista (RD$)', 'Precio Mayorista', 'Mayorista', 'mayorista']) || '0').replace(/[^0-9.-]/g, ''));
    const rawStock = parseFloat(String(getValue(row, ['Stock Actual', 'Stock', 'stock', 'Existencia', 'Cantidad']) || '0').replace(/[^0-9.-]/g, ''));
    const rawStockMin = parseFloat(String(getValue(row, ['Stock Mínimo', 'Stock Minimo', 'Stock_Minimo', 'Minimo', 'minimo']) || '5').replace(/[^0-9.-]/g, ''));
    const rawStockMax = parseFloat(String(getValue(row, ['Stock Máximo', 'Stock Maximo', 'Stock_Maximo', 'Maximo']) || '0').replace(/[^0-9.-]/g, ''));
    const rawFactorCompra = parseFloat(String(getValue(row, ['Factor de Compra', 'Factor_Compra', 'Factor', 'factor_compra']) || '1').replace(/[^0-9.-]/g, ''));
    const rawFactorVenta = parseFloat(String(getValue(row, ['Factor de Venta', 'Factor_Venta', 'factor_venta']) || '1').replace(/[^0-9.-]/g, ''));

    const parsedId = rawId && !isNaN(Number(rawId)) && Number(rawId) > 0 ? Number(rawId) : undefined;

    // Determinar si ya existe por ID, código de barras o nombre idéntico
    let matchExistente: ErpProducto | undefined;
    if (parsedId && existingMapById.has(parsedId)) {
      matchExistente = existingMapById.get(parsedId);
    } else if (rawBarcode && existingMapByBarcode.has(rawBarcode.toLowerCase())) {
      matchExistente = existingMapByBarcode.get(rawBarcode.toLowerCase());
    } else if (existingMapByName.has(rawNombre.toLowerCase())) {
      matchExistente = existingMapByName.get(rawNombre.toLowerCase());
    }

    const rawImagen = String(
      getValue(row, [
        'URL de la Imagen',
        'URL Imagen',
        'Url Imagen',
        'Url de la Imagen',
        'Imagen',
        'imagen',
        'Foto',
        'foto',
        'Image',
        'image',
        'Image URL',
        'image_url',
        'Link Imagen',
        'Enlace Imagen',
        'URL',
        'url',
      ]) || (matchExistente ? matchExistente.imagen : '')
    ).trim();

    const esExistente = Boolean(matchExistente);
    if (esExistente) {
      existentesCount++;
    } else {
      nuevosCount++;
    }

    const finalId = parsedId || (matchExistente ? matchExistente.id : undefined);

    parsedProducts.push({
      id: finalId,
      nombre: rawNombre,
      codigo_barras: rawBarcode || (matchExistente ? matchExistente.codigo_barras : ''),
      descripcion: String(getValue(row, ['Descripción', 'Descripcion', 'descripcion', 'Detalle']) || (matchExistente ? matchExistente.descripcion : '')).trim(),
      categoria: String(getValue(row, ['Categoría', 'Categoria', 'categoria', 'Category']) || (matchExistente ? matchExistente.categoria : 'General')).trim(),
      subcategoria: String(getValue(row, ['Subcategoría', 'Subcategoria', 'subcategoria']) || (matchExistente ? matchExistente.subcategoria : '')).trim(),
      marca: String(getValue(row, ['Marca', 'marca', 'Brand']) || (matchExistente ? matchExistente.marca : '')).trim(),
      departamento: String(getValue(row, ['Departamento', 'departamento', 'Depto']) || (matchExistente ? matchExistente.departamento : 'Alimentos y Bebidas')).trim(),
      unidad_medida: String(getValue(row, ['Unidad de Medida', 'Unidad_Medida', 'Unidad', 'unidad']) || (matchExistente ? matchExistente.unidad_medida : 'Unidad')).trim(),
      stock: !isNaN(rawStock) ? rawStock : (matchExistente ? matchExistente.stock : 0),
      stock_minimo: !isNaN(rawStockMin) ? rawStockMin : (matchExistente ? matchExistente.stock_minimo : 5),
      stock_maximo: !isNaN(rawStockMax) ? rawStockMax : (matchExistente ? matchExistente.stock_maximo : 0),
      costo: !isNaN(rawCosto) ? rawCosto : (matchExistente ? matchExistente.costo : 0),
      costo_bruto: !isNaN(rawCosto) ? rawCosto : (matchExistente ? matchExistente.costo_bruto : 0),
      precio: !isNaN(rawPrecio) ? rawPrecio : (matchExistente ? matchExistente.precio : 0),
      precio_mayorista: !isNaN(rawMayorista) ? rawMayorista : (matchExistente ? matchExistente.precio_mayorista : 0),
      unidad_compra: String(getValue(row, ['Unidad de Compra', 'Unidad_Compra', 'unidad_compra']) || (matchExistente ? matchExistente.unidad_compra : 'Unidad')).trim(),
      factor_compra: !isNaN(rawFactorCompra) && rawFactorCompra > 0 ? rawFactorCompra : (matchExistente ? matchExistente.factor_compra : 1),
      unidad_venta: String(getValue(row, ['Unidad de Venta', 'Unidad_Venta', 'unidad_venta']) || (matchExistente ? matchExistente.unidad_venta : 'Unidad')).trim(),
      factor_venta: !isNaN(rawFactorVenta) && rawFactorVenta > 0 ? rawFactorVenta : (matchExistente ? matchExistente.factor_venta : 1),
      estado: (String(getValue(row, ['Estado', 'estado']) || '').toLowerCase() === 'inactivo' ? 'Inactivo' : 'Activo'),
      ubicacion: String(getValue(row, ['Ubicación', 'Ubicacion', 'ubicacion']) || (matchExistente ? matchExistente.ubicacion : '')).trim(),
      imagen: rawImagen || (matchExistente ? matchExistente.imagen : ''),
      esExistente,
    });
  });

  return {
    productos: parsedProducts,
    totalFilas: rawRows.length,
    nuevosCount,
    existentesCount,
    errores,
  };
}
