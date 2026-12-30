import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CalendarRange,
  MessageCircle,
  Pencil,
  Plus,
} from 'lucide-react';
import type { Campus, CampusLink, ClassSlot } from '@laifos/core';
import { useWorkspaceHeader } from '../../components/layout/WorkspaceHeaderContext';
import { Button, IconButton } from '../../components/ui/Controls';
import { activeCourseTasks, normalizeCourseKey, uniqueCourses } from '../plans/taskDates';
import { useToday } from '../schedule/useToday';
import { TodaySheet } from '../today/TodaySheet';
import { useDayTools } from '../today/useDayTools';
import { CampusLinkSheet } from './CampusLinkSheet';
import { ClassSlotSheet } from './ClassSlotSheet';
import { NextClass } from './NextClass';
import { ScheduleAsk } from './ScheduleAsk';
import { TermEditor } from './TermEditor';
import { TermSummary } from './TermSummary';
import { WeeklyTimetable, type TimetableMode } from './WeeklyTimetable';
import { getLiveSchedule } from './campusSchedule';
import { exampleClasses } from './mocks/schedule';
import { useNowMinutes } from './useNowMinutes';
import './university.css';

type SheetState =
  | { kind: 'class'; slot: ClassSlot; existing: boolean }
  | { kind: 'link'; link: CampusLink; existing: boolean }
  | { kind: 'term' }
  | { kind: 'ask'; classes: ClassSlot[] }
  | null;

interface UniversityViewProps {
  tasks?: import('./CourseTasks').CourseTasksProps;
  onAsk: (text: string) => void;
  dayTools?: ReturnType<typeof useDayTools>;
}

export function UniversityView(props: UniversityViewProps) {
  if (props.dayTools) {
    return <UniversityContent {...props} dayTools={props.dayTools} />;
  }
  return <VaultUniversityView {...props} />;
}

function VaultUniversityView(props: UniversityViewProps) {
  const dayTools = useDayTools(true);
  return <UniversityContent {...props} dayTools={dayTools} />;
}

