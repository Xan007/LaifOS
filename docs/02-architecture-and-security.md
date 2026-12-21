# 02 — Arquitectura y Seguridad

## Monorepo desacoplado
```text
apps/
  web/        # PWA principal (PC Windows + Android) + laboratorio /dev/ui
packages/
  crypto/     # Argon2id, AES-256-GCM, HKDF, BIP-39, outbox asimétrico
  core/       # Modelos, colecciones cifradas separadas, lógica de bóveda .laifos
  ui/         # Base UI + tokens OKLCH + componentes Motion
workers/
  api/        # Worker de sincronización opcional y relay
```

## Modelo de almacenamiento (Bóveda local `.laifos` + IndexedDB)
- **Sin base de datos de usuario en la nube por defecto.**
- **Stores de IndexedDB (`laifos-vault`, `v2` en `packages/core`):**
  - `vault_meta`: metadatos en claro (`v: 1`, `vaultId`, `salt`, `kdfParams`, `authVerifierHash`, `sealedBoxPublicKey`, `createdAt`, `updatedAt`).
  - `encrypted_records` (`keyPath: "id"`, índices por `entityType` y `updatedAt`): `{ id, entityType, version, updatedAt, deletedAt, envelope }`. Cada registro se valida con **Zod** al escribir/leer y se cifra con `dataKey` (`AES-256-GCM`) usando **AAD estricto**: `laifos-v1|record|<entityType>|<id>`.
  - `offline_queue` (`keyPath: "id"`): sobres sellados `{ id, createdAt, sealedBox }` capturados en **Modo sellado / Sin descifrar** (`sealOfflineItem`: entradas completas de Diario en Tiptap JSON + `plainText`, pendientes `todo_item`, o notas rápidas `quick_habit_note`); al desbloquear, `unlockVault` los descifra, los fusiona en sus colecciones reales cifradas y limpia la cola.
- **Formato `.laifos` (backup cifrado):**
  - Contenedor JSON UTF-8 versionado con colecciones separadas (`journalEntries`, `journalTemplates`, `emotions`, `habits`, `habitLogs`, `plans`, `todos`, `phrases`, `boundaries`, `settings`, `chatThreads`, `chatMessages`, `secrets`), cifrado con `backupKey` y validado con Zod antes de reemplazar IndexedDB.
  - Carpeta opcional de adjuntos cifrados (imágenes/GIFs) para que la bóveda siga siendo rápida en Android.
- **Sincronización opcional.** La copia principal está en IndexedDB. Puedes elegir una carpeta privada de Dropbox o Google Drive, o un servidor propio.

## Criptografía y desbloqueo (E2EE)
- **Derivación y cifrado (`packages/crypto`):**
  - **Argon2id** (`hash-wasm`, `v: 1`, por defecto `memorySize: 65_536` KiB / 64 MiB, `iterations: 3`, `parallelism: 1`, salt aleatoria de 16 bytes) con límites defensivos para prevenir DoS desde metadata manipulada.
  - **HKDF-SHA256** con separación explícita por dominio (`laifos-v1|subkey|data`, `laifos-v1|subkey|backup`, `laifos-v1|subkey|auth-verifier`) para derivar `dataKey`, `backupKey` y `authVerifier`.
  - **AES-256-GCM** con IV aleatorio de 96 bits (12 bytes), etiqueta de 128 bits, soporte opcional de `AAD` y sobre versionado `{ v: 1, alg: "AES-256-GCM", iv, ct }` en Base64URL.
  - **Backups `.laifos` (`v: 1`):** contenedor JSON UTF-8 `{ format: "laifos-backup", v: 1, createdAt, kdf, salt, envelope }` cifrado con `backupKey` y `AAD` atado a `laifos-v1|backup|v1|<createdAt>`.
  - **2FA opcional (TOTP RFC 6238):** secreto Base32 de 160 bits, URI `otpauth://` y verificación `HMAC-SHA1` con ventana ±1 paso (30s).
