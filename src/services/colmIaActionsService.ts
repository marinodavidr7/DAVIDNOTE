import { store } from './storeService';
import { ClienteCalculado, Cliente, Movimiento } from '../types';

export interface CandidatoCliente {
  id: number;
  nombre: string;
  apodo?: string;
  telefono?: string;
  saldo: number;
  limite?: number;
}

export type TipoComandoIa = 'fiado' | 'abono' | 'eliminar';

export interface ComandoIaDetectado {
  accion: TipoComandoIa;
  nombre: string;
  montos?: number[];
  monto?: number;
  tipoMov?: string; // 'fiado' | 'abono' | 'movimiento'
  esUltimo?: boolean;
}

export interface AccionPendienteIa {
  estado: 'desambiguar' | 'confirmar' | 'elegir_movimiento';
  tipo: TipoComandoIa;
  nombreBuscado: string;
  montos?: number[];
  monto?: number;
  tipoMov?: string;
  esUltimo?: boolean;
  candidatos: CandidatoCliente[];
  clienteSeleccionado?: CandidatoCliente;
  movimientoAEliminar?: Movimiento;
  movimientosCandidatos?: Movimiento[];
}

export interface ResultadoEjecucionIa {
  exito: boolean;
  mensaje: string;
  accionPendiente?: AccionPendienteIa | null;
  requiereDesambiguacion?: boolean;
}

