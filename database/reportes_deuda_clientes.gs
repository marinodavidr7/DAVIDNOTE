// ============================================================================
// COLMAPP - AUTOMATIZACIÓN DE REPORTES DE DEUDA QUINCENALES A CLIENTES
// GOOGLE APPS SCRIPT (.gs) PARA GOOGLE SHEETS + TRIGGERS + MAILAPP
// ============================================================================
// Instrucciones de instalación en Google Sheets:
// 1. Abre tu hoja de Google Sheets y ve a: Extensiones > Apps Script
// 2. Pega todo este código en "Código.gs" y guarda (Ctrl + S).
// 3. Haz clic en "Implementar" > "Nueva implementación" > Tipo: "Aplicación web"
//    - Ejecutar como: "Yo"
//    - Quién tiene acceso: "Cualquier persona" (Anyone)
// 4. Autoriza los permisos (SpreadsheetApp, MailApp, ScriptApp triggers).
// 5. Copia la URL que termina en "/exec" y pégala en:
//    Análisis del Negocio > Envío Quincenal > Conexión Google Sheets.
// ============================================================================

const SHEET_CLIENTES_EMAIL = 'Clientes_Reportes_Email';
const SHEET_CONFIG_AUTO = 'Config_Automatizacion';
const SHEET_HISTORIAL_ENVIOS = 'Historial_Envios_Email';

const HEADERS_CLIENTES_EMAIL = [
  'ID_Cliente',
  'Nombre',
  'Apodo',
  'Telefono',
  'Email',
  'Saldo',
  'Limite',
  'Disponible',
  'Dias_Pago',
  'Estado_Pago',
  'Enviar_Auto',
  'Ultimos_Movimientos',
  'Ultima_Quincena_Enviada',
  'Actualizado_En'
];

const HEADERS_HISTORIAL = [
  'Fecha_Ejecucion',
  'Quincena_Key',
  'Quincena_Nombre',
  'ID_Cliente',
  'Cliente',
  'Email',
  'Saldo_Notificado',
  'Estado_Envio',
  'Detalle'
];

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function getOrCreateAutoSheet_(name, headers) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  if (sheet.getLastRow() === 0 && headers && headers.length > 0) {
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#1e3a8a').setFontColor('#ffffff');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function doGet(e) {
  try {
    var action = (e && e.parameter && e.parameter.action) ? String(e.parameter.action) : 'ping';
    return jsonOut_(handleAutomationAction_(action, e ? e.parameter : {}));
  } catch (err) {
    return jsonOut_({ success: false, message: err.message || String(err) });
  }
}

function doPost(e) {
  try {
    var body = (e && e.postData && e.postData.contents) ? JSON.parse(e.postData.contents) : {};
    var action = body.action || 'ping';
    return jsonOut_(handleAutomationAction_(action, body));
  } catch (err) {
    return jsonOut_({ success: false, message: err.message || String(err) });
  }
}

function handleAutomationAction_(action, data) {
  switch (action) {
    case 'ping':
      return {
        success: true,
        status: 'online',
        modulo: 'reportes_deuda_clientes',
        triggerActivo: tieneTriggerActivo_(),
        timestamp: new Date().toISOString()
      };

    case 'obtenerEstadoAutomatizacion':
      return obtenerEstadoAutomatizacion_();

    case 'sincronizarProgramacionClientes':
      return sincronizarProgramacionClientes_(data);

    case 'instalarTriggerQuincenal':
      return instalarTriggerQuincenal_(data.horaEnvio || '08:00');

    case 'desactivarTriggerQuincenal':
      return desactivarTriggerQuincenal_();

    case 'ejecutarEnvioQuincenalClientes':
      return ejecutarEnvioQuincenalClientesManual_(data);

    default:
      return { success: false, message: 'Acción no reconocida: ' + action };
  }
}

function tieneTriggerActivo_() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'ejecutarEnvioQuincenalAutomatico') {
      return true;
    }
  }
  return false;
}

