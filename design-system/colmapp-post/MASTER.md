# Design System Master File: Colmapp Post & Colmapp v2.2

> **LÓGICA JERÁRQUICA:** Al construir o editar una pantalla específica, consulta primero `design-system/colmapp-post/pages/[page-name].md`.
> Si dicho archivo existe, sus reglas **prevalecen** sobre este archivo Master.
> Si no existe, sigue estrictamente las especificaciones descritas en este documento.

---

**Proyecto:** Colmapp (PWA Offline-First de Fiados, Abonos y Punto de Venta para Colmados)  
**Versión:** 2.2  
**Framework / Stack:** React 19 + TypeScript + Tailwind CSS / CSS Modules (`mdrpost-pos.css`) + Lucide React  
**Plataforma Objetivo:** PWA Mobile-First (320px - 480px), Tablets (768px) y Desktop (1024px - 1440px+)  
**Diales de Diseño:** Varianza: 6/10 (Moderno y Equilibrado) | Movimiento: 4/10 (Microinteracciones táctiles suaves) | Densidad: 8/10 (Alta densidad operacional tipo Dashboard POS)

---

## 1. Principios Fundamentales de Diseño

1. **Mobile-First Nativo (100vh / 100vw):** La aplicación no debe generar barras de desplazamiento en el `body` principal (`html, body { overflow: hidden; height: 100dvh; }`). Cada vista gestiona su scroll interno con contenedores fluidos `-webkit-overflow-scrolling: touch`.
2. **Operación Táctil para Colmaderos:** Todo botón, selector o control interactivo debe tener un área de contacto mínima de **44x44 px** (`min-height: 44px; min-width: 44px;`), con respuesta háptica (`navigator.vibrate(10..25)`).
3. **Legibilidad de Precios y Balances:** Los montos monetarios en pesos dominicanos (`RD$`) nunca deben partirse en dos líneas (`white-space: nowrap !important;`), utilizando tipografía tabular o monoespaciada para alineación contable.
4. **Respeto a Áreas Seguras (Safe Areas):** Integración nativa con `env(safe-area-inset-top)` y `env(safe-area-inset-bottom)` para evitar colisiones con el notch, la cámara frontal o la barra de gestos del sistema operativo.
5. **Iconografía Vectorial Homogénea:** Prohibido usar emojis como iconos estructurales de navegación o control. Se utiliza exclusivamente la librería **Lucide React** (`lucide-react`) con grosor de trazo uniforme (`strokeWidth={2}` o `1.75`), tamaño base de 18–20px y accesibilidad (`aria-hidden="true"` en elementos decorativos).

---

## 2. Paleta de Colores y Tokens Semánticos

Colmapp opera principalmente en **Modo Oscuro Ejecutivo (Recomendado para pantallas táctiles de colmado)** con soporte para **Modo Claro Corporativo**.

### Modo Oscuro Ejecutivo (Default)

| Rol Semántico | Hex | Token CSS | Uso |
|---|---|---|---|
| **Fondo Principal** | `#0b0f19` / `#0f152a` | `--bg` / `--color-background` | Fondo global de la aplicación |
| **Superficie / Header** | `#121727` / `#1e293b` | `--surface` | Barras superiores, barras laterales y modales |
| **Superficie Secundaria** | `#182035` / `#161d31` | `--surface2` | Inputs, dropdowns y fondos de tarjetas internas |
| **Borde / Separador** | `#222d47` / `rgba(255,255,255,0.08)` | `--border` / `--color-border` | Bordes de tarjetas, divisores de tablas y pestañas |
| **Texto Primario** | `#f8fafc` | `--text` / `--color-foreground` | Títulos principales, valores numéricos de totales |
| **Texto Secundario (Muted)** | `#94a3b8` | `--text2` / `--color-muted-foreground` | Subtítulos, etiquetas de campo, metadatos |
| **Primario / Marca POS** | `#6366f1` (Indigo) | `--primary` | Botones de filtro activo, badges de escaneo |
| **Acento Éxito / Cobro** | `#10b981` (Emerald) | `--success` / `--color-accent` | Botones de Guardar, Cobrar, saldos a favor |
| **Acento Monetario** | `#38bdf8` (Cyan) | `--cyan` | Precios unitarios de catálogo, selector de cliente |
| **Alerta / Fiado Pendiente** | `#f59e0b` (Amber) | `--warning` | Deudas de clientes, alertas de stock bajo |
| **Destructivo / Peligro** | `#ef4444` (Rose) | `--danger` / `--color-destructive` | Botones de eliminar producto, deudas vencidas |

---

## 3. Tipografía y Jerarquía

- **Fuente Principal (Sans-serif):** `Inter, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`
- **Fuente Numérica / Moneda:** `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`
- **Regla Crítica de Subtítulos:** Los párrafos explicativos largos bajo los títulos de módulo (`page-subtitle-responsive`) deben permanecer ocultos en pantallas de teléfono y tablet (`display: none`), mostrándose únicamente en versión de escritorio (`@media (min-width: 1024px) { display: block; }`).

