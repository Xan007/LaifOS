import { sampleVelocity } from './gestureVelocity';
import { PetTalk } from './PetTalk';
import { useEffect, useRef, useState } from 'react';
import { RuntimeEngine, type PetWorld, sizes, type EntityProfile } from '@laifos/entities';
import { Button } from '../../components/ui/Controls';
import type { DrawingStore } from './project';
import { dragTo, useStage } from './hooks/useStage';
import './stage.css';
export function EntityStage({
  repo,
  profile,
  world,
  saveLines,
  open,
  start,
  hide,
  changeMode,
  resize,
  sleep,
  desktopAction,
}: {
  repo: Pick<DrawingStore, 'getBlob' | 'signal' | 'put'>;
  resize?: (size: EntityProfile['scale']) => void;
  sleep?: (value: boolean) => void;
  desktopAction?: (action: 'talk' | 'quick' | 'open') => void;
  profile: EntityProfile;
  world: PetWorld;
  saveLines?: (lines: string[]) => Promise<boolean>;
  open: () => void;
  start: number;
  hide: () => void;
  changeMode: (mode: EntityProfile['movementMode']) => void;
}) {
  const [engine] = useState(() => new RuntimeEngine(profile, start, () => world.allowEvent(performance.now())));
  const [talk, chat] = useState(false);
  const [menu, show] = useState<{ left: number; top: number }>();
  const ref = useRef<HTMLButtonElement>(null),
    popup = useRef<HTMLDivElement>(null);
  const press = useRef<{
    x: number;
    y: number;
    dx: number;
    dy: number;
    moved: boolean;
    lastX: number;
    lastY: number;
    at: number;
    vx: number;
    vy: number;
    pet: boolean;
    timer: number;
  } | null>(null);
  const rub = useRef({ start: 0, at: 0, x: 0, dir: 0, turns: 0 });
  const size = sizes[profile.scale];
  useStage(repo, profile, engine, ref, !!menu || talk, world);
  function toggle() {
    const r = ref.current!.getBoundingClientRect();
    show({
      left: Math.max(8, Math.min(innerWidth - 212, r.left)),
      top: Math.max(8, Math.min(innerHeight - (desktopAction ? 510 : 430), r.top - (desktopAction ? 510 : 430))),
    });
  }
  useEffect(() => {
    function outside(e: PointerEvent) {
      if (!popup.current?.contains(e.target as Node)) show(undefined);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') show(undefined);
    }
    function cancel() {
      finish();
      show(undefined);
    }
    window.addEventListener('blur', cancel);
    window.addEventListener('pet-resume', cancel);
    window.addEventListener('pointerdown', outside);
    window.addEventListener('keydown', escape);
    return () => {
      clearTimeout(press.current?.timer);
      window.removeEventListener('blur', cancel);
      window.removeEventListener('pet-resume', cancel);
      window.removeEventListener('pointerdown', outside);
      window.removeEventListener('keydown', escape);
    };
  }, []);
  function finish(toss = false) {
    const p = press.current;
    ref.current?.removeAttribute('data-captured');
    clearTimeout(p?.timer);
    if (toss && p && !p.pet && performance.now() - p.at < 90) engine.release(p.vx, p.vy);
    else engine.release();
    press.current = null;
  }
  return (
    <>
      <button
        data-id={profile.id}
        className="pet"
        aria-label={profile.name}
        ref={ref}
        style={{ width: size, height: size }}
        onContextMenu={(e) => {
          e.preventDefault();
          finish();
          toggle();
        }}
        onPointerDown={(e) => {
          if (e.button !== 0 || !e.isPrimary) return;
          rub.current.at = 0;
          const r = e.currentTarget.getBoundingClientRect();
          e.currentTarget.dataset.captured = 'true';
          e.currentTarget.setPointerCapture(e.pointerId);
          press.current = {
            x: e.clientX,
            y: e.clientY,
            dx: e.clientX - r.x,
            dy: e.clientY - r.y,
            moved: false,
            pet: false,
            lastX: e.clientX,
            lastY: e.clientY,
            at: performance.now(),
            vx: 0,
            vy: 0,
            timer: window.setTimeout(() => {
              finish();
              toggle();
            }, 520),
          };
        }}
        onPointerMove={(e) => {
          const p = press.current;
          if (!e.isPrimary || p?.pet) return;
          const now = performance.now(),
            r = rub.current;
          if (now - r.at > 200 || (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > size * 0.65)) {
            rub.current = {
              start: now,
              at: now,
              x: e.clientX,
              dir: 0,
              turns: 0,
            };
          } else if (Math.abs(e.clientX - r.x) >= 3) {
            const dir = Math.sign(e.clientX - r.x);
            if (r.dir && dir !== r.dir) r.turns++;
            r.dir = dir;
            r.at = now;
            r.x = e.clientX;
            if (r.turns >= 2 && now - r.start >= 380) {
              if (p) {
                p.pet = p.moved = true;
                clearTimeout(p.timer);
                engine.release();
              }
              engine.pet();
              r.at = 0;
              return;
            }
          }
          if (!p || (!p.moved && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 4)) return;
          sampleVelocity(p, e.clientX, e.clientY, now);
          p.moved = true;
          clearTimeout(p.timer);
          dragTo(engine, size, e.clientX - p.dx, e.clientY - p.dy, p.vx, p.vy);
        }}
        onPointerUp={(e) => {
          if (!e.isPrimary) return;
          if (press.current && !press.current.moved) engine.poke();
          finish(true);
        }}
        onLostPointerCapture={() => finish()}
        onPointerCancel={() => finish()}
        onClick={(e) => {
          if (!e.detail) toggle();
        }}
      >
        <canvas />
        <svg aria-hidden="true" viewBox="0 0 80 30" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M18 25C-3 12 14 7 18 15C24 6 34 14 18 25ZM48 17C28 4 44 0 48 7C56 -2 63 9 48 17ZM66 27Q53 16 66 20Q78 14 66 27Z" />
        </svg>
        <svg
          aria-hidden="true"
          className="pet-sparks"
          viewBox="0 0 80 26"
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeWidth="2"
        >
          <path d="M18 21l-9-4m14-3L16 6M30 10l-2-7M62 21l9-4m-14-3l7-8M50 10l2-7" />
        </svg>
        <span className="pet-line" />
      </button>
      {talk && saveLines && (
        <PetTalk profile={profile} world={world} engine={engine} close={() => chat(false)} saveLines={saveLines} />
      )}
      {menu && (
        <div ref={popup} className="pet-menu" style={menu}>
          {(repo.put || desktopAction) && (
            <Button
              onClick={() => {
                show(undefined);
                if (desktopAction) desktopAction('talk');
                else chat(true);
              }}
            >
              Hablar y jugar
            </Button>
          )}
          <Button
            onClick={() => {
              engine.pet();
              show(undefined);
            }}
          >
            Acariciar
          </Button>
          <Button
            onClick={() => {
              engine.sleeping = !engine.sleeping;
              sleep?.(engine.sleeping);
              show(undefined);
            }}
          >
            {engine.sleeping ? 'Despertar' : 'Dormir'}
          </Button>
          <Button
            onClick={() => {
              engine.jump();
              show(undefined);
            }}
          >
            Saltar
          </Button>
          {(['wander', 'perch', 'stationary'] as const).map((mode, i) => (
            <Button
              key={mode}
              aria-pressed={engine.mode === mode}
              onClick={() => {
                changeMode(mode);
                show(undefined);
              }}
            >
              {['Caminar libre', 'Posarse', 'Quieto'][i]}
            </Button>
          ))}
          {resize && (
            <div className="flex justify-around">
              {(['sm', 'md', 'lg'] as const).map((size, i) => (
                <Button
                  key={size}
                  aria-pressed={size === profile.scale}
                  onClick={() => {
                    resize(size);
                    show(undefined);
                  }}
                >
                  {['Chico', 'Medio', 'Grande'][i]}
                </Button>
              ))}
            </div>
          )}
          {desktopAction && (
            <>
              <Button
                onClick={() => {
                  show(undefined);
                  desktopAction('quick');
                }}
              >
                Entrada rápida
              </Button>
              <Button
                onClick={() => {
                  show(undefined);
                  desktopAction('open');
                }}
              >
                Abrir LaifOS
              </Button>
            </>
          )}
          <Button
            onClick={() => {
              show(undefined);
              open();
            }}
          >
            Editar en Estudio
          </Button>
          <Button onClick={hide}>Ocultar hoy</Button>
        </div>
      )}
    </>
  );
}
