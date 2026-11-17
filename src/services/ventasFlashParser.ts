import type { ErpProducto } from '../components/pos/ProductFormModal';

export interface CatalogIndexedItem {
  producto: ErpProducto;
  normNombre: string;
  normCat: string;
  tokens: string[];
  tokenSet: Set<string>;
  precio: number;
}

export type CatalogSearchIndex = CatalogIndexedItem[];

export interface ParsedSegmentMeta {
  textoOriginal: string;
  queryLimpia: string;
  cantidad: number;
  montoDictado: number | null; // Ej: "10 de confle" -> 10
  precioSugerido: number | null; // Ej: "un brillante de 45" -> 45
  esPorMonto: boolean;
}

export interface InterpretacionAutoItem {
  tipo: 'auto';
  producto: ErpProducto;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
  esPorMonto: boolean;
  textoOriginal: string;
  confianza: number;
}

export interface InterpretacionPendienteItem {
  tipo: 'pendiente';
  id: string;
  textoOriginal: string;
  queryLimpia: string;
  cantidadSugerida: number;
  montoDictado: number | null;
  precioSugerido: number | null;
  motivo: 'multiples' | 'no_encontrado';
  candidatos: ErpProducto[];
}

export type InterpretacionSegmento = InterpretacionAutoItem | InterpretacionPendienteItem;

// Palabras numéricas comunes en español dominicano
const WORD_NUMBERS: Record<string, number> = {
  un: 1,
  uno: 1,
  una: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
  siete: 7,
  ocho: 8,
  nueve: 9,
  diez: 10,
  once: 11,
  doce: 12,
  docena: 12,
  trece: 13,
  catorce: 14,
  quince: 15,
  dieciseis: 16,
  diecisiete: 17,
  dieciocho: 18,
  diecinueve: 19,
  veinte: 20,
  veinticinco: 25,
  treinta: 30,
  treintaicinco: 35,
  cuarenta: 40,
  cuarentaicinco: 45,
  cincuenta: 50,
  sesenta: 60,
  setenta: 70,
  ochenta: 80,
  noventa: 90,
  cien: 100,
  ciento: 100,
  doscientos: 200,
  quinientos: 500,
  mil: 1000,
  medio: 0.5,
  media: 0.5,
};

// Unidades de medida / empaque (para distinguir "2 libras de arroz" de "10 de arroz")
const UNIT_WORDS = new Set([
  'libra',
  'libras',
  'lb',
  'lbs',
  'onza',
  'onzas',
  'oz',
  'kilo',
  'kilos',
  'kg',
  'litro',
  'litros',
  'lt',
  'galon',
  'galones',
  'funda',
  'fundas',
  'paquete',
  'paquetes',
  'caja',
  'cajas',
  'cajita',
  'cajitas',
  'lata',
  'latas',
  'botella',
  'botellas',
  'botellita',
  'botellitas',
  'sobre',
  'sobres',
  'pote',
  'potes',
  'vaso',
  'vasos',
  'tira',
  'tiras',
  'unidad',
  'unidades',
  'docena',
  'docenas',
  'carton',
  'cartones',
  'pedazo',
  'pedazos',
  'rueda',
  'ruedas',
]);