function UniversityContent({
  dayTools,
  onAsk,
  tasks,
}: Omit<UniversityViewProps, 'dayTools'> & {
  dayTools: ReturnType<typeof useDayTools>;
}) {
  const { data, busy, error, retry, write } = dayTools;
  const today = useToday();
  const nowMin = useNowMinutes();
  const [sheet, setSheet] = useState<SheetState>(null);
  const [editingLinks, setEditingLinks] = useState(false);
  const [mode, setMode] = useState<TimetableMode>('Horas');

  const [example, preview] = useState<ClassSlot[]>();
  const campus: Pick<Campus, 'classes' | 'links'> = example
    ? { classes: example, links: [] }
    : data?.campus ?? { classes: [], links: [] };
  const term = example ? undefined : data?.term;
  const live = getLiveSchedule(campus.classes, today, nowMin, term);

  const existingCourses = useMemo(
    () => uniqueCourses(campus.classes, example ? undefined : tasks?.list),
    [campus.classes, example, tasks?.list],
  );
  const focusSlot = (live.current ?? live.nextToday ?? live.nextUpcoming)?.slot;
  const focusTaskCount = useMemo(() => {
    if (example || !focusSlot || !tasks?.list.length) return 0;
    const grouped = activeCourseTasks(tasks.list, today);
    return grouped.get(normalizeCourseKey(focusSlot.title))?.length ?? 0;
  }, [example, focusSlot, tasks?.list, today]);

  function openNewClass(day = live.todayDay, presetTitle = '') {
    setSheet({
      kind: 'class',
      existing: false,
      slot: {
        id: crypto.randomUUID(),
        title: presetTitle,
        day,
        start: '08:00',
        end: '10:00',
        room: '',
        teacher: '',
      },
    });
  }

  function openNewLink() {
    setSheet({
      kind: 'link',
      existing: false,
      link: { id: crypto.randomUUID(), title: '', url: '' },
    });
  }

  async function saveCampusSchedule(next: Pick<Campus, 'classes' | 'links'>): Promise<boolean> {
    const sorted = {
      classes: [...next.classes].sort((a, b) => a.day - b.day || a.start.localeCompare(b.start)),
      links: next.links,
    };
    if (example) {
      preview(sorted.classes);
      return true;
    }
    return write('campus', {
      ...sorted,
      id: 'campus-private',
      updatedAt: new Date().toISOString(),
    });
  }

  useWorkspaceHeader({
    breadcrumbs: [{ id: 'university', label: 'Universidad' }],
    actions: campus.classes.length > 0 && (
      <Button
        variant="primary"
        disabled={!data}
        className="inline-flex h-8 items-center gap-1.5"
        onClick={() => openNewClass()}
      >
        <Plus size={15} />
        Clase
      </Button>
    ),
  });

  const hasContent =
    campus.classes.length > 0 ||
    (!example && Boolean(tasks?.list.some((item) => item.course && !item.deletedAt)));

  return (
    <div className="workspace-page mx-auto max-w-4xl space-y-6 pb-24 md:pb-8">
      <header className="workspace-header md:!hidden">
        <h1 className="workspace-title">Universidad</h1>
        {campus.classes.length > 0 && <Button
          variant="primary"
          disabled={!data}
          className="workspace-action inline-flex items-center gap-1.5"
          onClick={() => openNewClass()}
        >
          <Plus size={16} />
          Clase
        </Button>}
      </header>

      {error && !sheet && (
        <div role="alert" className="flex items-center gap-2 text-xs text-[var(--danger)]">
          <span>{error}</span>
          <Button variant="quiet" onClick={retry}>
            Reintentar
          </Button>
        </div>
      )}

      {example && (
        <div className="flex items-center justify-between gap-2 text-xs text-[var(--ink-soft)]">
          <span>Ejemplo sin guardar</span>
          <Button variant="quiet" onClick={() => preview(undefined)}>
            Salir del ejemplo
          </Button>
        </div>
      )}

      <NextClass
        example={() => preview(exampleClasses)}
        live={live}
        ready={!!data}
        taskCount={focusTaskCount}
        onOpenSubjects={hasContent ? () => setMode('Materias') : undefined}
        add={() => openNewClass()}
        edit={(slot) => setSheet({ kind: 'class', slot, existing: true })}
      />

      {hasContent && (
        <WeeklyTimetable
          key={example ? 'example' : 'saved'}
          classes={campus.classes}
          today={today}
          tasks={example ? undefined : tasks}
          todayDay={live.todayDay}
          nowMin={nowMin}
          currentSlotId={live.current?.slot.id}
          mode={mode}
          onModeChange={setMode}
          onEditSlot={(slot) => setSheet({ kind: 'class', slot, existing: true })}
          onAddSlot={openNewClass}
        />
      )}

      {!example && data && (
        <div className="border-t border-[var(--line)] pt-3">
          <Button
            className="uni-row -mx-2 block w-[calc(100%+1rem)] cursor-pointer px-2 py-2.5 text-left"
            onClick={() => setSheet({ kind: 'term' })}
          >
            {term ? (
              <TermSummary term={term} today={today} />
            ) : (
              <span className="inline-flex items-center gap-2 text-sm font-medium text-[var(--ink)]">
                <CalendarRange size={16} className="text-[var(--accent)]" />
                Fechas del semestre y cortes
              </span>
            )}
          </Button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--line)] pt-4" aria-label="Enlaces rápidos">
        {campus.links.map((link) => (
          <div key={link.id} className="inline-flex items-center rounded-full bg-[var(--bg-inset)]">
            <a
              href={link.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-9 items-center gap-1 wrap-anywhere rounded-full px-3.5 text-xs font-medium text-[var(--ink)] transition-opacity hover:opacity-80"
            >
              {link.title}
              <ArrowUpRight size={12} className="text-[var(--ink-soft)]" />
            </a>
            {editingLinks && (
              <IconButton
                variant="compact"
                aria-label={`Editar ${link.title}`}
                className="mr-1"
                onClick={() => setSheet({ kind: 'link', link, existing: true })}
              >
                <Pencil size={12} />
              </IconButton>
            )}
          </div>
        ))}
        {!example && (
          <Button
            variant="quiet"
            disabled={!data}
            className="inline-flex min-h-9 items-center gap-1 px-3 text-xs"
            onClick={openNewLink}
          >
            <Plus size={13} />
            Enlace
          </Button>
        )}
        {campus.links.length > 0 && (
          <Button variant="quiet" className="min-h-9 px-2.5 text-xs" onClick={() => setEditingLinks((v) => !v)}>
            {editingLinks ? 'Listo' : 'Editar'}
          </Button>
        )}
        {!!campus.classes.length && (
          <Button
            variant="quiet"
            className="ml-auto inline-flex items-center gap-1.5"
            onClick={() => setSheet({ kind: 'ask', classes: campus.classes })}
          >
            <MessageCircle size={14} />
            Preguntar a la IA
          </Button>
        )}
      </div>

      {sheet?.kind === 'ask' && <ScheduleAsk classes={sheet.classes} close={() => setSheet(null)} ask={onAsk} />}

      {sheet?.kind === 'class' && (
        <ClassSlotSheet
          initial={sheet.slot}
          existing={sheet.existing}
          existingCourses={existingCourses}
          busy={busy}
          onClose={() => setSheet(null)}
          onSave={async (slots) => {
            const withoutEdited = sheet.existing
              ? campus.classes.filter((c) => c.id !== sheet.slot.id)
              : campus.classes;
            return saveCampusSchedule({
              classes: [...withoutEdited, ...slots],
              links: campus.links,
            });
          }}
          onDelete={
            sheet.existing
              ? () =>
                  saveCampusSchedule({
                    classes: campus.classes.filter((c) => c.id !== sheet.slot.id),
                    links: campus.links,
                  })
              : undefined
          }
        />
      )}

      {sheet?.kind === 'link' && (
        <CampusLinkSheet
          initial={sheet.link}
          existing={sheet.existing}
          busy={busy}
          onClose={() => setSheet(null)}
          onSave={async (savedLink) => {
            const rest = campus.links.filter((l) => l.id !== sheet.link.id);
            return saveCampusSchedule({
              classes: campus.classes,
              links: [...rest, savedLink],
            });
          }}
          onDelete={
            sheet.existing
              ? () =>
                  saveCampusSchedule({
                    classes: campus.classes,
                    links: campus.links.filter((l) => l.id !== sheet.link.id),
                  })
              : undefined
          }
        />
      )}

      {sheet?.kind === 'term' && (
        <TodaySheet title="Semestre y cortes" close={() => { if (!busy) setSheet(null); }}>
          <TermEditor
            today={today}
            term={term}
            stage={data?.stage}
            busy={busy}
            save={async (value) => {
              if (await write('term', value)) setSheet(null);
            }}
          />
          {error && <p role="alert" className="text-xs text-[var(--danger)]">{error}</p>}
        </TodaySheet>
      )}
    </div>
  );
}
