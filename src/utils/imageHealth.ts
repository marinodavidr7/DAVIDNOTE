/**
 * Verificación de salud de URLs de imagen (Colmapp).
 * Usa `new Image()` — la forma más fiable para <img> remotos (Drive, Dropbox, CDNs):
 * si el navegador puede pintarla, carga; si no, falla. No depende de CORS.
 */
import { normalizarUrlImagen } from "./imageUtils";

export type ImagenStatus = "ok" | "rota" | "timeout";

export function verificarUnaImagen(url: string, timeoutMs = 9000): Promise<ImagenStatus> {
  return new Promise((resolve) => {
    const raw = (url || "").trim();
    if (!raw) return resolve("rota");
    if (raw.startsWith("data:image/")) return resolve("ok");
    if (/^(null|undefined|sin imagen|none|n\/a|-|no image)$/i.test(raw)) return resolve("rota");

    const img = new Image();
    img.referrerPolicy = "no-referrer";
    let done = false;
    const fin = (r: ImagenStatus) => {
      if (done) return;
      done = true;
      window.clearTimeout(t);
      img.onload = null;
      img.onerror = null;
      resolve(r);
    };
    const t = window.setTimeout(() => fin("timeout"), timeoutMs);
    img.onload = () => fin("ok");
    img.onerror = () => fin("rota");
    img.src = normalizarUrlImagen(raw) || raw;
  });
}

export interface ImagenAuditResult {
  idProducto: number | string | undefined;
  nombre: string;
  url: string;
  status: ImagenStatus;
}

export interface ImagenAuditReport {
  total: number;
  conImagen: number;
  sinImagenCount: number;
  sinImagen: string[];
  rotas: ImagenAuditResult[];
  timeouts: ImagenAuditResult[];
  okCount: number;
}

const CONCURRENCIA = 6;

export async function auditarImagenesProductos(
  productos: Array<{ id?: number | string; nombre: string; imagen?: string | null }>,
  opts?: { timeoutMs?: number; onProgreso?: (hechas: number, total: number) => void }
): Promise<ImagenAuditReport> {
  const list = Array.isArray(productos) ? productos : [];
  const sinImagen = list
    .filter((p) => !(p.imagen || "").trim())
    .map((p) => p.nombre || "(sin nombre)");

  const dataUrls = list.filter((p) => (p.imagen || "").trim().startsWith("data:image/"));
  const candidatos = list.filter((p) => {
    const raw = (p.imagen || "").trim();
    return raw.length > 0 && !raw.startsWith("data:image/");
  });

  const total = candidatos.length;
  let hechas = 0;

  const out: ImagenAuditReport = {
    total: list.length,
    conImagen: candidatos.length + dataUrls.length,
    sinImagenCount: sinImagen.length,
    sinImagen,
    rotas: [],
    timeouts: [],
    okCount: dataUrls.length,
  };

  const queue = candidatos.slice();
  const workers = Array.from({ length: Math.min(CONCURRENCIA, queue.length) }, async () => {
    while (queue.length > 0) {
      const p = queue.shift();
      if (!p) break;
      const status = await verificarUnaImagen(p.imagen as string, opts?.timeoutMs);
      const entry: ImagenAuditResult = {
        idProducto: p.id,
        nombre: p.nombre || "(sin nombre)",
        url: p.imagen as string,
        status,
      };
      if (status === "ok") out.okCount += 1;
      else if (status === "timeout") out.timeouts.push(entry);
      else out.rotas.push(entry);
      hechas += 1;
      opts?.onProgreso?.(hechas, total);
    }
  });
  await Promise.all(workers);
  return out;
}
