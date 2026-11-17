import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Edit3,
  Keyboard,
  Mic,
  MicOff,
  Minus,
  Plus,
  Search,
  Send,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import type { ClienteCalculado, ItemReciboPOS } from '../types';
import type { ErpProducto } from './pos/ProductFormModal';
import { formatoMoneda } from '../utils/paymentCycle';
import { supabaseCache } from '../services/supabaseCacheService';
import { supabaseSync } from '../services/supabaseSyncService';
import { store } from '../services/storeService';
import { DEFAULT_ERP_PRODUCTS } from './AdminPosView';
import {
  asistirConIaFraseAmbigua,
  buildCatalogSearchIndex,
  interpretarFraseLocal,
  interpretarSegmentosLocal,
  type CatalogSearchIndex,
  type InterpretacionPendienteItem,
  type InterpretacionSegmento,
} from '../services/ventasFlashParser';

export interface AutorizadoFlashOption {
  id: number;
  nombre: string;
  parentesco?: string;
}

export interface CarritoFlashItem {
  idLinea: string;
  productoId?: number;
  nombre: string;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
  origen: 'catalogo' | 'monto_directo';
  esPorMonto: boolean;
  textoOriginal: string;
}

export type FaseVentasFlash = 'seleccion_cliente' | 'despachando' | 'confirmando_guardado';
export type EstadoMicrofonoFlash = 'escuchando' | 'pausado' | 'no_disponible' | 'error_permiso';

export interface LoteVozSegmentado {
  id: number;
  fraseCompleta: string;
  segmentos: string[];
}

interface VentasFlashModalProps {
  open: boolean;
  onClose: () => void;
  fase: FaseVentasFlash;
  onFaseChange: (fase: FaseVentasFlash) => void;
  estadoMicrofono: EstadoMicrofonoFlash;
  onToggleMicrofono: () => void;
  onReiniciarEscucha: () => void;
  textoEnVivo: string;
  ultimoLoteVoz: LoteVozSegmentado | null;
  clientes: ClienteCalculado[];
  clienteId: string;
  onClienteChange: (id: string) => void;
  autorizados: AutorizadoFlashOption[];
  autorizadoId: string;
  onAutorizadoChange: (id: string) => void;
  clienteSeleccionado: ClienteCalculado | null;
  vibrate: (ms?: number) => void;
  showToast: (titulo: string, msj?: string, tipo?: 'success' | 'error' | 'info' | 'warning') => void;
  onRegistrarFiadoFlash: (payload: {
    clienteId: number;
    autorizadoId: number;
    monto: number;
    observaciones: string;
    itemsCompra: ItemReciboPOS[];
  }) => Promise<{ success: boolean; limiteSuperado?: boolean; message?: string }>;
}

const QUICK_DIRECT_AMOUNTS = [10, 25, 50, 100];

