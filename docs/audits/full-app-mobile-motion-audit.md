# Auditoría Integral — Sensación Nativa Móvil, Gestos Swipe, Skeletons y Movimiento 60fps en LaifOS

Auditoría comparativa basada en 42 capturas reales "ANTES" (`.tmp-ui-refs/before/` en `390×844`, `360×800` y `1280×800`, modo oscuro y claro), revisión del código fuente actual y principios de movimiento e interacción de **`60fps.design`**, *Things 3*, *Apple Notes*, *Gentler Streak*, *Family*, *Linear Mobile* y *Hevy*.

---

## 1. Mapa Completo de Skeletons y Estados de Carga

| Superficie / Flujo | Archivo actual | Estado actual | Problema detectado | Solución definida |
| --- | --- | --- | --- | --- |
| Arranque / Lazy Shell (`OpeningFrame`) | `App.tsx`, `AppFrame.tsx`, `Skeleton.tsx` | Usa `Skeleton kind="today"` | La geometría de `today` muestra 3 filas planas en lugar de frase + sección límites + filas pill de hábitos | Ajustar `Skeleton kind="today"` a cabecera + frase 2 líneas + límites + 3 filas pill |
| Transiciones de ruta (`LoadSurface`) | `components/ui/LoadSurface.tsx` | `ready` no se reinicia al cambiar `kind` y carece de anti-parpadeo JS | Si una carga dura 70ms puede parpadear un skeleton 10ms; si cambia `kind` no vuelve a mostrar estado pendiente | Integrar `useDelayedLoading(pending, { showDelayMs: 120, minDisplayMs: 220 })` y reset por `kind` |
| `Diario → Escritos` y `Mapa` | `features/journal/JournalEditor.tsx` | Ambos usan `<LoadSurface kind="journal">` | El skeleton de 2 columnas de `journal` no coincide con el hero + lista de `Escritos` ni con el tapiz mensual de `Mapa` | Crear variantes exactas `kind="thoughts"` y `kind="map"` |
| `Hábitos → Entreno` (lazy chunk) | `features/habits/HabitsView.tsx:125` | `<Suspense fallback={<p>Cargando Entreno...</p>}>` | Texto plano centrado → salto brusco de layout (CLS) al montar la silueta anatómica | Reemplazar por `<LoadSurface kind="training">` con silueta y barra de rutina |
| `Planes → Compras` (hidratación inicial) | `features/compras/Shopping.tsx:69` | `if (!data) return <p>Abriendo compras…</p>` | Texto plano sin geometría de presupuesto, buscador ni filas de productos | Reemplazar por `<Skeleton kind="shopping" immediate />` |
| `Compras` — Búsqueda Open Food Facts | `features/compras/Universal.tsx:215` | Solo etiqueta textual `"Buscando en Open Food Facts…"` | Salto de altura al llegar los resultados reales con miniaturas `40×40` | Mostrar `<Skeleton kind="off-search" immediate />` (4 filas con miniatura `40×40` + 2 líneas) con `useDelayedLoading` |
| `Compras` — Imágenes de productos | `ShoppingRow.tsx`, `Universal.tsx` | `<img>` directo sin estado de carga | Pop visual abrupto o espacio vacío mientras descarga la imagen remota | Crear `ProductImage.tsx` con fondo skeleton mate y fade-in `200ms` en `onLoad` |
| `Compras` — `Ofertas` | `useShopping.ts`, `Panels.tsx` | `Offers` no recibe `loading`; muestra `"Sin ofertas para hoy."` mientras consulta | Estado vacío falso antes de que responda el Worker | Exponer `offersLoading` en `useShopping.ts` y mostrar `<Skeleton kind="offers" immediate />` |
| `Sync Dropbox` / `Restaurar respaldo` | `FolderOptions.tsx`, `RestoreBackupScreen.tsx` | Solo texto `Descargando bóveda (x/y)…` o botón deshabilitado | Sin indicador visual continuo de progreso | Crear `RestoreProgressBar.tsx` (barra mate GPU `scaleX` + indeterminada) |
| Respuestas de IA (6 puntos) | `VaultJournalAiModal`, `RootAiCoachPanel`, `StartBridgeUnblock`, `TrainingAiSheet`, `CookAskSheet`, `ChatView` | Mezcla de punto `animate-pulse`, texto pulsante y botones `"Pensando..."` | Inconsistente y sin crossfade limpio hacia el resultado | Unificar con `<Skeleton kind="ai-thinking" />` (3 líneas editoriales calmadas, cero spinners, cero `✨`) y `AnimatePresence` sin `mode="wait"` |

---

## 2. Auditoría de "Sensación Nativa de Celular" + Mapa `data-no-swipe`

### Señales web detectadas en código y capturas
1. **Status bar desincronizada en PWA/móvil web:** `apps/web/index.html` solo declara `<meta name="theme-color" content="#18191e" />` estático y `useAndroidBridge.ts` solo lo actualiza cuando `platform.runtime === 'android'`. Al cambiar a modo claro en navegador móvil o PWA, la barra del navegador permanece oscura. **Fix:** sincronizar `meta[name="theme-color"]` en `ThemePalette.tsx` y añadir `<meta name="color-scheme" content="light dark" />`.
2. **Hover pegajoso en Android:** 6 reglas `:hover` carecen de `@media (hover: hover) and (pointer: fine)`:
   - `features/compras/budget.css:181` (`.suggestions button:is(:hover, :focus-visible)`)
   - `features/entities/stage.css:84-85` (`.pet-menu button:hover`, `.pet-segments button:hover`)
   - `features/entities/studio.css:54` (`.es button:hover`)
   - `features/settings/settings.css:41` (`& nav button:hover`)
   - `features/schedule/schedule.css:23` (solo `@media (hover:hover)`)
   - `features/plans/plans.css:778` (solo `@media (hover: hover)`)
