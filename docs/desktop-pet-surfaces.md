# Mascotas de escritorio en Windows

## Estado después de la revisión de código

Las secciones de diagnóstico siguientes describen la versión inicial. El árbol de trabajo ya incluye DXGI y GDI, caché de bloques, avisos de Windows, UIA con caché, seguimiento de superficies y rutas. La reproducción de saltos de 200 y 220 px del diagnóstico ahora debe aterrizar en ambos casos.

- DXGI conserva la copia pendiente cuando la GPU está ocupada. Al mover contenido revisa origen y destino. Una pantalla sin cambios permite confirmar el primer borde. Cambiar de monitor o pausar invalida trabajos viejos.
- El detector activo está en `detection/universal`. Combina una pasada global a media resolución con otra a resolución completa alrededor de las mascotas. Si Windows excluye la capa de mascotas de la captura, la segunda pasada puede reutilizar la última imagen cuando cambia la posición de una mascota. Si no consigue excluirla, se enmascaran los cuerpos y bocadillos. Para unir una línea por debajo hacen falta tramos visibles a ambos lados.
- Una captura fallida no confirma un borde. Tras tres fallos consecutivos se descartan los apoyos visuales. Una lectura pendiente de GPU tiene un tiempo máximo de espera. Los bloques de accesibilidad también caducan si la aplicación deja de responder.
- En Ajustes, los perfiles Vivo y Máximo activan la detección visual. Para ver qué se ha detectado, abre Escritorio y activa las líneas de depuración. El detector conserva en memoria local la última imagen y su versión reducida mientras está activo. Al pausar o desactivar la captura se limpian esos búferes.
- Las frases espontáneas salen de los diálogos locales y se turnan entre mascotas. Silencio desactiva las frases espontáneas. La escritura, el enfoque y el descanso interrumpen los encuentros. La última imagen de cada mascota se conserva al cambiar de dibujo y se descarta al bloquear la bóveda.
- El planificador de destinos autónomos explora hasta 12 estados priorizando altura y visitas recientes. Las consultas a una meta concreta conservan la búsqueda por coste con hasta 96 expansiones. Se comprueba otra vez el salto justo antes de salir. Una trepada puede aprovechar una pared cercana y se interrumpe si desaparece.
- Al traer las mascotas se traslada un único overlay al monitor del puntero. No hay simulación simultánea entre salidas. La captura de salidas rotadas se delega a GDI.

### Mediciones locales de referencia

En Node, una cuadrícula sintética de 180 plataformas en ocho columnas pasó de 425–545 ms a 2,6–3,8 ms por elección autónoma en tres ejecuciones. La búsqueda tiene otro presupuesto y puede escoger otra ruta. No se trata de una medida de FPS.

Con Rust optimizado se midió únicamente TileGrid sobre BGRA de valor 30 con filas horizontales de valor 50 cada 100 px a partir de y=80, sin máscaras. Medianas de 11 iteraciones tras omitir filas uniformes:

| Imagen | Barrido completo | Actualización de un bloque |
| --- | ---: | ---: |
| 1920 × 1080 | 4,15 ms | 0,105 ms |
| 3840 × 2160 | 18,84 ms | 0,125 ms |

Es un caso favorable con muchas filas iguales. Queda medir texto denso, desplazamiento, vídeo, memoria privada, GPU y latencia de extremo a extremo en Windows. El búfer BGRA completo de 4K por sí solo supera la meta inicial de 16 MiB. Los límites de selección por escena siguen vigentes. La cobertura universal no está demostrada.

## Decisión

Mantener Tauri, el dibujo actual y la física en TypeScript. Hacer que Rust sea dueño de una escena compartida por todas las mascotas. Usar geometría de Windows para ventanas, DOM para LaifOS, UI Automation (UIA) para controles y análisis local de la imagen compuesta para lo que solo existe como píxeles. Conservar las superficies por región entre actualizaciones. En el motor, separar la búsqueda de rutas de la ejecución física.