function obtenerEstadoAutomatizacion_() {
  var config = leerConfigMap_();
  var sheetCli = getOrCreateAutoSheet_(SHEET_CLIENTES_EMAIL, HEADERS_CLIENTES_EMAIL);
  var totalFilas = Math.max(0, sheetCli.getLastRow() - 1);
  return {
    success: true,
    triggerActivo: tieneTriggerActivo_(),
    habilitada: config.habilitada === 'true',
    horaEnvio: config.horaEnvio || '08:00',
    clientesRegistrados: totalFilas,
    ultimaSincronizacion: config.ultimaSincronizacion || '',
    ultimoCorteEnviado: config.ultimoCorteEnviado || ''
  };
}

function sincronizarProgramacionClientes_(data) {
  var clientes = Array.isArray(data.clientes) ? data.clientes : [];
  var config = data.config || {};
  var colmado = data.datosColmado || {};

  // 1. Preservar última quincena enviada por ID de cliente
  var sheetCli = getOrCreateAutoSheet_(SHEET_CLIENTES_EMAIL, HEADERS_CLIENTES_EMAIL);
  var prevMap = {};
  if (sheetCli.getLastRow() > 1) {
    var existing = sheetCli.getDataRange().getValues();
    for (var i = 1; i < existing.length; i++) {
      prevMap[String(existing[i][0])] = String(existing[i][12] || '');
    }
  }

  sheetCli.clearContents();
  sheetCli.appendRow(HEADERS_CLIENTES_EMAIL);
  sheetCli.getRange(1, 1, 1, HEADERS_CLIENTES_EMAIL.length).setFontWeight('bold').setBackground('#1e3a8a').setFontColor('#ffffff');

  var ahoraIso = new Date().toISOString();
  var rows = [];
  for (var j = 0; j < clientes.length; j++) {
    var c = clientes[j];
    var idKey = String(c.id || '');
    rows.push([
      idKey,
      c.nombre || '',
      c.apodo || '',
      c.telefono || '',
      c.email || '',
      Number(c.saldo || 0),
      Number(c.limite || 0),
      Number(c.disponible || 0),
      c.diasPago || '15,30',
      c.estadoPago || '',
      c.enviarAuto === false ? 'NO' : 'SI',
      c.ultimosMovimientos || '',
      prevMap[idKey] || '',
      ahoraIso
    ]);
  }

  if (rows.length > 0) {
    sheetCli.getRange(2, 1, rows.length, HEADERS_CLIENTES_EMAIL.length).setValues(rows);
  }

  // 2. Guardar configuración de automatización en Config_Automatizacion
  var sheetCfg = getOrCreateAutoSheet_(SHEET_CONFIG_AUTO, ['Clave', 'Valor']);
  var cfgEntries = [
    ['habilitada', String(Boolean(config.habilitada))],
    ['horaEnvio', String(config.horaEnvio || '08:00')],
    ['primerDiaCorte', String(config.primerDiaCorte || 15)],
    ['segundoDiaCorte', String(config.segundoDiaCorte || 'ultimo')],
    ['soloConDeuda', String(config.soloConDeuda !== false)],
    ['asuntoPersonalizado', String(config.asuntoPersonalizado || 'Estado de Cuenta Quincenal - {colmado}')],
    ['mensajePersonalizado', String(config.mensajePersonalizado || '')],
    ['nombreColmado', String(colmado.nombre || 'Colmapp')],
    ['telefonoColmado', String(colmado.telefono || '')],
    ['whatsappColmado', String(colmado.whatsapp || '')],
    ['ultimaSincronizacion', ahoraIso]
  ];

  var prevCfg = leerConfigMap_();
  if (prevCfg.ultimoCorteEnviado) {
    cfgEntries.push(['ultimoCorteEnviado', prevCfg.ultimoCorteEnviado]);
  }

  sheetCfg.clearContents();
  sheetCfg.appendRow(['Clave', 'Valor']);
  sheetCfg.getRange(1, 1, 1, 2).setFontWeight('bold').setBackground('#1e3a8a').setFontColor('#ffffff');
  sheetCfg.getRange(2, 1, cfgEntries.length, 2).setValues(cfgEntries);

  // 3. Instalar o desactivar trigger según config.habilitada
  var triggerStatus;
  if (config.habilitada) {
    triggerStatus = instalarTriggerQuincenal_(config.horaEnvio || '08:00');
  } else {
    triggerStatus = desactivarTriggerQuincenal_();
  }

  return {
    success: true,
    message: 'Programación sincronizada con Google Sheets (' + rows.length + ' cliente(s)).',
    clientesSincronizados: rows.length,
    triggerActivo: triggerStatus.triggerActivo,
    ultimaSincronizacion: ahoraIso
  };
}

