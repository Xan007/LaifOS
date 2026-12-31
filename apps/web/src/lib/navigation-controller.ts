import {
  isLaifosNavState,
  mergeNavState as mergeState,
  scheduleMicrotask,
  shouldBypassNavigationHistory,
  stripNavState,
  type InternalLayer,
  type LayerBehavior,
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
  // Keep the physical cursor until React finishes closing or replacing layers.
  let pendingBackSeq: number | null = null;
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
      if (pendingBackSeq === null) return;
      const delta = pendingBackSeq - seq;
      pendingBackSeq = null;
      if (activeBypass() || delta <= 0) return;
      win.history.go(-delta);
    });
  }

  function pushOrReuse(kind: 'view' | 'layer', id: string): number {
    // Lazy sections can finish mounting under an open workspace drawer.
    // Preserve the drawer's registration and move its history slot to the top.
    const top = stack[stack.length - 1];
    const overlay = layers.get(top.seq);
    if (overlay?.behavior === 'drawer' && pendingBackSeq === null) {
      const slot = top.seq;
      layers.delete(slot);
      stack[stack.length - 1] = { seq: slot, kind, id };
      if (!nativeBackMode) {
        win.history.replaceState(mergeState(win.history.state, {
          __laifosNav: true, gen, seq: slot, kind, id,
        }), '');
      }
      overlay.seq = pushOrReuse('layer', overlay.id);
      layers.set(overlay.seq, overlay);
      return slot;
    }
    if (nativeBackMode) {
      stack.push({ seq: ++seq, kind, id });
      return seq;
    }
    ensureRootStamped();
    const state: LaifosNavState = { __laifosNav: true, gen, seq: 0, kind, id };
    if (pendingBackSeq !== null) {
      seq = pendingBackSeq;
      pendingBackSeq = null;
      state.seq = seq;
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
    // A drawer can unmount after its destination has already been pushed.
    // Skip its obsolete browser slot without reopening it or consuming a view.
    if (isLaifosNavState(raw) && raw.kind === 'layer' && !stack.some(entry => entry.seq === targetSeq)) {
      if (targetSeq > prevTop.seq) {
        win.history.go(1);
      } else {
        const previous = stack.findLast(entry => entry.seq < targetSeq);
        if (previous) win.history.go(previous.seq - targetSeq);
      }
      return;
    }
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

    // History menus and long back gestures can cross several layers at once.
    const callbacks: Array<() => void> = [];
    for (const entry of poppedEntries) {
      const layer = layers.get(entry.seq);
      if (!layer) continue;
      layers.delete(entry.seq);
      layer.popped = true;
      if (!layer.detached) callbacks.push(layer.onClose);
    }
    for (const close of callbacks) close();
    if (poppedEntries.some(entry => entry.kind === 'view')) viewListener?.(currentTopViewId());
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
        pendingBackSeq ??= entry.seq;
        scheduleFlush();
      }
    } else {
      const idx = stack.findIndex((item) => item.kind === 'layer' && item.seq === entry.seq);
      // A page such as the mobile editor remounts with its section. Retain
      // only its slot, never its callback, to avoid truncating Forward on return.
      if (!nativeBackMode && idx >= 0 && entry.behavior === 'page' &&
          stack.slice(idx + 1).some(item => item.kind === 'view')) return;
      if (idx >= 0) stack.splice(idx, 1);
    }
  }

  function pushView(viewId: string) {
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
        pushView(viewId.split(':')[0]);
      }
    }
    if (currentTopViewId() === viewId) return;
    if (viewId === 'today' && stack.length === 1 && stack[0].kind === 'root') return;
    pushOrReuse('view', viewId);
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
    pushView,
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
    registerLayer(id: string, onClose: () => void, behavior: LayerBehavior = 'overlay'): LayerRegistration {
      if (activeBypass()) return { seq: -1, dismiss: () => {} };
      const top = stack[stack.length - 1];
      const resume = behavior === 'page' && top.kind === 'layer' && top.id === id && !layers.has(top.seq);
      const entrySeq = resume ? top.seq : pushOrReuse('layer', id);
      const entry: InternalLayer = { seq: entrySeq, id, onClose, behavior, popped: false, detached: false };
      layers.set(entrySeq, entry);
      return { get seq() { return entry.seq; }, dismiss: () => dismissLayer(entry) };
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
      pendingBackSeq = null;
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
