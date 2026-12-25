import { motion, useReducedMotion } from 'motion/react';
import { ChevronLeft, ChevronRight, HelpCircle, Timer } from 'lucide-react';
import {
  detectStepMinutes,
  stepIngredients,
  type RecipeStep,
  type ShoppingGroup,
} from '@laifos/core';
import { Button } from '../Controls';
import { playCheckSoft, triggerHaptic } from '../../../lib/sound-haptics';

function shortTitle(step: RecipeStep): string {
  if (step.title?.trim()) return step.title.trim();
  const words = step.text.trim().split(/\s+/);
  return words.slice(0, 6).join(' ') + (words.length > 6 ? '…' : '');
}

export function CookStep({
  step,
  index,
  total,
  direction,
  groupItems,
  onPrev,
  onNext,
  onStartTimer,
  onAsk,
}: {
  step: RecipeStep;
  index: number;
  total: number;
  direction: number;
  groupItems: ShoppingGroup['items'];
  onPrev: () => void;
  onNext: () => void;
  onStartTimer: (label: string, minutes: number) => void;
  onAsk: () => void;
}) {
  const reduced = useReducedMotion();
  const needed = stepIngredients(step, groupItems);
  const minutes = detectStepMinutes(step);
  const title = shortTitle(step);
  const isLast = index === total - 1;

  return (
    <motion.div
      key={step.id}
      className="cook-step-card"
      drag={reduced ? false : 'x'}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.18}
      onDragEnd={(_, info) => {
        if (info.offset.x < -60) onNext();
        else if (info.offset.x > 60 && index > 0) onPrev();
      }}
      initial={reduced ? { opacity: 0 } : { opacity: 0, x: direction >= 0 ? 24 : -24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, x: direction >= 0 ? -24 : 24 }}
      transition={{ duration: 0.22, ease: 'easeOut' }}
    >
      <div className="cook-step-eyebrow">Paso {index + 1} de {total}</div>
      <h2 className="cook-step-title">{title}</h2>

      {needed.length > 0 && (
        <div className="cook-step-ingredients">
          <small>Para este paso necesitas</small>
          <ul>
            {needed.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </div>
      )}

      <p className="cook-step-text">{step.text}</p>

      {step.visualCue && (
        <div className="cook-visual-cue">
          <small>Cómo sabes que ya está listo</small>
          <p>{step.visualCue}</p>
        </div>
      )}

      <div className="cook-step-tools">
        {minutes != null && (
          <Button
            className="cook-timer-btn"
            onClick={() => onStartTimer(title, minutes)}
          >
            <Timer size={16} />
            Iniciar {minutes} min
          </Button>
        )}
        <button type="button" className="cook-ask-link" onClick={onAsk}>
          <HelpCircle size={15} />
          ¿Tienes una duda en este paso?
        </button>
      </div>

      <div className="cook-step-nav">
        <Button className="cook-btn-nav" onClick={onPrev} disabled={index === 0}>
          <ChevronLeft size={18} />
          Anterior
        </Button>
        <Button
          variant="primary"
          className="cook-btn-nav"
          onClick={() => {
            playCheckSoft();
            triggerHaptic('light');
            onNext();
          }}
        >
          {isLast ? 'Terminar' : 'Siguiente paso'}
          {!isLast && <ChevronRight size={18} />}
        </Button>
      </div>
    </motion.div>
  );
}
