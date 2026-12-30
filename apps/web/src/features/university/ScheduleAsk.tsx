import { useState } from 'react';
import type { ClassSlot } from '@laifos/core';
import { Button, Chip, Input } from '../../components/ui/Controls';
import { TodaySheet } from '../today/TodaySheet';
import { scheduleQuestion } from './scheduleQuestion';

const prompts = ['¿Qué huecos tengo para estudiar?', '¿Se cruzan mis clases?', '¿Cómo reparto el repaso?'];

export function ScheduleAsk({ classes, close, ask }: {
  classes: readonly ClassSlot[]; close: () => void; ask: (draft: string) => void;
}) {
  const [question, change] = useState(prompts[0]!);
  const [rooms, include] = useState(false);
  const draft = scheduleQuestion(classes, question, rooms);
  return <TodaySheet
    title="Preguntar por mi horario"
    close={close}
    footer={(
      <div className="app-sheet-actions">
        <Button variant="quiet" onClick={close}>Cerrar</Button>
        <Button variant="primary" disabled={!question.trim()} onClick={() => { close(); ask(draft); }}>Abrir en el chat</Button>
      </div>
    )}
  >
    <div className="flex flex-wrap gap-1">
      {prompts.map(prompt => <Chip key={prompt} aria-pressed={question === prompt} variant="quiet"
        className="aria-pressed:bg-[var(--bg-inset)] aria-pressed:text-[var(--accent)]" onClick={() => change(prompt)}>{prompt}</Chip>)}
    </div>
    <Input className="today-field" value={question} onChange={e => change(e.target.value)} placeholder="Tu pregunta" />
    <label className="flex items-center gap-2"><input type="checkbox" checked={rooms} onChange={e => include(e.target.checked)} />Incluir salones</label>
    <div>
      <p className="mb-2 font-medium">Borrador para el asistente</p>
      <p className="max-h-[25dvh] overflow-y-auto text-xs leading-relaxed wrap-anywhere whitespace-pre-wrap text-[var(--ink-soft)]">{draft}</p>
    </div>
  </TodaySheet>;
}
