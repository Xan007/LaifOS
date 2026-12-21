# App Nativa de Escritorio (Tauri v2) y Móvil

LaifOS separa todas las capacidades nativas en el paquete `@laifos/platform` para mantener la versión Web/PWA ligera y 100% independiente de runtimes nativos.

## Requisitos en Windows (Tauri v2)
1. **Rust** (`rustup` con toolchain estable `x86_64-pc-windows-msvc`).
2. **Visual Studio Build Tools** con la carga de trabajo *Desktop development with C++*.
3. **WebView2 Runtime** (incluido por defecto en Windows 11 y mayoría de Windows 10).

## Comandos de desarrollo y compilación
Desde la raíz del monorepo:
```bash
# Web / PWA (intacta)
npm run dev:web
npm run build:web

# Escritorio (Tauri v2)
npm run dev:desktop
npm run build:desktop

# Móvil Android (Capacitor)
npm run build:mobile
npm run open:android
```

## App Nativa de Android (Capacitor)
La app de Android vive en `apps/mobile/` y reutiliza el mismo build de `apps/web/dist`. Todo código nativo de Capacitor vive aislado en `packages/platform/src/android-adapter.ts` y se carga bajo demanda (`import()` dinámico) solo cuando `detectRuntime() === 'android'`.

### Requisitos en Windows (Android)
1. **Android Studio** (con Android SDK 36 y Platform Tools).
2. **JDK 21** (Eclipse Adoptium u OpenJDK integrado en Android Studio).
3. Variables de entorno `ANDROID_HOME` y `ANDROID_SDK_ROOT` apuntando al SDK local.

### Compilar el APK desde Android Studio
1. Ejecuta `npm run build:mobile` desde la raíz del monorepo para compilar `@laifos/web` y sincronizar `apps/mobile/android/`.
2. Ejecuta `npm run open:android` para abrir el proyecto en Android Studio.
3. Espera a que Gradle sincronice y ejecuta **Build → Build Bundle(s) / APK(s) → Build APK(s)** (o **Run** en un emulador/dispositivo físico).

