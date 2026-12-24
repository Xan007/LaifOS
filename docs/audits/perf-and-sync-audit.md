# LaifOS — Auditoría de Rendimiento, Sync en Dropbox y Deuda Estructural

**Fecha:** 2026-12-23
**Alcance:** `packages/core`, `packages/entities`, `packages/platform`, `apps/web`, `apps/mobile`, `apps/desktop/src-tauri`, `workers/api`, `workers/mcp`.

---

## 1.1 Auditoría de Dropbox y la explosión de ~200 archivos

### Causas raíz confirmadas (con evidencia en código)

1. **`compactCloudFolder()` nunca se invoca en producción (código muerto):**
   - `CloudFolderSyncEngine.compactCloudFolder()` (`packages/core/src/sync/cloud-folder-sync.ts:324-384`) solo se llama en pruebas unitarias (`packages/core/tests/cloud-folder-sync.test.ts:326,331`).
   - `SyncOrchestrator.run()` (`apps/web/src/features/sync/SyncOrchestrator.ts:62-84`) únicamente llama a `this.folders.syncNow(...)` y **jamás** ejecuta compactación ni existe botón manual en `Ajustes → Sincronización`.
   - Resultado: cada ciclo de sincronización con cambios crea un archivo `devices/<deviceId>/delta-<ts>-<uuid>.enc` que **nunca se consolida ni se elimina**.

2. **Ausencia de guardia contra escrituras sin cambios (No-Op Write Guard):**
   - `EncryptedRepo.put()` (`packages/core/src/storage/encrypted-repo.ts:94-134`) cifra con un IV aleatorio nuevo, incrementa `version`, escribe en IndexedDB y encola en `sync_outbox` **incluso si el contenido lógico es idéntico**.
   - `CloudFolderSyncEngine.run()` (`packages/core/src/sync/cloud-folder-sync.ts:297`) decide qué subir con `pending.has(record.id) || heads.get(record.id) !== record.envelope.iv`. Cualquier re-cifrado sin cambio lógico genera un IV nuevo y produce un archivo delta nuevo en Dropbox.

3. **Doble (o triple) listado recursivo completo de Dropbox en cada sync:**
   - `CloudFolderSyncEngine.run()` llama `metadata(adapter)` (`L288`, que llama `adapter.listFiles()`) y acto seguido `pull(adapter, ...)` (`L290`, que vuelve a llamar `adapter.listFiles()`), más un tercer `adapter.listFiles("blobs/")` si hay blobs (`L301`).
   - `DropboxFolderAdapter.listFiles(prefix)` (`packages/core/src/sync/dropbox-adapter.ts:53-72`) siempre solicita `list_folder({ path: "", recursive: true })` y filtra en cliente.

4. **Borrado secuencial sin `delete_batch` ni manejo de 429 en compactación:**
   - `compactCloudFolder()` (`L379-382`) borra archivo por archivo con `delete_v2` en bucle secuencial, propenso a `429 too_many_write_operations` cuando hay ~200 deltas acumulados.

5. **Nota de diseño Zero-Knowledge (sin `manifest.json` en claro):**
   - La arquitectura actual no usa `manifest.json` en texto claro (filtraría metadatos). En su lugar, cada snapshot cifrado (`snapshots/snapshot-<id>.enc`) incluye `compactedFileIds` autenticado bajo AEAD y se verifica re-descargando y descifrando antes de borrar deltas antiguos. Se conserva esta decisión de seguridad.

### Medición empírica Baseline (vitest con `CountingFolderAdapter`)

| Escenario | Archivos en nube | `listFiles` | `readFile` | `writeFile` | `deleteFile` |
|---|---:|---:|---:|---:|---:|
| 30 ediciones en 15 syncs | **17** (`vault-meta.json` + 16 deltas) | 30 (2/sync) | 15 | 15 | **0** |
| 1 escritura idéntica (no-op) + sync | +1 delta | 2 | 1 | **1** (outbox=1) | 0 |
| Sync en caliente con 200 deltas | 201 | 2 (recursivos) | 1 | 0 | 0 |
| Restauración en frío (Android nuevo, 200 deltas) | 201 | 1 | **201** | 0 | 0 |

