# LaifOS

Espacio personal cifrado de extremo a extremo (E2EE) para diario, hábitos, planes, pendientes, entidades vivas y asistente multi-proveedor opcional. Diseñado para PC y Android como PWA offline-first.

## Instalación

En **Releases** de este repositorio, descarga `LaifOS-Windows-x64.exe` para Windows o `LaifOS-Android.apk` para Android. Si el repositorio es privado, inicia sesión en GitHub con una cuenta que tenga acceso. El archivo `SHA256SUMS.txt` permite comprobar las descargas.

Para conectar los botones de descarga a tu copia del repositorio, ejecuta `npm run configure:releases` antes de compilar. Usa la versión de Tauri y el remoto de GitHub `origin`. Guarda los enlaces en un archivo local excluido de Git. Los proveedores de sincronización requieren [configuración adicional](docs/04-sync-dropbox-gdrive.md).

## Estructura del monorepo

- `apps/desktop` — Aplicación de Windows con Tauri.
- `apps/mobile` — Aplicación de Android con Capacitor.

- `packages/crypto` — Argon2id, HKDF-SHA256, AES-256-GCM, TOTP RFC 6238, sobres sellados híbridos (`RSA-OAEP-256 + AES-256-GCM`) y empaquetado `.laifos`.
- `packages/core` — Esquemas Zod, `IndexedDbVaultAdapter` v4, `VaultManager`, respaldos `.laifos`, exportación legible (`exportReadableVault`), sincronización E2EE (local, Dropbox, Google Drive, Cloudflare opcional) y router agéntico de IA con fallbacks.
- `packages/entities` — Motor puro de entidades vivas, esquemas Zod, bus de eventos y máquina de estados.
- `workers/api` — Backend opcional zero-knowledge en Cloudflare Workers (D1 + R2 + TOTP + OAuth helper opcional para Google).
- `apps/web` — PWA principal (React 19 + TypeScript + Tailwind v4 OKLCH + Base UI + Motion + Tiptap 3) y laboratorio visual `/dev/ui`.

## Comandos

```bash
npm run dev          # Inicia la PWA en modo desarrollo
npm run typecheck    # TypeScript estricto en los 5 workspaces
npm run test         # Suite Vitest en los 5 workspaces
npm run build        # Compilación de producción de @laifos/web (PWA + SW)
```

## Documentación

- [Hoja de ruta (`docs/PLAN.md`)](docs/PLAN.md)
- [Sistema de diseño (`docs/01-design-system.md`)](docs/01-design-system.md)
- [Arquitectura y seguridad (`docs/02-architecture-and-security.md`)](docs/02-architecture-and-security.md)
- [Despliegue en Cloudflare (`docs/03-deploy-cloudflare.md`)](docs/03-deploy-cloudflare.md)
- [Sincronización con Dropbox y Google Drive (`docs/04-sync-dropbox-gdrive.md`)](docs/04-sync-dropbox-gdrive.md)
