import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ChevronLeft, ChevronRight, Pencil, Plus } from 'lucide-react';
import { Popover } from '@base-ui/react/popover';
import { Button } from '../../components/ui/Controls';
import { EASE_EDITORIAL } from '../../lib/motion';
import { dayKey } from './dates';
import { GardenTree } from './GardenTree';
import { leafFor } from './leaves';
import type { Habit, RecordAction } from './types';
import './living-tree.css';

interface Props {
  habits: Habit[];
  select: (id: string) => void;
  record: (id: string, date: string, action: RecordAction) => void;
  plant: () => void;
  edit?: (habit: Habit) => void;
}

export function GardenView({ habits, select, record, plant, edit }: Props) {
  const [paused, pause] = useState(() => typeof document !== 'undefined' && document.hidden);
  useEffect(() => {
    const onVis = () => pause(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const track = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const [range, setRange] = useState({ first: 0, visible: 1, maxIndex: Math.max(0, habits.length - 1) });
  const dragRef = useRef<{ active: boolean; moved: boolean; startX: number; startScroll: number; pointerId: number }>({
    active: false,
    moved: false,
    startX: 0,
    startScroll: 0,
    pointerId: -1,
  });
  const suppressClickRef = useRef(false);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    function measure() {
      const firstChild = el?.firstElementChild as HTMLElement | null;
      const width = firstChild?.getBoundingClientRect().width;
      if (!el || !width) return;
      const stride = width + 16;
      const visible = Math.max(1, Math.round((el.clientWidth + 16) / stride));
      const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
      const maxIndex = Math.max(0, habits.length - 1);
      const first =
        maxScroll > 0 && el.scrollLeft >= maxScroll - 4
          ? Math.max(0, habits.length - visible)
          : Math.min(maxIndex, Math.round(el.scrollLeft / stride));
      setRange((prev) =>
        prev.first === first && prev.visible === visible && prev.maxIndex === maxIndex
          ? prev
          : { first, visible, maxIndex },
      );
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    el.addEventListener('scroll', measure, { passive: true });
    return () => {
      observer.disconnect();
      el.removeEventListener('scroll', measure);
    };
  }, [habits.length]);

  function step(direction: number) {
    const el = track.current;
    const width = el?.firstElementChild?.getBoundingClientRect().width;
    if (!el || !width) return;
    el.scrollBy({ left: direction * (width + 16), behavior: reduced ? 'instant' : 'smooth' });
  }

  function jumpTo(index: number) {
    const el = track.current;
    const target = el?.children.item(index) as HTMLElement | null;
    if (!el || !target) return;
    el.scrollTo({
      left: target.offsetLeft,
      behavior: reduced ? 'instant' : 'smooth',
    });
  }

  function onPointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (e.pointerType !== 'mouse' || e.button !== 0 || habits.length <= 1) return;
    suppressClickRef.current = false;
    const el = track.current;
    if (!el || el.scrollWidth <= el.clientWidth + 2) return;
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startScroll: el.scrollLeft,
      pointerId: e.pointerId,
    };
  }

  function onPointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    const el = track.current;
    if (!drag.active || drag.pointerId !== e.pointerId || !el) return;
    const dx = e.clientX - drag.startX;
    if (!drag.moved && Math.abs(dx) > 6) {
      drag.moved = true;
      el.setPointerCapture(e.pointerId);
      el.style.scrollSnapType = 'none';
    }
    if (drag.moved) {
      el.scrollLeft = drag.startScroll - dx;
    }
  }

  function endDrag(e: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    const el = track.current;
    if (!drag.active || drag.pointerId !== e.pointerId || !el) return;
    if (drag.moved) {
      el.style.scrollSnapType = '';
      if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
      suppressClickRef.current = true;
    }
    drag.active = false;
    drag.moved = false;
    drag.pointerId = -1;
  }

  const today = dayKey();
  if (!habits.length) {
    return (
      <motion.section
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.22, ease: EASE_EDITORIAL }}
        className="mt-10 flex flex-col items-center gap-4 text-center"
      >
        <p className="text-sm text-[var(--ink-soft)]">Aún no has plantado ningún árbol</p>
        <Button
          variant="primary"
          onClick={plant}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[var(--accent)] px-5 text-sm font-medium text-[var(--accent-ink)]"
        >
          <Plus size={18} /> Plantar primer árbol
        </Button>
      </motion.section>
    );
  }

  const showCarouselNav = habits.length > range.visible;
  return (
    <motion.section
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.22, ease: EASE_EDITORIAL }}
      data-paused={paused}
      data-no-swipe="true"
      className="tree-root mt-4"
    >
      <header className={showCarouselNav ? 'flex min-h-11 items-center justify-end' : 'flex justify-end md:hidden'}>
        {showCarouselNav && (
          <div className="mr-auto md:mx-auto flex items-center text-sm tabular-nums text-[var(--ink-soft)]">
            <button
              aria-label="Árbol anterior"
              className="grid size-11 place-items-center rounded-full hover:bg-[var(--bg-inset)] disabled:opacity-30"
              disabled={range.first <= 0}
              onClick={() => step(-1)}
            >
              <ChevronLeft size={18} />
            </button>
            {habits.length <= 4 ? habits.map((habit, i) => {
              const visible = i >= range.first && i < range.first + range.visible;
              return (
                <button key={habit.id} type="button" aria-label={`Ir a ${habit.label}`}
                  aria-pressed={visible} onClick={() => jumpTo(i)}
                  className="grid size-11 place-items-center rounded-full hover:bg-[var(--bg-inset)]">
                  <span className={visible ? 'h-1.5 w-4 rounded-full bg-[var(--accent)]' : 'size-1.5 rounded-full bg-[var(--ink-faint)]/60'}/>
                </button>
              );
            }) : (
              <Popover.Root>
                <Popover.Trigger aria-label="Elegir árbol" className="min-h-11 rounded-xl px-3 hover:bg-[var(--bg-inset)]">
                  {range.first + 1} / {habits.length}
                </Popover.Trigger>
                <Popover.Portal>
                  <Popover.Positioner sideOffset={4} className="z-[90]">
                    <Popover.Popup aria-label="Árboles del jardín"
                      className="max-h-[min(45dvh,20rem)] w-64 overflow-y-auto rounded-2xl border border-[var(--line)] bg-[var(--bg-elevated)] p-1.5">
                      {habits.map((habit, i) => (
                        <Popover.Close key={habit.id} onClick={() => jumpTo(i)}
                          aria-current={i >= range.first && i < range.first + range.visible}
                          className="block min-h-11 w-full truncate rounded-xl px-3 text-left text-sm text-[var(--ink)] hover:bg-[var(--bg-inset)] aria-[current=true]:text-[var(--accent)]">
                          {habit.label}
                        </Popover.Close>
                      ))}
                    </Popover.Popup>
                  </Popover.Positioner>
                </Popover.Portal>
              </Popover.Root>
            )}
            <button
              aria-label="Árbol siguiente"
              className="grid size-11 place-items-center rounded-full hover:bg-[var(--bg-inset)] disabled:opacity-30"
              disabled={range.first + range.visible >= habits.length}
              onClick={() => step(1)}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        )}
        <button
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-sm text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)] md:hidden"
          onClick={plant}
        >
          <Plus size={18} />
          <span className="sr-only">Plantar árbol</span>
        </button>
      </header>

      <div className="garden-hills relative [container-type:inline-size]">
        <div
          ref={track}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onClickCapture={(e) => {
            if (suppressClickRef.current) {
              suppressClickRef.current = false;
              e.preventDefault();
              e.stopPropagation();
            }
          }}
          className="flex cursor-grab snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain pt-2 select-none active:cursor-grabbing [scrollbar-width:none] md:pt-3"
        >
          {habits.map((habit) => {
            const done = !!leafFor(habit.log[today]);
            return (
              <div className="garden-tree group relative min-w-0 shrink-0 snap-start pb-12 md:pb-10" key={habit.id}>
                <button className="garden-tree-trigger block w-full rounded-2xl pb-2" onClick={() => select(habit.id)}>
                  <GardenTree habit={habit} paused={paused} />
                  <span className="mt-1 flex min-h-9 items-center justify-center gap-1.5 px-1 text-base font-medium text-[var(--ink)]">
                    {done && (
                      <span className="size-1.5 shrink-0 rounded-full bg-[var(--accent)]">
                        <span className="sr-only">Con hoja hoy</span>
                      </span>
                    )}
                    <span className="line-clamp-2 wrap-anywhere">{habit.label}</span>
                  </span>
                </button>
                <div className="garden-add absolute bottom-0 left-1/2 flex -translate-x-1/2 items-center gap-1.5 transition-opacity">
                  {!done && (
                    <button
                      onClick={() => record(habit.id, today, 'pos')}
                      aria-label={`Añadir hoja de hoy a ${habit.label}`}
                      className="flex min-h-11 items-center justify-center gap-1 rounded-full bg-[var(--bg-inset)] px-3 text-xs text-[var(--ink)] hover:bg-[var(--bg-elevated)]"
                    >
                      <Plus size={14} />
                      <span className="whitespace-nowrap">Registrar hoy</span>
                    </button>
                  )}
                  {edit && (
                    <button
                      onClick={() => edit(habit)}
                      aria-label={`Editar ${habit.label}`}
                      title="Editar estilo"
                      className="grid size-11 place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]"
                    >
                      <Pencil size={15} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

    </motion.section>
  );
}