---

## 1.2 Auditoría de Transiciones entre Pestañas y Fluidez en Android WebView

### Cuellos de botella identificados

1. **`VaultContext.tsx` y `useVaultSync.ts` sin memoización (cascada global de re-renders):**
   - `VaultContext.tsx:303-331` crea un objeto `value` nuevo en cada render y incluye `sync` completo (`syncStatus`, `pendingCount`, `rateLimitUntil`). Cada transición `idle → syncing → idle` o cambio de `pendingCount` re-renderiza todos los consumidores de `useVault()` en la app.
   - `useVaultSync.ts:290-313` retorna un objeto nuevo en cada render y reconstruye `shoppingInbox: createShoppingInbox(...)` cada vez.

2. **`AnimatePresence mode="popLayout"` y desmontaje completo de vistas:**
   - `VaultAppShell.tsx:216` usa `<AnimatePresence mode="popLayout" custom={direction}>` con `ViewTransition.tsx` desplazando `x: ±24px`.
   - `VaultPlansView` y `useShopping` desmontan sus hooks al cambiar de pestaña y vuelven a leer IndexedDB + descifrar al regresar.
   - Además, `VaultAppShell.tsx:112-141` carga **en el primer montaje** hábitos, diario, pensamientos, chat y entidades simultáneamente aunque el usuario solo vea `Hoy`.

3. **Animaciones `mode="wait"` y `layout="position"`:**
   - `mode="wait"` presente en `ChatComposer.tsx:60` y `CompareVerdict.tsx:51`.
   - `layout="position"` en listas grandes (`ShoppingList.tsx`, `ShoppingRow.tsx`, `HistoryResults.tsx`, `PostItCard.tsx`).

4. **Timers/rAF activos en segundo plano:**
   - `useChat.ts:68` (`setInterval`), `Clock.tsx:18` (`setInterval` cada 200ms!), `StarterGallery.tsx:21`, `TimelineView.tsx:16`, `UpdateNotice.tsx:64`.

### Tamaños de Bundle Baseline (`npm run build:web`)

| Chunk | Tamaño | Gzip |
|---|---:|---:|
| `index.js` | 464.13 kB | 148.78 kB |
| `editor.js` (Tiptap/ProseMirror) | 432.38 kB | 129.83 kB |
| `react.js` | 223.61 kB | 69.43 kB |
| `JournalEditor.js` | 201.78 kB | 56.03 kB |
| `PlansView.js` (incluye Compras/Cook/Compare) | 152.80 kB | 49.63 kB |
| `motion.js` | 139.93 kB | 46.37 kB |
| `VaultSettingsView.js` | 65.10 kB | 16.52 kB |
| `HabitsView.js` | 62.23 kB | 16.51 kB |
| `validation.js` (zod) | 55.69 kB | 12.75 kB |
| `VaultAppShell.js` | 54.09 kB | 20.63 kB |
| `EntityStage.js` | 52.55 kB | 19.80 kB |
| `shopping.js` | 47.54 kB | 17.20 kB |
| **Precache PWA total** | **2513.42 KiB** (98 entradas) | — |

### Tiempos Baseline de Cambio de Pestaña (`/dev/ui`, sin I/O de bóveda)

Medidos con el subagente browser (post-click `waitMs` hasta que la vista destino pinta):

| Transición | Móvil `390×844` (Pass 1 / Pass 2) | Desktop `1280×800` (Pass 1 / Pass 2) |
|---|---:|---:|
| Hoy → Diario | 48 ms / 43 ms | 115 ms / 23 ms |
| Diario → Hábitos | 12 ms / 11 ms | 18 ms / 45 ms |
| Hábitos → Planes | 9 ms / 11 ms | 20 ms / 13 ms |
| Planes → Compras | 71 ms / 66 ms | 111 ms / 96 ms |
| Compras → Hoy | 10 ms / 8 ms | — |

Overflow horizontal: **0** en las 5 vistas (`390×844` y `1280×800`). Errores de consola: **0**.

---

## 1.3 Auditoría de IndexedDB + Web Crypto