Primero corregir y medir GDI. Prototipar DXGI Desktop Duplication con D3D11 en paralelo como backend seleccionable. Adoptarlo donde gane en latencia y consumo total, incluyendo GPU y memoria compartida. Durante el uso normal solo se abre un backend por salida. No hace falta cambiar de motor ni instalar un servicio.

El objetivo es que toda superficie visible con sitio para los pies pueda convertirse en destino aunque la aplicación esté maximizada y que todo destino alcanzable tenga una ruta. Son pruebas distintas. Una línea puede estar detectada, tapada en parte, ser demasiado estrecha, quedar demasiado alta o esperar turno en la conducta autónoma.

## Qué ocurre en la versión revisada

| Etapa | Evidencia en el árbol de trabajo | Efecto |
| --- | --- | --- |
| Configuración | packages/entities/src/behavior.ts desactiva blocks y visualEdges en calm. live y maximum activan ambos y heredan autoPause | Probar el mismo escritorio con las opciones efectivas registradas. Una ventana maximizada puede dejar solo el suelo en calm |
| Área | pet_overlay.rs, Area::read toma work_area de un monitor. Area::shelf exige 20 de ancho y top de 24. useStage.ts exige además top ≥ b.top + size | Una ventana que empieza en y=0 no tiene espacio arriba. Buscar bordes interiores y laterales. El rectángulo de trabajo excluye espacio reservado por el sistema |
| Ventanas | pet_windows.rs corta en 48 marcos y escoge seis ventanas externas antes de medir visibilidad útil | Una ventana tapada consume el turno de otra visible. Falta distinguir tapar de ofrecer apoyo |
| Accesibilidad | uia_surfaces.rs recorre en profundidad, pide propiedades Current por separado y corta en 16 bloques, 240 nodos, profundidad 8 o 350 ms | Una rama grande agota el presupuesto. El límite de tiempo entre llamadas no interrumpe una llamada COM bloqueada |
| Imagen | visual_edges.rs reduce ambos ejes por dos con HALFTONE, exige anchos de 64 o 68 unidades lógicas y limita a 32 resultados. La supresión vertical usa 26 unidades y solapamiento de 0,30 | Una raya de un píxel pierde contraste antes del detector. Dos filas cercanas pueden competir aunque sean distintas. Hay selección espacial, pero el cupo sigue siendo global |
| Tiempo | intervalo de 650 ms comprobado cada 180 ms, dos observaciones, sondeo de escena cada 150 ms y filtro web cada 180 ms | Sin carga, cuatro esperas del trabajador suman 720 ms. Un borde nuevo puede tardar aproximadamente 0,72–1,44 s solo en reunir dos muestras, más publicación y lectura. Es una estimación de calendario |
| Fusión | pet_windows.rs descarta un borde visual completo si coincide dentro de 10 unidades y cubre el 40 % del menor | Si UIA aporta [400,500) y la imagen [100,900) en la misma fila, se pierden 700 unidades útiles |
| Identidad | app_block usa índice y el recorte usa id × 16 + part. Body.follow suelta el apoyo con cambios mayores de 4 en y u 8 en extremos | Reordenar controles, abrir un menú o mover un extremo lejano puede tirar a la mascota sin que cambie el suelo bajo sus pies. Más de 16 fragmentos pueden invadir otro rango de ID |
| Movimiento | Body.hop limita subida a max(180, 2,8 × tamaño), bajada a 160 y distancia horizontal a max(220, 3 × tamaño). Wander pide caminar y respeta pausas de 26, 10,5 o 6,2 s para saltos normales | Más candidatos no garantizan más saltos. Ascent ya permite trepar por el fondo, pero su selección y el salto final no validan toda la ruta |

### Reproducción mínima

Desde la raíz con Node 24, ejecutar como módulo el siguiente código. Aísla la física sin capturar ninguna pantalla.

```js
import { Body } from './packages/entities/src/physics.ts'
for (const top of [800, 780, 950]) {
  const body = new Body()
  body.x = 0.5
  const platforms = [{ id: 8, left: 800, right: 1200, top, bottom: top }]
  const bounds = { width: 1920, height: 1000, top: 0, dock: 0, platforms }
  const launched = body.hop(bounds, 64, 1)
  for (let i = 0; i < 120; i++) body.advance(1 / 60, bounds, 64, false, false)
  console.log(top, launched, body.support?.id)
}
```

