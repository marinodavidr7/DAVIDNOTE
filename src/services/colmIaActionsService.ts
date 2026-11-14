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
  estado: 'desambiguar' | 'confirmar';
  tipo: TipoComandoIa;
  nombreBuscado: string;
  montos?: number[];
  monto?: number;
  tipoMov?: string;
  esUltimo?: boolean;
  candidatos: CandidatoCliente[];
  clienteSeleccionado?: CandidatoCliente;
  movimientoAEliminar?: Movimiento;
}

export interface ResultadoEjecucionIa {
  exito: boolean;
  mensaje: string;
  accionPendiente?: AccionPendienteIa | null;
  requiereDesambiguacion?: boolean;
}

const normalizar = (str: string): string => {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
};

export class ColmIaActionsService {
  /**
   * Detecta si un mensaje del usuario es un comando conversacional para:
   * 1. Registrar fiados (uno o múltiples montos: "Ponle 65 y 25 a Anairis")
   * 2. Registrar abonos ("Abona 200 a Anairis")
   * 3. Eliminar / anular movimientos ("Elimina el fiado de 65 de Anairis")
   */
  public parsearComandoAccion(texto: string): ComandoIaDetectado | null {
    const t = texto.trim();
    if (!t) return null;

    // 1. ELIMINAR / BORRAR / ANULAR / QUITAR
    const patronEliminar =
      /^(?:elimina(?:r)?|borra(?:r)?|anula(?:r)?|quita(?:r)?)\s+(?:el\s+)?(?:(ultimo|último)\s+)?(fiado|abono|movimiento)(?:\s+(?:de\s+)?(?:rd\$?|\$)?\s*(\d+(?:[.,]\d+)?))?\s*(?:de|a|para|al cliente)?\s*([a-záéíóúñ\s]+)?$/i;
    const mEliminar = t.match(patronEliminar);
    if (mEliminar) {
      const tipo = mEliminar[2].toLowerCase();
      const esUltimo = !!mEliminar[1] || (!mEliminar[3] && !mEliminar[4]);
      const monto = mEliminar[3] ? parseFloat(mEliminar[3].replace(',', '.')) : undefined;
      const nombre = (mEliminar[4] || '').trim();
      return {
        accion: 'eliminar',
        tipoMov: tipo,
        esUltimo,
        monto,
        nombre: nombre || 'último',
      };
    }

    // 2. ABONO
    const patronAbono =
      /^(?:abona(?:r)?|ponle\s+un\s+abono\s+de|registra(?:r)?\s+(?:un\s+)?abono\s+de)\s+(?:rd\$?|\$)?\s*(\d+(?:[.,]\d+)?)\s*(?:a|para|al cliente)\s+([a-záéíóúñ\s]+)$/i;
    const mAbono = t.match(patronAbono);
    if (mAbono) {
      return {
        accion: 'abono',
        monto: parseFloat(mAbono[1].replace(',', '.')),
        nombre: mAbono[2].trim(),
      };
    }

    // 3. FIADOS (patrones con montos múltiples o sencillos)
    // Patrón A: "Ponle 65 y 25 a Anairis" / "Fíale 100 a Pedro" / "Anota 50 y 20 a María"
    const patronFiadoA =
      /^(?:ponle|pon(?:er)?|f[ií]ale|anota(?:r)?|c[aá]rgale|agr[eé]gale|registra(?:r)?|apunta)(?:\s+un\s+fiado\s+de|\s+fiados?\s+de)?\s+(.+?)\s+(?:a|para|al cliente)\s+([a-záéíóúñ\s]+)$/i;
    const mFiadoA = t.match(patronFiadoA);
    if (mFiadoA) {
      const parteMontos = mFiadoA[1];
      const nombre = mFiadoA[2].trim();
      const numeros = (parteMontos.match(/\b\d+(?:[.,]\d+)?\b/g) || []).map((n) =>
        parseFloat(n.replace(',', '.'))
      );
      if (numeros.length > 0 && nombre.length >= 2) {
        return { accion: 'fiado', montos: numeros, nombre };
      }
    }

    // Patrón B: "Ponle a Anairis 65 y 25" / "Fíale a Carlos 150"
    const patronFiadoB =
      /^(?:ponle|f[ií]ale|anota(?:r)?|c[aá]rgale)\s+(?:a|para)\s+([a-záéíóúñ\s]+?)\s+(?:los\s+fiados\s+de\s+|fiados?\s+de\s+|un\s+fiado\s+de\s+)?(\d+.*)$/i;
    const mFiadoB = t.match(patronFiadoB);
    if (mFiadoB) {
      const nombre = mFiadoB[1].trim();
      const parteMontos = mFiadoB[2];
      const numeros = (parteMontos.match(/\b\d+(?:[.,]\d+)?\b/g) || []).map((n) =>
        parseFloat(n.replace(',', '.'))
      );
      if (numeros.length > 0 && nombre.length >= 2) {
        return { accion: 'fiado', montos: numeros, nombre };
      }
    }

    // Patrón C: "A Anairis ponle 65 y 25"
    const patronFiadoC =
      /^(?:a|para)\s+([a-záéíóúñ\s]+?)\s+(?:ponle|f[ií]ale|anota(?:r)?|c[aá]rgale)\s+(\d+.*)$/i;
    const mFiadoC = t.match(patronFiadoC);
    if (mFiadoC) {
      const nombre = mFiadoC[1].trim();
      const parteMontos = mFiadoC[2];
      const numeros = (parteMontos.match(/\b\d+(?:[.,]\d+)?\b/g) || []).map((n) =>
        parseFloat(n.replace(',', '.'))
      );
      if (numeros.length > 0 && nombre.length >= 2) {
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
    const normTarget = normalizar(nombreBuscado);
    if (!normTarget) return [];

    const origen = clientesActuales.length > 0 ? clientesActuales : store.getClientesRaw();

    const mapaUnicos = new Map<number, CandidatoCliente>();

    for (const c of origen) {
      const nom = normalizar(c.nombre);
      const apo = c.apodo ? normalizar(c.apodo) : '';

      // Coincidencia exacta o parcial
      if (nom.includes(normTarget) || apo.includes(normTarget) || normTarget.includes(nom)) {
        if (!mapaUnicos.has(c.id)) {
          mapaUnicos.set(c.id, {
            id: c.id,
            nombre: c.nombre,
            apodo: c.apodo,
            telefono: c.telefono,
            saldo: Number(c.saldo || 0),
            limite: Number(c.limite || 0),
          });
        }
      }
    }

    return Array.from(mapaUnicos.values());
  }

  /**
   * Resuelve la elección del usuario cuando se le preguntó cuál de los clientes con el mismo nombre desea.
   * Ej: "a la 1", "la primera", "Gómez", "2", "cancelar".
   */
  public resolverEleccion(
    textoUsuario: string,
    candidatos: CandidatoCliente[]
  ): CandidatoCliente | 'cancelar' | null {
    const t = normalizar(textoUsuario.trim());

    if (
      t === 'cancelar' ||
      t === 'cancela' ||
      t === 'ninguna' ||
      t === 'ninguno' ||
      t === 'no' ||
      t === 'dejalo' ||
      t === 'olvidalo'
    ) {
      return 'cancelar';
    }

    // Detección por número (ej: "1", "la 1", "a la 1", "2", "el 2")
    const matchNum = t.match(/\b([1-9])\b/);
    if (matchNum) {
      const idx = parseInt(matchNum[1], 10) - 1;
      if (idx >= 0 && idx < candidatos.length) {
        return candidatos[idx];
      }
    }

    // Ordinales
    if (t.includes('primera') || t.includes('primero')) return candidatos[0];
    if (t.includes('segunda') || t.includes('segundo')) {
      if (candidatos.length > 1) return candidatos[1];
    }
    if (t.includes('tercera') || t.includes('tercero')) {
      if (candidatos.length > 2) return candidatos[2];
    }

    // Coincidencia por apellido o parte de nombre
    for (const c of candidatos) {
      const partes = normalizar(c.nombre).split(' ').filter((p) => p.length >= 3);
      const partesApo = c.apodo ? normalizar(c.apodo).split(' ').filter((p) => p.length >= 3) : [];
      if ([...partes, ...partesApo].some((p) => t.includes(p))) {
        return c;
      }
    }

    return null;
  }

  /**
   * Determina si la respuesta del usuario confirma o cancela una acción crítica
   * ante la pregunta "¿Estás seguro?".
   */
  public esConfirmacion(texto: string): boolean | 'cancelar' | null {
    const t = normalizar(texto.trim());
    if (
      t === 'si' ||
      t === 'sí' ||
      t === 'seguro' ||
      t === 'dale' ||
      t === 'procede' ||
      t === 'hazlo' ||
      t === 'confirmo' ||
      t === 'confirmar' ||
      t === 'aplica' ||
      t === 'aplicalo' ||
      t === 'adelante' ||
      t === 'ok' ||
      t === 'de acuerdo' ||
      t === 'claro' ||
      t === 'si estoy seguro' ||
      t === 'si seguro' ||
      t === 'ponselo' ||
      t === 'ponsélo' ||
      t === 'si ponselo' ||
      t === 'si, ponselo'
    ) {
      return true;
    }
    if (
      t === 'no' ||
      t === 'cancelar' ||
      t === 'cancela' ||
      t === 'dejalo' ||
      t === 'olvidalo' ||
      t === 'no lo hagas' ||
      t === 'no aplicar' ||
      t === 'no gracias'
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

      const horaFormato = ahora.toLocaleDateString('es-DO', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });

      if (res.success) {
        lineasResultados.push(
          `• **Fiado RD$ ${monto.toLocaleString('es-DO', { minimumFractionDigits: 2 })}** — ${horaFormato}`
        );
      } else if (res.limiteSuperado) {
        limiteAlcanzado = true;
        lineasResultados.push(
          `⚠️ **RD$ ${monto.toFixed(2)} rebotó:** Supera el límite de crédito (Límite: RD$ ${res.limite?.toFixed(2)}, Disponible: RD$ ${res.disponible?.toFixed(2)}).`
        );
      } else {
        lineasResultados.push(`❌ **RD$ ${monto.toFixed(2)} no se pudo registrar:** ${res.message || 'Error desconocido'}`);
      }
    }

    // Notificar actualización al ecosistema de la app
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('colmado_store_updated'));
    }

