import React, { useEffect, useRef, useState } from 'react';
import {
  Send,
  Sparkles,
  Bot,
  User,
  CheckCircle2,
  XCircle,
  HelpCircle,
  ArrowRight,
  TrendingUp,
  RefreshCw,
  ShoppingBag,
  Truck,
  Scale,
  Coins,
  AlertTriangle,
  History,
  FileCheck
} from 'lucide-react';
import {
  colmIaService,
  ColmIaMessage,
  ColmIaDecision,
  PlanAccionSemanal
} from '../../services/colmIaService';
import {
  colmIaActionsService,
  AccionPendienteIa,
  CandidatoCliente
} from '../../services/colmIaActionsService';
import { store } from '../../services/storeService';
import { ClienteCalculado, Movimiento } from '../../types';
import { ErpProducto } from '../pos/ProductFormModal';
import { OrdenCompra } from '../../services/purchaseOrderService';

interface ColmIaChatViewProps {
  productos: ErpProducto[];
  clientes: ClienteCalculado[];
  movimientos: Movimiento[];
  ordenes: OrdenCompra[];
  nombreColmado: string;
  vibrate: (ms?: number) => void;
  onCambiarTabDiagnostico?: () => void;
}

export const generarPresentacionOficial = (nombreColmado = 'tu colmado'): string => {
  return `¡Hola! Soy COLM. Estoy listo para ayudarte a revisar tus productos, fiados o compras del negocio. ¿Qué deseas consultar hoy?`;
};

/**
 * Renderiza el texto de los mensajes eliminando los asteriscos de Markdown
 * y convirtiendo las secciones destacadas en texto en negrita limpio y legible.
 */
const renderTextoFormateado = (texto: string) => {
  if (!texto) return null;

  const lineas = texto.split('\n');

  return lineas.map((linea, idxLinea) => {
    if (!linea.trim()) {
      return <div key={idxLinea} className="h-1.5" />;
    }

    const partes = linea.split(/(\*\*[^*]+?\*\*)/g);

    return (
      <div
        key={idxLinea}
        className={
          linea.trim().startsWith('•') || linea.trim().startsWith('-')
            ? 'pl-2 my-0.5'
            : 'my-0.5'
        }
      >
        {partes.map((parte, idxParte) => {
          if (parte.startsWith('**') && parte.endsWith('**')) {
            const contenido = parte.slice(2, -2).trim();
            return (
              <strong key={idxParte} className="font-semibold text-white">
                {contenido}
              </strong>
            );
          }
          // Limpiar cualquier asterisco suelto restante para que no se muestre en pantalla
          const textoLimpio = parte.replace(/\*/g, '');
          return <span key={idxParte}>{textoLimpio}</span>;
        })}
      </div>
    );
  });
};

