import type { RecipeStep } from '@laifos/core';
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react';
import { Button, Input } from './Controls';

export function GroupStepsEditor({
  servings,
  setServings,
  prepMinutes,
  setPrepMinutes,
  steps,
  setSteps,
  stepText,
  setStepText,
  stepMinutes,
  setStepMinutes,
  addStep,
}: {
  servings: string;
  setServings: (next: string) => void;
  prepMinutes: string;
  setPrepMinutes: (next: string) => void;
  steps: RecipeStep[];
  setSteps: (next: RecipeStep[]) => void;
  stepText: string;
  setStepText: (next: string) => void;
  stepMinutes: string;
  setStepMinutes: (next: string) => void;
  addStep: () => void;
}) {
  function moveStep(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= steps.length) return;
    const next = [...steps];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setSteps(next);
  }

  function updateStepText(id: string, text: string) {
    setSteps(steps.map((s) => (s.id === id ? { ...s, text } : s)));
  }

  return (
    <div className="steps-editor-wrap">
      <h3>Pasos de preparación</h3>
      <div className="steps-editor">
        <div className="price-pair">
          <label>
            Porciones
            <Input
              inputMode="numeric"
              placeholder="Ej. 2"
              value={servings}
              onChange={(e) => setServings(e.target.value)}
            />
          </label>
          <label>
            Tiempo total (min)
            <Input
              inputMode="numeric"
              placeholder="Ej. 25"
              value={prepMinutes}
              onChange={(e) => setPrepMinutes(e.target.value)}
            />
          </label>
        </div>

        {steps.map((st, idx) => (
          <div key={st.id} className="step-edit-item">
            <div className="step-edit-head">
              <span className="step-num">Paso {idx + 1}</span>
              <div className="step-edit-controls">
                <Button
                  className="step-mini-btn"
                  aria-label={`Subir paso ${idx + 1}`}
                  disabled={idx === 0}
                  onClick={() => moveStep(idx, -1)}
                >
                  <ArrowUp size={13} />
                </Button>
                <Button
                  className="step-mini-btn"
                  aria-label={`Bajar paso ${idx + 1}`}
                  disabled={idx === steps.length - 1}
                  onClick={() => moveStep(idx, 1)}
                >
                  <ArrowDown size={13} />
                </Button>
                <Button
                  className="step-mini-btn"
                  aria-label={`Quitar paso ${idx + 1}`}
                  onClick={() => setSteps(steps.filter((s) => s.id !== st.id))}
                >
                  <X size={13} />
                </Button>
              </div>
            </div>
            <Input
              aria-label={`Texto del paso ${idx + 1}`}
              maxLength={600}
              value={st.text}
              onChange={(e) => updateStepText(st.id, e.target.value)}
            />
          </div>
        ))}

        <div className="bar">
          <Input
            placeholder="Describe el siguiente paso..."
            maxLength={600}
            value={stepText}
            onChange={(e) => setStepText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && stepText.trim()) {
                e.preventDefault();
                addStep();
              }
            }}
          />
          <Input
            className="step-min-input"
            placeholder="min"
            aria-label="Minutos del paso"
            inputMode="numeric"
            maxLength={4}
            value={stepMinutes}
            onChange={(e) => setStepMinutes(e.target.value)}
          />
          <Button aria-label="Agregar paso" disabled={!stepText.trim()} onClick={addStep}>
            <Plus size={16} />
          </Button>
        </div>
      </div>
    </div>
  );
}