function leerConfigMap_() {
  var sheetCfg = getOrCreateAutoSheet_(SHEET_CONFIG_AUTO, ['Clave', 'Valor']);
  var map = {};
  if (sheetCfg.getLastRow() > 1) {
    var vals = sheetCfg.getDataRange().getValues();
    for (var i = 1; i < vals.length; i++) {
      var k = String(vals[i][0] || '').trim();
      if (k) map[k] = String(vals[i][1] || '');
    }
  }
  return map;
}

function guardarClaveConfig_(clave, valor) {
  var sheetCfg = getOrCreateAutoSheet_(SHEET_CONFIG_AUTO, ['Clave', 'Valor']);
  var vals = sheetCfg.getDataRange().getValues();
  for (var i = 1; i < vals.length; i++) {
    if (String(vals[i][0]).trim() === clave) {
      sheetCfg.getRange(i + 1, 2).setValue(String(valor));
      return;
    }
  }
  sheetCfg.appendRow([clave, String(valor)]);
}

function instalarTriggerQuincenal_(horaStr) {
  desactivarTriggerQuincenal_();
  var horaNum = parseInt(String(horaStr || '08:00').split(':')[0], 10);
  if (isNaN(horaNum) || horaNum < 0 || horaNum > 23) horaNum = 8;

  ScriptApp.newTrigger('ejecutarEnvioQuincenalAutomatico')
    .timeBased()
    .everyDays(1)
    .atHour(horaNum)
    .create();

  return {
    success: true,
    triggerActivo: true,
    message: 'Trigger automático diario/quincenal instalado a las ' + String(horaNum).padStart(2, '0') + ':00.'
  };
}

function desactivarTriggerQuincenal_() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'ejecutarEnvioQuincenalAutomatico') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  return {
    success: true,
    triggerActivo: false,
    message: 'Trigger automático desactivado en Google Sheets.'
  };
}

function obtenerInfoQuincenaActualRD_() {
  var ahora = new Date();
  var tz = 'America/Santo_Domingo';
  var anio = parseInt(Utilities.formatDate(ahora, tz, 'yyyy'), 10);
  var mes = parseInt(Utilities.formatDate(ahora, tz, 'MM'), 10);
  var dia = parseInt(Utilities.formatDate(ahora, tz, 'dd'), 10);
  var ultimoDiaMes = new Date(anio, mes, 0).getDate();
  var meses = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  var nombreMes = meses[mes - 1];
  var esPrimera = dia <= 15;
  var key = anio + '-' + String(mes).padStart(2, '0') + (esPrimera ? '-Q1' : '-Q2');
  var nombre = (esPrimera ? '1ra Quincena de ' : '2da Quincena de ') + nombreMes + ' (' + anio + ')';
  return {
    anio: anio,
    mes: mes,
    dia: dia,
    ultimoDiaMes: ultimoDiaMes,
    quincenaKey: key,
    quincenaNombre: nombre
  };
}

// Ejecutado automáticamente por el Trigger de Google Apps Script cada día a la hora programada
function ejecutarEnvioQuincenalAutomatico() {
  var cfg = leerConfigMap_();
  if (cfg.habilitada !== 'true') return;

  var info = obtenerInfoQuincenaActualRD_();
  var primerCorte = parseInt(cfg.primerDiaCorte || '15', 10) || 15;
  var segundoCorte = cfg.segundoDiaCorte === 'ultimo' || !cfg.segundoDiaCorte
    ? info.ultimoDiaMes
    : Math.min(info.ultimoDiaMes, parseInt(cfg.segundoDiaCorte, 10) || info.ultimoDiaMes);

  // Solo disparar en los días de corte quincenal configurados
  if (info.dia !== primerCorte && info.dia !== segundoCorte) {
    return;
  }

  procesarEnvioReportesClientes_({
    forzarReenvio: false,
    quincenaKey: info.quincenaKey,
    quincenaNombre: info.quincenaNombre
  });
}

