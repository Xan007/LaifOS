import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import type { PlacedLeaf, TreeSkeleton } from './treeGeometry';
import { createTreePhysics, type TreePhysicsEngine } from './treePhysics';

function clientToSvg(svg: SVGSVGElement, clientX: number, clientY: number): { x: number; y: number } | null {
  const ctm = typeof svg.getScreenCTM === 'function' ? svg.getScreenCTM() : null;
  if (ctm) {
    const inv = ctm.inverse();
    return { x: inv.a * clientX + inv.c * clientY + inv.e, y: inv.b * clientX + inv.d * clientY + inv.f };
  }
  const rect = svg.getBoundingClientRect();
  const vb = svg.viewBox.baseVal;
  if (!rect.width || !rect.height || !vb.width || !vb.height) return null;
  const scale = Math.min(rect.width / vb.width, rect.height / vb.height);
  const ox = rect.left + (rect.width - vb.width * scale) / 2;
  const oy = rect.top + (rect.height - vb.height * scale) / 2;
  return { x: vb.x + (clientX - ox) / scale, y: vb.y + (clientY - oy) / scale };
}

interface Options {
  svgRef: RefObject<SVGSVGElement | null>;
  skeleton: TreeSkeleton;
  foliage: readonly PlacedLeaf[];
  flexTrigger: { branchId: string; dir: 1 | -1; token: number } | null;
  reduce: boolean;
  paused: boolean;
  disabled: boolean;
}

/**
 * Drives the articulated Living Tree directly on SVG <g> DOM refs via requestAnimationFrame.
 * Guarantees 0 React re-renders per frame and automatic loop sleep at rest.
 */
