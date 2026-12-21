# 01 — Design System

## Dirección estética
- **Are.na** (calma sin ruido, contenido directo sobre el fondo con aire y divisores de `1px`) + **Kinopio** (libertad expresiva encapsulada) + **Raycast** (auras OKLCH editables) + **60fps.design** (fluidez nativa).
- **Superficies mate sólidas** tintadas con el tema (grafito cálido en oscuro, papel cálido en claro). Radios concéntricos cómodos.

## Color (OKLCH)
- Tokens en Tailwind CSS v4 (`@theme`) usando `oklch(...)`.
- Auras ambientales radiales con múltiples focos suaves y control de **Claro/Oscuro**, **Color principal**, **Aura secundaria** e **Intensidad** reunidos dentro del panel `Paleta OKLCH`.
- Contraste legible garantizado (WCAG AA mínimo en texto principal).

## Tipografía
- **UI principal:** `Plus Jakarta Sans` (sin `Inter` por defecto ni serif rígida de libro).
- **Dentro del Diario (encapsulado):** fuentes limpias y contenidas sin selectores recargados.

## Patrones nativos (PC y Android 390px)
- **Topbar limpio:** `LaifOS` (texto limpio, sin recuadro ni borde alrededor del logo) + `Hoy`, `Diario`, `Hábitos`, `Planes` y `Chat` en escritorio a la izquierda (separados solo con aire, **sin puntos medios `·`**); solo **3 íconos limpios** a la derecha (en escritorio y móvil): `Despejar`, `Paleta` (incluye `Oscuro | Claro` + OKLCH) y `Ajustes`, con `tooltip` sutil en PC. Sin micrófono.
- **Dock inferior flotante en móvil:** cápsula mate redondeada con margen de `12px`, `safe-area-inset-bottom`, 5 columnas iguales centradas (`Hoy`, `Diario`, `Hábitos`, `Planes`, `Chat`) e indicador `layoutId` proporcionado al ítem.
- **Bottom sheets y modales nativos (con `createPortal`):** en móvil abren desde abajo con manija (*drag handle*) y física suave, siempre por encima del dock inferior.
- **Foco:** exclusivamente `:focus-visible` heredando el `border-radius` del elemento con anillo sutil OKLCH (nunca un recuadro rodeando el logo `LaifOS`).

## Reglas duras (innegociables)
- **Cero tarjetas dentro de tarjetas.** El contenido principal vive directo sobre el fondo con aire y líneas divisorias sutiles de `1px` (calma tipo **Are.na**), no encerrado en rectángulos anidados.
- **Cero puntos medios (`·`) como separadores visuales** en toda la interfaz (navegación, metadatos de hábitos, etiquetas). Usa espaciado limpio (`gap`), jerarquía tipográfica o íconos sutiles.
- **Nada de `<input type="time">` ni `<input type="date">` nativos del navegador:** usa siempre selectores propios con tokens mate en OKLCH para mantener consistencia en PC y Android.
- **Cero gestión administrativa regada en `Hoy`:** `Mis frases` y `Mis límites` viven en **Ajustes (`Mi base` + Sistema)**.
- **Sin monedas ni recompensas canjeables:** de Habitica solo se conserva la estructura `+`, `-`, `+/-` y la reacción visual suave de la Personita con su barra de energía diaria.
- **Portadas, GIFs y stickers:** las portadas se eligen desde modal con **Unsplash**, **Klipy** o subida local; los GIFs y stickers desde **Klipy** o subida local (con sus API keys en **Ajustes**). Nunca pegando URLs manuales.
- **Emociones sobrias y sin fricción (cero arcoíris, cero números):** las emociones de una entrada **no** usan píldoras de múltiples colores ni sliders/escalas numéricas (`1–5`). En el modal se eligen con 1 toque en chips neutros mate (más opción discreta `No sé bien qué siento`), y dentro de la entrada se muestran como texto limpio y discreto.
- **Diario estilo Notion:** Historial lateral colapsable en escritorio (con opción de expandir para explorar en `Lista` o `Grid`) y navegación en 2 pantallas (`Historial` ↔ `Editor`) en móvil. Cabecera del historial limpia en 3 filas (título/`+ Nueva`, buscador único con `Texto | IA` integrado, y fila con `Al azar`, `Filtros` y `Lista | Grid`). En `Lista`: título, fecha corta, sticker opcional y portada tenue detrás; en `Grid`: portada/sticker opcional, título, fecha corta y extracto de 2 líneas. Sin panel `Estilo de hoja`, sin fondos decorativos genéricos (Dots/Grid/Aurora), sin emojis fijos como stickers, sin barras de formato con scrollbar visible y sin opción `Imprimir`. Escritura limpia con plantillas de preguntas en 1 clic, `/` anclado exactamente a la posición del cursor y bloque sobrio `Opinión de la IA` con salto directo a `Chat`.
- **Planes estilo Post-it:** no son tarjetas SaaS de 3 columnas; son notas compactas tipo post-it de papel con pasos claros y un **cuadrito táctil** por paso para rellenar con pincel o GIF.
- **Ajustes obligatorios:** siempre debe existir acceso claro a **Ajustes** (`Mi base` + API keys de Claude, Klipy y Unsplash, seguridad, tono, tema y backups).
- **Integridad:** nunca borrar ni reemplazar vistas, componentes o lógica existente por placeholders vacíos salvo petición explícita.