- `EncryptedRepo.list()` (`packages/core/src/storage/encrypted-repo.ts:197-216`) ejecuta:
  1. `this.storage.listRecords(entityType)` (lectura completa en IndexedDB).
  2. `for (const raw of rawRecords) { await decryptPayload(...); }` (**descifrado AES-GCM 100% secuencial**, sin concurrencia ni caché en memoria).
- `EncryptedRepo.get()` también lee de IndexedDB y descifra cada vez.
- `EntityBridge.tsx:60-93` vuelve a llamar `repo.list('entity', EntityProfile)` cada vez que cambia `sync.folder?.lastSyncedAt`.
- Ningún caché reactivo existe entre `EncryptedRepo` y los hooks `useVault*`, y `lockVault()` solo aborta el `AbortController` sin un caché centralizado.

---

## 1.4 Inventario de Archivos de Producto `> 300 líneas`

Total encontrados: **44 archivos de producción** (`src/**/*.ts|tsx`, `workers/*/src/**/*.ts`, `apps/desktop/src-tauri/src/**/*.rs`) + 7 archivos de tests largos.

### `packages/` (6 archivos)
| Líneas | Archivo | Plan de modularización |
|---:|---|---|
| 403 | `packages/core/src/sync/cloud-folder-sync.ts` | Separar `cloud-folder-pull.ts`, `cloud-folder-compact.ts` y `cloud-folder-sync.ts` |
| 391 | `packages/core/src/journal/writing-matcher.ts` | Extraer helpers de scoring/tokens a `writing-matcher-score.ts` |
| 357 | `packages/core/src/shopping/index.ts` | Separar helpers de grupos/merge a `shopping-merge.ts` |
| 356 | `packages/core/src/vault/vault-session.ts` | Extraer helpers de apertura/sesión a `vault-session-helpers.ts` |
| 341 | `packages/core/src/shopping/compare.ts` | Extraer normalización y unidades a `compare-units.ts` |
| 325 | `packages/core/src/storage/indexeddb-adapter.ts` | Extraer `idb-schema.ts` (upgrade/open) |
| 310 | `packages/core/src/vault/backup.ts` | Extraer validación/serialización a `backup-format.ts` |
| 305 | `packages/entities/src/runtime-engine.ts` | Extraer helpers de física/estado a `runtime-helpers.ts` |

### `apps/web/src/` (19 archivos)
| Líneas | Archivo | Plan de modularización |
|---:|---|---|
| 518 | `apps/web/src/features/compras/CompareSheet.tsx` | Separar `CompareProductSlot.tsx` y `useCompareSheet.ts` |
| 474 | `apps/web/src/lib/navigation-controller.ts` | Extraer estado de historial y handlers a `navigation-history-stack.ts` |
| 460 | `apps/web/src/features/journal/thoughts/ThoughtsView.tsx` | Separar `ThoughtsList.tsx` y `ThoughtsFilterBar.tsx` |
| 429 | `apps/web/src/features/habits/RootAiCoachPanel.tsx` | Separar `RootAiCoachSteps.tsx` y `useRootAiCoach.ts` |
| 395 | `apps/web/src/features/journal/thoughts/CurrentMomentPicker.tsx` | Separar `MomentTagSelector.tsx` y presets |
| 394 | `apps/web/src/features/journal/thoughts/ThoughtWriteView.tsx` | Separar `ThoughtMetaFields.tsx` y lógica de guardado |
| 373 | `apps/web/src/features/journal/JournalEditor.tsx` | Separar `JournalEditorHeader.tsx` y `useJournalEditorState.ts` |
| 340 | `apps/web/src/features/vault/VaultContext.tsx` | Separar `VaultSyncContext.tsx` y `useVaultSession.ts` |
| 329 | `apps/web/src/features/shell/VaultAppShell.tsx` | Extraer `VaultViewRouter.tsx` y callbacks a hooks |
| 314 | `apps/web/src/features/settings/RemindersSection.tsx` | Separar `ReminderForm.tsx` y helpers |
| 314 | `apps/web/src/features/sync/useVaultSync.ts` | Separar `useCloudSessions.ts` (TOTP/sesiones) |
| 314 | `apps/web/src/features/vault/hooks/useVaultChat.ts` | Separar helpers de contexto/envío a `vaultChatHelpers.ts` |
| 311 | `apps/web/src/features/settings/GeminiMcpSection.tsx` | Separar `McpConnectionCard.tsx` |
| 310 | `apps/web/src/components/ui/MediaPicker.tsx` | Separar `MediaPickerGrid.tsx` |
| 308 | `apps/web/src/features/compras/GroupEditor.tsx` | Separar `GroupItemRow.tsx` |
| 308 | `apps/web/src/features/compras/Preferences.tsx` | Separar `ShoppingInboxPrefs.tsx` |
| 307 | `apps/web/src/features/vault/hooks/useVaultJournal.ts` | Separar `journalEntryUtils.ts` |
| 306 | `apps/web/src/features/habits/Canopy.tsx` | Separar `canopyGeometry.ts` (memoizado) |
| 306 | `apps/web/src/features/shell/SealedAppShell.tsx` | Separar `SealedNoteForm.tsx` |
| 305 | `apps/web/src/features/entities/Drawing.tsx` | Separar `drawingCanvasHelpers.ts` |

