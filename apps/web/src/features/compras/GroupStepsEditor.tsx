import type { RecipeStep } from '@laifos/core';
import { ChefHat, Plus, X } from 'lucide-react';
import { Button, Input } from './Controls';

export function GroupStepsEditor({
  showSteps,
  setShowSteps,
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
  showSteps: boolean;
  setShowSteps: (next: boolean) => void;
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
  return (
    <div className="steps-editor-wrap">
      <Button className="review" onClick={() => setShowSteps(!showSteps)}>
        <ChefHat size={15} />
        {showSteps ? 'Ocultar paso a paso' : '+ Agregar paso a paso (receta)'}
      </Button>
      {showSteps && (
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
              Tiempo (min)
              <Input
                inputMode="numeric"
                placeholder="Ej. 25"
                value={prepMinutes}
                onChange={(e) => setPrepMinutes(e.target.value)}
              />
            </label>
          </div>
          {steps.map((st, idx) => (
            <div key={st.id} className="line step-edit-row">
              <div className="grow">
                <strong>Paso {idx + 1}</strong>
                <small>
                  {st.text}
                  {st.durationMinutes ? ` (${st.durationMinutes} min)` : ''}
                </small>
              </div>
              <Button
                className="scan"
                aria-label={`Quitar paso ${idx + 1}`}
                onClick={() => setSteps(steps.filter((s) => s.id !== st.id))}
              >
                <X size={14} />
              </Button>
            </div>
          ))}
          <div className="bar">
            <Input
              placeholder="Describe el siguiente paso..."
              maxLength={600}
              value={stepText}
              onChange={(e) => setStepText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && stepText.trim()) addStep();
              }}
            />
            <Input
              className="step-min-input"
              placeholder="min"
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
      )}
    </div>
  );
}
