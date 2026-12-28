# Despliegue en Cloudflare (Plan Gratuito)

Guía rápida para desplegar el backend zero-knowledge de LaifOS (`workers/api` + D1 + R2) y la PWA (`apps/web`).

## 1. Requisitos
- Cuenta gratuita de Cloudflare.
- Sesión iniciada con Wrangler:
  ```bash
  npx wrangler login
  ```

## 2. Crear base de datos D1 y bucket R2
Desde la raíz del repo:
```bash
cd workers/api
npx wrangler d1 create laifos-db
npx wrangler r2 bucket create laifos-blobs
```
Copia el `database_id` que devuelve `d1 create` y pégalo en `workers/api/wrangler.toml`.

## 3. Aplicar las migraciones de D1

Antes de actualizar, guarda un respaldo local y exporta D1. Pausa escrituras durante el cambio. Prueba primero en una instancia separada. La migración `0002_integrity.sql` reconstruye las claves de sobres y metadatos, reasigna secuencias repetidas y añade controles de acceso. No puede recuperar filas que ya se hayan sobrescrito.

```bash
npx wrangler d1 migrations apply laifos-db --remote
```

## 4. Configurar el secreto `SERVER_ENC_KEY`
Conserva el valor exacto de la llave si ya hay secretos TOTP cifrados. Cambiarla sin migrarlos impide abrirlos. Para una instalación nueva genera una llave aleatoria de 32 bytes y súbela como secreto del Worker (nunca la guardes en el repo):
```bash
openssl rand -base64 32
npx wrangler secret put SERVER_ENC_KEY
```

## 5. Configurar orígenes permitidos y modo personal
En `workers/api/wrangler.toml`:
- `ALLOWED_ORIGINS`: URL de tu frontend en Cloudflare Pages (por ejemplo `https://laifos.pages.dev`).
- `SINGLE_USER_MODE`: configura `"true"` antes del primer registro en una instancia personal y restringe el acceso hasta que hayas registrado tu bóveda. El primer registro disponible puede realizarlo cualquiera con acceso al Worker.

## 6. Desplegar el Worker (`workers/api`)
```bash
npx wrangler deploy
```
Guarda la URL resultante (`https://laifos-api.<tu-subdominio>.workers.dev`).

## 7. Desplegar la PWA (`apps/web`) en Cloudflare Pages
Antes de compilar, define `VITE_SYNC_SERVER_URL` en las variables de compilación de Pages o copia `apps/web/.env.example` en `apps/web/.env.local` y completa el valor. Para un despliegue manual, compila con la variable en tu equipo.

```dotenv
VITE_SYNC_SERVER_URL=https://laifos-api.tuusuario.workers.dev
```

Usa solo el origen HTTPS del Worker, sin rutas ni secretos. El valor es público y queda incluido en la PWA. Si cambia, reinicia Vite o vuelve a compilar y desplegar. Si lo dejas vacío, podrás escribirlo y pulsar **Probar conexión**. En desarrollo se admite HTTP en localhost. En Android, localhost apunta al propio teléfono.

Desde la raíz del repo:
```bash
npm run build --workspace=@laifos/web
npx wrangler pages deploy apps/web/dist --project-name=laifos
```

## Comprobaciones de actualización

- Configura explícitamente `SINGLE_USER_MODE` como `"true"` o `"false"`, `ALLOWED_ORIGINS` como lista separada por comas de orígenes exactos sin ruta ni barra final y `SERVER_ENC_KEY` como secreto aleatorio de 32 bytes en Base64. El Worker rechaza configuración ausente o llaves de menos de 32 caracteres. Para desarrollo añade el origen local con su puerto solo en ese entorno.
- Despliega el Worker y la PWA juntos tras aplicar las migraciones. Actualiza la PWA en cada dispositivo antes de reanudar la sincronización. Desbloquea una vez para migrar las sesiones antiguas. Revoca las sesiones antiguas si pudieron quedar expuestas.
- Comprueba salud, conexión, un envío y una descarga con una bóveda de prueba. Para verificar el acceso tras activar 2FA espera al código siguiente. Revisa que los registros de diagnóstico externos no capturen cuerpos, secretos, cabeceras ni URLs de proveedores.
- Conserva una copia de R2 junto con el respaldo de D1. Si necesitas revertir, restaura versiones compatibles del Worker, de la PWA y de los datos. Evita ejecutar la versión anterior sobre el esquema nuevo.

## Cómo conectar mi PC y mi Android en 2 minutos

Con el Worker y la PWA desplegados, guarda un respaldo local antes de empezar.

