import { useRef, useState, type PointerEvent } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ChevronLeft, ChevronRight, GripHorizontal, Layers, LayoutGrid } from 'lucide-react';
import { all } from '../plans/paper';
import { art } from '../plans/artwork';
import { Mark } from '../plans/Tools';
import type { Plan } from '../plans/types';
import { isFinished, orderedPlans, shortDay } from './history';
import { useScene } from './useScene';
import type { AlbumData } from './Album';

function Note({ plan, detail = false }: { plan: Plan; detail?: boolean }) {
  const date = plan.keepsake?.finished ?? plan.completions?.at(-1);
  const steps = !detail
    ? []
    : isFinished(plan)
      ? all(plan)
      : (plan.keepsake?.lastRound?.flatMap((stage) =>
          stage.steps.map((s) => ({ id: s.id, label: s.text, art: art(s.fill) })),
        ) ?? []);
  const limit = plan.keepsake?.after ? 2 : 3;
  return (
    <>
      {plan.keepsake?.after && (
        <img loading="lazy" decoding="async" draggable={false} src={plan.keepsake.after} alt="" />
      )}
      <strong title={plan.title}>{plan.title || 'Sin título'}</strong>
      {steps.slice(0, limit).map((step) => (
        <span className="scrap-step" key={step.id}>
          <Mark art={step.art} />
          <span title={step.label}>{step.label}</span>
        </span>
      ))}
      {(date || steps.length > limit) && (
        <small>
          {date && shortDay(date)}
          {steps.length > limit && <span>+{steps.length - limit}</span>}
        </small>
      )}
    </>
  );
}
type Drag = {
  id: string;
  x: number;
  y: number;
  rect: DOMRect;
  slots: DOMRect[];
  pointer: number;
  index: number;
  to: number;
  left: number;
  top: number;
};
export function PlanPile({
  plans,
  visit,
  stacked,
  initialId,
}: {
  initialId?: string;
  stacked: boolean;
  plans: Plan[];
  visit: AlbumData['visit'];
}) {
  const { scene, save, state, error } = useScene();
  const [pile, stack] = useState(stacked);
  const [frontId, setFrontId] = useState(initialId);
  const [source, select] = useState('');
  const [drag, preview] = useState<Drag>();
  const suppressTap = useRef(false);
  const grid = useRef<HTMLDivElement>(null);
  const held = useRef<Drag | undefined>(undefined);
  const reduced = useReducedMotion();
  const list = orderedPlans(plans, scene.order);
  const front = frontId
    ? Math.max(
        0,
        list.findIndex((p) => p.id === frontId),
      )
    : 0;
  const show = (index: number) => setFrontId(list[index]?.id);
  const sequence = pile
    ? Array.from({ length: Math.min(4, list.length) }, (_, i) => list[(front + i) % list.length])
    : list.slice();
  const dragging = drag && list[drag.index]?.id === drag.id && drag.slots.length === list.length ? drag : undefined;
  if (dragging) sequence.splice(dragging.to, 0, ...sequence.splice(dragging.index, 1));
  function place(from: number, to: number) {
    select('');
    if (state !== 'ready' || from === to || from < 0 || to < 0 || to >= list.length) return;
    const ids = list.map((p) => p.id);
    ids.splice(to, 0, ...ids.splice(from, 1));
    void save({ ...scene, order: ids });
  }
  function start(e: PointerEvent<HTMLButtonElement>, i: number) {
    if (held.current || !e.isPrimary || e.button !== 0 || !grid.current || state !== 'ready') return;
    const slots = Array.from(grid.current.children, (node) => node.getBoundingClientRect());
    const rect = grid.current.getBoundingClientRect();
    held.current = {
      x: e.clientX,
      y: e.clientY,
      pointer: e.pointerId,
      index: i,
      id: list[i].id,
      to: i,
      slots,
      rect,
      left: 0,
      top: 0,
    };
    grid.current.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent) {
    const d = held.current;
    if (!d || d.pointer !== e.pointerId) return;
    const dx = e.clientX - d.x,
      dy = e.clientY - d.y;
    if (!drag && Math.hypot(dx, dy) < 4) return;
    const slot = d.slots.findIndex(
      (r) => e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom,
    );
    d.left = d.slots[d.index].left - d.rect.left + dx;
    d.top = d.slots[d.index].top - d.rect.top + dy;
    if (slot >= 0) d.to = slot;
    preview({ ...d });
  }
  function end(e: PointerEvent) {
    const d = held.current;
    if (!d || d.pointer !== e.pointerId) return;
    held.current = undefined;
    if (e.type === 'pointerup') {
      if (drag) {
        if (dragging) place(d.index, d.to);
      } else if (source)
        place(
          list.findIndex((p) => p.id === source),
          d.index,
        );
      else select(d.id);
    }
    preview(undefined);
  }
  const fill = (p: Plan) => 'oklch(91% .078 ' + p.hue + ')';
  return (
    <>
      <div className="pile-top">
        <span>{list.length === 1 ? '1 plan terminado' : list.length + ' planes terminados'}</span>
        {list.length > 1 && (
          <button
            onClick={() => {
              select('');
              stack(!pile);
              if (source) setFrontId(source);
            }}
          >
            {pile ? (
              <>
                <LayoutGrid size={16} />
                Extender
              </>
            ) : (
              <>
                <Layers size={16} />
                Apilar
              </>
            )}
          </button>
        )}
      </div>
      <div
        ref={grid}
        className={'album-grid' + (pile ? ' piled' : '')}
        data-no-swipe="true"
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onLostPointerCapture={end}
      >
        {sequence.map((plan, i) => (
          <motion.div
            className="sheet-slot"
            key={plan.id}
            layout={!reduced}
            transition={{ layout: { type: 'spring', stiffness: 405, damping: 32 } }}
            inert={pile && i !== 0}
            style={{ zIndex: pile ? 10 - i : undefined }}
          >
            <motion.div
              drag={pile && i === 0 && list.length > 1 ? 'x' : false}
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.8}
              dragSnapToOrigin
              dragMomentum={false}
              onPointerDownCapture={() => {
                suppressTap.current = false;
              }}
              onDragStart={() => {
                suppressTap.current = true;
              }}
              onDragEnd={(_, info) => {
                if (Math.abs(info.offset.x) > 38)
                  show((front + (info.offset.x < 0 ? 1 : list.length - 1)) % list.length);
              }}
              className="scrap"
              data-chosen={source === plan.id}
              style={{
                touchAction: pile ? 'pan-y' : undefined,
                backgroundColor: fill(plan),
                rotate: (pile ? [-2, 4, -5, 6][i] : i % 2 ? 1 : -1) + 'deg',
                opacity: dragging?.id === plan.id ? 0.16 : 1,
              }}
            >
              <motion.button
                className="read-paper"
                aria-label={
                  source
                    ? 'Mover aquí, ' + (plan.title || 'plan sin título')
                    : 'Abrir ' + (plan.title || 'plan sin título')
                }
                onClick={(event) => {
                  if (event.detail && suppressTap.current) return;
                  if (source)
                    place(
                      list.findIndex((p) => p.id === source),
                      i,
                    );
                  else visit('plans', plan.id);
                }}
              >
                <Note plan={plan} detail={pile && i === 0} />
              </motion.button>
              {!pile && list.length > 1 && (
                <button
                  className="scrap-tape"
                  aria-label={'Mover ' + plan.title}
                  disabled={state !== 'ready'}
                  aria-pressed={source === plan.id}
                  onPointerDown={(e) => start(e, i)}
                  onClick={(e) => {
                    if (e.detail === 0) select(source === plan.id ? '' : plan.id);
                  }}
                  onKeyDown={(e) => {
                    const columns = grid.current
                      ? getComputedStyle(grid.current).gridTemplateColumns.split(' ').length
                      : 2;
                    const delta = (
                      { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns } as Record<string, number>
                    )[e.key];
                    if (delta) {
                      e.preventDefault();
                      place(i, i + delta);
                    }
                  }}
                >
                  <GripHorizontal size={15} />
                </button>
              )}
            </motion.div>
          </motion.div>
        ))}
        {dragging && (
          <div
            aria-hidden="true"
            className="scrap ghost"
            style={{
              backgroundColor: fill(list[dragging.index]),
              width: dragging.slots[dragging.index].width,
              height: dragging.slots[dragging.index].height,
              transform: 'translate3d(' + dragging.left + 'px,' + dragging.top + 'px,0) rotate(-5deg) scale(1.04)',
            }}
          >
            <div className="read-paper">
              <Note plan={list[dragging.index]} />
            </div>
          </div>
        )}
      </div>
      {pile && list.length > 1 && (
        <div className="pile-top">
          <button aria-label="Plan anterior" onClick={() => show((front + list.length - 1) % list.length)}>
            <ChevronLeft size={18} />
          </button>
          <span aria-live="polite" aria-atomic="true">
            {front + 1} de {list.length}
          </span>
          <button aria-label="Plan siguiente" onClick={() => show((front + 1) % list.length)}>
            <ChevronRight size={18} />
          </button>
        </div>
      )}
      {source && (
        <small role="status" className="text-center">
          Toca su nuevo sitio
        </small>
      )}
      {error && <p role="alert">{error}</p>}
    </>
  );
}