Resultado observado en orden, false sin apoyo, false sin apoyo, true sobre 8. El centro horizontal ya cae dentro de la plataforma. Para 64 el máximo de subida es 180. Esto demuestra el límite de un salto directo, no que sea imposible llegar trepando.

## Entrega 1 — Corregir la base antes de comparar capturas

1. En EdgeScanner::capture_buffers restaurar old mediante SelectObject antes de GetDIBits. Validar selección inicial, restauración y que got sea exactamente sh. Usar guardas para liberar DC y bitmap en todos los retornos. Tras SetStretchBltMode con HALFTONE llamar a SetBrushOrgEx. Preferir un DIB de 32 bits top-down reutilizable con CreateDIBSection, BitBlt 1:1 para regiones y GdiFlush antes de leer desde CPU. Así desaparece GetDIBits en esa variante.
2. Distinguir imagen sin cambios, pérdida de acceso y captura fallida. Hoy el fallo devuelve self.stable. Invalidar al perder sesión o cambiar de escritorio, limitar la vigencia ante fallo transitorio y rechazar respuestas con generación antigua. No eliminar apoyos por un simple timeout sin cambios.
3. En pet_windows.rs conservar el recorte por ventanas superiores. Sustituir el descarte completo por resta de intervalos. En el ejemplo anterior conservar [100,400), [400,500) y [500,900). Unirlos para caminar si la línea es continua y el propietario coincide. Si hay una ventana por delante en [550,650), ese tramo queda fuera del apoyo original.
4. En DesktopPetOverlay.tsx incrementar la revisión al recibir pet:surfaces. En useStage.ts recalcular plataformas al cambiar revisión, tamaño o bounds antes del siguiente tick. Mantener la lectura costosa del layout independiente. Ordenar por top tras cada fusión, pues advance usa find. Conservar el envío solo cuando cambia la escena.
5. Ampliar debugPlatforms con capas de observaciones, apoyos vigentes, destinos posibles y trayectoria elegida. Mostrar motivo de descarte al seleccionar un tramo. Dibujar únicamente al cambiar la revisión o el plan. La propia depuración debe quedar fuera del detector.

## Entrega 2 — Escena nativa e invalidación

Crear surface_scene.rs para coordenadas, propietarios y seguimiento, window_events.rs para invalidaciones y capture/ para proveedores. Mantener pet_overlay.rs como responsable de inicio, pausa, sesión y publicación.

- Trabajar con píxeles físicos firmados y rectángulos semiabiertos. Verificar Per Monitor V2 en el proceso y en los hilos. Usar DWMWA_EXTENDED_FRAME_BOUNDS. Si falla, convertir explícitamente GetWindowRect según el contexto DPI y marcar menor confianza por los bordes invisibles. Para DOM medir el cociente entre cliente físico y viewport CSS, incluido zoom. Convertir al overlay una sola vez, restando primero el origen físico y dividiendo después por su escala efectiva.
- Mantener el orden Z de delante hacia atrás. Enumerar al inicio y reconciliar tras cambios de orden. Separar ventanas que ocultan de las que admiten apoyo. Excluir el overlay propio por HWND, conservar la ventana principal. WS_EX_TRANSPARENT por sí solo no demuestra transparencia visual. Considerar regiones no rectangulares, esquinas y ventanas en capas como geometría incierta, con comprobación visual local cuando esté disponible.
- En un hilo con bucle de mensajes registrar SetWinEventHook fuera de contexto para foreground, move/size, show, hide, destroy, location change, reorder y minimización. Filtrar eventos de objeto por OBJID_WINDOW y CHILDID_SELF donde corresponda. El callback solo encola identificadores y flags. Agrupar 16–33 ms, recalcular generación, área vieja y nueva, y volver a recortar lo expuesto. Desregistrar en el hilo de instalación. Reconciliar cada 2–5 s en reposo si se pierden eventos.
- En UIA conservar el proceso auxiliar aislado y su vigilancia. Usar COM MTA y CacheRequest para BoundingRectangle, IsOffscreen, ControlType y RuntimeId cuando exista. Recorrer por niveles con llamadas BuildCache acotadas por rama. Evitar pedir todos los descendientes. Priorizar ramas visibles cerca del apoyo o destino y repartir turnos entre zonas restantes. Si se agota el presupuesto, continuar después con un cursor válido para esa generación. Cancelar al cambiar de ventana y aplicar espera creciente a proveedores lentos.
- En placement.ts sustituir slice(0,160) por selección visible por zonas si se alcanza el límite. Coordinar con pet_dom. Los nodos propios pueden conservar identidad mediante WeakMap. No pedir nombres, valores, texto ni contenido de controles externos.

