import { Plus, Timer, X } from 'lucide-react';
import type { CalisthenicsExercise, TrainingWikiNote } from '@laifos/core';
import { Button, IconButton } from '../../components/ui/Controls';
import { Modal } from '../../components/ui/Modal';
import {
  useWorkspaceHeader,
  type BreadcrumbItem,
} from '../../components/layout/WorkspaceHeaderContext';
import { TrainingSidebar, type TrainingSidebarSection } from './TrainingSidebar';
import type { TrainingStore } from './types';

export function useTrainingHeader({
  inFocus,
  section,
  setSection,
  store,
  selectedExercise,
  selectedNote,
  desktopDetailOpen,
  setDesktopDetailOpen,
  editingNote,
  setEditingNote,
  onNewTemplate,
  onNewExercise,
  onNewNote,
  onOpenTimerSetup,
}: {
  inFocus: boolean;
  section: TrainingSidebarSection;
  setSection: (next: TrainingSidebarSection) => void;
  store: TrainingStore;
  selectedExercise: CalisthenicsExercise | null;
  selectedNote: TrainingWikiNote | null;
  desktopDetailOpen: boolean;
  setDesktopDetailOpen: (next: boolean) => void;
  editingNote: TrainingWikiNote | 'new' | null;
  setEditingNote: (next: TrainingWikiNote | 'new' | null) => void;
  onNewTemplate: () => void;
  onNewExercise: () => void;
  onNewNote: () => void;
  onOpenTimerSetup?: () => void;
}) {
  const base: BreadcrumbItem[] = [
    { id: 'habits', label: 'Hábitos' },
    { id: 'training', label: 'Entreno', onClick: section !== 'routines' ? () => setSection('routines') : undefined },
  ];

  const breadcrumbs: BreadcrumbItem[] =
    section === 'routines'
      ? base
      : section === 'exercises'
        ? desktopDetailOpen && selectedExercise
          ? [
              ...base,
              { id: 'exercises', label: 'Ejercicios', onClick: () => setDesktopDetailOpen(false) },
              { id: selectedExercise.id, label: selectedExercise.name },
            ]
          : [...base, { id: 'exercises', label: 'Ejercicios' }]
        : (desktopDetailOpen || editingNote) && (editingNote === 'new' || selectedNote)
          ? [
              ...base,
              { id: 'notes', label: 'Apuntes', onClick: () => { setEditingNote(null); setDesktopDetailOpen(false); } },
              {
                id: editingNote === 'new' ? 'new-note' : (selectedNote?.id ?? 'note'),
                label: editingNote === 'new' ? 'Nuevo apunte' : (selectedNote?.title ?? 'Apunte'),
              },
            ]
          : [...base, { id: 'notes', label: 'Apuntes' }];

  const actions =
    section === 'routines' ? (
      <div className="flex items-center gap-2">
        {onOpenTimerSetup && (
          <Button type="button" variant="quiet" onClick={onOpenTimerSetup} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--bg-inset)] px-3 text-xs font-medium text-[var(--ink)]">
            <Timer size={14} /> Timer libre
          </Button>
        )}
        {store.templates.length > 0 && (
          <Button type="button" variant="primary" onClick={onNewTemplate} className="inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium">
            <Plus size={14} /> Nueva rutina
          </Button>
        )}
      </div>
    ) : section === 'exercises' ? (
      <Button type="button" variant="primary" onClick={onNewExercise} className="inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium">
        <Plus size={14} /> Nuevo ejercicio
      </Button>
    ) : !editingNote ? (
      <Button type="button" variant="primary" onClick={onNewNote} className="inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium">
        <Plus size={14} /> Nuevo apunte
      </Button>
    ) : null;

  useWorkspaceHeader(!inFocus ? { breadcrumbs, actions } : null);
}

export function TrainingMobileSheet({
  open,
  onClose,
  section,
  onSectionChange,
  store,
  selectedTemplateId,
  selectedExerciseId,
  selectedNoteId,
  onSelectTemplate,
  onHoverTemplate,
  onNewTemplate,
  onSelectExercise,
  onNewExercise,
  onSelectNote,
  onNewNote,
  onOpenMobileSection,
  onOpenTimerSetup,
  onSimulateShare,
}: {
  open: boolean;
  onClose: () => void;
  section: TrainingSidebarSection;
  onSectionChange: (next: TrainingSidebarSection) => void;
  store: TrainingStore;
  selectedTemplateId?: string;
  selectedExerciseId?: string;
  selectedNoteId?: string;
  onSelectTemplate: (id: string) => void;
  onHoverTemplate: (id: string | null) => void;
  onNewTemplate: () => void;
  onSelectExercise: (id: string) => void;
  onNewExercise: () => void;
  onSelectNote: (id: string) => void;
  onNewNote: () => void;
  onOpenMobileSection: (next: 'exercises' | 'notes') => void;
  onOpenTimerSetup?: () => void;
  onSimulateShare?: () => void;
}) {
  return (
    <Modal open={open} onClose={onClose} label="Entreno" size="md" flexLayout>
      <div className="shrink-0 px-4 pt-3 pb-2" data-sheet-grip>
        <div className="mb-2.5 flex justify-center">
          <span className="h-1 w-10 rounded-full bg-[var(--line)]" aria-hidden="true" />
        </div>
        <div className="flex min-h-10 items-center justify-between gap-2">
          <h2 className="text-base font-semibold tracking-tight text-[var(--ink)]">Entreno</h2>
          <IconButton type="button" variant="close" aria-label="Cerrar entreno" onClick={onClose}>
            <X size={16} />
          </IconButton>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
        <TrainingSidebar
          section={section}
          onSectionChange={onSectionChange}
          templates={store.templates}
          selectedTemplateId={selectedTemplateId}
          nextTemplateId={store.nextSession.template?.id}
          schedulingMode={store.settings.schedulingMode}
          onSelectTemplate={onSelectTemplate}
          onHoverTemplate={onHoverTemplate}
          onNewTemplate={onNewTemplate}
          onModeChange={(schedulingMode) => store.updateSettings({ schedulingMode })}
          exercises={store.exercises}
          selectedExerciseId={selectedExerciseId}
          onSelectExercise={onSelectExercise}
          onNewExercise={onNewExercise}
          notes={store.wikiNotes}
          selectedNoteId={selectedNoteId}
          onSelectNote={onSelectNote}
          onNewNote={onNewNote}
          onOpenMobileSection={onOpenMobileSection}
          onOpenTimerSetup={onOpenTimerSetup}
          onSimulateShare={onSimulateShare}
          closeMobile={onClose}
        />
      </div>
    </Modal>
  );
}
