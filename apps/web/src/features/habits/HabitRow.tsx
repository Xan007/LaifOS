import { AnimatePresence } from 'motion/react';
import { lazy, Suspense, useState } from 'react';
import { canSowNextGeneration, type HabitGeneration } from '@laifos/core';
import { ChevronDown, ChevronLeft, ChevronRight, Clock, Pencil, Pin, X } from 'lucide-react';
import { Button, IconButton } from '../../components/ui/Controls';
import { useWorkspaceShell } from '../../components/layout/WorkspaceHeaderContext';
import { playLeafPlant, triggerHaptic } from '../../lib/sound-haptics';
import { civil, describe } from '../schedule/calendar';
import { habitDates, habitTiming } from './habitDates';
import { dayKey, type Habit, type RecordAction } from './habits';
import { LeafRegister, type LeafTarget } from './LeafEditPopover';
import { Canopy } from './Canopy';
import { Roots } from './Roots';
import { LeafActions } from './LeafActions';
import { RebirthSheet, type RebirthChoice } from './RebirthSheet';
import { createRoot } from './rootHelpers';
import { color, currentGenerationLeaves, lastCompletedDate, leafFor, leaves } from './leaves';
import { leafHues, speciesFor } from './species';
import type { HabitRootAiContext } from './rootIdeas';

const StartBridgeSheet = lazy(() =>
  import('./StartBridgeSheet').then((m) => ({ default: m.StartBridgeSheet })),
);

interface Props {
  habit: Habit;
  ai?: HabitRootAiContext;
  onEdit: () => void;
  onPin: () => void;
  onOpenMobileList?: () => void;
  record: (date: string, action: RecordAction) => void;
  update: (patch: Partial<Habit>) => void;
}

const icon = 'grid size-11 shrink-0 place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-inset)]';

