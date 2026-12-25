import { useBackHandler } from '../../lib/navigation-history';
import { ScaleSlider } from '../../components/ui/ScaleSlider';
import { useSheetMotion, setTriggerOrigin } from '../../components/ui/hooks/useSheetMotion';
import { IconButton, SegmentedControl, Chip, Button } from '../../components/ui/Controls';
import { FocusScope } from '../../components/ui/FocusScope';
import { timing } from '../../lib/motion';
import { useLayoutEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, Moon, Sun, X } from 'lucide-react';

const PRESETS = [
  { name: 'Grafito', hueA: 245, hueB: 195, intensity: 0.42 },
  { name: 'Arena', hueA: 42, hueB: 18, intensity: 0.44 },
  { name: 'Musgo', hueA: 155, hueB: 190, intensity: 0.4 },
  { name: 'Humo', hueA: 292, hueB: 335, intensity: 0.4 },
];

export function ThemePalette({
  dark,
  setDark,
  themeOpen,
  setThemeOpen,
  moving,
  setMoving,
  palette,
  onPaletteChange,
}: {
  dark: boolean;
  setDark: (value: boolean) => void;
  themeOpen: boolean;
  moving: boolean;
  setMoving: (next: boolean) => void;
  setThemeOpen: (value: boolean) => void;
  palette?: { hueA: number; hueB: number; intensity: number };
  onPaletteChange?: (next: { hueA: number; hueB: number; intensity: number }) => void;
}) {
  const [localHueA, setLocalHueA] = useState(245);
  const [localHueB, setLocalHueB] = useState(195);
  const [localIntensity, setLocalIntensity] = useState(0.42);
  const hueA = palette ? palette.hueA : localHueA;
  const hueB = palette ? palette.hueB : localHueB;
  const intensity = palette ? palette.intensity : localIntensity;
  const setHueA = (next: number) => {
    setLocalHueA(next);
    onPaletteChange?.({ hueA: next, hueB, intensity });
  };
  const setHueB = (next: number) => {
    setLocalHueB(next);
    onPaletteChange?.({ hueA, hueB: next, intensity });
  };
  const setIntensity = (next: number) => {
    setLocalIntensity(next);
    onPaletteChange?.({ hueA, hueB, intensity: next });
  };
  const applyPalette = (next: { hueA: number; hueB: number; intensity: number }) => {
    setLocalHueA(next.hueA);
    setLocalHueB(next.hueB);
    setLocalIntensity(next.intensity);
    onPaletteChange?.(next);
  };
  const reduced = useReducedMotion();
  const current = PRESETS.find(
    (preset) => preset.hueA === hueA && preset.hueB === hueB && preset.intensity === intensity,
  );
  const [previous, setPrevious] = useState<{
    canvas: string;
    image: string;
    opacity: string;
    transform: string;
  }>();
  function captureBackground() {
    const aura = document.querySelector('.aura-layer');
    if (!aura || reduced) return;
    const layer = getComputedStyle(aura);
    setPrevious({
      canvas: getComputedStyle(document.body).backgroundColor,
      image: layer.backgroundImage,
      opacity: layer.opacity,
      transform: layer.transform,
    });
  }
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', dark);
    root.style.setProperty('--hue-a', String(hueA));
    root.style.setProperty('--hue-b', String(hueB));
    root.style.setProperty('--grad-intensity', String(intensity));
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#1c1d22' : '#f3f1ec');
  }, [dark, hueA, hueB, intensity]);
  const { desktop, panel } = useSheetMotion(() => setThemeOpen(false), 768);
  useBackHandler(themeOpen, () => setThemeOpen(false), 'theme-palette');
  return (
    <>
      {previous && (
        <motion.div
          key={previous.canvas + previous.image}
          aria-hidden
          className="pointer-events-none fixed inset-0 z-0"
          style={{ backgroundColor: previous.canvas }}
          initial={{ opacity: 1 }}
          animate={{ opacity: 0 }}
          transition={timing.reveal}
          onAnimationComplete={() => setPrevious(undefined)}
        >
          <div
            className="absolute inset-0"
            style={{
              backgroundImage: previous.image,
              opacity: previous.opacity,
              transform: previous.transform,
            }}
          />
        </motion.div>
      )}
      <AnimatePresence>
        {themeOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, pointerEvents: 'auto' }}
              exit={{ opacity: 0, pointerEvents: 'none' }}
              onClick={() => setThemeOpen(false)}
              className="fixed inset-0 z-40 bg-black/40 md:bg-transparent"
            />
            <FocusScope onClose={() => setThemeOpen(false)}>
              <motion.aside
                role="dialog"
                aria-modal="true"
                aria-label="Paleta OKLCH"
                {...panel}
                ref={desktop ? setTriggerOrigin : undefined}
                className="fixed inset-x-0 bottom-0 z-50 max-h-[90dvh] overflow-y-auto overscroll-contain md:max-h-[calc(100dvh-6rem)] rounded-t-[1.5rem] border border-[var(--line)] bg-[var(--bg-elevated)] p-5 safe-bottom sm:p-6 md:inset-x-auto md:bottom-auto md:right-6 md:top-16 md:w-72 md:rounded-[var(--radius-outer)]"
              >
                <div
                  data-sheet-grip
                  className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--line)] md:hidden"
                />
                <div data-sheet-grip className="mb-4 flex items-center justify-between">
                  <span className="text-sm font-medium text-[var(--ink)]">Paleta OKLCH</span>
                  <IconButton
                    type="button"
                    onClick={() => setThemeOpen(false)}
                    aria-label="Cerrar panel de paleta"
                    variant="compact"
                  >
                    <X className="h-4 w-4" />
                  </IconButton>
                </div>

                <div className="space-y-4 text-xs text-[var(--ink-soft)]">
                  {/* Oscuro | Claro segmented control (both desktop & mobile) */}
                  <SegmentedControl
                    aria-label="Apariencia"
                    className="grid grid-cols-2 gap-1 rounded-[var(--radius-inner)] bg-[var(--bg-inset)] p-1"
                  >
                    <Chip
                      type="button"
                      onClick={() => {
                        if (!dark) captureBackground();
                        setDark(true);
                      }}
                      aria-pressed={dark}
                      className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-[0.55rem] py-2 text-xs font-medium transition-colors ${
                        dark
                          ? 'bg-[var(--bg-elevated)] text-[var(--ink)]'
                          : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'
                      }`}
                    >
                      <Moon className="h-3.5 w-3.5" />
                      Oscuro
                    </Chip>
                    <Chip
                      type="button"
                      onClick={() => {
                        if (dark) captureBackground();
                        setDark(false);
                      }}
                      aria-pressed={!dark}
                      className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-[0.55rem] py-2 text-xs font-medium transition-colors ${
                        !dark
                          ? 'bg-[var(--bg-elevated)] text-[var(--ink)]'
                          : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'
                      }`}
                    >
                      <Sun className="h-3.5 w-3.5" />
                      Claro
                    </Chip>
                  </SegmentedControl>

                  <SegmentedControl aria-label="Paletas" className="grid grid-cols-4 gap-2">
                    {PRESETS.map((p) => (
                      <Chip
                        key={p.name}
                        aria-pressed={current === p}
                        className="theme-choice grid cursor-pointer gap-2 rounded-lg"
                        onClick={() => {
                          if (current === p) return;
                          captureBackground();
                          applyPalette({ hueA: p.hueA, hueB: p.hueB, intensity: p.intensity });
                        }}
                      >
                        <span
                          aria-hidden
                          className="theme-swatch"
                          style={{
                            background: `linear-gradient(135deg,oklch(${dark ? 0.34 : 0.86} 0.075 ${p.hueA}),oklch(${dark ? 0.55 : 0.75} 0.105 ${p.hueB}))`,
                          }}
                        >
                          {current === p && <Check size={16} strokeWidth={2.5} />}
                        </span>
                        {p.name}
                      </Chip>
                    ))}
                  </SegmentedControl>
                  <div className="border-t border-[var(--line)] pt-2">
                    <Button
                      role="switch"
                      aria-checked={moving && !reduced}
                      disabled={!!reduced}
                      onClick={() => setMoving(!moving)}
                      className="flex min-h-11 w-full cursor-pointer items-center justify-between rounded-lg text-[var(--ink)] disabled:cursor-default"
                    >
                      Movimiento del fondo
                      <span
                        className={`flex w-9 rounded-full p-1 ${moving && !reduced ? 'justify-end bg-[var(--accent)]' : 'bg-[var(--bg-inset)]'}`}
                      >
                        <motion.span
                          layout="position"
                          className={`size-3.5 rounded-full ${moving && !reduced ? 'bg-[var(--accent-ink)]' : 'bg-[var(--ink-soft)]'}`}
                        />
                      </span>
                    </Button>
                    {reduced && <p>Tu sistema tiene activado el movimiento reducido.</p>}
                    <details>
                      <summary className="cursor-pointer rounded-lg py-3">
                        {current ? 'Ajustar colores' : 'Colores personalizados'}
                      </summary>
                      <div className="space-y-3">
                        <label className="block space-y-1.5">
                          <span className="flex justify-between">
                            <span>Color principal</span>
                            <span className="tabular-nums text-[var(--ink)]">{hueA}°</span>
                          </span>
                          <ScaleSlider label="Color principal"
                            min={0}
                            max={360}
                            value={hueA}
                            onPointerDown={() => setPrevious(undefined)}
                            change={(next) => setHueA(next)}
                          />
                        </label>

                        <label className="block space-y-1.5">
                          <span className="flex justify-between">
                            <span>Aura secundaria</span>
                            <span className="tabular-nums text-[var(--ink)]">{hueB}°</span>
                          </span>
                          <ScaleSlider label="Aura secundaria"
                            min={0}
                            max={360}
                            value={hueB}
                            onPointerDown={() => setPrevious(undefined)}
                            change={(next) => setHueB(next)}
                          />
                        </label>

                        <label className="block space-y-1.5">
                          <span className="flex justify-between">
                            <span>Intensidad</span>
                            <span className="tabular-nums text-[var(--ink)]">
                              {Math.round(intensity * 100)}%
                            </span>
                          </span>
                          <ScaleSlider label="Intensidad"
                            min={0}
                            max={1}
                            step={0.02}
                            value={intensity}
                            onPointerDown={() => setPrevious(undefined)}
                            change={(next) => setIntensity(next)}
                          />
                        </label>
                      </div>
                    </details>
                  </div>
                </div>
              </motion.aside>
            </FocusScope>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