function ejecutarEnvioQuincenalClientesManual_(data) {
  if (Array.isArray(data.clientes) && data.clientes.length > 0) {
    sincronizarProgramacionClientes_(data);
  }
  var info = obtenerInfoQuincenaActualRD_();
  return procesarEnvioReportesClientes_({
    forzarReenvio: Boolean(data.forzarReenvio),
    soloEmailPrueba: data.soloEmailPrueba ? String(data.soloEmailPrueba).trim().toLowerCase() : '',
    quincenaKey: data.quincenaKey || info.quincenaKey,
    quincenaNombre: data.quincenaNombre || info.quincenaNombre
  });
}

function procesarEnvioReportesClientes_(opts) {
  var cfg = leerConfigMap_();
  var soloConDeuda = cfg.soloConDeuda !== 'false';
  var sheetCli = getOrCreateAutoSheet_(SHEET_CLIENTES_EMAIL, HEADERS_CLIENTES_EMAIL);
  var sheetHist = getOrCreateAutoSheet_(SHEET_HISTORIAL_ENVIOS, HEADERS_HISTORIAL);

  if (sheetCli.getLastRow() <= 1) {
    return { success: true, enviados: 0, omitidos: 0, fallidos: 0, montoTotal: 0, message: 'No hay clientes sincronizados en Google Sheets.' };
  }

  var rows = sheetCli.getDataRange().getValues();
  var enviados = 0;
  var omitidos = 0;
  var fallidos = 0;
  var montoTotal = 0;
  var ahoraStr = Utilities.formatDate(new Date(), 'America/Santo_Domingo', 'dd/MM/yyyy HH:mm');

  for (var i = 1; i < rows.length; i++) {
    var row = rows[i];
    var idCli = String(row[0] || '');
    var nombre = String(row[1] || 'Cliente');
    var email = String(row[4] || '').trim();
    var saldo = Number(row[5] || 0);
    var limite = Number(row[6] || 0);
    var disponible = Number(row[7] || 0);
    var diasPago = String(row[8] || '15,30');
    var estadoPago = String(row[9] || '');
    var enviarAuto = String(row[10] || 'SI').toUpperCase() !== 'NO';
    var ultimosMovs = String(row[11] || '');
    var ultimaQuincenaEnviada = String(row[12] || '');

    if (!email || email.indexOf('@') === -1 || !enviarAuto) {
      omitidos++;
      continue;
    }
    if (opts.soloEmailPrueba && email.toLowerCase() !== opts.soloEmailPrueba) {
      omitidos++;
      continue;
    }
    if (soloConDeuda && saldo <= 0) {
      omitidos++;
      continue;
    }
    if (!opts.forzarReenvio && !opts.soloEmailPrueba && ultimaQuincenaEnviada === opts.quincenaKey) {
      omitidos++;
      continue;
    }

    try {
      var nombreColmado = cfg.nombreColmado || 'Colmapp';
      var asunto = (cfg.asuntoPersonalizado || 'Estado de Cuenta Quincenal - {colmado}')
        .replace('{colmado}', nombreColmado)
        .replace('{cliente}', nombre)
        .replace('{quincena}', opts.quincenaNombre);

      var html = generarHtmlCorreoCliente_({
        nombreColmado: nombreColmado,
        telefonoColmado: cfg.telefonoColmado || '',
        whatsappColmado: cfg.whatsappColmado || '',
        mensajePersonalizado: cfg.mensajePersonalizado || '',
        quincenaNombre: opts.quincenaNombre,
        nombreCliente: nombre,
        saldo: saldo,
        limite: limite,
        disponible: disponible,
        diasPago: diasPago,
        estadoPago: estadoPago,
        ultimosMovs: ultimosMovs
      });

      MailApp.sendEmail({
        to: email,
        subject: asunto,
        htmlBody: html
      });

      enviados++;
      montoTotal += saldo;
      if (!opts.soloEmailPrueba) {
        sheetCli.getRange(i + 1, 13).setValue(opts.quincenaKey);
      }
      sheetHist.appendRow([ahoraStr, opts.quincenaKey, opts.quincenaNombre, idCli, nombre, email, saldo, 'ENVIADO', 'OK']);
    } catch (sendErr) {
      fallidos++;
      sheetHist.appendRow([ahoraStr, opts.quincenaKey, opts.quincenaNombre, idCli, nombre, email, saldo, 'ERROR', sendErr.message || String(sendErr)]);
    }
  }

  if (enviados > 0 && !opts.soloEmailPrueba) {
    guardarClaveConfig_('ultimoCorteEnviado', opts.quincenaKey);
  }

  return {
    success: true,
    quincenaKey: opts.quincenaKey,
    quincenaNombre: opts.quincenaNombre,
    enviados: enviados,
    omitidos: omitidos,
    fallidos: fallidos,
    montoTotal: Math.round(montoTotal * 100) / 100,
    message: 'Envío completado: ' + enviados + ' enviado(s), ' + omitidos + ' omitido(s), ' + fallidos + ' con error.'
  };
}

