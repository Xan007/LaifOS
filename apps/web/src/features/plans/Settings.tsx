import { ScaleSlider } from '../../components/ui/ScaleSlider';
import { shortDate } from '../schedule/calendar';
import { SegmentedControl, Input, Chip, IconButton, Button } from '../../components/ui/Controls';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { DEFAULT_FINISH_OPACITY, paper } from './paper';
import { usePaperLight } from './hooks/usePaperLight';
import { Check, Palette } from 'lucide-react';
import { useState } from 'react';
import { Colors, Mark, Picker } from './Tools';
import { type Plan, type PlanFinish } from './model';

const papers = [
  { name: 'Tema', hue: null, tint: 55 },
  { name: 'Arcilla', hue: 24, tint: 58 },
  { name: 'Miel', hue: 55, tint: 58 },
  { name: 'Salvia', hue: 165, tint: 55 },
  { name: 'Cielo', hue: 235, tint: 58 },
  { name: 'Lavanda', hue: 290, tint: 58 },
  { name: 'Rosa', hue: 340, tint: 55 },
  { name: 'Grafito', hue: 240, tint: 8 },
];

const finishes: { id: PlanFinish; label: string }[] = [
  { id: 'matte', label: 'Papel' },
  { id: 'holo', label: 'Holo' },
  { id: 'prism', label: 'Prisma' },
  { id: 'cosmos', label: 'Cosmos' },
  { id: 'gold', label: 'Dorado' },
  { id: 'aurora', label: 'Aurora' },
];

