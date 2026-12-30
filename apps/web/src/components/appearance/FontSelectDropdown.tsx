import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, ChevronDown } from 'lucide-react';
import { useIsDesktop } from '../layout/FocusWorkspaceLayout';
import { APPEARANCE_FONTS, type AppearanceFontId } from '../../lib/appearance';
import { SPRING_TACTILE } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';

interface MenuPos {
  top?: number;
  bottom?: number;
  right: number;
  width: number;
  openUpward: boolean;
}

export function FontSelectDropdown({
  value,
  onChange,
}: {
  value: AppearanceFontId;
  onChange: (next: AppearanceFontId) => void;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<MenuPos | null>(null);
  const isDesktop = useIsDesktop();
  const reduced = useReducedMotion();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const activeFont = APPEARANCE_FONTS.find((f) => f.id === value) ?? APPEARANCE_FONTS[0];

  useLayoutEffect(() => {
    if (!open || !isDesktop || !triggerRef.current || typeof window === 'undefined') return;
    const rect = triggerRef.current.getBoundingClientRect();
    const estimatedHeight = 168;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < estimatedHeight && rect.top > estimatedHeight;
    setPos({
      top: openUpward ? undefined : rect.bottom + 6,
      bottom: openUpward ? window.innerHeight - rect.top + 6 : undefined,
      right: Math.max(8, window.innerWidth - rect.right),
      width: Math.max(rect.width, 168),
      openUpward,
    });
  }, [isDesktop, open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  const selectFont = (id: AppearanceFontId) => {
    triggerHaptic('selection');
    onChange(id);
    setOpen(false);
  };

  const transition = reduced ? { duration: 0.01 } : SPRING_TACTILE;

  const optionList = (
    <div role="listbox" aria-label="Seleccionar fuente" className="space-y-0.5 p-1">
      {APPEARANCE_FONTS.map((font) => {
        const selected = font.id === value;
        return (
          <button
            key={font.id}
            type="button"
            role="option"
            aria-selected={selected}
            onClick={() => selectFont(font.id)}
            style={{ fontFamily: font.sampleFamily }}
            className={`flex w-full !min-h-9 !min-w-0 cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 text-left text-[13px] transition-colors ${
              selected
                ? 'bg-[var(--bg-inset)] font-medium text-[var(--ink)]'
                : 'text-[var(--ink-soft)] hover:bg-[var(--bg-inset)]/60 hover:text-[var(--ink)]'
            }`}
          >
            <span className="truncate">{font.label}</span>
            {selected && <Check size={14} className="shrink-0 text-[var(--accent)]" aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-[var(--ink-soft)]">Fuente</span>
        <button
          ref={triggerRef}
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label="Fuente"
          onClick={() => {
            triggerHaptic('selection');
            setOpen((v) => !v);
          }}
          style={{ fontFamily: activeFont.sampleFamily }}
          className="inline-flex !min-h-9 min-w-[136px] cursor-pointer items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--bg-canvas)] px-3 text-[13px] font-medium text-[var(--ink)] hover:border-[var(--ink-faint)]/40"
        >
          <span className="truncate">{activeFont.label}</span>
          <ChevronDown
            size={14}
            aria-hidden="true"
            className={`shrink-0 text-[var(--ink-soft)] transition-transform duration-150 ${
              open ? 'rotate-180' : ''
            }`}
          />
        </button>
      </div>

      {/* Desktop floating portal menu (never clips inside overflow-y-auto popovers) */}
      {isDesktop &&
        typeof document !== 'undefined' &&
        document.body &&
        createPortal(
          <AnimatePresence>
            {open && pos && (
              <motion.div
                ref={menuRef}
                key="font-dropdown-desktop"
                initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
                transition={transition}
                data-floating-portal=""
                style={{
                  position: 'fixed',
                  top: pos.top,
                  bottom: pos.bottom,
                  right: pos.right,
                  width: pos.width,
                  transformOrigin: pos.openUpward ? 'bottom right' : 'top right',
                }}
                className="z-[250] rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)]"
              >
                {optionList}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}

      {/* Mobile inline collapsible list inside the bottom sheet */}
      {!isDesktop && (
        <AnimatePresence initial={false}>
          {open && (
            <motion.div
              ref={menuRef}
              key="font-dropdown-mobile"
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
              transition={transition}
              className="rounded-xl border border-[var(--line)] bg-[var(--bg-canvas)]"
            >
              {optionList}
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </div>
  );
}
