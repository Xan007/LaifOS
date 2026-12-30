import { useEffect, useRef } from 'react';
import { starters, type Starter } from '@laifos/entities';
import { Button } from '../../components/ui/Controls';
import { composite, context } from './canvas';
import { renderSequence } from './starterBook';

function Idle({ name }: { name: Starter }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = context(ref.current!);
    const sequence = renderSequence(name, 'idle');
    const images = sequence.frames.map((f) => composite(f.art));
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let index = 0;
    function show() {
      ctx.clearRect(0, 0, 256, 256);
      ctx.drawImage(images[index], 0, 0);
      index = (index + 1) % images.length;
    }
    show();
    const row = ref.current!.parentElement!;
    let timer: number | undefined;
    const update = () => {
      clearInterval(timer);
      if (
        document.hidden ||
        reduced.matches ||
        !(row.matches(':focus-within') || (matchMedia('(hover: hover)').matches && row.matches(':hover')))
      )
        return;
      timer = window.setInterval(show, 1000 / sequence.fps);
    };
    const events = ['mouseenter', 'mouseleave', 'focusin', 'focusout'];
    events.forEach((event) => row.addEventListener(event, update));
    document.addEventListener('visibilitychange', update);
    reduced.addEventListener('change', update);
    return () => {
      clearInterval(timer);
      events.forEach((event) => row.removeEventListener(event, update));
      document.removeEventListener('visibilitychange', update);
      reduced.removeEventListener('change', update);
    };
  }, [name]);
  return (
    <canvas
      aria-hidden
      ref={ref}
      width="256"
      height="256"
      className="size-16 shrink-0 rounded-2xl bg-[oklch(26%_0.012_225)]"
    />
  );
}
export function StarterGallery({
  choose,
  busy,
  label = 'Usar como base',
}: {
  choose: (name: Starter) => void;
  busy: boolean;
  label?: string;
}) {
  return (
    <section className="my-4 border-t border-[var(--line)] pt-4 text-sm">
      <h3 className="mb-3 font-medium">Garabatos</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        {(['trazos', 'mote'] as const).map((name) => (
          <div key={name} className="flex items-center gap-3">
            <Idle name={name} />
            <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-2">
              <span>{starters[name]}</span>
              <Button
                disabled={busy}
                variant="quiet"
                aria-label={label + ' — ' + starters[name]}
                onClick={() => choose(name)}
              >
                {label}
              </Button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
