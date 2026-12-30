# LaifOS 0.1.11 | Verificación de cierre

28 de diciembre de 2026. Complemento de la [auditoría inicial](qa-production-audit-report.md).

**GO para comprobar el APK en Android físico.** La publicación queda pendiente de las cuatro pruebas del final. Se verificó el código del espacio de trabajo, incluidos los ajustes posteriores a 0.1.11. No se generó ni se publicó una nueva versión firmada.

## Resultados del bundle de producción

Se sirvió `apps/web/dist` por loopback en Chrome con Playwright, perfiles aislados y bóvedas de prueba. En los recorridos finales de los cuatro P1 hubo cero errores de consola y cero excepciones de página. En una ejecución anterior de Compras hubo tres errores de conexión que no se reprodujeron en las dos pruebas finales.

| Caso | Estado | Evidencia |
|---|---|---|
| E1 | PASS | Cancelar y Esc devolvieron el foco al botón de borrar. La confirmación eliminó la sesión y el foco quedó en Historial. El control compartido del foco da prioridad al diálogo superior. |
| C1 | PASS | Desde cantidades 2 y 1, ×2 dio 4 y 2, ×4 dio 8 y 4. Al recargar en el paso 2 y reabrir, se conservaron paso y escala en ambos casos. Pruebas unitarias de ×1, ×2 y ×4. |
| C2 | PASS | Con dos artículos y un precio ausente se mostraron el subtotal conocido de $18.000 y el artículo por completar. Se probaron el cierre parcial y el cierre por $21.000 al agregar $3.000. La receta indicó el precio faltante. |
| V1 | PASS local | Silencio cortó la muestra en Ajustes y en sesión. Cambiar a Fish Audio interrumpió la voz local. Chrome informó reproducción y cola inactivas. «Empieza» duró 1,44 y 1,47 s según los eventos de voz. |
| E2 | PASS | Tras pasar de uno a uno a rotación, F5 conservó 01:30 en pausa y Flexiones inclinadas. Reanudar y saltar dejó ese ejercicio en pantalla. |
| C3 | PASS | −100 conservó el signo y bloqueó Guardar. Se aceptaron 0 y 9.999.999. |
| A1 | PASS | Aviso antes de crear, descarga inicial de 3.834 bytes y entrada directa. Importación local, Dropbox y servidor propio bajo opciones avanzadas. Drive oculto sin configurar. |
| H1 | PASS | Se guardó un pendiente en Hoy y el primer hábito abrió el formulario en un toque. |
| D1 | PASS en la muestra | Las tres aperturas mostraron el título en menos de 50 ms. Persisten intervalos largos durante el montaje del historial. |
| T1 | PASS | Se selló un pendiente y se desbloqueó la bóveda. Se comprobó el plural en prueba unitaria. |
| T2 | PASS | Seguridad indica que el segundo factor está en preparación y explica la contraseña, la copia y la biometría de Android. |
| Respaldo | PASS automatizado | Diez colecciones con comparación íntegra tras restaurar en otro IndexedDB de prueba. Diario con emociones, imagen y GIF incrustados, posdata, raíz y hoja, ejercicios, rutina con calentamiento, sesión, receta, precios y lista. |

En la prueba de respaldo se rechazaron contraseña incorrecta, truncamiento y corrupción sin crear una bóveda parcial. Se comparó el origen tras cada fallo y se comprobó que una importación dañada tampoco alterara el destino restaurado. La prueba web verificó los bytes de descarga y los mensajes de error. Véanse [prueba de datos](../packages/core/tests/richBackup.test.ts) y [prueba del archivo descargado](../apps/web/tests/backupFile.test.ts).

Se eligieron tres ejercicios seguidos desde las sugerencias. Árboles incluye la indicación de dónde plantar una hoja. Mapa, opinión y chat muestran los destinos previstos. La voz remota identifica la muestra y el proveedor. Se probaron cancelación y cola con dobles de prueba, sin claves reales ni llamadas de pago. No se certificó la respuesta de servicios externos.

## Rendimiento de Hoy a Diario

Chrome a 390 × 844 con CPU 4×, bóveda nueva por recorrido y 900 ms de espera en Hoy. Se usó el primer fotograma en que el encabezado mostraba Diario como aproximación al feedback. El intervalo máximo se midió desde la pulsación en los primeros 21 intervalos de animación.

| Medida en ms | Prueba 1 | Prueba 2 | Prueba 3 |
|---|---:|---:|---:|
| Intervalo máximo antes, repetición local | 214 | 212 | 212 |
| Intervalo máximo después | 103 | 131 | 119 |
| Título visible después | 44 | 38 | 47 |

La auditoría original registró 417 ms. El peor intervalo de la nueva muestra fue 131 ms, un 69 % menor que la referencia histórica y un 39 % menor que los 214 ms de la repetición local. El perfil inicial mostró evaluación del paquete del editor en un historial vacío. Se separó la carga de Tiptap, se anticipó la carga del historial y se dejó un fotograma para el encabezado. Estas mediciones no garantizan 60 fps continuos.

## Controles técnicos

- 769 pruebas aprobadas en 158 archivos. Crypto 19, Core 323, Platform 21, API 46, MCP 10, Entities 48 y Web 302.
- Typecheck, build web, sincronización de Capacitor, compilación Kotlin de depuración y cargo check finalizaron sin errores. Rust emitió 83 advertencias. También aparecieron avisos de Gradle y mapas de código fuente de terceros.
- Se contaron 1.036 archivos TS, TSX y CSS del repositorio, con un máximo de 300 líneas.
- Se revisaron 64 capturas de recuperación, creación, primera copia, Hoy, buzón, seguridad, presupuesto y pausa. Se alternó la clase de tema de la aplicación en 1280 × 800, 1440 × 900, 390 × 844 y 360 × 800. El desbordamiento horizontal del documento fue de 0 px en las 64 capturas.

## Antes de publicar

- [ ] Con auriculares Bluetooth y Spotify, iniciar una serie, probar la voz y activar Silencio. Comprobar volumen, corte y ausencia de avisos atrasados.
- [ ] Bloquear la pantalla durante un descanso y volver tras el aviso. Comprobar tiempo, ejercicio y ausencia de duplicados.
- [ ] Instalar los widgets 2×2 y 4×2, redimensionarlos y revisar acciones, actualización y privacidad con la bóveda bloqueada.
- [ ] Restaurar una copia .laifos real en un perfil Android vacío, conservando el original. Comparar recuentos, imágenes, GIF, posdatas y sesiones.
