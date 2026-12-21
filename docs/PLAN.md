# PLAN.md — Hoja de ruta de LaifOS

Cada sesión aborda **1 sola tarea** concreta y verificable.

## Paso 0 — Laboratorio visual aislado (`/dev/ui`) (Completado)
Objetivo: probar y **sentir** colores, tipografía, calma visual y animaciones antes de escribir lógica de negocio.
- [x] Inicializar monorepo base (Vite + React 19 + TypeScript + Tailwind v4 + Base UI + Motion) con la ruta `/dev/ui`.
- [x] Definir tokens OKLCH editables (Claro/Oscuro + degradados ambientales tipo Raycast dentro del panel `Paleta`).
- [x] Pulir Topbar mínimo (`Despejar`, `Paleta`, `Ajustes`) y dock inferior flotante móvil (5 ítems centrados: `Hoy · Diario · Hábitos · Planes · Chat`).
- [x] Validar vista **`Hoy`** en 1 sola columna centrada (Personita + frase → `Escribir hoy` → 2 límites visibles → hábitos `+`/`-`/`+/-` con enlace `Gestionar` → 1 paso discreto del Plan).
- [x] Validar vista **`Hábitos`** (CRUD completo, tira visual `L M M J V S D`, ritmo libre/semanal, recordatorio suave opcional y sección `Pausados`).
- [x] Rediseñar **`Planes`** con estética física de **post-it** y cuadritos táctiles pintables / GIF.
- [x] Limpiar **`Diario`** Tiptap 3 estilo Notion (`/` anclado al cursor, sin fondos genéricos ni inputs de URL de GIF; buscador Klipy / subida local).
- [x] Construir **`Ajustes` (`Mi base` + Sistema):** Mis frases, Mis límites, tono, proveedores de IA con cadena de fallback configurable, API keys de Klipy y Unsplash, seguridad y backups.
- [x] **Pausa de validación:** el usuario aprobó todas las funcionalidades principales en PC y móvil.

## Paso 1 — `packages/crypto`, `packages/core` y bóveda local `.laifos` (Completado)
- [x] Auditar módulos criptográficos reutilizables de V1 antes de escribir `packages/crypto`.
- [x] Implementar Argon2id + HKDF + AES-256-GCM + TOTP RFC 6238 en `packages/crypto`.
- [x] Implementar outbox asimétrico (sobres sellados `RSA-OAEP-256 + AES-256-GCM`) en IndexedDB para captura offline.
- [x] Definir formato `.laifos` con colecciones cifradas separadas, Zod y tests unitarios en `packages/core`.
- [x] Implementar router agnóstico de IA con cadena de fallback configurable (Groq, Gemini, OpenAI, Anthropic, OpenRouter, Ollama, Compatible OpenAI).
- [x] Implementar **Modo sellado / Sin descifrar** completo (Tiptap 3 en Diario y Pendientes sellados con `RSA-OAEP-256 + AES-256-GCM`, sin acceso a historial ni IA).
- [x] Paridad total de `/` con `/dev/ui`: editor **Tiptap 3** real (`/` anclado al cursor, barra `Aa`, emociones, plantillas) y **Planes** estilo post-it (color OKLCH, `Painter`, máscara GIF `destination-out`).

## Paso 2 — Núcleo del MVP en `apps/web` (Completado)
- [x] Hábitos (`+`, `-`, `+/-`) con ritmo libre/semanal, Sistema del Árbol (hojas completas/mínimas y raíces), pendientes y planes estilo post-it.
- [x] Diario con **Tiptap 3** integrado + modal Klipy / Unsplash / subida local + `EmotionFieldExplorer` 2D.
- [x] Ajustes (`Mi base` + Sistema) y paleta OKLCH persistida.
- [x] **Estudio de entidades** en Ajustes. Foto propia y tinta en capas, animación por estados, frases, vista previa y escenario opcional.
- [x] Motor puro en `@laifos/entities`, eventos tipados, pausa al escribir y modo Despejar.
- [x] IndexedDB v4 con gráficos cifrados, sincronización por R2, Dropbox y Google Drive y respaldo en `.laifos`.

