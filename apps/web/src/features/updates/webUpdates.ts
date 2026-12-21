// Keep the active document until its user accepts the waiting service worker.
const pending = 'web';
let registration: Promise<ServiceWorkerRegistration> | undefined;
let replaced = false;

function register() {
  if (!registration) {
    registration = navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
      .catch(error => { registration = undefined; throw error; });
  }
  return registration;
}

function waitForWorker(worker: ServiceWorker, target: ServiceWorkerState) {
  return new Promise<void>((resolve, reject) => {
    const finish = () => {
      clearTimeout(timer);
      worker.removeEventListener('statechange', changed);
      if (worker.state === target || worker.state === 'activated') resolve();
      else reject(Error('update_failed'));
    };
    function changed() {
      if ([target, 'activated', 'redundant'].includes(worker.state)) finish();
    }
    const timer = setTimeout(finish, 30000);
    worker.addEventListener('statechange', changed);
    changed();
  });
}

export function watchWebUpdates(ready: () => void) {
  let live = true;
  let current: ServiceWorkerRegistration | undefined;
  let controlled = Boolean(navigator.serviceWorker.controller);
  function changed() {
    if (controlled) {
      replaced = true;
      ready();
    }
    controlled = true;
  }
  function found() {
    const worker = current?.installing;
    if (!worker || !current?.active) return;
    void waitForWorker(worker, 'installed').then(() => { if (live) ready(); }).catch(() => undefined);
  }
  navigator.serviceWorker.addEventListener('controllerchange', changed);
  void register().then(reg => {
    if (!live) return;
    current = reg;
    reg.addEventListener('updatefound', found);
    if (reg.waiting && reg.active) ready();
    found();
  }).catch(() => undefined);
  return () => {
    live = false;
    current?.removeEventListener('updatefound', found);
    navigator.serviceWorker.removeEventListener('controllerchange', changed);
  };
}

export const webUpdates = {
  async check() {
    const reg = await register();
    if (replaced || (reg.waiting && reg.active)) return pending;
    await reg.update();
    if (reg.installing && reg.active) await waitForWorker(reg.installing, 'installed');
    return replaced || (reg.waiting && reg.active) ? pending : null;
  },
  async install() {
    const reg = await register();
    if (reg.waiting) {
      const worker = reg.waiting;
      const active = waitForWorker(worker, 'activated');
      worker.postMessage({ type: 'SKIP_WAITING' });
      await active;
    } else if (!replaced) throw Error('missing_worker');
    location.reload();
  },
};
