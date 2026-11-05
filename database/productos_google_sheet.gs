// ============================================================================
// COLMAPP POS (MDRPost TSX) - GOOGLE APPS SCRIPT (.gs) PARA PRODUCTOS Y VENTAS
// ============================================================================
// Instrucciones:
// 1. Abre tu hoja de Google Sheets y ve a: Extensiones > Apps Script
// 2. Pega todo este código en "Código.gs" y guarda (Ctrl + S).
// 3. Haz clic en "Implementar" > "Nueva implementación"
// 4. Tipo: "Aplicación web"
//    - Ejecutar como: "Yo"
//    - Quién tiene acceso: "Cualquier persona" (Anyone)
// 5. Copia la URL que termina en "/exec" y pégala en Colmapp > Productos > 📊 Google Sheets.
// ============================================================================

const SHEET_PRODUCTOS = 'Productos';
const SHEET_VENTAS_POS = 'Ventas_POS';

const PRODUCTOS_HEADERS = [
  'ID',
  'Nombre',
  'Estado',
  'Codigo_Barras',
  'Descripcion',
  'Departamento',
  'Categoria',
  'Subcategoria',
  'Marca',
  'Unidad_Medida',
  'Costo_Bruto',
  'Costo',
  'Precio',
  'Precio_Mayorista',
  'Stock',
  'Stock_Minimo',
  'Stock_Maximo',
  'Ubicacion',
  'Proveedor_Default',
  'Usa_Envase',
  'Botellas_Por_Huacal',
  'Costo_Huacal',
  'Costo_Botella',
  'Unidad_Compra',
  'Factor_Compra',
  'Unidad_Venta',
  'Factor_Venta',
  'Imagen',
  'Actualizado_En'
];

const VENTAS_HEADERS = [
  'ID_Venta',
  'Numero_Ticket',
  'Fecha',
  'Cliente_ID',
  'Cliente_Nombre',
  'Metodo_Pago',
  'Subtotal',
  'Impuesto',
  'Descuento',
  'Total',
  'Monto_Recibido',
  'Cambio',
  'Detalle_Items_JSON'
];

function getOrCreateSheet_(name, headers) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  if (sheet.getLastRow() === 0 && headers && headers.length > 0) {
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  try {
    var action = (e && e.parameter && e.parameter.action) ? String(e.parameter.action) : 'getProductos';
    var result = handlePosAction_(action, e ? e.parameter : {});
    return jsonResponse_(result);
  } catch (err) {
    return jsonResponse_({ success: false, message: err.message });
  }
}

function doPost(e) {
  try {
    var body = (e && e.postData && e.postData.contents) ? JSON.parse(e.postData.contents) : {};
    var action = body.action || 'getProductos';
    var result = handlePosAction_(action, body);
    return jsonResponse_(result);
  } catch (err) {
    return jsonResponse_({ success: false, message: err.message });
  }
}

function handlePosAction_(action, data) {
  switch (action) {
    case 'ping':
      return { success: true, status: 'online', timestamp: new Date().toISOString() };

    case 'getProductos':
      return getProductosSheet_();

    case 'saveProducto':
      return saveProductoSheet_(data.producto || data);

    case 'deleteProducto':
      return deleteProductoSheet_(data.id);

    case 'syncProductosMasivo':
      return syncProductosMasivoSheet_(data.productos || []);

    case 'descontarStockVenta':
      return descontarStockYRegistrarVenta_(data);

    default:
      return { success: false, message: 'Acción no reconocida: ' + action };
  }
}

function rowToProducto_(row) {
  return {
    id: Number(row[0]) || 0,
    nombre: String(row[1] || '').trim(),
    estado: String(row[2] || 'Activo').trim(),
    codigo_barras: String(row[3] || '').trim(),
    descripcion: String(row[4] || '').trim(),
    departamento: String(row[5] || 'General').trim(),
    categoria: String(row[6] || 'General').trim(),
    subcategoria: String(row[7] || '').trim(),
    marca: String(row[8] || '').trim(),
    unidad_medida: String(row[9] || 'Unidad').trim(),
    costo_bruto: Number(row[10]) || 0,
    costo: Number(row[11]) || 0,
    precio: Number(row[12]) || 0,
    precio_mayorista: Number(row[13]) || 0,
    stock: Number(row[14]) || 0,
    stock_minimo: row[15] !== '' && row[15] !== null && row[15] !== undefined ? Number(row[15]) : 5,
    stock_maximo: Number(row[16]) || 0,
    ubicacion: String(row[17] || '').trim(),
    proveedor_default: row[18] ? String(row[18]) : null,
    usa_envase: Number(row[19]) || 0,
    botellas_por_huacal: Number(row[20]) || 0,
    costo_huacal: Number(row[21]) || 0,
    costo_botella: Number(row[22]) || 0,
    unidad_compra: String(row[23] || 'Unidad').trim(),
    factor_compra: Number(row[24]) || 1,
    unidad_venta: String(row[25] || 'Unidad').trim(),
    factor_venta: Number(row[26]) || 1,
    imagen: String(row[27] || '').trim()
  };
}

function productoToRow_(p) {
  return [
    Number(p.id) || Date.now(),
    p.nombre || '',
    p.estado || 'Activo',
    p.codigo_barras || '',
    p.descripcion || '',
    p.departamento || 'General',
    p.categoria || 'General',
    p.subcategoria || '',
    p.marca || '',
    p.unidad_medida || 'Unidad',
    Number(p.costo_bruto || 0),
    Number(p.costo || 0),
    Number(p.precio || 0),
    Number(p.precio_mayorista || 0),
    Number(p.stock || 0),
    p.stock_minimo !== undefined && p.stock_minimo !== null ? Number(p.stock_minimo) : 5,
    Number(p.stock_maximo || 0),
    p.ubicacion || '',
    p.proveedor_default !== undefined && p.proveedor_default !== null ? p.proveedor_default : '',
    Number(p.usa_envase || 0),
    Number(p.botellas_por_huacal || 0),
    Number(p.costo_huacal || 0),
    Number(p.costo_botella || 0),
    p.unidad_compra || 'Unidad',
    Number(p.factor_compra || 1),
    p.unidad_venta || 'Unidad',
    Number(p.factor_venta || 1),
    p.imagen || '',
    new Date().toISOString()
  ];
}

