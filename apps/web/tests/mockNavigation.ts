import { type NavigationWindowLike } from '../src/lib/navigation-controller';

interface MockEntry {
  state: unknown;
  url: string;
}

function createMockBrowser(initialUrl = '/') {
  const parsed = new URL(initialUrl, 'https://laifos.local');
  const entries: MockEntry[] = [{ state: null, url: parsed.pathname + parsed.search }];
  let cursor = 0;
  const listeners = new Set<(event: PopStateEvent) => void>();

  const dispatchPop = (state: unknown) => {
    const event = { state } as PopStateEvent;
    for (const listener of listeners) listener(event);
  };

  const win: NavigationWindowLike = {
    location: {
      get pathname() {
        return new URL(entries[cursor].url, 'https://laifos.local').pathname;
      },
      get search() {
        return new URL(entries[cursor].url, 'https://laifos.local').search;
      },
    },
    history: {
      get state() {
        return entries[cursor].state;
      },
      pushState(data, _unused, url) {
        entries.splice(cursor + 1);
        const nextUrl = url ? String(url) : entries[cursor].url;
        entries.push({ state: data, url: nextUrl });
        cursor = entries.length - 1;
      },
      replaceState(data, _unused, url) {
        const nextUrl = url ? String(url) : entries[cursor].url;
        entries[cursor] = { state: data, url: nextUrl };
      },
      go(delta = 0) {
        const next = cursor + delta;
        if (next < 0 || next >= entries.length) return;
        cursor = next;
        dispatchPop(entries[cursor].state);
      },
    },
    addEventListener(_type, listener) {
      listeners.add(listener);
    },
    removeEventListener(_type, listener) {
      listeners.delete(listener);
    },
  };

  return {
    win,
    entries,
    getCursor: () => cursor,
    back() {
      if (cursor === 0) return false;
      cursor -= 1;
      dispatchPop(entries[cursor].state);
      return true;
    },
    goTo(index: number) {
      cursor = index;
      dispatchPop(entries[cursor].state);
    },
  };
}


export { createMockBrowser };