3. **Scroll fantasma detrás de modales/sheets:** `Modal.tsx` (`MotionSheet`) no bloquea `document.body.style.overflow` al abrirse en móvil y no vincula la opacidad del backdrop al arrastre `y` del pulgar. **Fix:** bloqueo con contador de capas de referencia + `useMotionValue(0)` + `useTransform(y, [0, 260], [1, 0])` en `useSheetMotion.ts`.
4. **Dock móvil visible en modos inmersivos:** `MobileNav.tsx` se oculta con teclado virtual, pero permanece visible en `Modo Lectura`, `Modo Escritura`, `Modo Enfoque` y algunas transiciones inmersivas; además `useDock.ts` no dispara `triggerHaptic('selection')` al cambiar de pestaña. **Fix:** micro-store `immersive-mode.ts` + háptico en `useDock.ts`.
5. **Higiene táctil global:** extender `-webkit-touch-callout: none`, `user-select: none` y `touch-action: manipulation` a tabs, chips, enlaces de navegación y manijas de sheets manteniendo `user-select: text` en contenido legible (`.tiptap`, `Escritos`, chat).

### Mapa de conflictos y protección `data-no-swipe="true"`
Para que el swipe horizontal entre sub-pestañas (`Diario`, `Hábitos`, `Planes`) sea 100% predecible y jamás choque con gestos locales ni con el sistema operativo:
- **Borde del sistema Android:** ignorar todo gesto que inicie en `clientX <= 24px` o `clientX >= innerWidth - 24px`.
- **Bloqueo de eje (*Axis Lock*):** solo enganchar horizontal cuando `|dx| > 14px` y `|dx| > |dy| * 1.6`.
- **Protección automática en `useSubTabSwipe`:** ignorar ratón (`pointerType !== 'touch'`), diálogos abiertos (`[role="dialog"], dialog[open]`), selección de texto activa, `<input>`, `<textarea>`, `<canvas>`, `[contenteditable="true"]`, `[role="slider"]`, `[role="application"]` y ancestros con `overflow-x: auto|scroll` que realmente desborden (`scrollWidth > clientWidth + 2`).
- **Zonas marcadas explícitamente con `data-no-swipe="true"`:**
  - `LivingTreeCanvas.tsx` (Árbol Vivo y dock de plantado magnético).
  - `EmotionFieldExplorer.tsx` (cuadrícula 2D de emociones).
  - `VaultTiptapBody.tsx` (editor Tiptap en `Diario`).
  - `Painter.tsx` (canvas de pincel en `Planes`).
  - `ScaleSlider.tsx` (sliders OKLCH y controles de rango).
  - Deshabilitado por estado en modos inmersivos (`Sesión activa`, `Timer Plus`, `WorkoutSummaryView`, `Modo Cocina`, `Modo Lectura`, `Modo Escritura`, `FocusModeView`, editor móvil de `Diario`).

---

## 3. Coreografía `60fps.design` y Decisión de Librerías

### Evaluación de librerías (peso gzipped y rendimiento Android WebView)
- **`motion` (`12.16.0`, ya instalada):** se mantiene como motor de springs (`SPRING_TACTILE`, `SPRING_SHEET`, `SPRING_GENTLE`), `useMotionValue` y `layoutId`.
- **`@number-flow/react` (`0.6.2`, ya instalada, ~6 KB gzip):** se extiende a **todos** los números vivos de la app (`Budget.tsx` totales/saldo, `LivingTreeDock.tsx` hojas/raíces, `StartBridgeTimer.tsx`, `CookModeView.tsx`, además de `Entreno`).
- **`@base-ui/react` (`1.0.0-beta.0`, ya instalada):** se mantiene para menús/popovers con `transform-origin: var(--transform-origin)`.
- **`vaul` (NO instalar):** añade `@radix-ui/react-dialog` (~184 KB unpacked) duplicando nuestra capa `@base-ui/react` + `MotionSheet` + `useBackHandler`. Mejorar `useSheetMotion.ts` + `Modal.tsx` entrega física 1:1 equivalente con **0 KB extra**.
- **`@use-gesture/react` / `gsap` (NO instalar):** `useSubTabSwipe.ts` sobre `PointerEvents` + `useMotionValue` ofrece control exacto del borde Android, axis-lock y `data-no-swipe` con **0 KB extra** y cobertura unitaria determinista en Vitest.

### Correcciones clave de coreografía
1. Eliminar `ease-in` (`[0.4, 0, 1, 1]`) en `ViewTransition.tsx` y `DevUI.tsx` → `timing.leave` (`115ms`, `EASE_EDITORIAL`).
2. Eliminar `mode="wait"` bloqueante en `ThoughtsView.tsx` y `RootAiCoachPanel.tsx` → `mode="popLayout"`.
3. Añadir `transform-origin: var(--transform-origin)` + entrada `scale(0.95) → 1` (`160ms` / salida `120ms`) en `.shopping-menu`, `.settings-menu` y `Popover.tsx`.
4. Migrar `PreferenceSwitch.tsx` a resorte real (`SPRING_TACTILE`) + micro-háptico `selection`.
5. Mantener estáticos los elementos de alta frecuencia (inputs, listas largas, navegación por teclado, canvas detrás de sheets).
