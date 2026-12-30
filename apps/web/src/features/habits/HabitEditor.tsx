import { LeafPalettePicker, SpeciesPicker } from './TreeFinish';
import { defaultPaletteFor, leafHues, speciesFor, type Species } from './species';
import { normalizeHabitAnchors } from '@laifos/core';
import { SchedulePicker } from '../schedule/SchedulePicker';
import { HabitAnchorsFields } from './HabitAnchorsFields';
import { habitDates, habitTiming } from './habitDates';
import { SegmentedControl, Chip, Input, Button } from '../../components/ui/Controls';
import { Sheet } from '../../components/ui/Sheet';
import { useId, useState } from 'react';
import { Check, Pin } from 'lucide-react';
import {
  type Habit,
  type HabitDraft,
  type HabitKind,
} from './habits';
import { TimePicker } from '../../components/ui/TimePicker';

interface Props {
  habit?: Habit;
  index?: number;
  initialKind: HabitKind;
  full: boolean;
  hint: string;
  close: () => void;
  pause: () => void;
  remove: () => void;
  save: (draft: HabitDraft) => void;
}

const input =
  'h-11 w-full min-w-0 rounded-xl bg-[var(--bg-inset)] px-3 text-base focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]';

const kinds = { positive: '+ Positivo', dual: '+/− Dual', negative: '− A evitar' };
function Choices<T extends string>({
  options,
  label,
  value,
  change,
}: {
  options: Record<T, string>;
  label: string;
  value: T;
  change: (key: T) => void;
}) {
  return (
    <SegmentedControl aria-label={label} className="flex gap-2">
      {(Object.keys(options) as T[]).map((key) => (
        <Chip
          type="button"
          key={key}
          variant="choice"
          aria-pressed={key === value}
          onClick={() => change(key)}
        >
          {options[key]}
        </Chip>
      ))}
    </SegmentedControl>
  );
}

