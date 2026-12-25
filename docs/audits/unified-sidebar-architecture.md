# Unified Desktop Sidebar & Workspace Header Audit

## 1. Patterns Adopted from Reference Apps

Studied real desktop interfaces in `.tmp-ui-refs/refs/` across four benchmark productivity apps:

- **Notion (`notion-sidebar.png`):** Single collapsible left sidebar (`244px`) with top workspace brand + `PanelLeftClose` (`Ctrl+\`), quick search/ask bar (`Ctrl+K`), max 2-level collapsible groups, pinned bottom utilities, hover-peek overlay when collapsed, and a single fixed `48px` canvas header hosting `PanelLeftOpen` + clickable breadcrumbs + page actions.
- **Capacities (`capacities-desktop.png`):** Personal multi-domain navigation without any global top bar — daily hub (`Hoy`) anchored directly below quick search, followed by personal domains (`Diario`, `Hábitos`, `Planes`) and pinned bottom utilities (theme, focus mode, settings).
- **Linear (`linear-workspace.png`):** Tight visual rhythm (`32–36px` row height), crisp full-row hover/active states (`bg-[var(--bg-inset)]`), subtle `1px` divided chrome with zero nested cards or heavy shadows, and predictable keyboard shortcuts.
- **Things 3 (`things3-desktop.png`):** Calm whitespace on the right canvas, zero redundant controls, and a clean responsive split where desktop uses the left sidebar while mobile (`< 768px`) uses a native bottom-navigation + stacked/sheet pattern without cramming desktop chrome onto phones.

## 2. Current Shell Problems Identified ("Before" Captures)

Inspecting `.tmp-ui-refs/before/` (`1280×800` & `390×844`, dark & light) and source files revealed four structural defects on desktop (`>= 768px`):

1. **Triple Stacked Headers:** Global top bar (`VaultHeader` / `DevUI` header + `DesktopNav`) + module sub-tabs (`JournalWorkspaceHeader`, `HabitsSubTabs`, `PlansHeader`) + internal workspace toolbar (`FocusWorkspaceLayout` bar / `PostItCard` header / `JournalDayBar`).
2. **Duplicate Internal Sidebars (`FocusWorkspaceLayout`):**
   - `HabitsView.tsx` rendered an internal `256px` `HabitsSidebarPanel` (`Mis árboles`).
   - `TrainingView.tsx` rendered an internal `256px` `TrainingSidebar` (`Rutinas | Ejercicios | Apuntes`).
   - `PlansView.tsx` rendered an internal `256px` mini Post-it sidebar (`Mis planes`).
   - `JournalEntriesPane.tsx` rendered a permanent `256px` `JournalHistory` left column beside the editor.
3. **Orphan `[|]` Toggle Button:** `FocusWorkspaceLayout` rendered `<PanelLeftClose />` / `<PanelLeftOpen />` floating alone on an otherwise empty row above `Tomar agua`, `Tirón`, and `Ordenar la cama`.
4. **Inconsistent Primary Action Placement:** `+ Nueva`, `+ Plantar árbol`, `+ Nueva rutina`, `+ Nuevo plan`, and `En tienda` jumped between left sidebars, sub-tab bars, and inner content blocks depending on the module.

## 3. Target Desktop Architecture (`>= 768px`) & Mobile Preservation (`< 768px`)

| Surface | Desktop (`>= 768px`) | Mobile (`< 768px`) |
| --- | --- | --- |
| Primary navigation | Single collapsible `AppSidebar` (`244px`, divided `1px`, `Ctrl+\`, hover-peek, auto-hide in immersive modes) | Hidden; native 4-tab `MobileNav` bottom dock |
| Canvas top bar | Single shared `WorkspaceTopHeader` (`48px`): inline `PanelLeftOpen` (when collapsed) + clickable breadcrumbs + right action slot | Compact mobile header (`LaifOS` + Chat/Despejar/Tema/Ajustes) + module sub-tabs with horizontal thumb swipe |
| `Hábitos → Árboles` | Sidebar lists up to 5 active trees (+ `Ver todos` & hover `+`); breadcrumb switcher `Árboles / <árbol> ⌄`; centered tree canvas | Keeps title-switcher bottom sheet + swipe `Árboles ↔ Entreno` |
| `Hábitos → Entreno` | Sidebar sub-items `Rutinas`, `Ejercicios`, `Apuntes`; horizontal routine chips on `Rutinas` (hidden when 0 routines); clean desktop list → detail for `Ejercicios`/`Apuntes` | Keeps title-switcher bottom sheet + `TrainingMobileList` + swipe |
| `Planes → Planes` | Sidebar lists up to 5 active plans (+ `Ver todos` & hover `+`); breadcrumb switcher `Planes / <plan> ⌄`; `Normal/Grandes`, `Estilo`, `Editar`, `+ Nuevo plan` in `WorkspaceTopHeader`; centered post-it | Keeps stack `Lista ↔ Plan` (`← Planes`) + swipe `Planes ↔ Pendientes ↔ Compras` |
| `Diario → Entradas` | Centered Notion-like Tiptap editor; `Historial` opens a clean slide-over drawer (auto-collapsing global sidebar on `< 1200px` and restoring on close); `< Fecha >` + `+ Nueva` in `WorkspaceTopHeader` | Keeps `Historial ↔ Entrada` stack + `JournalDayBar` + swipe `Entradas ↔ Escritos ↔ Mapa` |
| `Hoy`, `Escritos`, `Mapa`, `Pendientes`, `Compras`, `Ajustes`, `Chat` | Shared `48px` `WorkspaceTopHeader` with consistent breadcrumbs & right-side actions; zero redundant desktop sub-tab bars | Unchanged native mobile flows & gestures |

## 4. Dead Code & Deprecated Chrome Scheduled for Removal

- `DesktopNav.tsx` (replaced by `AppSidebar.tsx` on desktop; `OpeningFrame` and `SealedAppShell` migrated to the unified sidebar layout).
- Desktop sidebar columns and floating `[|]` toggle bar inside `FocusWorkspaceLayout.tsx` (retained strictly for mobile patterns or simplified per view where needed).
