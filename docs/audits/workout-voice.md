# Voz en Entreno

## Uso

En Ajustes de voz, ordena los proveedores con las flechas. Toca una voz para ponerla primera y abrir sus ajustes. En «Preparar avisos», revisa las frases pendientes y pulsa «Preparar». Para usar una voz del dispositivo, selecciona una de las voces locales en español y pulsa «Probar». Si cambias de equipo y no está instalada, se elige otra voz local en español.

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
