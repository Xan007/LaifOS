# Tu copia cifrada en Dropbox o Google Drive

## Si solo quieres usar LaifOS

Puedes crear una bóveda y usarla sin cuenta. Exporta un respaldo `.laifos` antes de borrar datos del navegador o cambiar de equipo.

1. En el PC, abre **Ajustes → Sincronización**. Elige **Conectar con Dropbox** o **Conectar con Google Drive**. Autoriza tu cuenta. Deja abierta la pestaña hasta que aparezca la última sincronización.
2. En Android, abre la misma PWA en el navegador donde quieras guardarla. En **Ya tengo una bóveda**, elige **Traer desde Dropbox** o **Traer desde Google Drive**, autoriza la misma cuenta y escribe tu contraseña maestra. Comprueba tus datos antes de instalar la PWA.
3. Si ya existe una bóveda en Android, haz un respaldo. Usa Ajustes para reconectar la misma bóveda. Dos bóvedas diferentes necesitan perfiles o cuentas separados.
4. **Desconectar** conserva la copia local y los archivos remotos. Borra la sesión local del proveedor. Para retirar el permiso por completo, revoca el acceso desde Dropbox o Google. Guarda un respaldo antes de eliminar datos de la aplicación en el proveedor.

La app sincroniza al desbloquear, cuando vuelve la red, al volver a la pestaña y unos tres segundos después de guardar. Con la PWA cerrada no hay sincronización en segundo plano. Si una sesión caduca, sigue escribiendo y vuelve a conectar desde Ajustes. Evita editar la misma entrada desde dos equipos si quieres evitar copias de conflicto.

## Si publicas la app

Configuras cada proveedor una vez para la app. Cada persona elige su cuenta. Publica la PWA con HTTPS y usa el mismo origen en los dos dispositivos. En desarrollo usa localhost con el puerto de Vite. El origen no lleva barra final y el retorno OAuth sí, por ejemplo `https://app.example/`. Si cambias de dominio, los datos locales del navegador no se trasladan solos.

### Dropbox

