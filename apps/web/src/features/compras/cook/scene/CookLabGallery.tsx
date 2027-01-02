import { useCallback, useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { useAppearance } from '../../../../lib/appearance';
import { CookIllustration } from './CookIllustration';
import { COOK_LAB_SHOWCASE } from './cookLabSpecs';

export function CookLabGallery() {
  const { isDark, update } = useAppearance();
  const initialPaused = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('paused') === '1';
  const [pausedMap, setPausedMap] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const theme = new URLSearchParams(window.location.search).get('theme');
    if (theme === 'dark' && !isDark) update({ mode: 'dark' });
    if (theme === 'light' && isDark) update({ mode: 'light' });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleItem = useCallback((id: string) => {
    setPausedMap((prev) => ({ ...prev, [id]: !(prev[id] ?? initialPaused) }));
  }, [initialPaused]);

  const groups = Array.from(
    COOK_LAB_SHOWCASE.reduce((map, item) => {
      const list = map.get(item.group) ?? [];
      list.push(item);
      map.set(item.group, list);
      return map;
    }, new Map<string, typeof COOK_LAB_SHOWCASE[number][]>()),
  );

  return (
    <main className="cook-lab-stage min-h-screen overflow-x-hidden bg-[var(--bg-canvas)] text-[var(--ink)]">
      <div className="mx-auto max-w-5xl px-4 py-7 sm:px-6">
        <header className="mb-4 flex flex-wrap items-center justify-between gap-4 pb-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.08em] text-[var(--accent)]">
              LaifOS Cook Scene Lab
            </p>
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">
              Escenas de cocina SVG 60fps
            </h1>
          </div>
          <button
            type="button"
            onClick={() => update({ mode: isDark ? 'light' : 'dark' })}
            className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-medium text-[var(--ink)] transition-colors hover:border-[var(--ink-soft)]"
          >
            {isDark ? <Sun size={14} /> : <Moon size={14} />}
            <span>{isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}</span>
          </button>
        </header>

        {groups.map(([groupTitle, items]) => (
          <section key={groupTitle} className="border-t border-[var(--line)] py-6">
            <h2 className="mb-4 text-sm font-semibold tracking-tight text-[var(--ink-soft)]">
              {groupTitle}
            </h2>
            <div className="grid grid-cols-1 gap-x-6 gap-y-8 sm:grid-cols-2">
              {items.map((item) => (
                <article key={item.id} data-cook-lab-item={item.id} className="min-w-0">
                  <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[var(--ink)]">{item.title}</h3>
                    <span className="text-xs text-[var(--ink-faint)]">{item.tag}</span>
                  </div>
                  <CookIllustration
                    step={item.step}
                    paused={pausedMap[item.id] ?? initialPaused}
                    toggle={() => toggleItem(item.id)}
                  />
                </article>
              ))}
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}