### `workers/` (8 archivos)
| Líneas | Archivo | Plan de modularización |
|---:|---|---|
| 882 | `workers/mcp/src/mcp/tools-shopping-base.ts` | Separar `tools-shopping-list.ts`, `tools-shopping-groups.ts`, `tools-shopping-prices.ts` |
| 666 | `workers/mcp/src/routes/oauth.ts` | Separar `oauth-authorize.ts`, `oauth-token.ts`, `oauth-helpers.ts` |
| 598 | `workers/mcp/src/vault/dropbox-repo.ts` | Separar `dropbox-client.ts` y `dropbox-vault-ops.ts` |
| 443 | `workers/mcp/src/mcp/tools-habits-journal.ts` | Separar `tools-habits.ts` y `tools-journal.ts` |
| 366 | `workers/mcp/src/mcp/tools-core.ts` | Separar helpers de respuesta/validación a `tools-core-helpers.ts` |
| 352 | `workers/api/src/market-off.ts` | Separar `market-off-parse.ts` |
| 333 | `workers/api/src/shopping-inbox.ts` | Separar `shopping-inbox-auth.ts` |
| 322 | `workers/mcp/src/mcp/tools-plans-thoughts.ts` | Separar `tools-plans.ts` y `tools-thoughts.ts` |

### `apps/desktop/src-tauri/src/` (7 archivos Rust)
| Líneas | Archivo | Plan de modularización |
|---:|---|---|
| 1770 | `apps/desktop/src-tauri/src/visual_edges.rs` | Convertir en `visual_edges/` (`mod.rs`, `scan.rs`, `segments.rs`, `merge.rs`, `classify.rs`, `tests.rs`) |
| 1027 | `apps/desktop/src-tauri/src/detection/universal.rs` | Convertir en `detection/universal/` (`mod.rs`, `geometry.rs`, `scoring.rs`, `tests.rs`) |
| 554 | `apps/desktop/src-tauri/src/pet_windows.rs` | Separar `pet_windows/` (`mod.rs`, `lifecycle.rs`, `positioning.rs`) |
| 549 | `apps/desktop/src-tauri/src/detection/tiles.rs` | Separar `detection/tiles/` (`mod.rs`, `grid.rs`, `tests.rs`) |
| 440 | `apps/desktop/src-tauri/src/capture/dxgi.rs` | Separar `capture/dxgi/` (`mod.rs`, `frame.rs`) |
| 439 | `apps/desktop/src-tauri/src/pet_overlay.rs` | Separar `pet_overlay/` (`mod.rs`, `state.rs`) |
| 405 | `apps/desktop/src-tauri/src/detection/horizontal.rs` | Separar `detection/horizontal/` (`mod.rs`, `filter.rs`) |


---

## Resultados Verificados — Antes vs Después (Fases 2–5)

### A. Dropbox Sync (vitest `cloud-folder-compaction.test.ts` + `decrypted-cache.test.ts`)

