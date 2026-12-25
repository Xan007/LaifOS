import { motion, useReducedMotion } from 'motion/react';
import { Cloud, Minimize2, Shapes } from 'lucide-react';
import {
  APPEARANCE_ACCENTS,
  APPEARANCE_BACKGROUNDS,
  APPEARANCE_FONTS,
  APPEARANCE_SCALES,
  useAppearance,
  type AppearanceConfig,
} from '../../lib/appearance';
import { SPRING_TACTILE } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';
import { AppearanceModeSwitch, AppearanceStyleGrid } from './AppearanceStyleCards';

export interface AppearanceUtilityActions {
  simpleView?: boolean;
  onToggleSimpleView?: () => void;
  showPetsButton?: boolean;
  onOpenPets?: () => void;
  syncLabel?: string;
  onOpenSync?: () => void;
}

export function AppearanceStudioPanel({
  embedded = false,
  onChange,
  utilities,
  onClose,
}: {
  embedded?: boolean;
  onChange?: (next: AppearanceConfig) => void;
  utilities?: AppearanceUtilityActions;
  onClose?: () => void;
}) {
  const { config, isDark, update, selectStyle } = useAppearance();
  const reduced = useReducedMotion();
  const idPrefix = embedded ? 'settings-appearance' : 'studio-appearance';
  const spring = reduced ? { duration: 0.01 } : SPRING_TACTILE;
  const activeBgSpec = APPEARANCE_BACKGROUNDS.find((b) => b.id === config.background);

  const commit = (patch: Partial<AppearanceConfig>) => {
    triggerHaptic('selection');
    const next = update(patch);
    onChange?.(next);
  };

  const commitStyle = (styleId: AppearanceConfig['style']) => {
    triggerHaptic('selection');
    const next = selectStyle(styleId);
    onChange?.(next);
  };

  const hasUtilities =
    !embedded &&
    Boolean(
      utilities?.onToggleSimpleView ||
        (utilities?.showPetsButton && utilities?.onOpenPets) ||
        utilities?.onOpenSync,
    );

  return (
    <div className={embedded ? 'max-w-xl space-y-6' : 'space-y-4'}>
      <AppearanceModeSwitch
        mode={config.mode}
        idPrefix={idPrefix}
        transition={spring}
        onSelect={(mode) => commit({ mode })}
      />

      <AppearanceStyleGrid activeStyle={config.style} isDark={isDark} onSelect={commitStyle} />

      <div className="space-y-3.5 border-t border-[var(--line)] pt-3.5">
        {/* Accent dots */}
        <div className="flex items-center justify-between gap-3">
          <span className="text-[11px] font-medium text-[var(--ink-soft)]">Acento</span>
          <div role="radiogroup" aria-label="Color de acento" className="flex items-center gap-1.5">
            {APPEARANCE_ACCENTS.map((accent) => {
              const active = config.accent === accent.id;
              const swatch = isDark ? accent.swatchDark : accent.swatchLight;
              return (
                <button
                  key={accent.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  aria-label={accent.label}
                  title={accent.label}
                  onClick={() => commit({ accent: accent.id })}
                  className="relative grid !size-7 !min-h-0 !min-w-0 cursor-pointer place-items-center rounded-full"
                >
                  {active && (
                    <motion.span
                      layoutId={`${idPrefix}-accent-ring`}
                      transition={spring}
                      className="absolute inset-0 rounded-full border-2 border-[var(--ink)]"
                    />
                  )}
                  <span
                    aria-hidden="true"
                    className="size-4.5 rounded-full border border-black/15"
                    style={{ backgroundColor: swatch }}
                  />
                </button>
              );
            })}
          </div>
        </div>

        {/* Typography + Reading scale S | M | L */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[var(--ink-soft)]">Tipografía</span>
            <div
              role="radiogroup"
              aria-label="Escala de lectura"
              className="inline-flex items-center gap-0.5 rounded-lg bg-[var(--bg-inset)] p-0.5"
            >
              {APPEARANCE_SCALES.map((scale) => {
                const active = config.readingScale === scale.id;
                return (
                  <button
                    key={scale.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    title={`Tamaño ${scale.label}`}
                    aria-label={`Tamaño ${scale.label}`}
                    onClick={() => commit({ readingScale: scale.id })}
                    className={`relative !h-6 !min-h-0 !min-w-6 cursor-pointer rounded-md px-2 text-[11px] font-medium ${
                      active
                        ? 'bg-[var(--bg-elevated)] text-[var(--ink)]'
                        : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {scale.short}
                  </button>
                );
              })}
            </div>
          </div>

          <div role="radiogroup" aria-label="Pareja tipográfica" className="grid grid-cols-4 gap-1.5">
            {APPEARANCE_FONTS.map((font) => {
              const active = config.typography === font.id;
              return (
                <button
                  key={font.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => commit({ typography: font.id })}
                  style={{ fontFamily: font.sampleFamily }}
                  className={`!min-h-8 !min-w-0 cursor-pointer truncate rounded-lg border px-2 py-1.5 text-center text-[12px] ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--bg-inset)] font-semibold text-[var(--ink)]'
                      : 'border-[var(--line)] bg-[var(--bg-canvas)] text-[var(--ink-soft)] hover:text-[var(--ink)]'
                  }`}
                >
                  {font.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Background selector + subtle motion toggle for animated backgrounds */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[var(--ink-soft)]">Fondo</span>
            {activeBgSpec?.animated && (
              <button
                type="button"
                role="switch"
                aria-checked={config.backgroundMotion && !reduced}
                disabled={Boolean(reduced)}
                onClick={() => commit({ backgroundMotion: !config.backgroundMotion })}
                className="inline-flex !min-h-0 !min-w-0 cursor-pointer items-center gap-1.5 rounded-md px-1 py-0.5 text-[11px] text-[var(--ink-soft)] hover:text-[var(--ink)] disabled:cursor-default disabled:opacity-55"
              >
                <span>{reduced ? 'Movimiento reducido' : 'Movimiento'}</span>
                <span
                  aria-hidden="true"
                  className={`inline-flex h-4 w-7 items-center rounded-full p-0.5 transition-colors ${
                    config.backgroundMotion && !reduced
                      ? 'justify-end bg-[var(--accent)]'
                      : 'justify-start bg-[var(--bg-inset)]'
                  }`}
                >
                  <span
                    className={`size-3 rounded-full ${
                      config.backgroundMotion && !reduced ? 'bg-[var(--accent-ink)]' : 'bg-[var(--ink-soft)]'
                    }`}
                  />
                </span>
              </button>
            )}
          </div>

          <div role="radiogroup" aria-label="Fondo ambiental" className="grid grid-cols-5 gap-1">
            {APPEARANCE_BACKGROUNDS.map((bg) => {
              const active = config.background === bg.id;
              return (
                <button
                  key={bg.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => commit({ background: bg.id })}
                  className={`!min-h-8 !min-w-0 cursor-pointer truncate rounded-lg border px-1.5 py-1.5 text-center text-[11px] ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--bg-inset)] font-semibold text-[var(--ink)]'
                      : 'border-[var(--line)] bg-[var(--bg-canvas)] text-[var(--ink-soft)] hover:text-[var(--ink)]'
                  }`}
                >
                  {bg.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {hasUtilities && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--line)] pt-3">
          {utilities?.onToggleSimpleView && (
            <button
              type="button"
              aria-pressed={Boolean(utilities.simpleView)}
              onClick={() => {
                triggerHaptic('selection');
                utilities.onToggleSimpleView?.();
                onClose?.();
              }}
              className={`inline-flex !min-h-8 !min-w-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-[11.5px] font-medium ${
                utilities.simpleView
                  ? 'border-[var(--accent)] bg-[var(--bg-inset)] text-[var(--ink)]'
                  : 'border-[var(--line)] bg-[var(--bg-canvas)] text-[var(--ink-soft)] hover:text-[var(--ink)]'
              }`}
            >
              <Minimize2 size={12} aria-hidden="true" />
              <span>{utilities.simpleView ? 'Vista completa' : 'Despejar vista'}</span>
            </button>
          )}
          {utilities?.showPetsButton && utilities?.onOpenPets && (
            <button
              type="button"
              onClick={() => {
                utilities.onOpenPets?.();
                onClose?.();
              }}
              className="inline-flex !min-h-8 !min-w-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg-canvas)] px-2.5 text-[11.5px] font-medium text-[var(--ink-soft)] hover:text-[var(--ink)]"
            >
              <Shapes size={12} aria-hidden="true" />
              <span>Mascotas</span>
            </button>
          )}
          {utilities?.onOpenSync && (
            <button
              type="button"
              title={utilities.syncLabel}
              onClick={() => {
                utilities.onOpenSync?.();
                onClose?.();
              }}
              className="inline-flex !min-h-8 !min-w-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg-canvas)] px-2.5 text-[11.5px] font-medium text-[var(--ink-soft)] hover:text-[var(--ink)]"
            >
              <Cloud size={12} aria-hidden="true" />
              <span>Sincronización</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