- **Recuperación**. El respaldo necesita su contraseña. Los códigos de recuperación sirven para el segundo factor.
- **Baja fricción:** sin código TOTP obligatorio en cada entrada (lección de V1). Passkeys/biometría local como mejora opcional en Fase 3.
- **Offline real ("sobres sellados"):**
  - Sin internet (o con la bóveda bloqueada), el usuario puede crear nuevas entradas/notas/pendientes.
  - Se cifran con cifrado híbrido **`RSA-OAEP-256 + AES-256-GCM`** (`v: 1`, sin límite de tamaño de nota) usando la clave pública local en un **outbox asimétrico en IndexedDB**; la clave privada se guarda cifrada con `dataKey`.
  - **No se pueden leer entradas antiguas offline** sin desbloquear la clave maestra.
  - Al recuperar conexión/desbloquear, el outbox se descifra, se integra en su colección y se borra.
- *(La auditoría de V1 en `%USERPROFILE%\Documents\diario\packages\crypto` ya se realizó y sirvió de referencia para `packages/crypto`.)*

## Búsqueda semántica E2EE y API keys locales
- **Búsqueda semántica en Diario:** operará **localmente en el cliente** usando embeddings generados en el dispositivo y guardados cifrados en IndexedDB (junto a la colección `journal`), o enviando consulta a un proveedor de IA configurado únicamente sobre entradas autorizadas explícitamente por el usuario. Ningún índice en claro sale del dispositivo por defecto.
- **Flujo `Pedir opinión a la IA` → `Chat`:** antes de consultar a la IA, la interfaz muestra la vista previa exacta del contexto (entrada actual + opción explícita de incluir límites personales). Al abrir `Seguir hablando en el Chat`, el hilo precarga únicamente esa entrada en memoria cliente.
- **IA agnóstica con cadena de fallback (`packages/core/src/ai/`):**
  - LaifOS no está amarrado a ningún proveedor único. Soporta **Groq**, **Gemini**, **OpenAI**, **Anthropic**, **OpenRouter**, **Ollama** (local, sin llave) y **`openai-compatible`** (con `baseUrl` personalizada para DeepSeek, LM Studio o proxies).
  - Todas las llaves de proveedores de IA (junto con **Klipy** y **Unsplash**) viven **cifradas dentro de la bóveda local** (`UserSettings`), y se sincronizan cifradas. Al hacer una consulta se usan en memoria.
  - Si el modelo principal falla (rate limit `429`, error `5xx`, `408`, timeout o fallo de red), el router salta automáticamente al siguiente modelo habilitado en `aiFallbackChain`. Nunca hace fallback si el usuario canceló la petición (`AbortError`).

## Backend zero-knowledge (`workers/api`, Cloudflare D1 + R2)
- **Sincronización E2EE**. El servidor recibe sobres cifrados, metadatos y un verificador de acceso. La contraseña maestra, `dataKey` y `backupKey` se quedan en el dispositivo. El relay es una excepción de privacidad independiente del almacenamiento. El Worker ve las llaves y el contenido enviado al proveedor durante la petición.
- **Tablas en D1 (`workers/api/migrations/0001_initial.sql`):**
  - `vaults`: metadata pública (`vault_id`, `account_key`, `salt`, `kdf_params_json`, `sealed_box_public_key_json`), `auth_verifier_hash` (PBKDF2-SHA256 con `server_salt` propio sobre el `authVerifier` del cliente; nunca se guarda el verificador crudo), `totp_enabled`, `totp_secret_enc` (cifrado con `SERVER_ENC_KEY`) y `recovery_codes_hash_json` (solo hashes SHA-256 de un solo uso).
  - `sessions`: sesiones por dispositivo (`session_id`, `device_id`, `device_label`, `scope`: `'full'` o `'sealed_only'`, `token_hash` SHA-256 del bearer token, nunca en claro).
  - `sync_records`: sobres `AES-256-GCM` opacos con `version` y `server_seq` monotónico por bóveda para sincronización delta sin depender del reloj del cliente.
  - `sealed_queue`: sobres híbridos `RSA-OAEP-256 + AES-256-GCM` subidos desde modo sellado.
  - `blobs_meta`: metadatos de adjuntos cifrados almacenados en **R2** bajo `<vault_id>/<blob_id>` (límite 5 MiB por objeto).
- **Relay stateless anti-CORS (`/api/v1/relay/ai` y `/api/v1/relay/media`):**
  - Requiere sesión autenticada (`full`).
  - Valida el host destino contra una **allowlist explícita** (HTTPS obligatorio, bloquea `localhost`, IPs privadas y metadata `169.254.169.254`).
  - Reenvía la API key únicamente en memoria para esa petición: cero persistencia y cero logs.
