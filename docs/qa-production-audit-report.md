# LaifOS | Auditoría de preparación para producción

27 de diciembre de 2026, hora local. Revisión de producto y QA de caja negra.

## 1. Veredicto Ejecutivo de Producción

**NO-GO para distribución pública y Play Store. 6/10.** Mantendría la beta privada con copias de respaldo. La captura local, el registro de series y la escritura funcionan en los recorridos probados. Al cocinar se pierden cantidades, el cierre de compra presenta un subtotal como gasto completo y borrar una sesión genera errores repetidos. Tampoco hay evidencia suficiente para confiar datos irremplazables a la recuperación entre dispositivos.

La nota expresa preparación para lanzar. En la tabla, 1 significa inutilizable y 5 indica un recorrido sólido en la muestra. NE significa sin evidencia suficiente y — indica que esa dimensión no aplica. La columna móvil evalúa Brave redimensionado, sin certificar Android. Las notas son juicio de producto y no equivalen a porcentaje de pruebas aprobadas.

| Módulo | Función | UX y calma | PC | Móvil | Audio o IA | Producción |
|---|---:|---:|---:|---:|---:|---|
| Navegación y Apariencia | 4 | 4 | 4 | 4 | — | Beta |
| Hoy | 3 | 4 | 3 | 3 | — | Mejorar inicio |
| Diario y emociones | 4 | 4 | 4 | 3 | NE | Beta local |
| Escritos | 4 | 4 | 5 | 4 | NE | Beta local |
| Mapa | 3 | 3 | 4 | 3 | NE | Falta validar análisis |
| Buscador | 4 | 4 | 4 | NE | — | Beta |
| Chat | 3 | 3 | 4 | 3 | NE | Sin validar proveedor |
| Árboles | 4 | 4 | 4 | 4 | — | Beta |
| Entreno e historial | 3 | 3 | 3 | 3 | 3 local | Bloqueado |
| Mis planes | 4 | 4 | 4 | 4 | — | Beta |
| Pendientes | 4 | 4 | 4 | 3 | — | Beta |
| Compras y recetas | 2 | 3 | 3 | 2 | NE | Bloqueado |
| Ajustes y voz | 3 | 3 | 3 | 3 | 3 local | Corregir silencio |
| Widgets y avisos | 3 | 4 | 3 | 3 | — | Solo vista previa |
| Sincronización y respaldos | NE | 2 | 3 | NE | — | Sin validar restauración |
| Alta, bloqueo y offline | 4 | 3 | 4 | 4 | — | Beta local |

**Alcance verificable.** Dos superficies en Brave para Windows. En la pestaña publicada revisé Apariencia, periodos y referencias de Mapa y controles del asistente. La sesión real se bloqueó automáticamente. Los ensayos de escritura, telemetría, audio, ajustes y red usaron la distribución existente de apps/web/dist, archivo principal index-AOSzZG3C.js, servida en un origen de bucle local independiente. No compilé los cambios pendientes ni comprobé igualdad binaria con producción. La versión desplegada requiere repetir los defectos antes de atribuirlos al servicio público.

**Método.** Recorrí los 12 bloques con escenarios de inicio, error, interrupción, persistencia y retorno. Apliqué SFDPOT a estados, datos, entorno y tiempo, FEW HICCUPPS a contradicciones entre pantallas y Nielsen a feedback, salidas, prevención y reconocimiento. Cada hallazgo distingue lo observado de la corrección sugerida. No hice una prueba con participantes ni una auditoría criptográfica. Las capturas fueron transitorias y las evidencias se describen para evitar retener información privada.

**Matriz visual.** Revisé vistas generales de Hoy, Entradas, Escritos, Mapa, Árboles, Entreno, Planes, Pendientes y Compras en 1280×800, 1440×900, 390×844 y 360×800, claro y oscuro. Son 72 combinaciones de vistas base, principalmente vacías, más Ajustes en escritorio. Diferencia entre ancho del documento y viewport de 0 px en esas muestras. Eso no descarta cortes internos. Usé miniaturas para comparar composición y capturas de detalle durante los flujos. No completé el cruce de cada modal, menú y estado en las ocho combinaciones. Sin certificación de áreas seguras, teclado virtual ni animación a 60 fps.

