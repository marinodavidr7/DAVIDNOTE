import React, { useState, useRef } from 'react';
import {
  FileSpreadsheet,
  Upload,
  Download,
  FileDown,
  CheckCircle2,
  AlertTriangle,
  X,
  FileCheck,
  RefreshCw,
  HelpCircle,
  Layers,
  ArrowRight,
  TrendingUp,
  DollarSign,
  Package,
  Cloud,
} from 'lucide-react';
import { ErpProducto } from './ProductFormModal';
import {
  excelService,
  ResultadoParseoExcel,
  OpcionesImportacionExcel,
} from '../../services/excelService';
import { CloudBackupConfigTab } from './CloudBackupConfigTab';

interface ExcelImportExportModalProps {
  open: boolean;
  onClose: () => void;
  products: ErpProducto[];
  onProductsUpdated: (nuevosProductos: ErpProducto[]) => void;
  onToast?: (msg: string, tipo?: 'success' | 'error' | 'info') => void;
}

export const ExcelImportExportModal: React.FC<ExcelImportExportModalProps> = ({
  open,
  onClose,
  products,
  onProductsUpdated,
  onToast,
}) => {
  const [activeTab, setActiveTab] = useState<'importar' | 'exportar' | 'respaldo' | 'plantilla'>('importar');

  // Estado de Importación
  const [archivoSeleccionado, setArchivoSeleccionado] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [parseando, setParseando] = useState(false);
  const [resultadoParseo, setResultadoParseo] = useState<ResultadoParseoExcel | null>(null);
  const [errorParseo, setErrorParseo] = useState<string | null>(null);
  const [importando, setImportando] = useState(false);
  const [filtroVistaPrevia, setFiltroVistaPrevia] = useState<'todos' | 'nuevos' | 'existentes' | 'cambios'>('todos');

  // Opciones de actualización
  const [opciones, setOpciones] = useState<OpcionesImportacionExcel>({
    actualizarPrecios: true,
    actualizarCostos: true,
    modoStock: 'reemplazar',
    actualizarDatosGenerales: true,
    incorporarNuevos: true,
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const notificar = (msg: string, tipo: 'success' | 'error' | 'info' = 'info') => {
    if (onToast) onToast(msg, tipo);
  };

  // Manejador de selección de archivo
  const procesarArchivo = async (file: File) => {
    if (!file) return;

    if (!file.name.endsWith('.xlsx') && !file.name.endsWith('.xls')) {
      setErrorParseo('Formato no soportado. Por favor sube un archivo Excel (.xlsx o .xls).');
      return;
    }

    setArchivoSeleccionado(file);
    setErrorParseo(null);
    setParseando(true);
    setResultadoParseo(null);

    try {
      const res = await excelService.parsearExcelProductos(file, products);
      setResultadoParseo(res);
      if (res.itemsValidos.length === 0) {
        setErrorParseo('No se encontraron filas con productos válidos en el archivo.');
      }
    } catch (err: any) {
      setErrorParseo(err.message || 'Error al procesar el archivo Excel.');
      setResultadoParseo(null);
    } finally {
      setParseando(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void procesarArchivo(e.dataTransfer.files[0]);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = () => {
    setDragOver(false);
  };

  const resetImport = () => {
    setArchivoSeleccionado(null);
    setResultadoParseo(null);
    setErrorParseo(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Ejecución de la Importación Masiva
  const ejecutarImportacion = async () => {
    if (!resultadoParseo || resultadoParseo.itemsValidos.length === 0) return;

    setImportando(true);
    try {
      const resultado = await excelService.aplicarImportacionExcel(
        resultadoParseo.itemsValidos,
        products,
        opciones
      );

      onProductsUpdated(resultado.productosResultado);

      let detalleMsg = `✅ Importación completada: `;
      if (resultado.creados > 0) detalleMsg += `${resultado.creados} producto(s) creados. `;
      if (resultado.actualizados > 0) detalleMsg += `${resultado.actualizados} producto(s) actualizados. `;
      if (resultado.cambiosPreciosRegistrados > 0) {
        detalleMsg += `${resultado.cambiosPreciosRegistrados} cambio(s) de precio auditados.`;
      }

      notificar(detalleMsg, 'success');
      onClose();
    } catch (err: any) {
      notificar(`Error al aplicar la importación: ${err.message}`, 'error');
    } finally {
      setImportando(false);
    }
  };

  // Ejecución de la Exportación a Excel
  const ejecutarExportacion = () => {
    try {
      excelService.exportarProductosExcel(products);
      notificar('✅ Catálogo exportado exitosamente a Excel (.xlsx)', 'success');
    } catch (err: any) {
      notificar(`Error al exportar: ${err.message}`, 'error');
    }
  };

  // Descarga de Plantilla Oficial
  const ejecutarDescargaPlantilla = () => {
    try {
      excelService.descargarPlantillaOficial();
      notificar('📄 Plantilla oficial descargada con éxito', 'success');
    } catch (err: any) {
      notificar(`Error al descargar plantilla: ${err.message}`, 'error');
    }
  };

  // Filtrado de la tabla de vista previa
  const itemsFiltrados = (resultadoParseo?.itemsValidos || []).filter((item) => {
    if (filtroVistaPrevia === 'nuevos') return item.tipo === 'nuevo';
    if (filtroVistaPrevia === 'existentes') return item.tipo === 'existente';
    if (filtroVistaPrevia === 'cambios') {
      return item.diferencias.precioNuevo !== undefined || item.diferencias.costoNuevo !== undefined;
    }
    return true;
  });

  // Métricas para pestaña de exportación
  const totalStockActual = products.reduce((acc, p) => acc + Math.max(0, Number(p.stock || 0)), 0);
  const totalValorCosto = products.reduce((acc, p) => acc + Math.max(0, Number(p.stock || 0)) * Math.max(0, Number(p.costo || 0)), 0);
  const totalValorVenta = products.reduce((acc, p) => acc + Math.max(0, Number(p.stock || 0)) * Math.max(0, Number(p.precio || 0)), 0);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(5, 9, 20, 0.85)',
        backdropFilter: 'blur(8px)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          background: '#0d1424',
          border: '1px solid #1f2b45',
          borderRadius: 18,
          width: '100%',
          maxWidth: 960,
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 60px rgba(0, 0, 0, 0.7)',
          overflow: 'hidden',
        }}
      >
        {/* Cabecera del Modal */}
        <div
          style={{
            padding: '16px 22px',
            borderBottom: '1px solid #1a253d',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'linear-gradient(180deg, #121a2d 0%, #0d1424 100%)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 42,
                height: 42,
                borderRadius: 12,
                background: 'rgba(16, 185, 129, 0.15)',
                border: '1px solid rgba(16, 185, 129, 0.35)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#34d399',
              }}
            >
              <FileSpreadsheet size={22} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <h2 style={{ margin: 0, color: '#f8fafc', fontSize: '1.2rem', fontWeight: 800 }}>
                  Importación & Exportación Excel (.xlsx)
                </h2>
                <span
                  style={{
                    background: 'rgba(56, 189, 248, 0.15)',
                    color: '#38bdf8',
                    border: '1px solid rgba(56, 189, 248, 0.3)',
                    padding: '2px 8px',
                    borderRadius: 6,
                    fontSize: '0.68rem',
                    fontWeight: 800,
                    letterSpacing: '0.04em',
                  }}
                >
                  SOLO COMPUTADORA
                </span>
              </div>
              <p style={{ margin: 0, color: '#94a3b8', fontSize: '0.8rem' }}>
                Gestión masiva del catálogo de productos, factores de empaque y listas de precios
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            style={{
              background: '#151e32',
              border: '1px solid #24324f',
              color: '#94a3b8',
              borderRadius: 8,
              width: 34,
              height: 34,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Pestañas de Navegación */}
        <div
          style={{
            display: 'flex',
            borderBottom: '1px solid #1a253d',
            background: '#090f1b',
            padding: '0 20px',
            gap: 8,
          }}
        >
          <button
            type="button"
            onClick={() => setActiveTab('importar')}
            style={{
              padding: '12px 18px',
              background: 'none',
              border: 'none',
              borderBottom: activeTab === 'importar' ? '3px solid #10b981' : '3px solid transparent',
              color: activeTab === 'importar' ? '#34d399' : '#94a3b8',
              fontWeight: 700,
              fontSize: '0.88rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              transition: 'all 0.15s ease',
            }}
          >
            <Upload size={16} />
            <span>Importar Productos (.xlsx)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('exportar')}
            style={{
              padding: '12px 18px',
              background: 'none',
              border: 'none',
              borderBottom: activeTab === 'exportar' ? '3px solid #38bdf8' : '3px solid transparent',
              color: activeTab === 'exportar' ? '#38bdf8' : '#94a3b8',
              fontWeight: 700,
              fontSize: '0.88rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              transition: 'all 0.15s ease',
            }}
          >
            <Download size={16} />
            <span>Exportar Catálogo (.xlsx)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('respaldo')}
            style={{
              padding: '12px 18px',
              background: 'none',
              border: 'none',
              borderBottom: activeTab === 'respaldo' ? '3px solid #a855f7' : '3px solid transparent',
              color: activeTab === 'respaldo' ? '#c084fc' : '#94a3b8',
              fontWeight: 700,
              fontSize: '0.88rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              transition: 'all 0.15s ease',
            }}
          >
            <Cloud size={16} />
            <span>☁️ Respaldo en la Nube (Drive / Dropbox)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('plantilla')}
            style={{
              padding: '12px 18px',
              background: 'none',
              border: 'none',
              borderBottom: activeTab === 'plantilla' ? '3px solid #f59e0b' : '3px solid transparent',
              color: activeTab === 'plantilla' ? '#fbbf24' : '#94a3b8',
              fontWeight: 700,
              fontSize: '0.88rem',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              transition: 'all 0.15s ease',
            }}
          >
            <FileDown size={16} />
            <span>Descargar Plantilla Oficial</span>
          </button>
        </div>

        {/* Cuerpo del Modal con Scroll */}
        <div style={{ flex: 1, overflowY: 'auto', padding: 22 }}>
          {/* ══════════════════════════════════════════════════════════════
              PESTAÑA 1: IMPORTAR PRODUCTOS DESDE EXCEL
              ══════════════════════════════════════════════════════════════ */}
          {activeTab === 'importar' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              {/* Zona de Drop o Selección si no hay archivo procesado */}
              {!resultadoParseo && (
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx, .xls"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        void procesarArchivo(e.target.files[0]);
                      }
                    }}
                  />

                  <div
                    onDrop={handleDrop}
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onClick={() => fileInputRef.current?.click()}
                    style={{
                      border: `2px dashed ${dragOver ? '#10b981' : '#263757'}`,
                      borderRadius: 16,
                      padding: '40px 20px',
                      textAlign: 'center',
                      background: dragOver ? 'rgba(16, 185, 129, 0.08)' : '#0e1526',
                      cursor: 'pointer',
                      transition: 'all 0.2s ease',
                    }}
                  >
                    <div
                      style={{
                        width: 60,
                        height: 60,
                        borderRadius: 16,
                        background: 'rgba(56, 189, 248, 0.12)',
                        border: '1px solid rgba(56, 189, 248, 0.3)',
                        color: '#38bdf8',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        margin: '0 auto 14px',
                      }}
                    >
                      {parseando ? <RefreshCw className="animate-spin" size={28} /> : <Upload size={28} />}
                    </div>

                    <h3 style={{ margin: '0 0 6px', color: '#f8fafc', fontSize: '1.1rem', fontWeight: 800 }}>
                      {parseando
                        ? 'Analizando estructura de columnas...'
                        : 'Arrastra tu archivo Excel (.xlsx) aquí'}
                    </h3>
                    <p style={{ margin: '0 0 14px', color: '#94a3b8', fontSize: '0.84rem' }}>
                      o haz clic para explorar en tu computadora
                    </p>

                    <div style={{ display: 'inline-flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
                      <span
                        style={{
                          background: 'rgba(255, 255, 255, 0.05)',
                          color: '#cbd5e1',
                          padding: '4px 10px',
                          borderRadius: 6,
                          fontSize: '0.74rem',
                          border: '1px solid rgba(255, 255, 255, 0.1)',
                        }}
                      >
                        ✔ Reconocimiento inteligente de columnas
                      </span>
                      <span
                        style={{
                          background: 'rgba(255, 255, 255, 0.05)',
                          color: '#cbd5e1',
                          padding: '4px 10px',
                          borderRadius: 6,
                          fontSize: '0.74rem',
                          border: '1px solid rgba(255, 255, 255, 0.1)',
                        }}
                      >
                        ✔ Detección de duplicados por Código o Nombre
                      </span>
                      <span
                        style={{
                          background: 'rgba(255, 255, 255, 0.05)',
                          color: '#cbd5e1',
                          padding: '4px 10px',
                          borderRadius: 6,
                          fontSize: '0.74rem',
                          border: '1px solid rgba(255, 255, 255, 0.1)',
                        }}
                      >
                        ✔ Auditoría automática de cambios de precio
                      </span>
                    </div>
                  </div>

                  {errorParseo && (
                    <div
                      style={{
                        marginTop: 14,
                        padding: '12px 16px',
                        background: 'rgba(239, 68, 68, 0.12)',
                        border: '1px solid rgba(239, 68, 68, 0.35)',
                        borderRadius: 10,
                        color: '#f87171',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        fontSize: '0.84rem',
                      }}
                    >
                      <AlertTriangle size={18} style={{ flexShrink: 0 }} />
                      <span>{errorParseo}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Vista Previa de Datos Analizados */}
              {resultadoParseo && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  {/* Resumen del Archivo y Botón para cambiar */}
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      background: '#121a2c',
                      padding: '12px 16px',
                      borderRadius: 12,
                      border: '1px solid #1f2d48',
                      gap: 10,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <FileCheck size={22} color="#10b981" />
                      <div>
                        <strong style={{ color: '#f8fafc', fontSize: '0.92rem' }}>
                          {archivoSeleccionado?.name}
                        </strong>
                        <div style={{ color: '#94a3b8', fontSize: '0.76rem' }}>
                          {((archivoSeleccionado?.size || 0) / 1024).toFixed(1)} KB • {resultadoParseo.itemsValidos.length} productos detectados
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={resetImport}
                      style={{
                        background: '#1a243a',
                        border: '1px solid #2d3e64',
                        color: '#cbd5e1',
                        padding: '6px 12px',
                        borderRadius: 8,
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Cambiar Archivo
                    </button>
                  </div>

                  {/* Tarjetas con Estadísticas del Análisis */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                      gap: 10,
                    }}
                  >
                    <div
                      style={{
                        background: '#0e1628',
                        border: '1px solid #1f2b45',
                        borderRadius: 10,
                        padding: '10px 14px',
                      }}
                    >
                      <div style={{ color: '#94a3b8', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase' }}>
                        Total Detectados
                      </div>
                      <div style={{ fontSize: '1.35rem', fontWeight: 900, color: '#f8fafc' }}>
                        {resultadoParseo.itemsValidos.length}
                      </div>
                    </div>

                    <div
                      style={{
                        background: 'rgba(16, 185, 129, 0.08)',
                        border: '1px solid rgba(16, 185, 129, 0.28)',
                        borderRadius: 10,
                        padding: '10px 14px',
                      }}
                    >
                      <div style={{ color: '#34d399', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase' }}>
                        Nuevos Productos
                      </div>
                      <div style={{ fontSize: '1.35rem', fontWeight: 900, color: '#34d399' }}>
                        +{resultadoParseo.totalNuevos}
                      </div>
                    </div>

                    <div
                      style={{
                        background: 'rgba(56, 189, 248, 0.08)',
                        border: '1px solid rgba(56, 189, 248, 0.28)',
                        borderRadius: 10,
                        padding: '10px 14px',
                      }}
                    >
                      <div style={{ color: '#38bdf8', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase' }}>
                        Existentes Coincidentes
                      </div>
                      <div style={{ fontSize: '1.35rem', fontWeight: 900, color: '#38bdf8' }}>
                        {resultadoParseo.totalExistentes}
                      </div>
                    </div>

                    <div
                      style={{
                        background: 'rgba(245, 158, 11, 0.08)',
                        border: '1px solid rgba(245, 158, 11, 0.28)',
                        borderRadius: 10,
                        padding: '10px 14px',
                      }}
                    >
                      <div style={{ color: '#fbbf24', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase' }}>
                        Ajustes de Precio/Costo
                      </div>
                      <div style={{ fontSize: '1.35rem', fontWeight: 900, color: '#fbbf24' }}>
                        {resultadoParseo.totalCambiosPrecio + resultadoParseo.totalCambiosCosto}
                      </div>
                    </div>
                  </div>

                  {/* Panel de Opciones de Configuración */}
                  <div
                    style={{
                      background: '#0e1526',
                      border: '1px solid #1c273e',
                      borderRadius: 12,
                      padding: '14px 16px',
                    }}
                  >
                    <h4 style={{ margin: '0 0 10px', color: '#e2e8f0', fontSize: '0.86rem', fontWeight: 800 }}>
                      ⚙️ Reglas de Actualización de Productos
                    </h4>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#cbd5e1', fontSize: '0.82rem', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={opciones.actualizarPrecios}
                          onChange={(e) => setOpciones({ ...opciones, actualizarPrecios: e.target.checked })}
                          style={{ accentColor: '#10b981', width: 16, height: 16 }}
                        />
                        <span>Actualizar <strong>Precios de Venta</strong> en existentes</span>
                      </label>

                      <label style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#cbd5e1', fontSize: '0.82rem', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={opciones.actualizarCostos}
                          onChange={(e) => setOpciones({ ...opciones, actualizarCostos: e.target.checked })}
                          style={{ accentColor: '#10b981', width: 16, height: 16 }}
                        />
                        <span>Actualizar <strong>Costos Unitarios</strong> en existentes</span>
                      </label>

                      <label style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#cbd5e1', fontSize: '0.82rem', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={opciones.actualizarDatosGenerales}
                          onChange={(e) => setOpciones({ ...opciones, actualizarDatosGenerales: e.target.checked })}
                          style={{ accentColor: '#10b981', width: 16, height: 16 }}
                        />
                        <span>Actualizar <strong>Datos Generales</strong> (Categoría, Factores, etc.)</span>
                      </label>

                      <label style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#cbd5e1', fontSize: '0.82rem', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={opciones.incorporarNuevos}
                          onChange={(e) => setOpciones({ ...opciones, incorporarNuevos: e.target.checked })}
                          style={{ accentColor: '#10b981', width: 16, height: 16 }}
                        />
                        <span>Incorporar <strong>Nuevos Productos</strong> al catálogo</span>
                      </label>
                    </div>

                    {/* Modo de Stock */}
                    <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid rgba(255,255,255,0.06)', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
                      <span style={{ fontSize: '0.8rem', color: '#94a3b8', fontWeight: 700 }}>Tratamiento de Stock:</span>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#cbd5e1', fontSize: '0.8rem', cursor: 'pointer' }}>
                        <input
                          type="radio"
                          name="modoStock"
                          checked={opciones.modoStock === 'reemplazar'}
                          onChange={() => setOpciones({ ...opciones, modoStock: 'reemplazar' })}
                          style={{ accentColor: '#38bdf8' }}
                        />
                        <span>Reemplazar con valor de Excel</span>
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#cbd5e1', fontSize: '0.8rem', cursor: 'pointer' }}>
                        <input
                          type="radio"
                          name="modoStock"
                          checked={opciones.modoStock === 'sumar'}
                          onChange={() => setOpciones({ ...opciones, modoStock: 'sumar' })}
                          style={{ accentColor: '#38bdf8' }}
                        />
                        <span>Sumar al stock existente</span>
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#cbd5e1', fontSize: '0.8rem', cursor: 'pointer' }}>
                        <input
                          type="radio"
                          name="modoStock"
                          checked={opciones.modoStock === 'mantener'}
                          onChange={() => setOpciones({ ...opciones, modoStock: 'mantener' })}
                          style={{ accentColor: '#38bdf8' }}
                        />
                        <span>No tocar stock (mantener actual)</span>
                      </label>
                    </div>
                  </div>

                  {/* Filtros de Vista Previa */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        onClick={() => setFiltroVistaPrevia('todos')}
                        style={{
                          background: filtroVistaPrevia === 'todos' ? '#1f2d47' : '#101625',
                          border: '1px solid #2a3b5c',
                          color: '#f8fafc',
                          padding: '4px 10px',
                          borderRadius: 6,
                          fontSize: '0.76rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Todos ({resultadoParseo.itemsValidos.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setFiltroVistaPrevia('nuevos')}
                        style={{
                          background: filtroVistaPrevia === 'nuevos' ? 'rgba(16, 185, 129, 0.2)' : '#101625',
                          border: '1px solid rgba(16, 185, 129, 0.4)',
                          color: '#34d399',
                          padding: '4px 10px',
                          borderRadius: 6,
                          fontSize: '0.76rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Nuevos ({resultadoParseo.totalNuevos})
                      </button>
                      <button
                        type="button"
                        onClick={() => setFiltroVistaPrevia('existentes')}
                        style={{
                          background: filtroVistaPrevia === 'existentes' ? 'rgba(56, 189, 248, 0.2)' : '#101625',
                          border: '1px solid rgba(56, 189, 248, 0.4)',
                          color: '#38bdf8',
                          padding: '4px 10px',
                          borderRadius: 6,
                          fontSize: '0.76rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Existentes ({resultadoParseo.totalExistentes})
                      </button>
                      <button
                        type="button"
                        onClick={() => setFiltroVistaPrevia('cambios')}
                        style={{
                          background: filtroVistaPrevia === 'cambios' ? 'rgba(245, 158, 11, 0.2)' : '#101625',
                          border: '1px solid rgba(245, 158, 11, 0.4)',
                          color: '#fbbf24',
                          padding: '4px 10px',
                          borderRadius: 6,
                          fontSize: '0.76rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Con Variación de Precio/Costo ({resultadoParseo.totalCambiosPrecio + resultadoParseo.totalCambiosCosto})
                      </button>
                    </div>

                    <span style={{ fontSize: '0.76rem', color: '#94a3b8' }}>
                      Mostrando {itemsFiltrados.length} fila(s)
                    </span>
                  </div>

                  {/* Tabla de Vista Previa */}
                  <div
                    style={{
                      maxHeight: 280,
                      overflowY: 'auto',
                      border: '1px solid #1c273e',
                      borderRadius: 10,
                      background: '#090f1b',
                    }}
                  >
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem', textAlign: 'left' }}>
                      <thead>
                        <tr style={{ background: '#121a2c', color: '#94a3b8', borderBottom: '1px solid #1f2b45', position: 'sticky', top: 0 }}>
                          <th style={{ padding: '8px 10px' }}>Tipo</th>
                          <th style={{ padding: '8px 10px', textAlign: 'center' }}>Img</th>
                          <th style={{ padding: '8px 10px' }}>Producto</th>
                          <th style={{ padding: '8px 10px' }}>Código</th>
                          <th style={{ padding: '8px 10px' }}>Categoría</th>
                          <th style={{ padding: '8px 10px' }}>Stock</th>
                          <th style={{ padding: '8px 10px' }}>Costo</th>
                          <th style={{ padding: '8px 10px' }}>Precio Venta</th>
                          <th style={{ padding: '8px 10px' }}>Factor</th>
                        </tr>
                      </thead>
                      <tbody>
                        {itemsFiltrados.map((it, idx) => (
                          <tr
                            key={idx}
                            style={{
                              borderBottom: '1px solid rgba(255,255,255,0.04)',
                              background: idx % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.01)',
                            }}
                          >
                            <td style={{ padding: '7px 10px' }}>
                              <span
                                style={{
                                  background: it.tipo === 'nuevo' ? 'rgba(16, 185, 129, 0.2)' : 'rgba(56, 189, 248, 0.2)',
                                  color: it.tipo === 'nuevo' ? '#34d399' : '#38bdf8',
                                  padding: '2px 6px',
                                  borderRadius: 4,
                                  fontSize: '0.68rem',
                                  fontWeight: 800,
                                }}
                              >
                                {it.tipo === 'nuevo' ? 'NUEVO' : 'EXISTENTE'}
                              </span>
                            </td>
                            <td style={{ padding: '7px 10px', textAlign: 'center' }}>
                              {it.datos.imagen ? (
                                <img
                                  src={it.datos.imagen}
                                  alt=""
                                  style={{ width: 24, height: 24, objectFit: 'cover', borderRadius: 4, display: 'inline-block', border: '1px solid #334155' }}
                                  onError={(e) => { (e.currentTarget as any).style.display = 'none'; }}
                                />
                              ) : (
                                <span style={{ color: '#475569', fontSize: '0.75rem' }}>—</span>
                              )}
                            </td>
                            <td style={{ padding: '7px 10px', color: '#f8fafc', fontWeight: 600 }}>
                              {it.datos.nombre}
                            </td>
                            <td style={{ padding: '7px 10px', color: '#94a3b8', fontFamily: 'monospace' }}>
                              {it.datos.codigo_barras || '—'}
                            </td>
                            <td style={{ padding: '7px 10px', color: '#cbd5e1' }}>
                              {it.datos.categoria || 'General'}
                            </td>
                            <td style={{ padding: '7px 10px', color: '#f8fafc' }}>
                              {it.datos.stock !== undefined ? it.datos.stock : '—'}
                            </td>
                            <td style={{ padding: '7px 10px' }}>
                              {it.diferencias.costoNuevo !== undefined ? (
                                <span style={{ color: '#fbbf24', fontWeight: 700 }}>
                                  RD$ {it.diferencias.costoAnterior?.toFixed(2)} ➔ {it.diferencias.costoNuevo?.toFixed(2)}
                                </span>
                              ) : (
                                <span style={{ color: '#cbd5e1' }}>
                                  RD$ {Number(it.datos.costo ?? 0).toFixed(2)}
                                </span>
                              )}
                            </td>
                            <td style={{ padding: '7px 10px' }}>
                              {it.diferencias.precioNuevo !== undefined ? (
                                <span style={{ color: '#34d399', fontWeight: 700 }}>
                                  RD$ {it.diferencias.precioAnterior?.toFixed(2)} ➔ {it.diferencias.precioNuevo?.toFixed(2)}
                                </span>
                              ) : (
                                <span style={{ color: '#f8fafc', fontWeight: 700 }}>
                                  RD$ {Number(it.datos.precio ?? 0).toFixed(2)}
                                </span>
                              )}
                            </td>
                            <td style={{ padding: '7px 10px', color: '#94a3b8' }}>
                              {it.datos.factor_compra && it.datos.factor_compra > 1 ? `x${it.datos.factor_compra}` : '1'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Botón de Confirmación de Importación */}
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 4 }}>
                    <button
                      type="button"
                      onClick={resetImport}
                      style={{
                        background: '#151e32',
                        border: '1px solid #283756',
                        color: '#cbd5e1',
                        padding: '10px 18px',
                        borderRadius: 10,
                        fontSize: '0.86rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Cancelar
                    </button>

                    <button
                      type="button"
                      onClick={ejecutarImportacion}
                      disabled={importando}
                      style={{
                        background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                        border: 'none',
                        color: '#ffffff',
                        padding: '10px 22px',
                        borderRadius: 10,
                        fontSize: '0.88rem',
                        fontWeight: 800,
                        cursor: importando ? 'not-allowed' : 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        boxShadow: '0 4px 15px rgba(16, 185, 129, 0.4)',
                        opacity: importando ? 0.7 : 1,
                      }}
                    >
                      {importando ? (
                        <>
                          <RefreshCw className="animate-spin" size={16} />
                          <span>Aplicando cambios y auditando...</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 size={16} />
                          <span>Confirmar e Importar {resultadoParseo.itemsValidos.length} Productos</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════════
              PESTAÑA 2: EXPORTAR CATÁLOGO A EXCEL
              ══════════════════════════════════════════════════════════════ */}
          {activeTab === 'exportar' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div
                style={{
                  background: 'linear-gradient(135deg, rgba(56, 189, 248, 0.1) 0%, rgba(14, 21, 38, 0.6) 100%)',
                  border: '1px solid rgba(56, 189, 248, 0.28)',
                  borderRadius: 14,
                  padding: '18px 20px',
                }}
              >
                <h3 style={{ margin: '0 0 6px', color: '#f8fafc', fontSize: '1.05rem', fontWeight: 800 }}>
                  Exportar Inventario Completo a Archivo .xlsx
                </h3>
                <p style={{ margin: 0, color: '#94a3b8', fontSize: '0.84rem' }}>
                  Genera una hoja de cálculo profesional con todas las columnas del catálogo más una segunda hoja de
                  Resumen Ejecutivo con valorización de stock y métricas financieras.
                </p>
              </div>

              {/* Resumen de lo que se descargará */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                  gap: 12,
                }}
              >
                <div style={{ background: '#0e1526', border: '1px solid #1f2b45', borderRadius: 12, padding: '14px' }}>
                  <div style={{ color: '#94a3b8', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase' }}>
                    Productos a Exportar
                  </div>
                  <div style={{ fontSize: '1.4rem', fontWeight: 900, color: '#f8fafc', marginTop: 2 }}>
                    {products.length} artículos
                  </div>
                </div>

                <div style={{ background: '#0e1526', border: '1px solid #1f2b45', borderRadius: 12, padding: '14px' }}>
                  <div style={{ color: '#94a3b8', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase' }}>
                    Unidades Totales
                  </div>
                  <div style={{ fontSize: '1.4rem', fontWeight: 900, color: '#f8fafc', marginTop: 2 }}>
                    {totalStockActual.toFixed(0)} unds
                  </div>
                </div>

                <div style={{ background: '#0e1526', border: '1px solid #1f2b45', borderRadius: 12, padding: '14px' }}>
                  <div style={{ color: '#38bdf8', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase' }}>
                    Valor en Stock (Costo)
                  </div>
                  <div style={{ fontSize: '1.4rem', fontWeight: 900, color: '#38bdf8', marginTop: 2 }}>
                    RD$ {totalValorCosto.toLocaleString('es-DO', { minimumFractionDigits: 2 })}
                  </div>
                </div>

                <div style={{ background: '#0e1526', border: '1px solid #1f2b45', borderRadius: 12, padding: '14px' }}>
                  <div style={{ color: '#34d399', fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase' }}>
                    Valor Estimado Venta
                  </div>
                  <div style={{ fontSize: '1.4rem', fontWeight: 900, color: '#34d399', marginTop: 2 }}>
                    RD$ {totalValorVenta.toLocaleString('es-DO', { minimumFractionDigits: 2 })}
                  </div>
                </div>
              </div>

              {/* Contenido de las Hojas */}
              <div
                style={{
                  background: '#0e1526',
                  border: '1px solid #1f2b45',
                  borderRadius: 12,
                  padding: '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                }}
              >
                <h4 style={{ margin: 0, color: '#e2e8f0', fontSize: '0.86rem', fontWeight: 800 }}>
                  📋 Estructura del Archivo Generado:
                </h4>

                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                  <div style={{ flex: 1, minWidth: 260, background: '#121a2d', padding: '12px 14px', borderRadius: 10, border: '1px solid #1e2a44' }}>
                    <strong style={{ color: '#38bdf8', fontSize: '0.82rem', display: 'block', marginBottom: 4 }}>
                      📄 Hoja 1: Catálogo de Productos
                    </strong>
                    <p style={{ margin: 0, color: '#94a3b8', fontSize: '0.76rem', lineHeight: 1.4 }}>
                      21 columnas con datos maestros: ID, Nombre, Barras, Categoría, Subcategoría, Marca, Departamento,
                      Medida, Stock Actual, Mínimo, Máximo, Costo Unitario, Precios de Venta, Unidades y Factores de Compra/Venta, Estado y Ubicación.
                    </p>
                  </div>

                  <div style={{ flex: 1, minWidth: 260, background: '#121a2d', padding: '12px 14px', borderRadius: 10, border: '1px solid #1e2a44' }}>
                    <strong style={{ color: '#34d399', fontSize: '0.82rem', display: 'block', marginBottom: 4 }}>
                      📊 Hoja 2: Resumen de Inventario
                    </strong>
                    <p style={{ margin: 0, color: '#94a3b8', fontSize: '0.76rem', lineHeight: 1.4 }}>
                      Fecha y hora de exportación, totalización física, valorización del capital retenido, proyección de ganancias brutas, margen de utilidad y desglose de artículos críticos o agotados.
                    </p>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 10 }}>
                <button
                  type="button"
                  onClick={ejecutarExportacion}
                  style={{
                    background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                    border: 'none',
                    color: '#ffffff',
                    padding: '12px 26px',
                    borderRadius: 10,
                    fontSize: '0.94rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    boxShadow: '0 4px 15px rgba(2, 132, 199, 0.4)',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <Download size={18} />
                  <span>Descargar Inventario Completo (.xlsx)</span>
                </button>
              </div>
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════════
              PESTAÑA 3: DESCARGAR PLANTILLA OFICIAL
              ══════════════════════════════════════════════════════════════ */}
          {activeTab === 'plantilla' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div
                style={{
                  background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.1) 0%, rgba(14, 21, 38, 0.6) 100%)',
                  border: '1px solid rgba(245, 158, 11, 0.28)',
                  borderRadius: 14,
                  padding: '18px 20px',
                }}
              >
                <h3 style={{ margin: '0 0 6px', color: '#f8fafc', fontSize: '1.05rem', fontWeight: 800 }}>
                  Plantilla Oficial Preconfigurada de Colmapp
                </h3>
                <p style={{ margin: 0, color: '#94a3b8', fontSize: '0.84rem' }}>
                  Descarga el archivo modelo diseñado específicamente para colmados, listo para abrir en Microsoft Excel, Google Sheets o LibreOffice.
                </p>
              </div>

              {/* Guía Rápida de Factores */}
              <div
                style={{
                  background: '#0e1526',
                  border: '1px solid #1f2b45',
                  borderRadius: 12,
                  padding: '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#fbbf24' }}>
                  <HelpCircle size={18} />
                  <h4 style={{ margin: 0, fontSize: '0.88rem', fontWeight: 800 }}>
                    ¿Cómo funciona el Factor de Compra en la plantilla?
                  </h4>
                </div>

                <p style={{ margin: 0, color: '#cbd5e1', fontSize: '0.82rem', lineHeight: 1.5 }}>
                  En los colmados, la mayoría de los productos se compran al mayor (caja o paquete) pero se venden por unidad.
                  La plantilla oficial incluye columnas preparadas para automatizar esta conversión:
                </p>

                <div
                  style={{
                    background: '#121a2d',
                    padding: '12px 14px',
                    borderRadius: 10,
                    border: '1px solid #1e2a44',
                    fontSize: '0.8rem',
                    color: '#e2e8f0',
                  }}
                >
                  <p style={{ margin: '0 0 6px' }}>
                    📦 <strong>Ejemplo Caja de Afeitadoras de 36 unidades:</strong>
                  </p>
                  <ul style={{ margin: 0, paddingLeft: 20, color: '#94a3b8' }}>
                    <li>
                      <strong style={{ color: '#f8fafc' }}>Unidad de Compra:</strong> Paquete
                    </li>
                    <li>
                      <strong style={{ color: '#f8fafc' }}>Factor de Compra:</strong> 36
                    </li>
                    <li>
                      <strong style={{ color: '#f8fafc' }}>Unidad de Venta:</strong> Unidad
                    </li>
                    <li>
                      <strong style={{ color: '#f8fafc' }}>Costo Unitario (RD$):</strong> Costo individual (RD$ 20.28 por afeitadora)
                    </li>
                    <li>
                      <strong style={{ color: '#f8fafc' }}>Precio de Venta (RD$):</strong> Precio individual (RD$ 30.00 por afeitadora)
                    </li>
                  </ul>
                </div>

                <div
                  style={{
                    background: '#121a2d',
                    padding: '12px 14px',
                    borderRadius: 10,
                    border: '1px solid #1e2a44',
                    fontSize: '0.8rem',
                    color: '#e2e8f0',
                  }}
                >
                  <p style={{ margin: '0 0 4px', color: '#38bdf8', fontWeight: 800 }}>
                    🖼️ <strong>Nueva Columna: "URL de la Imagen"</strong>
                  </p>
                  <p style={{ margin: 0, color: '#94a3b8', fontSize: '0.8rem', lineHeight: 1.5 }}>
                    La plantilla ahora incluye la columna <strong style={{ color: '#f8fafc' }}>URL de la Imagen</strong> al final. Puedes pegar enlaces web (ej: <em>https://images.unsplash.com/...</em> o <em>/assets/products/...</em>) para que las fotos de tus productos aparezcan directamente en el Punto de Venta al importar.
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 10 }}>
                <button
                  type="button"
                  onClick={ejecutarDescargaPlantilla}
                  style={{
                    background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                    border: 'none',
                    color: '#ffffff',
                    padding: '12px 26px',
                    borderRadius: 10,
                    fontSize: '0.94rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    boxShadow: '0 4px 15px rgba(245, 158, 11, 0.4)',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <FileDown size={18} />
                  <span>Descargar Plantilla Oficial (.xlsx)</span>
                </button>
              </div>
            </div>
          )}

          {/* ══════════════════════════════════════════════════════════════
              PESTAÑA 3: RESPALDO AUTOMÁTICO EN LA NUBE (DRIVE / DROPBOX)
              ══════════════════════════════════════════════════════════════ */}
          {activeTab === 'respaldo' && (
            <CloudBackupConfigTab products={products} onToast={onToast} />
          )}
        </div>
      </div>
    </div>
  );
};
