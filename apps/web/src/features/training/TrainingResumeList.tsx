import { Play, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/ui/Controls';
import { unlockWorkoutAudio } from '../../lib/voice-engine/pcm-player';
import { scratchpadToWorkoutTemplate } from './activeWorkoutScratchpad';
import { listDrafts, removeDraft, restoreTimer, type TrainingDraft } from './trainingDrafts';
import type { ActiveTimerSession, ActiveWorkoutState } from './TrainingFocusSurface';
import type { ConfirmDeleteSpec } from './TrainingConfirmDeleteSheet';

function describe(draft: TrainingDraft) {
  if ('items' in draft) {
    const sets = draft.items.flatMap(item => item.sets);
    return [draft.items[draft.focusIdx]?.name, draft.hold ? Math.ceil(draft.hold.pausedRemainingMs / 1000) + ' s' : undefined, sets.filter(set => set.completed).length + ' de ' + sets.length + ' series']
      .filter(Boolean).join(', ');
  }
  const seconds = Math.ceil((draft.clock.pausedRemainingMs ?? 0) / 1000);
  const time = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  const type = draft.variant === 'warmup' ? 'Calentamiento' : draft.variant === 'mobility' ? 'Movilidad'
    : draft.config.mode === 'stopwatch' ? 'Cronómetro' : 'Temporizador';
  return type + ', ' + time;
}

export function TrainingResumeList({ workout, timer, confirm }: {
  workout: (next: ActiveWorkoutState) => void;
  timer: (next: ActiveTimerSession) => void;
  confirm: (spec: ConfirmDeleteSpec) => void;
}) {
  const [drafts, setDrafts] = useState(listDrafts);
  if (!drafts.length) return null;
  return (
    <section aria-label="En pausa" className="mb-5 divide-y divide-[var(--line)] border-b border-[var(--line)]">
      <h2 className="pb-2 text-sm font-semibold text-[var(--accent)]">En pausa</h2>
      {drafts.map(draft => {
        const title = 'items' in draft ? draft.templateName : draft.title;
        return (
          <div key={draft.startedAt} className="flex items-center gap-2 py-2">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{title}</p>
              <p className="line-clamp-2 text-xs text-[var(--ink-soft)] [overflow-wrap:anywhere]">{describe(draft)}</p>
              <time className="text-xs text-[var(--ink-faint)]" dateTime={draft.startedAt}>
                {new Date(draft.startedAt).toLocaleString('es', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
              </time>
            </div>
            <Button type="button" variant="quiet" className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full bg-[var(--bg-inset)] text-[var(--accent)]" aria-label={'Retomar ' + title} onClick={() => {
              unlockWorkoutAudio();
              if ('items' in draft) workout({ template: scratchpadToWorkoutTemplate(draft), warmedUp: draft.warmedUp, scratchpad: draft });
              else timer(restoreTimer(draft));
            }}><Play size={14} /> Retomar</Button>
            <button type="button" aria-label={'Descartar ' + title}
              className="grid size-11 cursor-pointer place-items-center rounded-full text-[var(--ink-soft)] hover:text-[var(--danger)]"
              onClick={() => confirm({
                title: '¿Descartar el avance?', description: 'Se borrará el progreso de «' + title + '». La configuración y el historial se conservan.',
                confirmLabel: 'Descartar', onConfirm: () => { removeDraft(draft.startedAt); setDrafts(listDrafts()); },
              })}><Trash2 size={15} /></button>
          </div>
        );
      })}
    </section>
  );
}