**Contraste y rendimiento.** En Hoy, ayuda de hábitos de 14 px, texto y fondo RGB (136,141,145) sobre (8,15,18) en oscuro y (87,90,96) sobre (234,242,249) en claro. Contraste aproximado 5,76 y 6,11 a 1. Pasa el umbral de 4,5 en esos puntos. No generalizar a paletas personalizadas. En el arranque local medí primer pintado a 616 ms, contenido a 696 ms y fin de carga a 698 ms. Una recarga con caché marcó 177 ms. En 390 px y CPU 4×, muestras de 21 intervalos de animación dieron 24 fps en reposo y 11 fps al abrir Diario con máximo de 417 ms entre fotogramas. Incluyen carga y coste del entorno, no son percentiles ni uso porcentual de CPU. En los lotes de red consultados no encontré 4xx, 5xx, CORS o timeout atribuible a la app. Hubo interrupciones de instrumentación y ventanas sin cobertura tras F5. Los tiempos de espera del controlador no cuentan como defectos del producto.

## 2. Bugs y Errores Reales Encontrados

### P0 — Bloqueantes de producción

Ningún P0 demostrado. No observé pérdida irreversible, fuga o caída total. El NO-GO se sostiene por los P1 y las pruebas críticas sin cerrar. Un desbloqueo correcto no demuestra por sí solo seguridad E2EE.

### P1 — Altos

**E1. Entreno, Historial, PC y móvil emulado.** Guardar una sesión parcial, volver a Entreno, abrir Historial, pulsar la papelera de esa sesión y confirmar Borrar sesión. El historial queda vacío, pero la consola registra `RangeError: Maximum call stack size exceeded.` con alternancia de `i` en `index-AOSzZG3C.js:142:109989` y `HTMLDocument.u` en `142:110242`. Primer lote de 35 errores en 41 ms. En el segundo ensayo había 35 antes de confirmar y 70 después. Visualmente coexistían la ficha de historial y el diálogo de borrado. Esperado, una eliminación, cero excepciones y foco en Historial. Revisar primero la gestión de foco entre diálogos como hipótesis. Comprobar también Cancelar, Esc y regreso al invocador.

**C1. Recetas, móvil 390.** Guardar una receta de dos pasos con 2 unidades de avena y 1 de arroz. Abrirla, elegir ×2 y Empezar a cocinar. El detalle pasa a 4 y 2, pero la preparación vuelve a 2 y 1. Repetí con ×4. El detalle mostró 8 y 4 y el primer paso volvió a 2 y 1. Esperado, mantener la escala desde la preparación hasta el último paso, también al salir y volver si se reanuda esa sesión. La compra sale bien calculada en el detalle y la instrucción de cocina contradice esa decisión.

**C2. Compras, móvil 390.** Añadir 4 unidades a 4.500 COP y 2 unidades de otro producto sin precio. En tienda, tachar ambos y abrir Finalizar compra. La lista avisa «1 sin precio». El diálogo afirma «2 productos por $18.000» y permite confirmar sin advertencia ni conciliación de precios. No confirmé ese gasto. La receta guardada con precio faltante también muestra una cifra aproximada sin contar los pendientes. Esperado, indicar subtotal conocido y número de precios faltantes, ofrecer edición y pedir una decisión explícita para continuar con un total parcial.

**V1. Voz de entreno, Ajustes, PC 1280.** Elegir Guía completa, Probar voz e inmediatamente Silencio. El perfil queda marcado y sigue visible Detener. La síntesis continuó hasta su fin normal, 4.306 ms desde el inicio. En la primera prueba seguía hablando al seleccionar Silencio y la navegación posterior interrumpió la muestra. En sesión activa el mismo gesto sí cortó la voz. Esperado, cancelar reproducción y cola al pasar a Silencio en ambos lugares. Verificar también que al cambiar de proveedor no quede la muestra anterior sonando.

