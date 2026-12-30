import { useEffect, useState, type ComponentProps } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Bell,
  Check,
  ChevronDown,
  Eye,
  HelpCircle,
  Lightbulb,
  Plus,
  Volume2,
} from 'lucide-react';
import { Button } from '../Controls';
import { playCheckSoft, triggerHaptic } from '../../../lib/sound-haptics';
import { CookTrackIcon } from './CookTrackIcon';
import type { CookStep } from './CookStep';

type Extras = Pick<
  ComponentProps<typeof CookStep>,
  | 'step'
  | 'trackPicker'
  | 'onSpeakStep'
  | 'isCompleted'
  | 'onToggleDone'
  | 'onOpenCustomTimer'
  | 'onOpenSwap'
  | 'onAsk'
  | 'parallelSuggestion'
  | 'parallelTrack'
  | 'onJumpToParallel'
>;

export function CookStepExtras({
  step,
  trackPicker,
  onSpeakStep,
  isCompleted,
  onToggleDone,
  onOpenCustomTimer,
  onOpenSwap,
  onAsk,
  parallelSuggestion,
  parallelTrack,
  onJumpToParallel,
}: Extras) {
  const firstReminder = step.reminders?.[0];
  const [selectedIssue, setSelectedIssue] = useState<string | null>(null);

  useEffect(() => {
    setSelectedIssue(null);
  }, [step.id]);

  const activeFix = selectedIssue
    ? step.troubleshooting?.find((t) => t.issue === selectedIssue)
    : undefined;

  return (
    <details className="cook-extras" key={step.id}>
      <summary>
        Ayuda y opciones <ChevronDown size={15} />
      </summary>
      <div className="cook-extras-body">
        {step.title && step.title.trim() !== step.text.trim() && (
          <h3 className="cook-extras-title">{step.title}</h3>
        )}
        {trackPicker}
        {(step.visualCue || step.tip || firstReminder) && (
          <div className="cook-cues-inline">
            {step.visualCue && (
              <p className="cook-cue-line">
                <Eye size={14} aria-hidden />
                <span>{step.visualCue}</span>
              </p>
            )}
            {step.tip && (
              <p className="cook-cue-line is-tip">
                <Lightbulb size={14} aria-hidden />
                <span>{step.tip}</span>
              </p>
            )}
            {firstReminder && (
              <p className="cook-cue-line is-reminder">
                <Bell size={13} aria-hidden />
                <span>
                  Aviso: {firstReminder.message}
                  {(step.reminders?.length ?? 0) > 1 ? ` (+${(step.reminders?.length ?? 1) - 1})` : ''}
                </span>
              </p>
            )}
          </div>
        )}

        {!!step.troubleshooting?.length && (
          <div className="cook-rescue-block">
            <div className="cook-rescue-chips" role="group" aria-label="Rescate rápido">
              {step.troubleshooting.map((item) => {
                const open = selectedIssue === item.issue;
                return (
                  <button
                    key={item.issue}
                    type="button"
                    className={`cook-rescue-chip ${open ? 'is-active' : ''}`}
                    aria-pressed={open}
                    onClick={() => {
                      const next = open ? null : item.issue;
                      setSelectedIssue(next);
                      if (next && onSpeakStep) onSpeakStep(item.fix);
                    }}
                  >
                    {item.issue}
                  </button>
                );
              })}
            </div>
            {activeFix && <p className="cook-rescue-fix">{activeFix.fix}</p>}
          </div>
        )}

        <div className="cook-step-tools">
          {onSpeakStep && (
            <Button onClick={() => onSpeakStep(step.text)}>
              <Volume2 size={15} />
              Repetir en voz alta
            </Button>
          )}

          {onToggleDone && (
            <Button
              className={`cook-btn-done ${isCompleted ? 'is-done' : ''}`}
              aria-pressed={isCompleted}
              onClick={() => {
                playCheckSoft();
                triggerHaptic('light');
                onToggleDone(step.id);
              }}
            >
              <Check size={15} />
              {isCompleted ? 'Desmarcar' : 'Marcar listo'}
            </Button>
          )}

          {onOpenCustomTimer && (
            <Button
              className="cook-timer-custom-btn"
              aria-label="Otro temporizador"
              title="Otro temporizador"
              onClick={onOpenCustomTimer}
            >
              <Plus size={15} />
              Otro tiempo
            </Button>
          )}

          {onOpenSwap && (
            <Button className="cook-timer-custom-btn" onClick={onOpenSwap}>
              <ArrowLeftRight size={15} />
              Me falta algo
            </Button>
          )}

          {onAsk && (
            <button
              type="button"
              className="cook-ask-pill"
              aria-label="Preguntar duda de este paso"
              title="Preguntar duda"
              onClick={onAsk}
            >
              <HelpCircle size={15} />
              Duda
            </button>
          )}
        </div>

        {parallelSuggestion && onJumpToParallel && (
          <button
            type="button"
            className="cook-parallel-next"
            onClick={() => onJumpToParallel(parallelSuggestion.index)}
          >
            <span className="cook-parallel-next-label">
              {parallelTrack && <CookTrackIcon track={parallelTrack} size={15} />}
              <span>
                Mientras: {parallelSuggestion.step.title?.trim() || parallelSuggestion.step.text}
              </span>
            </span>
            <ArrowRight size={15} aria-hidden />
          </button>
        )}
      </div>
    </details>
  );
}
