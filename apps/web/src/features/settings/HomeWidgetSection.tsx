import { useState } from 'react';
import { usePlatform } from '@laifos/platform';
import {
  loadHomeWidgetPrefs,
  saveHomeWidgetPrefs,
  type HomeWidgetPrefs,
} from './homeWidgetPrefs';

export function HomeWidgetSection() {
  const platform = usePlatform();
  const [prefs, setPrefs] = useState<HomeWidgetPrefs>(() => loadHomeWidgetPrefs());

  const [failed,setFailed]=useState(false);
  const update = (patch: Partial<HomeWidgetPrefs>) => {
    const next: HomeWidgetPrefs = { ...prefs, ...patch, ...(patch.enabled===false ? {showPhrase:false} : {}) };
    setFailed(false);
    if(!saveHomeWidgetPrefs(next)){
      setFailed(true);
      if(!next.enabled || !next.showPhrase)void platform.homeWidget.clearHomeWidget().catch(()=>undefined);
      return;
    }
    setPrefs(next);
    if (!next.enabled) {
      void platform.homeWidget.clearHomeWidget().catch(()=>setFailed(true));
    }
  };

  return (
    <div className="space-y-4 border-t border-[var(--line)] pt-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="block text-sm font-medium text-[var(--ink)]">
            Widget en pantalla de inicio
          </span>
          <span className="block text-xs text-[var(--ink-soft)]">
            El nombre y el dibujo de tu entidad quedan visibles en la pantalla de inicio, incluso con la bóveda cerrada.
          </span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={prefs.enabled}
          aria-label="Widget en pantalla de inicio"
          onClick={() => update({ enabled: !prefs.enabled })}
          className="relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full border border-[var(--line)] bg-[var(--bg-inset)] p-1 transition-colors aria-checked:bg-[var(--accent)]"
        >
          <span
            className={`size-6 rounded-full bg-[var(--bg-elevated)] transition-transform ${
              prefs.enabled ? 'translate-x-6' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {failed && <p role="alert">No se pudo actualizar el widget. Vuelve a intentarlo.</p>}
      {prefs.enabled && (
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--line)] pt-4">
          <div className="space-y-1">
            <span className="block text-sm font-medium text-[var(--ink)]">
              Mostrar mi frase de Mi Base
            </span>
            <span className="block text-xs text-[var(--ink-soft)]">
              La frase también se guardará en este teléfono fuera de la bóveda.
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={prefs.showPhrase}
            aria-label="Mostrar mi frase de Mi Base"
            onClick={() => update({ showPhrase: !prefs.showPhrase })}
            className="relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full border border-[var(--line)] bg-[var(--bg-inset)] p-1 transition-colors aria-checked:bg-[var(--accent)]"
          >
            <span
              className={`size-6 rounded-full bg-[var(--bg-elevated)] transition-transform ${
                prefs.showPhrase ? 'translate-x-6' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      )}
    </div>
  );
}
