import { lazy, Suspense, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Clock, Pencil, Pin, X } from 'lucide-react';
import { Button, IconButton } from '../../components/ui/Controls';
import { useFocusWorkspace } from '../../components/layout/FocusWorkspaceLayout';
import { describe } from '../schedule/calendar';
import { habitDates, habitTiming } from './habitDates';
import { dayKey, type Habit, type RecordAction } from './habits';
import { Canopy } from './Canopy';
import { Roots } from './Roots';
import { LeafActions } from './LeafActions';
import { createRoot } from './rootHelpers';
import { color, leafFor } from './leaves';
import type { HabitRootAiContext } from './rootIdeas';

const StartBridgeSheet = lazy(() =>
  import('./StartBridgeSheet').then((m) => ({ default: m.StartBridgeSheet })),
);

interface Props {
  habit: Habit;
  ai?: HabitRootAiContext;
  onEdit: () => void;
  onPin: () => void;
  record: (date: string, action: RecordAction) => void;
  update: (patch: Partial<Habit>) => void;
}

const icon = 'grid size-11 shrink-0 place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-inset)]';

export function HabitRow({ habit, ai, onEdit, onPin, record, update }: Props) {
  const { isDesktop, openMobile } = useFocusWorkspace();
  const [picked, setPicked] = useState<string>();
  const [selectedRootId, setSelectedRootId] = useState<string>();
  const [weekOffset, setWeekOffset] = useState(0);
  const [bridgeOpen, setBridgeOpen] = useState(false);
  const [plantingRequest, setPlantingRequest] = useState<{
    date: string;
    kind: 'full' | 'minimal';
    token: number;
  } | null>(null);
  const [rootPulseKey, setRootPulseKey] = useState(0);
  const today = dayKey();
  const timing = habitTiming(habit);
  const success = habit.successDefinition || habit.positiveLabel;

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
      : `${new Date(visibleDays[0]).toLocaleDateString('es', { day: 'numeric', month: 'short' })} – ${new Date(visibleDays[6]).toLocaleDateString('es', { day: 'numeric', month: 'short' })}`;

  return (
    <article className="min-w-0 wrap-anywhere">
      <header className="mb-3 flex min-h-11 items-center gap-4">
        {isDesktop ? (
          <h2 className="min-w-0 flex-1 text-xl font-semibold tracking-tight">{habit.label}</h2>
        ) : (
          <button
            type="button"
            onClick={openMobile}
            aria-haspopup="dialog"
            className="inline-flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left text-xl font-semibold tracking-tight text-[var(--ink)]"
          >
            <span className="truncate">{habit.label}</span>
            <ChevronDown size={18} className="shrink-0 text-[var(--ink-soft)]" />
          </button>
        )}
        <div className="flex gap-2">
          <IconButton className={icon} aria-pressed={habit.pinnedInHoy} onClick={onPin}
            aria-label={habit.pinnedInHoy ? 'Quitar de Hoy' : 'Mostrar en Hoy'}>
            <Pin size={17} className={habit.pinnedInHoy ? 'fill-current text-[var(--accent)]' : ''}/>
          </IconButton>
          <IconButton className={icon} onClick={onEdit} aria-label="Editar árbol"><Pencil size={16}/></IconButton>
        </div>
      </header>
      <Canopy
        habit={habit}
        selectedDate={picked}
        onSelectLeaf={(date) => setPicked((prev) => (prev === date ? undefined : date))}
        onRemoveLeaf={(date) => record(date, 'undo')}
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
      />
      {picked && picked !== today && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 border-y border-[var(--line)] py-3 text-xs">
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
        <LeafActions habit={habit} record={action => handleLeafAction(today, action)}/>
      </div>
      {!leafFor(habit.log[today]) && (success || habit.minimalDefinition) &&
        <div className="mt-2 flex flex-wrap justify-center gap-x-5 gap-y-1 text-xs text-[var(--ink-soft)]">
          {success && <span>Completa — {success}</span>}
          {habit.minimalDefinition && <span>Mínima — {habit.minimalDefinition}</span>}
        </div>}
      <div className="mt-2 flex justify-center">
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
          if (roots.some((r) => r.status === 'working' && !prevWorking.has(r.id))) {
            setRootPulseKey((n) => n + 1);
          }
          update({ roots });
          if (friction) record(today, { friction });
        }}
      />
      <details className="mt-4 text-xs text-[var(--ink-soft)]">
        <summary className="group flex min-h-11 w-fit cursor-pointer list-none items-center gap-2 rounded-lg">
          <ChevronDown size={14} className="group-open:rotate-180"/> Historial de hojas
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
        <p className="mt-2 text-[11px] text-[var(--ink-faint)]">
          Toca cualquier día (o una hoja del árbol) para cambiarla o quitarla.
        </p>
      </details>
    </article>
  );
}
