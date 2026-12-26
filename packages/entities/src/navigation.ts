import type { Bounds, Platform } from './physics.ts';
import { solveJump, type TrajectoryPoint } from './trajectory.ts';

export type MovementAction = 'walk' | 'jump' | 'drop' | 'climb';

export type NavigationStep = {
  from: number;
  to: number;
  action: MovementAction;
  launchX: number;
  landingX: number;
  velocityX: number;
  velocityY: number;
  duration: number;
  cost: number;
  points?: TrajectoryPoint[];
};

export type NavigationPlan = {
  targetId: number;
  steps: NavigationStep[];
  reachableIds: number[];
};

export const FLOOR_ID = 0;

function floorNode(b: Bounds): Platform {
  return {
    id: FLOOR_ID,
    left: 0,
    right: b.width,
    top: b.height - b.dock,
    bottom: b.height - b.dock,
    kind: 'taskbar',
    axis: 'x',
    role: 'floor',
    confidence: 1,
  };
}

function walkableSurfaces(b: Bounds, size: number): Platform[] {
  const floor = floorNode(b);
  const items = (b.platforms ?? []).filter(
    (p) => p.axis !== 'y' && p.top >= b.top + size && p.top < b.height - b.dock && p.right - p.left >= 16 &&
      p.right >= size / 2 && p.left <= b.width - size / 2,
  );
  return [...items, floor].sort((a, b) => a.top - b.top);
}

function buildNeighbors(
  from: Platform,
  fromX: number,
  all: readonly Platform[],
  b: Bounds,
  size: number,
  recentIds: readonly number[],
  bestCost: Map<number, number>,
  baseCost: number,
): NavigationStep[] {
  const steps: NavigationStep[] = [];
  for (const to of all) {
    if (to.id === from.id) continue;
    const margin = Math.min(size * 0.32, (to.right - to.left) / 2);
    // Pick a launch point on `from` closest to `to` to minimize horizontal gap.
    const idealTargetX = Math.max(to.left + margin, Math.min(to.right - margin, fromX));
    // The body center cannot walk into the outer half-sprite at either screen edge.
    const inset = Math.min(size * 0.25, (from.right - from.left) / 2);
    const launchX = Math.max(size / 2, Math.min(b.width - size / 2,
      Math.max(from.left + inset, Math.min(from.right - inset, idealTargetX))));
    if (launchX < from.left || launchX > from.right) continue;
    const targetX = Math.max(to.left + margin, Math.min(to.right - margin, launchX));
    const walkDist = Math.abs(launchX - fromX);
    const rise = from.top - to.top;
    const repeat = recentIds.includes(to.id) ? 180 : 0;

    const cost = walkDist * 0.4 + Math.hypot(targetX - launchX, rise) + repeat;
    if ((bestCost.get(to.id) ?? Infinity) <= baseCost + cost) continue;
    const sol = solveJump(launchX, from.top, to, targetX, b, size, all, true);
    if (sol) {
      const action: MovementAction = rise < -24 ? 'drop' : 'jump';

      steps.push({
        from: from.id,
        to: to.id,
        action,
        launchX,
        landingX: sol.landingX,
        velocityX: sol.vx,
        velocityY: sol.vy,
        duration: sol.duration,
        cost,
        points: sol.points,
      });
    }
  }
  return steps;
}

/**
 * Bounded Dijkstra planner over horizontal walkable surfaces using `solveJump` for edge validation.
 */
export function planRoute(
  fromSurfaceId: number,
  fromCenterX: number,
  targetSurfaceId: number | null,
  bounds: Bounds,
  size: number,
  recentIds: readonly number[] = [],
  maxHops = 6,
): NavigationPlan | null {
  const nodes = walkableSurfaces(bounds, size);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const startNode = byId.get(fromSurfaceId) ?? byId.get(FLOOR_ID);
  if (!startNode) return null;

  type State = {
    id: number;
    x: number;
    cost: number;
    hops: number;
    path: NavigationStep[];
  };

  const bestCost = new Map<number, number>([[startNode.id, 0]]);
  const queue: State[] = [{ id: startNode.id, x: fromCenterX, cost: 0, hops: 0, path: [] }];
  const reachable = new Set<number>([startNode.id]);
  let bestPlan: State | null = null;
  let expansions = 0;
  const rank = (id: number) => (recentIds.includes(id) ? bounds.height : 0) + (byId.get(id)?.top ?? bounds.height);

  const automatic = targetSurfaceId === null;
  while (queue.length > 0 && expansions < (automatic ? 12 : 96)) {
    queue.sort((a, b) => automatic ? rank(a.id) - rank(b.id) || a.cost - b.cost : a.cost - b.cost);
    const cur = queue.shift()!;
    if (cur.cost > (bestCost.get(cur.id) ?? Infinity)) continue;
    expansions++;
    if (targetSurfaceId === null && cur.hops && cur.id !== FLOOR_ID &&
        (!bestPlan || rank(cur.id) < rank(bestPlan.id))) bestPlan = cur;

    if (targetSurfaceId !== null && cur.id === targetSurfaceId) {
      bestPlan = cur;
      break;
    }
    if (automatic && bestPlan && rank(bestPlan.id) <= nodes[0].top) break;
    if (cur.hops >= maxHops) continue;

    const node = byId.get(cur.id);
    if (!node) continue;

    for (const edge of buildNeighbors(node, cur.x, nodes, bounds, size, recentIds, bestCost, cur.cost)) {
      const nextCost = cur.cost + edge.cost;
      const prevBest = bestCost.get(edge.to);
      if (prevBest === undefined || nextCost < prevBest) {
        bestCost.set(edge.to, nextCost);
        reachable.add(edge.to);
        queue.push({
          id: edge.to,
          x: edge.landingX,
          cost: nextCost,
          hops: cur.hops + 1,
          path: [...cur.path, edge],
        });
      }
    }
  }

  if (bestPlan && bestPlan.path.length) {
    return {
      targetId: bestPlan.id,
      steps: bestPlan.path,
      reachableIds: [...reachable],
    };
  }

  return null;
}

/**
 * Pick an interesting reachable destination across the desktop (preferring unvisited / elevated ledges).
 */
export function chooseDestination(
  fromSurfaceId: number,
  fromCenterX: number,
  bounds: Bounds,
  size: number,
  recentIds: readonly number[] = [],
): NavigationPlan | null {
  // A single traversal considers reachable shelves even when the highest six are isolated.
  return planRoute(fromSurfaceId, fromCenterX, null, bounds, size, recentIds);
}
