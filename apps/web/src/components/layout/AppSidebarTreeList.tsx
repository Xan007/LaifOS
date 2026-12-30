import { useState, type ReactNode } from 'react';
import { Plus } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { EASE_EDITORIAL } from '../../lib/motion';
import type { SidebarItemSummary } from './AppSidebarTypes';
import { SidebarChevron, SidebarRow } from './SidebarRow';

const MAX_INLINE_ITEMS = 5;

export function SidebarCollapsible({
  open,
  children,
}: {
  open: boolean;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const transition = reduced
    ? { duration: 0.01 }
    : { duration: 0.22, ease: EASE_EDITORIAL };

  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          key="sidebar-collapsible"
          initial={{ y: -5, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{
            y: -5,
            opacity: 0,
            transition: reduced ? { duration: 0.01 } : { duration: 0.16, ease: EASE_EDITORIAL },
          }}
          transition={transition}
          className="overflow-hidden"
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function SidebarStaggerItem({
  index,
  children,
}: {
  index: number;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const delay = reduced ? 0 : Math.min(index * 0.016, 0.09);

  return (
    <motion.div
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduced ? { duration: 0.01 } : { duration: 0.16, delay, ease: EASE_EDITORIAL }}
    >
      {children}
    </motion.div>
  );
}

export function SidebarSectionGroup({
  title,
  open,
  onToggle,
  children,
}: {
  title: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="space-y-0.5">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="sidebar-section-trigger"
      >
        <span>{title}</span>
        <SidebarChevron open={open} size={12} />
      </button>
      <SidebarCollapsible open={open}>
        <div className="space-y-0.5 pt-0.5">{children}</div>
      </SidebarCollapsible>
    </section>
  );
}

export function SidebarBranchRow({
  rowId,
  label,
  icon,
  active,
  expanded,
  hasChildren,
  hasAttention,
  expandLabel,
  collapseLabel,
  addLabel,
  onSelect,
  onAdd,
  onToggleExpand,
  onPrepare,
  children,
}: {
  rowId: string;
  label: string;
  icon: ReactNode;
  active: boolean;
  expanded: boolean;
  hasChildren: boolean;
  hasAttention?: boolean;
  expandLabel: string;
  collapseLabel: string;
  addLabel?: string;
  onSelect: () => void;
  onAdd?: () => void;
  onToggleExpand: () => void;
  onPrepare?: () => void;
  children: ReactNode;
}) {
  const showWarmCue = Boolean(hasAttention && !active);
  return (
    <>
      <div
        className="sidebar-row-group relative flex items-center rounded-lg transition-colors"
      >
        <SidebarRow
          rowId={rowId}
          active={active}
          onPointerEnter={onPrepare}
          onFocus={onPrepare}
          onClick={onSelect}
          icon={icon}
          className={addLabel ? 'pr-14' : 'pr-8'}
        >
          <span className="min-w-0 truncate">{label}</span>
          {showWarmCue && !expanded && <span className="size-1.5 shrink-0 rounded-full bg-[var(--accent)]" aria-label="Para hoy" />}
        </SidebarRow>
        <div className="absolute right-1 z-20 flex items-center gap-0.5">
          {addLabel && onAdd && (
            <button
              type="button"
              aria-label={addLabel}
              title={addLabel}
              onClick={(e) => {
                e.stopPropagation();
                onAdd();
              }}
              className="sidebar-row-quick-add grid size-6 cursor-pointer place-items-center rounded-md text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)] active:scale-[0.94]"
            >
              <Plus size={13} />
            </button>
          )}
          {hasChildren && (
            <button
              type="button"
              aria-label={expanded ? collapseLabel : expandLabel}
              aria-expanded={expanded}
              onClick={onToggleExpand}
              className="grid size-6 cursor-pointer place-items-center rounded-md text-[var(--ink-faint)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)] active:scale-[0.94]"
            >
              <SidebarChevron open={expanded} size={13} />
            </button>
          )}
        </div>
      </div>
      <SidebarCollapsible open={expanded && hasChildren}>{children}</SidebarCollapsible>
    </>
  );
}

export function SidebarInlineItemList({
  prefix,
  items,
  activeId,
  sectionActive,
  onSelect,
}: {
  prefix: string;
  items: readonly SidebarItemSummary[];
  activeId?: string;
  sectionActive: boolean;
  onSelect: (id: string) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  if (items.length === 0) return null;
  const selected = sectionActive && items.find(item => item.id === activeId);
  const visible = items.slice(0, showAll ? items.length : MAX_INLINE_ITEMS);
  if (selected && !visible.includes(selected)) visible[MAX_INLINE_ITEMS - 1] = selected;
  const hiddenCount = items.length - MAX_INLINE_ITEMS;

  return (
    <div className="space-y-0.5 pt-0.5">
      {visible.map((item, index) => {
        const active = sectionActive && item.id === activeId;
        const warmCue = Boolean(item.dueToday && !active);
        return (
          <SidebarStaggerItem key={item.id} index={index}>
              <SidebarRow
                rowId={`${prefix}:${item.id}`}
                title={item.label}
                active={active}
                onClick={() => onSelect(item.id)}
                className="sidebar-row--sub"
                icon={
                  <span
                    aria-hidden="true"
                    className="size-1.5 shrink-0 rounded-full"
                    style={{ background: item.dotColor ?? 'var(--ink-faint)' }}
                  />
                }
              >
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                {warmCue && <span className="text-[11px] text-[var(--accent)]">Hoy</span>}
              </SidebarRow>
          </SidebarStaggerItem>
        );
      })}
      {hiddenCount > 0 && !showAll && (
        <SidebarStaggerItem index={visible.length}>
          <SidebarRow
            rowId={`${prefix}:show-all`}
            onClick={() => setShowAll(true)}
            className="sidebar-row--sub text-[12px] text-[var(--ink-faint)]"
          >
            Ver todos ({items.length})
          </SidebarRow>
        </SidebarStaggerItem>
      )}
    </div>
  );
}