- **Despliegue personal:** `SINGLE_USER_MODE = "true"` en `workers/api/wrangler.toml` limita el servidor a 1 sola bóveda registrada; `ALLOWED_ORIGINS` restringe CORS a tu dominio de Cloudflare Pages (cada origen de desarrollo se configura de forma explícita).


## Integridad de la sincronización

- IndexedDB guarda el token completo cifrado con la clave de datos y vinculado al servidor y a la sesión. Al leer una sesión antigua con la bóveda abierta se migra el token. Quedan en claro los metadatos de conexión, la cola de IDs y el token limitado de subida para el modo sellado. El bloqueo cancela las solicitudes y descarta el acceso a las claves. JavaScript no garantiza el borrado físico inmediato de cadenas ni de objetos CryptoKey.
- El cliente guarda cada edición y su pendiente juntos. El servidor asigna la secuencia dentro de la escritura condicional en D1. El máximo por bóveda es monotónico mientras se conserven las bajas como registros. No purgues filas de sincronización manualmente. El cursor solo avanza tras recibir y validar páginas. El cliente conserva la copia local de Diario si hay conflicto.
- El servidor admite hasta ocho registros por lote y página, 900 000 caracteres de texto cifrado por registro, 4 MiB por envío, 256 KiB por sobre sellado y 64 sobres pendientes por bóveda. El cliente envía cuatro registros por tanda. Un registro demasiado grande queda pendiente. Los adjuntos cifrados de R2 admiten 5 MiB. D1 y R2 carecen de transacción conjunta.
- Una sesión revocada se elimina sin borrar registros ni pendientes. En Ajustes puedes volver a conectar la misma bóveda. La restauración comprueba los registros antes de sustituirlos. El cambio de contraseña local prepara los registros y confirma datos y metadatos en una sola transacción. Con sync activo se rechaza antes de escribir. La rotación distribuida de datos y adjuntos sigue pendiente. Desconectar y cambiar la contraseña local deja la copia remota con la contraseña anterior.
- D1 controla los intentos por cuenta y origen junto con un filtro en memoria. Antes del login solo se devuelven sal y parámetros de derivación. Una cuenta inexistente recibe una sal sintética estable. Los parámetros personalizados o el registro público aún podrían permitir distinguir cuentas.
- El alta de TOTP caduca a los cinco minutos y queda vinculada a la sesión. El paso usado al activarlo queda consumido. La recuperación compara y actualiza la lista de hashes de forma condicional. Revocar una sesión revoca los tokens del mismo dispositivo en esa bóveda.
- El relay solo admite destinos HTTPS permitidos en el puerto estándar, sin redirecciones. Acepta hasta 1 MiB de entrada y 4 MiB de respuesta JSON, con un plazo de 20 segundos. La PWA excluye la API del fallback de navegación y usa la red para peticiones autenticadas.

## Carpetas privadas y límites de confianza