export const ColmIaChatView: React.FC<ColmIaChatViewProps> = ({
  productos,
  clientes,
  movimientos,
  ordenes,
  nombreColmado,
  vibrate,
  onCambiarTabDiagnostico,
}) => {
  const [mensajes, setMensajes] = useState<ColmIaMessage[]>(() => {
    const guardados = colmIaService.obtenerHistorialChat();
    if (
      guardados.length === 0 ||
      guardados[0]?.content.includes('¡Dímelo líder!') ||
      guardados[0]?.content.includes("DAVID'S BUSINESS GROUP") ||
      guardados[0]?.content.includes('He realizado un análisis')
    ) {
      return [
        {
          id: 'msg-welcome-official',
          role: 'assistant',
          timestamp: Date.now(),
          content: generarPresentacionOficial(nombreColmado),
          tieneRecomendacion: false,
        },
      ];
    }
    return guardados;
  });

  const [inputTexto, setInputTexto] = useState('');
  const [cargando, setCargando] = useState(false);
  const [memoria, setMemoria] = useState(() => colmIaService.obtenerMemoria(nombreColmado));
  const [mostrarMemoriaModal, setMostrarMemoriaModal] = useState(false);
  const [accionPendiente, setAccionPendiente] = useState<AccionPendienteIa | null>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);

  // Carga silenciosa de datos de fondo sin alterar el chat inicial
  useEffect(() => {
    let montado = true;
    store.getDashboardAdmin().catch(() => {});
    return () => {
      montado = false;
    };
  }, [nombreColmado]);

  useEffect(() => {
    colmIaService.guardarHistorialChat(mensajes);
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [mensajes]);

  const refrescarMemoria = () => {
    setMemoria(colmIaService.obtenerMemoria(nombreColmado));
  };

  const enviarMensaje = async (texto: string) => {
    const limpio = texto.trim();
    if (!limpio || cargando) return;

    vibrate(10);
    const mensajeUser: ColmIaMessage = {
      id: `usr-${Date.now()}`,
      role: 'user',
      content: limpio,
      timestamp: Date.now(),
    };

    setMensajes((prev) => [...prev, mensajeUser]);
    setInputTexto('');
    setCargando(true);

    // Consulta en tiempo real a la base de datos antes de responder
    let clisActuales = clientes;
    let movsActuales = movimientos;
    let prodsActuales = productos;
    let ordsActuales = ordenes;

    try {
      const dash = await store.getDashboardAdmin();
      if (dash && Array.isArray(dash.clientes)) {
        clisActuales = dash.clientes;
      }
      movsActuales = store.getHistorialAdmin();
      const p = colmIaService.leerProductos();
      if (p.length > 0) prodsActuales = p;
      ordsActuales = colmIaService.leerOrdenesCompra();
    } catch (e) {
      console.warn('Consulta en vivo de datos fallback a props:', e);
    }

    try {
      // 1. MANEJO DE ACCIONES PENDIENTES (DESAMBIGUACIÓN O CONFIRMACIÓN "¿ESTÁS SEGURO?")
      if (accionPendiente) {
        // A) FASE DE DESAMBIGUACIÓN: El usuario está eligiendo cuál cliente con el mismo nombre
        if (accionPendiente.estado === 'desambiguar') {
          const seleccion = colmIaActionsService.resolverEleccion(
            limpio,
            accionPendiente.candidatos
          );

          if (seleccion === 'cancelar') {
            setAccionPendiente(null);
            setMensajes((prev) => [
              ...prev,
              {
                id: `asst-${Date.now()}`,
                role: 'assistant',
                content: 'Operación cancelada. No se aplicaron cambios a ningún cliente.',
                timestamp: Date.now(),
                tieneRecomendacion: false,
              },
            ]);
            setCargando(false);
            return;
          }

          if (seleccion) {
            // Cliente seleccionado: ANTES DE APLICAR, PREGUNTAR OBLIGATORIAMENTE "¿ESTÁS SEGURO?"
            let movAEliminar: Movimiento | undefined;
            if (accionPendiente.tipo === 'eliminar') {
              const movs = store.getHistorialAdmin().filter((m) => Number(m.idCliente) === Number(seleccion.id));
              if (accionPendiente.esUltimo || (!accionPendiente.monto && !accionPendiente.tipoMov)) {
                movAEliminar = movs[0];
              } else if (accionPendiente.monto) {
                movAEliminar = movs.find((m) => {
                  const coincideMonto = Math.abs(Number(m.monto || 0) - accionPendiente.monto!) < 0.01;
                  const coincideTipo = !accionPendiente.tipoMov || m.tipo.toLowerCase().includes(accionPendiente.tipoMov.toLowerCase());
                  return coincideMonto && coincideTipo;
                });
              } else if (accionPendiente.tipoMov) {
                movAEliminar = movs.find((m) => m.tipo.toLowerCase().includes(accionPendiente.tipoMov!.toLowerCase()));
              }

              if (!movAEliminar) {
                setAccionPendiente(null);
                setMensajes((prev) => [
                  ...prev,
                  {
                    id: `asst-${Date.now()}`,
                    role: 'assistant',
                    content: `No encontré ningún ${accionPendiente.tipoMov || 'movimiento'} registrado para **${seleccion.nombre}**.`,
                    timestamp: Date.now(),
                    tieneRecomendacion: false,
                  },
                ]);
                setCargando(false);
                return;
              }
            }

            setAccionPendiente({
              ...accionPendiente,
              estado: 'confirmar',
              clienteSeleccionado: seleccion,
              movimientoAEliminar: movAEliminar,
            });

            const preguntaConfirmacion = generarTextoConfirmacion(
              accionPendiente.tipo,
              seleccion,
              accionPendiente.montos,
              accionPendiente.monto,
              movAEliminar
            );

            setMensajes((prev) => [
              ...prev,
              {
                id: `asst-${Date.now()}`,
                role: 'assistant',
                content: preguntaConfirmacion,
                timestamp: Date.now(),
                tieneRecomendacion: false,
              },
            ]);
            setCargando(false);
            return;
          }

          // Respuesta no reconocida durante desambiguación
          setMensajes((prev) => [
            ...prev,
            {
              id: `asst-${Date.now()}`,
              role: 'assistant',
              content: `No pude determinar cuál clienta/e elegiste. Por favor escribe el número (1 o 2) o su apellido, o escribe "cancelar".`,
              timestamp: Date.now(),
              tieneRecomendacion: false,
            },
          ]);
          setCargando(false);
          return;
        }

        // B) FASE DE CONFIRMACIÓN OBLIGATORIA: "¿Estás seguro?"
        if (accionPendiente.estado === 'confirmar') {
          const respConfirmacion = colmIaActionsService.esConfirmacion(limpio);

          if (respConfirmacion === 'cancelar') {
            setAccionPendiente(null);
            setMensajes((prev) => [
              ...prev,
              {
                id: `asst-${Date.now()}`,
                role: 'assistant',
                content: 'Operación cancelada. No se realizó ningún cambio en los registros.',
                timestamp: Date.now(),
                tieneRecomendacion: false,
              },
            ]);
            setCargando(false);
            return;
          }

          if (respConfirmacion === true) {
            const cliente = accionPendiente.clienteSeleccionado!;
            const accion = accionPendiente;
            setAccionPendiente(null);
            let resMensaje = '';

            if (accion.tipo === 'fiado' && accion.montos) {
              const res = await colmIaActionsService.ejecutarRegistrarFiados(
                cliente,
                accion.montos
              );
              resMensaje = res.mensaje;
            } else if (accion.tipo === 'abono' && accion.monto) {
              const res = await colmIaActionsService.ejecutarRegistrarAbono(
                cliente,
                accion.monto
              );
              resMensaje = res.mensaje;
            } else if (accion.tipo === 'eliminar') {
              const res = await colmIaActionsService.ejecutarEliminarMovimiento(
                cliente,
                accion.tipoMov,
                accion.monto,
                accion.esUltimo
              );
              resMensaje = res.mensaje;
            }

            vibrate(25);
            setMensajes((prev) => [
              ...prev,
              {
                id: `asst-${Date.now()}`,
                role: 'assistant',
                content: resMensaje,
                timestamp: Date.now(),
                tieneRecomendacion: false,
              },
            ]);
            setCargando(false);
            return;
          }

          // Si el usuario dijo algo ambiguo ante la confirmación
          setMensajes((prev) => [
            ...prev,
            {
              id: `asst-${Date.now()}`,
              role: 'assistant',
              content: `Por seguridad, confirma: ¿Estás seguro? Responde "Sí" para aplicar o "No" para cancelar.`,
              timestamp: Date.now(),
              tieneRecomendacion: false,
            },
          ]);
          setCargando(false);
          return;
        }
      }

      // 2. DETECCIÓN DE COMANDOS DE INGRESO (FIADOS / ABONOS) O ELIMINACIÓN
      const cmd = colmIaActionsService.parsearComandoAccion(limpio);
      if (cmd) {
        const candidatos = colmIaActionsService.buscarCandidatos(cmd.nombre, clisActuales);

        if (candidatos.length === 0) {
          setMensajes((prev) => [
            ...prev,
            {
              id: `asst-${Date.now()}`,
              role: 'assistant',
              content: `No encontré ningún cliente registrado como **${cmd.nombre}**. Verifica el nombre o regístralo primero en la sección de Clientes.`,
              timestamp: Date.now(),
              tieneRecomendacion: false,
            },
          ]);
          setCargando(false);
          return;
        }

        // Si hay más de un cliente con el mismo nombre -> PREGUNTAR PRIMERO CUÁL CLIENTE ES
        if (candidatos.length > 1) {
          setAccionPendiente({
            estado: 'desambiguar',
            tipo: cmd.accion,
            nombreBuscado: cmd.nombre,
            montos: cmd.montos,
            monto: cmd.monto,
            tipoMov: cmd.tipoMov,
            esUltimo: cmd.esUltimo,
            candidatos,
          });

          const listaCandidatos = candidatos
            .map((c, i) => {
              const tel = c.telefono ? ` | Tel: ${c.telefono}` : '';
              const apo = c.apodo ? ` (${c.apodo})` : '';
              return `${i + 1}. **${c.nombre}**${apo} (Balance actual: RD$ ${Number(c.saldo || 0).toLocaleString('es-DO', { minimumFractionDigits: 2 })}${tel})`;
            })
            .join('\n');

          const detalleOperacion =
            cmd.accion === 'fiado'
              ? `los fiados de ${cmd.montos?.map((m) => `RD$ ${m.toLocaleString('es-DO', { minimumFractionDigits: 2 })}`).join(' y ')}`
              : cmd.accion === 'abono'
              ? `el abono de RD$ ${cmd.monto?.toLocaleString('es-DO', { minimumFractionDigits: 2 })}`
              : `la anulación del movimiento`;

          const preguntaDesambiguacion = `Encontré **${candidatos.length} personas** llamadas "${cmd.nombre}":\n\n${listaCandidatos}\n\n¿A cuál de ellas deseas aplicarle ${detalleOperacion}?\n(Dime el número 1 o 2, o su apellido).`;

          setMensajes((prev) => [
            ...prev,
            {
              id: `asst-${Date.now()}`,
              role: 'assistant',
              content: preguntaDesambiguacion,
              timestamp: Date.now(),
              tieneRecomendacion: false,
            },
          ]);
          setCargando(false);
          return;
        }

        // Candidato único: ANTES DE REGISTRAR O ELIMINAR, PREGUNTAR OBLIGATORIAMENTE "¿ESTÁS SEGURO?"
        const clienteUnico = candidatos[0];
        let movAEliminar: Movimiento | undefined;

        if (cmd.accion === 'eliminar') {
          const movs = store.getHistorialAdmin().filter((m) => Number(m.idCliente) === Number(clienteUnico.id));
          if (cmd.esUltimo || (!cmd.monto && !cmd.tipoMov)) {
            movAEliminar = movs[0];
          } else if (cmd.monto) {
            movAEliminar = movs.find((m) => {
              const coincideMonto = Math.abs(Number(m.monto || 0) - cmd.monto!) < 0.01;
              const coincideTipo = !cmd.tipoMov || m.tipo.toLowerCase().includes(cmd.tipoMov.toLowerCase());
              return coincideMonto && coincideTipo;
            });
          } else if (cmd.tipoMov) {
            movAEliminar = movs.find((m) => m.tipo.toLowerCase().includes(cmd.tipoMov!.toLowerCase()));
          }

          if (!movAEliminar) {
            setMensajes((prev) => [
              ...prev,
              {
                id: `asst-${Date.now()}`,
                role: 'assistant',
                content: `No encontré ningún ${cmd.tipoMov || 'movimiento'} registrado para **${clienteUnico.nombre}**.`,
                timestamp: Date.now(),
                tieneRecomendacion: false,
              },
            ]);
            setCargando(false);
            return;
          }
        }

        setAccionPendiente({
          estado: 'confirmar',
          tipo: cmd.accion,
          nombreBuscado: cmd.nombre,
          montos: cmd.montos,
          monto: cmd.monto,
          tipoMov: cmd.tipoMov,
          esUltimo: cmd.esUltimo,
          candidatos,
          clienteSeleccionado: clienteUnico,
          movimientoAEliminar: movAEliminar,
        });

        const preguntaConfirmacion = generarTextoConfirmacion(
          cmd.accion,
          clienteUnico,
          cmd.montos,
          cmd.monto,
          movAEliminar
        );

        setMensajes((prev) => [
          ...prev,
          {
            id: `asst-${Date.now()}`,
            role: 'assistant',
            content: preguntaConfirmacion,
            timestamp: Date.now(),
            tieneRecomendacion: false,
          },
        ]);
        setCargando(false);
        return;
      }

      // 3. CONSULTA CONVERSACIONAL REGULAR A COLM IA
      const resObj = await colmIaService.enviarMensajeChat(
        limpio,
        prodsActuales,
        clisActuales,
        movsActuales,
        ordsActuales
      );

      const mensajeAsistente: ColmIaMessage = {
        id: `asst-${Date.now()}`,
        role: 'assistant',
        content: resObj.texto,
        timestamp: Date.now(),
        tieneRecomendacion: resObj.tieneRecomendacion,
        recomendacionCorta: resObj.recomendacionCorta,
        moduloReferenciado: resObj.modulo,
        ahorroEstimadoRD: resObj.ahorroEstimadoRD,
      };

      setMensajes((prev) => [...prev, mensajeAsistente]);
      refrescarMemoria();
    } catch (e) {
      setMensajes((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: 'Hubo una breve interrupción al procesar la solicitud. Por favor, inténtalo nuevamente.',
          timestamp: Date.now(),
          tieneRecomendacion: false,
        },
      ]);
    } finally {
      setCargando(false);
    }
  };

  const handleAccionDecision = (
    msgId: string,
    recomendacion: string,
    estado: 'aplicada' | 'descartada',
    modulo = 'general',
    ahorroEstimado = 1500
  ) => {
    vibrate(15);
    colmIaService.registrarDecision({
      recomendacion,
      modulo,
      estado,
      ahorroEstimadoRD: ahorroEstimado,
    });
    refrescarMemoria();

    // Actualizar el estado de decisión tomada en ese mensaje específico
    setMensajes((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, decisionTomada: estado } : m))
    );
  };

