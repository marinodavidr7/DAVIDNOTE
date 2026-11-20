import React, { useEffect, useRef, useState } from 'react';
import { normalizarUrlImagen } from '../../utils/imageUtils.ts';
import BuscaSelect from './BuscaSelect.tsx';

export interface ErpProducto {
  id: number;
  nombre: string;
  codigo_barras?: string;
  descripcion?: string;
  departamento?: string;
  categoria?: string;
  subcategoria?: string;
  marca?: string;
  precio: number;
  precio_mayorista?: number;
  pack_cantidad?: number;
  pack_precio?: number;
  costo: number;
  costo_bruto?: number;
  stock: number;
  stock_minimo?: number;
  stock_maximo?: number;
  ubicacion?: string;
  proveedor_default?: number | string | null;
  unidad_medida?: string;
  unidad_compra?: string;
  factor_compra?: number;
  unidad_venta?: string;
  factor_venta?: number;
  usa_envase?: boolean | number | string;
  botellas_por_huacal?: number;
  costo_huacal?: number;
  costo_botella?: number;
  costo_envase?: number;
  estado?: 'Activo' | 'Inactivo' | string;
  imagen?: string;
}

export const parsePrecioDecimal = (val: string | number | undefined): number => {
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  if (!val) return 0;
  const clean = String(val).replace(/,/g, '.').trim();
  const num = parseFloat(clean);
  return isNaN(num) ? 0 : num;
};

export const formatPrecioVisual = (val: number | string | undefined): string => {
  const num = typeof val === 'number' ? val : parsePrecioDecimal(val);
  if (num === 0) return '0.00';
  const tieneFraccionLarga = (num * 100) % 1 !== 0;
  return tieneFraccionLarga ? String(num) : num.toFixed(2);
};

export interface ErpCategoriaConfig {
  id?: string | number;
  nombre: string;
  departamento?: string;
  subcategorias?: string[];
  marcas?: string[];
  activa?: boolean;
  estado?: 'Activo' | 'Inactivo' | string;
}

export interface ErpProveedor {
  id: number;
  nombre: string;
  rnc?: string;
  telefono?: string;
  email?: string;
  direccion?: string;
  estado?: string;
}

interface ProductFormModalProps {
  open: boolean;
  initialProduct: ErpProducto | null;
  categorias: ErpCategoriaConfig[];
  departamentos: string[];
  proveedores?: ErpProveedor[];
  onClose: () => void;
  onSave: (data: Partial<ErpProducto>) => Promise<boolean | void> | boolean | void;
  onOpenScanner: (onCode: (code: string) => void) => void;
}

const UNIDADES_MEDIDA = [
  'Unidad',
  'Libra',
  'Kg',
  'Caja',
  'Paquete',
  'Six Pack',
  'Fardo',
  'Saco',
  'Litro',
  'Galón',
];
const UBICACIONES_SUGERIDAS = [
  'A-01', 'A-02', 'A-03', 'A-04',
  'B-01', 'B-02', 'B-03', 'B-04',
  'C-01', 'C-02', 'C-03', 'C-04',
  'D-01', 'D-02', 'D-03', 'D-04',
];