| Métrica | Antes | Después |
|---|---:|---:|
| 30 ediciones + 15 ciclos de sync (archivos remotos) | **17** (`vault-meta.json` + 16 deltas, nunca compacta) | **`<= 3`** (`vault-meta.json` + 1 snapshot + 0–1 rollback) |
| Escritura idéntica (no-op `put()`) | `outbox=1`, `writeFile=1` | **`outbox=0`, `writeFile=0`** (No-Op Write Guard) |
| `listFiles()` por ciclo de sync | 2–3 recursivos | **1 único inventario** reutilizado en pull/metadata/blobs |
| Borrado en compactación | `delete_v2` secuencial sin retry | **`/2/files/delete_batch`** + polling + backoff 429 |
| Seguridad de compactación | No se ejecutaba | **Atómica**: sube snapshot → lee + descifra + verifica → guarda checkpoint → solo después borra deltas antiguos (rollback intacto ante fallo) |
| Cambio de vista sobre caché desbloqueado | Re-lectura IndexedDB + AES-GCM secuencial | **0 lecturas IndexedDB extra** (caché en memoria + descifrado concurrente acotado a 8); se limpia por completo en `lockVault()` |

### B. Code-Splitting (`npm run build:web`)

| Chunk principal | Antes | Después | Cambio |
|---|---:|---:|---:|
| `JournalEditor.js` | 201.78 kB (gz 56.03) | **135.62 kB** (gz 40.24) | **-66.16 kB (-32.8%)** (`EmotionMapView` 38.02 kB y `ThoughtsView` 34.96 kB lazy) |
| `PlansView.js` | 152.80 kB (gz 49.63) | **124.19 kB** (gz 40.90) | **-28.61 kB (-18.7%)** (`CompareSheet` 20.83 kB y `CookModeView` 13.45 kB lazy) |
| `HabitsView.js` | 62.23 kB (gz 16.51) | **47.30 kB** (gz 13.64) | **-14.93 kB (-24.0%)** (`StartBridgeSheet` 17.99 kB lazy) |
| `index.js` | 464.13 kB | 473.02 kB (gz 151.71) | +8.89 kB (gestión de compactación, caché en memoria y `VaultSyncContext`) |
| **Precache PWA total** | 2513.42 KiB (98) | **2540.66 KiB** (108 entradas) | +27.24 KiB |

### C. Transiciones de Pestaña (`/dev/ui`, `post-click waitMs`)

| Transición | `390×844` Antes (P1/P2) | `390×844` Después (P1/P2) | `1280×800` Antes (P1/P2) | `1280×800` Después (P1/P2) |
|---|---:|---:|---:|---:|
| Hoy → Diario | 48 / 43 ms | **36 / 38 ms** | 115 / 23 ms | 81 / 93 ms |
| Diario → Hábitos | 12 / 11 ms | 29 / 18 ms | 18 / 45 ms | 22 / 25 ms |
| Hábitos → Planes | 9 / 11 ms | 13 / 36 ms | 20 / 13 ms | 19 / 16 ms |
| Planes → Compras | 71 / 66 ms | **47 / 47 ms** | 111 / 96 ms | **475 (1er render) / 35 ms** |
| Compras → Hoy | 10 / 8 ms | 12 / 13 ms | — | — |

Overflow horizontal: **0** (`390×844` oscuro/claro y `1280×800`). Errores de consola: **0** en `/dev/ui` y `/`.

### D. Límite Estructural (`<= 300 líneas`)

| Ámbito | Antes (`> 300L`) | Después (`> 300L`) |
|---|---:|---:|
| `packages/` | 8 | **0** |
| `apps/web/src/` | 20 | **0** |
| `workers/` | 8 | **0** |
| `apps/desktop/src-tauri/src/` | 7 | **0** |
| **Total producto** | **43** | **0** |

### E. Verificación Completa

- `npm run typecheck`: OK en los 8 workspaces (`crypto`, `core`, `platform`, `api`, `mcp`, `web`, `entities`, `mobile`).
- `npm run test`: OK al 100% en todos los workspaces (incluyendo `cloud-folder-compaction.test.ts` y `decrypted-cache.test.ts`).
- `cargo test` (`apps/desktop/src-tauri`): **47/47 passed**.
- `npx cap sync android` (`apps/mobile`): ejecutado al cierre de Fase 5.
