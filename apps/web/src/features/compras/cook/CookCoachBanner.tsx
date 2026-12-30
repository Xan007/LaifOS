import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Bell, Check, MessageSquare, Timer, Volume2 } from 'lucide-react';
import { formatShortDelta, type CookCoachMessage } from '@laifos/core';
import { timing } from '../../../lib/motion';

const SOURCE_LABEL: Record<CookCoachMessage['source'], string> = {
  gemini: 'Gemini',
  timer: 'Tiempo',
  app: 'Cocina',
};

export function CookCoachBanner({
  message,
  queueCount,
  speaking,
  onReplay,
  onActionTimer,
  onActionStep,
  onDismiss,
}: {
  message?: CookCoachMessage;
  queueCount: number;
  speaking: boolean;
  onReplay: (text: string) => void;
  onActionTimer?: (msg: CookCoachMessage) => void;
  onActionStep?: (stepId: string, msgId: string) => void;
  onDismiss: (id: string) => void;
}) {
  const reduced = useReducedMotion();

  return (
    <AnimatePresence initial={false}>
      {message && (
        <motion.div
          key={message.id}
          role="status"
          aria-live="polite"
          className={`cook-coach-banner is-${message.tone ?? 'info'}`}
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
          transition={timing.quick}
        >
          <div className="cook-coach-banner-icon" aria-hidden>
            {message.source === 'timer' ? <Bell size={15} /> : <MessageSquare size={15} />}
          </div>
          <div className="cook-coach-banner-body">
            <span className="cook-coach-banner-source">
              {SOURCE_LABEL[message.source]}
              {queueCount > 1 ? ` (+${queueCount - 1})` : ''}
            </span>
            <p className="cook-coach-banner-text">{message.text}</p>
            {(message.actionTimerSeconds || message.actionStepId) && (
              <div className="cook-coach-inline-actions">
                {message.actionTimerSeconds && onActionTimer && (
                  <button
                    type="button"
                    className="cook-coach-secondary"
                    onClick={() => onActionTimer(message)}
                  >
                    <Timer size={12} />
                    {message.actionExtendTimerId
                      ? `${formatShortDelta(message.actionTimerSeconds)} más`
                      : message.actionTimerLabel || formatShortDelta(message.actionTimerSeconds)}
                  </button>
                )}
                {message.actionStepId && onActionStep && (
                  <button
                    type="button"
                    className="cook-coach-secondary"
                    onClick={() => onActionStep(message.actionStepId!, message.id)}
                  >
                    Ir al paso
                    <ArrowRight size={12} />
                  </button>
                )}
              </div>
            )}
          </div>
          <div className="cook-coach-banner-actions">
            <button
              type="button"
              className={`cook-timer-mini ${speaking ? 'is-speaking' : ''}`}
              aria-label="Escuchar aviso"
              title="Escuchar aviso"
              onClick={() => onReplay(message.text)}
            >
              <Volume2 size={14} />
            </button>
            <button
              type="button"
              className="cook-coach-ack"
              aria-label="Entendido"
              onClick={() => onDismiss(message.id)}
            >
              <Check size={13} />
              <span className="sr-only">Entendido</span>
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
