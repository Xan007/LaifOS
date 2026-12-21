import { ScaleSlider } from '../../components/ui/ScaleSlider';
import { SchedulePicker } from '../schedule/SchedulePicker';
import { shortDate } from '../schedule/calendar';
import { planTiming } from './planDates';
import { SegmentedControl, Input, Chip, IconButton, Button } from '../../components/ui/Controls';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { paper } from './paper';
import { Check, Palette } from 'lucide-react';
import { useState, useEffect, useRef } from 'react';
import { Colors, Mark, Picker, Tone } from './Tools';
import { step, type Plan } from './model';

const papers = [
  { name: 'Seguir el tema', hue: null },
  { name: 'Arcilla', hue: 24 },
  { name: 'Miel', hue: 55 },
  { name: 'Salvia', hue: 165 },
  { name: 'Cielo', hue: 235 },
  { name: 'Lavanda', hue: 290 },
  { name: 'Rosa', hue: 340 },
];

export function Settings({
  creating,
  remove,
  initial,
  save,
  close,
}: {
  creating?: boolean;
  remove?: () => void;
  initial: Plan;
  save: (p: Plan) => void;
  close: () => void;
}) {
  const [plan, set] = useState(initial);
  const [deleting, confirm] = useState(false);
  const [text, type] = useState('');
  const title = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!creating) return;
    const frame = requestAnimationFrame(() => title.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [creating]);
  const first = plan.stages[0];
  const steps = first?.steps.filter((t) => t.label.trim()) ?? [];
  function withDraft() {
    return [{ ...first, title: 'Pasos', steps: text.trim() ? [...steps, step(text.trim())] : steps }];
  }
  const paperName = papers.find(({ hue }) => hue === (plan.followTheme ? null : plan.hue))?.name;
  const [search, open] = useState(false);
  function change(p: Partial<Plan>) {
    set({ ...plan, ...p });
  }
  return (
    <BottomSheet title={creating ? 'Nuevo plan' : 'Ajustes del post-it'} close={close}>
      <div className="pl-editor">
        <Input
          ref={title}
          maxLength={280}
          className="pl-paper"
          style={paper(plan)}
          aria-label="Nombre del plan"
          placeholder="Nombre del plan"
          value={plan.title}
          onChange={(e) => change({ title: e.target.value })}
        />
        <SchedulePicker value={planTiming(plan)} history={plan.completions}
          change={timing => change({ timing, daily: false })} />
        {!!plan.completions?.length && (
          <details className="py-1 text-xs text-[var(--ink-soft)]">
            <summary className="cursor-pointer">Vueltas completadas ({plan.completions.length})</summary>
            <p className="py-2">{[...plan.completions].reverse().map(day => shortDate(day)).join(', ')}</p>
          </details>
        )}
        <div className="mt-2 flex items-center justify-between">
          <span>Papel</span>
          <span className="text-xs text-[var(--ink-soft)]">{paperName ?? 'Personalizado'}</span>
        </div>
        <SegmentedControl aria-label="Color del papel" className="grid grid-cols-7">
          {papers.map(({ name, hue }) => {
            const selected = paperName === name;
            return (
              <IconButton
                key={name}
                aria-label={name}
                title={name}
                className="pl-swatch"
                aria-pressed={selected}
                onClick={() => change({ followTheme: hue === null, hue: hue ?? plan.hue, tint: 55 })}
              >
                <span
                  className="pl-sample"
                  style={paper({
                    followTheme: hue === null,
                    hue: hue ?? plan.hue,
                    tint: selected ? plan.tint : 55,
                  })}
                >
                  {hue === null ? <Palette size={16} /> : selected && <Check size={16} />}
                </span>
              </IconButton>
            );
          })}
        </SegmentedControl>
        <details>
          <summary className="cursor-pointer rounded-lg py-2 text-xs text-[var(--ink-soft)]">
            Ajustar el papel
          </summary>
          <Tone value={plan.hue} set={(hue) => change({ hue, followTheme: false })} />
          <label className="pl-range">
            Tinte
            <ScaleSlider label="Tinte"
              min={0}
              max={100}
              value={plan.tint}
              change={(next) => change({ tint: next })}
            />
            {plan.tint}%
          </label>
        </details>
        {creating ? (
          <div>
            {steps.map((t) => (
              <div key={t.id} className="flex items-center justify-between">
                {t.label}
                <IconButton
                  aria-label={'Quitar ' + t.label}
                  onClick={() => change({ stages: [{ ...first, steps: steps.filter((a) => a !== t) }] })}
                >
                  ×
                </IconButton>
              </div>
            ))}
            <Input
              placeholder="Añadir paso (opcional)…"
              maxLength={240}
              value={text}
              onChange={(e) => type(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
                e.preventDefault();
                change({ stages: withDraft() });
                type('');
              }}
            />
          </div>
        ) : (
          <>
            <p>Al tocar un cuadrito</p>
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
          </>
        )}
        <div className="flex items-center justify-between">
          {remove && (
            <Button onClick={() => (deleting ? remove() : confirm(true))}>
              {deleting ? 'Confirmar eliminación' : 'Eliminar plan'}
            </Button>
          )}
          <Button
            className="pl-primary ml-auto"
            disabled={!plan.title.trim()}
            onClick={() =>
              save({ ...plan, stages: creating ? withDraft() : plan.stages, title: plan.title.trim() })
            }
          >
            {creating ? 'Crear plan' : 'Guardar'}
          </Button>
        </div>
      </div>
      {search && <Picker choose={(favorite) => change({ favorite })} close={() => open(false)} />}
    </BottomSheet>
  );
}