/**
 * Genera el texto explicativo previo a aplicar una acción crítica, solicitando confirmación.
 */
const generarTextoConfirmacion = (
  tipo: 'fiado' | 'abono' | 'eliminar',
  cliente: CandidatoCliente,
  montos?: number[],
  monto?: number,
  movAEliminar?: Movimiento
): string => {
  if (tipo === 'fiado' && montos && montos.length > 0) {
    const total = montos.reduce((a, b) => a + b, 0);
    const lista = montos
      .map((m) => `• Fiado de RD$ ${m.toLocaleString('es-DO', { minimumFractionDigits: 2 })}`)
      .join('\n');
    const nuevoSaldo = Number(cliente.saldo || 0) + total;

    return `¿Estás seguro de que deseas registrarle estos fiados a **${cliente.nombre}**?\n\n${lista}\n\n**Total a fiar:** RD$ ${total.toLocaleString('es-DO', { minimumFractionDigits: 2 })}\n**Balance actual:** RD$ ${Number(cliente.saldo || 0).toLocaleString('es-DO', { minimumFractionDigits: 2 })} → **Nuevo balance:** RD$ ${nuevoSaldo.toLocaleString('es-DO', { minimumFractionDigits: 2 })}\n\n¿Procedo a registrarlos?`;
  }

  if (tipo === 'abono' && monto) {
    const nuevoSaldo = Math.max(0, Number(cliente.saldo || 0) - monto);
    return `¿Estás seguro de que deseas registrar un abono de **RD$ ${monto.toLocaleString('es-DO', { minimumFractionDigits: 2 })}** a **${cliente.nombre}**?\n\n**Balance actual:** RD$ ${Number(cliente.saldo || 0).toLocaleString('es-DO', { minimumFractionDigits: 2 })} → **Nuevo balance:** RD$ ${nuevoSaldo.toLocaleString('es-DO', { minimumFractionDigits: 2 })}\n\n¿Procedo a aplicarlo?`;
  }

  if (tipo === 'eliminar' && movAEliminar) {
    const fechaMov = new Date(movAEliminar.fechaHora).toLocaleDateString('es-DO', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    return `⚠️ ¿Estás seguro de que deseas eliminar este movimiento de **${cliente.nombre}**?\n\n• **${movAEliminar.tipo}:** RD$ ${Number(movAEliminar.monto).toLocaleString('es-DO', { minimumFractionDigits: 2 })} (Registrado el ${fechaMov})\n\nEsta acción modificará el balance de la cuenta. ¿Deseas anularlo?`;
  }

  return `¿Estás seguro de que deseas realizar esta operación para **${cliente.nombre}**?`;
};

  const preguntasRapidas = [
    { label: '🚚 Comparar Suplidores', query: 'Compara mis proveedores con datos de las órdenes de compra e indícame si hay diferencias de costo en el mismo producto.' },
    { label: '📉 Productos Margen Bajo', query: 'Consulta la base de datos de productos y muéstrame los artículos con margen menor al 15% o negativo.' },
    { label: '⚖️ Mermas en Granel', query: '¿Cuáles productos a granel presentan estimación de merma y cuánto representa mensualmente en RD$?' },
    { label: '💰 Regla de Redondeo', query: 'Explícame cómo aplicar el redondeo hacia arriba en mostrador para recuperar ingresos en caja.' },
    { label: '📒 Clientes Críticos', query: 'Consulta la base de datos y dime exactamente qué clientes tienen deudas pendientes o atrasos mayores a 30 días.' },
    { label: '📋 Plan Semanal', query: 'Genera un plan de acción de 3 a 5 prioridades con metas cuantificadas en RD$ para esta semana.' },
  ];

  return (
    <div className="flex flex-col h-[750px] max-h-[85vh] bg-slate-900 rounded-3xl border border-slate-800 shadow-xl overflow-hidden">
      {/* HEADER DE COLM IA */}
      <div className="px-5 py-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-blue-600 via-indigo-600 to-purple-600 flex items-center justify-center text-white shadow-md shadow-indigo-500/20 shrink-0">
            <Bot className="w-5 h-5 text-yellow-300" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-black text-white truncate">COLM IA</h3>
              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30">
                DAVID'S BUSINESS GROUP
              </span>
            </div>
            <p className="text-[11px] text-slate-400 truncate">
              Asistente Analítico & Financiero • Consultas en vivo a la base de datos
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setMostrarMemoriaModal(true)}
            className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-bold flex items-center gap-1.5 transition border border-slate-700 cursor-pointer"
            title="Ver memoria de decisiones y seguimiento"
          >
            <History className="w-3.5 h-3.5 text-blue-400" />
            <span className="hidden sm:inline">Memoria ({memoria.decisiones.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              vibrate(10);
              colmIaService.reiniciarChat();
              setMensajes([
                {
                  id: `welcome-reinit-${Date.now()}`,
                  role: 'assistant',
                  timestamp: Date.now(),
                  content: generarPresentacionOficial(nombreColmado),
                  tieneRecomendacion: false,
                },
              ]);
            }}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition cursor-pointer"
            title="Reiniciar conversación con COLM IA"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* ÁREA DE MENSAJES SCROLLABLE - CONVERSACIÓN LIMPIA Y NATURAL */}
      <div
        ref={chatScrollRef}
        className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs sm:text-sm"
      >
        {mensajes.map((msg) => {
          const esAsistente = msg.role === 'assistant';

          return (
            <div
              key={msg.id}
              className={`flex items-start gap-3 ${esAsistente ? 'justify-start' : 'justify-end'}`}
            >
              {esAsistente && (
                <div className="w-8 h-8 rounded-xl bg-blue-600 flex items-center justify-center text-white shrink-0 shadow-sm mt-0.5">
                  <Bot className="w-4 h-4 text-yellow-300" />
                </div>
              )}

              <div
                className={`max-w-[85%] sm:max-w-[78%] rounded-2xl px-4 py-3 leading-relaxed ${
                  esAsistente
                    ? 'bg-slate-800 text-slate-100 border border-slate-700/80 shadow-md'
                    : 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-medium shadow-md'
                }`}
              >
                <div className="text-[13px] leading-relaxed break-words">
                  {renderTextoFormateado(msg.content)}
                </div>

                <div
                  className={`text-[9px] mt-1.5 ${
                    esAsistente ? 'text-slate-400 text-left' : 'text-blue-200 text-right'
                  }`}
                >
                  {new Date(msg.timestamp).toLocaleTimeString('es-DO', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </div>
              </div>

              {!esAsistente && (
                <div className="w-8 h-8 rounded-xl bg-slate-700 flex items-center justify-center text-slate-200 shrink-0 mt-0.5">
                  <User className="w-4 h-4" />
                </div>
              )}
            </div>
          );
        })}

        {cargando && (
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-blue-600 flex items-center justify-center text-white shrink-0 animate-pulse">
              <Bot className="w-4 h-4 text-yellow-300" />
            </div>
            <div className="bg-slate-800 text-slate-300 rounded-2xl px-4 py-3 border border-slate-700 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-yellow-400 animate-spin" />
              <span className="text-xs font-bold text-slate-300">
                COLM IA calculando con los números del colmado...
              </span>
            </div>
          </div>
        )}
      </div>

      {/* PREGUNTAS RÁPIDAS EN DIALECTO DOMINICANO */}
      <div className="px-4 py-2 bg-slate-950/80 border-t border-slate-800/80 overflow-x-auto flex items-center gap-2 no-scrollbar shrink-0">
        <span className="text-[10px] font-black uppercase text-slate-400 whitespace-nowrap">
          Sugerencias:
        </span>
        {preguntasRapidas.map((p, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => enviarMensaje(p.query)}
            disabled={cargando}
            className="text-[11px] font-bold text-slate-200 hover:text-white bg-slate-800 hover:bg-slate-700 px-3 py-1.5 rounded-xl border border-slate-700 whitespace-nowrap transition cursor-pointer active:scale-95 disabled:opacity-50"
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* BARRA DE SELECCIÓN Y CONFIRMACIÓN RÁPIDA */}
      {accionPendiente && accionPendiente.estado === 'desambiguar' && (
        <div className="px-4 py-2.5 bg-blue-950/90 border-t border-blue-800/80 flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0">
          <span className="text-[11px] font-black uppercase text-yellow-300 whitespace-nowrap flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-yellow-300" />
            ¿A cuál clienta/e?:
          </span>
          {accionPendiente.candidatos.map((cand, idx) => (
            <button
              key={cand.id}
              type="button"
              onClick={() => enviarMensaje(String(idx + 1))}
              disabled={cargando}
              className="text-[11px] font-bold text-white bg-blue-600 hover:bg-blue-500 active:scale-95 px-3 py-1.5 rounded-xl border border-blue-400/50 whitespace-nowrap transition cursor-pointer shadow-sm"
            >
              {idx + 1}. {cand.nombre}
            </button>
          ))}
          <button
            type="button"
            onClick={() => enviarMensaje('cancelar')}
            disabled={cargando}
            className="text-[11px] font-bold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 active:scale-95 px-3 py-1.5 rounded-xl border border-slate-700 whitespace-nowrap transition cursor-pointer"
          >
            Cancelar
          </button>
        </div>
      )}

      {accionPendiente && accionPendiente.estado === 'confirmar' && (
        <div className="px-4 py-2.5 bg-amber-950/90 border-t border-amber-800/80 flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0">
          <span className="text-[11px] font-black uppercase text-amber-300 whitespace-nowrap flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-300" />
            ¿Estás seguro?:
          </span>
          <button
            type="button"
            onClick={() => enviarMensaje('sí')}
            disabled={cargando}
            className="text-[11px] font-bold text-white bg-emerald-600 hover:bg-emerald-500 active:scale-95 px-3.5 py-1.5 rounded-xl border border-emerald-400/50 whitespace-nowrap transition cursor-pointer shadow-sm flex items-center gap-1.5"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-white" />
            Sí, aplicar
          </button>
          <button
            type="button"
            onClick={() => enviarMensaje('cancelar')}
            disabled={cargando}
            className="text-[11px] font-bold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 active:scale-95 px-3 py-1.5 rounded-xl border border-slate-700 whitespace-nowrap transition cursor-pointer flex items-center gap-1.5"
          >
            <XCircle className="w-3.5 h-3.5 text-slate-400" />
            Cancelar
          </button>
        </div>
      )}

      {/* BARRA DE ENTRADA DE MENSAJES */}
      <div className="p-3 sm:p-4 bg-slate-950 border-t border-slate-800 shrink-0">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            enviarMensaje(inputTexto);
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={inputTexto}
            onChange={(e) => setInputTexto(e.target.value)}
            disabled={cargando}
            placeholder={
              accionPendiente?.estado === 'confirmar'
                ? '¿Estás seguro? Escribe "Sí" para aplicar o "No" para cancelar...'
                : accionPendiente?.estado === 'desambiguar'
                ? 'Escribe 1 o 2 (o apellido) para confirmar a quién se lo pongo...'
                : 'Pregúntale a COLM IA o dale órdenes (ej: Ponle 65 y 25 a Anairis, o Elimina el fiado de 65 de Anairis)...'
            }
            className="flex-1 bg-slate-800 border border-slate-700 rounded-2xl px-4 py-3 text-xs sm:text-sm text-white placeholder-slate-400 focus:outline-none focus:border-blue-500 transition"
          />
          <button
            type="submit"
            disabled={!inputTexto.trim() || cargando}
            className="w-12 h-12 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-40 text-white flex items-center justify-center transition active:scale-95 cursor-pointer shrink-0 shadow-md shadow-blue-600/30"
            title="Enviar mensaje a COLM IA"
          >
            <Send className="w-5 h-5" />
          </button>
        </form>
      </div>

      {/* MODAL DE HISTORIAL DE MEMORIA Y DECISIONES */}
      {mostrarMemoriaModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-xl max-h-[80vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-5 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <History className="w-5 h-5 text-blue-400" />
                <h3 className="font-black text-white text-base">Memoria de COLM IA</h3>
              </div>
              <button
                type="button"
                onClick={() => setMostrarMemoriaModal(false)}
                className="w-8 h-8 rounded-full bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <p className="text-slate-400">
                COLM IA recuerda las decisiones y planes acordados para no repetir recomendaciones descartadas y dar seguimiento a los ingresos recuperados.
              </p>

              {memoria.decisiones.length === 0 ? (
                <div className="p-6 text-center text-slate-500 bg-slate-950 rounded-2xl border border-slate-800">
                  Aún no hay decisiones registradas. Conversa con COLM IA y presiona "La voy a aplicar" para guardar compromisos.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {memoria.decisiones.map((d) => (
                    <div
                      key={d.id}
                      className="p-3.5 bg-slate-950 rounded-2xl border border-slate-800 flex items-start justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                              d.estado === 'aplicada'
                                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                : d.estado === 'descartada'
                                ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                                : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                            }`}
                          >
                            {d.estado}
                          </span>
                          <span className="text-[10px] text-slate-500">
                            {new Date(d.fecha).toLocaleDateString('es-DO', {
                              day: '2-digit',
                              month: 'short',
                            })}
                          </span>
                        </div>
                        <p className="text-slate-200 font-medium">{d.recomendacion}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-4 border-t border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => setMostrarMemoriaModal(false)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-bold cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
