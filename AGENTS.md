# AGENTS.md — LaifOS

Guía operativa para agentes (Antigravity / Claude Code) en este repositorio.

## Reglas de oro
- **1 sesión = 1 tarea.** Mantén los cambios enfocados, pequeños y verificables.
- **Nunca borres ni reemplaces vistas, componentes o lógica existente por placeholders vacíos a menos que el usuario pida borrar esos archivos de forma explícita.**
- **No tocar V1** (`%USERPROFILE%\Documents\diario`) salvo que el usuario lo pida explícitamente para revisar un módulo puntual (ej. criptografía).
- **Idioma:** nombres de carpetas y archivos, código, identificadores, comentarios y commits en **inglés**. UI y documentación de producto en **español natural y chill** (cero autoayuda barata ni clichés motivacionales).
- **Higiene estricta:** nunca incluir datos personales, correos, URLs reales, API keys, ni límites reales en el repo.

## Stack base
- **Frontend:** React 19 + TypeScript + Vite + Tailwind CSS v4 (`@theme` con colores en **OKLCH**).
- **Componentes headless:** **Base UI** (`@base-ui/react`).
- **Animaciones:** **Motion** (`motion/react`), 60fps, física suave, respetando `prefers-reduced-motion`.
- **Editor de diario:** **Tiptap 3** (construido sobre ProseMirror) con nodos extensibles para imágenes, GIFs, fuentes y colores.
- **Backend ligero (stateless):** Cloudflare Workers (Web Push + proxy IA multi-proveedor con fallbacks). Sin base de datos de usuario en la nube por defecto.

## Arquitectura (monorepo desacoplado)
- `packages/crypto`: E2EE (Argon2id + AES-256-GCM + HKDF), BIP-39, sobres sellados offline.
- `packages/core`: contratos de datos, colecciones cifradas separadas, lógica de bóveda `.laifos`, modo "día pesado", entidades dibujables.
- `packages/ui`: primitivos Base UI + tokens OKLCH + animaciones Motion.
- `apps/web`: PWA principal (PC Windows + Android). Incluye `/dev/ui` (laboratorio visual aislado).
- `workers/api`: Worker stateless para Web Push y proxy IA multi-proveedor con cadena de fallback.

## Reglas de seguridad y privacidad (E2EE)
- Todo cifrado/descifrado ocurre **en el cliente**. El servidor nunca ve datos en claro.
- **Colecciones cifradas separadas** (no meter todo en un único blob de `settings`).
- **Offline real:** se permite crear contenido nuevo (notas, diario, emociones, pendientes) cifrado en un **outbox asimétrico (sobre sellado)** en IndexedDB; nunca se permite leer entradas antiguas sin desbloquear.
- **Sin 2FA obligatorio en cada entrada:** priorizar fricción baja en días pesados (contraseña maestra + BIP-39; passkeys/biometría opcional a futuro).
- **IA responsable (multi-proveedor con fallbacks):** jamás leer ni enviar contenido en silencio. Siempre mostrar el contexto exacto y pedir confirmación explícita.

## Reglas de diseño
- Estética **hecha a mano, cómoda, mate y redondeada** (bordes redondeados concéntricos).
- Inspiración: calma de **Are.na** + libertad expresiva del diario tipo **Kinopio** + degradados ambientales editables tipo **Raycast**.
- **Cero tarjetas dentro de tarjetas.** El contenido principal vive directo sobre el fondo con aire y líneas divisorias sutiles de `1px` (calma tipo **Are.na**), nunca encerrado en rectángulos anidados.
- **Prohibido:** glassmorphism (`backdrop-filter: blur`), estética de OS con ventanas flotantes, sombras pesadas genéricas de IA, `Inter` por defecto, rachas punitivas, daño automático nocturno, frases motivacionales cliché, íconos de brillitos (`✨`), selectores de emojis predefinidos como "stickers", campos para pegar URLs de GIFs, micrófonos sin sentido en el header, scrollbars visibles en barras de herramientas, barra global de "estado/bajón", pestaña pasiva de estadísticas, dashboards recargados, puntos medios (`·`) como separadores visuales y `<input type="time">` / `<input type="date">` nativos del navegador (usar siempre selectores propios mate en OKLCH).
- **Foco:** solo con `:focus-visible` heredando el `border-radius` del elemento (nunca un recuadro rodeando el logo `LaifOS`).
- **Hábitos (Habitica suave, sin economías):** 3 tipos (`+` positivo, `-` tropiezo suave con piso en `0`, `+/-` dual en una fila) y reacción visual suave de la Personita con su barra de energía diaria. Sin monedas, tiendas ni recompensas canjeables.
- **GIFs y stickers:** siempre desde modal buscador conectado a la API de **Klipy** (API key en **Ajustes**) o subiendo archivo local; nunca pegando links.
- **Diario simple:** sin fondos decorativos genéricos (Dots/Grid/Aurora) ni selectores recargados de fuentes. Escritura limpia tipo Notion donde `/` abre exactamente en la posición del cursor.
- **Planes estilo Post-it:** notas compactas tipo post-it de papel (no tarjetas SaaS de 3 columnas) con pasos claros y un **cuadrito táctil** por paso para rellenar con pincel o GIF.
- **Ajustes obligatorios (`Mi base` + Sistema):** siempre debe existir acceso claro a **Ajustes** (`Mis frases`, `Mis límites`, tono, API keys de Claude y Klipy, seguridad y backups). No regar links administrativos en `Hoy`.
- **Sin culpa:** si no hoy, se cierra y ya. En días pesados, reducir fricción y proponer `Despejar` o 1 solo paso discreto.

## Skills por fase
- **Fase 1 (planificación y diseño):** `grill-me`, `to-spec`, `impeccable`.
- **Fase 2 (implementación):** mantener las skills locales en `.agents/skills/` (enlazadas en `.claude/skills/` vía junction). No instalar skills globales (`-g`).

## Estándares de Código
- Mantén cada archivo `.tsx` en unas 250–300 líneas como máximo. Si crece más, extrae un subcomponente o un hook con una responsabilidad clara.
- Reutiliza los primitivos de `components/ui/` antes de crear estilos o controles nuevos.
- Separa los datos de prueba en `mocks/`, los tipos de dominio en `types.ts` y la lógica de interacción en `hooks/`. Mantén el JSX centrado en la presentación.
- No uses `any`. Limpia los listeners al desmontar o cambiar las dependencias y revoca cada URL de objeto cuando deje de usarse.