export function HabitRow({ habit, ai, onEdit, onPin, onOpenMobileList, record, update }: Props) {
  const { isDesktop } = useWorkspaceShell();
  const [target, open] = useState<LeafTarget>();
  const [picked, setPicked] = useState<string>();
  const [selectedRootId, setSelectedRootId] = useState<string>();
  const [weekOffset, setWeekOffset] = useState(0);
  const [bridgeOpen, setBridgeOpen] = useState(false);
  const [rebirthOpen, setRebirthOpen] = useState(false);
  const [plantingRequest, setPlantingRequest] = useState<{
    date: string;
    kind: 'full' | 'minimal';
    token: number;
  } | null>(null);
  const [rootPulseKey, setRootPulseKey] = useState(0);
  const today = dayKey();
  const timing = habitTiming(habit);
  const success = habit.successDefinition || habit.positiveLabel;
  const activeLeaves = currentGenerationLeaves(habit);
  const totalLeaves = leaves(habit).length;
  const sownToday = Boolean(lastCompletedDate(habit) && lastCompletedDate(habit)! >= civil());

  const handleSowNextGeneration = (choice: RebirthChoice) => {
    if (!canSowNextGeneration(activeLeaves.length)) return;
    const currentSpecies = speciesFor(habit);
    const [currentFullHue, currentMinimalHue] = leafHues(habit, currentSpecies);
    const fullCount = activeLeaves.filter((l) => l.type === 'full').length;
    const lastLeafDate = civil(new Date(activeLeaves[activeLeaves.length - 1].date));
    const nextGen: HabitGeneration = {
      id: typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `gen-${Date.now()}`,
      species: currentSpecies,
      fullLeafHue: currentFullHue,
      minimalLeafHue: currentMinimalHue,
      completedDate: lastLeafDate,
      completedAt: new Date().toISOString(),
      leafCount: activeLeaves.length,
      fullCount,
      minimalCount: activeLeaves.length - fullCount,
      note: choice.note,
    };
    update({
      generations: [...(habit.generations ?? []), nextGen],
      species: choice.species,
      fullLeafHue: choice.fullLeafHue,
      minimalLeafHue: choice.minimalLeafHue,
    });
    triggerHaptic('medium');
    playLeafPlant('full');
    setRebirthOpen(false);
  };

  const handleLeafAction = (date: string, action: RecordAction) => {
    const existingLeaf = leafFor(habit.log[date]);
    if (!existingLeaf && (action === 'pos' || action === 'minimal')) {
      setPlantingRequest({
        date,
        kind: action === 'minimal' ? 'minimal' : 'full',
        token: Date.now(),
      });
      return;
    }
    record(date, action);
  };

  const weekStartOffset = weekOffset * 7 - 6;
  const visibleDays = Array.from({ length: 7 }, (_, i) => dayKey(weekStartOffset + i));
  const rangeLabel =
    weekOffset === 0
      ? 'Últimos 7 días'
      : `${new Date(visibleDays[0]).toLocaleDateString('es', { day: 'numeric', month: 'short' })} al ${new Date(visibleDays[6]).toLocaleDateString('es', { day: 'numeric', month: 'short' })}`;

  return (
    <article className="min-w-0 wrap-anywhere">
      {!isDesktop && (
        <header className="mb-3 flex min-h-11 items-center gap-4">
          <button
            type="button"
            onClick={onOpenMobileList}
            aria-haspopup="dialog"
            className="inline-flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left text-xl font-semibold tracking-tight text-[var(--ink)]"
          >
            <span className="truncate">{habit.label}</span>
            <ChevronDown size={18} className="shrink-0 text-[var(--ink-soft)]" />
          </button>
          <div className="flex gap-2">
            <IconButton className={icon} aria-pressed={habit.pinnedInHoy} onClick={onPin}
              aria-label={habit.pinnedInHoy ? 'Quitar de Hoy' : 'Mostrar en Hoy'}>
              <Pin size={17} className={habit.pinnedInHoy ? 'fill-current text-[var(--accent)]' : ''}/>
            </IconButton>
            <IconButton className={icon} onClick={onEdit} aria-label="Editar árbol"><Pencil size={16}/></IconButton>
          </div>
        </header>
      )}
      <Canopy
        habit={habit}
        selectedDate={picked}
        onSelectLeaf={(date, anchor) => open({ date, anchor })}
        selectedRootId={selectedRootId}
        onSelectRoot={(id) => {
          setSelectedRootId((prev) => (prev === id ? undefined : id));
          document.getElementById(`root-${id}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }}
        rootPulseKey={rootPulseKey}
        plantingRequest={plantingRequest}
        onPlantCommit={(date, kind, slotId) => {
          setPlantingRequest(null);
          record(date, { leaf: kind, slotId });
        }}
        onPlantCancel={() => setPlantingRequest(null)}
        onRequestRebirth={() => setRebirthOpen(true)}
      />
      <AnimatePresence>
        {rebirthOpen && (
          <RebirthSheet
            habit={habit}
            leafCount={activeLeaves.length}
            generationNumber={(habit.generations?.length ?? 0) + 1}
            totalHistoricalLeaves={totalLeaves}
            close={() => setRebirthOpen(false)}
            sow={handleSowNextGeneration}
          />
        )}
      </AnimatePresence>
      {picked && picked !== today && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 py-3 text-xs">
          <span className="font-medium text-[var(--ink)]">
            {new Date(picked).toLocaleDateString('es', { weekday: 'short', day: 'numeric', month: 'long' })}
          </span>
          <LeafActions habit={habit} date={picked} record={action => handleLeafAction(picked, action)}/>
          <IconButton
            aria-label="Cerrar día seleccionado"
            onClick={() => setPicked(undefined)}
            className="grid size-9 place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-inset)]"
          >
            <X size={14} />
          </IconButton>
        </div>
      )}
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        {sownToday ? (
          <p className="text-center text-xs text-[var(--ink-soft)]">
            Tu nuevo brote ya está listo. Mañana podrás plantar su primera hoja.
          </p>
        ) : (
          <LeafActions habit={habit} record={action => handleLeafAction(today, action)}/>
        )}
      </div>
      <LeafRegister habit={habit} open={open} target={target} record={record}/>
      {!leafFor(habit.log[today]) && (success || habit.minimalDefinition) &&
        <details className="text-center text-xs text-[var(--ink-soft)]">
          <summary className="inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-xl px-2">
            ¿Qué cuenta como hoja?<ChevronDown size={13}/>
          </summary>
          <div className="flex flex-wrap justify-center gap-x-5 gap-y-1">
          {success && <span><strong>Completa</strong> {success}</span>}
          {habit.minimalDefinition && <span><strong>Mínima</strong> {habit.minimalDefinition}</span>}
          </div>
        </details>}
      <div className="flex justify-center">
        <Button
          type="button"
          onClick={() => setBridgeOpen(true)}
          className="inline-flex min-h-10 items-center justify-center rounded-full px-4 text-xs font-medium text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
        >
          Me cuesta empezar
        </Button>
      </div>
      {bridgeOpen && (
        <Suspense fallback={null}>
          <StartBridgeSheet
            open={bridgeOpen}
            habit={habit}
            ai={ai}
            onClose={() => setBridgeOpen(false)}
            onUpdateAnchors={(anchors) => update(anchors)}
            onRecordLeaf={(leaf) => record(today, leaf)}
            onSaveFrictionRoot={(text) => {
              const nextRoot = createRoot('friction', text);
              setRootPulseKey(n => n + 1);
              update({ roots: [...(habit.roots ?? []), nextRoot] });
              record(today, { friction: nextRoot.text });
            }}
          />
        </Suspense>
      )}
      <Roots
        habit={habit}
        ai={ai}
        roots={habit.roots ?? []}
        selectedRootId={selectedRootId}
        onSelectRoot={setSelectedRootId}
        onSaveContextNote={(contextNote) => update({ contextNote })}
        save={(roots, friction) => {
          const prevWorking = new Set((habit.roots ?? []).filter((r) => r.status === 'working').map((r) => r.id));
          if (roots.length > (habit.roots?.length ?? 0) || roots.some((r) => r.status === 'working' && !prevWorking.has(r.id))) {
            setRootPulseKey((n) => n + 1);
          }
          update({ roots });
          if (friction) record(today, { friction });
        }}
      />
      <details className="mt-4 text-xs text-[var(--ink-soft)]">
        <summary className="group flex min-h-11 w-fit cursor-pointer list-none items-center gap-2 rounded-lg">
          <ChevronDown size={14} className="group-open:rotate-180"/> Vista semanal
        </summary>
        {(timing || habit.reminder) && (
          <div className="mb-3 flex flex-wrap items-center gap-3">
            {timing && <span>{describe(timing, habitDates(habit))}</span>}
            {habit.reminder && <span className="inline-flex items-center gap-1"><Clock size={13}/>{habit.reminder}</span>}
          </div>
        )}
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="font-medium text-[var(--ink)]">{rangeLabel}</span>
          <div className="flex items-center gap-1">
            <IconButton
              aria-label="Semana anterior"
              onClick={() => setWeekOffset((w) => w - 1)}
              className="grid size-9 place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-inset)]"
            >
              <ChevronLeft size={16} />
            </IconButton>
            <IconButton
              aria-label="Semana siguiente"
              disabled={weekOffset >= 0}
              onClick={() => setWeekOffset((w) => Math.min(0, w + 1))}
              className="grid size-9 place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] disabled:opacity-35"
            >
              <ChevronRight size={16} />
            </IconButton>
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1">
          {visibleDays.map((day) => {
            const leaf = leafFor(habit.log[day]);
            const negative = habit.log[day]?.filter(mark => mark === 'neg').length;
            return (
              <Button
                key={day}
                className="min-h-11 rounded-xl px-1 text-[11px] aria-pressed:bg-[var(--bg-inset)] sm:text-xs"
                aria-pressed={picked === day}
                onClick={() => setPicked((prev) => (prev === day ? undefined : day))}
              >
                {new Date(day).toLocaleDateString('es', { weekday: 'short', day: 'numeric' })}
                <span className="mt-1 flex items-center justify-center gap-1">
                  <span className="size-2 rounded-full" style={{ background: leaf ? color(habit, leaf) : 'var(--line)' }}/>
                  {negative ? <span>−{negative}</span> : null}
                </span>
              </Button>
            );
          })}
        </div>
      </details>
    </article>
  );
}