### P2 — Medios

**E2. Descanso, móvil 360.** Hacer una serie, pasar de Uno a uno a Rotando, completar remo y cerrar la vuelta con sentadilla. Pulsar Pausar descanso. Coexisten «Descanso en pausa» y «Al llegar a 00:00 arranca solo — sigue Remo» con Flexiones inclinadas ya en pantalla. Tras Saltar y F5 la vuelta 2 empieza con Flexiones. Esperado, distinguir el ejercicio que se hará al reanudar del que viene después. Durante pausa mostrar «Reanuda para continuar con flexiones».

**C3. Presupuesto, escritorio 1440.** Editar presupuesto, introducir -100. El campo muestra 100 y Guardar queda habilitado. Cero se admite y 9999999 se formatea como 9.999.999. Esperado, rechazar el negativo con explicación en vez de cambiar el signo en silencio. No se comprobó el guardado del negativo.

**A1. Alta y recuperación, PC y móvil.** Desde Crear mi bóveda nueva, introducir ambas claves coincidentes y crear. Se llega a Hoy sin explicar en ese recorrido qué sucede si se olvida la contraseña ni comprobar que exista una copia. Ya tengo una ofrece Dropbox, archivo y servidor propio, con Drive marcado como no configurado. Esperado, explicar antes de confirmar qué se puede recuperar con cada método y ofrecer una primera copia. No presupongo que exista recuperación sin clave.

**H1. Hoy vacío, móvil 390.** Tras crear, se ven fecha, Escribir hoy, Hábitos, Ver todos y una frase sobre fijar hasta tres hábitos. No encontré alta directa de pendiente en ese primer pantallazo desbloqueado. En modo sellado sí apareció Apuntar pendiente. Esperado, mantener ese atajo también al entrar y ofrecer plantar el primero desde la zona vacía.

**D1. Rendimiento, móvil 390 simulado.** Con CPU 4× entrar desde Hoy en Diario por el dock y medir los primeros 21 intervalos. Se observó una pausa de 417 ms. Esperado, respuesta visual inmediata mientras carga el editor. Medir de nuevo en dispositivo con trazas de tareas largas antes de atribuir el coste al editor o a las animaciones.

### P3 — Pulido

**T1. Buzón offline, móvil 390.** Sellar un pendiente, recargar y desbloquear. Aparece «1 pendiente(s) sellados integrados». Esperado, «Se añadió 1 pendiente» y plural independiente.

**T2. Seguridad, PC 1280.** Abrir Ajustes, Seguridad y respaldos, y leer el bloque de segundo factor. Menciona «RFC 6238» y «@laifos/crypto» en una explicación sobre funcionalidad futura. Esperado, informar si está disponible y qué acción puede tomar la persona hoy. El nombre interno del paquete no ayuda a recuperar nada.

## 3. Auditoría de Audio y Voz ("Con Oídos")

**Sí escuché la cuenta «tres, dos, uno» en español.** La voz del sistema se entiende con otro audio de fondo. Suena sintética, con pausas claras. Para una cuenta atrás es útil. No escuché suficiente guía larga para valorar monotonía durante media hora. No cambié volumen ni silencio del sistema. Eliminé la grabación de diagnóstico.