    // Obtener balance actualizado
    const clienteActualizado = store.getClientesRaw().find((c) => c.id === cliente.id);
    const balanceFinal = clienteActualizado
      ? Number(clienteActualizado.saldo || 0)
      : cliente.saldo + montos.reduce((a, b) => a + b, 0);

    const encabezado = limiteAlcanzado
      ? `Se procesaron los fiados para **${cliente.nombre}**:`
      : `✅ Se registraron con éxito los fiados para **${cliente.nombre}**:`;

    const mensajeFinal = `${encabezado}\n\n${lineasResultados.join('\n')}\n\n**Nuevo balance pendiente:** RD$ ${balanceFinal.toLocaleString('es-DO', { minimumFractionDigits: 2 })}.`;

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

    const horaFormato = ahora.toLocaleDateString('es-DO', {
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
      mensaje: `✅ Se aplicó el abono para **${cliente.nombre}**:\n\n• **Abono de RD$ ${monto.toLocaleString('es-DO', { minimumFractionDigits: 2 })}** — ${horaFormato}\n\n**Nuevo balance pendiente:** RD$ ${balanceFinal.toLocaleString('es-DO', { minimumFractionDigits: 2 })}.`,
    };
  }

  /**
   * Elimina un movimiento registrado (anular fiado o abono).
   */
  public async ejecutarEliminarMovimiento(
    cliente: CandidatoCliente,
    tipoMov?: string,
    monto?: number,
    esUltimo = false
  ): Promise<ResultadoEjecucionIa> {
    const movs = store.getHistorialAdmin().filter((m) => Number(m.idCliente) === Number(cliente.id));

    if (movs.length === 0) {
      return {
        exito: false,
        mensaje: `No se encontraron movimientos registrados en la cuenta de **${cliente.nombre}**.`,
      };
    }

    let movAEliminar: Movimiento | undefined;

    if (esUltimo || (!monto && !tipoMov)) {
      movAEliminar = movs[0];
    } else if (monto) {
      movAEliminar = movs.find((m) => {
        const coincideMonto = Math.abs(Number(m.monto || 0) - monto) < 0.01;
        const coincideTipo = !tipoMov || m.tipo.toLowerCase().includes(tipoMov.toLowerCase());
        return coincideMonto && coincideTipo;
      });
    } else if (tipoMov) {
      movAEliminar = movs.find((m) => m.tipo.toLowerCase().includes(tipoMov.toLowerCase()));
    }

    if (!movAEliminar) {
      const detalle = monto ? `de RD$ ${monto.toFixed(2)}` : '';
      return {
        exito: false,
        mensaje: `No se encontró ningún ${tipoMov || 'movimiento'} ${detalle} registrado para **${cliente.nombre}**.`,
      };
    }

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
      mensaje: `🗑️ Se anuló y eliminó el movimiento de **${cliente.nombre}**:\n\n• **${movAEliminar.tipo} eliminado:** RD$ ${Number(movAEliminar.monto).toLocaleString('es-DO', { minimumFractionDigits: 2 })} (Fecha original: ${fechaMov})\n\n**Nuevo balance pendiente:** RD$ ${balanceFinal.toLocaleString('es-DO', { minimumFractionDigits: 2 })}.`,
    };
  }
}

export const colmIaActionsService = new ColmIaActionsService();
