import { useState, type ReactNode } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { SidebarItemSummary } from './AppSidebarTypes';

const MAX_INLINE_ITEMS = 5;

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
      <button type="button" onClick={onToggle} aria-expanded={open} className="sidebar-section-trigger">
        <span>{title}</span>
        {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
      </button>
      {open && <div className="space-y-0.5">{children}</div>}
    </section>
  );
}

export function SidebarInlineItemList({
  items,
  activeId,
  sectionActive,
  onSelect,
}: {
  items: readonly SidebarItemSummary[];
  activeId?: string;
  sectionActive: boolean;
  onSelect: (id: string) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  if (items.length === 0) return null;
  const visible = showAll ? items : items.slice(0, MAX_INLINE_ITEMS);
  const hiddenCount = items.length - MAX_INLINE_ITEMS;

  return (
    <div className="space-y-0.5 pt-0.5">
      {visible.map((item) => {
        const active = sectionActive && item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            title={item.label}
            data-active={active}
            aria-current={active ? 'page' : undefined}
            onClick={() => onSelect(item.id)}
            className="sidebar-row sidebar-row--sub"
          >
            <span
              aria-hidden="true"
              className="size-1.5 shrink-0 rounded-full"
              style={{ background: item.dotColor ?? 'var(--ink-faint)' }}
            />
            <span className="min-w-0 flex-1 truncate">{item.label}</span>
          </button>
        );
      })}
      {hiddenCount > 0 && !showAll && (
        <button
          type="button"
          onClick={() => setShowAll(true)}
          className="sidebar-row sidebar-row--sub text-[12px] text-[var(--ink-faint)]"
        >
          Ver todos ({items.length})
        </button>
      )}
    </div>
  );
}
