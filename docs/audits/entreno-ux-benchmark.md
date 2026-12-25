# Auditoría Visual y UX — `Hábitos → Entreno`

Comparación directa lado a lado entre el estado actual de `Entreno` (`.tmp-ui-refs/before/` en `390×844` y `1280×800`, oscuro y claro) y capturas reales de **Calistree**, **Hevy**, **Fitbod**, **Gentler Streak**, **SmartWOD** y **Timer Plus**, más recetas de movimiento observadas en **`60fps.design`**.

---

## 1. Densidad visual y ruido de texto

**Hallazgos visuales (Antes vs. Gentler Streak / Hevy):**
- **Editor de ejercicios (`Nuevo ejercicio`)**: muestra texto instructivo explícito (`"1 toque: primario, 2: secundario"`), estado vacío redundante (`"Primarios: ninguno"`) y placeholder largo con handle de resize nativo en el `<textarea>`.
- **Constructor de rutinas (`Editar rutina`)**: muestra 6 chips de sugerencias ocupando la mitad superior antes de la lista real, y los nombres de ejercicios añadidos se cortan a 6 letras en móvil (`Domina...`, `Remo a...`, `Colgad...`) porque la fila mezcla nombre + 2 inputs + 3 íconos en una sola línea.
- **Panel lateral / Switcher**: etiquetas innecesarias (`"Tus rutinas"`, `"Orden"`, `"Simular enlace compartido"` visible como fila permanente) y secciones redundantes.
- **Resumen post-sesión (`WorkoutSummaryView`)**: la pregunta larga + input + mapa completo empujan el botón principal **`Volver a Entreno`** fuera del viewport móvil detrás del dock inferior.

**Objetivo:** eliminar ~45–50% del copy de relleno e instrucciones obvias, dejando que la jerarquía tipográfica, el color y los controles hablen solos.

---

## 2. Primera impresión (pantalla de entrada a `Entreno`)

**Hallazgos visuales (Antes vs. Fitbod / Gentler Streak):**
- **Móvil (`390×844`)**: el botón **`Timer`** desaparece dentro del menú `⋯`, obligando a 2 toques ocultos para iniciar un Tabata/EMOM. El selector **`Equipo: Todo ⌄`** parece texto plano en lugar de un chip interactivo rápido (en Fitbod los chips de contexto son obvios al instante).
- **Contraste del cuerpo en modo oscuro**: el punto **`Listo`** de la leyenda y la silueta en sheets oscuros (`oklch(0.265)`) casi se funden con el fondo.
- **Escritorio (`1280×800`)**: al hacer clic en un músculo del cuerpo, la barra contextual `MuscleFeelDesktopBar` se renderiza **debajo del fold** (literalmente cortada en el píxel inferior de `800px` de alto).

**Mejora:**
- En móvil, exponer un botón compacto táctil de **`Timer`** junto a **`Empezar`** (1 toque directo) y convertir **`Equipo`** en un chip mate limpio estilo Fitbod.
- En escritorio, mostrar la barra contextual del músculo **encima** o integrada junto al encabezado del mapa (siempre visible sobre el fold sin scroll).
- Subir sutilmente la luminosidad de `--tr-muscle-fresh` en oscuro para que la anatomía se lea nítida sobre el canvas y dentro de sheets.

---

## 3. Configuración sin fricción (Rutinas, Ejercicios, Equipo de hoy, Timer)

**Hallazgos visuales (Antes vs. Hevy / Timer Plus / SmartWOD):**
- **`TimerSetupSheet`**: la barra segmentada de 5 modos (`Intervalos | Tabata | EMOM | AMRAP | Libre`) **desborda** la pill activa en `390px` (la letra `"s"` de `"Intervalos"` se sale del fondo). Además, los timers guardados solo rellenan el formulario en lugar de ofrecer lanzamiento rápido 1-toque.
- **`RoutineBuilderSheet`**: los nombres truncados (`Domina...`) y los `<details>` con triángulo nativo (`▸`) hacen que armar una rutina se sienta técnico y lento.
- **`TodayEquipmentSheet`**: muestra dos subtítulos explicativos (`"Atajos rápidos"`, `"Selecciona lo que tienes disponible"`) cuando los chips de presets y piezas se entienden solos.

