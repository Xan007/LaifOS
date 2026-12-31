import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { TrainingAiContext } from '../src/features/training/types';

vi.mock('../src/components/ui/MotionSheet', () => ({
  MotionSheet: ({ children, label }: { children: React.ReactNode; label: string }) => (
    <div role="dialog" aria-label={label}>
      {children}
    </div>
  ),
}));

import { ExerciseEditorSheet } from '../src/features/training/ExerciseEditorSheet';

describe('ExerciseEditorSheet AI autofill', () => {
  const configuredAi: TrainingAiContext = {
    hasConfiguredModel: true,
    modelSummary: 'Demo AI',
    runChat: async () => ({ provider: 'gemini', model: 'demo', attempts: [], fallbackUsed: false, content: '{}' }),
  };

  it('shows Autocompletar con IA only when AI model is configured', () => {
    const withAi = renderToStaticMarkup(
      <ExerciseEditorSheet
        allExercises={[]}
        ai={configuredAi}
        initialTitle="planche lean"
        onSave={() => {}}
        onClose={() => {}}
      />,
    );
    expect(withAi).toContain('Autocompletar con IA');
    expect(withAi).toContain('Ver qué se envía');
    expect(withAi).toMatch(/<summary[^>]*>.*Proveedores de IA.*<li>Demo AI<\/li>/);
    expect(withAi).not.toContain('Ver qué se envía (Demo AI)');

    const withoutAi = renderToStaticMarkup(
      <ExerciseEditorSheet
        allExercises={[]}
        initialTitle="planche lean"
        onSave={() => {}}
        onClose={() => {}}
      />,
    );
    expect(withoutAi).not.toContain('Autocompletar con IA');
  });
});