export function HabitEditor({ index = 0, habit, initialKind, full, hint, close, pause, remove, save }: Props) {
  const [kind, setKind] = useState<HabitKind>(habit?.kind ?? initialKind);
  const [label, setLabel] = useState(habit?.label ?? '');
  const [success, setSuccess] = useState(habit?.successDefinition ?? '');
  const [minimal, setMinimal] = useState(habit?.minimalDefinition ?? '');
  const [contextNote, setContextNote] = useState(habit?.contextNote ?? '');
  const [whyWant, setWhyWant] = useState<string[]>(habit?.whyWant?.length ? habit.whyWant : ['']);
  const [whyAvoid, setWhyAvoid] = useState<string[]>(habit?.whyAvoid?.length ? habit.whyAvoid : ['']);
  const [species, setSpecies] = useState<Species>(() => (speciesFor(habit ?? { id: String(index) })));
  const [colors, setColors] = useState(() => leafHues(habit, species));
  const [colorTouched, setColorTouched] = useState(Boolean(habit));
  const handleSpeciesChange = (next: Species) => {
    setSpecies(next);
    if (!colorTouched) {
      const [fullHue, minHue] = defaultPaletteFor(next);
      setColors([fullHue, minHue]);
    }
  };
  const [plus, setPlus] = useState(habit?.positiveLabel ?? '');
  const [minus, setMinus] = useState(habit?.negativeLabel ?? '');
  const [timing, schedule] = useState(() => habit && habitTiming(habit));
  const days = timing?.repeat?.kind === 'weekdays' ? timing.repeat.days : [];
  const [reminder, setReminder] = useState(habit?.reminder);
  const [pinned, setPinned] = useState(!full && (habit?.pinnedInHoy ?? true));
  const [warn, setWarn] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const formId = useId();
  const valid = label.trim();

  return (
    <Sheet open label={habit ? 'Editar hábito' : 'Plantar árbol'} onClose={close}
      footer={(
        <div className="app-sheet-actions">
          {habit && (
            <div className="app-sheet-actions-start flex items-center gap-1">
              <Button
                type="button"
                variant="quiet"
                onClick={confirm ? () => setConfirm(false) : pause}
              >
                {confirm ? 'Cancelar' : habit.paused ? 'Reactivar' : 'Pausar'}
              </Button>
              <Button
                type="button"
                variant={confirm ? 'danger' : 'quiet'}
                onClick={confirm ? remove : () => setConfirm(true)}
              >
                {confirm ? 'Sí, eliminar' : 'Eliminar'}
              </Button>
            </div>
          )}
          <Button
            type="submit" form={formId}
            variant="primary"
            disabled={!valid}
            className="disabled:opacity-40"
          >
            Guardar
          </Button>
        </div>
      )}
    >
      <form id={formId} className="text-sm [&_button]:cursor-pointer"
        onSubmit={(event) => {
          event.preventDefault();
          if (valid)
            save({
              label: label.trim(),
              successDefinition: success.trim(),
              minimalDefinition: minimal.trim(),
              contextNote: contextNote.trim() || undefined,
              whyWant: normalizeHabitAnchors(whyWant),
              whyAvoid: normalizeHabitAnchors(whyAvoid),
              species,
              fullLeafHue: colors[0],
              minimalLeafHue: colors[1],
              kind,
              rhythm: days.length ? 'weekly' : 'free',
              timing,
              days,
              reminder,
              pinnedInHoy: pinned,
              positiveLabel: kind === 'dual' ? plus.trim() || undefined : undefined,
              negativeLabel: kind === 'dual' ? minus.trim() || undefined : undefined,
            });
        }}
      >
        <div className="-mx-1 space-y-3 px-1 py-2">
          <Input
            aria-label="Nombre" maxLength={160}
            className={input}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Nombre del hábito"
          />
          <label className="block text-xs">Hoja completa
            <Input className={input + ' mt-1'} maxLength={240} value={success}
              onChange={e => setSuccess(e.target.value)} placeholder="¿Qué cuenta como un buen día?" />
          </label>
          <label className="block text-xs">Hoja mínima (opcional)
            <Input className={input + ' mt-1'} maxLength={240} value={minimal}
              onChange={e => setMinimal(e.target.value)} placeholder="Una versión para días pesados" />
          </label>
          <label className="block text-xs">Contexto de este árbol (opcional)
            <Input className={input + ' mt-1'} maxLength={400} value={contextNote}
              onChange={e => setContextNote(e.target.value)} placeholder="Ej. poco espacio, horarios o entorno" />
          </label>
          <details className="border-y border-[var(--line)] py-2">
            <summary className="cursor-pointer py-2 text-xs text-[var(--ink-soft)]">Por qué este hábito</summary>
            <div className="pt-2">
              <HabitAnchorsFields
                whyWant={whyWant}
                whyAvoid={whyAvoid}
                onChangeWant={setWhyWant}
                onChangeAvoid={setWhyAvoid}
              />
            </div>
          </details>
          <div className="space-y-4 border-b border-[var(--line)] py-3">
            <SpeciesPicker value={species} change={handleSpeciesChange} hue={colorTouched ? colors[0] : undefined} />
            <LeafPalettePicker
              kind={species}
              fullHue={colors[0]}
              minimalHue={colors[1]}
              onChange={(fullHue, minHue) => {
                setColorTouched(true);
                setColors([fullHue, minHue]);
              }}
            />
          </div>
          <details className="space-y-3">
            <summary className="cursor-pointer py-3 text-xs text-[var(--ink-soft)]">Tipo, horario y recordatorio</summary>
            <Choices label="Tipo" options={kinds} value={kind} change={setKind} />
            {kind === 'dual' && (
              <div className="grid grid-cols-2 gap-2">
                <Input
                  aria-label="Lado positivo"
                  className={input} maxLength={100}
                  value={plus}
                  onChange={(e) => setPlus(e.target.value)}
                  placeholder="+ Casera"
                />
                <Input
                  aria-label="A evitar"
                  className={input} maxLength={100}
                  value={minus}
                  onChange={(e) => setMinus(e.target.value)}
                  placeholder="− Chatarra"
                />
              </div>
            )}
            <div className="border-y border-[var(--line)] py-2">
              <SchedulePicker value={timing} change={schedule} history={habit && habitDates(habit)} />
            </div>
            <TimePicker value={reminder} change={setReminder} />
          </details>
          <Chip
            type="button"
            aria-pressed={pinned}
            onClick={() => (full ? setWarn(true) : setPinned(!pinned))}
            className="flex h-11 w-full items-center gap-2 rounded-xl"
          >
            <Pin size={15} />
            Mostrar en Hoy
            <span className="ml-auto grid size-6 place-items-center rounded-lg border border-[var(--ink-faint)] text-[var(--accent)]">
              {pinned && <Check size={16} />}
            </span>
          </Chip>
          {warn && (
            <p role="status" className="text-xs text-[var(--ink-soft)]">
              {hint}
            </p>
          )}
        </div>
      </form>
    </Sheet>
  );
}