- IndexedDB v3 conserva los almacenes anteriores. En `sync_state`, `primary` mantiene Cloudflare y `folder` contiene el proveedor, los tokens, el identificador aleatorio del dispositivo, las versiones conocidas y los archivos procesados en un sobre local AES-GCM. No se exporta esa sesión a la carpeta. Sin proveedor activo, las escrituras locales no añaden filas a la cola. Al desconectar Cloudflare se conserva una referencia de versiones para retomar las ediciones.
- La carpeta solo publica `vault-meta.json` con versión, identificador, sal, parámetros de derivación, hash del verificador, clave pública de sellado y fecha de actualización. Este verificador permite comprobar contraseñas sin conexión. Elige una contraseña maestra robusta. El proveedor observa tamaños, rutas y tiempos de acceso y puede borrar u ocultar cambios. El cifrado no garantiza disponibilidad ni detección de una reversión completa.
- Cada escritura crea un lote inmutable en `devices/<deviceId>/delta-<timestamp>-<uuid>.enc`. AES-GCM autentica `laifos-v1|delta|<vaultId>|<deviceId>|<timestamp>-<uuid>`. Cada registro interior mantiene su propio cifrado y AAD. Los binarios usan `blobs/<blobId>.enc` y `laifos-v1|blob|<blobId>`. La restauración comprueba el verificador antes de descargar los lotes, valida los registros y exige los secretos de la bóveda antes de sustituir los datos.
- Diario conserva la ascendencia de las ediciones para diferenciar versiones sucesivas de ramas concurrentes. Una rama desplazada con texto genera una copia identificada por el IV de esa versión. Los demás registros se comparan por fecha, versión e IV. Las bajas viajan como registros. Los relojes de los dispositivos influyen en la selección. El cursor y las confirmaciones se escriben en una transacción que comprueba el estado local.
- **Compactación segura con snapshots verificados:** `compactCloudFolder` fusiona los snapshots y lotes `delta-*.enc` vigentes en `snapshots/snapshot-<timestamp>-<uuid>.enc` (AAD `laifos-v1|snapshot|<vaultId>|<snapshotId>`), preservando copias de conflicto de Diario y blobs activos de Entidades. El cliente **relee, descifra y valida** el snapshot antes de actualizar el cursor local y eliminar lotes anteriores. Si falla la escritura o la verificación, los lotes originales permanecen intactos. Al sincronizar, `pull()` ignora IDs antiguos que ya figuren en `compactedFileIds` de un snapshot verificado para recuperar dispositivos desconectados sin pérdida.
- **Exportación legible sin secretos:** `exportReadableVault` genera Markdown y JSON legibles de Diario (incluyendo `emotionCheckIns`), Hábitos (con raíces), Planes, Pendientes, Frases y Límites, excluyendo estrictamente `vault_secrets`, llaves privadas y API keys.
- Los sobres del modo sellado siguen disponibles localmente y en el servidor propio. En Dropbox y Drive se incorporan tras desbloquear. El navegador mantiene los permisos de carpeta cifrados mientras la bóveda está bloqueada.
- La PWA consulta directamente a los proveedores de IA y medios. Las rutas de relay siguen disponibles para clientes anteriores. El cliente actual evita enviar las claves y solicitudes al servidor de sincronización. Los proveedores que bloquean las peticiones de navegador por CORS pueden no funcionar de forma directa. Las solicitudes autorizadas al proveedor elegido son independientes de la copia cifrada.
- La confianza en quien distribuye el código web y en los scripts que carga sigue siendo necesaria. El auxiliar opcional de Google ve tokens de autorización. No recibe la contraseña ni las llaves de cifrado de la bóveda. Consulta la [guía de configuración](04-sync-dropbox-gdrive.md).
## Entidades vivas

`@laifos/entities` contiene los esquemas Zod, el bus de eventos y la máquina de estados. No depende de React ni del DOM. Solo se exige Reposo. Si falta otro dibujo, el escenario conserva la animación de Reposo. El bus local comunica acciones, nunca texto del Diario ni nombres de hábitos o planes. Al escribir se silencian las frases. Despejar oculta a las entidades que respetan esa preferencia.

El estudio de Ajustes trabaja con imágenes locales y tinta sobre un lienzo de 256 × 256. Cada animación genera una tira horizontal WebP transparente (PNG si el navegador lo necesita) y un proyecto gzip con capas PNG, encuadre y vínculos entre frames. El historial de deshacer dura la sesión de edición. Se admiten hasta 63 frames por tira para mantener el ancho por debajo de 16 384 píxeles. El límite por objeto de R2 se aplica sobre el sobre cifrado.

El registro `entity` lleva perfil, frases, preferencias y referencias opacas. Solo el sobre del perfil va a D1. IndexedDB v4 añade `encrypted_blobs` sin eliminar almacenes anteriores. Cada objeto se cifra con AES-256-GCM, `dataKey` y AAD `laifos-v1|blob|<blobId>`. La sincronización sube los objetos a R2 o a `blobs/<blobId>.enc` en Dropbox y Google Drive antes de publicar el perfil y descarga las referencias faltantes al conectar o sincronizar. Los cambios sin conexión quedan en la cola habitual.

El archivo `.laifos` incluye los perfiles y sus objetos dentro del cifrado global de la copia, con el mismo límite total. Se validan las referencias antes de reemplazar la bóveda y se vuelven a cifrar con la clave de destino. Las copias antiguas se leen con estas colecciones vacías. Al cambiar la contraseña se actualizan juntos los registros, los blobs y los metadatos locales.

Al bloquear se invalida el repositorio, se limpian los buffers registrados y los lienzos, y se cierran los bitmaps. El escenario usa `ImageBitmap` sin crear URLs de objeto. El estudio y el escenario solo se montan en la sesión desbloqueada.

## Asistente con herramientas