**Mejora:**
- En **`TimerSetupSheet`**: pills de modo sin desbordamiento (scroll-free grid/wrap limpio o etiquetas breves `Intervalos`, `Tabata`, `EMOM`, `AMRAP`, `Libre` con padding ajustado), 1-toque directo para lanzar timers guardados (con ícono play) y números fluidos con `@number-flow/react`.
- En **`RoutineBuilderSheet`**: diseño de 2 líneas limpias por ejercicio (estilo Hevy: nombre completo arriba + controles compactos `3 × 8` y reordenar/quitar abajo), buscador colapsado hasta escribir o 4 chips compactos máximo, y divulgación progresiva sin triángulo nativo.
- En **`ExerciseEditorSheet`**: quitar texto instructivo del mapa (mostrar badges visuales compactos `1º / 2º` solo cuando hay selección), quitar resize handle y limpiar placeholders.

---

## 4. Cuerpo anatómico y estados musculares

**Hallazgos visuales (Antes vs. Calistree / Fitbod):**
- La silueta `react-muscle-highlighter` es limpia y proporcionada, pero:
  - En modo oscuro, el tono `Listo` es demasiado apagado y el punto de la leyenda casi no se distingue.
  - En escritorio, al hacer clic en un músculo la barra sale fuera del viewport (`800px`).
  - El cambio `Frente | Espalda` en móvil es correcto pero puede sentirse más continuo con un desplazamiento direccional suave y sin parpadeo.

**Mejora:**
- Ajustar contraste OKLCH de `--tr-muscle-fresh` y `--tr-muscle-stroke` en oscuro y dentro de sheets.
- Mantener hover fluido en PC (`@media (hover: hover)`) con atenuación suave del resto y micro-tooltip spring (`SPRING_TACTILE`).
- Renderizar `MuscleFeelDesktopBar` justo arriba del mapa anatómico (sobre el fold) con entrada/salida `SPRING_TACTILE`.

---

## 5. Ergonomía de Sesión Activa y Timer Plus (zona del pulgar en móvil)

**Hallazgos visuales (Antes vs. Hevy / Fitbod / SmartWOD / Timer Plus):**
- **Sesión Activa (`ActiveWorkoutView` / `ActiveExerciseSets`)**:
  - El botón de audio arriba a la derecha tiene padding asimétrico (`px-2.5` sin texto), quedando ovalado junto al círculo del botón de pantalla fija.
  - Al marcar una serie, `RestTimerPill` aparece arriba empujando todo el contenido hacia abajo (salto de layout) y lejos del pulgar.
  - Falta un botón rápido **`+ Serie`** (patrón esencial de Hevy) y las filas completadas no cambian sutilmente de tono para confirmar progreso de un vistazo.
- **Timer Plus corriendo (`WorkoutTimerView`)**:
  - El botón `Sun` (pantalla fija) tiene padding desigual en móvil (`px-2.5` con texto `hidden sm:inline`).
  - El contenedor usa `rounded-3xl` creando un rectángulo dentro de la vista en lugar de respirar directo sobre el fondo.
  - El reloj no permite **tocar el centro para pausar/reanudar** (patrón inmediato de SmartWOD) y los dígitos no ruedan con transición fluida.
- **Cierre de sesión (`WorkoutSummaryView`)**:
  - El botón **`Volver a Entreno`** queda tapado/fuera de pantalla en `390×844`.

**Mejora:**
- Igualar botones del header a círculos `size-9` limpios.
- Anclar `RestTimerPill` en una barra compacta fija sobre el footer de pulgar (zona cómoda, cero saltos de layout arriba).
- Añadir **`+ Serie`**, tinte sutil OKLCH en filas completadas y `@number-flow/react` en contadores de reps/descanso.
- En `WorkoutTimerView`: reloj táctil (tocar para pausar/reanudar), dígitos con `@number-flow/react` + pulso `3-2-1`, sin caja `rounded-3xl` envolvente, controles anclados cómodos al pulgar.
- Compactar `WorkoutSummaryView` (mapa más compacto + padding inferior seguro) para que **`Volver a Entreno`** sea visible de inmediato en `390×844`.

