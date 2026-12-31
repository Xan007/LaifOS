# Voz en Entreno

## Uso

Abre «Entreno» en la barra inferior del móvil o debajo de «Planes» en el menú del PC. Si aparece «En pausa», pulsa «Retomar» para continuar una sesión anterior.

En Ajustes de voz, ordena los proveedores con las flechas. Toca una voz para ponerla primera y abrir sus ajustes. En «Preparar avisos», revisa las frases pendientes y pulsa «Preparar». Para usar una voz del dispositivo, selecciona una de las voces locales en español y pulsa «Probar». Si cambias de equipo y no está instalada, se elige otra voz local en español.

## Orden de las voces

En «Proveedores de voz» puedes ver quién puede recibir las frases. La preparación empieza por el primer proveedor disponible. Si falla, se intenta con el siguiente. Si tarda más de 2,4 segundos en preparar un aviso o 1,2 segundos en generar un comentario de la sesión, se pide también al siguiente. Si el segundo gana por rapidez, durante un minuto pueden empezar los dos a la vez. Cuando el primero vuelve a ganar, se recupera la espera habitual.

Se usa un solo resultado por frase. Cancelar la otra petición no garantiza que el proveedor deje de cobrarla. Para evitar envíos de voz, elige primero la voz del dispositivo. Los comentarios con IA requieren su propia autorización para generar texto.

La cuenta atrás usa audios ya preparados, voz local o señales. Si eliges «Probar» para escuchar una voz concreta, la prueba se limita a esa voz.

## Temporizador y cuenta atrás

En Guía completa puedes elegir una cuenta de tres o cinco segundos, o quitarla. También puedes cambiarla en Voz y sonidos durante el entreno. Solo avisos cortos mantiene la cuenta de tres. Si la preparación dura lo mismo que la cuenta, se oyen los números primero y el ejercicio se anuncia al empezar. Con cero segundos de preparación se empieza directamente.

Activa «Frases guardadas durante el ejercicio» para escuchar comentarios en bloques largos. Se alternan sin repetir hasta agotar las opciones. Si usas una voz de Fish o Gemini, revisa los textos y pulsa «Preparar» tras cambiar la cuenta, las frases o la voz. Si falta un clip, LaifOS busca otro ya preparado, una voz local en español o una señal. Los avisos dependen de que el sistema permita reproducir audio y mantenga activa la pantalla de entreno.

En Temporizador, escribe la actividad antes de empezar o cámbiala en «¿Qué hiciste?» al terminar. Abre «Guardados» y pulsa el lápiz para editar un temporizador. «Actualizar» conserva el mismo temporizador. Con «Terminar y guardar» también puedes registrar una sesión de cronómetro.

Al pulsar Atrás o «Pausar y salir», el entrenamiento queda en **Entreno → Retomar**. Puedes dejar varias rutinas, temporizadores, calentamientos o sesiones de movilidad en pausa. Se conservan en este equipo hasta que termines o descartes cada una, incluso si cierras la app o bloqueas la bóveda. LaifOS cifra el avance al cambiar de fase o de serie y cada dos segundos mientras el reloj está activo. Si la app se cierra de golpe, se recupera el último guardado.

La última configuración se conserva en este equipo. La sección principal y la rutina seleccionada se recuerdan durante dos días. Pasado ese tiempo, abre Entreno para buscar las sesiones pendientes.

## Comentarios con IA durante el ejercicio

En una rutina o un temporizador, abre **Voz y sonidos** con la guía completa. En **Comentarios con IA**, toca **Revisar y activar para esta sesión**. Verás el mensaje, los modelos de texto y las filas que se pueden enviar. Elige voz local o autoriza también la síntesis de las frases generadas con los proveedores indicados. La voz local evita enviar las frases a otro servicio, pero el texto sigue usando tus modelos de Integraciones. Las peticiones pueden consumir saldo.

La app prepara comentarios al entrar en una serie o durante la preparación o el descanso anterior. El modelo recibe la fila de esa serie con el ejercicio, el tipo de temporizador, la duración y los momentos previstos para hablar. Según la actividad, incluye la posición, el ciclo y las repeticiones. No se incluyen notas ni historial. Si ajustas la duración o cambias de ejercicio y la nueva fila no estaba aprobada, desactiva y vuelve a revisar para incluirla.

El reloj elige cuándo reproducir cada frase. Si el audio llega tarde, se intenta la voz local en español. Si falta el texto, se usa una frase guardada si tienes esa opción activa o se deja el hueco en silencio. Los clips generados se mantienen en memoria. Las series demasiado cortas y el cronómetro sin límite no tienen comentarios programados. Al cerrar el entrenamiento, silenciar o bloquear la bóveda, tendrás que volver a activar la IA.

## Sonidos

Elige Voz, Tonos o Silencio. En Señal puedes elegir pitido, campana o silbato. Una señal marca el inicio y dos marcan el descanso. En Personalizar señales puedes cambiar un aviso concreto.

El tic-tac es opcional. Reloj alterna dos golpes de un reloj de pared. Cronómetro usa el clic de un cronómetro mecánico. La muestra dura tres pulsos. En Avisos puedes limitarlo al tramo final. El tic-tac deja paso a la cuenta atrás.

Las grabaciones de Freesound tienen licencia CC0 y están incluidas en la aplicación. El inventario está en `apps/web/public/workout/sources.txt`.

## Voz y privacidad

Fish Audio y Gemini pueden preparar los avisos que ves antes de confirmar. «Probar» usa una frase de muestra. El entrenamiento busca los clips preparados en orden de prioridad y usa la voz local para nombres, tiempos y repeticiones. Si no hay una voz local en español, se usan avisos básicos disponibles o sonidos.

En «Frases con IA» puedes revisar la petición y generar variantes con los modelos de texto de Integraciones, en orden. Revisa o edita el resultado antes de pulsar «Guardar y preparar». Los números de la cuenta atrás y los avisos de tiempo se mantienen exactos. Con la voz del dispositivo basta con «Guardar».

Los avisos estándar se guardan en el dispositivo. Las frases personalizadas se guardan en la bóveda y sus audios se cifran en este equipo. Al bloquear se libera la copia en memoria. Si cambias de equipo o de voz, prepara los avisos que falten. El entrenamiento usa los audios preparados sin esperar a la red.

## Móvil y PC

La sincronización de la bóveda mueve contenido guardado. El reloj de una serie necesita compartir cambios de fase, pausas y plazos en vivo. Esta versión no enlaza dos pantallas.

Para una siguiente iteración, el móvil puede llevar el reloj y emitir el audio mientras el PC muestra la sesión y ofrece pausa y salto. El emparejamiento sería voluntario con un QR de un solo uso, una sala temporal por sesión y mensajes cifrados en los dispositivos. Un Worker con Durable Objects y WebSockets podría retransmitir los mensajes sin guardar el entreno. Cada cambio debería incluir un número de secuencia y el plazo de la fase. Al reconectar se pide el estado actual y se descartan los avisos vencidos. Solo el dispositivo principal registra series. Si se corta la red, sigue funcionando por su cuenta.

Antes de publicar ese modo hay que probar desconexión, órdenes repetidas, relojes desfasados, cierre de la bóveda y cambio de dispositivo de audio. Usar dos dispositivos simultáneos con la misma bóveda no activa esa función.
