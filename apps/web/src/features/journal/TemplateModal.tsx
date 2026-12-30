import { IconButton, Input, Button } from '../../components/ui/Controls';
import { Sheet } from '../../components/ui/Sheet';
import { type FormEvent, useEffect, useId, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { JournalTemplate } from './journal';

interface TemplateModalProps {
  open: boolean;
  onSave: (template: JournalTemplate) => void;
  onClose: () => void;
}

export function TemplateModal({ open, onSave, onClose }: TemplateModalProps) {
  const formId = useId();
  const [name, setName] = useState('');
  const [questions, setQuestions] = useState<string[]>(['¿Qué pasó?', '¿Qué necesito ahora?']);

  useEffect(() => {
    if (!open) return;
    setName('');
    setQuestions(['¿Qué pasó?', '¿Qué necesito ahora?']);
  }, [open]);

  const updateQuestion = (index: number, value: string) => {
    setQuestions((prev) => prev.map((q, i) => (i === index ? value : q)));
  };

  const removeQuestion = (index: number) => {
    setQuestions((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== index) : prev));
  };

  const addQuestion = () => {
    setQuestions((prev) => [...prev, '']);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const cleanName = name.trim();
    const cleanQuestions = questions.map((q) => q.trim()).filter(Boolean);
    if (!cleanName || cleanQuestions.length === 0) return;

    const id = crypto.randomUUID();
    const shortLabel = cleanName.split(/\s+/)[0] || cleanName;
    onSave({
      id,
      name: cleanName,
      shortLabel,
      questions: cleanQuestions,
    });
    onClose();
  };

  if (typeof document === 'undefined') return null;

  const canSave = name.trim().length > 0 && questions.some((q) => q.trim().length > 0);

  return (
    <Sheet heading="Nueva plantilla" open={open} onClose={onClose} label="Nueva plantilla de diario"
      footer={(
        <div className="app-sheet-actions">
          <Button type="button" onClick={onClose} variant="quiet">
            Cancelar
          </Button>
          <Button
            type="submit" form={formId}
            disabled={!canSave}
            variant="primary"
            className="disabled:cursor-not-allowed disabled:opacity-40"
          >
            Guardar plantilla
          </Button>
        </div>
      )}
    >
      <form id={formId} onSubmit={handleSubmit}>
        <div className="space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs text-[var(--ink-soft)]">Nombre</span>
            <Input
              type="text"
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Cierre semanal"
              autoFocus
              className="w-full rounded-[var(--radius-inner)] border border-[var(--line)] bg-[var(--bg-canvas)] px-3 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
            />
          </label>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs text-[var(--ink-soft)]">Preguntas (se insertan como H2)</span>
              <Button
                type="button"
                onClick={addQuestion}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium text-[var(--accent)] hover:bg-[var(--bg-inset)]"
              >
                <Plus className="h-3 w-3" />
                Agregar
              </Button>
            </div>

            <div className="space-y-2">
              {questions.map((q, index) => (
                <div key={index} className="flex items-center gap-2">
                  <Input
                    type="text"
                    maxLength={400}
                    value={q}
                    onChange={(e) => updateQuestion(index, e.target.value)}
                    placeholder={`Pregunta ${index + 1}`}
                    className="flex-1 rounded-[var(--radius-inner)] border border-[var(--line)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
                  />
                  <IconButton
                    type="button"
                    onClick={() => removeQuestion(index)}
                    disabled={questions.length <= 1}
                    aria-label="Quitar pregunta"
                    className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--ink-faint)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </IconButton>
                </div>
              ))}
            </div>
          </div>
        </div>
      </form>
    </Sheet>
  );
}
