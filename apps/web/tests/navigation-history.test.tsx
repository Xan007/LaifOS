import { describe, expect, it, vi } from 'vitest';
import {
  createNavigationController,
  isLaifosNavState,
  shouldBypassNavigationHistory,
  type NavigationWindowLike,
} from '../src/lib/navigation-controller';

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

const flushMicrotasks = () => new Promise<void>((resolve) => queueMicrotask(() => resolve()));

describe('navigation-history', () => {
  it('closes nested layers from top to bottom on popstate without changing view', () => {
    const browser = createMockBrowser('/');
    const controller = createNavigationController(browser.win);
    const viewRestore = vi.fn();
    controller.start();
    controller.setViewListener(viewRestore);

    controller.pushView('journal');

    const closeModal = vi.fn();
    const closeSubPanel = vi.fn();
    const modal = controller.registerLayer('ai-opinion', closeModal);
    const subPanel = controller.registerLayer('ai-subpanel', closeSubPanel);

    expect(browser.win.location.pathname).toBe('/');
    expect(browser.entries).toHaveLength(4); // root, journal, modal, subpanel

    // First Back closes ONLY the sub-panel.
    browser.back();
    expect(closeSubPanel).toHaveBeenCalledTimes(1);
    expect(closeModal).not.toHaveBeenCalled();
    expect(viewRestore).not.toHaveBeenCalled();
    subPanel.dismiss(); // React cleanup after state update must NOT pop again.

    // Second Back closes ONLY the modal.
    browser.back();
    expect(closeModal).toHaveBeenCalledTimes(1);
    expect(viewRestore).not.toHaveBeenCalled();
    modal.dismiss();

    // User is still on 'journal'. Third Back returns to root ('today' => null).
    browser.back();
    expect(viewRestore).toHaveBeenCalledTimes(1);
    expect(viewRestore).toHaveBeenCalledWith(null);
    controller.stop();
  });

  it('cleans up history entry when a modal is closed manually without double-close or ghost entries', async () => {
    const browser = createMockBrowser('/');
    const controller = createNavigationController(browser.win);
    const viewRestore = vi.fn();
    controller.start();
    controller.setViewListener(viewRestore);

    controller.pushView('plans');
    const closeDrawer = vi.fn();
    const drawer = controller.registerLayer('quick-assistant', closeDrawer);

    expect(browser.getCursor()).toBe(2);

    // User closes drawer via X button.
    drawer.dismiss();
    await flushMicrotasks();

    expect(closeDrawer).not.toHaveBeenCalled();
    expect(browser.getCursor()).toBe(1); // Returned to 'plans' cleanly.

    // Next Back goes directly to root on the very first press.
    browser.back();
    expect(viewRestore).toHaveBeenCalledTimes(1);
    expect(viewRestore).toHaveBeenCalledWith(null);
    controller.stop();
  });

  it('replaces the dismissed drawer slot when navigating to a new view in the same tick', async () => {
    const browser = createMockBrowser('/');
    const controller = createNavigationController(browser.win);
    const viewRestore = vi.fn();
    controller.start();
    controller.setViewListener(viewRestore);

    controller.pushView('plans');
    const drawer = controller.registerLayer('quick-assistant', vi.fn());

    // Simulate clicking "Abrir chat completo" inside QuickAssistantDrawer.
    drawer.dismiss();
    controller.pushView('chat');
    await flushMicrotasks();

    // Back from 'chat' should go straight to 'plans' (no ghost drawer entry).
    browser.back();
    expect(viewRestore).toHaveBeenCalledWith('plans');
    controller.stop();
  });

  it('traverses Hoy -> Diario -> Mapa -> Ajustes -> EntityStudio back in exact reverse order', () => {
    const browser = createMockBrowser('/');
    const controller = createNavigationController(browser.win);
    const visited: (string | null)[] = [];
    controller.start();
    controller.setViewListener((viewId) => visited.push(viewId));

    controller.pushView('journal');
    controller.pushView('journal:map');
    controller.pushView('settings');
    const closeStudio = vi.fn();
    controller.registerLayer('entity-studio', closeStudio);

    // Duplicate consecutive view pushes are ignored.
    controller.pushView('settings');
    expect(browser.win.location.pathname).toBe('/');

    // Step back from EntityStudio -> Ajustes
    browser.back();
    expect(closeStudio).toHaveBeenCalledTimes(1);

    // Step back: Ajustes -> Mapa -> Diario -> Hoy
    browser.back();
    browser.back();
    browser.back();
    expect(visited).toEqual(['journal:map', 'journal', null]);
    controller.stop();
  });

  it('clears the stack on resetOnLock and refuses to restore stale vault entries on popstate', () => {
    const browser = createMockBrowser('/');
    const controller = createNavigationController(browser.win);
    const viewRestore = vi.fn();
    controller.start();
    controller.setViewListener(viewRestore);

    controller.pushView('journal');
    controller.pushView('settings');
    const oldSettingsIndex = browser.getCursor();
    const oldJournalIndex = oldSettingsIndex - 1;

    controller.resetOnLock();
    const currentState = browser.win.history.state;
    expect(isLaifosNavState(currentState)).toBe(true);
    expect(isLaifosNavState(currentState) && currentState.id).toBe('locked');

    // Re-attach listener to simulate a new unlocked view/lock screen listener.
    const postLockRestore = vi.fn();
    controller.setViewListener(postLockRestore);

    // Attempt to jump back to stale pre-lock 'journal' entry.
    browser.goTo(oldJournalIndex);
    expect(viewRestore).not.toHaveBeenCalled();
    expect(postLockRestore).not.toHaveBeenCalled();
    const sanitized = browser.win.history.state;
    expect(isLaifosNavState(sanitized) && sanitized.id).toBe('locked');
    controller.stop();
  });

  it('bypasses OAuth callbacks, ?connect=1, and /dev/ui without touching history', () => {
    expect(shouldBypassNavigationHistory({ pathname: '/dev/ui', search: '' })).toBe(true);
    expect(shouldBypassNavigationHistory({ pathname: '/', search: '?code=abc&state=xyz' })).toBe(true);
    expect(shouldBypassNavigationHistory({ pathname: '/', search: '?error=access_denied' })).toBe(true);
    expect(shouldBypassNavigationHistory({ pathname: '/', search: '?connect=1' })).toBe(true);
    expect(shouldBypassNavigationHistory({ pathname: '/', search: '' })).toBe(false);

    const oauthBrowser = createMockBrowser('/?code=abc&state=xyz');
    const oauthController = createNavigationController(oauthBrowser.win);
    oauthController.start();
    oauthController.pushView('journal');
    oauthController.registerLayer('modal', vi.fn());
    expect(oauthController.isBypassed).toBe(true);
    expect(oauthBrowser.entries).toHaveLength(1);
    expect(oauthBrowser.win.history.state).toBeNull();
    expect(oauthBrowser.win.location.search).toBe('?code=abc&state=xyz');
    oauthController.stop();

    const devBrowser = createMockBrowser('/dev/ui');
    const devController = createNavigationController(devBrowser.win);
    devController.start();
    devController.pushView('plans');
    expect(devController.isBypassed).toBe(true);
    expect(devBrowser.entries).toHaveLength(1);
    expect(devBrowser.win.location.pathname).toBe('/dev/ui');
    devController.stop();
  });

  it('handles React StrictMode double-mount cleanly without issuing a stray pop', async () => {
    const browser = createMockBrowser('/');
    const controller = createNavigationController(browser.win);
    controller.start();

    controller.pushView('journal');
    const close = vi.fn();
    const first = controller.registerLayer('modal:test', close);
    first.dismiss();
    const second = controller.registerLayer('modal:test', close);
    await flushMicrotasks();

    expect(browser.entries).toHaveLength(3); // root, journal, modal:test (no duplicate!)
    expect(browser.getCursor()).toBe(2);

    browser.back();
    expect(close).toHaveBeenCalledTimes(1);
    second.dismiss();
    controller.stop();
  });
});

it('uses only the native back stack, one layer per gesture and nothing after lock',()=>{
 const browser=createMockBrowser('/');
 const nav=createNavigationController(browser.win,{nativeBackMode:true});
 nav.start();
 const view=vi.fn();
 nav.setViewListener(view);
 nav.pushView('journal');
 nav.pushView('journal:map');
 const close=vi.fn();
 nav.registerLayer('emotion',()=>close('emotion'));
 nav.registerLayer('assistant',()=>close('assistant'));
 expect(browser.entries).toHaveLength(1);
 expect(nav.handleBack()).toBe(true);
 expect(close.mock.calls).toEqual([['assistant']]);
 nav.handleBack();
 expect(close.mock.calls).toEqual([['assistant'],['emotion']]);
 nav.handleBack();
 expect(view).toHaveBeenLastCalledWith('journal');
 nav.handleBack();
 expect(view).toHaveBeenLastCalledWith(null);
 expect(nav.handleBack()).toBe(false);
 nav.pushView('plans:pending');
 nav.registerLayer('studio',close);
 nav.resetOnLock();
 expect(nav.handleBack()).toBe(false);
 expect(browser.win.history.state).toBeNull();
 nav.stop();
});
