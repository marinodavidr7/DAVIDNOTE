/* Panel de Auditoría de Imágenes de producto — Colmapp (tema Admin)
   Escanea todas las URLs de imagen del catálogo con `new Image()` y reporta
   las rotas (enlace muerto/la imagen no carga) y las que vencen. */

import React, { useMemo, useState } from 'react';
import {
  Link2Off,
  Search,
  Trash2,
  ExternalLink,
  ClipboardCopy,
  RefreshCw,
  CheckCircle2,
  ImageOff,
  AlertTriangle,
  X,
} from 'lucide-react';
import { auditarImagenesProductos, type ImagenAuditReport } from '../../utils/imageHealth';

export interface AuditoriaProductoMin {
  id?: number | string;
  nombre: string;
  imagen?: string | null;
}

interface AuditoriaImagenesPanelProps {
  productos: AuditoriaProductoMin[];
  onLimpiarImagen: (p: AuditoriaProductoMin) => void;
  showToast?: (titulo: string, msj?: string, tipo?: 'success' | 'error' | 'info' | 'warning') => void;
}

const truncar = (s: string, n = 120) => (s.length > n ? s.slice(0, n) + '…' : s);
export const AuditoriaImagenesPanel: React.FC<AuditoriaImagenesPanelProps> = ({
  productos,
  onLimpiarImagen,
  showToast,
}) => {
  const [escaneando, setEscaneando] = useState(false);
  const [progreso, setProgreso] = useState({ hechas: 0, total: 0 });
  const [reporte, setReporte] = useState<ImagenAuditReport | null>(null);

  const totalConImagen = useMemo(
    () => productos.filter((p) => (p.imagen || '').trim() && !(p.imagen || '').trim().startsWith('data:image/')).length,
    [productos]
  );
  const total = productos.length;

  const ejecutarEscaneo = async () => {
    if (escaneando) return;
    setEscaneando(true);
    setReporte(null);
    setProgreso({ hechas: 0, total: totalConImagen });
    try {
      const r = await auditarImagenesProductos(productos, {
        onProgreso: (hechas, totalEsc) => setProgreso({ hechas, total: totalEsc }),
      });
      setReporte(r);
      showToast?.(
        r.rotas.length === 0 && r.timeouts.length === 0
          ? '✅ Todas las imágenes cargan'
          : `⚠️ ${r.rotas.length + r.timeouts.length} imagen(es) con problema`,
        undefined,
        r.rotas.length === 0 && r.timeouts.length === 0 ? 'success' : 'warning'
      );
    } catch (e: any) {
      showToast?.('No se pudo escanear', e?.message || String(e), 'error');
    } finally {
      setEscaneando(false);
    }
  };

  const copiarReporte = async () => {
    if (!reporte) return;
    const texto =
      `AUDITORÍA DE IMÁGENES (${new Date().toLocaleString()})\n` +
      `Total productos: ${reporte.total}\n` +
      `Con imagen: ${reporte.conImagen}\n` +
      `Sin imagen: ${reporte.sinImagenCount}\n` +
      `Imágenes OK: ${reporte.okCount}\n` +
      `Rotas: ${reporte.rotas.length}\n` +
      `Timeouts: ${reporte.timeouts.length}\n\n` +
      [...reporte.rotas, ...reporte.timeouts]
        .map((r, i) => `${i + 1}. [${r.status}] ${r.nombre}\n    ${r.url}\n`)
        .join('\n');
    try {
      await navigator.clipboard.writeText(texto);
      showToast?.('📋 Reporte copiado', undefined, 'success');
    } catch {
      showToast?.('No se pudo copiar al portapapeles', undefined, 'warning');
    }
  };

  const borrarTodasLasRotas = () => {
    if (!reporte) return;
    const candidatos = [...reporte.rotas, ...reporte.timeouts];
    for (const r of candidatos) {
      const prod = productos.find((p) => p.nombre === r.nombre);
      if (prod) onLimpiarImagen(prod);
    }
    setReporte({ ...reporte, rotas: [], timeouts: [], okCount: reporte.okCount });
  };

  const fallidas = reporte ? [...reporte.rotas, ...reporte.timeouts] : [];
  const ok = reporte ? reporte.okCount : 0;

  return (
    <section className="auditoria-img-panel">
      <div className="auditoria-img-head">
        <div className="auditoria-img-icon" aria-hidden="true">
          <Link2Off size={20} />
        </div>
        <div className="auditoria-img-heading">
          <h3 className="auditoria-img-title">Auditoría de Imágenes</h3>
          <p className="auditoria-img-sub">
            Detecta enlaces Drive/Dropbox/CDN rotos o caídos en el catálogo. No sube ni toca tus archivos — solo verifica si se cargan.
          </p>
        </div>
      </div>

      <div className="auditoria-img-stats">
        <div className="auditoria-img-stat">
          <div className="auditoria-img-stat-num">{total}</div>
          <div className="auditoria-img-stat-lbl">Productos</div>
        </div>
        <div className="auditoria-img-stat">
          <div className="auditoria-img-stat-num">{totalConImagen}</div>
          <div className="auditoria-img-stat-lbl">Con imagen</div>
        </div>
        <div className="auditoria-img-stat">
          <div className="auditoria-img-stat-num">{total - totalConImagen}</div>
          <div className="auditoria-img-stat-lbl">Sin imagen</div>
        </div>
      </div>

      <div className="auditoria-img-actions">
        <button
          type="button"
          className="auditoria-img-btn auditoria-img-btn--primary"
          onClick={ejecutarEscaneo}
          disabled={escaneando}
        >
          <Search size={15} strokeWidth={2.4} aria-hidden="true" />
          {escaneando ? 'Escaneando…' : 'Escanear imágenes del catálogo'}
        </button>
        {reporte && (
          <>
            <button type="button" className="auditoria-img-btn" onClick={copiarReporte}>
              <ClipboardCopy size={15} aria-hidden="true" /> Copiar reporte
            </button>
            {fallidas.length > 0 && (
              <button
                type="button"
                className="auditoria-img-btn auditoria-img-btn--danger"
                onClick={borrarTodasLasRotas}
              >
                <Trash2 size={15} aria-hidden="true" /> Vaciar las rotas ({fallidas.length})
              </button>
            )}
            <button type="button" className="auditoria-img-btn" onClick={ejecutarEscaneo} disabled={escaneando}>
              <RefreshCw size={15} aria-hidden="true" /> Re-escanear
            </button>
          </>
        )}
      </div>

      {escaneando && (
        <div className="auditoria-img-progress" role="status" aria-live="polite">
          <div
            className="auditoria-img-progress-bar"
            style={{ width: `${progreso.total ? Math.round((progreso.hechas / progreso.total) * 100) : 0}%` }}
          />
          <div className="auditoria-img-progress-text">
            {progreso.hechas}/{progreso.total} verificadas…
          </div>
        </div>
      )}

      {reporte && !escaneando && (
        <div className="auditoria-img-result">
          <div className="auditoria-img-summary">
            {fallidas.length === 0 ? (
              <div className="auditoria-img-ok">
                <CheckCircle2 size={18} aria-hidden="true" /> Todas las imágenes cargan correctamente.
              </div>
            ) : (
              <div className="auditoria-img-warn">
                <AlertTriangle size={18} aria-hidden="true" /> {fallidas.length} imagen(es) no cargan: bórrala del producto o reemplázala por un enlace válido.
              </div>
            )}
          </div>

          {fallidas.map((r, i) => (
            <div key={`${r.nombre}-${i}`} className="auditoria-img-row">
              <div className="auditoria-img-row-head">
                <span className="auditoria-img-row-icon" aria-hidden="true">
                  <ImageOff size={16} />
                </span>
                <div className="auditoria-img-row-info">
                  <div className="auditoria-img-row-name">{r.nombre}</div>
                  <div className="auditoria-img-row-url">{truncar(r.url)}</div>
                </div>
                <span className={`auditoria-img-badge auditoria-img-badge--${r.status}`}>
                  {r.status === 'timeout' ? 'Timeout' : 'Rota'}
                </span>
              </div>
              <div className="auditoria-img-row-actions">
                <a
                  href={r.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="auditoria-img-link"
                >
                  <ExternalLink size={13} aria-hidden="true" /> Abrir enlace
                </a>
                <button
                  type="button"
                  className="auditoria-img-clear"
                  onClick={() => {
                    const prod = productos.find((p) => p.nombre === r.nombre);
                    if (prod) onLimpiarImagen(prod);
                    setReporte({
                      ...reporte,
                      rotas: reporte.rotas.filter((x) => !(x.nombre === r.nombre && x.url === r.url)),
                      timeouts: reporte.timeouts.filter((x) => !(x.nombre === r.nombre && x.url === r.url)),
                    });
                  }}
                >
                  <X size={13} aria-hidden="true" /> Vaciar esta imagen
                </button>
              </div>
            </div>
          ))}

          {ok > 0 && fallidas.length === 0 && (
            <div className="auditoria-img-foot">{ok} imagen(es) verificadas como OK.</div>
          )}
        </div>
      )}

      {reporte && reporte.sinImagenCount > 0 && (
        <div className="auditoria-img-empty-note">
          <AlertTriangle size={14} aria-hidden="true" /> {reporte.sinImagenCount} producto(s) sin imagen asignada: {reporte.sinImagen.slice(0, 8).join(', ')}{reporte.sinImagen.length > 8 ? '…' : ''}
        </div>
      )}
    </section>
  );
};

export default AuditoriaImagenesPanel;