function capitalizeLabel(str: string): string {
  const s = (str || '').trim();
  if (!s) return 'Artículo directo';
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export const VentasFlashModal: React.FC<VentasFlashModalProps> = ({
  open,
  onClose,
  fase,
  onFaseChange,
  estadoMicrofono,
  onToggleMicrofono,
  onReiniciarEscucha,
  textoEnVivo,
  ultimoLoteVoz,
  clientes,
  clienteId: _clienteId,
  onClienteChange,
  autorizados,
  autorizadoId,
  onAutorizadoChange,
  clienteSeleccionado,
  vibrate,
  showToast,
  onRegistrarFiadoFlash,
}) => {
  const [catalogo, setCatalogo] = useState<ErpProducto[]>([]);
  const [catalogoCargando, setCatalogoCargando] = useState(false);

  const [ultimoDictado, setUltimoDictado] = useState('');
  const [mostrarEntradaManual, setMostrarEntradaManual] = useState(false);
  const [textoManual, setTextoManual] = useState('');

  const [carritoFlash, setCarritoFlash] = useState<CarritoFlashItem[]>([]);
  const [pendientesResolver, setPendientesResolver] = useState<InterpretacionPendienteItem[]>([]);
  const [montosDirectosInput, setMontosDirectosInput] = useState<Record<string, string>>({});
  const [editandoPrecioId, setEditandoPrecioId] = useState<string | null>(null);
  const [precioEditTemp, setPrecioEditTemp] = useState('');
  const [busquedaCliente, setBusquedaCliente] = useState('');
  const [alertaPendientes, setAlertaPendientes] = useState(false);

  const manualInputRef = useRef<HTMLInputElement | null>(null);
  const pendingSectionRef = useRef<HTMLDivElement | null>(null);
  const ultimoLoteProcesadoIdRef = useRef<number>(0);

  // Restablecer estado visual transitorio al abrir
  useEffect(() => {
    if (!open) return;
    setAlertaPendientes(false);
    setEditandoPrecioId(null);
    setBusquedaCliente('');
    if (estadoMicrofono === 'no_disponible' || estadoMicrofono === 'error_permiso') {
      setMostrarEntradaManual(true);
    }
  }, [open, estadoMicrofono]);

  // Pre-carga instantánea desde IndexedDB/localStorage + refresco silencioso en segundo plano
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const isDemo = store.isDemoSession();

    const loadCatalog = async () => {
      setCatalogoCargando(true);
      try {
        const cached = await supabaseCache.getProductos(isDemo);
        if (!cancelled && Array.isArray(cached) && cached.length > 0) {
          setCatalogo(cached);
        } else if (!cancelled && isDemo) {
          setCatalogo(DEFAULT_ERP_PRODUCTS);
        }
      } catch {
        if (!cancelled && isDemo) setCatalogo(DEFAULT_ERP_PRODUCTS);
      } finally {
        if (!cancelled) setCatalogoCargando(false);
      }

      if (!isDemo && (typeof navigator === 'undefined' || navigator.onLine)) {
        try {
          const remotos = await supabaseSync.fetchProductosFromSupabase();
          if (!cancelled && Array.isArray(remotos) && remotos.length > 0) {
            setCatalogo(remotos);
          }
        } catch {}
      }
    };

    loadCatalog();
    return () => {
      cancelled = true;
    };
  }, [open]);

  const catalogIndex: CatalogSearchIndex = useMemo(
    () => buildCatalogSearchIndex(catalogo),
    [catalogo]
  );

  // Agregar o incrementar un ítem al carrito flash
  const agregarAlCarrito = useCallback(
    (nuevo: Omit<CarritoFlashItem, 'idLinea' | 'subtotal'>) => {
      const cantidad = Math.max(0.25, Number(nuevo.cantidad) || 1);
      const precioUnitario = Math.max(0, Number(nuevo.precioUnitario) || 0);
      const subtotal = Math.round(cantidad * precioUnitario * 100) / 100;

      setCarritoFlash((prev) => {
        if (nuevo.productoId !== undefined && !nuevo.esPorMonto) {
          const idx = prev.findIndex(
            (item) =>
              item.productoId === nuevo.productoId &&
              !item.esPorMonto &&
              Math.abs(item.precioUnitario - precioUnitario) < 0.01
          );
          if (idx >= 0) {
            const copy = [...prev];
            const nextQty = Math.round((copy[idx].cantidad + cantidad) * 100) / 100;
            copy[idx] = {
              ...copy[idx],
              cantidad: nextQty,
              subtotal: Math.round(nextQty * copy[idx].precioUnitario * 100) / 100,
            };
            return copy;
          }
        }
        return [
          {
            ...nuevo,
            idLinea: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            cantidad,
            precioUnitario,
            subtotal,
          },
          ...prev,
        ];
      });
    },
    []
  );

  const aplicarResultadosInterpretados = useCallback(
    (interpretados: InterpretacionSegmento[], fraseVisual: string) => {
      setUltimoDictado(fraseVisual);
      setAlertaPendientes(false);

      const nuevosPendientes: InterpretacionPendienteItem[] = [];
      for (const res of interpretados) {
        if (res.tipo === 'auto') {
          agregarAlCarrito({
            productoId: res.producto.id,
            nombre: res.producto.nombre,
            cantidad: res.cantidad,
            precioUnitario: res.precioUnitario,
            origen: 'catalogo',
            esPorMonto: res.esPorMonto,
            textoOriginal: res.textoOriginal,
          });
        } else {
          nuevosPendientes.push(res);
          if (res.motivo === 'no_encontrado' && typeof navigator !== 'undefined' && navigator.onLine) {
            const pendId = res.id;
            const frag = res.queryLimpia;
            asistirConIaFraseAmbigua(frag, catalogIndex)
              .then((sugeridos) => {
                if (!sugeridos || sugeridos.length === 0) return;
                setPendientesResolver((prev) =>
                  prev.map((p) =>
                    p.id === pendId && p.candidatos.length === 0
                      ? { ...p, motivo: 'multiples', candidatos: sugeridos }
                      : p
                  )
                );
              })
              .catch(() => {});
          }
        }
      }

      if (nuevosPendientes.length > 0) {
        setPendientesResolver((prev) => [...nuevosPendientes, ...prev]);
        vibrate(25);
      } else if (interpretados.length > 0) {
        vibrate(12);
      }
    },
    [catalogIndex, agregarAlCarrito, vibrate]
  );

  // Procesar los segmentos emitidos por el evento 'result' de Web Speech API en App.tsx
  useEffect(() => {
    if (!open || !ultimoLoteVoz) return;
    if (ultimoLoteVoz.id === ultimoLoteProcesadoIdRef.current) return;
    ultimoLoteProcesadoIdRef.current = ultimoLoteVoz.id;
    const interpretados = interpretarSegmentosLocal(ultimoLoteVoz.segmentos, catalogIndex);
    aplicarResultadosInterpretados(interpretados, ultimoLoteVoz.fraseCompleta);
  }, [open, ultimoLoteVoz, catalogIndex, aplicarResultadosInterpretados]);

  const handleSeleccionarCliente = (cliente: ClienteCalculado) => {
    vibrate(15);
    onClienteChange(String(cliente.id));
    onFaseChange('despachando');
  };

  const handleResolverConProducto = (pendiente: InterpretacionPendienteItem, producto: ErpProducto) => {
    vibrate(12);
    const usarPorMonto =
      pendiente.montoDictado !== null &&
      pendiente.montoDictado > 0 &&
      Math.abs(Number(producto.precio || 0) - pendiente.montoDictado) > 0.01;

    if (usarPorMonto && pendiente.montoDictado !== null) {
      agregarAlCarrito({
        productoId: producto.id,
        nombre: producto.nombre,
        cantidad: 1,
        precioUnitario: pendiente.montoDictado,
        origen: 'catalogo',
        esPorMonto: true,
        textoOriginal: pendiente.textoOriginal,
      });
    } else {
      agregarAlCarrito({
        productoId: producto.id,
        nombre: producto.nombre,
        cantidad: pendiente.cantidadSugerida || 1,
        precioUnitario: Number(producto.precio || pendiente.precioSugerido || 0),
        origen: 'catalogo',
        esPorMonto: false,
        textoOriginal: pendiente.textoOriginal,
      });
    }
    setPendientesResolver((prev) => prev.filter((p) => p.id !== pendiente.id));
    setAlertaPendientes(false);
  };

  const handleResolverMontoDirecto = (pendiente: InterpretacionPendienteItem, montoValor: number) => {
    if (!Number.isFinite(montoValor) || montoValor <= 0) {
      showToast('Monto requerido', 'Ingresa un monto válido en RD$', 'warning');
      return;
    }
    vibrate(12);
    agregarAlCarrito({
      nombre: capitalizeLabel(pendiente.queryLimpia || pendiente.textoOriginal),
      cantidad: 1,
      precioUnitario: montoValor,
      origen: 'monto_directo',
      esPorMonto: true,
      textoOriginal: pendiente.textoOriginal,
    });
    setPendientesResolver((prev) => prev.filter((p) => p.id !== pendiente.id));
    setAlertaPendientes(false);
  };

  const handleDescartarPendiente = (id: string) => {
    vibrate(8);
    setPendientesResolver((prev) => prev.filter((p) => p.id !== id));
    setAlertaPendientes(false);
  };

  const handleEnviarTextoManual = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const val = textoManual.trim();
    if (!val) return;
    const interpretados = interpretarFraseLocal(val, catalogIndex);
    aplicarResultadosInterpretados(interpretados, val);
    setTextoManual('');
    manualInputRef.current?.focus();
  };

  const handleAjustarCantidad = (idLinea: string, delta: number) => {
    vibrate(8);
    setCarritoFlash((prev) =>
      prev
        .map((item) => {
          if (item.idLinea !== idLinea) return item;
          const nextQty = Math.round((item.cantidad + delta) * 100) / 100;
          if (nextQty <= 0) return null;
          return {
            ...item,
            cantidad: nextQty,
            subtotal: Math.round(nextQty * item.precioUnitario * 100) / 100,
          };
        })
        .filter(Boolean) as CarritoFlashItem[]
    );
  };

  const handleGuardarPrecioEditado = (idLinea: string) => {
    const val = parseFloat(precioEditTemp);
    if (!Number.isFinite(val) || val <= 0) {
      setEditandoPrecioId(null);
      return;
    }
    setCarritoFlash((prev) =>
      prev.map((item) =>
        item.idLinea === idLinea
          ? {
              ...item,
              precioUnitario: val,
              subtotal: Math.round(item.cantidad * val * 100) / 100,
            }
          : item
      )
    );
    setEditandoPrecioId(null);
  };

  const handleQuitarLinea = (idLinea: string) => {
    vibrate(8);
    setCarritoFlash((prev) => prev.filter((item) => item.idLinea !== idLinea));
  };

  // Botón "Seguir despachando": mantiene carrito y reactiva/mantiene escucha continua
  const handleSeguirDespachando = () => {
    vibrate(15);
    setUltimoDictado('');
    setAlertaPendientes(false);
    onReiniciarEscucha();
    if (estadoMicrofono === 'no_disponible' || estadoMicrofono === 'error_permiso') {
      setMostrarEntradaManual(true);
      setTimeout(() => manualInputRef.current?.focus(), 60);
    }
    showToast('Listo para seguir despachando', 'Dicta o escribe los siguientes productos.', 'info');
  };

  const totalFiado = useMemo(
    () => Math.round(carritoFlash.reduce((acc, item) => acc + item.subtotal, 0) * 100) / 100,
    [carritoFlash]
  );

  const totalArticulos = useMemo(
    () => carritoFlash.reduce((acc, item) => acc + (item.esPorMonto ? 1 : Math.max(1, item.cantidad)), 0),
    [carritoFlash]
  );

  // Botón "Finalizar": valida pendientes y registra el fiado completo
  const handleFinalizarFiado = async () => {
    if (!clienteSeleccionado) {
      onFaseChange('seleccion_cliente');
      return;
    }

    if (pendientesResolver.length > 0) {
      vibrate(25);
      setAlertaPendientes(true);
      pendingSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      showToast(
        'Faltan productos por confirmar',
        `Confirma o descarta ${pendientesResolver.length} pendiente(s) antes de finalizar.`,
        'warning'
      );
      return;
    }

    if (carritoFlash.length === 0 || totalFiado <= 0) {
      showToast('Pedido vacío', 'Dicta o agrega al menos un producto para registrar el fiado.', 'warning');
      return;
    }

    const idA =
      Number(autorizadoId) ||
      autorizados.find((a) => (a.parentesco || '').toLowerCase() === 'titular')?.id ||
      autorizados[0]?.id ||
      0;

    if (!idA) {
      showToast('Falta quien retira', 'Selecciona quién vino a retirar el pedido.', 'warning');
      return;
    }

    onFaseChange('confirmando_guardado');
    vibrate(20);

    const observaciones = carritoFlash
      .slice()
      .reverse()
      .map((item) => {
        if (item.esPorMonto) {
          return `${item.nombre} (RD$ ${item.subtotal.toFixed(2)})`;
        }
        return item.cantidad !== 1
          ? `${item.nombre} x${item.cantidad} (RD$ ${item.subtotal.toFixed(2)})`
          : `${item.nombre} (RD$ ${item.subtotal.toFixed(2)})`;
      })
      .join(', ');

    const itemsCompra: ItemReciboPOS[] = carritoFlash
      .slice()
      .reverse()
      .map((item) => ({
        producto_id: item.productoId,
        nombre: item.esPorMonto ? `${item.nombre} (Por monto)` : item.nombre,
        cantidad: item.cantidad,
        precio_unitario: item.precioUnitario,
      }));

    try {
      const res = await onRegistrarFiadoFlash({
        clienteId: clienteSeleccionado.id,
        autorizadoId: idA,
        monto: totalFiado,
        observaciones,
        itemsCompra,
      });

      if (res.success) {
        setCarritoFlash([]);
        setPendientesResolver([]);
        setUltimoDictado('');
        onClose();
      } else {
        onFaseChange('despachando');
      }
    } catch {
      onFaseChange('despachando');
    }
  };

  const clientesFiltrados = useMemo(() => {
    const q = busquedaCliente.trim().toLowerCase();
    if (!q) return clientes.slice(0, 40);
    return clientes
      .filter(
        (c) =>
          c.nombre.toLowerCase().includes(q) ||
          (c.apodo || '').toLowerCase().includes(q) ||
          (c.telefono || '').includes(q)
      )
      .slice(0, 40);
  }, [clientes, busquedaCliente]);

  const autorizadoActual = useMemo(
    () => autorizados.find((a) => String(a.id) === String(autorizadoId)) || autorizados[0] || null,
    [autorizados, autorizadoId]
  );

  if (!open) return null;

  const saldoActual = clienteSeleccionado?.saldo || 0;
  const disponible = clienteSeleccionado?.disponible;
  const disponibleNum = typeof disponible === 'number' && Number.isFinite(disponible) ? disponible : null;
  const excedeDisponible = disponibleNum !== null && totalFiado > disponibleNum;

  return (
    <div
      className="fixed inset-0 z-[45] flex h-[100dvh] w-full flex-col bg-slate-50 text-slate-900"
      role="dialog"
      aria-modal="true"
      aria-label="Ventas Flash por Voz"
    >
      {/* CABECERA COMPACTA FIJA */}
      <header className="shrink-0 border-b border-slate-200 bg-white px-3.5 py-2 pt-[calc(0.5rem+env(safe-area-inset-top))] shadow-2xs md:px-6">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-xl bg-slate-100 text-slate-700 transition hover:bg-slate-200 active:scale-95"
              aria-label="Cerrar Ventas Flash"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="truncate text-sm font-black text-slate-900 md:text-base">
                  {clienteSeleccionado ? clienteSeleccionado.nombre : 'Ventas Flash por Voz'}
                </h2>
              </div>
              {clienteSeleccionado ? (
                <p className="truncate text-[11px] font-medium text-slate-500 tabular-nums">
                  <span>Retira: {autorizadoActual?.nombre || 'Titular'}</span>
                  <span aria-hidden="true"> · </span>
                  <span>Debe {formatoMoneda(saldoActual)}</span>
                  {disponibleNum !== null && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span className={excedeDisponible ? 'font-bold text-red-600' : 'font-semibold text-emerald-700'}>
                        Disponible {formatoMoneda(disponibleNum)}
                      </span>
                    </>
                  )}
                </p>
              ) : (
                <p className="truncate text-[11px] font-medium text-slate-500">
                  Elige el cliente antes de dictar el pedido
                </p>
              )}
            </div>
          </div>

          {clienteSeleccionado && fase !== 'seleccion_cliente' && (
            <button
              type="button"
              onClick={() => onFaseChange('seleccion_cliente')}
              className="min-h-[44px] shrink-0 cursor-pointer rounded-xl px-3 text-xs font-bold text-blue-600 transition hover:bg-blue-50 active:scale-95 whitespace-nowrap"
            >
              Cambiar cliente
            </button>
          )}
        </div>
      </header>

      {/* FASE 1: SELECTOR OBLIGATORIO DE CLIENTE ANTES DE DICTAR */}
      {fase === 'seleccion_cliente' ? (
        <div className="mx-auto flex w-full max-w-2xl flex-1 min-h-0 flex-col px-4 py-4">
          <div className="mb-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
            <label className="mb-2 block text-xs font-bold text-slate-700">
              1. Selecciona el cliente para comenzar a dictar
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={busquedaCliente}
                onChange={(e) => setBusquedaCliente(e.target.value)}
                placeholder="Buscar por nombre, apodo o teléfono..."
                autoFocus
                className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-10 text-sm font-medium text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-hidden"
              />
              {busquedaCliente && (
                <button
                  type="button"
                  onClick={() => setBusquedaCliente('')}
                  className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200"
                  aria-label="Limpiar búsqueda"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pb-6">
            {clientesFiltrados.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                No se encontraron clientes con “{busquedaCliente}”
              </div>
            ) : (
              clientesFiltrados.map((c) => {
                const disp =
                  typeof c.disponible === 'number' && Number.isFinite(c.disponible)
                    ? c.disponible
                    : null;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleSeleccionarCliente(c)}
                    className="flex min-h-[56px] w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left transition hover:border-blue-400 active:scale-[0.99]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-black text-slate-900">
                        {c.nombre} {c.apodo ? `(${c.apodo})` : ''}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-slate-500 tabular-nums">
                        Debe {formatoMoneda(c.saldo)}
                        {disp !== null && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span className={c.alLimite ? 'font-bold text-red-600' : 'font-semibold text-emerald-700'}>
                              Disponible {formatoMoneda(disp)}
                            </span>
                          </>
                        )}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs font-bold text-blue-600 whitespace-nowrap">
                      Elegir
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      ) : (
        /* FASE 2: DESPACHANDO POR VOZ / TEXTO (Teléfono 1 columna + Tablet 2 columnas) */
        <>
          <div className="mx-auto flex w-full max-w-6xl flex-1 min-h-0 flex-col md:grid md:grid-cols-2 md:gap-5 md:px-6 md:py-4">
            {/* COLUMNA IZQUIERDA: Captura de voz / texto + Tarjetas de resolución rápida */}
            <div className="flex flex-col gap-3 px-3.5 pt-3 md:min-h-0 md:overflow-y-auto md:px-0 md:pt-0">
              {autorizados.length > 1 && (
                <div className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-3.5 py-2">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 shrink-0">
                    <UserCheck className="h-4 w-4 text-blue-600" />
                    Quién retira
                  </span>
                  <select
                    value={autorizadoId}
                    onChange={(e) => onAutorizadoChange(e.target.value)}
                    className="min-h-[38px] max-w-[65%] rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-bold text-slate-900 focus:border-blue-600 focus:outline-hidden"
                  >
                    {autorizados.map((a) => (
                      <option key={a.id} value={String(a.id)}>
                        {a.nombre} ({a.parentesco || 'Autorizado'})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Banda de escucha continua en vivo (alimentada por Web Speech API en App.tsx) */}
              <section
                className={`rounded-2xl border p-3.5 transition-colors ${
                  estadoMicrofono === 'escuchando'
                    ? 'border-blue-300 bg-white shadow-xs'
                    : estadoMicrofono === 'error_permiso'
                      ? 'border-amber-300 bg-amber-50/70'
                      : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <button
                      type="button"
                      onClick={onToggleMicrofono}
                      className={`flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-xl transition active:scale-95 ${
                        estadoMicrofono === 'escuchando'
                          ? 'bg-blue-600 text-white shadow-xs'
                          : estadoMicrofono === 'error_permiso'
                            ? 'bg-amber-600 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                      aria-label={estadoMicrofono === 'escuchando' ? 'Pausar micrófono' : 'Activar micrófono'}
                    >
                      {estadoMicrofono === 'escuchando' ? (
                        <Mic className="h-5 w-5" />
                      ) : estadoMicrofono === 'error_permiso' ? (
                        <AlertTriangle className="h-5 w-5" />
                      ) : (
                        <MicOff className="h-5 w-5" />
                      )}
                    </button>

                    <div className="min-w-0">
                      <p className="text-sm font-black text-slate-900">
                        {estadoMicrofono === 'escuchando'
                          ? 'Escuchando pedido continuo'
                          : estadoMicrofono === 'pausado'
                            ? 'Micrófono en pausa'
                            : estadoMicrofono === 'error_permiso'
                              ? 'Sin permiso de micrófono'
                              : 'Dictado por texto activo'}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {catalogoCargando && catalogo.length === 0
                          ? 'Cargando catálogo...'
                          : `${catalogo.length.toLocaleString('es-DO')} productos listos · Ej: "10 de confle, una doñagallina"`}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setMostrarEntradaManual((v) => !v);
                      setTimeout(() => manualInputRef.current?.focus(), 60);
                    }}
                    className={`flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition whitespace-nowrap ${
                      mostrarEntradaManual
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Keyboard className="h-4 w-4" />
                    <span className="hidden sm:inline">Escribir</span>
                  </button>
                </div>

                {(textoEnVivo || ultimoDictado) && (
                  <div className="mt-2.5 border-t border-slate-100 pt-2 text-xs">
                    {textoEnVivo ? (
                      <p className="italic text-slate-400">“{textoEnVivo}”</p>
                    ) : (
                      <p className="text-slate-600">
                        Último dictado: <span className="font-semibold text-slate-900">“{ultimoDictado}”</span>
                      </p>
                    )}
                  </div>
                )}

                {(mostrarEntradaManual || estadoMicrofono === 'no_disponible' || estadoMicrofono === 'error_permiso') && (
                  <form onSubmit={handleEnviarTextoManual} className="mt-3 flex items-center gap-2">
                    <input
                      ref={manualInputRef}
                      type="text"
                      value={textoManual}
                      onChange={(e) => setTextoManual(e.target.value)}
                      placeholder="Escribe: 10 de confle, un brillante de 45..."
                      className="min-h-[44px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-hidden"
                    />
                    <button
                      type="submit"
                      className="flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-xs font-bold text-white transition hover:bg-blue-700 active:scale-95 whitespace-nowrap"
                    >
                      <Send className="h-4 w-4" />
                      Agregar
                    </button>
                  </form>
                )}
              </section>

              {/* Tarjetas de resolución rápida */}
              {pendientesResolver.length > 0 && (
                <section
                  ref={pendingSectionRef}
                  className={`space-y-2.5 rounded-2xl border p-3.5 ${
                    alertaPendientes
                      ? 'border-amber-500 bg-amber-50'
                      : 'border-amber-200 bg-amber-50/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-black text-amber-900">
                      <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                      <span>Por confirmar · {pendientesResolver.length} pendiente(s)</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPendientesResolver([])}
                      className="min-h-[36px] cursor-pointer px-2 text-xs font-bold text-amber-800 hover:underline whitespace-nowrap"
                    >
                      Descartar todo
                    </button>
                  </div>

                  {pendientesResolver.map((pend) => {
                    const suggestedMonto =
                      pend.montoDictado ??
                      pend.precioSugerido ??
                      (montosDirectosInput[pend.id] ? parseFloat(montosDirectosInput[pend.id]) : null);
                    const inputVal =
                      montosDirectosInput[pend.id] ??
                      (pend.montoDictado ? String(pend.montoDictado) : pend.precioSugerido ? String(pend.precioSugerido) : '');

                    return (
                      <div
                        key={pend.id}
                        className="rounded-xl border border-amber-200 bg-white p-3 shadow-2xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-black text-slate-900">
                              “{pend.textoOriginal}”
                            </p>
                            <p className="text-xs text-slate-500">
                              {pend.candidatos.length > 0
                                ? 'Elige el producto exacto o usa monto directo'
                                : 'No está en el catálogo · Agrégalo por monto directo'}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDescartarPendiente(pend.id)}
                            className="flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                            aria-label="Descartar sugerencia"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>

                        {pend.candidatos.length > 0 && (
                          <div className="mt-2.5 space-y-1.5">
                            {pend.candidatos.map((cand) => (
                              <button
                                key={cand.id}
                                type="button"
                                onClick={() => handleResolverConProducto(pend, cand)}
                                className="flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-left transition hover:border-blue-400 hover:bg-blue-50/50 active:scale-[0.99]"
                              >
                                <span className="min-w-0 truncate text-sm font-bold text-slate-900">
                                  {cand.nombre}
                                </span>
                                <span className="shrink-0 text-sm font-black text-blue-700 tabular-nums whitespace-nowrap">
                                  {pend.montoDictado !== null &&
                                  Math.abs(Number(cand.precio || 0) - pend.montoDictado) > 0.01
                                    ? `RD$ ${pend.montoDictado.toFixed(2)} (Cat. ${formatoMoneda(Number(cand.precio || 0))})`
                                    : formatoMoneda(Number(cand.precio || 0))}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}

                        <div className="mt-2.5 border-t border-slate-100 pt-2.5">
                          {suggestedMonto && suggestedMonto > 0 && pend.candidatos.length > 0 ? (
                            <button
                              type="button"
                              onClick={() => handleResolverMontoDirecto(pend, suggestedMonto)}
                              className="flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-950 transition hover:bg-amber-100 active:scale-[0.99]"
                            >
                              <span className="truncate">
                                Agregar “{capitalizeLabel(pend.queryLimpia)}” como monto directo
                              </span>
                              <span className="shrink-0 font-black tabular-nums whitespace-nowrap">
                                {formatoMoneda(suggestedMonto)}
                              </span>
                            </button>
                          ) : (
                            <div className="space-y-2">
                              <div className="flex flex-wrap gap-1.5">
                                {QUICK_DIRECT_AMOUNTS.map((amt) => (
                                  <button
                                    key={amt}
                                    type="button"
                                    onClick={() => handleResolverMontoDirecto(pend, amt)}
                                    className="min-h-[44px] cursor-pointer rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-800 hover:border-blue-400 hover:bg-blue-50 tabular-nums"
                                  >
                                    RD$ {amt}
                                  </button>
                                ))}
                              </div>
                              <div className="flex items-center gap-2">
                                <input
                                  type="number"
                                  step="0.01"
                                  min="1"
                                  value={inputVal}
                                  onChange={(e) =>
                                    setMontosDirectosInput((prev) => ({
                                      ...prev,
                                      [pend.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Monto RD$"
                                  className="min-h-[44px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-bold text-slate-900 tabular-nums focus:border-blue-600 focus:bg-white focus:outline-hidden"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleResolverMontoDirecto(pend, parseFloat(inputVal))}
                                  className="min-h-[44px] shrink-0 cursor-pointer rounded-xl bg-blue-600 px-4 text-xs font-bold text-white transition hover:bg-blue-700 active:scale-95 whitespace-nowrap"
                                >
                                  Agregar directo
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </section>
              )}
            </div>

            {/* COLUMNA DERECHA: Carrito en vivo del fiado */}
            <div className="flex flex-1 min-h-0 flex-col px-3.5 pb-4 pt-3 md:rounded-2xl md:border md:border-slate-200 md:bg-white md:p-4">
              <div className="mb-2.5 flex items-center justify-between gap-2 shrink-0">
                <h3 className="text-sm font-black text-slate-900">Lista del fiado</h3>
                <span className="text-xs font-semibold text-slate-500 tabular-nums">
                  {totalArticulos} {totalArticulos === 1 ? 'artículo' : 'artículos'} · {formatoMoneda(totalFiado)}
                </span>
              </div>

              {excedeDisponible && (
                <div className="mb-2.5 flex shrink-0 items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-xs font-medium text-amber-900">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <span>
                    El total supera el crédito disponible ({formatoMoneda(disponibleNum || 0)}). Se validará el límite al finalizar.
                  </span>
                </div>
              )}

              <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pb-2">
                {carritoFlash.length === 0 ? (
                  <div className="flex h-full min-h-[160px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white/70 p-6 text-center md:bg-slate-50/70">
                    <Mic className="mb-2 h-6 w-6 text-blue-600" />
                    <p className="text-sm font-bold text-slate-800">Habla seguido para armar el fiado</p>
                    <p className="mt-1 max-w-xs text-xs text-slate-500">
                      Ejemplo: “10 de confle de vainilla, un brillante de 45, una doñagallina”
                    </p>
                  </div>
                ) : (
                  carritoFlash.map((item) => (
                    <div
                      key={item.idLinea}
                      className="rounded-2xl border border-slate-200 bg-white p-3 shadow-2xs"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-bold leading-snug text-slate-900">
                            {item.nombre}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                            {item.esPorMonto
                              ? `Por monto · ${formatoMoneda(item.precioUnitario)}`
                              : `${formatoMoneda(item.precioUnitario)} c/u`}
                            <span aria-hidden="true"> · </span>
                            <span>{item.origen === 'catalogo' ? 'Catálogo' : 'Monto directo'}</span>
                          </p>
                        </div>

                        <span className="shrink-0 text-base font-black text-slate-900 tabular-nums whitespace-nowrap">
                          {formatoMoneda(item.subtotal)}
                        </span>
                      </div>

                      {editandoPrecioId === item.idLinea ? (
                        <div className="mt-2.5 flex items-center gap-2 border-t border-slate-100 pt-2">
                          <input
                            type="number"
                            step="0.01"
                            min="0.01"
                            value={precioEditTemp}
                            onChange={(e) => setPrecioEditTemp(e.target.value)}
                            autoFocus
                            className="min-h-[44px] flex-1 rounded-xl border border-blue-400 bg-slate-50 px-3 text-sm font-bold text-slate-900 tabular-nums focus:outline-hidden"
                          />
                          <button
                            type="button"
                            onClick={() => handleGuardarPrecioEditado(item.idLinea)}
                            className="flex min-h-[44px] cursor-pointer items-center gap-1 rounded-xl bg-blue-600 px-3.5 text-xs font-bold text-white"
                          >
                            <Check className="h-4 w-4" />
                            Listo
                          </button>
                        </div>
                      ) : (
                        <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleAjustarCantidad(item.idLinea, -1)}
                              className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 active:scale-95"
                              aria-label="Restar cantidad"
                            >
                              <Minus className="h-4 w-4" />
                            </button>
                            <span className="min-w-[36px] text-center text-sm font-black text-slate-900 tabular-nums">
                              {item.cantidad}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleAjustarCantidad(item.idLinea, 1)}
                              className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 active:scale-95"
                              aria-label="Sumar cantidad"
                            >
                              <Plus className="h-4 w-4" />
                            </button>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditandoPrecioId(item.idLinea);
                                setPrecioEditTemp(String(item.precioUnitario));
                              }}
                              className="flex min-h-[44px] cursor-pointer items-center gap-1 rounded-xl px-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Precio
                            </button>
                            <button
                              type="button"
                              onClick={() => handleQuitarLinea(item.idLinea)}
                              className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl text-red-600 hover:bg-red-50"
                              aria-label="Quitar artículo"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>

              {/* Pie fijo en Tablet (768px - 1279px) */}
              <div className="hidden md:flex md:flex-col md:gap-3 md:border-t md:border-slate-200 md:pt-3 md:shrink-0">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-bold text-slate-500">
                    Total a fiar · {totalArticulos} {totalArticulos === 1 ? 'artículo' : 'artículos'}
                  </span>
                  <span className="text-2xl font-black text-slate-900 tabular-nums">
                    {formatoMoneda(totalFiado)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={handleSeguirDespachando}
                    disabled={fase === 'confirmando_guardado'}
                    className="min-h-[48px] cursor-pointer rounded-2xl bg-blue-600 px-4 text-sm font-bold text-white shadow-xs transition hover:bg-blue-700 active:scale-[0.99] disabled:opacity-50 whitespace-nowrap"
                  >
                    Seguir despachando
                  </button>
                  <button
                    type="button"
                    onClick={handleFinalizarFiado}
                    disabled={fase === 'confirmando_guardado' || carritoFlash.length === 0}
                    className="min-h-[48px] cursor-pointer rounded-2xl bg-emerald-600 px-4 text-sm font-bold text-white shadow-xs transition hover:bg-emerald-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
                  >
                    {fase === 'confirmando_guardado' ? 'Guardando...' : 'Finalizar'}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* BARRA INFERIOR FIJA DEL PULGAR PARA TELÉFONOS (< 768px) */}
          <footer className="shrink-0 border-t border-slate-200 bg-white px-3.5 pb-[calc(0.6rem+env(safe-area-inset-bottom))] pt-2 shadow-[0_-4px_16px_rgba(15,23,42,0.06)] md:hidden">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-slate-500 tabular-nums">
                  Total a fiar · {totalArticulos} {totalArticulos === 1 ? 'artículo' : 'artículos'}
                </p>
                <p className="text-lg font-black leading-tight text-slate-900 tabular-nums">
                  {formatoMoneda(totalFiado)}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={onToggleMicrofono}
                  className={`flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition whitespace-nowrap ${
                    estadoMicrofono === 'escuchando'
                      ? 'border border-blue-200 bg-blue-50 text-blue-700'
                      : 'border border-slate-200 bg-slate-100 text-slate-700'
                  }`}
                >
                  {estadoMicrofono === 'escuchando' ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  <span>{estadoMicrofono === 'escuchando' ? 'Pausar' : 'Escuchar'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMostrarEntradaManual((v) => !v);
                    setTimeout(() => manualInputRef.current?.focus(), 60);
                  }}
                  className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-700"
                  aria-label="Escribir dictado manualmente"
                >
                  <Keyboard className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleSeguirDespachando}
                disabled={fase === 'confirmando_guardado'}
                className="min-h-[48px] cursor-pointer rounded-2xl bg-blue-600 px-3 text-sm font-bold text-white shadow-xs transition hover:bg-blue-700 active:scale-[0.98] disabled:opacity-50 whitespace-nowrap"
              >
                Seguir despachando
              </button>
              <button
                type="button"
                onClick={handleFinalizarFiado}
                disabled={fase === 'confirmando_guardado' || carritoFlash.length === 0}
                className="min-h-[48px] cursor-pointer rounded-2xl bg-emerald-600 px-3 text-sm font-bold text-white shadow-xs transition hover:bg-emerald-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
              >
                {fase === 'confirmando_guardado' ? 'Guardando...' : 'Finalizar'}
              </button>
            </div>
          </footer>
        </>
      )}
    </div>
  );
};
