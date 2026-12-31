import { describe, expect, it, vi } from 'vitest';
import { createNavigationController, isLaifosNavState, shouldBypassNavigationHistory } from '../src/lib/navigation-controller';

import { createMockBrowser } from './mockNavigation';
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

it('skips a drawer unmounted after pushing a destination in either direction', () => {
  const browser = createMockBrowser('/');
  const nav = createNavigationController(browser.win);
  nav.start();
  const restore = vi.fn();
  nav.setViewListener(restore);
  nav.pushView('journal');
  const drawer = nav.registerLayer('menu', vi.fn());
  nav.pushView('plans');
  drawer.dismiss();
  browser.back();
  expect(browser.getCursor()).toBe(1);
  browser.win.history.go(1);
  expect(restore.mock.calls).toEqual([['journal'], ['plans']]);
});

it('closes every crossed layer before restoring the destination of a history jump', () => {
  const browser = createMockBrowser('/');
  const nav = createNavigationController(browser.win);
  nav.start();
  const log = vi.fn();
  nav.setViewListener(log);
  nav.pushView('journal');
  nav.registerLayer('outer', () => log('outer'));
  nav.registerLayer('inner', () => log('inner'));
  browser.goTo(0);
  expect(log.mock.calls).toEqual([['inner'], ['outer'], [null]]);
});

it('keeps the replacement when multiple panels close in the same commit', async () => {
  const browser = createMockBrowser('/');
  const nav = createNavigationController(browser.win);
  nav.start();
  nav.pushView('plans');
  const outer = nav.registerLayer('outer', vi.fn());
  const inner = nav.registerLayer('inner', vi.fn());
  inner.dismiss();
  outer.dismiss();
  nav.pushView('journal');
  await flushMicrotasks();
  expect(browser.getCursor()).toBe(3);
  browser.back();
  expect(browser.getCursor()).toBe(1);
  expect(nav.getSnapshot().stack.at(-1)?.id).toBe('plans');
});

it('returns to the parent once when switching native sibling views', () => {
  const nav = createNavigationController(createMockBrowser('/').win, { nativeBackMode: true });
  nav.pushView('plans:pending');
  nav.pushView('plans:shopping');
  nav.handleBack();
  expect(nav.getSnapshot().stack.map(item => item.id)).toEqual(['root', 'plans']);
  nav.handleBack();
  expect(nav.handleBack()).toBe(false);
});

it.each([false, true])('keeps the visible drawer above a late editor (native %s)', (nativeBackMode) => {
  const browser = createMockBrowser('/');
  const nav = createNavigationController(browser.win, { nativeBackMode });
  nav.start();
  const close = vi.fn();
  const drawer = nav.registerLayer('drawer', () => close('drawer'), 'drawer');
  nav.pushView('journal');
  nav.registerLayer('editor', () => close('editor'));
  const back = () => nativeBackMode ? nav.handleBack() : browser.back();
  back();
  expect(close.mock.calls).toEqual([['drawer']]);
  drawer.dismiss();
  back();
  expect(close.mock.calls).toEqual([['drawer'], ['editor']]);
  expect(nav.getSnapshot().stack.at(-1)?.id).toBe('journal');
});

it('reattaches a restored editor without discarding the browser forward destination', () => {
  const browser = createMockBrowser('/');
  const nav = createNavigationController(browser.win);
  nav.start();
  nav.pushView('journal');
  const editor = nav.registerLayer('editor', vi.fn(), 'page');
  nav.pushView('plans');
  editor.dismiss();
  const restore = vi.fn();
  nav.setViewListener(restore);
  browser.back();
  expect(restore).toHaveBeenLastCalledWith('journal');
  const restored = nav.registerLayer('editor', vi.fn(), 'page');
  expect(restored.seq).toBe(editor.seq);
  browser.win.history.go(1);
  expect(restore).toHaveBeenLastCalledWith('plans');
});