| Prueba en Brave | Evidencia | Interpretación |
|---|---|---|
| Web Audio | Medición temporal en la salida de nodos conectados al destino, estado running, picos positivos 0,081–0,346 en varias señales | Hay señal. No equivale a nivel acústico ni prueba ausencia de distorsión |
| Inicio de serie | Solicitud de síntesis a inicio 96 ms, duración 4,73 s | Inicio rápido en esta máquina. Una guía de esa duración puede competir con la primera repetición |
| Probar durante sesión | Inicio 45 ms, duración 2,62 s. En la siguiente prueba hubo evento interrupted 250 ms después de comenzar a hablar | Silencio funcionó durante la sesión. Ese intervalo incluye mi interacción y no mide la latencia exacta del botón |
| Tonos al acabar descanso | Cuatro registros consecutivos separados por 1.006, 997 y 1.005 ms | Cadencia cercana a un segundo. No verifiqué sincronía audiovisual fotograma a fotograma |
| Ajustes | Cuatro voces en español disponibles, perfiles Guía completa, Solo avisos cortos y Silencio, preparación de 0, 5, 10 o 15 s y velocidad visible. Muestra corta con inicio en 49 ms | Corregir V1. No detecté dos voces en la muestra escuchada |
| Fish y Gemini | La bóveda aislada mostró «Sin clave» en ambos. La real ya estaba bloqueada al llegar a Voz | Sin HTTP 200 ni reproducción comprobados. No atribuir a los proveedores el éxito del sintetizador local |

**Prueba pendiente en Android.** Ejecutar con música, auriculares Bluetooth y altavoz, cambiar a otra app en el descanso, apagar pantalla y volver. Registrar hora objetivo frente a señal, pérdida y devolución del foco de audio, interrupción por llamada, ahorro de batería y volumen tras Silencio. Repetir con fallo de red y comprobar que una respuesta tardía nunca hable sobre la siguiente serie. Registrar solo proveedor, estado, duración y recuento de reproducciones.

## 4. Diario de Experiencia Humana (Los 6 Escenarios Reales)

Los horarios describen situaciones simuladas. La app mostraba domingo. No cambié el reloj ni medí usuarios reales.

1. **Lunes con sueño, móvil.** En cinco segundos se distingue dónde escribir. Saber qué hacer primero cuesta más al estrenar la bóveda. Planté un hábito, comprobé que apareció en Hoy y lo retiré al terminar. El espacio vacío resulta cómodo, pero copiaría aquí la captura directa del modo sellado.
2. **Entrenando a una mano, 390 y 360.** La guía abre Apuntes y permite explorar grupos musculares. Probé Piernas y Espalda. Crear un circuito con flexiones inclinadas, remo australiano y sentadilla libre fue viable. Tras el primer ejercicio desaparecen las sugerencias rápidas, así que tuve que buscar los otros dos. Marqué pecho cansado y recibí una sugerencia gramaticalmente correcta para reducir series o descansar. En calentamiento añadí, ajusté y quité un paso, vi PREPÁRATE a 5 s, TRABAJO y pausa a 26 s. En la sesión pasé de Uno a uno a Rotando sin repetir la primera serie. Ver todas mostró tres filas. Activar manos libres ofreció 3, 4 y 5 segundos. La pausa pasó de 01:29 a 01:44 al sumar 15 s. El problema fue entender a quién le tocaba al volver.
   
   Tras F5 siguió visible la segunda vuelta sin el dock ni las notas del ejercicio. Terminar pidió la clave para guardar y después Historial mostró tres series. En otra sesión sin recarga apareció «1 de 9», con guardar, seguir o descartar, y después Sesión guardada. No vi progresión automática con una única serie. Revisé los modos de Timer libre, incluida la configuración Tabata, EMOM y AMRAP, y la biblioteca filtrada por Tirón. Las pantallas de configuración no prueban la ejecución íntegra de cada temporizador.
