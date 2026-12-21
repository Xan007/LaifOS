import { timing, springs } from '../../lib/motion';
import { IconButton, Button } from '../../components/ui/Controls';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { SlashState, SlashCommandItem, CLOSED_SLASH } from './hooks/useSlashCommands';

export function SlashMenu({
  slash,
  setSlash,
  filteredSlashItems,
  executeSlashCommand,
}: {
  slash: SlashState;
  setSlash: React.Dispatch<React.SetStateAction<SlashState>>;
  filteredSlashItems: SlashCommandItem[];
  executeSlashCommand: (index: number) => void;
}) {
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const menu = menuRef.current;
    const option = menu?.querySelector<HTMLElement>('[aria-selected=true]');
    if (!menu || !option) return;
    if (option.offsetTop < menu.scrollTop) menu.scrollTop = option.offsetTop;
    else if (option.offsetTop + option.offsetHeight > menu.scrollTop + menu.clientHeight)
      menu.scrollTop = option.offsetTop + option.offsetHeight - menu.clientHeight;
  }, [slash.selectedIndex, slash.query, slash.open, slash.coords.maxHeight]);
  const slashMenu =
    typeof document !== 'undefined' &&
    createPortal(
      <AnimatePresence>
        {slash.open && (
          <motion.div
            layoutScroll
            layoutRoot
            ref={menuRef}
            role="listbox"
            aria-label="Insertar bloque"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={timing.quick}
            style={{
              position: 'fixed',
              transformOrigin: `${slash.originX ?? 0}px ${slash.coords.bottom == null ? '-6px' : 'calc(100% + 6px)'}`,
              ...slash.coords,
            }}
            className="z-[70] w-60 max-w-[calc(100vw-20px)] [scrollbar-width:none] overscroll-contain overflow-y-auto rounded-[var(--radius-inner)] border border-[var(--line)] bg-[var(--bg-elevated)] p-1.5"
          >
            <div className="flex items-center justify-between px-2 py-1 text-[10.5px] text-[var(--ink-faint)]">
              <span>{slash.query ? `Bloques para "/${slash.query}"` : 'Insertar bloque'}</span>
              <IconButton
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setSlash(CLOSED_SLASH)}
                aria-label="Cerrar menú"
                className="cursor-pointer rounded p-0.5 hover:text-[var(--ink)]"
              >
                <X className="h-3 w-3" />
              </IconButton>
            </div>

            {filteredSlashItems.length === 0 ? (
              <p className="px-2.5 py-3 text-xs text-[var(--ink-soft)]">Sin comandos para "{slash.query}"</p>
            ) : (
              filteredSlashItems.map((item, idx) => {
                const active = idx === slash.selectedIndex;
                return (
                  <Button
                    key={item.id}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onMouseDown={(e) => e.preventDefault()}
                    onPointerMove={() => !active && setSlash((prev) => ({ ...prev, selectedIndex: idx }))}
                    onClick={() => executeSlashCommand(idx)}
                    className={`relative isolate flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors ${
                      active
                        ? 'text-[var(--ink)]'
                        : 'text-[var(--ink-soft)] hover:bg-[var(--bg-inset)]/60 hover:text-[var(--ink)]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        aria-hidden
                        layoutId="slash-highlight"
                        transition={springs.snappy}
                        className="pointer-events-none absolute inset-0 -z-10 rounded-lg bg-[var(--bg-inset)]"
                      />
                    )}
                    <item.icon className="h-3.5 w-3.5 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-[var(--ink)]">{item.label}</p>
                      <p className="truncate text-[10.5px] text-[var(--ink-faint)]">{item.hint}</p>
                    </div>
                  </Button>
                );
              })
            )}
          </motion.div>
        )}
      </AnimatePresence>,
      document.body,
    );
  return slashMenu;
}