1. En el PC, desbloquea la bóveda y abre **Ajustes → Sincronización y 2FA**. Comprueba el servidor de `VITE_SYNC_SERVER_URL`. Puedes elegir **Usar otro servidor**. La prueba consulta `GET /health` antes de enviar credenciales. Si falla, revisa la dirección, el despliegue y el origen de la PWA en `ALLOWED_ORIGINS`.
2. Elige un alias sin datos personales y pulsa **Subir mi bóveda por primera vez**. Si ya la subiste, elige **Ya tengo mi bóveda en la nube (iniciar sesión)**. Si quedan pendientes, pulsa **Sincronizar ahora**. Puedes configurar 2FA y guardar los códigos de recuperación en un lugar seguro.
3. Cuando termine, pulsa **Conectar celular u otro dispositivo**. Escanea el QR con la cámara de Android o copia el enlace. Ambos incluyen solo el servidor y el alias como datos de conexión. Usa la dirección pública de la PWA en el PC para que sea accesible desde el celular.
4. Abre el enlace en el navegador que usarás en Android, sin crear otra bóveda. Comprueba el servidor y el alias, escribe tu contraseña maestra y pulsa **Conectar y sincronizar**. Si activaste 2FA, introduce el código cuando se solicite. Comprueba que aparezcan tus datos antes de instalar la PWA.
5. Si el navegador ya tiene una bóveda, desbloquéala y usa el inicio de sesión de Ajustes solo si es la misma. Para otra bóveda usa un perfil separado. **Desconectar este dispositivo** conserva tus datos locales.

## PWA y API en un solo Worker

Puedes omitir Pages y usar [Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/). Mantén los bindings, migraciones y secretos de la API anterior. Añade a `workers/api/wrangler.toml` esta sección de nivel superior.

```toml
[assets]
directory = "../../apps/web/dist"
not_found_handling = "single-page-application"
run_worker_first = ["/api/*", "/health"]
```

Usa el origen público del Worker en `ALLOWED_ORIGINS`, en los clientes OAuth y, si quieres ofrecerlo como servidor personal por defecto, en `VITE_SYNC_SERVER_URL`. Compila desde la raíz y despliega el Worker con sus archivos.

```bash
npm run build
cd workers/api
npx wrangler deploy
```

Comprueba que la raíz, el manifiesto y el service worker devuelvan los archivos de la PWA y que `/health` devuelva JSON. Para publicar solo la PWA con Dropbox o Google Drive en modo navegador basta un alojamiento estático. Consulta [la configuración de carpetas privadas](04-sync-dropbox-gdrive.md).

## Recordatorios opcionales por Web Push (Zero-Knowledge)

Los recordatorios son completamente opcionales y funcionan incluso si sincronizas tu bóveda con Dropbox/Google Drive o en solo local. El Worker solo almacena la suscripción push, tu zona horaria, la hora tranquila y el mensaje genérico elegido.

1. Genera un par de claves VAPID (P-256 / ES256):
   ```bash
   npx web-push generate-vapid-keys
   ```
2. Súbelas como secretos de Wrangler dentro de `workers/api`:
   ```bash
   npx wrangler secret put VAPID_PUBLIC_KEY
   npx wrangler secret put VAPID_PRIVATE_KEY
   npx wrangler secret put VAPID_SUBJECT
   ```
   Usa un `mailto:tu-correo@ejemplo.com` o tu URL HTTPS pública como `VAPID_SUBJECT`.
3. Aplica la migración `0004_push_reminders.sql` y despliega el Worker. El `wrangler.toml` ya incluye el Cron Trigger horario (`0 * * * *`) que evalúa suscripciones y limpia automáticamente las expiradas (`404`/`410`).

## Conexiones de IA y voz

En Integraciones, «Automática» usa el Worker para NVIDIA NIM. Otros proveedores se conectan directamente. «Cargar modelos» consulta el catálogo de NVIDIA sin enviar la clave. Para generar una respuesta sí se necesita una clave. «Probar Worker» consulta la salud del servicio sin llamar a los proveedores.

El Worker admite las rutas de modelos y chat de NVIDIA NIM. Para permitir un proveedor adicional, define `AI_PROXY_BASES` en el entorno del Worker con las direcciones HTTPS base exactas separadas por comas, incluida la versión de la API. Autoriza solo servicios de confianza. En la aplicación selecciona «Worker» para ese proveedor. La opción «Directa» requiere que el proveedor permita solicitudes del navegador.

En Ajustes de voz, Fish Audio usa el Worker. Gemini se conecta directamente. Cada origen web o de aplicación nativa que use el Worker debe figurar en `ALLOWED_ORIGINS`. Incluye el origen de desarrollo solo en el entorno local. Las rutas de IA y voz no requieren una sesión de bóveda. La validación del origen del navegador y el límite de solicitudes por instancia no sustituyen la autenticación.