3. **Noche difícil, escritorio y móvil.** Escribí un texto sintético, activé lista, registré Saturación, abrí los tres apartados de contexto y consulté la guía con tres referencias bibliográficas. El consejo de aplazar una tarea es más concreto que una frase de ánimo. Tras F5 y la clave se volvió a Hoy. Al abrir Entradas seguían título, cuerpo y emoción. Historial se podía desplegar en escritorio. No observé una diferencia concluyente de colapso automático entre 1280 y 1440. Sin proveedor, Pedir opinión ofrece ir a Ajustes.
   
   En la bóveda real cambié 14 días, 30 días, 3 meses y Todo. Los recuentos variaron y Todo ofrecía un análisis previo con cuatro desplegables de evidencia. Abrí uno. Encontré referencias a recurrencia y reacciones y lenguaje condicional. Eso acredita trazabilidad visible. **La precisión emocional queda sin calificar.** No exporté el texto, no regeneré el análisis ni envié entradas privadas al chat. En la bóveda aislada, Días buenos excluyó la entrada marcada con Saturación y Días difíciles la recuperó. En Escritos comprobé conversión, lectura, posdata, Me sirvió hoy, fijación, enfoque sin barra lateral, cambio de título y borrado.
4. **Supermercado, 390.** Marcar productos es rápido. Editar muestra foto, nombre, cantidad, precio, pasillo y nota antes de abrir más detalles. El sodio por 100 g queda un nivel más abajo. El comparador resolvió bien 4.500 COP por 500 g frente a 8.000 por kilo, 900 frente a 800 por 100 g y ahorro de 1.000 por kilo. Una búsqueda sintética en Open Food Facts devolvió «Sin ficha». No confirma que el proveedor estuviera disponible. A la lista acumuló cantidades. Ofertas permitió ver próximos días con aviso de vigencia. Antes de confiarle un presupuesto necesito que el cierre distinga lo conocido de lo que falta y Cocina respete las porciones.
5. **Diez pendientes, 1440.** Ctrl+K, flechas y Enter llegaron a Pendientes. Tab conservó el texto como borrador del asistente. Ctrl+J, Conversaciones, Volver, Expandir y Acoplar funcionaron en la prueba local. Ingresé diez pendientes con Enter. El de 190 letras no desbordó el documento, aunque consume buena parte de la pantalla pequeña. Al mover uno a Hoy y poner límite mañana, pasó a Próximos. En ese momento conté 10 en Todos, 9 en Sin prisa, 1 en Próximos y 0 en Hoy, Esta semana y Hechos. Enfocar uno eligió otro, probé 5 min, Hecho y borrado individual. En Planes probé Normal, Cuadros grandes, Estilo, edición y dibujo táctil hasta Plan completo. Poder quitar ruido sin borrar la lista es lo mejor de este flujo.
6. **Primera vez.** La promesa de privacidad se entiende rápido. El coste futuro de perder la clave queda pendiente. Probé ambos caminos iniciales, clave equivocada, recarga sin red con service worker activo y navegador offline, captura sellada, segunda recarga e integración de un único pendiente aún sin red. Lo borré y verifiqué la lista vacía. Es la evidencia de producto más fuerte de esta sesión. Queda probar restauración en otro dispositivo.

**Observaciones complementarias.** Ctrl+\\ ocultó y recuperó la barra. Probé Sistema, Claro, Oscuro, Acento, Ambiente, fuente Editorial y Restablecer. En Árboles, un arrastre táctil en la copa mantuvo la pestaña. Inspeccioné el tronco joven y una hoja al tamaño de pantalla sin detectar separación clara. No certifica todas las generaciones de ramas o raíces. Plantar rápido registró la mínima y pasar a completa actualizó el contador. Me cuesta empezar ofreció el paso mínimo y duraciones de 2, 3 o 5 min. En Ajustes recorrí Mi base, Apariencia, Entidades, Compras, Voz, Integraciones, Widgets, Notificaciones, Sincronización y Seguridad. Probé las ocho escenas, ambos tamaños representados, el modo discreto y el botón de prueba de avisos. La web identifica esta última pantalla como simulación. No verifiqué una notificación del sistema. Vi controles de enlace MCP y respaldo, sin enlazar ni modificar servicios.