Contrato sugerido entre Rust y TypeScript, a versionar en packages/platform y packages/entities. Mantener el contrato horizontal actual durante la primera entrega.

```ts
type Scene = {
  epoch: number
  revision: number
  monitor: number
  segments: readonly Segment[]
}
type Segment = {
  id: number
  owner: number
  axis: 'x' | 'y'
  fixed: number
  start: number
  end: number
  role: 'floor' | 'wall' | 'ceiling'
  sources: number
  confidence: number
}
```

Para axis x, fixed es y. Para axis y, fixed es x. Los ID son contadores de sesión seguros para Number, sin exponer HWND. Mantener la edad y la generación de captura en Rust. Rechazar revisiones atrasadas. En divisiones hereda el ID el tramo que conserva el contacto y, en su ausencia, el de mayor intersección. Mantener alias breves al fusionar y comprobar siempre que los pies siguen dentro. Para dos mascotas sobre fragmentos distintos, resolver cada contacto por su posición.

## Entrega 3 — Captura incremental

En Cargo.toml ampliar windows 0.62.2 con Win32_Graphics_Direct3D, Win32_Graphics_Direct3D11, Win32_Graphics_Dxgi y Win32_Graphics_Dxgi_Common. Mantener los tipos COM en windows y las llamadas Win32 existentes en windows-sys. Aislar conversiones de handles en el límite. Empezar con la salida de la mascota y un hilo propietario del contexto inmediato por adaptador activo.

1. Asociar HMONITOR con DXGI_OUTPUT_DESC.Monitor. Crear el dispositivo D3D11 en el adaptador de esa salida con D3D_DRIVER_TYPE_UNKNOWN al facilitar adaptador explícito. Crear IDXGIOutputDuplication por salida. Verificar rotación y dimensiones. Construir una base completa al entrar o recrear.
2. Esperar el siguiente turno con una condición cancelable. AcquireNextFrame con plazo finito. Si hay timeout, mantener la escena. Si solo cambió el puntero, omitir el análisis de imagen. Cada adquisición correcta necesita exactamente un ReleaseFrame, incluso con retorno anticipado. Encolar las lecturas necesarias antes de liberar. No conservar la textura prestada para procesarla después.
3. Obtener GetFrameMoveRects y GetFrameDirtyRects. Para una caché de píxeles, aplicar movimientos desde la versión anterior antes de copiar zonas sucias. Para una caché de segmentos, marcar origen, destino y zonas sucias y volver a leerlas de la imagen actual. Esta segunda vía simplifica solapamientos. Si los metadatos faltan con imagen nueva, reconstruir. Si se salta un lote ya adquirido, acumular sus regiones pendientes o forzar reconstrucción. Nunca perder invalidaciones al reemplazar un mensaje.
4. Dividir en bloques físicos de 256 × 128 como punto de partida. Expandir por el radio del filtro, por ejemplo 4 px, y actualizar vecinos cuando cambie una unión. Mantener segmentos locales hasta unirlos en coordenadas globales. El ancho mínimo se comprueba después de unir. Una línea de 80 px repartida 40 + 40 debe sobrevivir. El último bloque puede ser parcial. Transformar también rectángulos y máscaras al rotar.
5. Prototipo sencillo con CopySubresourceRegion hacia un atlas pequeño de staging de doble búfer. Leer RowPitch, usar Map con D3D11_MAP_FLAG_DO_NOT_WAIT y diferir si sigue ocupado. Limitar bytes por turno y priorizar apoyo, destino y zonas viejas. Si la lectura domina en vídeo o 4K, implementar compute shader que devuelva carreras compactas por fila y columna, con indicador de desborde para subdividir y reintentar. Comparar contra el detector Rust con las mismas imágenes sintéticas.
6. DXGI_ERROR_ACCESS_LOST requiere reconstrucción. Si se pierde el dispositivo recrearlo también. Ante falta de recursos reducir frecuencia o pasar a GDI por regiones si el escritorio es accesible. Ante acceso denegado, sesión bloqueada o contenido protegido, respetar la restricción. No buscar otro camino para revelar píxeles. Al pausar o bloquear la bóveda cancelar trabajos, descartar resultados y liberar imágenes, cachés y suscripciones.

