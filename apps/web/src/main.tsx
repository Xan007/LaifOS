import { detectRuntime } from '@laifos/platform';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import { defaults, loadingMotion, timing } from './lib/motion';
import './index.css';
import { App } from './App';

document.documentElement.style.setProperty('--loading-delay', loadingMotion.delayMs + 'ms');
document.documentElement.style.setProperty('--loading-sweep', loadingMotion.sweepMs + 'ms');
const { duration, ease } = timing.quick;
document.documentElement.style.setProperty('--motion-quick', `${duration}s cubic-bezier(${ease.join(',')})`);

createRoot(document.getElementById('root')!).render(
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