**Cobertura que falta.** No se completaron todos los botones, atajos y gestos. En particular quedan Bloq Mayús, Esc en todos los modales, enlaces multimedia y GIF, entrada privada, búsqueda avanzada, resumen y copia de Mapa, ayuda IA por emoción, traspaso de contexto, streaming, adjuntos, Detener, eliminación de hilo persistido, paridad de panel acoplado sobre cada módulo, historial largo, gráfica de progreso, RIR, Voy suave, circuito entero manos libres, todas las combinaciones de fatiga, etapas complejas, escáner y compra final confirmada. No se probó borrado masivo, desconexión de nube, restauración destructiva ni paridad binaria MCP, Android o Tauri. Ninguno cuenta como aprobado. La telemetría de navegador se reinició durante el recorrido móvil de Ajustes. Solo computé capturas verificables.

## 5. Análisis de Utilidad y Brechas vs. Reseñas Reales de Humanos (Con Fuentes)

Reseñas y comentarios públicos consultados después de las pruebas. Son testimonios cualitativos, con opiniones divergentes y versiones distintas. No permiten verificar identidades, calcular abandono a siete días ni atribuir causalidad. En tiendas el enlace lleva a la ficha o al conjunto de reseñas, cuyo orden puede cambiar. Esta edición del repositorio usa identificadores de publicación, ficha o artículo por la regla de higiene de LaifOS. La edición entregada fuera del repositorio contiene los enlaces directos. Las comparaciones se refieren a la necesidad expresada. No hice pruebas paralelas de los competidores.

| Referente y fuente | Qué cuenta la persona | Decisión para LaifOS |
|---|---|---|
| **Daylio, Reddit r/Daylio** (1yt4fvf) | Usuarios con años de registros valoran relacionar actividades con el ánimo y haber pagado por uso continuado. | Conservar evidencia navegable bajo cada patrón y hacer que el historial sobreviva al cambio de equipo. |
| **How We Feel, App Store** (1562706384) | Las descripciones breves ayudan a identificar emociones a quien no sabía nombrarlas. | Mantener la definición de una línea de Saturación antes de ejercicios o ciencia. |
| **Rosebud, Reddit** (1hnq7br) | Aprecian preguntas de seguimiento. Una persona lamenta que no pueda recuperar una devolución perdida. | Antes de confiar en Mapa, probar reintento, cancelación y acceso a la última lectura sin reenviar todo. |
| **Day One, r/Journaling** (1iib9d8) | Usa el diario digital como archivo y escanea las reflexiones en papel. | El vínculo entre entrada y escrito tiene sentido. Verificar también archivos y portadas tras restaurar. |
| **Bear, Reddit** (q8wds1) | Vuelve a Bear tras cansarse de bloques y pequeñas demoras de otra app. | La lectura integrada y Enfoque resuelven esa necesidad. Investigar D1 antes de añadir herramientas. |
| **Strong y Hevy, Reddit** (1t6o7yy) | Cambian ejercicios y series a mitad de sesión según el tiempo disponible. Otros valoran visualizar grupos musculares y piden planificación. | El cambio a Rotando conservó la serie hecha. Priorizar historial fiable y continuidad frente a más gráficas. |
| **Freeletics, Reddit** (1ytxtj2) | Un participante acabó repitiendo ejercicios que el evento no registró. | La comprobación de tres series tras F5 es valiosa. Ampliarla a cierre forzado y segundo plano. |
| **Gentler Streak, App Store** (1576857102) | Descansar sin sentir que todo se perdió ayudó a recuperar regularidad. | Conservar la sugerencia concreta de reducir series al marcar fatiga. |
| **Hybrid Calisthenics, Google Play** (com.hybridcalisthenics.app) y **r/bodyweightfitness** (1sy1r82) | Se valoran progresiones accesibles. Una reseña critica instrucciones inconsistentes y rondas desordenadas. | El orden flexiones, remo y sentadilla funcionó. Corregir la indicación del descanso y explicar cómo facilitar el ejercicio actual. |
| **Finch, Google Play** (com.finch.finch) | Una persona en la universidad recuerda tareas básicas en medio del caos. | Dar a Hoy una primera acción con utilidad inmediata. La entidad por sí sola no resuelve eso. |
| **Habitica, Reddit** (1u9evc9) | Piden recordar acciones sin penalizar cada olvido. | La hoja mínima y el puente de dos minutos ofrecen una respuesta concreta sin castigo. |
| **Streaks, App Store** (963034692) | Una reseña dice que hubo que leer ayuda para entender cómo usar la app. | Hacer visible que seleccionar hoja todavía requiere colocarla o pulsar Plantar rápido. |
| **Duolingo, Reddit** (1qkx0p6) | Una persona prefiere el widget cambiante a avisos que pueden llegar en un mal momento. | Los ocho estados visuales tienen potencial. Probar el modo discreto en un teléfono compartido. |
| **Obsidian y Day One, Reddit** (1r19g1u) | Tras 14 años y más de 2.000 entradas, migrar y evitar otra suscripción pesan más que la promesa de exportación fácil. | Probar restauración de años de material con adjuntos antes de promover la bóveda como archivo único. |
| **Standard Notes, r/privacy** (1dmj7bk) y **r/selfhosted** (1nt2bei) | Cuestionan el valor funcional de pago y describen dificultades configurando la versión web propia. | Separar la ruta simple de restauración del servidor avanzado. Traducir T2 a una decisión comprensible. |
| **Capacities, Reddit** (1esalhg) | Valoran cerrar la app, dejar el teléfono sin radios, editar y sincronizar al volver. | El ensayo sellado cubre la parte local. Falta demostrar reconciliación entre equipos. |
| **Things 3, r/productivity** (160bxv3), **r/macapps** (1qquk54) y **Hacker News** (28979602) | Destacan captura rápida y uso desde 2018. Otra persona complementa Things con fichas para limitar trabajo simultáneo. | Tab y Enfocar uno reducen pasos. Medir captura global en Tauri, que no queda demostrada por Ctrl+K en la web. |
| **AnyList, App Store** (522167641) | Valoran no olvidar ingredientes al planificar juntos. El formato del planificador no encaja con todos. | Primero asegurar cantidades y precios de punta a punta. Posponer colaboración compartida. |

