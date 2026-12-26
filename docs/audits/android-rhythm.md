# Widgets y avisos locales en Android

## Diseño

Del widget de racha de Duolingo tomamos el encuadre a sangre, la expresión grande y una sola cifra. De Gentler Streak tomamos la lectura rápida del estado de entrenamiento y el acceso a la siguiente acción. El dibujo parte de la silueta de la mascota de LaifOS. La galería SVG y el lienzo de Android comparten trazos, con diferencias de tipografía y ajuste según el lanzador.

## Prueba en el teléfono

1. En Ajustes → Widgets, activa «Actualizar en pantalla de inicio». El modo discreto viene activado. Al desactivarlo solo se permiten nombres de rutina del catálogo público. Los demás aparecen como «Entreno».
2. Mantén pulsado un espacio libre de la pantalla de inicio. En Widgets → LaifOS añade Compañero y día y Entreno rápido. Prueba 2×2 y arrastra el borde hasta 4×2. Cambia ambos colores en Apariencia y registra un hábito. Comprueba el conteo y el destino al tocar cada widget con la bóveda abierta y cerrada.
3. Pulsa «Limpiar datos del widget». Deben desaparecer los conteos y nombres guardados hasta que vuelvas a activar la actualización.
4. En Ajustes → Notificaciones activa los avisos y acepta el permiso. Usa «Probar notificación». Si lo rechazas, vuelve desde «Abrir ajustes de Android». El sonido y la vibración se ajustan en el canal Descansos de entreno.
5. Activa «Avisos de descanso en entreno». En Hábitos → Entreno inicia una rutina en Uno a uno, completa una serie y apaga la pantalla. Compara el momento del aviso con la hora de fin. Repite con +15 s, volviendo antes del final y con Saltar. No debe llegar un aviso antiguo. Android puede demorar la entrega en reposo.
6. Bloquea la bóveda durante el descanso. Toca el widget para continuar, cambia a Rotando y termina. Desbloquea y comprueba que aparece una sola sesión en Historial.
7. Prueba el cierre con hábitos pendientes. Repite tras completarlos, escribir en el diario, terminar un entreno o elegir descanso. Comprueba también el horario de silencio y las acciones Abrir hoy y Hoy descanso.

## Alcance

El plan se renueva al volver a la bóveda. El cierre solo se calcula para hoy. Las vueltas suaves se programan para los días 3 y 6 sin volver, se dejan diez días completos de silencio y se permiten otras dos en los días 17 y 20. Los avisos de vencimiento usan la fecha límite explícita y se agrupan por día. El modo discreto evita mostrar detalles. La prueba de notificación es manual.

Para Google Play usa la propiedad de Gradle `-PplayStore`. El permiso del instalador externo queda reservado para la distribución directa configurada con origen de versiones. La compilación de depuración no sustituye la revisión del paquete de publicación.