function fmtMonedaRD_(n) {
  var num = Number(n || 0);
  return 'RD$ ' + num.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function generarHtmlCorreoCliente_(d) {
  var bloqueNota = d.mensajePersonalizado
    ? '<p style="margin:14px 0 0;padding:12px;background:#f8fafc;border-left:4px solid #2563eb;border-radius:8px;color:#334155;font-size:13px;">' + d.mensajePersonalizado + '</p>'
    : '';
  var bloqueMovs = d.ultimosMovs
    ? '<div style="margin-top:16px;padding:12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;"><div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#64748b;margin-bottom:6px;">Últimos movimientos</div><div style="font-size:12px;color:#334155;white-space:pre-line;line-height:1.5;">' + d.ultimosMovs + '</div></div>'
    : '';

  return '' +
    '<div style="font-family:Segoe UI,Arial,sans-serif;background:#f1f5f9;padding:24px;">' +
    '  <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">' +
    '    <div style="background:linear-gradient(135deg,#1d4ed8,#312e81);padding:20px 24px;color:#ffffff;">' +
    '      <div style="font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#bfdbfe;">' + d.nombreColmado + '</div>' +
    '      <h2 style="margin:6px 0 0;font-size:20px;">Estado de Cuenta Quincenal</h2>' +
    '      <div style="margin-top:4px;font-size:13px;color:#dbeafe;">' + d.quincenaNombre + '</div>' +
    '    </div>' +
    '    <div style="padding:22px 24px;color:#1e293b;">' +
    '      <p style="margin:0 0 14px;font-size:14px;">Hola <strong>' + d.nombreCliente + '</strong>, te compartimos el resumen actualizado de tu cuenta:</p>' +
    '      <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:12px;padding:14px 16px;margin-bottom:14px;">' +
    '        <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#991b1b;">Saldo Pendiente</div>' +
    '        <div style="font-size:26px;font-weight:900;color:#b91c1c;margin-top:2px;">' + fmtMonedaRD_(d.saldo) + '</div>' +
    '      </div>' +
    '      <table style="width:100%;border-collapse:collapse;font-size:13px;">' +
    '        <tr><td style="padding:6px 0;color:#64748b;">Límite de crédito</td><td style="padding:6px 0;text-align:right;font-weight:700;">' + fmtMonedaRD_(d.limite) + '</td></tr>' +
    '        <tr><td style="padding:6px 0;color:#64748b;">Crédito disponible</td><td style="padding:6px 0;text-align:right;font-weight:700;color:#047857;">' + fmtMonedaRD_(d.disponible) + '</td></tr>' +
    '        <tr><td style="padding:6px 0;color:#64748b;">Días de pago acordados</td><td style="padding:6px 0;text-align:right;font-weight:700;">Días ' + d.diasPago + '</td></tr>' +
    '      </table>' +
    bloqueMovs +
    bloqueNota +
    '      <p style="margin:18px 0 0;font-size:12px;color:#64748b;">Contacto del colmado: ' + (d.whatsappColmado || d.telefonoColmado || 'En tienda') + '</p>' +
    '    </div>' +
    '  </div>' +
    '</div>';
}