const normalizar = (str: string): string => {
  return (str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
};

const limpiarTextoComando = (raw: string): string => {
  let t = normalizar(raw);
  // Quitar signos finales y muletillas de cortesía al principio o al final
  t = t.replace(/[!?.¡¿]+$/g, '').trim();
  t = t.replace(
    /^(?:oye|mira|colm|colm ia|por favor|favor|puedes|quiero que|necesito que|dime|hazme el favor de|me puedes|haz|podrias|porfa)\s+/i,
    ''
  );
  t = t.replace(/^(?:le\s+)?(?:puedes\s+|quiero que\s+)?/i, '');
  t = t.replace(/\s+(?:por favor|porfa|gracias|ahora|ahorita|hoy)$/i, '');
  return t.trim();
};

const limpiarNombreCliente = (raw: string): string => {
  return (raw || '')
    .replace(/^(?:la\s+cuenta\s+de|la\s+ficha\s+de|al\s+cliente|la\s+clienta|el\s+cliente|cliente|clienta)\s+/i, '')
    .replace(/\s+(?:por favor|porfa|gracias|ahora|ahorita|hoy|pesos|rd\$?|\$)$/i, '')
    .replace(/[!?.¡¿,]+$/g, '')
    .trim();
};

const extraerMontosPositivos = (texto: string): number[] => {
  const matches = texto.match(/\b\d+(?:[.,]\d+)?\b/g) || [];
  return matches
    .map((n) => parseFloat(n.replace(',', '.')))
    .filter((n) => Number.isFinite(n) && n > 0);
};

export class ColmIaActionsService {
  /**
   * Detecta si un mensaje del usuario es un comando conversacional natural para:
   * 1. Registrar fiados (uno o múltiples montos: "Ponle 65 y 25 a Anairis")
   * 2. Registrar abonos ("Abona 200 a Anairis", "Anairis pagó 200")
   * 3. Eliminar / anular movimientos ("Elimina el fiado de 65 de Anairis", "Bórrale 25 a Anairis")
   */
  public parsearComandoAccion(texto: string): ComandoIaDetectado | null {
    const t = limpiarTextoComando(texto);
    if (!t) return null;

    // 1. ELIMINAR / BORRAR / ANULAR / QUITAR
    // Soporta:
    // - "elimina el fiado de 65 de anairis" / "eliminale el fiado de 65 a anairis"
    // - "borra el ultimo fiado de anairis" / "borrale 25 a anairis"
    // - "quita el abono de 200 de pedro" / "elimina a anairis el fiado de 65"
    const patronEliminar1 =
      /^(?:elimina(?:le|r)?|borra(?:le|r)?|anula(?:le|r)?|quita(?:le|r)?|saca(?:le|r)?)\s+(?:el\s+|un\s+)?(?:(ultimo)\s+)?(fiado|abono|movimiento|pago)(?:\s+(?:de\s+)?(?:rd\$?|\$)?\s*(\d+(?:[.,]\d+)?)\s*(?:pesos?)?)?(?:\s+(?:de|a|para)\s+([a-z0-9\s.'-]+))?$/i;
    const mEl1 = t.match(patronEliminar1);
    if (mEl1) {
      const tipo = mEl1[2] === 'pago' ? 'abono' : mEl1[2].toLowerCase();
      const monto = mEl1[3] ? parseFloat(mEl1[3].replace(',', '.')) : undefined;
      const nombre = limpiarNombreCliente(mEl1[4] || '');
      const esUltimo = !!mEl1[1] || (!monto && !nombre);
      if (nombre.length >= 2) {
        return { accion: 'eliminar', tipoMov: tipo, esUltimo, monto, nombre };
      }
    }

    // "elimina el fiado de anairis de 65"
    const patronEliminar2 =
      /^(?:elimina(?:le|r)?|borra(?:le|r)?|anula(?:le|r)?|quita(?:le|r)?)\s+(?:el\s+)?(?:(ultimo)\s+)?(fiado|abono|movimiento|pago)\s+(?:de|a)\s+([a-z0-9\s.'-]+?)\s+(?:de\s+)?(?:rd\$?|\$)?\s*(\d+(?:[.,]\d+)?)\s*(?:pesos?)?$/i;
    const mEl2 = t.match(patronEliminar2);
    if (mEl2) {
      const tipo = mEl2[2] === 'pago' ? 'abono' : mEl2[2].toLowerCase();
      const nombre = limpiarNombreCliente(mEl2[3]);
      const monto = parseFloat(mEl2[4].replace(',', '.'));
      if (nombre.length >= 2) {
        return { accion: 'eliminar', tipoMov: tipo, esUltimo: !!mEl2[1], monto, nombre };
      }
    }

    // "borrale 25 a anairis" / "quitale 65 a anairis"
    const patronEliminar3 =
      /^(?:elimina(?:le|r)?|borra(?:le|r)?|anula(?:le|r)?|quita(?:le|r)?)\s+(?:rd\$?|\$)?\s*(\d+(?:[.,]\d+)?)\s*(?:pesos?)?\s+(?:a|de|para)\s+([a-z0-9\s.'-]+)$/i;
    const mEl3 = t.match(patronEliminar3);
    if (mEl3) {
      const monto = parseFloat(mEl3[1].replace(',', '.'));
      const nombre = limpiarNombreCliente(mEl3[2]);
      if (nombre.length >= 2) {
        return { accion: 'eliminar', tipoMov: 'movimiento', esUltimo: false, monto, nombre };
      }
    }

    // 2. ABONO
    // Soporta:
    // - "abona 200 a anairis" / "abonale 200 a anairis" / "cobra 200 a anairis"
    // - "ponle un abono de 200 a anairis" / "registra un pago de 200 para anairis"
    // - "anairis abono 200" / "anairis pago 200"
    const patronAbono1 =
      /^(?:abona(?:le|r)?|cobra(?:le|r)?|pon(?:le)?\s+(?:un\s+)?(?:abono|pago)\s+de|registra(?:le|r)?\s+(?:un\s+)?(?:abono|pago)\s+de|anota(?:le|r)?\s+(?:un\s+)?(?:abono|pago)\s+de|ingresa(?:r)?\s+(?:un\s+)?(?:abono|pago)\s+de)\s+(?:rd\$?|\$)?\s*(\d+(?:[.,]\d+)?)\s*(?:pesos?)?\s*(?:a|para|de)\s+([a-z0-9\s.'-]+)$/i;
    const mAb1 = t.match(patronAbono1);
    if (mAb1) {
      const nombre = limpiarNombreCliente(mAb1[2]);
      if (nombre.length >= 2) {
        return {
          accion: 'abono',
          monto: parseFloat(mAb1[1].replace(',', '.')),
          nombre,
        };
      }
    }

    const patronAbono2 =
      /^([a-z\s.'-]+?)\s+(?:abono|pago|dio un abono de)\s+(?:rd\$?|\$)?\s*(\d+(?:[.,]\d+)?)\s*(?:pesos?)?$/i;
    const mAb2 = t.match(patronAbono2);
    if (mAb2) {
      const nombre = limpiarNombreCliente(mAb2[1]);
      if (nombre.length >= 2 && !/^(quien|cuanto|cual|hoy|ayer|alguien)/.test(nombre)) {
        return {
          accion: 'abono',
          monto: parseFloat(mAb2[2].replace(',', '.')),
          nombre,
        };
      }
    }

    // 3. FIADOS (uno o múltiples montos)
    // Patrón A: "ponle 65 y 25 a anairis" / "fiale 100 a pedro" / "agregale 65, 25 a anairis"
    const patronFiadoA =
      /^(?:pon(?:le|er)?|fia(?:le|r)?|anota(?:le|r)?|carga(?:le|r)?|agrega(?:le|r)?|suma(?:le|r)?|registra(?:le|r)?|apunta(?:le|r)?|mete(?:le)?|ingresa(?:le|r)?)(?:\s+(?:unos?|dos|tres|varios)?\s*fiados?\s*(?:de)?)?\s+(.+?)\s+(?:a|para)\s+([a-z0-9\s.'-]+)$/i;
    const mFiadoA = t.match(patronFiadoA);
    if (mFiadoA) {
      const parteMontos = mFiadoA[1];
      const nombre = limpiarNombreCliente(mFiadoA[2]);
      const numeros = extraerMontosPositivos(parteMontos);
      if (numeros.length > 0 && nombre.length >= 2 && !parteMontos.includes('abono')) {
        return { accion: 'fiado', montos: numeros, nombre };
      }
    }

    // Patrón B: "ponle a anairis 65 y 25" / "fiale a carlos 150"
    const patronFiadoB =
      /^(?:pon(?:le|er)?|fia(?:le|r)?|anota(?:le|r)?|carga(?:le|r)?|agrega(?:le|r)?|suma(?:le|r)?|registra(?:le|r)?|apunta(?:le|r)?)\s+(?:a|para)\s+([a-z0-9\s.'-]+?)\s+(?:los\s+fiados\s+de\s+|fiados?\s+de\s+|un\s+fiado\s+de\s+)?(\d+.*)$/i;
    const mFiadoB = t.match(patronFiadoB);
    if (mFiadoB) {
      const nombre = limpiarNombreCliente(mFiadoB[1]);
      const numeros = extraerMontosPositivos(mFiadoB[2]);
      if (numeros.length > 0 && nombre.length >= 2) {
        return { accion: 'fiado', montos: numeros, nombre };
      }
    }

    // Patrón C: "a anairis ponle 65 y 25"
    const patronFiadoC =
      /^(?:a|para)\s+([a-z0-9\s.'-]+?)\s+(?:pon(?:le)?|fia(?:le)?|anota(?:le)?|carga(?:le)?|agrega(?:le)?|suma(?:le)?)\s+(\d+.*)$/i;
    const mFiadoC = t.match(patronFiadoC);
    if (mFiadoC) {
      const nombre = limpiarNombreCliente(mFiadoC[1]);
      const numeros = extraerMontosPositivos(mFiadoC[2]);
      if (numeros.length > 0 && nombre.length >= 2) {
        return { accion: 'fiado', montos: numeros, nombre };
      }
    }

    // Patrón D: "anairis fio 65 y 25" / "anairis llevo 65 y 25 fiado"
    const patronFiadoD =
      /^([a-z\s.'-]+?)\s+(?:fio|llevo|cogio|tomo)\s+(\d+.*?)(?:\s+fiado)?$/i;
    const mFiadoD = t.match(patronFiadoD);
    if (mFiadoD) {
      const nombre = limpiarNombreCliente(mFiadoD[1]);
      const numeros = extraerMontosPositivos(mFiadoD[2]);
      if (numeros.length > 0 && nombre.length >= 2 && !/^(quien|cuanto|cual|hoy|ayer)/.test(nombre)) {
        return { accion: 'fiado', montos: numeros, nombre };
      }
    }

    return null;
  }

  /**
   * Busca clientes que coincidan con el nombre o apodo solicitado.
   */
  public buscarCandidatos(
    nombreBuscado: string,
    clientesActuales: (ClienteCalculado | Cliente)[] = []
  ): CandidatoCliente[] {
    const normTarget = normalizar(limpiarNombreCliente(nombreBuscado));
    if (!normTarget) return [];

    const origen = clientesActuales.length > 0 ? clientesActuales : store.getClientesRaw();
    const tokensTarget = normTarget.split(/\s+/).filter((t) => t.length >= 2);
    const coincidencias: Array<{ score: number; item: CandidatoCliente }> = [];
    const vistos = new Set<number>();

    for (const c of origen) {
      if (vistos.has(c.id)) continue;
      const nom = normalizar(c.nombre);
      const apo = c.apodo ? normalizar(c.apodo) : '';

      let score = 0;
      if (nom === normTarget || (apo && apo === normTarget)) {
        score = 100;
      } else if (nom.startsWith(normTarget) || (apo && apo.startsWith(normTarget))) {
        score = 80;
      } else if (nom.includes(normTarget) || (apo && apo.includes(normTarget))) {
        score = 60;
      } else if (
        tokensTarget.length > 1 &&
        tokensTarget.every((tk) => nom.includes(tk) || (apo && apo.includes(tk)))
      ) {
        score = 50;
      } else if (normTarget.length >= 3 && normTarget.includes(nom) && nom.length >= 3) {
        score = 40;
      }

      if (score > 0) {
        vistos.add(c.id);
        coincidencias.push({
          score,
          item: {
            id: c.id,
            nombre: c.nombre,
            apodo: c.apodo,
            telefono: c.telefono,
            saldo: Number(c.saldo || 0),
            limite: Number(c.limite || 0),
          },
        });
      }
    }

    return coincidencias.sort((a, b) => b.score - a.score).map((x) => x.item);
  }

  /**
   * Resuelve la elección del usuario cuando hay varios clientes con el mismo nombre.
   */
  public resolverEleccion(
    textoUsuario: string,
    candidatos: CandidatoCliente[]
  ): CandidatoCliente | 'cancelar' | null {
    const t = normalizar(textoUsuario).replace(/[!?.]+$/g, '').trim();

    if (
      /^(?:cancelar?|ningun[oa]?|no|dejalo|olvidalo|mejor no|salir)$/i.test(t)
    ) {
      return 'cancelar';
    }

    // Dígito directo ("1", "a la 1", "la 2", "el 1", "opcion 2")
    const matchNum = t.match(/\b([1-9])\b/);
    if (matchNum) {
      const idx = parseInt(matchNum[1], 10) - 1;
      if (idx >= 0 && idx < candidatos.length) {
        return candidatos[idx];
      }
    }

    // Ordinales o números escritos
    if (/\b(primera?|uno)\b/.test(t) && candidatos[0]) return candidatos[0];
    if (/\b(segunda?|dos)\b/.test(t) && candidatos[1]) return candidatos[1];
    if (/\b(tercera?|tres)\b/.test(t) && candidatos[2]) return candidatos[2];
    if (/\b(cuarta?|cuatro)\b/.test(t) && candidatos[3]) return candidatos[3];

    // Últimos 4 dígitos del teléfono
    const matchTel = t.match(/\b(\d{4,10})\b/);
    if (matchTel) {
      const porTel = candidatos.find((c) => (c.telefono || '').includes(matchTel[1]));
      if (porTel) return porTel;
    }

    // Coincidencia por apellido, nombre completo o apodo
    let mejorMatch: CandidatoCliente | null = null;
    let mejorPuntos = 0;

    for (const c of candidatos) {
      const nom = normalizar(c.nombre);
      const apo = c.apodo ? normalizar(c.apodo) : '';
      if (t === nom || (apo && t === apo)) return c;

      const partes = nom.split(/\s+/).filter((p) => p.length >= 3);
      const partesApo = apo ? apo.split(/\s+/).filter((p) => p.length >= 3) : [];
      const hits = [...partes, ...partesApo].filter((p) => t.includes(p)).length;
      if (hits > mejorPuntos) {
        mejorPuntos = hits;
        mejorMatch = c;
      }
    }

    return mejorMatch;
  }

  /**
   * Determina si la respuesta del usuario confirma o cancela ante "¿Estás seguro?".
   */
  public esConfirmacion(texto: string): boolean | 'cancelar' | null {
    const t = normalizar(texto).replace(/[!?.¡¿,]+/g, ' ').replace(/\s+/g, ' ').trim();

    if (
      /^(?:si|s[íi]\b.*|seguro|dale|procede|hazlo|confirmo|confirmar|aplica|aplicalo|adelante|ok|okay|de acuerdo|claro|exacto|correcto|ponselo|ponlo|eliminalo|borralo|anulalo|va|yes|por supuesto|estoy seguro)$/.test(
        t
      ) ||
      /^(?:si|dale|claro|ok)\s+(?:estoy seguro|seguro|hazlo|procede|aplicalo|ponselo|eliminalo|borralo|adelante|claro|por favor)/.test(
        t
      )
    ) {
      return true;
    }

    if (
      /^(?:no|nop|nope|cancelar?|dejalo|olvidalo|mejor no|para|detente|no lo hagas|no aplicar|no gracias|no estoy seguro)$/.test(
        t
      ) ||
      /^no\s+(?:lo\s+)?(?:hagas|apliques|pongas|elimines|borres|cancela)/.test(t)
    ) {
      return 'cancelar';
    }

    return null;
  }

  /**
   * Ejecuta el registro de uno o múltiples fiados para el cliente seleccionado.
   */
  public async ejecutarRegistrarFiados(
    cliente: CandidatoCliente,
    montos: number[]
  ): Promise<ResultadoEjecucionIa> {
    const lineasResultados: string[] = [];
    let limiteAlcanzado = false;

    for (const monto of montos) {
      const ahora = new Date();
      const res = await store.registrarFiado(
        cliente.id,
        0,
        monto,
        `Fiado de RD$ ${monto.toFixed(2)} registrado por COLM IA`
      );

      const fechaHoraFormato = ahora.toLocaleDateString('es-DO', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });

      if (res.success) {
        lineasResultados.push(
          `• Fiado de RD$ ${monto.toLocaleString('es-DO', { minimumFractionDigits: 2 })} — ${fechaHoraFormato}`
        );
      } else if (res.limiteSuperado) {
        limiteAlcanzado = true;
        lineasResultados.push(
          `⚠️ RD$ ${monto.toFixed(2)} no pasó: supera el límite de crédito (Límite: RD$ ${res.limite?.toFixed(2)}, Disponible: RD$ ${res.disponible?.toFixed(2)}).`
        );
      } else {
        lineasResultados.push(`❌ RD$ ${monto.toFixed(2)} no se pudo registrar: ${res.message || 'Error desconocido'}`);
      }
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('colmado_store_updated'));
    }

    const clienteActualizado = store.getClientesRaw().find((c) => c.id === cliente.id);
    const balanceFinal = clienteActualizado
      ? Number(clienteActualizado.saldo || 0)
      : cliente.saldo + montos.reduce((a, b) => a + b, 0);

    const encabezado = limiteAlcanzado
      ? `Resultado de los fiados para ${cliente.nombre}:`
      : `Listo, le registré los fiados a ${cliente.nombre}:`;

    const mensajeFinal = `${encabezado}\n\n${lineasResultados.join('\n')}\n\nNuevo balance pendiente: RD$ ${balanceFinal.toLocaleString('es-DO', { minimumFractionDigits: 2 })}.`;

    return {
      exito: true,
      mensaje: mensajeFinal,
    };
  }

  /**
   * Ejecuta el registro de un abono para el cliente seleccionado.
   */
  public async ejecutarRegistrarAbono(
    cliente: CandidatoCliente,
    monto: number
  ): Promise<ResultadoEjecucionIa> {
    const ahora = new Date();
    await store.registrarAbono(
      cliente.id,
      monto,
      `Abono de RD$ ${monto.toFixed(2)} registrado por COLM IA`,
      []
    );

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('colmado_store_updated'));
    }

    const fechaHoraFormato = ahora.toLocaleDateString('es-DO', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    const clienteActualizado = store.getClientesRaw().find((c) => c.id === cliente.id);
    const balanceFinal = clienteActualizado
      ? Number(clienteActualizado.saldo || 0)
      : Math.max(0, cliente.saldo - monto);

    return {
      exito: true,
      mensaje: `Listo, abono aplicado a ${cliente.nombre}:\n\n• Abono de RD$ ${monto.toLocaleString('es-DO', { minimumFractionDigits: 2 })} — ${fechaHoraFormato}\n\nNuevo balance pendiente: RD$ ${balanceFinal.toLocaleString('es-DO', { minimumFractionDigits: 2 })}.`,
    };
  }

  /**
   * Busca movimientos candidatos a eliminar para un cliente.
   */
  public buscarMovimientosParaEliminar(
    clienteId: number,
    tipoMov?: string,
    monto?: number,
    esUltimo = false
  ): Movimiento[] {
    const movs = store
      .getHistorialAdmin()
      .filter((m) => Number(m.idCliente) === Number(clienteId));

    if (movs.length === 0) return [];

    if (esUltimo && !monto) {
      if (tipoMov && tipoMov !== 'movimiento') {
        const filtrado = movs.filter((m) => m.tipo.toLowerCase().includes(tipoMov.toLowerCase()));
        return filtrado.length > 0 ? [filtrado[0]] : [];
      }
      return [movs[0]];
    }

    if (monto) {
      return movs.filter((m) => {
        const coincideMonto = Math.abs(Number(m.monto || 0) - monto) < 0.01;
        const coincideTipo =
          !tipoMov ||
          tipoMov === 'movimiento' ||
          m.tipo.toLowerCase().includes(tipoMov.toLowerCase());
        return coincideMonto && coincideTipo;
      });
    }

    if (tipoMov && tipoMov !== 'movimiento') {
      const filtrado = movs.filter((m) => m.tipo.toLowerCase().includes(tipoMov.toLowerCase()));
      return filtrado.slice(0, 1);
    }

    return [movs[0]];
  }

  /**
   * Elimina un movimiento específico (con auditoría automática cuando no es Super Dev).
   */
  public async ejecutarEliminarMovimientoEspecifico(
    cliente: CandidatoCliente,
    movAEliminar: Movimiento
  ): Promise<ResultadoEjecucionIa> {
    const res = await store.developerEliminarMovimiento(movAEliminar.idMov);
    if (!res.success) {
      return {
        exito: false,
        mensaje: `No se pudo eliminar el movimiento: ${res.message || 'Error en almacén de datos'}.`,
      };
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('colmado_store_updated'));
    }

    const clienteActualizado = store.getClientesRaw().find((c) => c.id === cliente.id);
    const balanceFinal = clienteActualizado ? Number(clienteActualizado.saldo || 0) : 0;
    const fechaMov = new Date(movAEliminar.fechaHora).toLocaleDateString('es-DO', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    return {
      exito: true,
      mensaje: `Listo, se eliminó el movimiento de ${cliente.nombre}:\n\n• ${movAEliminar.tipo} eliminado: RD$ ${Number(movAEliminar.monto).toLocaleString('es-DO', { minimumFractionDigits: 2 })} (Fecha original: ${fechaMov})\n\nNuevo balance pendiente: RD$ ${balanceFinal.toLocaleString('es-DO', { minimumFractionDigits: 2 })}.`,
    };
  }
}

export const colmIaActionsService = new ColmIaActionsService();
