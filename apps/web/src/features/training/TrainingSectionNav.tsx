import { Plus, Timer } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { SPRING_TACTILE } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';
import type { TrainingSidebarSection } from './TrainingSidebar';

const SECTIONS: readonly { id: TrainingSidebarSection; label: string }[] = [
  { id: 'routines', label: 'Rutinas' },
  { id: 'exercises', label: 'Ejercicios' },
  { id: 'notes', label: 'Apuntes' },
];

export function TrainingSectionNav({
  section,
  onSelect,
  onOpenTimerSetup,
  onNewTemplate,
  onNewExercise,
  onNewNote,
}: {
  section: TrainingSidebarSection;
  onSelect: (next: TrainingSidebarSection) => void;
  onOpenTimerSetup: () => void;
  onNewTemplate: () => void;
  onNewExercise: () => void;
  onNewNote: () => void;
}) {
  const reduced = useReducedMotion();

  return (
    <nav
      aria-label="Secciones de entreno"
      data-no-swipe="true"
      className="mb-3 flex flex-col gap-2 md:flex-row md:items-center md:justify-between"
    >
      <div role="tablist" aria-label="Vistas de entreno" className="flex w-full items-center justify-between gap-1 border-b border-[var(--line)] md:justify-start">
        {SECTIONS.map((item) => {
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                if (!active) triggerHaptic('selection');
                onSelect(item.id);
              }}
              className={`relative !min-h-11 !min-w-0 flex-1 md:flex-none cursor-pointer px-1.5 min-[400px]:px-3 pb-2.5 pt-1 text-sm font-medium transition-colors ${
                active ? 'text-[var(--ink)]' : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'
              }`}
            >
              <span>{item.label}</span>
              {active && (
                <motion.span
                  layoutId={reduced ? undefined : 'training-section-underline'}
                  transition={reduced ? { duration: 0 } : SPRING_TACTILE}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-[var(--accent)]"
                />
              )}
            </button>
          );
        })}
      </div>

      <div className="flex shrink-0 items-center gap-2 md:hidden">
        {section === 'routines' ? (
          <>
            <button
              type="button"
              onClick={onOpenTimerSetup}
              aria-label="Temporizador"
              title="Temporizador"
              className="tr-press inline-flex min-h-11 min-w-0 flex-1 gap-1.5 px-2 text-sm font-medium cursor-pointer items-center justify-center rounded-full bg-[var(--bg-inset)] text-[var(--ink-soft)] hover:text-[var(--ink)]"
            >
              <Timer size={16} aria-hidden="true" /> Temporizador
            </button>
            <button
              type="button"
              onClick={onNewTemplate}
              aria-label="Nueva rutina"
              title="Nueva rutina"
              className="tr-press inline-flex min-h-11 min-w-0 flex-1 gap-1.5 px-2 text-sm font-medium cursor-pointer items-center justify-center rounded-full bg-[var(--bg-inset)] text-[var(--ink)]"
            >
              <Plus size={16} aria-hidden="true" /> Nueva rutina
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={section === 'exercises' ? onNewExercise : onNewNote}
            className="tr-press inline-flex min-h-11 min-w-0 cursor-pointer items-center gap-1 rounded-full bg-[var(--bg-inset)] px-3 text-xs font-medium text-[var(--ink)]"
          >
            <Plus size={13} aria-hidden="true" />
            <span>{section === 'exercises' ? 'Nuevo ejercicio' : 'Nuevo apunte'}</span>
          </button>
        )}
      </div>
    </nav>
  );
}