export const ProductFormModal: React.FC<ProductFormModalProps> = ({
  open,
  initialProduct,
  categorias,
  departamentos,
  proveedores = [],
  onClose,
  onSave,
  onOpenScanner,
}) => {
  // 1. Información Principal
  const [nombre, setNombre] = useState('');
  const [estado, setEstado] = useState<'Activo' | 'Inactivo'>('Activo');
  const [codigoBarras, setCodigoBarras] = useState('');
  const [descripcion, setDescripcion] = useState('');

  // 2. Clasificación
  const [departamento, setDepartamento] = useState('');
  const [categoria, setCategoria] = useState('');
  const [subcategoria, setSubcategoria] = useState('');
  const [marca, setMarca] = useState('');
  const [unidadMedida, setUnidadMedida] = useState('Unidad');
  const [clasifSearch, setClasifSearch] = useState('');

  // 3. Envases Compuestos
  const [usaEnvase, setUsaEnvase] = useState(false);
  const [botellasHuacal, setBotellasHuacal] = useState('0');
  const [costoHuacal, setCostoHuacal] = useState('0');
  const [costoBotella, setCostoBotella] = useState('0');

  // 4. Unidades de Venta y Compra
  const [unidadCompra, setUnidadCompra] = useState('Unidad');
  const [factorCompra, setFactorCompra] = useState('1');
  const [unidadVenta, setUnidadVenta] = useState('Unidad');
  const [factorVenta, setFactorVenta] = useState('1');

  // 5. Inventario y Precios
  const [stock, setStock] = useState('0');
  const [stockMinimo, setStockMinimo] = useState('5');
  const [stockMaximo, setStockMaximo] = useState('0');
  const [ubicacion, setUbicacion] = useState('');
  const [proveedorDefault, setProveedorDefault] = useState<string>('');
  const [costoBruto, setCostoBruto] = useState('0');
  const [costoUnitario, setCostoUnitario] = useState('0');
  const [precioVenta, setPrecioVenta] = useState('0');
  const [precioCaja, setPrecioCaja] = useState('0');
  const [packCantidad, setPackCantidad] = useState('');
  const [packPrecio, setPackPrecio] = useState('');

  // 6. Imagen del Producto
  const [imagenUrl, setImagenUrl] = useState('');
  const [uploadingImg, setUploadingImg] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const populateFromProduct = (p: ErpProducto) => {
    setNombre(p.nombre || '');
    setEstado(p.estado === 'Inactivo' ? 'Inactivo' : 'Activo');
    setCodigoBarras(p.codigo_barras || '');
    setDescripcion(p.descripcion || '');
    setDepartamento(p.departamento || '');
    setCategoria(p.categoria || 'General');
    setSubcategoria(p.subcategoria || '');
    setMarca(p.marca || '');
    setUnidadMedida(p.unidad_medida || 'Unidad');

    setUsaEnvase(Boolean(p.usa_envase && p.usa_envase !== '0' && p.usa_envase !== 0));
    setBotellasHuacal(String(p.botellas_por_huacal ?? 0));
    setCostoHuacal(String(p.costo_huacal ?? 0));
    setCostoBotella(String(p.costo_botella ?? 0));

    setUnidadCompra(p.unidad_compra || 'Unidad');
    setFactorCompra(String(p.factor_compra ?? 1));
    setUnidadVenta(p.unidad_venta || 'Unidad');
    setFactorVenta(String(p.factor_venta ?? 1));

    setStock(String(p.stock ?? 0));
    setStockMinimo(String(p.stock_minimo ?? 5));
    setStockMaximo(String(p.stock_maximo ?? 0));
    setUbicacion(p.ubicacion || '');
    setProveedorDefault(p.proveedor_default ? String(p.proveedor_default) : '');

    const cUnit = Number(p.costo ?? 0);
    const fComp = Number(p.factor_compra ?? 1) || 1;
    const cBruto = Number(p.costo_bruto ?? cUnit * fComp);
    setCostoUnitario(formatPrecioVisual(cUnit));
    setCostoBruto(formatPrecioVisual(cBruto));

    const pUnit = Number(p.precio ?? 0);
    const fVent = Number(p.factor_venta ?? 1) || 1;
    const pMay = Number(p.precio_mayorista ?? pUnit * fVent);
    setPrecioVenta(formatPrecioVisual(pUnit));
    setPrecioCaja(formatPrecioVisual(pMay));

    setPackCantidad(p.pack_cantidad ? String(p.pack_cantidad) : '');
    setPackPrecio(p.pack_precio ? formatPrecioVisual(p.pack_precio) : '');

    setImagenUrl(p.imagen || '');
  };

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    if (initialProduct) {
      populateFromProduct(initialProduct);
    } else {
      setNombre('');
      setEstado('Activo');
      setCodigoBarras('');
      setDescripcion('');
      setDepartamento('');
      setCategoria(categorias[0]?.nombre || 'General');
      setSubcategoria('');
      setMarca('');
      setUnidadMedida('Unidad');

      setUsaEnvase(false);
      setBotellasHuacal('0');
      setCostoHuacal('0');
      setCostoBotella('0');

      setUnidadCompra('Unidad');
      setFactorCompra('1');
      setUnidadVenta('Unidad');
      setFactorVenta('1');

      setStock('0');
      setStockMinimo('5');
      setStockMaximo('0');
      setUbicacion('');
      setProveedorDefault('');
      setCostoBruto('0');
      setCostoUnitario('0');
      setPrecioVenta('0');
      setPrecioCaja('0');
      setPackCantidad('');
      setPackPrecio('');
      setImagenUrl('');
    }
  }, [open, initialProduct]);

  // Listener para escaneos desde la Pistola Móvil o escáner externo mientras la ficha está abierta
  useEffect(() => {
    const handleRemoteBarcode = (e: any) => {
      const code = e?.detail?.code;
      if (code) {
        setCodigoBarras(String(code).trim());
      }
    };
    window.addEventListener('colmapp_set_barcode', handleRemoteBarcode);
    return () => window.removeEventListener('colmapp_set_barcode', handleRemoteBarcode);
  }, []);

  if (!open) return null;

  const generateRandomBarcode = () => {
    const random12 = '746' + Math.floor(100000000 + Math.random() * 900000000).toString();
    setCodigoBarras(random12);
  };

  // Sincronización automática de Costo Bruto <-> Costo Unitario según Factor de Compra
  const handleCostoBrutoChange = (val: string) => {
    setCostoBruto(val);
    const bruto = parsePrecioDecimal(val);
    const factor = Math.max(1, parsePrecioDecimal(factorCompra) || 1);
    const u = bruto / factor;
    setCostoUnitario((u * 100) % 1 === 0 ? u.toFixed(2) : String(Math.round(u * 10000) / 10000));
  };

  const handleCostoUnitarioChange = (val: string) => {
    setCostoUnitario(val);
    const unit = parsePrecioDecimal(val);
    const factor = Math.max(1, parsePrecioDecimal(factorCompra) || 1);
    const b = unit * factor;
    setCostoBruto((b * 100) % 1 === 0 ? b.toFixed(2) : String(Math.round(b * 10000) / 10000));
  };

  // Sincronización de Precio Venta <-> Precio Caja según Factor de Venta
  const handlePrecioVentaChange = (val: string) => {
    setPrecioVenta(val);
    const unit = parsePrecioDecimal(val);
    const factor = Math.max(1, parsePrecioDecimal(factorVenta) || 1);
    if (factor > 1) {
      const m = unit * factor;
      setPrecioCaja((m * 100) % 1 === 0 ? m.toFixed(2) : String(Math.round(m * 10000) / 10000));
    }
  };

  const comprimirImagenProducto = (file: File): Promise<string> => {
    const leerDirecto = () =>
      new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

    if (file.type === 'image/svg+xml' || (file.size <= 35 * 1024 && (file.type === 'image/webp' || file.type === 'image/jpeg'))) {
      return leerDirecto();
    }

    return new Promise<string>((resolve) => {
      const objectUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(objectUrl);
        try {
          const maxDim = 480;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const ratio = Math.min(maxDim / width, maxDim / height);
            width = Math.max(1, Math.round(width * ratio));
            height = Math.max(1, Math.round(height * ratio));
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            void leerDirecto().then(resolve).catch(() => resolve(''));
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          const webpUrl = canvas.toDataURL('image/webp', 0.78);
          if (webpUrl && webpUrl.startsWith('data:image/webp')) {
            resolve(webpUrl);
            return;
          }
          resolve(canvas.toDataURL('image/jpeg', 0.78));
        } catch {
          void leerDirecto().then(resolve).catch(() => resolve(''));
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        void leerDirecto().then(resolve).catch(() => resolve(''));
      };
      img.src = objectUrl;
    });
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingImg(true);
    try {
      const dataUrl = await comprimirImagenProducto(file);
      if (dataUrl) {
        setImagenUrl(dataUrl);
      }
    } finally {
      setUploadingImg(false);
    }
  };

  const costoNum = parsePrecioDecimal(costoUnitario);
  const precioNum = parsePrecioDecimal(precioVenta);
  const ganancia = precioNum - costoNum;
  const margenPct = precioNum > 0 ? Math.round(((precioNum - costoNum) / precioNum) * 100) : 0;

  const currentCatObj = categorias.find((c) => c.nombre === categoria);
  const subcategoriasOpts = Array.from(
    new Set([...(currentCatObj?.subcategorias || []), ...(subcategoria ? [subcategoria] : [])])
  );
  const marcasOpts = Array.from(
    new Set([...(currentCatObj?.marcas || []), ...(marca ? [marca] : [])])
  );
  const categoriasNames = Array.from(
    new Set(['General', ...categorias.map((c) => c.nombre), ...(categoria ? [categoria] : [])].filter(Boolean))
  );
  const departamentosNames = Array.from(
    new Set([...departamentos, ...(departamento ? [departamento] : [])].filter(Boolean))
  );

  // Búsqueda inteligente: filtra los cinco controles de clasificación en vivo
  const normStr = (v: string) =>
    String(v || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
  const clasifQ = normStr(clasifSearch);
  const matchClasif = (v: string) => !clasifQ || normStr(v).includes(clasifQ);
  const departamentosFiltrados = departamentosNames.filter(matchClasif);
  const categoriasFiltradas = categoriasNames.filter(matchClasif);
  const subcategoriasFiltradas = subcategoriasOpts.filter(matchClasif);
  const marcasFiltradas = marcasOpts.filter(matchClasif);
  const UNIDADES_MEDIDA_FILTRADAS = UNIDADES_MEDIDA.filter(matchClasif);
  const clasifResultados =
    departamentosFiltrados.length +
    categoriasFiltradas.length +
    subcategoriasFiltradas.length +
    marcasFiltradas.length +
    UNIDADES_MEDIDA_FILTRADAS.length;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!nombre.trim()) {
      setFormError('El nombre del producto es obligatorio.');
      return;
    }
    if (!categoria.trim()) {
      setFormError('La categoría del producto es obligatoria.');
      return;
    }
    if (precioNum <= 0) {
      setFormError('El precio de venta debe ser mayor a 0.');
      return;
    }
    const finalCat = categoria.trim() || 'General';
    setSaving(true);
    try {
      const ok = await onSave({
        id: initialProduct?.id,
        nombre: nombre.trim(),
        estado,
        codigo_barras: codigoBarras.trim(),
        descripcion: descripcion.trim(),
        departamento,
        categoria: finalCat,
        subcategoria,
        marca,
        unidad_medida: unidadMedida,
        usa_envase: usaEnvase ? 1 : 0,
        botellas_por_huacal: parseInt(botellasHuacal, 10) || 0,
        costo_huacal: parsePrecioDecimal(costoHuacal),
        costo_botella: parsePrecioDecimal(costoBotella),
        unidad_compra: unidadCompra,
        factor_compra: parsePrecioDecimal(factorCompra) || 1,
        unidad_venta: unidadVenta,
        factor_venta: parsePrecioDecimal(factorVenta) || 1,
        stock: stock.trim() === '' ? 0 : Math.max(0, parsePrecioDecimal(stock)),
        stock_minimo: stockMinimo.trim() === '' ? 0 : Math.max(0, parsePrecioDecimal(stockMinimo)),
        stock_maximo: stockMaximo.trim() === '' ? 0 : Math.max(0, parsePrecioDecimal(stockMaximo)),
        ubicacion: ubicacion.trim(),
        proveedor_default: proveedorDefault ? Number(proveedorDefault) : null,
        costo_bruto: parsePrecioDecimal(costoBruto),
        costo: costoNum,
        precio: precioNum,
        precio_mayorista: parsePrecioDecimal(precioCaja),
        pack_cantidad: parsePrecioDecimal(packCantidad) > 0 ? parsePrecioDecimal(packCantidad) : undefined,
        pack_precio: parsePrecioDecimal(packPrecio) > 0 ? parsePrecioDecimal(packPrecio) : undefined,
        imagen: imagenUrl.trim(),
      });
      if (ok !== false) {
        onClose();
      } else {
        setFormError('No se pudo guardar el producto. Verifica los campos.');
      }
    } catch (err: any) {
      setFormError(err?.message || 'Error al guardar el producto.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop-tsx" onClick={onClose}>
      <div className="modal-card-tsx" style={{ maxWidth: 1080 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header-tsx">
          <h2>{initialProduct ? `✏️ Editar Producto #${initialProduct.id}` : '➕ Nuevo Producto'}</h2>
          <button type="button" className="icon-close-btn" onClick={onClose}>
            ✕
          </button>
        </div>

        {formError && (
          <div
            style={{
              background: 'rgba(239, 68, 68, 0.15)',
              border: '1px solid rgba(239, 68, 68, 0.4)',
              color: '#fca5a5',
              padding: '10px 14px',
              borderRadius: 10,
              marginBottom: 14,
              fontSize: '0.88rem',
              fontWeight: 700,
            }}
          >
            ⚠️ {formError}
          </div>
        )}

        <form onSubmit={handleSubmit} className="pf-grid-tsx">
          {/* ══════════════ COLUMNA IZQUIERDA ══════════════ */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* 1. INFORMACIÓN PRINCIPAL */}
            <div className="pf-section-card">
              <div className="pf-section-title">🏷️ Información Principal</div>

              <div className="floating-group">
                <input
                  type="text"
                  className="floating-input"
                  placeholder=" "
                  required
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                />
                <label className="floating-label">Nombre del Producto *</label>
              </div>

              <div className="segmented-row">
                <button
                  type="button"
                  className={`seg-btn ${estado === 'Activo' ? 'active' : ''}`}
                  onClick={() => setEstado('Activo')}
                >
                  🟢 Activo
                </button>
                <button
                  type="button"
                  className={`seg-btn ${estado === 'Inactivo' ? 'active' : ''}`}
                  onClick={() => setEstado('Inactivo')}
                >
                  ⚪ Inactivo
                </button>
              </div>

              <div className="floating-group has-actions">
                <input
                  type="text"
                  className="floating-input"
                  placeholder=" "
                  value={codigoBarras}
                  onChange={(e) => setCodigoBarras(e.target.value)}
                />
                <label className="floating-label">Código de Barras</label>
                <div className="input-actions-right">
                  <button
                    type="button"
                    className="action-chip-btn scan-chip"
                    title="Escanear código con cámara"
                    onClick={() => onOpenScanner((code) => setCodigoBarras(code))}
                  >
                    📷
                  </button>
                  <button
                    type="button"
                    className="action-chip-btn"
                    title="Generar código automático"
                    onClick={generateRandomBarcode}
                  >
                    🎲
                  </button>
                </div>
              </div>

              <div className="floating-group">
                <textarea
                  className="floating-input floating-textarea"
                  placeholder=" "
                  rows={3}
                  value={descripcion}
                  onChange={(e) => setDescripcion(e.target.value)}
                />
                <label className="floating-label">Descripción (admite saltos de línea)</label>
              </div>
            </div>

            {/* 2. CLASIFICACIÓN */}
            <div className="pf-classif-card">
              <div className="pf-classif-header">
                <div className="pf-classif-icon" aria-hidden="true">🗂️</div>
                <div className="pf-classif-heading">
                  <div className="pf-classif-title">Clasificación</div>
                  <div className="pf-classif-subtitle">Cómo se busca y organiza este producto en el sistema</div>
                </div>
                {clasifQ && (
                  <div className="pf-classif-count">{clasifResultados} coincidencia{clasifResultados === 1 ? '' : 's'}</div>
                )}
              </div>

              <div className="pf-classif-search" role="search">
                <span className="pf-classif-search-icon" aria-hidden="true">🔎</span>
                <input
                  type="text"
                  className="pf-classif-search-input"
                  placeholder="Buscar departamento, categoría, subcategoría, marca o unidad…"
                  aria-label="Buscar en la clasificación"
                  value={clasifSearch}
                  onChange={(e) => setClasifSearch(e.target.value)}
                />
                {clasifSearch && (
                  <button type="button" className="pf-classif-clear" onClick={() => setClasifSearch('')} aria-label="Limpiar búsqueda">
                    ✕
                  </button>
                )}
              </div>
              {clasifQ && clasifResultados === 0 && (
                <div className="pf-classif-empty">Sin coincidencias para “{clasifSearch.trim()}” — prueba con otro término.</div>
              )}

              <div className="pf-classif-grid">
                <div className="pf-classif-field">
                  <label className="pf-classif-label" htmlFor="cf-departamento">Departamento</label>
                  <div className="pf-classif-control">
                    <BuscaSelect
                      id="cf-departamento"
                      value={departamento}
                      onChange={setDepartamento}
                      options={departamentosFiltrados}
                      placeholder="Seleccione departamento…"
                      aria-label="Departamento"
                    />
                  </div>
                </div>

                <div className="pf-classif-field">
                  <label className="pf-classif-label pf-classif-label-req" htmlFor="cf-categoria">Categoría</label>
                  <div className="pf-classif-control">
                    <BuscaSelect
                      id="cf-categoria"
                      value={categoria}
                      onChange={setCategoria}
                      options={categoriasFiltradas}
                      placeholder="Seleccione categoría…"
                      required
                      aria-label="Categoría"
                    />
                  </div>
                </div>

                <div className="pf-classif-field">
                  <label className="pf-classif-label" htmlFor="cf-subcategoria">Subcategoría</label>
                  <BuscaSelect
                    id="cf-subcategoria"
                    value={subcategoria}
                    onChange={setSubcategoria}
                    options={subcategoriasFiltradas}
                    placeholder="Libre, ej. Cuidado Corporal…"
                    allowFreeText
                    aria-label="Subcategoría"
                  />
                </div>

                <div className="pf-classif-field">
                  <label className="pf-classif-label" htmlFor="cf-marca">Marca</label>
                  <BuscaSelect
                    id="cf-marca"
                    value={marca}
                    onChange={setMarca}
                    options={marcasFiltradas}
                    placeholder="Libre, ej. Dove…"
                    allowFreeText
                    aria-label="Marca"
                  />
                </div>

                <div className="pf-classif-field pf-classif-field--wide">
                  <label className="pf-classif-label" htmlFor="cf-unidad">Unidad de Medida Base</label>
                  <div className="pf-classif-control">
                    <BuscaSelect
                      id="cf-unidad"
                      value={unidadMedida}
                      onChange={setUnidadMedida}
                      options={UNIDADES_MEDIDA_FILTRADAS}
                      placeholder="Unidad…"
                      aria-label="Unidad de Medida Base"
                    />
                  </div>
                  {['libra', 'kg', 'lb', 'kilo'].includes(unidadMedida.toLowerCase()) && (
                    <div className="pf-classif-note">
                      ⚖️ Al vender por {unidadMedida}, el POS abrirá la Balanza Digital para pedir peso o dinero (RD$).
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* 3. ENVASES COMPUESTOS */}
            <div className="pf-section-card">
              <div className="pf-section-title">♻️ Envases Compuestos</div>

              <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontWeight: 700, fontSize: '0.9rem' }}>
                <input
                  type="checkbox"
                  checked={usaEnvase}
                  onChange={(e) => setUsaEnvase(e.target.checked)}
                  style={{ width: 18, height: 18, accentColor: '#7c5cff' }}
                />
                <span>Requiere envase retornable (Botellas / Huacal)</span>
              </label>

              {usaEnvase && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 4 }}>
                  <div className="floating-group">
                    <input
                      type="number"
                      min="0"
                      className="floating-input"
                      placeholder=" "
                      value={botellasHuacal}
                      onChange={(e) => setBotellasHuacal(e.target.value)}
                    />
                    <label className="floating-label">Botellas por Huacal</label>
                  </div>

                  <div className="pf-two-cols">
                    <div className="floating-group">
                      <input
                        type="number"
                        step="any"
                        className="floating-input"
                        placeholder=" "
                        value={costoHuacal}
                        onChange={(e) => setCostoHuacal(e.target.value)}
                      />
                      <label className="floating-label">Costo Huacal ($)</label>
                    </div>

                    <div className="floating-group">
                      <input
                        type="number"
                        step="any"
                        className="floating-input"
                        placeholder=" "
                        value={costoBotella}
                        onChange={(e) => setCostoBotella(e.target.value)}
                      />
                      <label className="floating-label">Costo Botella ($)</label>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* ══════════════ COLUMNA DERECHA ══════════════ */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* 4. UNIDADES DE VENTA Y COMPRA */}
            <div className="pf-section-card">
              <div className="pf-section-title">📦 Unidades de Venta y Compra</div>

              <div className="pf-two-cols">
                <div className="floating-group">
                  <select
                    className="floating-input"
                    value={unidadCompra}
                    onChange={(e) => {
                      const val = e.target.value;
                      setUnidadCompra(val);
                      if (val === 'Six Pack' && (factorCompra === '1' || !factorCompra || factorCompra === '0')) {
                        setFactorCompra('6');
                      }
                    }}
                  >
                    {UNIDADES_MEDIDA.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                  <label className="floating-label select-lbl">Unidad de Compra</label>
                </div>

                <div className="floating-group">
                  <input
                    type="number"
                    min="1"
                    className="floating-input"
                    placeholder=" "
                    value={factorCompra}
                    onChange={(e) => setFactorCompra(e.target.value)}
                  />
                  <label className="floating-label">Factor (Und/Compra)</label>
                </div>

                <div className="floating-group">
                  <select
                    className="floating-input"
                    value={unidadVenta}
                    onChange={(e) => {
                      const val = e.target.value;
                      setUnidadVenta(val);
                      if (val === 'Six Pack' && (factorVenta === '1' || !factorVenta || factorVenta === '0')) {
                        setFactorVenta('6');
                      }
                    }}
                  >
                    {UNIDADES_MEDIDA.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                  <label className="floating-label select-lbl">Unidad de Venta</label>
                </div>

                <div className="floating-group">
                  <input
                    type="number"
                    min="1"
                    className="floating-input"
                    placeholder=" "
                    value={factorVenta}
                    onChange={(e) => setFactorVenta(e.target.value)}
                  />
                  <label className="floating-label">Factor (Und/Venta)</label>
                </div>
              </div>
            </div>

            {/* 5. INVENTARIO Y PRECIOS */}
            <div className="pf-section-card">
              <div className="pf-section-title">📈 Inventario y Precios</div>

              <div className="floating-group">
                <input
                  type="number"
                  step="any"
                  min="0"
                  className="floating-input"
                  placeholder=" "
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                />
                <label className="floating-label">Stock Actual (puede ser 0)</label>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 4, fontSize: '0.74rem', color: '#94a3b8' }}>
                  <span>📦 Puedes dejar el stock en <strong>0</strong> si aún no tienes mercancía en el colmado.</span>
                  {stock !== '0' && (
                    <button
                      type="button"
                      onClick={() => setStock('0')}
                      style={{
                        background: 'rgba(255,255,255,0.08)',
                        border: '1px solid rgba(255,255,255,0.15)',
                        color: '#cbd5e1',
                        borderRadius: 4,
                        padding: '1px 6px',
                        fontSize: '0.7rem',
                        cursor: 'pointer',
                        fontWeight: 700,
                      }}
                    >
                      Poner en 0
                    </button>
                  )}
                </div>
              </div>

              <div className="pf-two-cols">
                <div className="floating-group">
                  <input
                    type="number"
                    className="floating-input"
                    placeholder=" "
                    value={stockMinimo}
                    onChange={(e) => setStockMinimo(e.target.value)}
                  />
                  <label className="floating-label">Stock Mínimo</label>
                </div>

                <div className="floating-group">
                  <input
                    type="number"
                    className="floating-input"
                    placeholder=" "
                    value={stockMaximo}
                    onChange={(e) => setStockMaximo(e.target.value)}
                  />
                  <label className="floating-label">Stock Máximo</label>
                </div>
              </div>

              <div className="floating-group">
                <input
                  type="text"
                  list="tsx_ubicacion_sugerencias"
                  className="floating-input"
                  placeholder=" "
                  value={ubicacion}
                  onChange={(e) => setUbicacion(e.target.value)}
                />
                <label className="floating-label">Ubicación en Almacén (Ej: A-01)</label>
                <datalist id="tsx_ubicacion_sugerencias">
                  {UBICACIONES_SUGERIDAS.map((ub) => (
                    <option key={ub} value={ub} />
                  ))}
                </datalist>
              </div>

              <div className="floating-group">
                <select
                  className="floating-input"
                  value={proveedorDefault}
                  onChange={(e) => setProveedorDefault(e.target.value)}
                >
                  <option value="">Seleccione Proveedor</option>
                  {proveedores.map((pr) => (
                    <option key={pr.id} value={String(pr.id)}>
                      {pr.nombre}
                    </option>
                  ))}
                </select>
                <label className="floating-label select-lbl">Proveedor</label>
              </div>

              <div className="pf-two-cols">
                <div className="floating-group">
                  <input
                    type="text"
                    inputMode="decimal"
                    className="floating-input"
                    placeholder=" "
                    value={costoBruto}
                    onChange={(e) => handleCostoBrutoChange(e.target.value.replace(/[^0-9.,]/g, ''))}
                  />
                  <label className="floating-label">Costo Bruto ($)</label>
                </div>

                <div className="floating-group">
                  <input
                    type="text"
                    inputMode="decimal"
                    className="floating-input"
                    placeholder=" "
                    value={costoUnitario}
                    onChange={(e) => handleCostoUnitarioChange(e.target.value.replace(/[^0-9.,]/g, ''))}
                  />
                  <label className="floating-label">Costo Unitario ($)</label>
                </div>

                <div className="floating-group">
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    className="floating-input"
                    placeholder=" "
                    value={precioVenta}
                    onChange={(e) => handlePrecioVentaChange(e.target.value.replace(/[^0-9.,]/g, ''))}
                  />
                  <label className="floating-label">Precio Venta ($) *</label>
                  <span className="text-[10px] text-slate-400 mt-0.5 block pl-1">
                    Soporta decimales libres como 3.3333 o 3,3333
                  </span>
                </div>

                <div className="floating-group">
                  <input
                    type="text"
                    inputMode="decimal"
                    className="floating-input"
                    placeholder=" "
                    value={precioCaja}
                    onChange={(e) => setPrecioCaja(e.target.value.replace(/[^0-9.,]/g, ''))}
                  />
                  <label className="floating-label">Precio Caja / Mayorista ($)</label>
                </div>
              </div>

              {/* OFERTA POR LOTE / CANTIDAD (ej: 3 por 10 pesos) */}
              <div className="mt-3 p-3.5 bg-gradient-to-r from-purple-50/90 to-indigo-50/90 border border-purple-200 rounded-2xl">
                <div className="flex items-center justify-between mb-1.5">
                  <div className="flex items-center gap-1.5">
                    <span className="text-base">🏷️</span>
                    <span className="text-xs font-black text-purple-950 uppercase tracking-wide">
                      Venta por Lote / Oferta (ej. 3 por RD$ 10)
                    </span>
                  </div>
                  {parsePrecioDecimal(packCantidad) > 0 && parsePrecioDecimal(packPrecio) > 0 && (
                    <span className="text-[10px] font-black text-purple-700 bg-purple-200/80 px-2 py-0.5 rounded-full shadow-xs">
                      ✓ Activa en POS
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-purple-800 mb-2.5 leading-snug">
                  Configura promociones como <strong>3 unidades por 10 pesos</strong>, <strong>2 por 15</strong>, etc. El POS aplicará automáticamente el precio exacto del lote al registrar esa cantidad.
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-extrabold text-purple-900 uppercase mb-1">
                      Cantidad del Lote
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="Ej: 3"
                      value={packCantidad}
                      onChange={(e) => setPackCantidad(e.target.value.replace(/[^0-9.,]/g, ''))}
                      className="w-full px-3 py-2 bg-white border border-purple-300 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-500 shadow-2xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-extrabold text-purple-900 uppercase mb-1">
                      Precio Total del Lote ($)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="Ej: 10.00"
                      value={packPrecio}
                      onChange={(e) => setPackPrecio(e.target.value.replace(/[^0-9.,]/g, ''))}
                      className="w-full px-3 py-2 bg-white border border-purple-300 rounded-xl text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-purple-500 shadow-2xs"
                    />
                  </div>
                </div>
                {parsePrecioDecimal(packCantidad) > 0 && parsePrecioDecimal(packPrecio) > 0 && (
                  <div className="mt-2.5 pt-2 border-t border-purple-200/90 flex flex-wrap items-center justify-between gap-1 text-[11px]">
                    <span className="text-purple-900">
                      Equivale a <strong>RD$ {(parsePrecioDecimal(packPrecio) / parsePrecioDecimal(packCantidad)).toFixed(4)}</strong> por unidad
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const unit = parsePrecioDecimal(packPrecio) / parsePrecioDecimal(packCantidad);
                        handlePrecioVentaChange(unit.toFixed(4));
                      }}
                      className="text-[10px] font-black text-indigo-700 bg-white px-2 py-0.5 rounded-lg border border-indigo-200 hover:bg-indigo-50 shadow-2xs transition cursor-pointer"
                    >
                      Copiar a Precio Venta Unitario
                    </button>
                  </div>
                )}
              </div>

              <div className="margin-pill-preview">
                <span>Ganancia: RD$ {ganancia.toFixed(2)}</span>
                <strong style={{ color: margenPct >= 20 ? '#10b981' : '#f59e0b' }}>
                  Margen: {margenPct}%
                </strong>
              </div>
            </div>

            {/* 6. IMAGEN DEL PRODUCTO */}
            <div className="pf-section-card">
              <div className="pf-section-title">📸 Imagen del Producto</div>

              <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
                <div
                  style={{
                    width: 84,
                    height: 84,
                    borderRadius: 10,
                    border: '1px dashed var(--border)',
                    background: '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    overflow: 'hidden',
                    flexShrink: 0,
                    padding: 4,
                  }}
                >
                  {imagenUrl ? (
                    <img
                      src={imagenUrl}
                      alt="Vista previa"
                      style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                    />
                  ) : (
                    <span style={{ fontSize: '1.8rem', opacity: 0.5 }}>🖼️</span>
                  )}
                </div>

                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <input
                    type="text"
                    className="floating-input"
                    style={{ padding: '10px 12px' }}
                    placeholder="Pegar URL o enlace de Google Drive / Dropbox..."
                    value={imagenUrl}
                    onChange={(e) => {
                      const normalizada = normalizarUrlImagen(e.target.value);
                      setImagenUrl(normalizada);
                    }}
                  />
                  {/* Indicador visual cuando la URL apunta al CDN de Google Drive */}
                  {imagenUrl && imagenUrl.includes('googleusercontent.com/d/') && (
                    <span style={{ fontSize: '0.74rem', color: '#16a34a' }}>✅ Enlace de Google Drive convertido automáticamente</span>
                  )}
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      className="btn-secondary-tsx"
                      style={{ flex: 1, padding: '8px 12px', fontSize: '0.84rem' }}
                      disabled={uploadingImg}
                      onClick={() => fileInputRef.current?.click()}
                    >
                      {uploadingImg ? '⏳ Subiendo...' : '📁 Subir desde PC / Teléfono'}
                    </button>
                    {imagenUrl && (
                      <button
                        type="button"
                        className="btn-secondary-tsx"
                        style={{ padding: '8px 12px', color: '#f87171' }}
                        onClick={() => setImagenUrl('')}
                        title="Quitar imagen"
                      >
                        🗑️
                      </button>
                    )}
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={handleUploadFile}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* ══════════════ ACCIONES INFERIORES ══════════════ */}
          <div className="modal-actions-tsx">
            <button type="button" className="btn-secondary-tsx" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn-primary-tsx" disabled={saving || uploadingImg}>
              {saving ? '⏳ Guardando...' : uploadingImg ? '⏳ Procesando imagen...' : '💾 Guardar Producto'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
