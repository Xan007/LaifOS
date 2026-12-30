import { sampleVelocity } from './gestureVelocity';
import { PetTalk } from './PetTalk';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { RuntimeEngine, type PetWorld, sizes, type EntityProfile } from '@laifos/entities';
import { SPRING_TACTILE, timing } from '../../lib/motion';
import { PetMenu } from './PetMenu';
import { useLayoutEffect } from 'react';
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
  askGuide,
}: {
  repo: Pick<DrawingStore, 'getBlob' | 'signal' | 'put'>;
  resize?: (size: EntityProfile['scale']) => void;
  sleep?: (value: boolean) => void;
  desktopAction?: (action: 'talk' | 'quick' | 'open') => void;
  askGuide?: () => void;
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
  const reduced = useReducedMotion();
  const [menu, show] = useState<{ left: number; top: number; above?: boolean }>();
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
    show({ left: r.left, top: r.top });
  }
  useLayoutEffect(() => {
    if (!menu || !popup.current) return;
    const node = popup.current;
    function place() {
      const r = ref.current!.getBoundingClientRect();
      const w = node.offsetWidth,
        h = node.offsetHeight;
      node.style.left = Math.max(6, Math.min(innerWidth - w - 6, r.left + (r.width - w) / 2)) + 'px';
      const above = r.top >= h + 12;
      node.style.top =
        Math.max(6, Math.min(innerHeight - h - 6, above ? r.top - h - 6 : r.bottom + 6)) + 'px';
      node.style.transformOrigin = above ? 'bottom center' : 'top center';
    }
    place();
    const observer = new ResizeObserver(place);
    observer.observe(node);
    window.addEventListener('resize', place);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', place);
    };
  }, [menu]);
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
          if (world.behavior.drag) dragTo(engine, size, e.clientX - p.dx, e.clientY - p.dy, p.vx, p.vy);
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
        <svg className="pet-dust" aria-hidden="true" viewBox="0 0 80 16" fill="none"
          stroke="currentColor" strokeLinecap="round" strokeWidth="2">
          <path d="M23 12Q15 5 10 9M16 5l-2-2M58 12q6-6 12-4M65 4l2-2" />
          <circle cx="6" cy="5" r="1.3" /><circle cx="74" cy="11" r="1" />
        </svg>
        <span className="pet-line" dir="auto" />
      </button>
      {talk && saveLines && (
        <PetTalk
          profile={profile}
          world={world}
          engine={engine}
          close={() => chat(false)}
          saveLines={saveLines}
        />
      )}
      <AnimatePresence>
        {menu && (
          <motion.div
            key="pet-menu"
            ref={popup}
            className="pet-menu"
            style={menu}
            initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.95, transition: timing.leave }}
            transition={SPRING_TACTILE}
          >
            <PetMenu
              {...{ profile, engine, hide, open, resize, changeMode, sleep, askGuide }}
              desktop={desktopAction}
              close={() => show(undefined)}
              talk={() => (desktopAction ? desktopAction('talk') : chat(true))}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
