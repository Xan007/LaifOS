import { useRef, useState } from 'react';
import { EMOTION_GUIDE, findEmotionGuide, findClosestEmotionByCoords, type EmotionGuideEntry } from '@laifos/core';
import { Check, Plus } from 'lucide-react';
import { Button } from '../../../components/ui/Controls';
import { triggerHaptic } from '../../../lib/sound-haptics';
import './emotion-field.css';
import { EmotionVisual } from './EmotionVisual';

interface EmotionFieldExplorerProps {
  onSelect: (label: string) => void;
  selected: (label: string) => boolean;
  initialLabel?: string;
  full: boolean;
  onActiveChange?: (guide: EmotionGuideEntry) => void;
  hideAction?: boolean;
  selectedActionLabel?: string;
}

function position(x: number, y: number) {
  return 'translate3d(' + x * 100 + '%, ' + y * 100 + '%, 0)';
}

export function EmotionFieldExplorer({ onSelect, selected, initialLabel, full, onActiveChange, hideAction = false, selectedActionLabel = 'Ajustar' }: EmotionFieldExplorerProps) {
  const preview = useRef<HTMLDivElement>(null);
  const light = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; rect: DOMRect } | null>(null);
  const [start] = useState(() => findEmotionGuide(initialLabel ?? '')?.coords ?? { x: 0, y: 0 });
  const [activeGuide, setActiveGuide] = useState(() => findClosestEmotionByCoords(start.x, start.y));
  const chosen = selected(activeGuide.label);
  const initialPosition = { transform: position((start.x + 1) / 2, (1 - start.y) / 2) };
  const guide = useRef(activeGuide);

  function move(x: number, y: number, snap = false) {
    const nx = Math.max(0, Math.min(1, x));
    const ny = Math.max(0, Math.min(1, y));
    const transform = position(nx, ny);
    // Keep the ring readable at the edges without changing the sensed coordinates.
    const rect = drag.current?.rect;
    if (thumb.current) {
      const inset = (value: number, size: number) => Math.max(14 / size, Math.min(1 - 14 / size, value));
      thumb.current.style.transform = rect
        ? position(inset(nx, rect.width), inset(ny, rect.height))
        : transform;
    }
    if (light.current) light.current.style.transform = transform;
    const cx = nx * 2 - 1;
    const cy = 1 - ny * 2;
    const gaze = preview.current?.querySelector<SVGGElement>('.emotion-gaze');
    if (gaze) gaze.style.transform = 'translate(' + cx * 3.5 + '%, ' + -cy * 3 + '%)';
    const next = findClosestEmotionByCoords(cx, cy);
    if (next === guide.current) return;
    const distance = ({ coords }: EmotionGuideEntry) => Math.hypot(cx - coords.x, cy - coords.y);
    // Four pixels of hysteresis keep near ties from flickering during a drag.
    if (!snap && distance(guide.current) - distance(next) < 0.036) return;
    guide.current = next;
    setActiveGuide(next);
    triggerHaptic('selection');
    onActiveChange?.(next);
  }

  function update(event: React.PointerEvent, snap = false) {
    if (event.pointerId !== drag.current?.id) return;
    const { left, top, width, height } = drag.current.rect;
    move((event.clientX - left) / width, (event.clientY - top) / height, snap);
  }

  return (
    <div className="flex flex-col items-center gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
      <div className="grid w-full grid-cols-[1fr_minmax(0,2.95fr)_1fr] items-center gap-y-1.5 text-center text-[11.5px] font-medium text-[var(--ink-soft)] sm:w-[304px] sm:shrink-0">
        <span className="col-span-3">Mucha energía</span>
        <span className="pr-1 leading-4">Me<br />incomoda</span>
        <div
          role="application"
          data-no-swipe="true"
          aria-label="Explorar emociones. A la izquierda, incómodo. A la derecha, agradable. Arriba, más energía. Abajo, menos energía."
          style={{ color: 'oklch(0.83 0.16 ' + activeGuide.motionProfile.hue + ')' }}
          tabIndex={0}
          onKeyDown={(e) => {
            if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
            e.preventDefault();
            const { x, y } = guide.current.coords;
            const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft');
            const dy = Number(e.key === 'ArrowUp') - Number(e.key === 'ArrowDown');
            const candidates = EMOTION_GUIDE.filter(({ coords }) =>
              (coords.x - x) * dx + (coords.y - y) * dy > 0.01);
            const score = ({ coords }: EmotionGuideEntry) =>
              Math.hypot(coords.x - x, coords.y - y) + Math.abs((coords.x - x) * dy - (coords.y - y) * dx);
            const next = candidates.sort((a, b) => score(a) - score(b))[0];
            if (next) move((next.coords.x + 1) / 2, (1 - next.coords.y) / 2, true);
          }}
          onPointerDown={(e) => {
            if (!e.isPrimary || e.button !== 0) return;
            drag.current = { id: e.pointerId, rect: e.currentTarget.getBoundingClientRect() };
            e.currentTarget.setPointerCapture(e.pointerId);
            update(e, true);
          }}
          onPointerMove={(e) => update(e)}
          onPointerUp={(e) => update(e, true)}
          onLostPointerCapture={(e) => {
            if (drag.current?.id !== e.pointerId) return;
            drag.current = null;
            preview.current?.querySelector<SVGGElement>('.emotion-gaze')?.style.removeProperty('transform');
          }}
          className="emotion-field relative h-[clamp(154px,21svh,196px)] w-full sm:h-[190px] touch-none select-none rounded-3xl"
        >
          <div className="emotion-weather" aria-hidden="true">
            <div className="emotion-current" />
            <span className="absolute inset-x-2 top-1/2 h-px bg-[var(--ink)] opacity-20" />
            <span className="absolute inset-y-2 left-1/2 w-px bg-[var(--ink)] opacity-20" />
            <div ref={light} style={initialPosition} className="absolute inset-0">
              <span className="emotion-light" />
            </div>
          </div>
          <div ref={thumb} style={initialPosition} className="pointer-events-none absolute inset-0" aria-hidden="true">
            <span className="emotion-cursor">
              <span key={activeGuide.id} className="emotion-ring" />
            </span>
          </div>
        </div>
        <span className="pl-1 leading-4">Me<br />agrada</span>
        <span className="col-span-3">Poca energía</span>
      </div>

      {/* Live morphing visual preview */}
      <div ref={preview} className="grid w-full min-w-0 grid-cols-[38%_1fr] items-center gap-x-2 gap-y-1 text-center sm:flex sm:flex-1 sm:flex-col sm:gap-3">
        <EmotionVisual emotion={activeGuide.label} size={120} className="row-span-2 max-w-full max-sm:h-[108px] justify-self-center" />
        <div aria-live="polite" className="min-h-[68px] space-y-0.5 self-end sm:self-auto">
          <p className="text-lg font-semibold tracking-[-0.02em] text-[var(--ink)]">
            {activeGuide.label}
          </p>
          <p className="text-[13px] leading-[18px] text-[var(--ink-soft)]">{activeGuide.description}</p>
        </div>
        {!hideAction && (
          <Button type="button" variant="primary" className="justify-self-center text-[13px]" disabled={full && !chosen}
            onClick={() => onSelect(activeGuide.label)}>
            {chosen ? <Check className="mr-1 inline size-4" /> : <Plus className="mr-1 inline size-4" />}
            {chosen ? selectedActionLabel : 'Añadir'}
          </Button>
        )}
      </div>
    </div>
  );
}
