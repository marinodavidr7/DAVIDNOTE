import React, { useState, useRef } from 'react';
import {
  FileSpreadsheet,
  Upload,
  Download,
  FileCheck,
  AlertCircle,
  CheckCircle2,
  X,
  FileText,
  RefreshCw,
  Sparkles,
  ArrowRight,
  Database,
  HelpCircle
} from 'lucide-react';
import { ErpProducto } from './ProductFormModal';
import {
  exportProductsToXlsx,
  downloadProductTemplateXlsx,
  parseProductsFromXlsx,
  ParsedXlsxProduct,
  ParsedXlsxResult,
} from '../../services/productExcelService';

interface ProductExcelModalProps {
  open: boolean;
  onClose: () => void;
  products: ErpProducto[];
  onImportProducts: (imported: ParsedXlsxProduct[], updateExisting: boolean) => Promise<void> | void;
  showToast: (tit: string, msj?: string, tipo?: 'success' | 'error' | 'info' | 'warning') => void;
}

export const ProductExcelModal: React.FC<ProductExcelModalProps> = ({
  open,
  onClose,
  products,
  onImportProducts,
  showToast,
}) => {
  const [activeTab, setActiveTab] = useState<'importar' | 'exportar'>('importar');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [parseResult, setParseResult] = useState<ParsedXlsxResult | null>(null);
  const [updateExisting, setUpdateExisting] = useState(true);
  const [isApplying, setIsApplying] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const handleFileChange = async (file: File) => {
    if (!file.name.match(/\.(xlsx|xls)$/i)) {
      showToast('Formato no válido', 'Debes seleccionar un archivo Excel (.xlsx)', 'error');
      return;
    }
    setSelectedFile(file);
    setIsParsing(true);
    setParseResult(null);

    try {
      const res = await parseProductsFromXlsx(file, products);
      setParseResult(res);
      showToast('Archivo analizado', `${res.productos.length} productos detectados en el archivo Excel`, 'info');
    } catch (err: any) {
      console.error('Error parseando archivo Excel:', err);
      showToast('Error al leer Excel', err.message || 'No se pudo procesar el archivo .xlsx', 'error');
      setSelectedFile(null);
    } finally {
      setIsParsing(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void handleFileChange(e.dataTransfer.files[0]);
    }
  };

  const handleExportFull = () => {
    try {
      const filename = exportProductsToXlsx(products);
      showToast('Catálogo Exportado', `Se descargó "${filename}" con ${products.length} productos`, 'success');
    } catch (err: any) {
      showToast('Error al exportar', err.message || 'No se pudo generar el archivo Excel', 'error');
    }
  };

  const handleDownloadTemplate = () => {
    try {
      const filename = downloadProductTemplateXlsx();
      showToast('Plantilla lista', `Se descargó "${filename}"`, 'success');
    } catch (err: any) {
      showToast('Error', err.message || 'No se pudo descargar la plantilla', 'error');
    }
  };

  const handleConfirmImport = async () => {
    if (!parseResult || parseResult.productos.length === 0) return;
    setIsApplying(true);
    try {
      await onImportProducts(parseResult.productos, updateExisting);
      showToast(
        'Importación completada',
        `Se procesaron ${parseResult.productos.length} productos desde Excel (.xlsx) correctamente`,
        'success'
      );
      handleClose();
    } catch (err: any) {
      showToast('Error en importación', err.message || 'Ocurrió un error al guardar los productos', 'error');
    } finally {
      setIsApplying(false);
    }
  };

  const handleClose = () => {
    setSelectedFile(null);
    setParseResult(null);
    onClose();
  };

  // Totales para la pestaña de exportación
  const totalCosto = products.reduce((acc, p) => acc + Number(p.stock || 0) * Number(p.costo || 0), 0);
  const totalVenta = products.reduce((acc, p) => acc + Number(p.stock || 0) * Number(p.precio || 0), 0);

  return (
    <div
      className="modal show"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(5, 8, 20, 0.85)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        zIndex: 11000,
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div
        style={{
          background: '#0f172a',
          border: '1px solid #1e293b',
          borderRadius: 20,
          width: '100%',
          maxWidth: 720,
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.7), 0 0 30px rgba(56, 189, 248, 0.1)',
        }}
      >
        {/* Encabezado */}
        <div
          style={{
            padding: '18px 24px',
            borderBottom: '1px solid #1e293b',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'linear-gradient(135deg, #131d33 0%, #0b1120 100%)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 12,
                background: 'rgba(16, 185, 129, 0.15)',
                border: '1px solid rgba(16, 185, 129, 0.35)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#34d399',
              }}
            >
              <FileSpreadsheet size={24} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#f8fafc' }}>
                Importar y Exportar Productos en Excel (.xlsx)
              </h3>
              <p style={{ margin: 0, fontSize: '0.78rem', color: '#94a3b8' }}>
                Carga masiva, actualización de inventario y respaldo en formato Microsoft Excel
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            style={{
              background: 'rgba(255, 255, 255, 0.08)',
              border: 'none',
              borderRadius: '50%',
              width: 32,
              height: 32,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#94a3b8',
              cursor: 'pointer',
            }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Selector de Pestañas */}
        <div
          style={{
            display: 'flex',
            borderBottom: '1px solid #1e293b',
            background: '#0b1120',
            padding: '0 24px',
          }}
        >
          <button
            type="button"
            onClick={() => setActiveTab('importar')}
            style={{
              padding: '14px 18px',
              background: 'transparent',
              border: 'none',
              borderBottom: activeTab === 'importar' ? '2px solid #38bdf8' : '2px solid transparent',
              color: activeTab === 'importar' ? '#38bdf8' : '#94a3b8',
              fontWeight: 800,
              fontSize: '0.9rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <Upload size={16} />
            <span>Importar desde Excel (.xlsx)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('exportar')}
            style={{
              padding: '14px 18px',
              background: 'transparent',
              border: 'none',
              borderBottom: activeTab === 'exportar' ? '2px solid #10b981' : '2px solid transparent',
              color: activeTab === 'exportar' ? '#34d399' : '#94a3b8',
              fontWeight: 800,
              fontSize: '0.9rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <Download size={16} />
            <span>Exportar Catálogo (.xlsx)</span>
          </button>
        </div>

        {/* Contenido con scroll */}
        <div style={{ padding: '20px 24px', overflowY: 'auto', flex: 1 }}>
          {/* ════════════ PESTAÑA 1: IMPORTAR ════════════ */}
          {activeTab === 'importar' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Barra de ayuda con descarga de plantilla */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  background: 'rgba(56, 189, 248, 0.08)',
                  border: '1px solid rgba(56, 189, 248, 0.25)',
                  borderRadius: 12,
                  padding: '12px 16px',
                  flexWrap: 'wrap',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <HelpCircle size={20} color="#38bdf8" />
                  <div style={{ fontSize: '0.82rem', color: '#cbd5e1' }}>
                    ¿No tienes el formato exacto? Descarga la plantilla oficial con columnas configuradas:
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  style={{
                    background: '#1e293b',
                    border: '1px solid #38bdf8',
                    color: '#38bdf8',
                    borderRadius: 8,
                    padding: '7px 12px',
                    fontSize: '0.78rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <Download size={14} />
                  <span>Descargar Plantilla (.xlsx)</span>
                </button>
              </div>

              {/* Zona de Drop o Selección de Archivo */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                style={{
                  border: dragOver ? '2px dashed #38bdf8' : '2px dashed #334155',
                  background: dragOver ? 'rgba(56, 189, 248, 0.12)' : 'rgba(15, 23, 42, 0.6)',
                  borderRadius: 16,
                  padding: '36px 20px',
                  textAlign: 'center',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                }}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, .xls"
                  onChange={(e) => {
                    if (e.target.files && e.target.files.length > 0) {
                      void handleFileChange(e.target.files[0]);
                    }
                  }}
                  style={{ display: 'none' }}
                />

                <div
                  style={{
                    width: 52,
                    height: 52,
                    borderRadius: '50%',
                    background: 'rgba(56, 189, 248, 0.15)',
                    border: '1px solid rgba(56, 189, 248, 0.3)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#38bdf8',
                    margin: '0 auto 12px auto',
                  }}
                >
                  <Upload size={26} />
                </div>

                <div style={{ fontWeight: 800, fontSize: '1rem', color: '#f8fafc', marginBottom: 4 }}>
                  {selectedFile ? selectedFile.name : 'Arrastra tu archivo Excel aquí o haz clic para seleccionarlo'}
                </div>
                <div style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
                  Formatos soportados: <strong>.xlsx</strong> y <strong>.xls</strong> de Microsoft Excel
                </div>
              </div>

              {/* Indicador de carga */}
              {isParsing && (
                <div style={{ textAlign: 'center', padding: 20, color: '#38bdf8', fontSize: '0.9rem', fontWeight: 700 }}>
                  ⏳ Analizando filas y columnas de la hoja Excel...
                </div>
              )}

              {/* Vista previa de los datos procesados */}
              {parseResult && !isParsing && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {/* Tarjetas resumen del análisis */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
                      gap: 10,
                    }}
                  >
                    <div style={{ background: '#1e293b', borderRadius: 10, padding: '10px 14px' }}>
                      <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>TOTAL DETECTADOS</div>
                      <div style={{ fontSize: '1.4rem', fontWeight: 900, color: '#fff' }}>
                        {parseResult.productos.length}
                      </div>
                    </div>

                    <div style={{ background: '#1e293b', borderRadius: 10, padding: '10px 14px' }}>
                      <div style={{ fontSize: '0.72rem', color: '#34d399' }}>NUEVOS A CREAR</div>
                      <div style={{ fontSize: '1.4rem', fontWeight: 900, color: '#34d399' }}>
                        +{parseResult.nuevosCount}
                      </div>
                    </div>

                    <div style={{ background: '#1e293b', borderRadius: 10, padding: '10px 14px' }}>
                      <div style={{ fontSize: '0.72rem', color: '#38bdf8' }}>EXISTENTES (MATCH)</div>
                      <div style={{ fontSize: '1.4rem', fontWeight: 900, color: '#38bdf8' }}>
                        {parseResult.existentesCount}
                      </div>
                    </div>

                    {parseResult.errores.length > 0 && (
                      <div style={{ background: '#1e293b', borderRadius: 10, padding: '10px 14px' }}>
                        <div style={{ fontSize: '0.72rem', color: '#f87171' }}>FILAS OMITIDAS</div>
                        <div style={{ fontSize: '1.4rem', fontWeight: 900, color: '#f87171' }}>
                          {parseResult.errores.length}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Opciones de Importación */}
                  <div
                    style={{
                      background: '#131d33',
                      border: '1px solid rgba(56, 189, 248, 0.2)',
                      borderRadius: 12,
                      padding: '12px 16px',
                    }}
                  >
                    <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: '0.84rem', color: '#e2e8f0', fontWeight: 700 }}>
                      <input
                        type="checkbox"
                        checked={updateExisting}
                        onChange={(e) => setUpdateExisting(e.target.checked)}
                        style={{ width: 18, height: 18, accentColor: '#38bdf8', cursor: 'pointer' }}
                      />
                      <span>
                        Actualizar stock, precios y costos de los productos que ya existen ({parseResult.existentesCount})
                      </span>
                    </label>
                  </div>

                  {/* Tabla con las primeras filas de vista previa */}
                  <div style={{ border: '1px solid #1e293b', borderRadius: 12, overflow: 'hidden' }}>
                    <div
                      style={{
                        padding: '10px 14px',
                        background: '#1e293b',
                        fontSize: '0.78rem',
                        fontWeight: 800,
                        color: '#94a3b8',
                        textTransform: 'uppercase',
                      }}
                    >
                      Vista previa de los primeros productos detectados
                    </div>
                    <div style={{ maxHeight: 220, overflowY: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
                        <thead>
                          <tr style={{ background: '#0b1120', color: '#94a3b8', borderBottom: '1px solid #1e293b', textAlign: 'left' }}>
                            <th style={{ padding: '8px 10px' }}>Tipo</th>
                            <th style={{ padding: '8px 10px', textAlign: 'center' }}>Img</th>
                            <th style={{ padding: '8px 10px' }}>Producto</th>
                            <th style={{ padding: '8px 10px' }}>Categoría</th>
                            <th style={{ padding: '8px 10px', textAlign: 'right' }}>Stock</th>
                            <th style={{ padding: '8px 10px', textAlign: 'right' }}>Costo</th>
                            <th style={{ padding: '8px 10px', textAlign: 'right' }}>Precio</th>
                          </tr>
                        </thead>
                        <tbody>
                          {parseResult.productos.slice(0, 8).map((p, i) => (
                            <tr key={i} style={{ borderBottom: '1px solid #1e293b' }}>
                              <td style={{ padding: '8px 10px' }}>
                                <span
                                  style={{
                                    fontSize: '0.68rem',
                                    fontWeight: 800,
                                    padding: '2px 6px',
                                    borderRadius: 6,
                                    background: p.esExistente ? 'rgba(56, 189, 248, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                                    color: p.esExistente ? '#38bdf8' : '#34d399',
                                  }}
                                >
                                  {p.esExistente ? 'Actualizar' : 'Nuevo'}
                                </span>
                              </td>
                              <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                                {p.imagen ? (
                                  <img
                                    src={p.imagen}
                                    alt=""
                                    style={{ width: 24, height: 24, objectFit: 'cover', borderRadius: 4, display: 'inline-block', border: '1px solid #334155' }}
                                    onError={(e) => { (e.currentTarget as any).style.display = 'none'; }}
                                  />
                                ) : (
                                  <span style={{ color: '#475569', fontSize: '0.75rem' }}>—</span>
                                )}
                              </td>
                              <td style={{ padding: '8px 10px', fontWeight: 800, color: '#f8fafc' }}>
                                {p.nombre}
                              </td>
                              <td style={{ padding: '8px 10px', color: '#cbd5e1' }}>
                                {p.categoria || 'General'}
                              </td>
                              <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 700, color: '#f8fafc' }}>
                                {p.stock}
                              </td>
                              <td style={{ padding: '8px 10px', textAlign: 'right', color: '#cbd5e1' }}>
                                RD$ {Number(p.costo || 0).toFixed(2)}
                              </td>
                              <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 800, color: '#34d399' }}>
                                RD$ {Number(p.precio || 0).toFixed(2)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ════════════ PESTAÑA 2: EXPORTAR ════════════ */}
          {activeTab === 'exportar' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <div
                style={{
                  background: 'linear-gradient(135deg, #10261f 0%, #0c1a16 100%)',
                  border: '1px solid rgba(16, 185, 129, 0.3)',
                  borderRadius: 16,
                  padding: '22px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 14 }}>
                  <div
                    style={{
                      width: 48,
                      height: 48,
                      borderRadius: 12,
                      background: 'rgba(16, 185, 129, 0.2)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#34d399',
                    }}
                  >
                    <Download size={26} />
                  </div>
                  <div>
                    <h4 style={{ margin: '0 0 2px 0', fontSize: '1.05rem', fontWeight: 800, color: '#ffffff' }}>
                      Exportar Catálogo de Productos a Excel (.xlsx)
                    </h4>
                    <p style={{ margin: 0, fontSize: '0.8rem', color: '#94a3b8' }}>
                      Genera un archivo .xlsx completo compatible con Excel, Google Sheets y LibreOffice
                    </p>
                  </div>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                    gap: 12,
                    marginBottom: 18,
                  }}
                >
                  <div style={{ background: '#0b1613', borderRadius: 10, padding: '12px 14px' }}>
                    <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>TOTAL PRODUCTOS</div>
                    <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#34d399' }}>
                      {products.length} artículos
                    </div>
                  </div>

                  <div style={{ background: '#0b1613', borderRadius: 10, padding: '12px 14px' }}>
                    <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>VALOR TOTAL (COSTO)</div>
                    <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#ffffff' }}>
                      RD$ {totalCosto.toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                  </div>

                  <div style={{ background: '#0b1613', borderRadius: 10, padding: '12px 14px' }}>
                    <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>VALOR TOTAL (VENTA)</div>
                    <div style={{ fontSize: '1.25rem', fontWeight: 900, color: '#34d399' }}>
                      RD$ {totalVenta.toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleExportFull}
                  style={{
                    width: '100%',
                    background: '#10b981',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: 12,
                    padding: '14px 20px',
                    fontWeight: 800,
                    fontSize: '1rem',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 10,
                    boxShadow: '0 4px 15px rgba(16, 185, 129, 0.35)',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <FileSpreadsheet size={20} />
                  <span>Descargar Inventario Completo (.xlsx)</span>
                </button>
              </div>

              {/* Segunda opción: Descargar plantilla en blanco */}
              <div
                style={{
                  background: '#131d33',
                  border: '1px solid rgba(56, 189, 248, 0.2)',
                  borderRadius: 14,
                  padding: '18px 20px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 12,
                }}
              >
                <div>
                  <h4 style={{ margin: '0 0 2px 0', fontSize: '0.94rem', fontWeight: 800, color: '#f8fafc' }}>
                    Descargar Plantilla de Ejemplo (.xlsx)
                  </h4>
                  <p style={{ margin: 0, fontSize: '0.78rem', color: '#94a3b8' }}>
                    Plantilla vacía con ejemplos e instrucciones para que llenes tus productos fácilmente
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  style={{
                    background: '#1e293b',
                    border: '1px solid #38bdf8',
                    color: '#38bdf8',
                    borderRadius: 8,
                    padding: '9px 16px',
                    fontSize: '0.82rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <FileText size={16} />
                  <span>Descargar Plantilla</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer del Modal */}
        <div
          style={{
            padding: '16px 24px',
            borderTop: '1px solid #1e293b',
            background: '#0b1120',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <button
            type="button"
            onClick={handleClose}
            style={{
              padding: '10px 18px',
              borderRadius: 10,
              border: '1px solid #334155',
              background: 'transparent',
              color: '#cbd5e1',
              fontWeight: 700,
              fontSize: '0.86rem',
              cursor: 'pointer',
            }}
          >
            Cerrar
          </button>

          {activeTab === 'importar' && parseResult && parseResult.productos.length > 0 && (
            <button
              type="button"
              disabled={isApplying}
              onClick={handleConfirmImport}
              style={{
                background: isApplying ? '#64748b' : '#10b981',
                color: '#ffffff',
                border: 'none',
                borderRadius: 10,
                padding: '11px 22px',
                fontWeight: 800,
                fontSize: '0.92rem',
                cursor: isApplying ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                boxShadow: '0 4px 14px rgba(16, 185, 129, 0.3)',
              }}
            >
              {isApplying ? (
                <>
                  <RefreshCw size={16} className="animate-spin" />
                  <span>Importando Productos...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 size={18} />
                  <span>Confirmar e Importar {parseResult.productos.length} Productos</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
