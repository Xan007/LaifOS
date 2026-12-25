import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useMotionValue } from 'motion/react';
import {
  playBranchMagnet,
  playLeafPickup,
  playLeafPlant,
  triggerHaptic,
} from '../../lib/sound-haptics';
import type { TreeSlot } from './tree-geometry';

export interface PlantingBurst {
  key: number;
  x: number;
  y: number;
  color: string;
}

export interface FlyingLeafState {
  key: number;
  fromX: number;
  fromY: number;
  target: TreeSlot;
  kind: 'full' | 'minimal';
}

interface UseLeafPlantingOptions {
  availableBuds: readonly TreeSlot[];
  reducedMotion: boolean;
  leafColor: (kind: 'full' | 'minimal') => string;
  onCommitPlant: (date: string, kind: 'full' | 'minimal', slotId: string) => void;
}

function svgPointToClient(svg: SVGSVGElement, x: number, y: number): { x: number; y: number } {
  const ctm = typeof svg.getScreenCTM === 'function' ? svg.getScreenCTM() : null;
  if (ctm) {
    return { x: ctm.a * x + ctm.c * y + ctm.e, y: ctm.b * x + ctm.d * y + ctm.f };
  }
  const rect = svg.getBoundingClientRect();
  const vb = svg.viewBox.baseVal;
  if (!vb.width || !vb.height) return { x: rect.left, y: rect.top };
  const scale = Math.min(rect.width / vb.width, rect.height / vb.height);
  const offsetX = rect.left + (rect.width - vb.width * scale) / 2;
  const offsetY = rect.top + (rect.height - vb.height * scale) / 2;
  return { x: offsetX + (x - vb.x) * scale, y: offsetY + (y - vb.y) * scale };
}

function clientPointToSvg(svg: SVGSVGElement, clientX: number, clientY: number): { x: number; y: number } {
  const ctm = typeof svg.getScreenCTM === 'function' ? svg.getScreenCTM() : null;
  if (ctm) {
    const inv = ctm.inverse();
    return { x: inv.a * clientX + inv.c * clientY + inv.e, y: inv.b * clientX + inv.d * clientY + inv.f };
  }
  const rect = svg.getBoundingClientRect();
  const vb = svg.viewBox.baseVal;
  if (!vb.width || !vb.height) return { x: 180, y: 220 };
  const scale = Math.min(rect.width / vb.width, rect.height / vb.height);
  const offsetX = rect.left + (rect.width - vb.width * scale) / 2;
  const offsetY = rect.top + (rect.height - vb.height * scale) / 2;
  return { x: vb.x + (clientX - offsetX) / scale, y: vb.y + (clientY - offsetY) / scale };
}