### Deep Links y acciones internas
- **OAuth PKCE:** `laifos://oauth/callback` es el último salto desde Custom Tabs. [Configura primero el retorno HTTPS](04-sync-dropbox-gdrive.md#retorno-de-android).
- **Entrada fea:** `laifos://open?action=ugly-entry` (abre el diario de hoy al desbloquear).
- **Vuelta suave:** `laifos://open?action=gentle-return` (abre la vista despejada al tocar una notificación local o el fondo del widget).

### Widget de pantalla de inicio (Zero-Knowledge)
1. Mantén presionado un espacio libre en la pantalla de inicio de Android → **Widgets**.
2. Busca **LaifOS** y arrastra la tarjeta a tu pantalla de inicio.
3. Activa o personaliza el widget desde **Ajustes → Mi base → Widget en pantalla de inicio** (visible solo en Android).
4. **Privacidad estricta:** el widget jamás recibe entradas del diario, pensamientos ni emociones detalladas; únicamente tu entidad activa, opcionalmente tu frase corta de `Mi base` y el botón de 1 toque **Soltar algo**.

### Recordatorios locales offline
En Android no necesitas Cloudflare Worker ni internet. `@capacitor/local-notifications` programa avisos locales diarios o por inactividad con un mensaje genérico elegido por ti, y reprograma silenciosamente el aviso de inactividad al desbloquear la bóveda. El permiso se pide al activar los avisos en Ajustes. El texto elegido puede verse en la pantalla de bloqueo.

### Privacidad y pruebas en Android

El widget y la frase requieren activación explícita, también tras actualizar desde las preferencias antiguas. El nombre, la imagen y la frase seleccionados pueden verse con la bóveda bloqueada. Desactivar el widget borra su copia local. La ventana de la app bloquea capturas y vistas previas recientes. La biometría permanece desactivada hasta integrar Android Keystore y verificarlo en hardware.

Antes de distribuir el APK prueba en un dispositivo los dos proveedores y su cancelación, los dos accesos del widget en frío y en caliente, el permiso y la entrega de avisos sin red, el teclado en Diario, Chat y desbloqueo, y las barras del sistema en ambos temas. Comprueba que Atrás cierra una capa por vez y que tras bloquear es imposible volver al contenido anterior.

## OAuth Loopback para Dropbox y Google Drive
En PC (Tauri), el comando Rust `start_oauth_loopback` levanta un servidor HTTP temporal en `127.0.0.1` en el puerto fijo **`48291`**, abre el navegador del sistema y se apaga en cuanto recibe el callback `code` + `state`.

- **Redirect URI loopback exacta:** `http://127.0.0.1:48291/oauth/callback`
- En **Dropbox App Console → Settings → OAuth 2 → Redirect URIs**, añade exactamente `http://127.0.0.1:48291/oauth/callback`.
- En **Google Drive**, configura el mismo cliente OAuth y el mismo retorno de escritorio en la compilación y en el Worker de intercambio. Si el cliente es distinto del de la PWA, usa una instancia del Worker con las credenciales de escritorio. Configura `VITE_GOOGLE_CLIENT_ID`, `VITE_GOOGLE_OAUTH_SERVER_URL` y los orígenes exactos de la aplicación en `ALLOWED_ORIGINS`. El secreto solo se configura en el Worker. El Worker recibe el código y los tokens de Google durante el intercambio y la renovación. Los archivos de la bóveda siguen cifrados.
- El navegador externo puede cerrarse sin avisar a la app. Usa **Cancelar** o cierra la ventana principal para liberar el puerto. La espera caduca a los cinco minutos. Si el puerto está ocupado, la app avisa sin cambiar el retorno.

## Arquitectura de la capa `@laifos/platform`
- `runtime`: `'web' | 'desktop' | 'android'`
- `capabilities`: flags declarativos (`localNotifications`, `webPush`, `globalShortcut`, `systemTray`, `desktopPetOverlay`, `homeWidget`, `biometricUnlock`, `nativeBackButton`).
- Los adaptadores nativos se cargan con `import()` dinámico solo cuando el runtime nativo está presente, evitando incluir código de Tauri/Capacitor en el bundle Web.

## Descargas y primera visita

La bienvenida aparece en la web cuando aún no hay bóveda local. Para probarla abre `/dev/ui?access=1` y elige Windows, Android o Desbloqueo. En una bóveda existente puedes abrir las descargas desde el pie del desbloqueo o desde Ajustes, en Mi base.

Las variables públicas opcionales de `apps/web/.env.example` se leen al compilar. Usa enlaces HTTPS públicos, sin credenciales.

- `VITE_RELEASE_VERSION` indica la versión de los instaladores.
- `VITE_DOWNLOAD_WINDOWS_URL` y `VITE_DOWNLOAD_ANDROID_URL` apuntan a cada archivo.
- `VITE_RELEASES_PAGE_URL` lleva al listado de versiones cuando falta un instalador.

Si falta el APK, el QR en escritorio abre la raíz pública de la web sin parámetros. La opción PWA aparece cuando el navegador ofrece la instalación.

## Privacidad y funcionamiento en Windows

Activa la entidad desde Mi base o la bandeja. La segunda ventana solo se crea con una entidad activa y la bóveda abierta. Recibe el nombre, el movimiento, los cuadros visibles de la animación en reposo y señales de reacción sin texto. Al bloquear se cierra y se descarta la imagen. La ventana principal conserva el acceso al repositorio cifrado.

Los recordatorios locales se reanudan al desbloquear. La app debe seguir abierta, también sirve la bandeja. La inactividad se cuenta desde que la ventana tuvo el foco durante esta ejecución. El texto personalizado de un aviso puede aparecer en la pantalla de bloqueo del sistema.

Antes de distribuir, comprueba la firma de cada instalador, el retorno OAuth de ambos proveedores, la entrega de avisos y el cierre de la entidad al bloquear en un equipo Windows con WebView2.

## Actualizar LaifOS

Desde la versión 0.1.3, LaifOS comprueba si hay novedades al abrirse y cada seis horas mientras está visible y con conexión. En **Hoy** o al desbloquear puedes elegir **Actualizar** o **Más tarde**. El aviso se aplaza un día. En **Ajustes → Mi base** puedes comprobar la versión y recuperar el aviso. La comprobación nativa consulta el archivo público de la última versión en GitHub sin enviar contenido de la bóveda.

- La web prepara la versión nueva en segundo plano. Al aceptar, se recarga la pestaña.
- Windows comprueba la firma del instalador y la versión antes de ejecutarlo. La app se reinicia al terminar.
- Android puede pedirte que permitas instalar desde LaifOS. Vuelve a la app y toca **Actualizar** otra vez. El sistema pide confirmación después de comprobar el paquete, la firma y la versión.

Las versiones anteriores a 0.1.3 necesitan una última instalación manual sobre la existente. Conserva tus datos locales y un respaldo.

### Preparar una publicación en Windows

Usa PowerShell 7 en la raíz del repositorio. Incrementa la versión de Tauri, Cargo, Android y escritorio y el código entero de Android. Ejecuta `npm run configure:releases` antes de compilar para generar los orígenes locales desde el remoto Git. Configura los identificadores públicos de OAuth en el entorno de compilación.

1. Compila el escritorio con `npm run build --workspace=@laifos/desktop -- --bundles nsis`. Después ejecuta `npm run build:mobile` y desde `apps/mobile/android` ejecuta `.\gradlew.bat assembleRelease testReleaseUnitTest`. La compilación móvil debe ser la última porque también prepara la PWA.
2. Ejecuta `./scripts/package-release.ps1`. El script utiliza las claves locales bajo `%LOCALAPPDATA%\LaifOS\Signing`, protegidas con la cuenta de Windows. Conserva un respaldo seguro de las claves y contraseñas fuera de Git. El archivo de firma de Tauri incluye la versión. No sustituye un certificado Authenticode.
3. Comprueba los paquetes y publica el commit de `main`. Ejecuta `./scripts/publish-release.ps1 -Notes <archivo>` con las notas públicas. Publica los seis archivos verificados en GitHub Releases y activa `latest.json` al final.
4. Despliega `apps/web/dist` en el proyecto de producción de Cloudflare Pages y comprueba los enlaces. Si solo cambias la web, basta con desplegar la nueva PWA.
