import { useState } from 'react';
import { PremiumAtmosphere } from '../../../components/layout/PremiumAtmosphere';
import { AccessShell } from './AccessShell';
import { WelcomeScreen } from './WelcomeScreen';
import { UnlockScreen } from './UnlockScreen';
export function AccessPreview() {
  const [dark, setDark] = useState(document.documentElement.classList.contains('dark'));
  const [mode, setMode] = useState('windows');
  const reset = () => setMode('windows');
  return (
    <main className="relative isolate mx-auto max-w-5xl px-5">
      <PremiumAtmosphere />
      <nav className="relative z-20 flex justify-center gap-4 py-2 text-xs">
        <a href="/dev/ui">Salir</a>
        {['windows', 'android', 'unlock'].map((key) => (
          <button
            key={key}
            className="capitalize aria-pressed:underline"
            aria-pressed={mode === key}
            onClick={() => setMode(key)}
          >
            {key === 'unlock' ? 'Desbloqueo' : key}
          </button>
        ))}
      </nav>
      <AccessShell
        theme={dark ? 'dark' : 'light'}
        onToggleTheme={() => setDark(document.documentElement.classList.toggle('dark'))}
        existing={mode === 'unlock' ? undefined : () => setMode('unlock')}
      >
        {mode === 'unlock' ? (
          <UnlockScreen onUnlock={async () => reset()} onOpenRestore={reset} onEnterSealed={reset} />
        ) : (
          <WelcomeScreen os={mode === 'windows' ? 'windows' : 'android'} start={() => setMode('unlock')} />
        )}
      </AccessShell>
    </main>
  );
}
