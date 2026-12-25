import { useEffect } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { FontSelectDropdown } from '../../components/appearance/FontSelectDropdown';
import { OklchColorPad } from '../../components/appearance/OklchColorPad';
import { ensureAllPreviewFonts } from '../../styles/fonts';
import {
  APPEARANCE_SCALES,
  DEFAULT_APPEARANCE,
  useAppearance,
  type AppearanceConfig,
  type AppearanceMode,
  type OklchColorCoord,
  type OklchColorRole,
} from '../../lib/appearance';
import { SPRING_TACTILE } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';

const MODES: readonly { id: AppearanceMode; label: string; icon: typeof Sun }[] = [
  { id: 'light', label: 'Claro', icon: Sun },
  { id: 'dark', label: 'Oscuro', icon: Moon },
  { id: 'system', label: 'Sistema', icon: Monitor },
];

export function AppearanceStudioPanel({
  embedded = false,
  onChange,
}: {
  embedded?: boolean;
  onChange?: (next: AppearanceConfig) => void;
}) {
  const { config, isDark, update } = useAppearance();
  const reduced = useReducedMotion();
  useEffect(() => { ensureAllPreviewFonts(); }, []);
  const idPrefix = embedded ? 'settings-appearance' : 'studio-appearance';
  const spring = reduced ? { duration: 0.01 } : SPRING_TACTILE;

  const commit = (patch: Partial<AppearanceConfig>, animate = true) => {
    const next = update(patch, animate);
    onChange?.(next);
  };

  const handleCommitColor = (role: OklchColorRole, coord: OklchColorCoord) => {
    if (role === 'primary') {
      commit({ primary: coord }, false);
    } else {
      commit({ accentColor: coord }, false);
    }
  };

  const handleResetColors = () => {
    commit(
      {
        primary: DEFAULT_APPEARANCE.primary,
        accentColor: DEFAULT_APPEARANCE.accentColor,
      },
      true,
    );
  };

  return (
    <div className={embedded ? 'max-w-md space-y-5' : 'space-y-4'}>
      {/* Block 1: Light | Dark | System */}
      <div
        role="radiogroup"
        aria-label="Tema"
        className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--bg-inset)] p-1"
      >
        {MODES.map(({ id, label, icon: Icon }) => {
          const active = config.mode === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => {
                triggerHaptic('selection');
                commit({ mode: id }, true);
              }}
              className={`relative !min-h-8 !min-w-0 cursor-pointer rounded-[9px] px-2 py-1.5 text-xs font-medium transition-colors ${
                active ? 'text-[var(--ink)]' : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId={`${idPrefix}-mode-pill`}
                  transition={spring}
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

      {/* Block 2: Free 2-Color OKLCH 2D Gradient Pad */}
      <OklchColorPad
        primary={config.primary}
        accentColor={config.accentColor}
        isDark={isDark}
        idPrefix={idPrefix}
        onCommit={handleCommitColor}
        onReset={handleResetColors}
      />

      {/* Block 3: Custom Font Dropdown */}
      <div className="border-t border-[var(--line)] pt-3.5">
        <FontSelectDropdown
          value={config.typography}
          onChange={(typography) => commit({ typography }, false)}
        />
      </div>

      {/* Reading Scale (S | M | L) — Settings only, never in quick popover */}
      {embedded && (
        <div className="flex items-center justify-between gap-3 border-t border-[var(--line)] pt-3.5">
          <span className="text-xs font-medium text-[var(--ink-soft)]">Tamaño de lectura</span>
          <div
            role="radiogroup"
            aria-label="Tamaño de lectura"
            className="inline-flex items-center gap-0.5 rounded-xl bg-[var(--bg-inset)] p-1"
          >
            {APPEARANCE_SCALES.map((scale) => {
              const active = config.readingScale === scale.id;
              return (
                <button
                  key={scale.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  title={scale.label}
                  aria-label={`Tamaño ${scale.label}`}
                  onClick={() => {
                    triggerHaptic('selection');
                    commit({ readingScale: scale.id }, false);
                  }}
                  className={`!h-7 !min-h-0 !min-w-8 cursor-pointer rounded-lg px-2.5 text-xs font-medium ${
                    active
                      ? 'bg-[var(--bg-elevated)] text-[var(--ink)] shadow-[0_1px_2px_oklch(0_0_0/0.14)]'
                      : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'
                  }`}
                >
                  {scale.short}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
