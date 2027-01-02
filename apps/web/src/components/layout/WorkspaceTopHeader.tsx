import { CollectionButton } from './CollectionButton';
import { Fragment, useState } from 'react';
import { Menu } from '@base-ui/react/menu';
import { Check, ChevronDown, PanelLeftOpen } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { EASE_EDITORIAL } from '../../lib/motion';
import { IconButton } from '../ui/Controls';
import {
  useWorkspaceHeaderSnapshot,
  useWorkspaceShell,
  type BreadcrumbItem,
} from './WorkspaceHeaderContext';

function BreadcrumbSwitcher({ item }: { item: BreadcrumbItem }) {
  const [open, setOpen] = useState(false);
  const switcher = item.switcher;
  if (!switcher || switcher.items.length === 0) {
    return (
      <span className="truncate text-[13px] font-medium text-[var(--ink)]">{item.label}</span>
    );
  }
  return (
    <Menu.Root modal={false} open={open} onOpenChange={setOpen}>
      <Menu.Trigger
        aria-label={switcher.ariaLabel}
        className="inline-flex h-8 max-w-[260px] cursor-pointer items-center gap-1 rounded-lg px-2 text-[13px] font-medium text-[var(--ink)] transition-colors hover:bg-[var(--bg-inset)]"
      >
        <span className="truncate">{item.label}</span>
        <ChevronDown size={13} className="shrink-0 text-[var(--ink-soft)]" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner className="z-50" sideOffset={6} align="start">
          <Menu.Popup className="workspace-switcher-menu">
            {switcher.items.map((opt) => (
              <Menu.Item
                key={opt.id}
                onClick={() => {
                  setOpen(false);
                  opt.onSelect();
                }}
              >
                {opt.dotColor && (
                  <span
                    aria-hidden="true"
                    className="size-2 shrink-0 rounded-full"
                    style={{ background: opt.dotColor }}
                  />
                )}
                <span className="min-w-0 flex-1 truncate">{opt.label}</span>
                {opt.active && <Check size={14} className="shrink-0 text-[var(--accent)]" />}
              </Menu.Item>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

export function WorkspaceTopHeader() {
  const { isDesktop, effectiveCollapsed, immersive, toggleCollapsed } = useWorkspaceShell();
  const { breadcrumbs, leadingActions, actions } = useWorkspaceHeaderSnapshot();
  const reduced = useReducedMotion();

  if (!isDesktop || immersive) return null;

  return (
    <header className="workspace-top-header sticky top-0 z-20 hidden min-h-[52px] shrink-0 items-center justify-between gap-4 border-b border-[var(--line)] bg-[var(--bg-canvas)] px-6 py-2 md:flex lg:px-8">
      <div className="flex min-w-0 items-center gap-1.5">
        <AnimatePresence initial={false}>
          {effectiveCollapsed && (
            <motion.div
              key="sidebar-open-trigger"
              initial={reduced ? { opacity: 0 } : { opacity: 0, x: -6, scale: 0.94 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, x: -6, scale: 0.94 }}
              transition={reduced ? { duration: 0.01 } : { duration: 0.16, ease: EASE_EDITORIAL }}
              className="mr-1 shrink-0"
            >
              <IconButton
                type="button"
                onClick={toggleCollapsed}
                aria-label="Mostrar barra lateral"
                title="Mostrar barra lateral (Ctrl+\)"
                className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)] active:scale-[0.96]"
              >
                <PanelLeftOpen size={16} />
              </IconButton>
            </motion.div>
          )}
        </AnimatePresence>

        {leadingActions && (
          <div className="mr-1 flex shrink-0 items-center gap-1">{leadingActions}</div>
        )}

        <nav aria-label="Ubicación actual" className="flex min-w-0 items-center gap-1">
          {breadcrumbs.map((crumb, index) => {
            const isLast = index === breadcrumbs.length - 1;
            return (
              <Fragment key={crumb.id}>
                {index > 0 && (
                  <span
                    aria-hidden="true"
                    className="select-none px-0.5 text-xs text-[var(--ink-faint)]/60"
                  >
                    /
                  </span>
                )}
                {isLast ? (
                  crumb.switcher ? (
                    <BreadcrumbSwitcher item={crumb} />
                  ) : (
                    <span className="truncate px-1 text-[13px] font-medium text-[var(--ink)]">
                      {crumb.label}
                    </span>
                  )
                ) : crumb.onClick ? (
                  <button
                    type="button"
                    onClick={crumb.onClick}
                    className="inline-flex h-8 shrink-0 cursor-pointer items-center rounded-lg px-1.5 text-[13px] text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
                  >
                    {crumb.label}
                  </button>
                ) : (
                  <span className="shrink-0 px-1 text-[13px] text-[var(--ink-soft)]">
                    {crumb.label}
                  </span>
                )}
              </Fragment>
            );
          })}
        </nav>
      </div>

      <div className="flex shrink-0 items-center gap-2">{actions}<CollectionButton /></div>
    </header>
  );
}
