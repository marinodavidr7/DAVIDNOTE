# Page Design Override: Editor de Categorías

> **HERENCIA:** Este archivo extiende y sobrescribe las reglas globales de `design-system/colmapp-post/MASTER.md` para el módulo de Gestión de Categorías.

---

**Módulo:** `CategoriasManagerView.tsx` (`activeModule === 'categorias'`)  
**Propósito:** Clasificación multidimensional de artículos (Departamentos, Categorías, Subcategorías y Marcas) para alimentar los filtros rápidos del POS y el catálogo de inventario.

---

## Reglas Específicas del Módulo

### 1. Panel de Filtros 2x2 Fiel a ERP_MDRPOST
- Cuadrícula de 4 selectores superiores (`grid-template-columns: repeat(2, minmax(0, 1fr))` en móvil, 4 columnas en desktop):
  1. `Todos los Departamentos`
  2. `Todas las Categorías`
  3. `Todas las Marcas`
  4. `Todas las Subcategorías`
- Fondo blanco nítido (`#ffffff`) con tipografía oscura (`#0f172a`), bordes redondeados y chevrons para contraste inmediato e intuitivo sobre el fondo oscuro ejecutivo.

### 2. Tarjetas de Categoría & Chips Interactivos
- Encabezado con pastilla de Departamento, nombre de Categoría y Toggle Switch de estado (Activa / Inactiva).
- **Subcategorías:** Chips cian (`rgba(56, 189, 248, 0.1)`) con botón de remover y botón de adición rápida inline.
- **Marcas:** Chips esmeralda (`rgba(16, 185, 129, 0.1)`) con botón de remover y botón de adición rápida inline.
- Acciones de pie: `Duplicar` y `Eliminar` con iconos de Lucide React y confirmación.

### 3. Barra Inferior Nativa Móvil
- Doble botón anclado con `backdrop-filter`:
  - `+ Nueva Categoría` (fondo oscuro `#1e293b` con texto cian)
  - `💾 Guardar Todo` (gradiente verde `#10b981`)