// Diccionario de jerga, fonética de Web Speech y abreviaturas de colmado dominicano
const DOMINICAN_SYNONYMS: Record<string, string[]> = {
  confle: ['corn', 'flakes', 'cornflakes', 'cereal'],
  conflay: ['corn', 'flakes', 'cornflakes', 'cereal'],
  conflex: ['corn', 'flakes', 'cornflakes', 'cereal'],
  cornflakes: ['confle', 'corn', 'flakes'],
  donagallina: ['dona', 'gallina', 'sopita', 'caldo'],
  sopita: ['dona', 'gallina', 'maggi', 'caldo'],
  sopitas: ['dona', 'gallina', 'maggi', 'caldo'],
  maggi: ['sopita', 'dona', 'gallina', 'caldo'],
  ace: ['detergente', 'jabon', 'brillante', 'omo'],
  ase: ['ace', 'detergente', 'jabon'],
  brillante: ['detergente', 'lavaplatos', 'jabon', 'cloro'],
  fresco: ['refresco', 'soda', 'cola'],
  refresco: ['soda', 'coca', 'pepsi', 'country', 'merengue', 'red', 'kola'],
  fria: ['cerveza', 'presidente', 'bohemia'],
  espacheti: ['espagueti', 'spaghetti', 'pasta'],
  espaguetis: ['espagueti', 'spaghetti', 'pasta'],
  spagueti: ['espagueti', 'spaghetti', 'pasta'],
  abichuela: ['habichuela', 'habichuelas'],
  habichuela: ['habichuelas', 'frijol'],
  platanos: ['platano'],
  guineos: ['guineo'],
  huevos: ['huevo'],
  panes: ['pan'],
  cebollas: ['cebolla'],
  tomates: ['tomate'],
  limones: ['limon'],
  cigarro: ['cigarrillo', 'marlboro', 'nacional'],
  cigarrillo: ['cigarro'],
  maicena: ['maizena'],
  maizena: ['maicena'],
  chicle: ['menta', 'goma', 'hall', 'halls'],
  menta: ['chicle', 'halls'],
  pampers: ['panal', 'huggies'],
  pamper: ['panal', 'huggies'],
  servilleta: ['papel'],
  botellita: ['agua', 'botella'],
  fundita: ['funda', 'agua', 'hielo'],
};

const STOP_WORDS = new Set([
  'de',
  'del',
  'la',
  'el',
  'los',
  'las',
  'un',
  'una',
  'uno',
  'con',
  'para',
  'por',
  'al',
  'a',
  'en',
  'peso',
  'pesos',
  'rd',
  'dame',
  'ponme',
  'ponle',
  'agrega',
  'agregale',
  'quiero',
  'damele',
  'llevate',
]);

