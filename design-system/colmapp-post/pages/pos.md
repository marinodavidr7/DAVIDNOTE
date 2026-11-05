# Page Design Override: Punto de Venta (POS)

> **HERENCIA:** Este archivo extiende y sobrescribe las reglas globales de `design-system/colmapp-post/MASTER.md` específicamente para el módulo de Punto de Venta.

---

**Módulo:** `AdminPosView.tsx` (`activeModule === 'pos'`)  
**Propósito:** Cobro rápido en mostrador, navegación por catálogo táctil, emisión de tickets y asignación de clientes con QR/NFC.

---

## Reglas Específicas del Módulo

### 1. Cabecera Fija Móvil (Área Superior Inamovible)
- El contenedor superior (`.erp-mobile-topbar`), las pestañas (`.mobile-tabs`) y la barra de búsqueda y filtros (`.search-section`) deben permanecer **100% fijas** con `position: sticky; top: 0; z-index: 50;`.
- Al hacer scroll, únicamente la lista de productos (`.products-grid`) debe desplazarse internamente con `-webkit-overflow-scrolling: touch`.

### 2. Cuadrícula de Productos
- Grid de 2 columnas en teléfonos: `grid-template-columns: repeat(2, minmax(0, 1fr)) !important; gap: 8px;`.
- Precios con espacio no divisible: `RD$ 150.00` en una sola línea continua (`white-space: nowrap !important; font-size: 0.88rem;`).
- Imagen en caja con fondo blanco nítido (`min-height: 150px;`) para rápida identificación visual del producto por parte del cajero/colmadero.

### 3. Pestaña de Ticket Móvil
- Al alternar a la pestaña `[🎫 Ticket (n)]`, el catálogo se oculta y se presenta el panel de ticket en pantalla completa:
  - Selector de cliente directo (con búsqueda por Nombre, escaneo QR y lector NFC).
  - Lista de productos en el carrito con botones táctiles grandes (+ / - / eliminar).
  - Desglose de Subtotal, ITBIS (18%) y Total en fuente monoespaciada tabular.
  - Botón verde de **Cobrar** anclado al fondo con altura de 48px y confirmación háptica.
