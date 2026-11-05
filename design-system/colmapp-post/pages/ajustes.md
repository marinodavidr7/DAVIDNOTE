# Page Design Override: Ajustes del Sistema y Tema

> **HERENCIA:** Este archivo extiende y sobrescribe las reglas globales de `design-system/colmapp-post/MASTER.md` para los módulos de Configuración y Fidelización.

---

**Módulos:** `AjustesConfigView.tsx` y `TemaSettingsView.tsx`  
**Propósito:** Parámetros de negocio (RNC, dirección, teléfono), control de ITBIS, personalización del tema y reglas de fidelización.

---

## Reglas Específicas del Módulo

### 1. Barra de Navegación Superior
- El botón de "Guardar" no debe saturar la cabecera en pantallas móviles (`@media (max-width: 768px)` se oculta con `.tsx-header-btn-save { display: none !important; }`).
- Los títulos de pantalla deben permanecer visibles, directos y limpios: `"⚙️ Ajustes Generales"` y `"🎨 Tema y Fidelización"`.

### 2. Botón de Acción Principal Anclado (Sticky Footer)
- Toda acción de guardado se ubica en el pie de página nativo `.erp-native-bottom-bar`:
  - `position: sticky; bottom: 0; left: 0; right: 0; z-index: 45;`
  - Efecto traslúcido: `backdrop-filter: blur(12px);`
  - Botón: `.erp-btn-save-full` (48px de altura, texto centrado, icono de verificación y gradiente verde).
- El contenedor de scroll (`.inv-content-scroll-tsx`) debe incluir un padding inferior compensatorio de `80px` (`padding: 10px 8px 80px !important;`) para garantizar que ningún campo del formulario quede oculto detrás de la barra anclada.
