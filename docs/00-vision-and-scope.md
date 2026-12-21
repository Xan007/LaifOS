# 00 — Visión y Alcance de LaifOS

## Problema
Cuando la energía cae a cero (episodios depresivos, bloqueo ejecutivo, vivir solo), las apps tradicionales de productividad fallan porque exigen disciplina constante y abruman con listas largas. LaifOS nace para **acercarse con suavidad**, reducir la fricción y ayudar a sostener lo básico sin culpa.

## Mapa de 5 secciones + Ajustes
Sin pestaña de estadísticas pasivas ni barra global de "estado/bajón": las métricas locales se calculan en segundo plano en el navegador para adaptar suavemente sugerencias o proponer `Despejar`, nunca como gráficos muertos ni botones para etiquetarte.

1. **Hoy:** Punto de aterrizaje en **1 sola columna centrada**, pensado para días buenos y días pesados. Prioridad visual: **Presencia/Personita + frase propia → acción primaria `Escribir hoy` → tus 2 límites siempre visibles sin desplegar → hábitos de hoy (`+`, `-`, `+/-`) con enlace `Gestionar` → 1 paso discreto del Plan**.
2. **Diario:** Layout estilo Notion sin fricción: **Historial** con búsqueda dual (palabras clave + búsqueda semántica/IA) y filtros + **editor Tiptap 3** limpio con portada (**Unsplash**, **Klipy** o subida local), sticker/ícono (**Klipy** o subida local), fila de emociones personalizable y **plantillas de preguntas** en 1 clic (*Escritura libre*, *Diario del día*, *Episodio de ansiedad* y plantillas propias). Dentro de cada entrada, **`Pedir opinión a la IA`** (siempre con vista previa y confirmación explícita de contexto: entrada actual + opción de incluir límites personales) genera un bloque de análisis con preguntas reflexivas y ofrece **`Seguir hablando en el Chat`** con esa entrada precargada.
3. **Hábitos:** Gestión completa de hábitos (`+`, `-`, `+/-`), tira visual de 7 días (`L M M J V S D`) sin textos de regaño, ritmo libre o semanal, recordatorio suave opcional y sección colapsable de `Pausados`. Comparte el mismo estado vivo con `Hoy`.
4. **Planes:** Pendientes sueltos + Planes con estética física de **post-it** (no tarjetas SaaS de 3 columnas), donde cada paso tiene un **cuadrito táctil** para rellenar con pincel o GIF.
5. **Chat:** Chat personal con IA multi-proveedor (con fallbacks, citas desplegables de *referencias consultadas* y permiso explícito antes de enviar contexto) + acceso al estudio de **Entidades / Personitas**.
6. **Ajustes (`Mi base` + Sistema):** Toda la gestión administrativa vive aquí (no regada con links dentro de `Hoy`): **Mis frases**, **Mis límites**, tono/nombre del sistema, **proveedores de IA con cadena de fallback configurable**, API keys de **Klipy** y **Unsplash**, seguridad E2EE/2FA opcional y backups.

## Sistema de hábitos (inspirado en Habitica, sin economías ni castigos)
- **Sin monedas, tiendas ni recompensas canjeables:** LaifOS no pone economías ni "premios por puntos" entre tú y tu propio sistema.
- **3 tipos de hábitos:**
  - **Positivo (`+`):** Fomentar algo bueno (reacción positiva de la Personita y sube suavemente la barra de energía diaria).
  - **Negativo (`-`):** Registrar un tropiezo que quieres frenar (baja suavemente la barra de energía del día con piso en `0`, sin jamás matar a la Personita ni generar culpa; responde calmada, ej. *"Anotado. Seguimos."*).
  - **Dual (`+/-`):** Dos caras en una sola fila (ej. *Comer bien* `+` / *Comida chatarra* `-`) para poder recuperarte el mismo día tras un tropiezo.
- **Cero daño automático nocturno por defecto** y modo `Despejar` siempre disponible para pausar ruido en días pesados.

## Principios
- **Activación conductual sin culpa:** proponer **1 solo paso concreto y realista**. Cero optimismo tóxico, cero rachas punitivas.
- **Tono real y editable:** nombre visible del sistema, trato del asistente y estilo editables desde Ajustes.
- **Propiedad y portabilidad:** bóveda local `.laifos` con colecciones cifradas separadas, sincronizable por el usuario (Drive, Syncthing o USB).

## Alcance del MVP
1. **Core E2EE y bóveda `.laifos`** (Argon2id + HKDF + AES-256-GCM + BIP-39, sin TOTP obligatorio, outbox sellado offline).
2. **Hoy** con Personita viva, frase propia, límites visibles, hábitos (`+`/`-`/`+/-`) y 1 paso del Plan.
3. **Hábitos** con CRUD completo, ritmo libre/semanal (`L M M J V S D`), recordatorio opcional y pausados.
4. **Diario Tiptap 3** estilo Notion con historial dual (texto/semántica), plantillas en 1 clic, Unsplash / Klipy / subida local y flujo `Pedir opinión a la IA` hacia `Chat`.
5. **Planes estilo post-it** con cuadritos interactivos pintables / GIF.
6. **Chat IA responsable** (multi-proveedor con fallbacks y confirmación explícita de contexto) + **estudio de Entidades dibujables**.
7. **Ajustes (`Mi base` + Sistema)** y **Web Push (PWA)** en PC y Android.

## Fases posteriores
- **Fase 2:** Exportación legible completa (MD/JSON + media), backups streaming amigables con RAM móvil, evaluación de bot privado de Telegram.
- **Fase 3:** Passkeys/biometría local, wrapper ligero (Tauri), integraciones externas/MCP y sincronización opcional con APIs gratuitas.

## Al entrar y cambiar de sección

La pantalla de acceso conserva el fondo y el espacio del formulario mientras se comprueba la bóveda local. Tras validar la contraseña aparece la estructura de Hoy. Las secciones que aún se están leyendo muestran formas neutras, sin títulos, cantidades ni fragmentos del historial. Si tocas «Escribir hoy» durante la lectura del Diario, la app espera a saber si ya existe una entrada de hoy antes de crearla.