## Paso 3 — `workers/api` (Sync E2EE + 2FA TOTP + Relay anti-CORS + PWA) (Completado en código)
- [x] Backend zero-knowledge en `workers/api` (Hono + Zod + D1 + R2 + PBKDF2-SHA256 + TOTP + SSRF allowlist).
- [x] Motor de sincronización E2EE en `@laifos/core` (IndexedDB v2–v4 con `sync_state` y `sync_outbox`, resolución de conflictos en Diario sin pérdida).
- [x] Integración de sync, 2FA TOTP (QR SVG 100% local), sesiones activas y pantalla `Conectar a mi bóveda sincronizada` en `apps/web`.
- [x] PWA instalable (`vite-plugin-pwa`, caché WASM offline, `/api/*` estrictamente `NetworkOnly`).
- [ ] Configurar Web Push (VAPID) para pings suaves en PC y Android *(requiere claves VAPID y despliegue de `workers/api`)*.

## Paso 4 — Endurecimiento y Fase 2
- [x] Exportación legible (Markdown/JSON en `exportReadableVault`, excluyendo secretos y API keys) y verificación integral de respaldo `.laifos` (hábitos con raíces, check-ins emocionales, entidades + blobs cifrados, planes y ajustes).
- [x] Auditoría de `lockVault()` y ciclo de vida de `URL.createObjectURL` / `URL.revokeObjectURL` en `apps/web`.
- [ ] Evaluar bot privado de Telegram, passkeys/biometría local, wrapper Tauri e integraciones externas *(Fase 2 opcional)*.

## Sincronización con almacenamiento personal (Completado en código)

- [x] Proveedor local por defecto, Dropbox App Folder, Google Drive appDataFolder y Cloudflare opcional.
- [x] Lotes cifrados por dispositivo, restauración y resolución de ediciones concurrentes con pruebas de varios dispositivos.
- [x] OAuth en el navegador y renovación opcional de Google mediante Worker sin almacenamiento.
- [x] Entrada y Ajustes con selección de proveedor. [Guía de configuración](04-sync-dropbox-gdrive.md).
- [x] Compactación conservadora con snapshots cifrados verificados (`snapshots/snapshot-<timestamp>-<uuid>.enc`), verify-before-delete y recuperación segura de dispositivos desconectados.
- [x] Sincronización real con Dropbox validada por el usuario.
- [ ] Validar permisos, renovación y recuperación con cuenta real de Google Drive en PC y Android *(requiere credenciales OAuth en Google Cloud Console)*.

## Asistente en Chat y panel rápido (Completado en código)

- [x] Integrar llamadas nativas y protocolo JSON opcional con la cadena de respaldo.
- [x] Validar argumentos, limitar acciones, cancelar turnos y confirmar el envío de datos consultados.
- [x] Conectar Diario, Mi base, Hábitos, Planes, Pendientes, Entidades, apariencia, medios, preferencias, respaldo y sincronización.
- [x] Incorporar dibujo vectorial, registro de acciones y Deshacer durante la sesión desbloqueada.
- [x] Ampliar el catálogo de Hábitos con raíces de fricción/experimentos (`add_habit_root`, `update_habit_root`, `delete_habit_root`) y registros de hoja mínima/nota de fricción.
- [x] Probar creación, dibujo y deshacer con Gemini y Groq en bóvedas temporales.
- [ ] Ampliar la validación en vivo a Anthropic, OpenRouter y servidores locales, especialmente con historiales largos *(requiere llaves / servidor local del usuario)*.

## Arranque y movimiento

- [x] Separar comprobación local, autenticación, preparación del marco y lectura por colección.
- [x] Sustituir esperas genéricas por formas específicas y anticipar el código de las pestañas.
- [x] Compartir respuesta al tacto, entrada de filas y transiciones con movimiento reducido.
- [ ] Medir el arranque en frío, el desplazamiento y la escritura con una bóveda grande en Android físico de gama media *(requiere hardware físico)*.
