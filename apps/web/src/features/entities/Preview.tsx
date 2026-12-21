import { sampleVelocity } from './gestureVelocity';
import './preview.css';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { RuntimeEngine, sizes, type EntityProfile } from '@laifos/entities';
import { Button } from '../../components/ui/Controls';
export function Preview({
  profile,
  children,
}: {
  profile: EntityProfile;

  children: ReactNode;
}) {
  const [talk, speak] = useState(false);
  const [engine] = useState(() => new RuntimeEngine({ ...profile, movementMode: 'stationary' }, 0.5));
  const [dark, toggle] = useState(() => getComputedStyle(document.documentElement).colorScheme === 'dark'),
    [walk, set] = useState(false);
  const box = useRef<HTMLDivElement>(null),
    sprite = useRef<HTMLDivElement>(null);
  const lastDrag = useRef<{ lastX: number; lastY: number; at: number; vx: number; vy: number } | undefined>(
    undefined,
  );
  const size = sizes[profile.scale];
  useLayoutEffect(() => {
    const stage = box.current!,
      el = sprite.current!,
      reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let last = performance.now(),
      id = 0;
    function step(now: number) {
      const pose = engine.tick(
        now - last,
        {
          width: stage.clientWidth,
          height: stage.clientHeight,
          top: 0,
          dock: 0,
        },
        reduced.matches,
      );
      last = now;
      el.style.transform = 'translate(' + pose.x + 'px,' + pose.y + 'px) ' + pose.transform;
      id = requestAnimationFrame(step);
    }
    step(last);
    return () => cancelAnimationFrame(id);
  }, [engine]);
  return (
    <>
      <div ref={box} className="es-preview" data-dark={dark}>
        {talk && <span>{profile.dialogues.flatMap((r) => r.lines).find(Boolean) || profile.name}</span>}
        <div
          ref={sprite}
          className="es-sprite"
          style={{ width: size, height: size }}
          onPointerDown={(e) => {
            lastDrag.current = { lastX: e.clientX, lastY: e.clientY, at: e.timeStamp, vx: 0, vy: 0 };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
            const r = box.current!.getBoundingClientRect();
            const p = lastDrag.current;
            if (!p) return;
            sampleVelocity(p, e.clientX, e.clientY, e.timeStamp);
            engine.drag(
              (e.clientX - r.left - size / 2) / (r.width - size),
              (e.clientY - r.top - size / 2) / (r.height - size),
              p.vx,
              p.vy,
            );
          }}
          onPointerUp={(e) => {
            const p = lastDrag.current;
            if (p && e.timeStamp - p.at < 90) engine.release(p.vx, p.vy);
          }}
          onLostPointerCapture={() => {
            lastDrag.current = undefined;
            engine.release();
          }}
        >
          {children}
        </div>
      </div>
      <details>
        <summary>Probar movimientos y frases</summary>
        <div className="es-line">
          <Button
            aria-pressed={walk}
            onClick={() => {
              engine.mode = walk ? 'stationary' : 'wander';
              set(!walk);
            }}
          >
            Probar paseo
          </Button>
          <Button onClick={() => engine.jump()}>Probar salto</Button>
          <Button
            onClick={() => {
              engine.drag(0.5, 0.05);
              engine.release();
            }}
          >
            Probar arrastre/caída
          </Button>
          <Button onClick={() => toggle(!dark)}>{dark ? 'Fondo claro' : 'Fondo oscuro'}</Button>
          <Button aria-pressed={talk} onClick={() => speak(!talk)}>
            Probar frase
          </Button>
        </div>
      </details>
    </>
  );
}
