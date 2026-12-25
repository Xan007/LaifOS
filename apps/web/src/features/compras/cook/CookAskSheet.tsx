import { useState } from 'react';
import type { RecipeStep, ShoppingGroup } from '@laifos/core';
import { BottomSheet } from '../../../components/ui/BottomSheet';
import { Skeleton } from '../../../components/ui/Skeleton';
import { ask } from '../ask';
import { Button, Input } from '../Controls';
import type { Vault } from '../types';

const QUICK_QUESTIONS = [
  '¿Cómo sé que ya está listo?',
  '¿Con qué puedo reemplazar algo?',
  '¿Qué hago si algo se pegó o se cortó?',
];

export function CookAskSheet({
  vault,
  group,
  step,
  close,
}: {
  vault?: Vault;
  group: ShoppingGroup;
  step: RecipeStep;
  close: () => void;
}) {
  const [question, setQuestion] = useState(QUICK_QUESTIONS[0]!);
  const [loading, setLoading] = useState(false);
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState('');

  const payload = [
    `Estoy cocinando "${group.name}".`,
    `Ingredientes: ${group.items.map((i) => `${i.quantity} ${i.unit} ${i.name}`).join(', ')}.`,
    `Paso actual: ${step.title ? `${step.title} - ` : ''}${step.text}`,
    `Duda: ${question.trim()}`,
    'Responde en español natural, tranquilo y corto (2 a 4 líneas). Sin frases motivacionales.',
  ].join('\n');

  async function send() {
    if (!question.trim() || loading) return;
    setLoading(true);
    setError('');
    setAnswer('');
    try {
      const reply = await ask(vault, payload);
      const textReply = typeof reply === 'string' ? reply : JSON.stringify(reply ?? '');
      setAnswer(textReply.trim() || 'No recibí respuesta. Intenta de nuevo.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos consultar ahora.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <BottomSheet title="Duda en este paso" close={close}>
      <div className="cook-ask-sheet">
        <div className="cook-ask-chips">
          {QUICK_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              className={question === q ? 'is-active' : ''}
              onClick={() => setQuestion(q)}
            >
              {q}
            </button>
          ))}
        </div>
        <Input
          placeholder="Escribe tu duda aquí…"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void send();
          }}
        />
        <details className="cook-ask-preview">
          <summary>Ver qué se enviará</summary>
          <pre>{payload}</pre>
        </details>
        <Button variant="primary" disabled={loading || !question.trim()} onClick={() => void send()}>
          {loading ? 'Consultando…' : 'Enviar pregunta'}
        </Button>
        {loading && <Skeleton kind="ai-thinking" immediate label="Consultando este paso…" />}
        {error && <p role="alert">{error}</p>}
        {answer && <div className="cook-ask-answer">{answer}</div>}
      </div>
    </BottomSheet>
  );
}
