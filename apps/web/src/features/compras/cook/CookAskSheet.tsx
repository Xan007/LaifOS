import { useState } from 'react';
import { Timer, Volume2 } from 'lucide-react';
import {
  detectStepTimers,
  formatTimerMs,
  remainingTimerMs,
  type CookTimer,
  type RecipeStep,
  type ShoppingGroup,
} from '@laifos/core';
import { BottomSheet } from '../../../components/ui/BottomSheet';
import { Skeleton } from '../../../components/ui/Skeleton';
import { askCookingQuestion } from '../ask';
import { Button, Input } from '../Controls';
import type { Vault } from '../types';

const QUICK_QUESTIONS = [
  '¿Cuánto tiempo más le doy?',
  '¿Qué puedo ir haciendo mientras?',
  '¿Cómo sé que ya está listo?',
  '¿Con qué puedo reemplazar algo?',
];

export function CookAskSheet({
  vault,
  group,
  step,
  timers = [],
  completedStepIds = [],
  initialQuestion = '',
  onStartTimerSeconds,
  onSpeak,
  close,
}: {
  vault?: Vault;
  group: ShoppingGroup;
  step: RecipeStep;
  timers?: readonly CookTimer[];
  completedStepIds?: readonly string[];
  initialQuestion?: string;
  onStartTimerSeconds?: (label: string, seconds: number, stepId?: string) => void;
  onSpeak?: (text: string) => void;
  close: () => void;
}) {
  const [selectedChip, setSelectedChip] = useState<string>('');
  const [customQuestion, setCustomQuestion] = useState(initialQuestion);
  const [loading, setLoading] = useState(false);
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState('');

  const activeQuestion = customQuestion.trim() || selectedChip;

  function buildPayload(q: string) {
    const now = Date.now();
    const timerLines = timers.length
      ? `Temporizadores activos: ${timers
          .map((t) => `${t.label} (${formatTimerMs(remainingTimerMs(t, now))} restantes)`)
          .join(', ')}.`
      : '';
    const doneCount = completedStepIds.length;
    const totalSteps = group.steps?.length ?? 0;
    return [
      `Estoy cocinando "${group.name}".`,
      `Ingredientes: ${group.items.map((i) => `${i.quantity} ${i.unit} ${i.name}`).join(', ')}.`,
      `Paso actual${step.track ? ` (${step.track})` : ''}: ${step.title ? `${step.title} - ` : ''}${step.text}`,
      totalSteps ? `Avance: ${doneCount} de ${totalSteps} pasos listos.` : '',
      timerLines,
      `Duda: ${q}`,
      'Responde en español natural, tranquilo y corto (2 a 4 líneas). Si recomiendas esperar un tiempo exacto, indícalo claro (ej. "3 minutos"). Sin frases motivacionales.',
    ]
      .filter(Boolean)
      .join('\n');
  }

  async function send(explicitQuestion?: string) {
    const q = (explicitQuestion ?? activeQuestion).trim();
    if (!q || loading) return;
    setLoading(true);
    setError('');
    setAnswer('');
    try {
      const reply = await askCookingQuestion(vault, buildPayload(q));
      const clean = reply.trim() || 'No recibí respuesta. Intenta de nuevo.';
      setAnswer(clean);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'No pudimos consultar ahora.');
    } finally {
      setLoading(false);
    }
  }

  const suggestedTimers = answer ? detectStepTimers({ text: answer }, step.title?.trim() || 'Ajuste') : [];

  return (
    <BottomSheet title="Ayudante de cocina" close={close}>
      <div className="market cook-ask-sheet">
        <div className="cook-ask-chips">
          {QUICK_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={loading}
              className={selectedChip === q && !customQuestion.trim() ? 'is-active' : ''}
              onClick={() => {
                setSelectedChip(q);
                setCustomQuestion('');
                void send(q);
              }}
            >
              {q}
            </button>
          ))}
        </div>
        <div className="cook-ask-custom">
          <Input
            placeholder="O escribe otra duda aquí…"
            value={customQuestion}
            onChange={(e) => {
              setCustomQuestion(e.target.value);
              if (e.target.value.trim()) setSelectedChip('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && customQuestion.trim()) void send(customQuestion);
            }}
          />
          {customQuestion.trim() && (
            <Button variant="primary" disabled={loading} onClick={() => void send(customQuestion)}>
              {loading ? 'Consultando…' : 'Preguntar'}
            </Button>
          )}
        </div>
        <details className="cook-ask-preview">
          <summary>Ver contexto que se enviará</summary>
          <pre>{buildPayload(activeQuestion || 'Tu duda aquí')}</pre>
        </details>
        {loading && <Skeleton kind="ai-thinking" label="Consultando este paso…" />}
        {error && <p role="alert">{error}</p>}
        {answer && (
          <div className="cook-ask-answer-wrap">
            <div className="cook-ask-answer">{answer}</div>
            <div className="cook-ask-answer-actions">
              {onSpeak && (
                <Button onClick={() => onSpeak(answer)}>
                  <Volume2 size={14} />
                  Escuchar
                </Button>
              )}
              {onStartTimerSeconds &&
                suggestedTimers.slice(0, 2).map((t, i) => (
                  <Button
                    key={`${t.seconds}-${i}`}
                    onClick={() => {
                      onStartTimerSeconds(t.label, t.seconds, step.id);
                      close();
                    }}
                  >
                    <Timer size={14} />
                    Iniciar {t.shortLabel}
                  </Button>
                ))}
            </div>
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
