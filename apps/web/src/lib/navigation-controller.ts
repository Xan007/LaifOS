import {
  isLaifosNavState,
  mergeNavState as mergeState,
  scheduleMicrotask,
  shouldBypassNavigationHistory,
  stripNavState,
  type InternalLayer,
  type LaifosNavState,
  type LayerRegistration,
  type NavEntryKind,
  type NavigationController,
  type NavigationControllerOptions,
  type NavigationWindowLike,
  type ViewRestoreListener,
} from './navigation-state';

export * from './navigation-state';

export function createNavigationController(
  win: NavigationWindowLike,
  options?: NavigationControllerOptions,
): NavigationController {
  const nativeBackMode = Boolean(options?.nativeBackMode);
  const bypassed = !options?.labLayers && !nativeBackMode && shouldBypassNavigationHistory(win.location);
  let gen = 1;
  let seq = 0;
  let stamped = false;
  let started = false;
  let pendingBack = 0;
  let pendingBackLayerId: string | null = null;
  let pendingBackSeq: number | null = null;
  let ignorePopCount = 0;
  let flushScheduled = false;
  let viewListener: ViewRestoreListener | null = null;
  const stack: { seq: number; kind: NavEntryKind; id: string }[] = [{ seq: 0, kind: 'root', id: 'root' }];
  const layers = new Map<number, InternalLayer>();

  const activeBypass = () => bypassed || (!options?.labLayers && win.location.pathname.startsWith('/dev/ui'));

  function ensureRootStamped(): void {
    if (stamped || nativeBackMode) return;
    stamped = true;
    const rootState: LaifosNavState = { __laifosNav: true, gen, seq: 0, kind: 'root', id: 'root' };
    win.history.replaceState(mergeState(win.history.state, rootState), '');
  }

  function currentTopViewId(): string | null {
    for (let i = stack.length - 1; i >= 0; i--) {
      const entry = stack[i];
      if (entry.kind === 'view') return entry.id;
      if (entry.kind === 'root') return null;
    }
    return null;
  }

  function scheduleFlush(): void {
    if (flushScheduled) return;
    flushScheduled = true;
    scheduleMicrotask(() => {
      flushScheduled = false;
      if (pendingBack <= 0) return;
      const delta = pendingBack;
      pendingBack = 0;
      pendingBackLayerId = null;
      pendingBackSeq = null;
      if (activeBypass()) return;
      ignorePopCount += 1;
      win.history.go(-delta);
    });
  }

  function pushOrReuse(kind: 'view' | 'layer', id: string): number {
    if (nativeBackMode) {
      stack.push({ seq: ++seq, kind, id });
      return seq;
    }
    ensureRootStamped();
    const state: LaifosNavState = { __laifosNav: true, gen, seq: 0, kind, id };
    if (pendingBack > 0) {
      const targetSeq = pendingBackSeq ?? seq + 1;
      pendingBack -= 1;
      pendingBackLayerId = null;
      pendingBackSeq = null;
      seq = Math.max(seq, targetSeq);
      state.seq = seq;
      if (pendingBack > 0) scheduleFlush();
      win.history.replaceState(mergeState(win.history.state, state), '');
      stack.push({ seq, kind, id });
      return seq;
    }
    seq += 1;
    state.seq = seq;
    win.history.pushState(mergeState(win.history.state, state), '');
    stack.push({ seq, kind, id });
    return seq;
  }

  function onPopState(event: PopStateEvent): void {
    if (activeBypass()) return;
    if (ignorePopCount > 0) {
      ignorePopCount -= 1;
      return;
    }
    const raw = event.state;
    if (isLaifosNavState(raw) && raw.gen !== gen) {
      win.history.replaceState(
        mergeState(stripNavState(raw), { __laifosNav: true, gen, seq: 0, kind: 'root', id: 'locked' }),
        '',
      );
      return;
    }
    const targetSeq = isLaifosNavState(raw) ? raw.seq : 0;
    const prevTop = stack[stack.length - 1];
    if (!prevTop) return;
    if (targetSeq > prevTop.seq) {
      if (isLaifosNavState(raw) && raw.kind === 'view') {
        seq = raw.seq;
        stack.push({ seq: raw.seq, kind: raw.kind, id: raw.id });
        viewListener?.(raw.id);
      }
      return;
    }
    if (targetSeq === prevTop.seq) return;

    const poppedEntries: { seq: number; kind: NavEntryKind; id: string }[] = [];
    while (stack.length > 1 && stack[stack.length - 1].seq > targetSeq) {
      poppedEntries.push(stack.pop()!);
    }
    seq = stack[stack.length - 1].seq;

    const topPopped = poppedEntries[0];
    if (topPopped && topPopped.kind === 'layer') {
      const layer = layers.get(topPopped.seq);
      if (layer && !layer.detached) {
        layer.popped = true;
        layers.delete(topPopped.seq);
        layer.onClose();
        return;
      }
    }
    let closedFallbackLayer = false;
    for (const entry of poppedEntries) {
      if (entry.kind !== 'layer') continue;
      const layer = layers.get(entry.seq);
      if (layer) {
        layer.popped = true;
        layers.delete(entry.seq);
        if (!closedFallbackLayer && !layer.detached) {
          closedFallbackLayer = true;
          layer.onClose();
        }
      }
    }
    if (closedFallbackLayer) return;
    viewListener?.(currentTopViewId());
  }

  function dismissLayer(entry: InternalLayer): void {
    if (entry.popped || entry.detached) return;
    entry.detached = true;
    layers.delete(entry.seq);
    const top = stack[stack.length - 1];
    if (top && top.kind === 'layer' && top.seq === entry.seq) {
      stack.pop();
      seq = stack[stack.length - 1]?.seq ?? 0;
      if (!nativeBackMode) {
        pendingBack += 1;
        pendingBackLayerId = entry.id;
        pendingBackSeq = entry.seq;
        scheduleFlush();
      }
    } else {
      const idx = stack.findIndex((item) => item.kind === 'layer' && item.seq === entry.seq);
      if (idx >= 0) stack.splice(idx, 1);
    }
  }

  return {
    get isBypassed() { return activeBypass(); },
    start() {
      if (nativeBackMode || started || activeBypass()) return;
      started = true;
      win.addEventListener('popstate', onPopState);
    },
    stop() {
      if (!started) return;
      started = false;
      win.removeEventListener('popstate', onPopState);
    },
    pushView(viewId: string) {
      if (activeBypass()) return;
      if (nativeBackMode) {
        const previous = stack.map((e) => (e.kind === 'view' ? e.id : '')).lastIndexOf(viewId);
        if (viewId === 'today' || previous > 0) {
          for (let i = stack.length - 1; i > Math.max(0, previous); i--) {
            if (stack[i].kind === 'view') stack.splice(i, 1);
          }
          return;
        }
        if (viewId.includes(':') && currentTopViewId() !== viewId.split(':')[0]) {
          pushOrReuse('view', viewId.split(':')[0]);
        }
      }
      if (currentTopViewId() === viewId) return;
      if (viewId === 'today' && stack.length === 1 && stack[0].kind === 'root') return;
      pushOrReuse('view', viewId);
    },
    replaceView(viewId: string) {
      if (activeBypass()) return;
      ensureRootStamped();
      const top = stack[stack.length - 1];
      if (top && top.kind === 'view') {
        top.id = viewId;
        if (nativeBackMode) return;
        win.history.replaceState(
          mergeState(win.history.state, { __laifosNav: true, gen, seq: top.seq, kind: 'view', id: viewId }),
          '',
        );
      } else {
        pushOrReuse('view', viewId);
      }
    },
    setViewListener(listener: ViewRestoreListener | null) {
      viewListener = listener;
    },
    registerLayer(id: string, onClose: () => void): LayerRegistration {
      if (activeBypass()) return { seq: -1, dismiss: () => {} };
      if (pendingBack > 0 && pendingBackLayerId === id && pendingBackSeq !== null) {
        const reusedSeq = pendingBackSeq;
        pendingBack -= 1;
        pendingBackLayerId = null;
        pendingBackSeq = null;
        const entry: InternalLayer = { seq: reusedSeq, id, onClose, popped: false, detached: false };
        layers.set(reusedSeq, entry);
        stack.push({ seq: reusedSeq, kind: 'layer', id });
        return { seq: reusedSeq, dismiss: () => dismissLayer(entry) };
      }
      const entrySeq = pushOrReuse('layer', id);
      const entry: InternalLayer = { seq: entrySeq, id, onClose, popped: false, detached: false };
      layers.set(entrySeq, entry);
      return { seq: entrySeq, dismiss: () => dismissLayer(entry) };
    },
    handleBack() {
      if (activeBypass()) return false;
      if (nativeBackMode) {
        for (let i = stack.length - 1; i > 0; i--) {
          const entry = stack[i];
          if (entry.kind !== 'layer') continue;
          const layer = layers.get(entry.seq);
          stack.splice(i, 1);
          layers.delete(entry.seq);
          if (layer && !layer.detached) {
            layer.popped = true;
            layer.onClose();
            return true;
          }
        }
      }
      while (stack.length > 1) {
        const top = stack.pop()!;
        seq = stack[stack.length - 1]?.seq ?? 0;
        if (top.kind === 'layer') {
          const layer = layers.get(top.seq);
          if (layer && !layer.detached) {
            layer.popped = true;
            layers.delete(top.seq);
            layer.onClose();
            return true;
          }
          layers.delete(top.seq);
          continue;
        }
        viewListener?.(currentTopViewId());
        return true;
      }
      return false;
    },
    resetOnLock() {
      gen += 1;
      seq = 0;
      stamped = true;
      pendingBack = 0;
      pendingBackLayerId = null;
      pendingBackSeq = null;
      ignorePopCount = 0;
      layers.clear();
      stack.length = 0;
      stack.push({ seq: 0, kind: 'root', id: 'locked' });
      viewListener = null;
      if (nativeBackMode || activeBypass()) return;
      win.history.replaceState(
        mergeState(stripNavState(win.history.state), { __laifosNav: true, gen, seq: 0, kind: 'root', id: 'locked' }),
        '',
      );
    },
    getSnapshot() {
      return { gen, seq, stack: stack.map((item) => ({ ...item })) };
    },
  };
}
