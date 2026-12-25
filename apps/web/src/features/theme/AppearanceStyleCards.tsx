import { motion } from 'motion/react';
import { Monitor, Moon, Sun } from 'lucide-react';
import {
  APPEARANCE_STYLES,
  type AppearanceMode,
  type AppearanceStyleId,
} from '../../lib/appearance';

const MODES: readonly { id: AppearanceMode; label: string; icon: typeof Sun }[] = [
  { id: 'light', label: 'Claro', icon: Sun },
  { id: 'dark', label: 'Oscuro', icon: Moon },
  { id: 'system', label: 'Sistema', icon: Monitor },
];

export function AppearanceModeSwitch({
  mode,
  idPrefix,
  transition,
  onSelect,
}: {
  mode: AppearanceMode;
  idPrefix: string;
  transition: object;
  onSelect: (next: AppearanceMode) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Modo de color"
      className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--bg-inset)] p-1"
    >
      {MODES.map(({ id, label, icon: Icon }) => {
        const active = mode === id;
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onSelect(id)}
            className={`relative !min-h-8 !min-w-0 cursor-pointer rounded-[9px] px-2 py-1.5 text-xs font-medium transition-colors ${
              active ? 'text-[var(--ink)]' : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'
            }`}
          >
            {active && (
              <motion.span
                layoutId={`${idPrefix}-mode-pill`}
                transition={transition}
                className="absolute inset-0 rounded-[9px] bg-[var(--bg-elevated)] shadow-[0_1px_2px_oklch(0_0_0/0.14)]"
              />
            )}
            <span className="relative z-10 inline-flex items-center justify-center gap-1.5">
              <Icon size={13} aria-hidden="true" />
              <span>{label}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function AppearanceStyleGrid({
  activeStyle,
  isDark,
  onSelect,
}: {
  activeStyle: AppearanceStyleId;
  isDark: boolean;
  onSelect: (styleId: AppearanceStyleId) => void;
}) {
  return (
    <section className="space-y-2" aria-label="Estilos curados">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium tracking-[0.01em] text-[var(--ink-soft)]">Estilos</span>
      </div>
      <div className="grid grid-cols-5 gap-1.5">
        {APPEARANCE_STYLES.map((style) => {
          const active = activeStyle === style.id;
          const palette = isDark ? style.previewDark : style.previewLight;
          return (
            <button
              key={style.id}
              type="button"
              aria-pressed={active}
              onClick={() => onSelect(style.id)}
              className="group flex !min-h-0 !min-w-0 cursor-pointer flex-col items-center gap-1.5 rounded-xl p-0.5 text-center"
            >
              <span
                aria-hidden="true"
                className={`relative flex h-12 w-full flex-col justify-between overflow-hidden rounded-[10px] border p-1.5 transition-transform ${
                  active
                    ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/45'
                    : 'border-[var(--line)] group-hover:-translate-y-0.5'
                }`}
                style={{ backgroundColor: palette.bg }}
              >
                <span className="flex items-center justify-between">
                  <span className="size-2 rounded-full" style={{ backgroundColor: palette.accent }} />
                  <span className="h-1 w-4 rounded-full opacity-35" style={{ backgroundColor: palette.ink }} />
                </span>
                <span
                  className="self-start text-[15px] font-semibold leading-none"
                  style={{ fontFamily: style.fontPreview, color: palette.ink }}
                >
                  Aa
                </span>
              </span>
              <span
                className={`w-full truncate text-[10.5px] leading-tight ${
                  active ? 'font-semibold text-[var(--ink)]' : 'text-[var(--ink-soft)]'
                }`}
              >
                {style.label}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
