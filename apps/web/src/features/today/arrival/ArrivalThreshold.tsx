import { ProviderInfo } from '../../../components/ui/ProviderInfo';
import '@fontsource/newsreader/latin-500.css';
import './arrival.css';
import { useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowRight, CheckCircle2, Leaf, PenLine, Timer, Wind, X } from 'lucide-react';
import type { DrawingStore } from '../../entities/project';
import { EASE_EDITORIAL } from '../../../lib/motion';
import { triggerHaptic } from '../../../lib/sound-haptics';
import { hostGreetingLine } from './arrivalEngine';
import type { useArrivalAiEnrich } from './useArrivalAiEnrich';
import { ArrivalHost } from './ArrivalHost';
import type { ArrivalDoor, ArrivalScene } from './types';

function doorIcon(door: ArrivalDoor) {
  switch (door.id) {
    case 'write-today': return PenLine;
    case 'gentle-step': return door.targetId ? Leaf : Wind;
    case 'start-block': return Timer;
    default: return CheckCircle2;
  }
}

export function ArrivalThreshold({
  scene,
  sceneKey,
  ai,
  recipients,
  repo,
  onSelectDoor,
  onSkip,
}: {
  scene: ArrivalScene;
  sceneKey: string;
  recipients?: string;
  ai?: ReturnType<typeof useArrivalAiEnrich>;
  repo?: Pick<DrawingStore, 'getBlob' | 'signal'> | null;
  onSelectDoor: (door: ArrivalDoor) => void;
  onSkip: () => void;
}) {
  const reduced = useReducedMotion();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.closest('section')?.scrollIntoView({ block: 'start' });
  }, [sceneKey, ai?.choice]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || document.querySelector('[role="dialog"]')) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        onSkip();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onSkip]);

  const greeting = hostGreetingLine(scene.host, Number(sceneKey) || 0);
  return (
    <section aria-label="Guía de entrada" className="arrival-stage">
      <header className="arrival-topbar">
        <span className="arrival-brand">LaifOS</span>
        <button type="button" className="arrival-link" onClick={onSkip}>
          Saltar guía <X size={17} />
        </button>
      </header>
      <div className="arrival-center">
        <ArrivalHost host={scene.host} clip={scene.clip} repo={repo} />
        {greeting && <div className="arrival-caption">{greeting}</div>}
        <h1 className="arrival-headline" ref={heading} tabIndex={-1}>
          {ai?.choice != null ? 'La IA te sugiere' : scene.line}
        </h1>
        <div className="arrival-options">
          {scene.doors.map((door, index) => {
            if (ai?.choice != null && ai.choice !== index) return null;
            const Icon = doorIcon(door);
            return (
              <motion.button key={door.id} type="button" className="arrival-door"
                initial={reduced ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: .18, ease: EASE_EDITORIAL }}
                onClick={() => {
                  triggerHaptic('selection');
                  onSelectDoor(door);
                }}>
                <Icon size={21} strokeWidth={1.75} />
                <span>{door.label}{door.hint && <small>{door.hint}</small>}</span>
                <ArrowRight size={17} />
              </motion.button>
            );
          })}
        </div>
        {ai && (ai.choice != null ? (
          <button type="button" className="arrival-link" onClick={ai.reset}>Ver todas las opciones</button>
        ) : (
          <details className="arrival-ai">
            <summary>Ayúdame a elegir con IA</summary>
            <div className="arrival-ai-body">
              <input className="w-full rounded-xl bg-[var(--bg-inset)] p-3 text-[var(--ink)]" maxLength={240}
                aria-label="Cómo estás ahora" placeholder="¿Cómo estás ahora?"
                disabled={ai.pending} value={ai.note} onChange={event => ai.setNote(event.target.value)} />
              {ai.note.trim() && (
                <div className="arrival-ai-preview">
                  <ProviderInfo route={recipients || 'tu IA'} />
                  <p className="my-2 whitespace-pre-wrap wrap-anywhere text-[var(--ink-soft)]">{ai.prompt}</p>
                  <button type="button" className="arrival-ai-send" disabled={ai.pending} onClick={ai.send}>
                    {ai.pending ? 'Consultando…' : 'Enviar a la IA'}
                  </button>
                </div>
              )}
              {ai.failed && (
                <p role="alert" className="mt-2 text-xs text-[var(--danger)]">
                  No llegó una sugerencia. Puedes elegir arriba o volver a intentar.
                </p>
              )}
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