**Qué conservaría.** Frente a tener que abrir un archivo privado para capturar algo, el buzón sellado permitió añadir una tarea sin mostrar las anteriores. Frente a tener que abandonar una sesión al cambiar de plan, la rotación conservó el trabajo hecho. Frente al registro diario de todo o nada, una hoja mínima se puede convertir en completa. Son ventajas observadas para esas necesidades, sin afirmar exclusividad de mercado.

**Riesgo de abandono temprano.** Mi hipótesis principal es que en la primera semana pesa más no entender cómo recuperar el diario, dudar de cuánto cuesta la compra o desconfiar de una cuenta atrás que carecer de otro módulo. Validarlo con pruebas moderadas de primer uso y seguimiento voluntario a siete días, sin recoger texto del diario.

## 6. Checklist de Cierre para Producción Real (Web + Android Play Store + Desktop)

- [x] **Local.** Alta, error de clave, bloqueo tras recarga ordinaria, autoguardado de entrada, escritura sellada sin red y recuperación del pendiente tras F5.
- [x] **Higiene.** Cero registros persistidos por esta auditoría en la bóveda real. Se abrió el control de nueva conversación sin enviar mensajes. Eliminé los registros sintéticos en el origen aislado, incluidas las dos sesiones de entrenamiento, y retiré el almacenamiento de prueba. Verifiqué el regreso al alta inicial. Cerré la pestaña local y el servidor temporal, restablecí red, CPU y viewport, y eliminé la grabación. No conservé carpeta de capturas. No edité código fuente, claves, archivos de respaldo ni sincronización del usuario.
- [ ] **Datos y recuperación.** Hacer una copia cifrada de prueba con texto, fotos, GIF, historial y posdatas. Restaurar en perfil limpio, validar recuentos y adjuntos, probar clave equivocada y archivo incompleto sin alterar la bóveda de origen. Documentar pérdida de contraseña y comprobar el mecanismo de recuperación ofrecido por la versión entregada.
- [ ] **Privacidad.** Verificar por separado que los registros, cachés y tráfico de sincronización no expongan texto ni secretos. Comprobar qué queda visible en Split-Lock. Antes de enviar a IA mostrar contenido exacto y destino, solicitar confirmación y cancelar sin tráfico. Repetir para fallbacks, adjuntos, voz remota y MCP. No considerar E2EE local una garantía sobre un proveedor externo.
- [ ] **Web/PWA.** Ensayar instalación limpia, primera visita sin caché, actualización interrumpida, reconexión tras cambios simultáneos y almacenamiento escaso. Repetir con datos grandes y lector de pantalla. Revisar teclado, foco, zoom, contraste de estados y áreas táctiles. Aplicar **WCAG, contraste mínimo** (WCAG 2.2, 1.4.3).
- [ ] **Rendimiento.** Medir en Android de gama media con trazas y varias repeticiones. Separar apertura fría de caliente y recoger tiempos de interacción, tareas largas, CPU y memoria durante barra, copa, selector OKLCH, atmósfera y sesión de 30 minutos.
- [ ] **Play Store.** Verificar versión firmada, requisitos vigentes de API objetivo en Play Console, permisos mínimos y fallos al negar cámara y avisos. Completar **Seguridad de los datos** (10787469) y política de privacidad coherentes con tráfico y **SDK de terceros** (13323374). Revisar la **declaración de salud** (14738291) por entrenamiento, nutrición y bienestar, y contrastar ficha, funciones y avisos con la **política de contenido de salud** (16679511). No certifiqué cumplimiento ni acceso a Play Console.
- [ ] **Android real.** Probar teclado, gesto atrás, zonas seguras, 2×2 y 4×2, notificaciones discretas, hora de silencio, pantalla bloqueada, reinicio, Bluetooth y música. Contrastar proveedor seleccionado, audio audible y registro de red sin guardar credenciales.
- [ ] **Desktop y MCP.** En instalación limpia de Tauri comparar atajos globales, bloqueo al suspender, actualización, lectura del mismo respaldo y permisos. Contrastar las herramientas MCP expuestas con la UI mediante una bóveda de ensayo y permiso explícito. Revisar denegación y revocación. La presencia de un botón en la web no acredita paridad.

