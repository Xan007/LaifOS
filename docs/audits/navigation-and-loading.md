# Navegación, cargas y diálogos

## Qué se comprobó en Chrome

- El menú se desplaza como una sola lista. El nombre abre el espacio y la flecha despliega sus opciones. Los accesos de creación también funcionan con pantalla táctil a tamaño de escritorio.
- Se comprobó el cierre con un deslizamiento largo, el retorno con un gesto corto y el cambio de pestañas en ambos sentidos. Se probó el cierre de Nuevo plan por arrastre y con Escape.
- La barra superior se mantuvo arriba al recorrer Hoy, Diario, Hábitos, Entreno y Ajustes en escritorio. Se verificaron Hoy y Diario en móvil y el cambio de ancho entre móvil y escritorio.
- En Planes se abrieron Nuevo plan, Papel y tinta, Cuándo y repetir y el lienzo. Se revisaron los anchos de 320 y 390 píxeles. El reflejo y la inclinación siguen el puntero en escritorio y respetan el movimiento reducido.
- Se alternaron 15 veces las vistas de carga de Planes en el laboratorio. Las pruebas de React cubren cinco suspensiones seguidas, cambios rápidos, recuperación de errores y conservación de campos al cambiar de pestaña.

## Cómo mantener los estados de carga

Usa `LoadSurface` para la carga de una sección y `Skeleton` para una operación local. Elige la geometría con `kind`. Si cambia la plantilla durante la edición, conserva la identidad del componente. Usa una clave nueva solo cuando quieras reiniciar el estado.

En la navegación habitual hay 120 ms de margen antes de mostrar el indicador. Si llega a verse, permanece al menos 200 ms. Se pueden ajustar ambos tiempos con `showDelayMs` y `minDisplayMs`. Con cero de demora aparece de inmediato. Para una sección nueva, añade su geometría, la prueba de accesibilidad y una muestra en `DevSkeletonShowcase`.

## Inventario de código

Estos archivos declaran diálogos o usan los componentes compartidos, incluidos los que ofrecen varias vistas en un solo panel. El inventario sirve para localizar cada implementación. La comprobación visual se limita a los recorridos indicados arriba.

| Área | Componentes |
| --- | --- |
| album | `Album` |
| chat | `ChatPanel`, `CommandPalette`, `ThreadSheet` |
| compras | `CookAskSheet`, `CookModeView`, `CookOverviewSheet`, `CookSwapSheet`, `CookTimersBar`, `InlinePrice`, `Preferences`, `ShoppingSheets` |
| entities | `CopyDrawing`, `PetTalk` |
| habits | `GardenView`, `HabitEditor`, `HabitsMobileSheet`, `LeafEditPopover`, `LivingTreeDock`, `RebirthSheet`, `StartBridgeSheet` |
| journal | `DuplicateReviewModal`, `EmotionDetails`, `EmotionExplorerPopover`, `EmotionGuideSheet`, `EntryCanvas`, `EntryDateModal`, `HistoryFilters`, `JournalDayBar`, `JournalHistoryDrawer`, `EmotionMapModals`, `EmotionMapView`, `PeriodReading`, `TemplateModal`, `CurrentMomentPicker`, `ThoughtActionsMenu`, `ThoughtReadModal`, `VaultJournalAiModal` |
| layout | `FocusWorkspaceLayout`, `MobileSidebarDrawer` |
| plans | `Editor`, `NewPlan`, `Pending`, `PlanScheduleSheet`, `PlansView`, `Settings`, `TaskRaffleSheet`, `TaskSchedule`, `TodoEditSheet` |
| settings | `ChangePasswordModal`, `SecuritySection`, `VaultSettingsView`, `VoiceSettingsSection` |
| sync | `DeviceLink` |
| theme | `AppearanceStudio` |
| today | `BlockFocusView`, `BlockPicker`, `DayTools`, `HabitTreeQuickModal`, `MyBaseSheet`, `TodaySheet` |
| training | `ActiveExercisePickerSheet`, `ActiveWorkoutHeader`, `ExerciseDetailView`, `ExerciseEditorSheet`, `ExerciseLibrary`, `GentleDaySheet`, `MuscleFeelPopover`, `MuscleFeelSheet`, `QuickSessionSheet`, `RoutineBuilderSheet`, `RoutineExerciseRow`, `SharedVideoInboxSheet`, `TimerSetupSheet`, `TodayEquipmentSheet`, `TodaySwapSheet`, `TrainingAiSheet`, `TrainingConfirmDeleteSheet`, `TrainingHistorySheet`, `TrainingRoutineMenu`, `TrainingSheet`, `TrainingShellChrome`, `WarmupEditorSheet`, `WikiReadView`, `WorkoutCheck`, `WorkoutExitSheet`, `WorkoutVoicePopover` |
| ui | `BottomSheet`, `ConfirmAction`, `MediaPicker`, `MediaPickerModal`, `Modal`, `Popover`, `Sheet` |
| university | `CampusLinkSheet`, `CampusMcpSheet`, `ClassSlotSheet`, `ScheduleAsk`, `UniversityView` |
| vault | `NativeDownloadModal` |