1. En [App Console](https://www.dropbox.com/developers/apps), pulsa **Create app**. Selecciona **Scoped access** y **App folder**. Elige un nombre disponible. El nombre de la carpeta dentro de Apps depende del nombre autorizado por Dropbox.
2. En **Permissions**, habilita `files.metadata.read`, `files.content.read` y `files.content.write`. Guarda con **Submit**. Evita Full Dropbox.
3. En **Settings → OAuth 2 → Redirect URIs**, añade la raíz exacta de la PWA con barra final. Para la app de escritorio (Tauri v2), registra exactamente `http://127.0.0.1:48291/oauth/callback`. Para Android registra el retorno HTTPS descrito al final. Registra por separado el retorno local si lo necesitas.
4. Copia **App key** en `VITE_DROPBOX_CLIENT_ID`. No copies el App secret. Durante el desarrollo habilita las cuentas de prueba en la consola y comprueba el estado de publicación antes de compartir la app.
5. LaifOS pide acceso sin conexión con PKCE. La renovación depende de que Dropbox conceda el token de renovación y el permiso siga vigente. Consulta la [guía de OAuth de Dropbox](https://developers.dropbox.com/oauth-guide).

### Google Drive

1. En [Google Cloud Console](https://console.cloud.google.com/), crea o selecciona el proyecto. Abre **APIs y servicios → Biblioteca**, busca **Google Drive API** y habilítala.
2. En **Google Auth Platform**, configura la marca, los datos de contacto y la audiencia. Para probar con otras cuentas, añádelas como usuarios de prueba. Revisa el estado de publicación antes de distribuir.
3. En **Acceso a datos**, añade únicamente `https://www.googleapis.com/auth/drive.appdata`. La [carpeta privada de la aplicación](https://developers.google.com/workspace/drive/api/guides/appdata) está oculta. Conserva respaldos independientes.
4. En **Clientes**, crea un ID OAuth de tipo **Aplicación web**. Añade el origen de la PWA en **Orígenes de JavaScript autorizados**. Para el modo persistente añade también la raíz con barra final en **URI de redireccionamiento autorizados**. Para Android añade el retorno HTTPS descrito al final a las URI de redireccionamiento autorizadas.
5. Copia el ID en `VITE_GOOGLE_CLIENT_ID`. Sin Worker auxiliar se utiliza [Google Identity Services](https://developers.google.com/identity/oauth2/web/guides/use-token-model). Cuando venza el acceso, pulsa **Reconectar Google Drive**. Permite las ventanas emergentes de la PWA.

### Variables públicas de Vite

Copia `apps/web/.env.example` en `apps/web/.env.local` o usa las variables de compilación de Pages. Rellena solo los servicios que quieras habilitar.

```dotenv
VITE_DROPBOX_CLIENT_ID=
VITE_GOOGLE_CLIENT_ID=
VITE_GOOGLE_OAUTH_SERVER_URL=
VITE_SYNC_SERVER_URL=
```

Reinicia Vite o recompila y publica la PWA. Las variables VITE son públicas. Deja en blanco el servidor de sincronización para una instalación sin servidor preseleccionado. Los dos proveedores de carpeta funcionan sin él.

### Renovación opcional de Google

Usa esta opción solo si confías en el administrador del Worker. El Worker procesa los códigos y tokens OAuth en memoria. Con esos permisos puede acceder a los archivos cifrados de la carpeta. El cliente conserva el cifrado de la bóveda.

- En el Worker configura `GOOGLE_CLIENT_ID` con el mismo cliente web y `ALLOWED_ORIGINS` con los orígenes exactos. Desde `workers/api` usa `npx wrangler secret put GOOGLE_CLIENT_SECRET` para el secreto de ese cliente. Despliega el Worker.
- Define `VITE_GOOGLE_OAUTH_SERVER_URL` con el origen HTTPS del Worker y recompila. Vuelve a autorizar Google Drive.
- Las rutas son `POST /api/v1/oauth/google/exchange` y `POST /api/v1/oauth/google/refresh`. Sin credenciales responden 501. No guardan sesiones en D1. Evita registrar cuerpos de petición y respuesta o la consulta de la URL de retorno en sistemas de diagnóstico.
- Si una cuenta de prueba deja de renovar, revisa la autorización y la publicación del proyecto. Consulta el [flujo de autorización de Google](https://developers.google.com/identity/protocols/oauth2/web-server).

### Comprobación antes de compartir

Prueba con una cuenta de ensayo en dos perfiles. Confirma la subida y restauración, un cambio sin conexión y la recuperación tras revocar el acceso. Revisa que la aplicación solo solicite su carpeta. Conserva los identificadores del mismo proyecto al publicar actualizaciones para mantener el acceso a los archivos existentes.

## Retorno de Android

Para Dropbox puedes usar la misma raíz HTTPS registrada para la PWA, con barra final. Configura `VITE_DROPBOX_ANDROID_REDIRECT_URI` con esa dirección antes de compilar el APK y despliega la PWA actualizada. El estado distingue el retorno de Android del navegador. Si el navegador no abre la app automáticamente, toca **Abrir LaifOS**. El APK valida el estado y canjea el código directamente con Dropbox.

Para Google y para Dropbox sin esa variable, publica el Worker con la ruta pública `GET /api/v1/oauth/android/callback`. En el proveedor que use el Worker registra exactamente `<origen HTTPS del Worker>/api/v1/oauth/android/callback`, sin barra final. Antes de compilar configura `VITE_GOOGLE_OAUTH_SERVER_URL` con ese origen. Dropbox usa el mismo origen salvo que definas `VITE_ANDROID_OAUTH_SERVER_URL`. Para Google permite `https://localhost` en `ALLOWED_ORIGINS` y mantén el secreto del cliente solo en el Worker.

El proveedor vuelve por HTTPS. El Worker redirige a `laifos://oauth/callback` con el estado y un código temporal o un error. Excluye las consultas de esta ruta de los registros del proxy y del Worker. El verificador PKCE del salto de autorización queda en la app hasta el intercambio. Si se cierra el proceso durante la autorización, inicia otra conexión.
