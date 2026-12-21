import { detectRuntime } from '@laifos/platform';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import { defaults, loadingMotion, timing } from './lib/motion';
import './index.css';
import { androidReturn } from './features/sync/androidReturn';
import { App } from './App';

document.documentElement.style.setProperty('--loading-delay', loadingMotion.delayMs + 'ms');
document.documentElement.style.setProperty('--loading-sweep', loadingMotion.sweepMs + 'ms');
const { duration, ease } = timing.quick;
document.documentElement.style.setProperty('--motion-quick', `${duration}s cubic-bezier(${ease.join(',')})`);

const callback = detectRuntime() === 'web' && location.pathname === '/'
  ? androidReturn(new URLSearchParams(location.search)) : undefined;
const root = createRoot(document.getElementById('root')!);
if (callback) {
  history.replaceState(null, '', '/');
  root.render(
    <main className="grid min-h-dvh place-content-center gap-5 bg-[var(--bg-canvas)] px-6 text-center text-[var(--ink)]">
      <h1 className="text-xl font-semibold">Vuelve a LaifOS para terminar</h1>
      <a className="rounded-2xl bg-[var(--ink)] px-6 py-4 text-[var(--bg-canvas)]" href={callback}>Abrir LaifOS</a>
    </main>,
  );
  location.replace(callback);
} else root.render(
  <StrictMode>
    <MotionConfig reducedMotion="user" transition={defaults}>
      <App />
    </MotionConfig>
  </StrictMode>,
);

// Packaged WebViews must always load the assets shipped with the installed app.
if (import.meta.env.PROD && detectRuntime() === 'web' && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
}
