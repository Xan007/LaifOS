import type { RecipeEffort, RecipeMealType, RecipeStep } from '@laifos/core';
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react';
import { Button, Input } from './Controls';
import { EFFORT_LABELS, MEAL_LABELS } from './RecipeFilters';

export function GroupStepsEditor({
  servings,
  setServings,
  prepMinutes,
  setPrepMinutes,
  activeMinutes,
  setActiveMinutes,
  cookMinutes,
  setCookMinutes,
  restMinutes,
  setRestMinutes,
  equipmentText,
  setEquipmentText,
  effort,
  setEffort,
  mealType,
  setMealType,
  onePan,
  setOnePan,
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
  activeMinutes?: string;
  setActiveMinutes?: (next: string) => void;
  cookMinutes?: string;
  setCookMinutes?: (next: string) => void;
  restMinutes?: string;
  setRestMinutes?: (next: string) => void;
  equipmentText?: string;
  setEquipmentText?: (next: string) => void;
  effort?: RecipeEffort;
  setEffort?: (next: RecipeEffort | undefined) => void;
  mealType?: RecipeMealType;
  setMealType?: (next: RecipeMealType | undefined) => void;
  onePan?: boolean;
  setOnePan?: (next: boolean) => void;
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

  function updateStep(id: string, patch: Partial<RecipeStep>) {
    setSteps(steps.map((s) => (s.id === id ? { ...s, ...patch } : s)));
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

        <details className="step-guidance">
          <summary>Detalles de la receta</summary>
          <div className="recipe-editor-details">
            {setEquipmentText && (
              <label>
                Utensilios (separados por coma)
                <Input
                  placeholder="Olla con tapa, sartén, colador..."
                  maxLength={320}
                  value={equipmentText ?? ''}
                  onChange={(e) => setEquipmentText(e.target.value)}
                />
              </label>
            )}
            {setActiveMinutes && setCookMinutes && setRestMinutes && (
              <div className="recipe-editor-times">
                <label>
                  Activo (min)
                  <Input
                    inputMode="numeric"
                    placeholder="10"
                    value={activeMinutes ?? ''}
                    onChange={(e) => setActiveMinutes(e.target.value.replace(/[^\d]/g, ''))}
                  />
                </label>
                <label>
                  Cocción (min)
                  <Input
                    inputMode="numeric"
                    placeholder="15"
                    value={cookMinutes ?? ''}
                    onChange={(e) => setCookMinutes(e.target.value.replace(/[^\d]/g, ''))}
                  />
                </label>
                <label>
                  Reposo (min)
                  <Input
                    inputMode="numeric"
                    placeholder="0"
                    value={restMinutes ?? ''}
                    onChange={(e) => setRestMinutes(e.target.value.replace(/[^\d]/g, ''))}
                  />
                </label>
              </div>
            )}
            {setEffort && (
              <div className="picker-chips" role="group" aria-label="Esfuerzo">
                {(['heavy_day', 'easy', 'normal', 'project'] as const).map((key) => (
                  <Button
                    key={key}
                    className="picker-chip"
                    aria-pressed={effort === key}
                    onClick={() => setEffort(effort === key ? undefined : key)}
                  >
                    {EFFORT_LABELS[key]}
                  </Button>
                ))}
                {setOnePan && (
                  <Button
                    className="picker-chip"
                    aria-pressed={Boolean(onePan)}
                    onClick={() => setOnePan(!onePan)}
                  >
                    1 sartén
                  </Button>
                )}
              </div>
            )}
            {setMealType && (
              <div className="picker-chips" role="group" aria-label="Momento">
                {(['breakfast', 'lunch', 'dinner', 'snack', 'meal_prep'] as const).map((key) => (
                  <Button
                    key={key}
                    className="picker-chip"
                    aria-pressed={mealType === key}
                    onClick={() => setMealType(mealType === key ? undefined : key)}
                  >
                    {MEAL_LABELS[key]}
                  </Button>
                ))}
              </div>
            )}
          </div>
        </details>

        {steps.map((st, idx) => {
          const firstRescue = st.troubleshooting?.[0];
          return (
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
                    onClick={() =>
                      setSteps(
                        steps
                          .filter((s) => s.id !== st.id)
                          .map((s) => ({
                            ...s,
                            dependsOn: s.dependsOn?.filter((id) => id !== st.id),
                            parallelWith: s.parallelWith?.filter((id) => id !== st.id),
                          })),
                      )
                    }
                  >
                    <X size={13} />
                  </Button>
                </div>
              </div>
              <Input
                aria-label={`Texto del paso ${idx + 1}`}
                maxLength={600}
                value={st.text}
                onChange={(e) => updateStep(st.id, { text: e.target.value })}
              />
              <details className="step-guidance">
                <summary>
                  {[st.track, st.durationMinutes && `${st.durationMinutes} min`].filter(Boolean).join(' / ') ||
                    'Tiempo y preparación'}
                </summary>
                <div className="price-pair">
                  <label>
                    Preparación
                    <Input
                      placeholder="Olla, horno…"
                      maxLength={60}
                      value={st.track ?? ''}
                      onChange={(e) => updateStep(st.id, { track: e.target.value || undefined })}
                    />
                  </label>
                  <label>
                    {st.durationSeconds ? 'Segundos' : 'Minutos'}
                    <Input
                      inputMode="numeric"
                      value={st.durationSeconds ?? st.durationMinutes ?? ''}
                      onChange={(e) => {
                        const value = e.target.value;
                        if (!/^\d*$/.test(value)) return;
                        updateStep(
                          st.id,
                          st.durationSeconds
                            ? { durationSeconds: Number(value) || undefined }
                            : { durationMinutes: Number(value) || undefined },
                        );
                      }}
                    />
                  </label>
                </div>
                <label>
                  Cómo saber si está listo
                  <Input
                    maxLength={300}
                    value={st.visualCue ?? ''}
                    onChange={(e) => updateStep(st.id, { visualCue: e.target.value || undefined })}
                  />
                </label>
                <div className="price-pair">
                  <label>
                    Rescate si pasa…
                    <Input
                      placeholder="Se pega, queda seco..."
                      maxLength={100}
                      value={firstRescue?.issue ?? ''}
                      onChange={(e) => {
                        const issue = e.target.value;
                        const fix = firstRescue?.fix ?? '';
                        const rest = st.troubleshooting?.slice(1) ?? [];
                        updateStep(st.id, {
                          troubleshooting:
                            issue.trim() || fix.trim()
                              ? [{ issue, fix }, ...rest]
                              : rest.length
                                ? rest
                                : undefined,
                        });
                      }}
                    />
                  </label>
                  <label>
                    Qué hacer
                    <Input
                      placeholder="Baja el fuego y..."
                      maxLength={220}
                      value={firstRescue?.fix ?? ''}
                      onChange={(e) => {
                        const fix = e.target.value;
                        const issue = firstRescue?.issue ?? '';
                        const rest = st.troubleshooting?.slice(1) ?? [];
                        updateStep(st.id, {
                          troubleshooting:
                            issue.trim() || fix.trim()
                              ? [{ issue, fix }, ...rest]
                              : rest.length
                                ? rest
                                : undefined,
                        });
                      }}
                    />
                  </label>
                </div>
                {idx > 0 && (
                  <details>
                    <summary>
                      Esperar a otro paso {st.dependsOn?.length ? `(${st.dependsOn.length})` : ''}
                    </summary>
                    {steps.slice(0, idx).map((before, i) => {
                      const ids = st.dependsOn ?? [];
                      const checked = ids.includes(before.id);
                      return (
                        <Button
                          key={before.id}
                          aria-pressed={checked}
                          disabled={!checked && ids.length >= 12}
                          onClick={() =>
                            updateStep(st.id, {
                              dependsOn: checked
                                ? ids.filter((id) => id !== before.id)
                                : [...ids, before.id],
                            })
                          }
                        >
                          {checked && '✓ '}
                          {i + 1}. {before.title || before.text}
                        </Button>
                      );
                    })}
                  </details>
                )}
              </details>
            </div>
          );
        })}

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