export function Settings({
  large,
  resize,
  remove,
  initial,
  save,
  close,
}: {
  large: boolean;
  resize: (large: boolean) => void;
  remove?: () => void;
  initial: Plan;
  save: (p: Plan) => void;
  close: () => void;
}) {
  const [plan, set] = useState(initial);
  const [deleting, confirm] = useState(false);
  const [big, setBig] = useState(large);
  const activeFinish = plan.finish ?? 'matte';
  const finishOpacity = plan.finishOpacity ?? DEFAULT_FINISH_OPACITY;
  const paperName = papers.find(({ hue, tint }) =>
    hue === null ? Boolean(plan.followTheme) : !plan.followTheme && plan.hue === hue && Math.abs(plan.tint - tint) <= 12,
  )?.name;
  const finishName = finishes.find(({ id }) => id === activeFinish)?.label ?? 'Papel';
  const [search, open] = useState(false);
  const { surfaceRef, events } = usePaperLight(true);
  function change(p: Partial<Plan>) {
    set({ ...plan, ...p });
  }
  return (
    <BottomSheet
      title="Papel y tinta"
      close={close}
      footer={(
        <div className="app-sheet-actions">
          {remove && (
            <Button
              variant={deleting ? 'danger' : 'quiet'}
              className="app-sheet-actions-start"
              onClick={() => (deleting ? remove() : confirm(true))}
            >
              {deleting ? 'Confirmar eliminación' : 'Eliminar plan'}
            </Button>
          )}
          <Button
            variant="primary"
            disabled={!plan.title.trim()}
            onClick={() => { resize(big); save({ ...plan, title: plan.title.trim() }); }}
          >
            Guardar
          </Button>
        </div>
      )}
    >
      <div className="pl-editor">
        <div className="pl-flip-scene">
          <div
            ref={surfaceRef}
            className="pl-tilt-wrap"
            {...events}
          >
            <div
              data-finish={activeFinish}
              className="pl-paper pl-settings-preview"
              style={paper(plan)}
            >
              {activeFinish !== 'matte' && (
                <div aria-hidden className="pl-foil-layer">
                  <span className="pl-foil" />
                  <span className="pl-glare" />
                </div>
              )}
              <Input
                maxLength={280}
                className="pl-preview-input relative z-10"
                aria-label="Nombre del plan"
                placeholder="Nombre del plan"
                value={plan.title}
                onChange={(e) => change({ title: e.target.value })}
              />
            </div>
          </div>
        </div>
        {!!plan.completions?.length && (
          <details className="py-1 text-xs text-[var(--ink-soft)]">
            <summary className="cursor-pointer">Vueltas completadas ({plan.completions.length})</summary>
            <p className="py-2">{[...plan.completions].reverse().map(day => shortDate(day)).join(', ')}</p>
          </details>
        )}

        <section className="space-y-2 border-t border-[var(--line)] pt-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[var(--ink)]">Color del papel</span>
            <span className="text-[var(--ink-soft)]">{paperName ?? `${plan.hue}°`}</span>
          </div>
          <SegmentedControl aria-label="Color del papel" className="grid grid-cols-4 gap-1 sm:grid-cols-8">
            {papers.map(({ name, hue, tint }) => {
              const selected = paperName === name;
              return (
                <IconButton
                  key={name}
                  aria-label={name}
                  title={name}
                  className="pl-swatch"
                  aria-pressed={selected}
                  onClick={() => change({ followTheme: hue === null, hue: hue ?? plan.hue, tint })}
                >
                  <span
                    className="pl-sample"
                    style={paper({
                      followTheme: hue === null,
                      hue: hue ?? plan.hue,
                      tint: selected ? plan.tint : tint,
                    })}
                  >
                    {hue === null ? <Palette size={15} /> : selected && <Check size={15} />}
                  </span>
                </IconButton>
              );
            })}
          </SegmentedControl>
          <details>
            <summary className="cursor-pointer py-2 text-xs">Ajustar tono y tinte</summary>
            <label className="pl-range">
              <span>Tono</span>
              <ScaleSlider
                label="Tono del papel"
                min={0}
                max={360}
                value={plan.hue}
                change={(hue) => change({ hue, followTheme: false })}
              />
              <span className="text-right text-[var(--ink-soft)]">{plan.hue}°</span>
            </label>
            <label className="pl-range">
              <span>Tinte</span>
              <ScaleSlider
                label="Intensidad del color"
                min={0}
                max={100}
                value={plan.tint}
                change={(tint) => change({ tint })}
              />
              <span className="text-right text-[var(--ink-soft)]">{plan.tint}%</span>
            </label>
          </details>
        </section>

        <section className="space-y-2 border-t border-[var(--line)] pt-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[var(--ink)]">Acabado</span>
            <span className="text-[var(--ink-soft)]">{finishName}</span>
          </div>
          <div role="group" aria-label="Acabado de la tarjeta" className="pl-finish-grid">
            {finishes.map(({ id, label }) => {
              const selected = activeFinish === id;
              return (
                <button
                  key={id}
                  type="button"
                  className="pl-finish-swatch"
                  aria-pressed={selected}
                  onClick={() => change({ finish: id })}
                >
                  <span
                    data-finish={id}
                    className="pl-paper pl-finish-chip"
                    style={paper(plan)}
                    aria-hidden="true"
                  >
                    {id !== 'matte' && (
                      <span className="pl-foil-layer">
                        <span className="pl-foil" />
                        <span className="pl-glare" />
                      </span>
                    )}
                  </span>
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
          {activeFinish !== 'matte' && (
            <label className="pl-range">
              <span>Opacidad</span>
              <ScaleSlider
                label="Opacidad del efecto"
                min={0}
                max={100}
                value={finishOpacity}
                change={(next) => change({ finishOpacity: next })}
              />
              <span className="text-right text-[var(--ink-soft)]">{finishOpacity}%</span>
            </label>
          )}
        </section>

        <details className="space-y-2 border-t border-[var(--line)]">
          <summary className="cursor-pointer py-3 text-sm">Cuadros y relleno</summary>
          <SegmentedControl aria-label="Tamaño de los cuadros" className="pl-switch">
            <Chip aria-pressed={!big} onClick={() => setBig(false)}>Normal</Chip>
            <Chip aria-pressed={big} onClick={() => setBig(true)}>Cuadros grandes</Chip>
          </SegmentedControl>
          <p className="text-xs text-[var(--ink-soft)]">Al tocar un cuadrito</p>
          <SegmentedControl aria-label="Al tocar un cuadrito" className="pl-switch">
            <Chip aria-pressed={!!plan.paintFirst} onClick={() => change({ paintFirst: true })}>
              Abrir lienzo
            </Chip>
            <Chip aria-pressed={!plan.paintFirst} onClick={() => change({ paintFirst: false })}>
              Rellenar rápido
            </Chip>
          </SegmentedControl>
          <SegmentedControl aria-label="Relleno predeterminado" className="pl-switch">
            <Chip aria-pressed={!plan.favorite} onClick={() => change({ favorite: undefined })}>
              {plan.stamp && <Mark art={{ drawing: plan.stamp }} />}Trazo
            </Chip>
            <Chip aria-pressed={!!plan.favorite} onClick={() => open(true)}>
              {plan.favorite && <Mark art={{ gif: plan.favorite }} />}GIF por defecto
            </Chip>
          </SegmentedControl>
          {!plan.favorite &&
            (plan.stamp ? (
              <Button onClick={() => change({ stamp: undefined })}>Volver al trazo original</Button>
            ) : (
              <Colors value={plan.ink} choose={(ink) => change({ ink })} />
            ))}
        </details>
      </div>
      {search && <Picker choose={(favorite) => change({ favorite })} close={() => open(false)} />}
    </BottomSheet>
  );
}