## 7. Roadmap Priorizado de Cierre (Máximo 3 Sprints Cortos)

| Sprint | Responsable sugerido y alcance | Criterio de salida |
|---|---|---|
| **1. Obligatorio antes de producción** | Web y QA corrigen E1. Compras corrige C1 y C2. Audio corrige V1. Plataforma verifica recuperación, consentimiento, builds y requisitos de distribución por canal. | Borrado y cancelación sin excepciones ni pérdida de foco. ×1, ×2 y ×4 coinciden en detalle y cocina. Ningún subtotal incompleto se presenta como final. Silencio cancela la señal y la cola. Evidencia de restauración, pruebas nativas y proveedores antes de habilitarlos. Mantener cerrado cada canal sin evidencia. |
| **2. Retención y comodidad** | Diseño y producto resuelven A1, H1, E2, C3 y T1–T2. Rendimiento investiga D1. Validar con principiantes y personas que vuelven a la semana. | Poder explicar la recuperación, capturar una tarea desde Hoy y reconocer el siguiente ejercicio en pausa. Negativos con error visible. Comparar trazas de Diario antes y después en el mismo equipo. |
| **3. Después del lanzamiento** | Explorar exportación legible opcional, guía contextual de progresiones y personalización de widget a partir de uso observado. | Elegir una mejora según pruebas de seguimiento. Sin ampliar el alcance hasta verificar que el uso básico se mantiene fiable. |

**Decisión de reapertura.** Repetir los cuatro P1 en el artefacto que se pretende publicar y documentar resultados por plataforma. Si falta restauración, pruebas Android o evidencia de proveedores, el canal o la función correspondiente sigue sin aprobación.