export function useTreePointerPhysics({
  svgRef,
  skeleton,
  foliage,
  flexTrigger,
  reduce,
  paused,
  disabled,
}: Options) {
  const branchElsRef = useRef(new Map<string, SVGGElement>());
  const leafElsRef = useRef(new Map<string, SVGGElement>());
  const physicsRef = useRef<TreePhysicsEngine | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number>(0);
  const lastPetal = useRef(0);
  const lastPtrRef = useRef<{ x: number; y: number; t: number } | null>(null);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || reduce || paused) return;
    const hosts = skeleton.branches.flatMap(branch => {
      const element = branchElsRef.current.get(branch.id)?.querySelector<SVGGElement>(':scope > .tree-sway');
      if (!element) return [];
      element.style.animation = 'none';
      const phase = branch.tipX * .053 + branch.swayDelay;
      return [{ element, phase, branch }];
    });
    let frame = 0;
    let visible = false;
    function breeze(now: number) {
      const season = svg?.closest('[data-vitality]')?.getAttribute('data-vitality');
      const intensity = season === 'dormant' ? .16 : season === 'autumn' ? .63 : 1;
      for (const { element, phase, branch } of hosts) {
        const angle = intensity * branch.swayDeg * Math.sin(now * .00628 / branch.swayDuration + phase);
        element.setAttribute('transform', 'rotate(' + angle.toFixed(3) + ')');
      }
      frame = requestAnimationFrame(breeze);
    }
    function resume() {
      cancelAnimationFrame(frame);
      if (visible && !document.hidden) frame = requestAnimationFrame(breeze);
    }
    const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
      visible = entries[0].isIntersecting;
      resume();
    });
    observer?.observe(svg);
    document.addEventListener('visibilitychange', resume);
    return () => {
      observer?.disconnect();
      document.removeEventListener('visibilitychange', resume);
      cancelAnimationFrame(frame);
      for (const { element } of hosts) {
        element.removeAttribute('transform');
        element.style.removeProperty('animation');
      }
    };
  }, [svgRef, skeleton, paused, reduce]);

  const registerBranch = useCallback((id: string, el: SVGGElement | null) => {
    if (el) branchElsRef.current.set(id, el);
    else branchElsRef.current.delete(id);
  }, []);

  const registerLeaf = useCallback((date: string, el: SVGGElement | null) => {
    if (el) leafElsRef.current.set(date, el);
    else leafElsRef.current.delete(date);
  }, []);

  const flushTransforms = useCallback((engine: TreePhysicsEngine) => {
    for (const node of engine.branches) {
      const el = branchElsRef.current.get(node.id);
      if (!el) continue;
      if (Math.abs(node.angle) < 0.01) {
        if (el.hasAttribute('transform')) el.removeAttribute('transform');
      } else {
        el.setAttribute('transform', `rotate(${node.angle.toFixed(2)} ${node.pivotX} ${node.pivotY})`);
      }
    }
    for (const leaf of engine.leaves) {
      const el = leafElsRef.current.get(leaf.date);
      if (!el) continue;
      if (Math.abs(leaf.angle) < 0.01) {
        if (el.hasAttribute('transform')) el.removeAttribute('transform');
      } else {
        el.setAttribute('transform', `rotate(${leaf.angle.toFixed(2)} ${leaf.x} ${leaf.y})`);
      }
    }
  }, []);

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const startLoop = useCallback(() => {
    if (reduce || paused || rafRef.current !== null) return;
    lastFrameRef.current = performance.now();
    const tick = (now: number) => {
      const engine = physicsRef.current;
      if (!engine || !engine.isAwake()) {
        rafRef.current = null;
        return;
      }
      const dt = (now - lastFrameRef.current) / 1000;
      lastFrameRef.current = now;
      if (engine.step(dt)) flushTransforms(engine);
      if (engine.isAwake()) rafRef.current = window.requestAnimationFrame(tick);
      else rafRef.current = null;
    };
    rafRef.current = window.requestAnimationFrame(tick);
  }, [flushTransforms, paused, reduce]);

  useEffect(() => {
    const engine = createTreePhysics(skeleton, foliage, { reducedMotion: reduce });
    physicsRef.current = engine;
    flushTransforms(engine);
    return () => stopLoop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skeleton]);

  useEffect(() => {
    physicsRef.current?.syncLeaves(foliage);
  }, [foliage]);

  useEffect(() => {
    const engine = physicsRef.current;
    if (!engine) return;
    engine.setReducedMotion(reduce);
    if (reduce || paused) {
      stopLoop();
      if (reduce) flushTransforms(engine);
    } else if (engine.isAwake()) {
      startLoop();
    }
  }, [flushTransforms, paused, reduce, startLoop, stopLoop]);

  useEffect(() => {
    if (!flexTrigger || reduce) return;
    const engine = physicsRef.current;
    if (engine && engine.applyBranchImpulse(flexTrigger.branchId, flexTrigger.dir * 54)) {
      startLoop();
    }
  }, [flexTrigger, reduce, startLoop]);

  const handlePointer = useCallback(
    (e: ReactPointerEvent<SVGSVGElement>, isTap = false) => {
      if (reduce || paused || disabled) return;
      const svg = svgRef.current;
      const engine = physicsRef.current;
      if (!svg || !engine) return;
      const pt = clientToSvg(svg, e.clientX, e.clientY);
      if (!pt) return;
      const now = performance.now();
      const prev = lastPtrRef.current;
      let vx = 0;
      let vy = 0;
      if (!isTap && prev && prev.x === pt.x && prev.y === pt.y) return;
      if (!isTap && prev) {
        const dt = Math.max(0.008, (now - prev.t) / 1000);
        vx = (pt.x - prev.x) / dt;
        vy = (pt.y - prev.y) / dt;
      }
      lastPtrRef.current = { x: pt.x, y: pt.y, t: now };
      if (engine.applyPointerMove(pt.x, pt.y, vx, vy)) {
        startLoop();
        const petal = svg.querySelector<SVGPathElement>('.tree-petal');
        if (petal && now - lastPetal.current > 2600 && pt.y < 188 && typeof petal.animate === 'function') {
          lastPetal.current = now;
          petal.parentElement?.setAttribute('transform', 'translate(' + pt.x + ' ' + pt.y + ')');
          petal.animate([
            { opacity: 0, transform: 'scale(.36)' },
            { opacity: .72, transform: 'translate(14px,14px) rotate(82deg) scale(.36)' },
            { opacity: .46, transform: 'translate(-9px,38px) rotate(165deg) scale(.34)' },
            { opacity: 0, transform: 'translate(18px,64px) rotate(300deg) scale(.32)' },
          ], { duration: 1900, easing: 'ease-out' });
        }
      }
    },
    [disabled, paused, reduce, startLoop, svgRef],
  );

  const clearPointer = useCallback(() => {
    lastPtrRef.current = null;
  }, []);

  return {
    registerBranch,
    registerLeaf,
    svgPointerHandlers: {
      onPointerMove: (e: ReactPointerEvent<SVGSVGElement>) => handlePointer(e, false),
      onPointerDown: (e: ReactPointerEvent<SVGSVGElement>) => handlePointer(e, true),
      onPointerLeave: clearPointer,
      onPointerUp: clearPointer,
      onPointerCancel: clearPointer,
    },
  };
}
