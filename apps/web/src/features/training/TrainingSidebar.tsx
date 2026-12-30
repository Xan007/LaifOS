import { groupRoutines } from '@laifos/core';
import { useMemo, useState } from 'react';
import { matchesExercise } from './discoveryCatalog';
import { motion, useReducedMotion } from 'motion/react';
import { BookOpen, ChevronRight, Dumbbell, Plus, Search, Timer } from 'lucide-react';
import {
  type CalisthenicsExercise,
  type SchedulingMode,
  type TrainingWikiNote,
  type WorkoutTemplate,
} from '@laifos/core';
import { Button, Input } from '../../components/ui/Controls';
import { useWorkspaceShell } from '../../components/layout/WorkspaceHeaderContext';
import { SPRING_TACTILE } from '../../lib/motion';

export type TrainingSidebarSection = 'routines' | 'exercises' | 'notes';

export function TrainingSidebar({
  section, onSectionChange, templates, selectedTemplateId, nextTemplateId, schedulingMode,
  onSelectTemplate, onHoverTemplate, onNewTemplate, onModeChange,
  exercises, selectedExerciseId, onSelectExercise, onNewExercise,
  notes, selectedNoteId, onSelectNote, onNewNote, onOpenMobileSection, onOpenTimerSetup, onSimulateShare, closeMobile,
}: {
  section: TrainingSidebarSection;
  onSectionChange: (next: TrainingSidebarSection) => void;
  templates: readonly WorkoutTemplate[];
  selectedTemplateId?: string;
  nextTemplateId?: string;
  schedulingMode: SchedulingMode;
  onSelectTemplate: (id: string) => void;
  onHoverTemplate: (id: string | null) => void;
  onNewTemplate: () => void;
  onModeChange: (mode: SchedulingMode) => void;
  exercises: readonly CalisthenicsExercise[];
  selectedExerciseId?: string;
  onSelectExercise: (id: string) => void;
  onNewExercise: () => void;
  notes: readonly TrainingWikiNote[];
  selectedNoteId?: string;
  onSelectNote: (id: string) => void;
  onNewNote: () => void;
  onOpenMobileSection?: (next: 'exercises' | 'notes') => void;
  onOpenTimerSetup?: () => void;
  onSimulateShare?: () => void;
  closeMobile: () => void;
}) {
  const reduced = useReducedMotion();
  const { isDesktop } = useWorkspaceShell();
  const [query, setQuery] = useState('');

  const filteredExercises = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return exercises;
    return exercises.filter((ex) => matchesExercise(ex, q));
  }, [exercises, query]);

  const tabs: Array<{ id: TrainingSidebarSection; label: string }> = [
    { id: 'routines', label: 'Rutinas' },
    { id: 'exercises', label: 'Ejercicios' },
    { id: 'notes', label: 'Apuntes' },
  ];
  const showSection = isDesktop ? section : 'routines';

  return (
    <div className="flex h-full min-w-0 flex-col gap-3">
      {isDesktop && (
        <div className="relative flex rounded-full bg-[var(--bg-inset)] p-0.5 text-[11px] font-medium">
          {tabs.map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSectionChange(item.id)}
                aria-pressed={active}
                className={`relative z-10 flex-1 cursor-pointer rounded-full py-1.5 transition-colors ${
                  active ? 'text-[var(--ink)]' : 'text-[var(--ink-faint)] hover:text-[var(--ink-soft)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="training-sidebar-tab"
                    transition={reduced ? { duration: 0 } : SPRING_TACTILE}
                    className="absolute inset-0 -z-10 rounded-full bg-[var(--bg-elevated)]"
                  />
                )}
                {item.label}
              </button>
            );
          })}
        </div>
      )}

      {showSection === 'routines' && (
        <div className="flex min-h-0 flex-1 flex-col gap-2">
          <div className="flex items-center justify-end px-1">
            <button
              type="button"
              onClick={() => { closeMobile(); onNewTemplate(); }}
              className="tr-press inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
            >
              <Plus size={13} /> Nueva rutina
            </button>
          </div>

          <ul className="space-y-0.5">
            {groupRoutines(templates, selectedTemplateId).map((tpl) => {
              const active = tpl.id === selectedTemplateId;
              const isMobility = tpl.kind === 'mobility';
              const isNext = !isMobility && schedulingMode === 'rotation' && tpl.id === nextTemplateId;
              return (
                <li key={tpl.id}>
                  <button
                    type="button"
                    aria-pressed={active}
                    onPointerEnter={(e) => {
                      if (e.pointerType === 'mouse' && window.matchMedia?.('(hover: hover)').matches) {
                        onHoverTemplate(tpl.id);
                      }
                    }}
                    onPointerLeave={() => onHoverTemplate(null)}
                    onClick={() => { onHoverTemplate(null); onSelectTemplate(tpl.id); closeMobile(); }}
                    className={`relative flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-2xl px-3 py-2 text-left transition-colors ${
                      active ? 'bg-[var(--bg-inset)] text-[var(--ink)]' : 'text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="truncate text-sm font-medium">{tpl.name}</span>
                      {isMobility ? (
                        <span className="shrink-0 text-[10px] font-normal text-[var(--ink-faint)]">
                          Movilidad
                        </span>
                      ) : isNext ? (
                        <span className="shrink-0 text-[10px] font-medium text-[var(--accent)]">
                          Siguiente
                        </span>
                      ) : null}
                    </span>
                    <span className="shrink-0 text-[11px] text-[var(--ink-faint)]">{tpl.exercises.length} ej.</span>
                  </button>
                </li>
              );
            })}
          </ul>

          {/* Mobile 1-tap jump to full-screen Ejercicios & Apuntes (zero duplicate lists) */}
          {!isDesktop && onOpenMobileSection && (
            <div className="space-y-0.5 border-t border-[var(--line)] pt-2">
              <button
                type="button"
                onClick={() => { closeMobile(); onOpenMobileSection('exercises'); }}
                className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-2xl px-3 py-2 text-left text-sm text-[var(--ink)] hover:bg-[var(--bg-inset)]"
              >
                <span className="inline-flex items-center gap-2.5">
                  <Dumbbell size={15} className="text-[var(--ink-soft)]" />
                  <span>Ejercicios</span>
                </span>
                <span className="inline-flex items-center gap-1 text-xs text-[var(--ink-faint)]">
                  {exercises.length} <ChevronRight size={14} />
                </span>
              </button>
              <button
                type="button"
                onClick={() => { closeMobile(); onOpenMobileSection('notes'); }}
                className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-2xl px-3 py-2 text-left text-sm text-[var(--ink)] hover:bg-[var(--bg-inset)]"
              >
                <span className="inline-flex items-center gap-2.5">
                  <BookOpen size={15} className="text-[var(--ink-soft)]" />
                  <span>Apuntes</span>
                </span>
                <span className="inline-flex items-center gap-1 text-xs text-[var(--ink-faint)]">
                  {notes.length} <ChevronRight size={14} />
                </span>
              </button>
              {onOpenTimerSetup && (
                <button
                  type="button"
                  onClick={() => { closeMobile(); onOpenTimerSetup(); }}
                  className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-2xl px-3 py-2 text-left text-sm text-[var(--ink)] hover:bg-[var(--bg-inset)]"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Timer size={15} className="text-[var(--ink-soft)]" />
                    <span>Timer libre</span>
                  </span>
                  <ChevronRight size={14} className="text-[var(--ink-faint)]" />
                </button>
              )}
            </div>
          )}

          <div className="mt-auto space-y-2 border-t border-[var(--line)] pt-3">
            <button
              type="button"
              onClick={() => onModeChange(schedulingMode === 'rotation' ? 'free' : 'rotation')}
              className="flex min-h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-2xl px-3 text-xs text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
            >
              <span>Modo rotación</span>
              <span className="font-medium text-[var(--ink)]">
                {schedulingMode === 'rotation' ? 'Sí' : 'No'}
              </span>
            </button>
            {onSimulateShare && (
              <Button
                type="button"
                variant="quiet"
                onClick={() => { closeMobile(); onSimulateShare(); }}
                className="w-full justify-center py-1 text-[11px] text-[var(--ink-faint)] opacity-70 hover:opacity-100"
              >
                Probar enlace compartido
              </Button>
            )}
          </div>
        </div>
      )}

      {showSection === 'exercises' && (
        <div className="flex min-h-0 flex-1 flex-col gap-2">
          <div className="relative">
            <Search size={13} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-[var(--ink-faint)]" />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar ejercicio"
              className="min-h-9 w-full rounded-xl bg-[var(--bg-inset)] pr-2.5 pl-8 text-xs text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
            />
          </div>
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] text-[var(--ink-faint)]">{filteredExercises.length} guardados</span>
            <button
              type="button"
              onClick={() => { closeMobile(); onNewExercise(); }}
              className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-2 py-1 text-xs font-medium text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
            >
              <Plus size={13} /> Nuevo
            </button>
          </div>
          <ul className="space-y-0.5">
            {filteredExercises.map((ex) => {
              const active = ex.id === selectedExerciseId;
              return (
                <li key={ex.id}>
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => { onSelectExercise(ex.id); closeMobile(); }}
                    className={`flex min-h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-2xl px-3 py-2 text-left text-sm transition-colors ${
                      active ? 'bg-[var(--bg-inset)] font-medium text-[var(--ink)]' : 'text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <span className="truncate">{ex.name}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {showSection === 'notes' && (
        <div className="flex min-h-0 flex-1 flex-col gap-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-medium text-[var(--ink-faint)]">Aprendizaje</span>
            <button
              type="button"
              onClick={() => { closeMobile(); onNewNote(); }}
              className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-2 py-1 text-xs font-medium text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
            >
              <Plus size={13} /> Nuevo apunte
            </button>
          </div>
          <ul className="space-y-0.5">
            {notes.map((note) => {
              const active = note.id === selectedNoteId;
              return (
                <li key={note.id}>
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => { onSelectNote(note.id); closeMobile(); }}
                    className={`flex min-h-10 w-full cursor-pointer items-center rounded-2xl px-3 py-2 text-left text-sm transition-colors ${
                      active ? 'bg-[var(--bg-inset)] font-medium text-[var(--ink)]' : 'text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <span className="truncate">{note.title}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