## Antipatrones prohibidos
- **NO** tarjetas dentro de tarjetas ni contenedores decorativos innecesarios.
- **NO** glassmorphism (`backdrop-filter: blur`).
- **NO** íconos de brillitos (`✨`), selectores de emojis predefinidos como "stickers", campos para pegar URLs de GIFs ni micrófonos sin sentido en el header.
- **NO** scrollbars visibles en barras de herramientas ni dashboards recargados.
- **NO** estética de OS con ventanas flotantes ni sombras pesadas genéricas.
- **NO** contadores punitivos, rachas, daño automático nocturno ni frases motivacionales cliché.
- **NO** barra global de "estado/bajón" ni pestaña pasiva de estadísticas.
- **NO** toggles estilo iOS repetidos en vistas diarias (reservarlos para Ajustes).

## Espacios compartidos en el laboratorio

La barra superior y el contenido comparten un único contenedor centrado de hasta 64 rem (`max-w-5xl mx-auto px-4 sm:px-6 md:px-8`). El contenido arranca exactamente a la misma altura en todas las pestañas (`pt-6 md:pt-8`) y reserva el mismo margen inferior para el dock móvil (`pb-28 md:pb-12`). Las vistas no suman relleno superior propio.

- **Columna centrada (`max-w-2xl mx-auto`):** `Hoy`, `Hábitos`, `Chat`, `Ajustes` y los modos `Despejar` / `Enfocarme`.
- **Master-Detail (`workspace-split`):** `Diario` y `Planes` comparten columna lateral de `272px` y área principal fluida (`gap-6 lg:gap-8`), con cabeceras alineadas de `44px` (`min-h-11`) y `12px` (`mb-3`) antes del contenido. En móvil el Diario alterna historial y editor; Planes deja los post-its al alcance en una fila horizontal.
- **Controles y modales:** mínimo `gap-2` (`8px`) o `gap-2.5` (`10px`) entre botones relacionados, `gap-4` en cabeceras de sección (`items-center`), ritmo vertical `space-y-6` / `space-y-8`, y relleno interno `p-5 sm:p-6` en modales, bottom sheets y popovers con separación clara entre cabecera, cuerpo y pie.

El post-it se edita directamente, incluidos los subpasos. Ajustes del post-it reúne el papel, el ritmo y la acción al tocar. El lienzo permite dibujar un sello o revelar un GIF con el dedo. El GIF mantiene su animación bajo la máscara y se elige con el mismo buscador de Diario.

## Carga y respuesta al tacto

- La cabecera y el dock mantienen su posición. Usa `AppFrame` para el marco y `LoadSurface` para el contenido de cada módulo. Los estados de carga, vacío y error son distintos.
- `Skeleton` reserva una columna centrada en Hoy y Hábitos. Diario y Planes usan la división de 272 px y columna flexible desde el mismo punto de corte que la vista real. En móvil se muestra el historial de Diario o la tira de planes sobre la hoja.
- Las formas son independientes de los datos. Tras 120 ms aparece un brillo mate que recorre cada forma en 1,45 s mediante transformaciones y opacidad. La espera visual nunca retrasa la entrega del contenido.
- Al llegar los datos, las formas se desvanecen en 115 ms y el contenido aparece en 180 ms con un recorrido de 4 px. Las filas entran cada 30 ms hasta un máximo de 120 ms de espera acumulada.
- Los botones se comprimen al 98 % y los botones de icono al 97 %. Al soltar, recuperan su tamaño con el resorte compartido. El foco de teclado usa `:focus-visible`.
- Con movimiento reducido se omiten el barrido y los desplazamientos. Se conserva el fundido. Los tiempos compartidos están en `apps/web/src/lib/motion.ts`.