export function normalizeColmadoText(input: string): string {
  return (input || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/rd\s*\$/gi, ' ')
    .replace(/[$.,;:!?¡¿"'()[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenizeNormalized(normText: string): string[] {
  if (!normText) return [];
  const rawTokens = normText.split(' ').filter(Boolean);
  const filtered: string[] = [];
  for (let i = 0; i < rawTokens.length; i++) {
    const t = rawTokens[i];
    if (!STOP_WORDS.has(t) && t.length > 0) {
      filtered.push(t);
    }
  }
  return filtered;
}

function expandQueryTokens(tokens: string[]): { base: string[]; expanded: Set<string> } {
  const expanded = new Set<string>(tokens);

  // Detectar pares unidos como "doña gallina" -> "donagallina" o "con fle" -> "confle"
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const syns = DOMINICAN_SYNONYMS[t];
    if (syns) {
      for (const s of syns) expanded.add(s);
    }
    if (t.endsWith('s') && t.length > 3) {
      expanded.add(t.slice(0, -1));
    }
    if (i + 1 < tokens.length) {
      const joined = t + tokens[i + 1];
      expanded.add(joined);
      const joinedSyns = DOMINICAN_SYNONYMS[joined];
      if (joinedSyns) {
        for (const s of joinedSyns) expanded.add(s);
      }
    }
  }

  return { base: tokens, expanded };
}

export function buildCatalogSearchIndex(productos: ErpProducto[]): CatalogSearchIndex {
  const index: CatalogSearchIndex = [];
  for (let i = 0; i < productos.length; i++) {
    const p = productos[i];
    if (!p || !p.nombre) continue;
    const normNombre = normalizeColmadoText(p.nombre);
    const normCat = normalizeColmadoText(`${p.categoria || ''} ${p.subcategoria || ''} ${p.marca || ''}`);
    const baseTokens = tokenizeNormalized(`${normNombre} ${normalizeColmadoText(p.marca || '')}`);
    const tokenSet = new Set<string>(baseTokens);
    for (const t of baseTokens) {
      if (t.endsWith('s') && t.length > 3) tokenSet.add(t.slice(0, -1));
      const syns = DOMINICAN_SYNONYMS[t];
      if (syns) {
        for (const s of syns) tokenSet.add(s);
      }
    }
    // También unir palabras consecutivas en el producto (ej: "doña gallina" -> "donagallina")
    for (let j = 0; j + 1 < baseTokens.length; j++) {
      tokenSet.add(baseTokens[j] + baseTokens[j + 1]);
    }
    index.push({
      producto: p,
      normNombre,
      normCat,
      tokens: baseTokens,
      tokenSet,
      precio: Number(p.precio || 0),
    });
  }
  return index;
}

function parseNumberToken(token: string): number | null {
  if (!token) return null;
  const cleaned = token.replace(',', '.');
  if (/^\d+(?:\.\d+)?$/.test(cleaned)) {
    const val = parseFloat(cleaned);
    return Number.isFinite(val) ? val : null;
  }
  const wordVal = WORD_NUMBERS[token];
  return wordVal !== undefined ? wordVal : null;
}

/**
 * Divide una frase continua en segmentos de pedido ("10 de confle, un brillante de 45 y una doñagallina")
 * sin partir nombres compuestos inocentes a menos que el lado derecho parezca un nuevo ítem.
 */
export function segmentOrderPhrase(rawPhrase: string): string[] {
  const trimmed = (rawPhrase || '').trim();
  if (!trimmed) return [];

  // Paso 1: dividir por comas, punto y coma, saltos de línea y conectores explícitos de pedido
  const primaryParts = trimmed
    .split(/(?:[,;\n]+|\s+(?:también|tambien|además|ademas|ponle|ponme|agrega|agrégale|agregale|dame|ademas de)\s+)/gi)
    .map((s) => s.trim())
    .filter(Boolean);

  const segments: string[] = [];

  for (const part of primaryParts) {
    // Paso 2: dividir en " y " / " e " / " más " cuando introduce otra cantidad, precio o artículo distinto
    const subParts = part.split(/\s+(?:y|e|mas|más)\s+/gi);
    if (subParts.length === 1) {
      segments.push(part);
      continue;
    }

    let current = subParts[0].trim();
    for (let i = 1; i < subParts.length; i++) {
      const next = subParts[i].trim();
      if (!next) continue;
      const firstWord = normalizeColmadoText(next).split(' ')[0] || '';
      const startsNewItem =
        parseNumberToken(firstWord) !== null ||
        UNIT_WORDS.has(firstWord) ||
        /\s+(?:de|a|por)\s+\d+/i.test(next) ||
        next.split(/\s+/).length >= 2 ||
        current.split(/\s+/).length >= 2;

      if (startsNewItem) {
        if (current) segments.push(current);
        current = next;
      } else {
        current = `${current} y ${next}`;
      }
    }
    if (current) segments.push(current);
  }

  return segments.map((s) => s.replace(/^(?:y|e)\s+/i, '').trim()).filter((s) => s.length > 0);
}

/**
 * Extrae cantidad, monto dictado ("10 de confle") o precio sugerido ("un brillante de 45")
 */
export function parseSegmentMetadata(rawSegment: string): ParsedSegmentMeta {
  const cleanedRaw = rawSegment
    .replace(/^(?:ponme|ponle|dame|agrega|agrégale|agregale|quiero|llevate|llévate)\s+/i, '')
    .trim();

  const norm = normalizeColmadoText(cleanedRaw);
  const words = norm.split(' ').filter(Boolean);

  if (words.length === 0) {
    return {
      textoOriginal: rawSegment,
      queryLimpia: '',
      cantidad: 1,
      montoDictado: null,
      precioSugerido: null,
      esPorMonto: false,
    };
  }

  // Patrón 1: "[monto] (pesos) de [producto]" — ej: "10 de confle", "25 pesos de queso", "cien de arroz"
  // Excluir cuando sigue una unidad física ("2 libras de arroz", "una funda de hielo")
  const firstNum = parseNumberToken(words[0]);
  if (firstNum !== null && words.length >= 3) {
    let idx = 1;
    if (words[idx] === 'pesos' || words[idx] === 'peso') idx++;

    // Verificar si es "[num] [unidad] de [producto]"
    if (UNIT_WORDS.has(words[idx])) {
      const restStart = words[idx + 1] === 'de' ? idx + 2 : idx + 1;
      const restQuery = words.slice(restStart).join(' ').trim();
      return {
        textoOriginal: rawSegment,
        queryLimpia: restQuery || words.slice(idx).join(' '),
        cantidad: firstNum > 0 ? firstNum : 1,
        montoDictado: null,
        precioSugerido: null,
        esPorMonto: false,
      };
    }

    if (words[idx] === 'de' && words.length > idx + 1) {
      const productWords = words.slice(idx + 1).join(' ').trim();
      // Si el número es pequeño y dice "10 de confle", normalmente en colmado >= 5 con "de" es monto en RD$
      if (firstNum >= 2) {
        return {
          textoOriginal: rawSegment,
          queryLimpia: productWords,
          cantidad: 1,
          montoDictado: firstNum,
          precioSugerido: firstNum,
          esPorMonto: true,
        };
      }
    }
  }

  // Patrón 2: "[cantidad opcional] [producto] de/a/por [precio]" — ej: "un brillante de 45", "confle de 25 pesos"
  const trailPriceMatch = norm.match(/^(.+?)\s+(?:de\s+a|de|a|por)\s+(\d+(?:\.\d+)?)\s*(?:pesos?)?$/);
  if (trailPriceMatch) {
    const leftSide = trailPriceMatch[1].trim();
    const trailPrice = parseFloat(trailPriceMatch[2]);
    if (Number.isFinite(trailPrice) && trailPrice > 0) {
      const leftWords = leftSide.split(' ').filter(Boolean);
      let cantidad = 1;
      let startIdx = 0;
      const maybeQty = parseNumberToken(leftWords[0]);
      if (maybeQty !== null && leftWords.length >= 2) {
        cantidad = maybeQty > 0 ? maybeQty : 1;
        startIdx = 1;
        if (UNIT_WORDS.has(leftWords[startIdx])) {
          startIdx++;
          if (leftWords[startIdx] === 'de') startIdx++;
        }
      }
      const queryLimpia = leftWords.slice(startIdx).join(' ').trim() || leftSide;
      return {
        textoOriginal: rawSegment,
        queryLimpia,
        cantidad,
        montoDictado: null,
        precioSugerido: trailPrice,
        esPorMonto: false,
      };
    }
  }

  // Patrón 3: "[cantidad] [producto]" — ej: "una doñagallina", "dos sopitas", "3 huevos"
  if (firstNum !== null && words.length >= 2) {
    let startIdx = 1;
    if (UNIT_WORDS.has(words[startIdx]) && words.length > startIdx + 1) {
      startIdx++;
      if (words[startIdx] === 'de' && words.length > startIdx + 1) startIdx++;
    }
    const queryLimpia = words.slice(startIdx).join(' ').trim();
    return {
      textoOriginal: rawSegment,
      queryLimpia: queryLimpia || words.slice(1).join(' '),
      cantidad: firstNum > 0 ? firstNum : 1,
      montoDictado: null,
      precioSugerido: null,
      esPorMonto: false,
    };
  }

  // Patrón 4: texto simple sin cantidad ("doñagallina", "confle de vainilla")
  return {
    textoOriginal: rawSegment,
    queryLimpia: norm,
    cantidad: 1,
    montoDictado: null,
    precioSugerido: null,
    esPorMonto: false,
  };
}

// Distancia de edición acotada rápida para tolerar errores leves de transcripción por voz
function fuzzyTokenMatch(queryToken: string, candidateToken: string): number {
  if (queryToken === candidateToken) return 1.0;
  if (queryToken.length >= 3 && candidateToken.includes(queryToken)) return 0.86;
  if (candidateToken.length >= 4 && queryToken.includes(candidateToken)) return 0.78;

  // Permitir distancia <= 1 para palabras >= 4 letras, o <= 2 para >= 7 letras
  const maxDist = queryToken.length >= 7 ? 2 : queryToken.length >= 4 ? 1 : 0;
  if (maxDist === 0 || Math.abs(queryToken.length - candidateToken.length) > maxDist) return 0;

  let prev = new Array<number>(candidateToken.length + 1);
  let curr = new Array<number>(candidateToken.length + 1);
  for (let j = 0; j <= candidateToken.length; j++) prev[j] = j;

  for (let i = 1; i <= queryToken.length; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= candidateToken.length; j++) {
      const cost = queryToken[i - 1] === candidateToken[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (curr[j] < rowMin) rowMin = curr[j];
    }
    if (rowMin > maxDist) return 0;
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }

  const dist = prev[candidateToken.length];
  if (dist <= maxDist) {
    return dist === 1 ? 0.72 : 0.6;
  }
  return 0;
}

interface ScoredCandidate {
  item: CatalogIndexedItem;
  score: number;
  priceMatched: boolean;
}

function scoreCatalogMatches(
  meta: ParsedSegmentMeta,
  index: CatalogSearchIndex
): ScoredCandidate[] {
  const queryNorm = normalizeColmadoText(meta.queryLimpia);
  const queryTokens = tokenizeNormalized(queryNorm);
  if (queryTokens.length === 0) return [];

  const { expanded } = expandQueryTokens(queryTokens);
  const joinedQuery = queryTokens.join('');
  const targetPrice = meta.precioSugerido ?? meta.montoDictado;

  const scored: ScoredCandidate[] = [];

  for (let i = 0; i < index.length; i++) {
    const item = index[i];
    if (item.tokens.length === 0) continue;

    // 1. Coincidencia exacta de nombre completo
    let score = 0;
    if (item.normNombre === queryNorm) {
      score += 120;
    } else if (item.normNombre.includes(queryNorm) && queryNorm.length >= 4) {
      score += 65;
    } else if (joinedQuery.length >= 5 && item.tokenSet.has(joinedQuery)) {
      score += 75;
    }

    // 2. Coincidencia por tokens base + sinónimos colmado
    let matchedBaseCount = 0;
    for (let qtIdx = 0; qtIdx < queryTokens.length; qtIdx++) {
      const qt = queryTokens[qtIdx];
      let bestTokenScore = 0;

      if (item.tokenSet.has(qt)) {
        bestTokenScore = 1.0;
      } else {
        // Probar sinónimos del token de búsqueda
        const syns = DOMINICAN_SYNONYMS[qt];
        if (syns) {
          for (const s of syns) {
            if (item.tokenSet.has(s)) {
              bestTokenScore = Math.max(bestTokenScore, 0.92);
            }
          }
        }
        // Probar pares consecutivos ("doña gallina" vs "doñagallina")
        if (qtIdx + 1 < queryTokens.length) {
          const pair = qt + queryTokens[qtIdx + 1];
          if (item.tokenSet.has(pair)) {
            bestTokenScore = Math.max(bestTokenScore, 0.95);
          }
        }
        // Fuzzy matching contra los tokens del producto
        if (bestTokenScore < 0.7) {
          for (let ptIdx = 0; ptIdx < item.tokens.length; ptIdx++) {
            const fScore = fuzzyTokenMatch(qt, item.tokens[ptIdx]);
            if (fScore > bestTokenScore) bestTokenScore = fScore;
            if (bestTokenScore >= 0.9) break;
          }
        }
      }

      if (bestTokenScore >= 0.6) {
        matchedBaseCount++;
        score += bestTokenScore * 38;
      }
    }

    // Bonus si coincidieron sinónimos expandidos en categoría o nombre cuando base tuvo al menos 1 match o sinónimo directo
    if (matchedBaseCount === 0) {
      let synHits = 0;
      expanded.forEach((ex) => {
        if (item.tokenSet.has(ex)) synHits++;
      });
      if (synHits >= 2) {
        score += synHits * 24;
      } else if (synHits === 1 && queryTokens.length === 1) {
        score += 28;
      }
    }

    if (score < 24) continue;

    // Cobertura proporcional de los tokens dictados
    const coverage = matchedBaseCount / queryTokens.length;
    score += coverage * 28;

    // Bonus si tiene stock > 0 (preferir despachar lo disponible)
    if (Number(item.producto.stock || 0) > 0) {
      score += 4;
    }

    // Bonus por precio sugerido ("un brillante de 45")
    let priceMatched = false;
    if (targetPrice !== null && targetPrice > 0 && item.precio > 0) {
      const diff = Math.abs(item.precio - targetPrice);
      if (diff < 0.01) {
        score += 42;
        priceMatched = true;
      } else if (diff <= 2) {
        score += 22;
        priceMatched = true;
      }
    }

    scored.push({ item, score, priceMatched });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored;
}

export function interpretarFraseLocal(
  phrase: string,
  index: CatalogSearchIndex
): InterpretacionSegmento[] {
  return interpretarSegmentosLocal(segmentOrderPhrase(phrase), index);
}

export function interpretarSegmentosLocal(
  segments: string[],
  index: CatalogSearchIndex
): InterpretacionSegmento[] {
  const resultados: InterpretacionSegmento[] = [];

  for (let sIdx = 0; sIdx < segments.length; sIdx++) {
    const seg = segments[sIdx];
    const meta = parseSegmentMetadata(seg);
    if (!meta.queryLimpia) continue;

    const matches = scoreCatalogMatches(meta, index);
    const uid = `${Date.now()}-${sIdx}-${Math.random().toString(36).slice(2, 7)}`;

    if (matches.length === 0) {
      resultados.push({
        tipo: 'pendiente',
        id: uid,
        textoOriginal: meta.textoOriginal,
        queryLimpia: meta.queryLimpia,
        cantidadSugerida: meta.cantidad,
        montoDictado: meta.montoDictado,
        precioSugerido: meta.precioSugerido,
        motivo: 'no_encontrado',
        candidatos: [],
      });
      continue;
    }

    const top = matches[0];
    const second = matches[1];
    const topThreshold = top.score;

    // Recoger candidatos similares (dentro de 22 puntos del mejor o con nombre raíz compartido)
    const closeCandidates = matches
      .filter((m, idx) => idx === 0 || m.score >= Math.max(40, topThreshold - 22))
      .slice(0, 6)
      .map((m) => m.item.producto);

    // Reglas de decisión rápida (híbrida):
    // 1. Si es patrón "X de Y" ("10 de confle"): si hay múltiples presentaciones o el precio difiere, mostrar selección rápida + monto directo
    if (meta.esPorMonto && meta.montoDictado !== null) {
      const exactPriceMatches = matches.filter((m) => m.priceMatched && m.score >= 58);
      if (exactPriceMatches.length === 1 && closeCandidates.length === 1 && top.score >= 85) {
        const prod = exactPriceMatches[0].item.producto;
        resultados.push({
          tipo: 'auto',
          producto: prod,
          cantidad: 1,
          precioUnitario: Number(prod.precio || meta.montoDictado),
          subtotal: Number(prod.precio || meta.montoDictado),
          esPorMonto: false,
          textoOriginal: meta.textoOriginal,
          confianza: top.score,
        });
      } else {
        resultados.push({
          tipo: 'pendiente',
          id: uid,
          textoOriginal: meta.textoOriginal,
          queryLimpia: meta.queryLimpia,
          cantidadSugerida: 1,
          montoDictado: meta.montoDictado,
          precioSugerido: meta.montoDictado,
          motivo: 'multiples',
          candidatos: closeCandidates,
        });
      }
      continue;
    }

    // 2. Si dictó precio ("un brillante de 45") y varios candidatos empatan o el precio no coincide con el único candidato
    if (meta.precioSugerido !== null) {
      const exactPriceMatches = matches.filter((m) => m.priceMatched && m.score >= 65);
      if (exactPriceMatches.length === 1 && (!second || exactPriceMatches[0].score - second.score >= 18)) {
        const prod = exactPriceMatches[0].item.producto;
        resultados.push({
          tipo: 'auto',
          producto: prod,
          cantidad: meta.cantidad,
          precioUnitario: Number(prod.precio || meta.precioSugerido),
          subtotal: Number(prod.precio || meta.precioSugerido) * meta.cantidad,
          esPorMonto: false,
          textoOriginal: meta.textoOriginal,
          confianza: top.score,
        });
      } else {
        resultados.push({
          tipo: 'pendiente',
          id: uid,
          textoOriginal: meta.textoOriginal,
          queryLimpia: meta.queryLimpia,
          cantidadSugerida: meta.cantidad,
          montoDictado: null,
          precioSugerido: meta.precioSugerido,
          motivo: 'multiples',
          candidatos: closeCandidates,
        });
      }
      continue;
    }

    // 3. Coincidencia clara de producto sin ambigüedad ("una doñagallina")
    const clearWinner =
      top.score >= 68 &&
      (closeCandidates.length === 1 || (second && top.score - second.score >= 22));

    if (clearWinner) {
      const prod = top.item.producto;
      const precio = Number(prod.precio || 0);
      if (precio > 0) {
        resultados.push({
          tipo: 'auto',
          producto: prod,
          cantidad: meta.cantidad,
          precioUnitario: precio,
          subtotal: precio * meta.cantidad,
          esPorMonto: false,
          textoOriginal: meta.textoOriginal,
          confianza: top.score,
        });
        continue;
      }
    }

    // 4. Múltiples opciones similares o coincidencia débil -> tarjeta de toque rápido
    resultados.push({
      tipo: 'pendiente',
      id: uid,
      textoOriginal: meta.textoOriginal,
      queryLimpia: meta.queryLimpia,
      cantidadSugerida: meta.cantidad,
      montoDictado: meta.montoDictado,
      precioSugerido: meta.precioSugerido,
      motivo: 'multiples',
      candidatos: closeCandidates,
    });
  }

  return resultados;
}

/**
 * Asistencia IA opcional (solo si hay internet y el motor local no encontró coincidencias claras)
 */
export async function asistirConIaFraseAmbigua(
  fragmento: string,
  index: CatalogSearchIndex
): Promise<ErpProducto[] | null> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;
  if (!fragmento || index.length === 0) return null;

  // Enviar solo una muestra reducida de candidatos posibles para no saturar el prompt
  const words = tokenizeNormalized(normalizeColmadoText(fragmento));
  const muestra = index
    .filter((item) => words.some((w) => w.length >= 2 && item.normNombre.includes(w.slice(0, 2))))
    .slice(0, 35)
    .map((item) => ({
      id: item.producto.id,
      nombre: item.producto.nombre,
      precio: item.precio,
    }));

  if (muestra.length === 0) return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3800);

  try {
    const resp = await fetch('/api/colm-ia/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        temperature: 0.1,
        max_tokens: 180,
        messages: [
          {
            role: 'system',
            content:
              'Eres un intérprete de pedidos de colmado dominicano. Responde SOLO un JSON válido con formato {"ids": [1, 2]} con máximo 3 IDs de productos que mejor correspondan al dictado. Si ninguno aplica, responde {"ids": []}.',
          },
          {
            role: 'user',
            content: `Dictado del cliente: "${fragmento}"\nCatálogo candidato: ${JSON.stringify(muestra)}`,
          },
        ],
      }),
    });
    clearTimeout(timeout);
    if (!resp.ok) return null;
    const data = await resp.json();
    const content = data?.choices?.[0]?.message?.content;
    if (typeof content !== 'string') return null;
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return null;
    const parsed = JSON.parse(jsonMatch[0]);
    const ids: number[] = Array.isArray(parsed?.ids) ? parsed.ids.map(Number) : [];
    if (ids.length === 0) return null;

    const byId = new Map<number, ErpProducto>();
    for (const item of index) byId.set(Number(item.producto.id), item.producto);
    const resolved = ids.map((id) => byId.get(id)).filter((p): p is ErpProducto => Boolean(p));
    return resolved.length > 0 ? resolved : null;
  } catch {
    clearTimeout(timeout);
    return null;
  }
}