## Cómo repetir la revisión visual

Con Vite en local y Chrome instalado, apunta `LAIFOS_TEST_ORIGIN` al origen local del laboratorio. El proceso necesita Playwright disponible para Node. Se puede instalar aparte y apuntar `NODE_PATH` a ese directorio de dependencias. Desde la raíz, ejecuta `node apps/web/tests/visual/checkDialogs.cjs <directorio-de-salida>` con una carpeta de capturas fuera del repositorio.

El recorrido abre los casos de `dialogFixtures.mjs` con datos de ejemplo, bloquea las peticiones externas y genera capturas y un informe JSON. Se comprobaron 109 casos a 320, 390 y 1100 píxeles. Se revisan el foco inicial, los límites del diálogo, los controles que se salen lateralmente y los errores de ejecución. Algunos casos muestran la fase de carga. Quedan fuera del alcance de estas capturas el envío de formularios, los datos reales y los permisos del dispositivo.

Para añadir variantes, registra el componente con las propiedades del estado que quieras ver. Usa `QA_FILTER` para limitar el recorrido por nombre, `QA_WIDTHS` para los anchos separados por comas y `QA_METRICS=1` para omitir las imágenes.

## Atrás y Adelante

El laboratorio y la bóveda registran la sección activa con `useWorkspaceHistory`. Los diálogos usan el comportamiento normal de `useBackHandler`. El menú usa `drawer` para mantenerse por encima del contenido que termina de cargar. Una pantalla interna que se vuelve a montar con su sección puede usar `page`, como el editor móvil del diario. Se conserva su posición en el historial sin retener las funciones de la pantalla desmontada.

En Chrome se abrió el menú durante la carga de Diario, se cerró con Atrás y se volvió a abrir para entrar en Planes. Atrás recuperó el editor, Adelante recuperó Planes y los retrocesos siguientes llevaron al editor, al historial del diario y a Hoy. Las pruebas del controlador cubren también el cierre de varias capas en una sola acción y la navegación nativa entre subsecciones.

## Voces y Android

Se probó la frase de muestra «Tres, dos, uno» con los clientes reales. Gemini devolvió audio en 1,3 segundos y el primer fragmento llegó a los 869 ms. En la petición de Fish Audio a través del Worker ejecutado localmente se agotó la espera a los 70 segundos. La aplicación distingue ahora esa respuesta de un fallo de conexión en el proxy. Las pruebas del orden de proveedores, cancelación y solapamiento emplean respuestas simuladas.

La compilación de depuración, las pruebas unitarias y el análisis estático de Android se ejecutan por separado. Sigue pendiente comprobar en un teléfono físico el teclado, el gesto del sistema, el audio durante el entrenamiento y la vuelta desde segundo plano. También quedan pendientes la reproducción real con Fish Audio, los estados que necesitan una bóveda conectada y una prueba de uso con personas con TDAH.
