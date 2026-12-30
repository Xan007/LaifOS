import { useRef, useState, type PointerEvent } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { GripHorizontal, Layers, LayoutGrid } from 'lucide-react';
import { all } from '../plans/paper';
import { art } from '../plans/artwork';
import { Mark } from '../plans/Tools';
import type { Plan } from '../plans/types';
import { isFinished, orderedPlans, shortDay } from './history';
import { useScene } from './useScene';
import type { AlbumData } from './Album';

function Note({ plan }: { plan: Plan }) {
  const date = plan.keepsake?.finished ?? plan.completions?.at(-1);
  const steps = isFinished(plan)
    ? all(plan)
    : (plan.keepsake?.lastRound?.flatMap((stage) =>
        stage.steps.map((s) => ({ id: s.id, label: s.text, art: art(s.fill) })),
      ) ?? []);
  const limit = plan.keepsake?.after ? 2 : 3;
  return (
    <>
      {plan.keepsake?.after && <img draggable={false} src={plan.keepsake.after} alt="" />}
      <strong title={plan.title}>{plan.title}</strong>
      {steps.slice(0, limit).map((step) => (
        <span className="scrap-step" key={step.id}>
          <Mark art={step.art} />
          <span title={step.label}>{step.label}</span>
        </span>
      ))}
      {(date||steps.length>limit) && <small>{date&&shortDay(date)}{steps.length>limit&&<span>+{steps.length-limit}</span>}</small>}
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
export function PlanPile({ plans, visit, stacked }: { stacked: boolean; plans: Plan[]; visit: AlbumData['visit'] }) {
  const { scene, save, state, error } = useScene();
  const [pile, stack] = useState(stacked);
  const [front, show] = useState(0);
  const [source, select] = useState('');
  const [drag, preview] = useState<Drag>();
  const suppressTap=useRef(false);
  const grid = useRef<HTMLDivElement>(null);
  const held = useRef<Drag | undefined>(undefined);
  const reduced = useReducedMotion();
  const list = orderedPlans(plans, scene.order);
  const sequence = pile ? [...list.slice(front), ...list.slice(0, front)] : list.slice();
  if (drag) sequence.splice(drag.to, 0, ...sequence.splice(drag.index, 1));
  function place(from: number, to: number) {
    select('');
    if (from === to || from < 0 || to < 0 || to >= list.length) return;
    const ids = list.map((p) => p.id);
    ids.splice(to, 0, ...ids.splice(from, 1));
    void save({ ...scene, order: ids });
  }
  function start(e: PointerEvent<HTMLButtonElement>, i: number) {
    if (!e.isPrimary || e.button !== 0 || !grid.current || state !== 'ready') return;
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
      if (drag) place(d.index, d.to);
      else if (source)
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
        <span>
          {list.length} {list.length === 1 ? 'plan terminado' : 'planes terminados'}
        </span>
        <button
          onClick={() => {
            select('');
            stack(!pile);
            show(0);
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
        {sequence.slice(0, pile ? 9 : sequence.length).map((plan, i) => (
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
                onPointerDownCapture={()=>{suppressTap.current=false}}
                onDragStart={()=>{suppressTap.current=true}}
                onDragEnd={(_, info) => {
                  if (Math.abs(info.offset.x) > 38)
                    show((front + (info.offset.x < 0 ? 1 : list.length - 1)) % list.length);
                }}
              className="scrap"
              data-chosen={source === plan.id}
              style={{
                touchAction: pile?'pan-y':undefined,
                backgroundColor: fill(plan),
                rotate: (pile ? [-3, 6, -8, 10, -11, 12, -13, 14, -15][i] : i % 2 ? 2 : -2) + 'deg',
                opacity: drag?.id === plan.id ? 0.16 : 1,
              }}
            >
              <motion.button
                className="read-paper"
                onClick={(event) => {
                  if(event.detail&&suppressTap.current)return;
                  if (source)
                    place(
                      list.findIndex((p) => p.id === source),
                      i,
                    );
                  else if (pile && list.length > 1) show((front + 1) % list.length);
                  else visit('plans', plan.id);
                }}
              >
                <Note plan={plan} />
              </motion.button>
              {!pile && (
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
                    const delta = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -2, ArrowDown: 2 } as Record<string, number>)[
                      e.key
                    ];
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
        {drag && (
          <div
            aria-hidden="true"
            className="scrap ghost"
            style={{
              backgroundColor: fill(list[drag.index]),
              width: drag.slots[drag.index].width,
              height: drag.slots[drag.index].height,
              transform: 'translate3d(' + drag.left + 'px,' + drag.top + 'px,0) rotate(-5deg) scale(1.04)',
            }}
          >
            <div className="read-paper">
              <Note plan={list[drag.index]} />
            </div>
          </div>
        )}
      </div>
      {pile ? (
        <div className="pile-top">
          <span>
            {front + 1} de {list.length}
            {list.length > 1 ? ' / Toca o desliza' : ''}
          </span>
          <button onClick={() => visit('plans', sequence[0].id)}>Abrir plan</button>
        </div>
      ) : (
        <small className="text-center">{source ? 'Toca su nuevo sitio' : 'Arrastra la cinta para ordenar'}</small>
      )}
      {error && <p role="alert">{error}</p>}
    </>
  );
}
