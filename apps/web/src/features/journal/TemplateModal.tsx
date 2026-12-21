import { IconButton, Input, Button } from '../../components/ui/Controls';
import { Modal } from '../../components/ui/Modal';
import { type FormEvent, useEffect, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import type { JournalTemplate } from './journal';

interface TemplateModalProps {
  open: boolean;
  onSave: (template: JournalTemplate) => void;
  onClose: () => void;
}

export function TemplateModal({ open, onSave, onClose }: TemplateModalProps) {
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
    <Modal open={open} onClose={onClose} label="Nueva plantilla de diario">
      <form onSubmit={handleSubmit}>
        <div data-sheet-grip className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--line)] sm:hidden" />

        <div data-sheet-grip className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold tracking-[-0.015em] text-[var(--ink)]">Nueva plantilla</h2>
          <IconButton type="button" onClick={onClose} aria-label="Cerrar" variant="close">
            <X className="h-4 w-4" />
          </IconButton>
        </div>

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

          <div className="flex items-center justify-end gap-2 border-t border-[var(--line)] pt-3">
            <Button type="button" onClick={onClose} variant="quiet">
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={!canSave}
              variant="primary"
              className="disabled:cursor-not-allowed disabled:opacity-40"
            >
              Guardar plantilla
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
