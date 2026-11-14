/**
 * colmIaTools.ts - Definición de Herramientas (Tools / Function Calling) para COLM IA
 * 
 * Esquemas estándar OpenAI / OpenRouter para que el modelo decida de forma autónoma
 * qué datos solicitar de la base de datos según la pregunta del usuario.
 */

export interface OpenAiToolDefinition {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: {
      type: 'object';
      properties: Record<string, any>;
      required?: string[];
    };
  };
}

export const COLM_IA_TOOLS: OpenAiToolDefinition[] = [
  {
    type: 'function',
    function: {
      name: 'consultar_movimientos',
      description:
        'Consulta el historial de movimientos de cuentas (fiados y abonos). Úsala cuando el usuario pregunte quién abonó, quién fió, cuánto cobró, cuánto se fió, abonos de hoy, fiados de ayer o pagos de un cliente específico.',
      parameters: {
        type: 'object',
        properties: {
          tipo: {
            type: 'string',
            enum: ['Fiado', 'Abono', 'Todos'],
            description: "Tipo de movimiento a consultar: 'Fiado' (crédito entregado), 'Abono' (pago recibido) o 'Todos'.",
          },
          rangoFecha: {
            type: 'string',
            description:
              "Rango o fecha de consulta: 'hoy', 'ayer', 'esta_semana', 'este_mes' o una fecha específica en formato 'YYYY-MM-DD'.",
          },
          nombreCliente: {
            type: 'string',
            description: 'Nombre o parte del nombre del cliente para filtrar sus movimientos.',
          },
          montoMin: {
            type: 'number',
            description: 'Monto mínimo del movimiento en pesos dominicanos (RD$).',
          },
          montoMax: {
            type: 'number',
            description: 'Monto máximo del movimiento en pesos dominicanos (RD$).',
          },
          soloPendientes: {
            type: 'boolean',
            description: 'Si es true y el tipo es Fiado, solo retorna los fiados que aún no han sido saldados.',
          },
          busqueda: {
            type: 'string',
            description: 'Palabra clave a buscar en las observaciones o número de ticket del movimiento.',
          },
          limite: {
            type: 'number',
            description: 'Cantidad máxima de registros a retornar (por defecto 25).',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'consultar_clientes',
      description:
        'Consulta los clientes del colmado, sus saldos pendientes por pagar, límites de crédito, moras o estado de cuentas.',
      parameters: {
        type: 'object',
        properties: {
          conDeuda: {
            type: 'boolean',
            description: 'Si es true, solo retorna clientes con balance pendiente (saldo > 0).',
          },
          sinDeuda: {
            type: 'boolean',
            description: 'Si es true, solo retorna clientes al día (saldo = 0).',
          },
          saldoMin: {
            type: 'number',
            description: 'Retorna solo clientes con deuda mayor o igual a este monto en RD$.',
          },
          saldoMax: {
            type: 'number',
            description: 'Retorna solo clientes con deuda menor o igual a este monto en RD$.',
          },
          busqueda: {
            type: 'string',
            description: 'Nombre, apodo o teléfono del cliente a consultar.',
          },
          ordenarPor: {
            type: 'string',
            enum: ['saldo_desc', 'saldo_asc', 'nombre_asc'],
            description: "Criterio de ordenamiento: 'saldo_desc' (quienes deben más primero), 'nombre_asc'.",
          },
          limite: {
            type: 'number',
            description: 'Cantidad máxima de clientes a retornar (por defecto 25).',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'consultar_ventas_pos',
      description:
        'Consulta las ventas registradas en la caja o Punto de Venta (POS) del mostrador: tickets, método de pago (efectivo, tarjeta, transferencia), facturas fiscales (e-CF) o productos vendidos.',
      parameters: {
        type: 'object',
        properties: {
          metodoPago: {
            type: 'string',
            enum: ['efectivo', 'tarjeta', 'transferencia', 'credito', 'todos'],
            description: 'Método de pago de las ventas a filtrar.',
          },
          rangoFecha: {
            type: 'string',
            description: "Rango de fecha: 'hoy', 'ayer', 'esta_semana', 'este_mes' o 'YYYY-MM-DD'.",
          },
          soloFiscales: {
            type: 'boolean',
            description: 'Si es true, solo retorna ventas con comprobante fiscal electrónico (e-CF / e-NCF).',
          },
          busquedaProducto: {
            type: 'string',
            description: 'Nombre de un producto para buscar ventas donde se haya incluido.',
          },
          limite: {
            type: 'number',
            description: 'Cantidad máxima de tickets a retornar.',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'consultar_inventario_y_productos',
      description:
        'Consulta los productos del catálogo del colmado, existencias de inventario, productos agotados o márgenes de ganancia.',
      parameters: {
        type: 'object',
        properties: {
          stockBajo: {
            type: 'boolean',
            description: 'Si es true, retorna artículos con existencias por debajo o igual al stock mínimo.',
          },
          agotados: {
            type: 'boolean',
            description: 'Si es true, retorna artículos con stock en 0.',
          },
          margenMenorA: {
            type: 'number',
            description: 'Retorna productos cuyo margen de ganancia porcentual sea inferior a este valor (ej: 15).',
          },
          categoria: {
            type: 'string',
            description: 'Categoría del producto a consultar.',
          },
          busqueda: {
            type: 'string',
            description: 'Nombre o código de barras del producto.',
          },
          limite: {
            type: 'number',
            description: 'Cantidad máxima de productos a retornar.',
          },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'ejecutar_agregacion_financiera',
      description:
        'Calcula totales y métricas financieras consolidadas del colmado: total cobrado en abonos, total fiado, balance neto del día o deuda total.',
      parameters: {
        type: 'object',
        properties: {
          metrica: {
            type: 'string',
            enum: ['total_abonos', 'total_fiados', 'balance_neto_dia', 'total_deuda'],
            description: 'Métrica financiera a consolidar.',
          },
          rangoFecha: {
            type: 'string',
            description: "Período a calcular: 'hoy', 'ayer', 'esta_semana', 'este_mes' o 'historico'.",
          },
        },
        required: ['metrica'],
      },
    },
  },
];