Chat y el panel rápido (Ctrl+K o Cmd+K) comparten hilo, cancelación y política dentro de la bóveda abierta. En la pantalla de bloqueo y en modo sellado el panel queda desmontado. Las consultas del Diario que solo piden una opinión siguen su flujo independiente.

Cada turno usa la cadena de modelos configurada al empezar. Para ahorrar contexto se ofrecen primero las herramientas relacionadas con el pedido. El modelo puede solicitar otra sección mediante `load_tools`, que solo añade definiciones. Los resultados de lectura se envían completos tras la confirmación, sin recortar el contenido aprobado. El cliente traduce las llamadas y sus resultados entre OpenAI compatible, Anthropic y Gemini. Si un proveedor rechaza las herramientas o falla de forma recuperable, el siguiente recibe el historial del turno, incluidos los resultados autorizados. El modo JSON opcional para Ollama y compatibles necesita un modelo capaz de seguir el protocolo. Cada argumento se valida con Zod en el dispositivo. Hay un máximo predeterminado de doce acciones por turno.

### Qué se comparte

Enviar comparte el mensaje con los proveedores de la cadena. El envío incluye el historial visible del hilo. Durante la misma sesión se reutiliza el permiso solo si los mensajes coinciden con lo ya intercambiado y la cadena de modelos y destinos sigue igual. Al desbloquear de nuevo, cambiar de destino o incluir contexto local se muestra el historial para que puedas decidir. La autonomía se guarda al elegirla y se aplica desde el próximo mensaje. Incluso con autonomía total, se muestra el contenido de las lecturas antes de remitirlo. Se excluyen las entradas identificadas con párrafos privados. Las búsquedas de medios requieren confirmar la consulta al servicio externo. Las herramientas de ajustes y sincronización exponen una selección explícita de campos. Las credenciales se usan en el cliente para autenticar las peticiones. No hay herramientas para leer secretos, ejecutar código arbitrario ni pulsar controles del navegador.

El cifrado protege el almacenamiento y la sincronización. El proveedor de IA puede leer lo que decidas enviarle. Revisa el contenido y los destinos de la cadena antes de compartir. Un texto del diario o una respuesta externa puede contener instrucciones engañosas. La validación del formato por sí sola no demuestra la intención del usuario.

### Cambios y recuperación

- **Directo con cuidado** pide permiso antes de borrar, limpiar dibujos, reiniciar un plan o modificar la autonomía o la cadena de modelos.
- **Preguntar antes de editar** también pide permiso para las demás escrituras.
- **Total sin preguntar** permite incluso borrar directamente. El permiso para compartir contenido sigue siendo independiente.

Las escrituras pasan por EncryptedRepo y se registran en la cola cuando corresponde al modo de sincronización. Los dibujos de Planes se guardan en el relleno del paso o del plan. Entidades guarda el proyecto editable y la hoja WebP como blobs cifrados. La interfaz actualiza la colección afectada. Si se agota la cuota tras una acción, el chat conserva el resumen del turno e indica la interrupción. No se repiten las escrituras para pedir otra respuesta. El resumen de acciones se cifra junto con la respuesta.

Parar interrumpe las solicitudes y las confirmaciones pendientes. Una escritura ya confirmada puede terminar. Deshacer aplica los cambios inversos en orden, con comprobación de la versión local para evitar pisar una edición posterior. Puede detenerse ante un conflicto. La pila vive en memoria hasta cerrar la sesión o recargar. Deshacer no retira información ya compartida, archivos descargados ni operaciones de sincronización. Bloquear cierra el turno y descarta la pila.

## Arranque e hidratación local

1. `VaultGate` espera a que `hasVault()` determine si corresponde crear o desbloquear. El registro del service worker queda fuera de esta decisión.
2. Al enviar el formulario se puede descargar el código del marco mientras el cliente procesa el acceso. La anticipación de pestañas también importa solo código.
3. Tras autenticar, `OpeningFrame` muestra navegación inerte. `readVaultBase` lee ajustes, frases y límites en paralelo. Antes de aplicar resultados se comprueba que siga activa la misma sesión.
4. Con la bóveda abierta, los hooks de Hábitos, Diario y Chat leen sus colecciones. Planes inicia la lectura al entrar en la sección. Cada sección mantiene su propio estado de carga y puede mostrar un error de lectura sin revelar el error interno.
5. Los esqueletos son estáticos en estructura. No se guardan vistas descifradas, recuentos ni textos del usuario para acelerar el arranque. El modo sellado conserva su ruta independiente.