| Nivel | Tamaño | Peso | Line Height | Transformación |
|---|---|---|---|---|
| **Título de Módulo (Header)** | `1.15rem` (18.4px) | 800 (Bold) | `1.2` | Normal (con truncamiento con elipsis si excede) |
| **Total / Importe Principal** | `1.35rem` – `1.6rem` | 900 (Black) | `1.1` | Monoespaciado tabular |
| **Encabezado de Tarjeta / Card** | `0.95rem` – `1.05rem` | 700 / 800 | `1.25` | Normal |
| **Cuerpo / Textos Generales** | `0.88rem` – `0.92rem` | 500 / 600 | `1.4` | Normal |
| **Micro-etiquetas (Badges/KPIs)** | `0.65rem` – `0.72rem` | 800 | `1.0` | `uppercase`, letter-spacing `0.5px` |

---

## 4. Escala de Espaciado y Densidad (Rhythm 8dp)

| Token | Valor | Uso en Colmapp |
|---|---|---|
| `--space-xs` | `2px` – `4px` | Separación entre pastilla de categoría y texto, badges |
| `--space-sm` | `6px` – `8px` | Espacio entre iconos y texto, gap en botones de acción |
| `--space-md` | `10px` – `12px` | Padding interno de inputs táctiles y tarjetas de catálogo |
| `--space-lg` | `14px` – `16px` | Padding estándar de paneles, contenedores y barras de herramientas |
| `--space-xl` | `20px` – `24px` | Separación entre secciones de configuración |
| `--space-2xl` | `32px` | Márgenes de separación en escritorios |

---

## 5. Especificaciones de Componentes Clave

### 5.1. Barra Superior Móvil Fija (Sticky Header POS)
- **Posición:** `position: sticky; top: 0; z-index: 50;`
- **Contenido:** Icono menú hamburguesa (36x36px), Logo Colmapp Post, selector de pestañas `[🛍️ Productos] [🎫 Ticket (n)]`, buscador con lector de código y botón de filtros.
- **Comportamiento:** Permanece **100% visible e inamovible** al desplazarse por el catálogo de artículos.

### 5.2. Barra de Acción Inferior Anclada (`.erp-native-bottom-bar`)
- **Posición:** `position: sticky; bottom: 0; left: 0; right: 0; z-index: 45;`
- **Estilo:** Fondo `rgba(15, 21, 42, 0.95)` con `backdrop-filter: blur(12px)` y borde superior `1px solid #222d47`.
- **Botón Primario:** Full-width (`width: 100%; min-height: 48px; border-radius: 12px; font-weight: 800;`), fondo gradiente `#10b981` a `#059669`.

### 5.3. Tarjeta de Producto en Catálogo
- **Layout Móvil:** Grid de 2 columnas (`repeat(2, minmax(0, 1fr))`) con gap de 8px.
- **Caja de Imagen:** Fondo blanco nítido, `min-height: 150px`, imagen contenida `object-contain` para que el empaque o comida sea perfectamente visible.
- **Pastilla de Categoría:** Esquina superior izquierda con icono semántico y texto corto (ej. `[ 🍔 COMIDAS ]`, `[ 🧃 BEBIDAS ]`).
- **Fila Inferior de Precio:** Flexbox `justify-content: space-between`, precio cian en una sola línea `RD$ 150.00` con `white-space: nowrap;` y píldora de stock actual.

### 5.4. Listas de Tarjetas Responsivas (Card Lists)
- En resoluciones móviles (`<= 768px`), las tablas anchas (Proveedores, Cotizaciones, Stock Bajo, Movimientos) **se ocultan automáticamente** y se reemplazan por tarjetas verticales apiladas con datos legibles, botones de llamada directa `tel:` y botones táctiles de edición y borrado.

---

## 6. Anti-patrones Prohibidos

1. ❌ **Uso de emojis como iconos de sistema:** Prohibido usar `⚙️`, `🚚`, `📝`, `🗑️` como botones de acción; usar componentes vectoriales de `lucide-react`.
2. ❌ **División de precios:** Prohibido permitir saltos de línea entre el símbolo de moneda y el número (`RD$\n150.00`).
3. ❌ **Scroll anidado con doble barra:** Prohibido colocar `overflow: auto` en contenedores que causen desplazamiento general del marco exterior.
4. ❌ **Acciones destructivas sin confirmación háptica/modal:** Cualquier eliminación de abono, fiado o cliente debe pedir confirmación expresa.
5. ❌ **Botones con altura menor a 40px en móvil:** Todo botón accesible con el dedo debe cumplir el mínimo táctil.

---

## 7. Checklist Pre-Entrega para Desarrolladores

- [ ] **Viewport 320px – 390px:** Probado en pantallas estrechas sin desbordamiento horizontal.
- [ ] **Sticky Headers:** Los encabezados y selectores de pestaña permanecen anclados al desplazarse.
- [ ] **Footers Flotantes:** El botón de guardar o cobrar no tapa campos ni queda cortado.
- [ ] **Contraste de Texto:** Relación de contraste mínima de 4.5:1 para texto normal en ambos temas.
- [ ] **Verificación de Tipos:** `npm run lint` (`tsc --noEmit`) sin errores.
- [ ] **Compilación:** `npm run build` (`vite build`) genera el paquete y service worker sin advertencias.
