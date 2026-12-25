import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  clampCoord,
  formatOklchSwatch,
  isDefaultColors,
  previewOklchColorToDom,
  setColorDraggingDom,
  type OklchColorCoord,
  type OklchColorRole,
} from '../../lib/appearance';
import { SPRING_TACTILE } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';

const HUE_STOPS = [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330, 360];
const ROLES: readonly { id: OklchColorRole; label: string }[] = [
  { id: 'accent', label: 'Acento' },
  { id: 'primary', label: 'Ambiente' },
];

export function pointToOklchCoord(
  clientX: number,
  clientY: number,
  rect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>,
): OklchColorCoord {
  if (rect.width <= 0 || rect.height <= 0) return { hue: 0, chroma: 0.5 };
  const x = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
  const y = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));
  return clampCoord({ hue: x * 360, chroma: 1 - y });
}

export function stepOklchCoordByKey(coord: OklchColorCoord, key: string, fine = false): OklchColorCoord | null {
  const hueStep = fine ? 2 : 8;
  const chromaStep = fine ? 0.02 : 0.06;
  if (key === 'ArrowRight') return clampCoord({ ...coord, hue: coord.hue + hueStep });
  if (key === 'ArrowLeft') return clampCoord({ ...coord, hue: coord.hue - hueStep });
  if (key === 'ArrowUp') return clampCoord({ ...coord, chroma: coord.chroma + chromaStep });
  if (key === 'ArrowDown') return clampCoord({ ...coord, chroma: coord.chroma - chromaStep });
  return null;
}

function buildPadBackground(role: OklchColorRole, isDark: boolean): string {
  const l = role === 'accent' ? (isDark ? 0.74 : 0.5) : isDark ? 0.34 : 0.88;
  const c = role === 'accent' ? (isDark ? 0.145 : 0.16) : isDark ? 0.085 : 0.068;
  const neutralL = role === 'accent' ? l : isDark ? 0.22 : 0.94;
  const hueStops = HUE_STOPS.map((h) => `oklch(${l} ${c} ${h})`).join(', ');
  return `linear-gradient(to bottom, oklch(${neutralL} 0 0 / 0) 0%, oklch(${neutralL} 0 0 / 1) 100%), linear-gradient(to right, ${hueStops})`;
}