Windows.Graphics.Capture es una alternativa que conviene evaluar si DXGI falla en equipos específicos. CreateForMonitor y un frame pool free-threaded permiten aislar el trabajo. Comprobar en ejecución la disponibilidad de DirtyRegionMode y las condiciones de consentimiento e indicador de captura. Evitar mantener ambos sistemas activos. Capturar ventanas individuales puede incluir zonas que el usuario no ve y exige recomponer la oclusión.

### Evitar que la mascota se detecte a sí misma

Probar WDA_EXCLUDEFROMCAPTURE sobre el HWND superior propio, verificando resultado y píxeles con cada backend. Afecta también a grabaciones externas, así que debe ser una elección informada. Si la mascota debe salir en grabaciones, enmascarar el área realmente dibujada anterior y actual, bocadillos y efectos incluidos. Los hitboxes de interacción no garantizan cubrir el dibujo. Para depuración extensa usar una vista separada o reproducción de geometría sintética.

Con máscara, conservar un tramo previo solo si siguen existiendo anclas visibles y coincide el propietario. Al cambiar de ventana o hacer scroll bajo los pies, invalidar. Una máscara completamente opaca y sin evidencia no permite reconstruir el fondo. Si se acumula pérdida de confianza, dejar de ofrecer ese destino y soltar suavemente el apoyo.

### Detector de líneas especializado

- En cada columna comparar las medianas de tres muestras arriba y abajo de y. Para cambio de plano medir la mayor diferencia absoluta por canal. Para raya fina medir el mínimo de las diferencias del centro con ambas bandas y exigir que ambas bandas se parezcan. Repetir con centro de dos píxeles. Para laterales transponer ejes. Conservar el sentido del cambio y la fila real del contacto.
- Estimar ruido por bloque mediante mediana de diferencias locales y desviación absoluta mediana. Usar histéresis, por ejemplo semilla de 3 desviaciones sobre la mediana y continuación de 1,5 con un mínimo calibrado por perfil. En fondos planos evitar umbral cero. Evaluar familias de contraste bajo por separado. Conservar el perfil actual de cabecera uniforme sobre imagen texturada.
- Unir carreras colineales si hay continuidad y polaridad compatible. Tolerar huecos de 1–2 px por antialiasing, nunca cruzar una oclusión comprobada. Suprimir respuestas duplicadas del mismo perfil a 1–2 px. Mantener filas cercanas separadas si hay evidencia independiente. Penalizar texto, patrones periódicos y regiones que cambian constantemente. Permitir controles pequeños si hay soporte DOM o UIA.
- Atribuir la evidencia visual al propietario visible por tramo. Dividir en fronteras de ventanas. Una línea continua del mismo color en dos ventanas no debe arrastrar ambas al mover una. Separar confianza geométrica del interés como destino. Una línea de una película puede ser geométricamente perfecta y aun así resultar inestable.
- Confirmar inmediatamente geometría fiable. Para candidatos visuales ambiguos pedir una segunda lectura local a los 60–120 ms, incluso si no llega otro frame en una pantalla estática. La ausencia de cambios desde la primera muestra prueba persistencia visual, no semántica. No exigir un segundo frame nuevo de DXGI para publicar una escena quieta.
- Sustituir la detección global de scroll por invalidación regional. Mientras se desplaza un panel, congelar nuevos destinos en él y verificar de nuevo al estabilizarse. Mantener barra superior, lateral y otras ventanas. Usar una cola justa por antigüedad para que el vídeo de una esquina no monopolice el detector.