function getProductosSheet_() {
  var sheet = getOrCreateSheet_(SHEET_PRODUCTOS, PRODUCTOS_HEADERS);
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    return { success: true, productos: [], products: [] };
  }
  var values = sheet.getRange(2, 1, lastRow - 1, PRODUCTOS_HEADERS.length).getValues();
  var products = [];
  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    if (!row[0] && !row[1]) continue;
    products.push(rowToProducto_(row));
  }
  return { success: true, productos: products, products: products };
}

function saveProductoSheet_(prod) {
  if (!prod || !prod.nombre) {
    return { success: false, message: 'Datos del producto incompletos' };
  }
  var sheet = getOrCreateSheet_(SHEET_PRODUCTOS, PRODUCTOS_HEADERS);
  var lastRow = sheet.getLastRow();
  var targetId = Number(prod.id) || 0;
  var foundRowIndex = -1;

  if (lastRow > 1 && targetId > 0) {
    var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) {
      if (Number(ids[i][0]) === targetId) {
        foundRowIndex = i + 2;
        break;
      }
    }
  }

  if (!targetId || targetId <= 0) {
    var maxId = 0;
    if (lastRow > 1) {
      var allIds = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
      for (var j = 0; j < allIds.length; j++) {
        var n = Number(allIds[j][0]) || 0;
        if (n > maxId) maxId = n;
      }
    }
    prod.id = maxId + 1;
  }

  var rowValues = productoToRow_(prod);
  if (foundRowIndex > 1) {
    sheet.getRange(foundRowIndex, 1, 1, PRODUCTOS_HEADERS.length).setValues([rowValues]);
  } else {
    sheet.appendRow(rowValues);
  }

  return {
    success: true,
    message: foundRowIndex > 1 ? 'Producto actualizado en Google Sheets' : 'Producto creado en Google Sheets',
    product: rowToProducto_(rowValues)
  };
}

function deleteProductoSheet_(id) {
  var targetId = Number(id);
  if (!targetId) return { success: false, message: 'ID inválido' };
  var sheet = getOrCreateSheet_(SHEET_PRODUCTOS, PRODUCTOS_HEADERS);
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return { success: false, message: 'Hoja vacía' };

  var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (var i = ids.length - 1; i >= 0; i--) {
    if (Number(ids[i][0]) === targetId) {
      sheet.deleteRow(i + 2);
      return { success: true, message: 'Producto eliminado de Google Sheets' };
    }
  }
  return { success: false, message: 'Producto no encontrado en la hoja' };
}

function syncProductosMasivoSheet_(productos) {
  if (!Array.isArray(productos)) {
    return { success: false, message: 'Formato de productos inválido' };
  }
  var sheet = getOrCreateSheet_(SHEET_PRODUCTOS, PRODUCTOS_HEADERS);
  sheet.clear();
  sheet.appendRow(PRODUCTOS_HEADERS);
  sheet.getRange(1, 1, 1, PRODUCTOS_HEADERS.length).setFontWeight('bold');
  sheet.setFrozenRows(1);

  if (productos.length > 0) {
    var rows = productos.map(function(p) {
      return productoToRow_(p);
    });
    sheet.getRange(2, 1, rows.length, PRODUCTOS_HEADERS.length).setValues(rows);
  }

  return {
    success: true,
    count: productos.length,
    message: 'Se sincronizaron ' + productos.length + ' productos en la hoja "Productos"'
  };
}

function descontarStockYRegistrarVenta_(data) {
  var items = data.items || [];
  var venta = data.venta || null;

  var sheetProd = getOrCreateSheet_(SHEET_PRODUCTOS, PRODUCTOS_HEADERS);
  var lastRow = sheetProd.getLastRow();

  if (lastRow > 1 && Array.isArray(items) && items.length > 0) {
    var range = sheetProd.getRange(2, 1, lastRow - 1, PRODUCTOS_HEADERS.length);
    var values = range.getValues();

    for (var i = 0; i < values.length; i++) {
      var prodId = Number(values[i][0]);
      for (var k = 0; k < items.length; k++) {
        if (Number(items[k].producto_id) === prodId) {
          var stockActual = Number(values[i][14]) || 0;
          var cantVendida = Number(items[k].cantidad) || 0;
          values[i][14] = Math.max(0, stockActual - cantVendida);
          values[i][28] = new Date().toISOString();
        }
      }
    }
    range.setValues(values);
  }

  if (venta) {
    var sheetVentas = getOrCreateSheet_(SHEET_VENTAS_POS, VENTAS_HEADERS);
    sheetVentas.appendRow([
      venta.id || Date.now(),
      venta.numero_ticket || '',
      venta.fecha || new Date().toISOString(),
      venta.cliente_id || '',
      venta.cliente_nombre || 'Consumidor Final',
      venta.metodo_pago || 'Efectivo',
      Number(venta.subtotal || 0),
      Number(venta.impuesto || 0),
      Number(venta.descuento || 0),
      Number(venta.total || 0),
      Number(venta.monto_recibido || 0),
      Number(venta.cambio || 0),
      JSON.stringify(venta.items || [])
    ]);
  }

  return { success: true, message: 'Stock actualizado y venta registrada en Google Sheets' };
}