---

## 6. Navegación y retorno (`FocusWorkspaceLayout` / sheets / Atrás)

**Hallazgos visuales:**
- El patrón `title-switcher` en móvil (`Tirón ⌄` → bottom sheet) funciona muy bien y no duplica cabeceras.
- El punto débil es el retorno/salida desde `WorkoutSummaryView` (CTA oculto por scroll) y el acceso a `Timer` desde móvil (enterrado en `⋯`). Ambos se corrigen directamente.

---

## 7. Plan de Movimiento (`60fps.design`) y Decisión de Librerías

### Evaluación técnica de librerías
- **`@number-flow/react` (`0.6.2`, ~6 KB gzip, peer `react ^18 || ^19`)**: **INSTALAR.** Aporta transiciones de dígitos tipo odómetro (`tabular-nums`, GPU-composited, `prefers-reduced-motion` integrado) imposibles de igualar con texto estático en Timer Plus, RestTimerPill, steppers y contadores de reps.
- **`vaul` (`1.1.2`, 184 KB unpacked, depende de `@radix-ui/react-dialog`)**: **NO INSTALAR.** LaifOS ya usa `@base-ui/react` + `MotionSheet` (`Modal.tsx` con `useSheetMotion`, `z-[80]`, `FocusScope` y `useBackHandler`). Calibrar nuestro `MotionSheet` evita duplicar primitivas de diálogo y ahorra peso en Android WebView.

### Coreografía de 9 micro-interacciones clave (y qué dejar quieto)
1. **Dígitos de reloj, descanso, steppers y reps (`@number-flow/react`)**: roll vertical por dígito (receta *Finma / Plasma* de `60fps.design`), sin saltos horizontales (`tabular-nums`).
2. **Tabs / controles segmentados (`layoutId`)**: pill deslizante con `SPRING_TACTILE` (`stiffness: 420, damping: 32`, receta *Airbnb / Plasma*).
3. **Checkmark de serie (`TactileCheck` + fila)**: trazo `pathLength: 0 → 1` + tinte de fila suave (`180ms ease-out`) + háptico ligero al completar (receta *Fold / Airbnb*).
4. **RestTimerPill (zona del pulgar)**: entrada/salida desde abajo (`y: 12 → 0, scale: 0.96 → 1`, `SPRING_TACTILE`) sin desplazar el encabezado ni la lista de series.
5. **Transición entre ejercicios en sesión activa**: slide direccional interrumpible (`x: ±20 → 0`, sin `mode="wait"` bloqueante).
6. **Anillo SVG + pulso `3-2-1` en Timer Plus**: arco continuo + pulso sutil `scale: [1.05, 1]` sincronizado con pitido/voz y toque en el anillo para pausar/reanudar (receta *SmartWOD / Emphasis*).
7. **Hover y toque del cuerpo anatómico**: realce del grupo activo + atenuación sutil (`opacity: 0.52`) del resto solo bajo `@media (hover: hover)`, micro-tooltip con `SPRING_TACTILE` y transición de color suave (`160ms ease-out`).
8. **Barra contextual de músculo en escritorio (`MuscleFeelDesktopBar`)**: entrada compacta sobre el mapa (`y: -6 → 0, opacity: 0 → 1`, `SPRING_TACTILE`).
9. **Presión táctil en botones (`:active` / `whileTap`)**: `scale(0.97)` rápido (`140ms ease-out`, receta *Emil Design Eng*).

**Qué dejar completamente estático:** navegación por teclado, listas largas de ejercicios/apuntes, campos de texto y fondo detrás de sheets (receta *Plasma / Family* — el canvas no se escala ni marea al abrir un sheet).