## Entrega 4 — Llegar a los bordes

En physics.ts expresar el contacto como centro de pies y semiancho efectivo del dibujo. Usar la misma función en hop, stepUp, follow y advance. Calibrar con el margen transparente de los sprites que ya maneja useStage. Una plataforma [l,r) admite centros entre l + semiancho y r − semiancho. Intersectar con los límites del cuerpo y comprobar altura libre. No convertir el interior de cada panel en una pared sólida. Las plataformas horizontales admiten cruce ascendente.

Crear navigation.ts. Indexar por celdas. Nodos de suelo, extremos utilizables, centros, proyecciones del contacto y puntos de despegue para llegar a otros intervalos. Añadir aristas de caminar, salto, descenso y trepa. Generar vecinos bajo demanda por tamaño y revisión. Para la caída deliberada ignorar solo el apoyo de salida hasta atravesarlo. En paredes guardar lado y normal para que el cuerpo quede dentro del monitor.

Para salto con gravedad g=1650, subida h y altura de ápice A sobre los pies iniciales, exigir A ≥ max(0,h) y espacio real hasta el techo. El modelo continuo da:

```text
v0y = -sqrt(2*g*A)
t = (sqrt(2*g*A) + sqrt(2*g*(A-h))) / g
v0x = dx * 1.25 / (1 - exp(-1.25*t))
```

Usarlo como estimación. Extraer un integrador puro compartido con Body.advance y verificar el primer contacto descendente con todos los tramos, techo y rebotes. El código actual añade 7 al impulso, integra en subpasos de hasta 1/120 y evalúa el centro al final del subpaso. Para bordes finos interpolar x en el instante de cruce de y y escoger el primer impacto válido. Si el salto aterriza antes en otro tramo, ofrecer esa escala o cambiar el despegue. Probar a 30, 60 y 144 Hz.

En wander.ts elegir primero una región alcanzable poco visitada, luego una ruta por coste de tiempo, riesgo y repetición. Dijkstra acotado basta para empezar. Conservar el objetivo mientras se camina hacia el despegue. Recalcular solo cuando se invalide el camino. Usar Ascent para trepar por marcos o laterales y, si se permite el comportamiento actual, por el fondo al faltar escalas. En una superficie vacía la mascota puede atravesar la zona, pero solo debe aterrizar donde haya apoyo. Respetar pausa, arrastre y movimiento reducido.

Si una ventana se traslada rígidamente, trasladar el punto de contacto en coordenadas de su propietario. Si cambia un extremo por oclusión, preservar x global mientras siga dentro. Si desaparece el apoyo, caer desde la posición actual. Si desaparece el destino en vuelo, continuar la física y volver a planificar al aterrizar.

Para varios monitores, conservar una simulación autoritativa y renderizadores por monitor activo. Transferir por una frontera físicamente compartida con coordenadas de escritorio, actualizar escala y tamaño al cruzar. No simular un suelo entre monitores separados por un hueco. Medir el coste de cada WebView2 adicional antes de habilitarlo. Si prima la memoria, empezar trasladando un único overlay al monitor elegido.

## Verificación y criterio de salida

Comparar en compilación release, misma escala, misma mascota, mismo guion, 30 s de calentamiento y tres repeticiones de 2 minutos. Separar overlay sin detección, geometría sola, GDI corregido, DXGI con CPU y, si hace falta, DXGI con shader. Registrar el árbol completo, incluidos WebView2, proceso auxiliar, memoria privada, memoria GPU local y compartida, tiempo CPU, GPU Copy/3D/Compute y latencia p50/p95. Usar WPR y WPA con perfiles CPU y GPU. Medir sin panel de depuración. No almacenar capturas del escritorio ni títulos de ventanas.

