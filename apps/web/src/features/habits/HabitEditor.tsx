import { normalizeHabitAnchors } from '@laifos/core';
import { SchedulePicker } from '../schedule/SchedulePicker';
import { HabitAnchorsFields } from './HabitAnchorsFields';
import { habitDates, habitTiming } from './habitDates';
import { useSheetMotion } from '../../components/ui/hooks/useSheetMotion';
import { SegmentedControl, Chip, Input, Button } from '../../components/ui/Controls';
import { PanelModal, ModalClose, ModalTitle } from '../../components/ui/Modal';
import { useState } from 'react';
import { motion } from 'motion/react';
import { Check, Pin, X } from 'lucide-react';
import {
  type Habit,
  type HabitDraft,
  type HabitKind,
} from './habits';
import { TimePicker } from '../../components/ui/TimePicker';

interface Props {
  habit?: Habit;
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

export function HabitEditor({ habit, initialKind, full, hint, close, pause, remove, save }: Props) {
  const [kind, setKind] = useState<HabitKind>(habit?.kind ?? initialKind);
  const [label, setLabel] = useState(habit?.label ?? '');
  const [success, setSuccess] = useState(habit?.successDefinition ?? '');
  const [minimal, setMinimal] = useState(habit?.minimalDefinition ?? '');
  const [contextNote, setContextNote] = useState(habit?.contextNote ?? '');
  const [whyWant, setWhyWant] = useState<string[]>(habit?.whyWant?.length ? habit.whyWant : ['']);
  const [whyAvoid, setWhyAvoid] = useState<string[]>(habit?.whyAvoid?.length ? habit.whyAvoid : ['']);
  const [colors, setColors] = useState([habit?.fullLeafHue ?? 148, habit?.minimalLeafHue ?? 86]);
  const [plus, setPlus] = useState(habit?.positiveLabel ?? '');
  const [minus, setMinus] = useState(habit?.negativeLabel ?? '');
  const [timing, schedule] = useState(() => habit && habitTiming(habit));
  const days = timing?.repeat?.kind === 'weekdays' ? timing.repeat.days : [];
  const [reminder, setReminder] = useState(habit?.reminder);
  const [pinned, setPinned] = useState(!full && (habit?.pinnedInHoy ?? true));
  const [warn, setWarn] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const { panel } = useSheetMotion(close);
  const valid = label.trim();

  return (
    <PanelModal
      open={true}
      onClose={close}
      backdrop="fixed inset-0 z-[100] bg-[oklch(10%_0_0_/_40%)]"
      className="fixed inset-x-0 bottom-0 z-[101] mx-auto max-w-md outline-none sm:inset-y-0 sm:my-auto sm:h-fit"
    >
      <motion.form
        {...panel}
        className="flex max-h-[94dvh] flex-col rounded-t-[var(--radius-outer)] bg-[var(--bg-elevated)] p-5 text-sm sm:rounded-[var(--radius-outer)] sm:p-6 [&_button]:cursor-pointer"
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
        <div data-sheet-grip className="grid h-7 shrink-0 touch-none place-items-center sm:hidden">
          <span className="h-1 w-10 rounded-full bg-[var(--ink-faint)]" />
        </div>
        <div data-sheet-grip className="flex items-center justify-between">
          <ModalTitle className="text-lg font-semibold">
            {habit ? 'Editar hábito' : 'Plantar árbol'}
          </ModalTitle>
          <ModalClose aria-label="Cerrar" className="grid size-11 place-items-center rounded-full">
            <X size={18} />
          </ModalClose>
        </div>
        <div className="-mx-1 space-y-3 overflow-y-auto overscroll-contain px-1 py-2">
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
          <fieldset>
            <legend className="text-xs">Colores de las hojas</legend>
            <div className="flex gap-2">
              {[[148,86],[198,140],[235,190],[305,255],[355,45],[40,85]].map(([a,b], i) =>
                <Chip key={a} type="button" aria-pressed={colors[0] === a && colors[1] === b}
                  aria-label={['Bosque','Laguna','Cielo','Lavanda','Rosa','Otoño'][i]}
                  className="grid size-11 place-items-center rounded-full aria-pressed:bg-[var(--bg-inset)]"
                  onClick={() => setColors([a,b])}>
                  <span className="size-6 rotate-45 rounded-full" style={{
                    background: `linear-gradient(oklch(68% .13 ${a}) 50%, oklch(81% .09 ${b}) 50%)`,
                  }} />
                </Chip>)}
            </div>
          </fieldset>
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
        <footer className="safe-bottom flex items-center gap-2 border-t border-[var(--line)] pt-3 text-xs sm:pb-0!">
          {habit && (
            <>
              <Button
                type="button"
                onClick={confirm ? () => setConfirm(false) : pause}
                className="h-11 rounded-xl px-2"
              >
                {confirm ? 'Cancelar' : habit.paused ? 'Reactivar' : 'Pausar'}
              </Button>
              <Button
                type="button"
                onClick={confirm ? remove : () => setConfirm(true)}
                className={`h-11 rounded-xl px-2 ${confirm ? 'font-medium text-[var(--danger)]' : 'text-[var(--ink-soft)]'}`}
              >
                {confirm ? 'Sí, eliminar' : 'Eliminar'}
              </Button>
            </>
          )}
          <Button
            type="submit"
            disabled={!valid}
            className="ml-auto h-11 rounded-full bg-[var(--accent)] px-5 font-semibold text-[var(--accent-ink)] disabled:opacity-40"
          >
            Guardar
          </Button>
        </footer>
      </motion.form>
    </PanelModal>
  );
}