export function useLeafPlanting({
  availableBuds,
  reducedMotion,
  leafColor,
  onCommitPlant,
}: UseLeafPlantingOptions) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [planting, setPlanting] = useState<{ date: string; kind: 'full' | 'minimal' } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [magnetBudId, setMagnetBudId] = useState<string | null>(null);
  const [flying, setFlying] = useState<FlyingLeafState | null>(null);
  const [flexBranchId, setFlexBranchId] = useState<string | null>(null);
  const [burst, setBurst] = useState<PlantingBurst | null>(null);

  // GPU MotionValues in real viewport CSS pixels (1:1 with cursor, zero SVG offset).
  const dragX = useMotionValue(0);
  const dragY = useMotionValue(0);
  const dragRotate = useMotionValue(0);

  const pointerIdRef = useRef<number | null>(null);
  const lastXRef = useRef(0);
  const lastTimeRef = useRef(0);
  const magnetRef = useRef<string | null>(null);
  const timersRef = useRef<number[]>([]);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  useEffect(() => {
    return () => {
      for (const id of timersRef.current) window.clearTimeout(id);
      timersRef.current = [];
    };
  }, []);

  const findNearestScreenBud = useCallback(
    (px: number, py: number, thresholdPx: number): { bud: TreeSlot; cx: number; cy: number } | null => {
      const svg = svgRef.current;
      if (!svg) return null;
      let best: { bud: TreeSlot; cx: number; cy: number; dist: number } | null = null;
      for (const bud of availableBuds) {
        const pt = svgPointToClient(svg, bud.x, bud.y);
        const dist = Math.hypot(pt.x - px, pt.y - py);
        if (dist <= thresholdPx && (!best || dist < best.dist)) {
          best = { bud, cx: pt.x, cy: pt.y, dist };
        }
      }
      return best ? { bud: best.bud, cx: best.cx, cy: best.cy } : null;
    },
    [availableBuds],
  );

  const finalizePlant = useCallback(
    (date: string, kind: 'full' | 'minimal', slot: TreeSlot) => {
      onCommitPlant(date, kind, slot.id);
      playLeafPlant(kind);
      triggerHaptic('medium');
      if (!reducedMotion) {
        setFlexBranchId(slot.branchId);
        setBurst({ key: Date.now(), x: slot.x, y: slot.y, color: leafColor(kind) });
        schedule(() => setFlexBranchId((prev) => (prev === slot.branchId ? null : prev)), 560);
        schedule(() => setBurst(null), 620);
      }
      setPlanting(null);
      setFlying(null);
      setIsDragging(false);
      setMagnetBudId(null);
      magnetRef.current = null;
    },
    [leafColor, onCommitPlant, reducedMotion, schedule],
  );

  const launchToBud = useCallback(
    (slot: TreeSlot, fromClient?: { x: number; y: number }) => {
      if (!planting) return;
      const { date, kind } = planting;
      if (reducedMotion) {
        finalizePlant(date, kind, slot);
        return;
      }
      const svg = svgRef.current;
      const start =
        fromClient && svg
          ? clientPointToSvg(svg, fromClient.x, fromClient.y)
          : { x: 180, y: 238 };
      setIsDragging(false);
      setFlying({ key: Date.now(), fromX: start.x, fromY: start.y, target: slot, kind });
      schedule(() => finalizePlant(date, kind, slot), 240);
    },
    [finalizePlant, planting, reducedMotion, schedule],
  );

  const startPlanting = useCallback(
    (date: string, kind: 'full' | 'minimal') => {
      if (reducedMotion) {
        const first = availableBuds[0];
        if (first) finalizePlant(date, kind, first);
        return;
      }
      setPlanting({ date, kind });
      setIsDragging(false);
      setMagnetBudId(null);
      magnetRef.current = null;
      playLeafPickup();
      triggerHaptic('light');
    },
    [availableBuds, finalizePlant, reducedMotion],
  );

  const cancelPlanting = useCallback(() => {
    setPlanting(null);
    setIsDragging(false);
    setMagnetBudId(null);
    magnetRef.current = null;
    pointerIdRef.current = null;
  }, []);

  const plantQuick = useCallback(() => {
    const first = availableBuds[0];
    if (first) launchToBud(first);
  }, [availableBuds, launchToBud]);

  const onHandlePointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!planting || pointerIdRef.current !== null || !event.isPrimary) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      pointerIdRef.current = event.pointerId;
      const yOffset = event.pointerType === 'touch' ? -28 : 0;
      dragX.set(event.clientX);
      dragY.set(event.clientY + yOffset);
      dragRotate.set(0);
      lastXRef.current = event.clientX;
      lastTimeRef.current = performance.now();
      setIsDragging(true);
      playLeafPickup();
      triggerHaptic('light');
    },
    [dragRotate, dragX, dragY, planting],
  );

  const onHandlePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (pointerIdRef.current !== event.pointerId || !planting) return;
      const yOffset = event.pointerType === 'touch' ? -28 : 0;
      const px = event.clientX;
      const py = event.clientY + yOffset;
      const now = performance.now();
      const dt = Math.max(8, now - lastTimeRef.current);
      const vx = (event.clientX - lastXRef.current) / dt;
      lastXRef.current = event.clientX;
      lastTimeRef.current = now;
      const tilt = Math.max(-22, Math.min(22, vx * 16));

      const hit = findNearestScreenBud(px, py, 38);
      const nextMagnet = hit?.bud.id ?? null;
      if (nextMagnet && nextMagnet !== magnetRef.current) {
        playBranchMagnet();
        triggerHaptic('selection');
      }
      magnetRef.current = nextMagnet;
      setMagnetBudId(nextMagnet);

      if (hit) {
        dragX.set(px + (hit.cx - px) * 0.38);
        dragY.set(py + (hit.cy - py) * 0.38);
        dragRotate.set(tilt * 0.35);
      } else {
        dragX.set(px);
        dragY.set(py);
        dragRotate.set(tilt);
      }
    },
    [dragRotate, dragX, dragY, findNearestScreenBud, planting],
  );

  const onHandlePointerUp = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (pointerIdRef.current !== event.pointerId) return;
      pointerIdRef.current = null;
      const yOffset = event.pointerType === 'touch' ? -28 : 0;
      const px = event.clientX;
      const py = event.clientY + yOffset;
      const hit = findNearestScreenBud(px, py, 48);
      if (hit) {
        launchToBud(hit.bud, { x: px, y: py });
        return;
      }
      setIsDragging(false);
      setMagnetBudId(null);
      magnetRef.current = null;
    },
    [findNearestScreenBud, launchToBud],
  );

  return {
    svgRef,
    planting,
    isDragging,
    dragX,
    dragY,
    dragRotate,
    magnetBudId,
    flying,
    flexBranchId,
    burst,
    startPlanting,
    cancelPlanting,
    plantQuick,
    plantAtBud: (slot: TreeSlot) => launchToBud(slot),
    handleProps: {
      onPointerDown: onHandlePointerDown,
      onPointerMove: onHandlePointerMove,
      onPointerUp: onHandlePointerUp,
      onPointerCancel: onHandlePointerUp,
    },
  };
}