Una imagen BGRA 3840 × 2160 ocupa 31,64 MiB. Leerla entera 10 veces por segundo supone 316,4 MiB/s de datos brutos. Dos atlas de 1024 × 512 BGRA ocupan 4 MiB en total, aparte de recursos de DXGI, alineación y controlador. Medir esos costes aparte. No asumir que mover trabajo a GPU lo vuelve gratuito.

Objetivos iniciales para validar, aún sin mediciones de rendimiento en hardware:

| Indicador | Meta de partida |
| --- | --- |
| CPU adicional en escritorio estable | Menos de 5 ms de CPU por segundo agregado sobre el mismo overlay sin detector |
| CPU adicional en interacción | Menos de 30 ms de CPU por segundo en promedio. Si se excede, bajar primero trabajo visual lejano |
| Latencia p95 | Menos de 100 ms para geometría y 250 ms para un nuevo borde visual local tras estabilizarse |
| Memoria | Menos de 16 MiB de búferes CPU propios por salida. Medir aparte proceso auxiliar, WebView y GPU. Sin crecimiento sostenido tras 100 pausas |
| Cobertura | 100 % de intervalos geométricos esperados en escenas sintéticas. Para imagen, buscar precisión ≥ 98 % y cobertura por longitud ≥ 95 % en el conjunto etiquetado |
| Navegación | Todo destino etiquetado como alcanzable debe tener ruta en pruebas deterministas. Cero apoyos sobre ventanas ocultas en casos sintéticos |

Medir cobertura por unión de longitudes visibles dentro de ±2 px físicos, con la misma orientación y propietario. Precisión = longitud correcta / longitud publicada. Cobertura = longitud correcta / longitud esperada. Medir aparte tramos completos omitidos, hueco máximo, cambios de ID por minuto, tiempo de exposición a apoyos obsoletos y aterrizajes en el objetivo. Separar controles pequeños de líneas largas para que una barra de pantalla completa no oculte fallos.

### Matriz mínima de regresión

1. Trazos de 1 y 2 px, claros y oscuros, en ambas paridades, con frontera de bloque, DPI de 100, 125, 150 y 200 %, texto cercano y dos filas a 12 px.
2. Ventana maximizada con barra, pestañas, controles, vídeo y panel desplazable. Cambiar de app durante la segunda muestra. La revisión anterior nunca debe reaparecer.
3. Más de seis ventanas visibles, ventana tapada, menú emergente, dos cortes que se fusionan, 17 fragmentos, ventana que se mueve bajo la mascota y cambio de escritorio virtual.
4. Pantalla secundaria con origen negativo, rotación vertical, cambio de escala, desconexión, bloqueo y reanudación. Verificar que no quedan hilos ni objetos GDI de sesiones anteriores.
5. Fondo vacío, destino a 200 px, salto interceptado, pared, techo, salto con plataforma que desaparece y dos mascotas en el mismo borde. Probar con semilla fija y sin esperas de conducta.
6. Pantalla estática durante un minuto, ratón en movimiento sin cambio de imagen, scroll continuo, vídeo a pantalla completa, proveedor UIA lento, fallo de captura y pérdida de dispositivo. Comparar también con autoPause desactivado en escritorio compuesto.

### Referencias para la implementación

Consultar Microsoft Learn por los nombres GetDIBits, SetStretchBltMode, CreateDIBSection, GetWindowRect, SetWinEventHook, Caching UI Automation Properties and Control Patterns, Understanding Threading Issues, Desktop Duplication API, DuplicateOutput, AcquireNextFrame, DXGI_OUTDUPL_FRAME_INFO, D3D11_MAP_FLAG y SetWindowDisplayAffinity. Para ejemplos de código, revisar DuplicationManager.cpp en DXGIDesktopDuplication de Windows classic samples y Win32CaptureSample de robmikh. Los umbrales, presupuestos y la arquitectura de navegación son propuestas para este proyecto.
