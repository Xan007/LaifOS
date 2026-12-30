import type { RecipeEffort, RecipeFilterOptions, RecipeMealType } from '@laifos/core';
import { Input } from './Controls';

export const EFFORT_LABELS: Record<RecipeEffort, string> = {
  heavy_day: 'Día pesado',
  easy: 'Sencilla',
  normal: 'Normal',
  project: 'Con calma',
};

export const MEAL_LABELS: Record<RecipeMealType, string> = {
  breakfast: 'Desayuno',
  lunch: 'Almuerzo',
  dinner: 'Cena',
  snack: 'Snack',
  meal_prep: 'Meal prep',
};

export function RecipeFilters({
  filters,
  onChange,
}: {
  filters: RecipeFilterOptions;
  onChange: (next: RecipeFilterOptions) => void;
}) {
  const toggleEffort = (effort: RecipeEffort) =>
    onChange({ ...filters, effort: filters.effort === effort ? undefined : effort });

  const toggleMeal = (mealType: RecipeMealType) =>
    onChange({ ...filters, mealType: filters.mealType === mealType ? undefined : mealType });

  return (
    <div className="groups-filter-wrap">
      <Input
        placeholder="Buscar receta o ingrediente..."
        aria-label="Buscar receta o ingrediente"
        value={filters.query ?? ''}
        onChange={(e) => onChange({ ...filters, query: e.target.value || undefined })}
      />
      <div className="groups-filter-bar" role="group" aria-label="Filtrar recetas">
        <button
          type="button"
          className={`groups-filter-chip ${filters.effort === 'heavy_day' ? 'is-active' : ''}`}
          aria-pressed={filters.effort === 'heavy_day'}
          onClick={() => toggleEffort('heavy_day')}
        >
          Día pesado
        </button>
        <button
          type="button"
          className={`groups-filter-chip ${filters.maxMinutes === 20 ? 'is-active' : ''}`}
          aria-pressed={filters.maxMinutes === 20}
          onClick={() =>
            onChange({ ...filters, maxMinutes: filters.maxMinutes === 20 ? undefined : 20 })
          }
        >
          20 min o menos
        </button>
        <button
          type="button"
          className={`groups-filter-chip ${filters.onePan ? 'is-active' : ''}`}
          aria-pressed={Boolean(filters.onePan)}
          onClick={() => onChange({ ...filters, onePan: filters.onePan ? undefined : true })}
        >
          1 sartén
        </button>
        {(['breakfast', 'lunch', 'dinner', 'meal_prep'] as const).map((meal) => (
          <button
            key={meal}
            type="button"
            className={`groups-filter-chip ${filters.mealType === meal ? 'is-active' : ''}`}
            aria-pressed={filters.mealType === meal}
            onClick={() => toggleMeal(meal)}
          >
            {MEAL_LABELS[meal]}
          </button>
        ))}
      </div>
    </div>
  );
}