export function OklchColorPad({
  primary,
  accentColor,
  isDark,
  idPrefix,
  onCommit,
  onReset,
}: {
  primary: OklchColorCoord;
  accentColor: OklchColorCoord;
  isDark: boolean;
  idPrefix: string;
  onCommit: (role: OklchColorRole, next: OklchColorCoord) => void;
  onReset: () => void;
}) {
  const [role, setRole] = useState<OklchColorRole>('accent');
  const [dragging, setDragging] = useState(false);
  const [isTouchDrag, setIsTouchDrag] = useState(false);
  const padRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLSpanElement>(null);
  const loupeRef = useRef<HTMLDivElement>(null);
  const swatchRefs = useRef<Record<OklchColorRole, HTMLSpanElement | null>>({ accent: null, primary: null });
  const activePointerId = useRef<number | null>(null);
  const latestRef = useRef<OklchColorCoord | null>(null);
  const rafRef = useRef<number | null>(null);
  const reduced = useReducedMotion();

  useEffect(
    () => () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      setColorDraggingDom(false);
    },
    [],
  );

  const stored = role === 'accent' ? accentColor : primary;

  useEffect(() => {
    setDragging(false);
    latestRef.current = null;
  }, [role]);

  const applyLiveDom = (next: OklchColorCoord) => {
    previewOklchColorToDom(role, next);
    const xPct = `${(next.hue / 360) * 100}%`;
    const yPct = `${(1 - next.chroma) * 100}%`;
    const swatch = formatOklchSwatch(role, next, isDark);
    const thumb = thumbRef.current;
    if (thumb) {
      thumb.style.left = xPct;
      thumb.style.top = yPct;
      thumb.style.backgroundColor = swatch;
    }
    const loupe = loupeRef.current;
    if (loupe) {
      loupe.style.left = xPct;
      loupe.style.top = yPct;
      loupe.style.backgroundColor = swatch;
    }
    const dot = swatchRefs.current[role];
    if (dot) dot.style.backgroundColor = swatch;
  };

  const updateFromPoint = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const next = pointToOklchCoord(clientX, clientY, el.getBoundingClientRect());
    latestRef.current = next;
    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      if (latestRef.current) applyLiveDom(latestRef.current);
    });
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointerId.current = e.pointerId;
    setDragging(true);
    setIsTouchDrag(e.pointerType === 'touch');
    setColorDraggingDom(true);
    triggerHaptic('selection');
    updateFromPoint(e.clientX, e.clientY);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    e.stopPropagation();
    updateFromPoint(e.clientX, e.clientY);
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    e.stopPropagation();
    activePointerId.current = null;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setDragging(false);
    setIsTouchDrag(false);
    setColorDraggingDom(false);
    const committed = latestRef.current;
    latestRef.current = null;
    if (committed) {
      previewOklchColorToDom(role, committed);
      onCommit(role, committed);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const next = stepOklchCoordByKey(stored, e.key, e.shiftKey);
    if (!next) return;
    e.preventDefault();
    previewOklchColorToDom(role, next);
    onCommit(role, next);
  };

  const dotX = (stored.hue / 360) * 100;
  const dotY = (1 - stored.chroma) * 100;
  const dotColor = formatOklchSwatch(role, stored, isDark);
  const showReset = !isDefaultColors({ primary, accentColor });
  const spring = reduced ? { duration: 0.01 } : SPRING_TACTILE;

  return (
    <section className="space-y-2.5" aria-label="Colores OKLCH">
      <div className="flex items-center justify-between gap-2">
        <div role="tablist" aria-label="Rol de color" className="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-inset)] p-1">
          {ROLES.map((item) => {
            const active = role === item.id;
            const coord = item.id === 'accent' ? accentColor : primary;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => { triggerHaptic('selection'); setRole(item.id); }}
                className={`relative inline-flex !min-h-7 !min-w-0 cursor-pointer items-center gap-1.5 rounded-[8px] px-2.5 py-1 text-xs font-medium ${
                  active ? 'text-[var(--ink)]' : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId={`${idPrefix}-color-role`}
                    transition={spring}
                    className="absolute inset-0 rounded-[8px] bg-[var(--bg-elevated)] shadow-[0_1px_2px_oklch(0_0_0/0.14)]"
                  />
                )}
                <span
                  ref={(el) => { swatchRefs.current[item.id] = el; }}
                  aria-hidden="true"
                  className="relative z-10 size-3 shrink-0 rounded-full border border-black/15"
                  style={{ backgroundColor: formatOklchSwatch(item.id, coord, isDark) }}
                />
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </div>

        {showReset && (
          <button
            type="button"
            onClick={() => { triggerHaptic('selection'); onReset(); }}
            className="!min-h-7 !min-w-0 cursor-pointer rounded-lg px-2 text-[11.5px] font-medium text-[var(--ink-soft)] hover:text-[var(--ink)]"
          >
            Restablecer
          </button>
        )}
      </div>

      <div
        ref={padRef}
        role="slider"
        tabIndex={0}
        aria-label={role === 'accent' ? 'Selector de color Acento' : 'Selector de color Ambiente'}
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={stored.hue}
        aria-valuetext={`Tono ${stored.hue}°, intensidad ${Math.round(stored.chroma * 100)}%`}
        data-no-swipe="true"
        data-vaul-no-drag=""
        onTouchStart={(e) => e.stopPropagation()}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onKeyDown={onKeyDown}
        style={{ backgroundImage: buildPadBackground(role, isDark), touchAction: 'none' }}
        className="relative h-44 w-full cursor-crosshair select-none rounded-xl border border-[var(--line)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-elevated)] md:h-36"
      >
        <AnimatePresence>
          {isTouchDrag && dragging && (
            <motion.div
              ref={loupeRef}
              key="touch-loupe"
              aria-hidden="true"
              initial={{ opacity: 0, scale: 0.7 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.75 }}
              transition={spring}
              style={{
                left: `${dotX}%`,
                top: `${dotY}%`,
                backgroundColor: dotColor,
                transform: 'translate3d(-50%, calc(-100% - 26px), 0)',
              }}
              className="pointer-events-none absolute z-20 size-9 rounded-full border-2 border-white shadow-[0_0_0_1.5px_oklch(0_0_0/0.45),0_6px_16px_oklch(0_0_0/0.35)]"
            />
          )}
        </AnimatePresence>

        <span
          ref={thumbRef}
          aria-hidden="true"
          style={{ left: `${dotX}%`, top: `${dotY}%`, backgroundColor: dotColor, transform: 'translate3d(-50%, -50%, 0)' }}
          className={`pointer-events-none absolute z-10 size-6 rounded-full border-2 border-white shadow-[0_0_0_1.5px_oklch(0_0_0/0.5),0_2px_8px_oklch(0_0_0/0.35)] md:size-5 ${
            dragging || reduced ? '' : 'transition-[left,top] duration-150 ease-out'
          }`}
        />
      </div>
    </section>
  );
}
