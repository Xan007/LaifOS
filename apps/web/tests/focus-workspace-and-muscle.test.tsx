import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { FocusWorkspaceLayout } from '../src/components/layout/FocusWorkspaceLayout';
import { cycleMuscleSelection } from '../src/features/training/MusclePickerMap';
import { TrainingMobileList } from '../src/features/training/TrainingMobileList';

describe('cycleMuscleSelection', () => {
  it('cycles none -> primary -> secondary -> none', () => {
    const step1 = cycleMuscleSelection('chest', [], []);
    expect(step1).toEqual({ primaryMuscles: ['chest'], secondaryMuscles: [] });

    const step2 = cycleMuscleSelection('chest', step1.primaryMuscles, step1.secondaryMuscles);
    expect(step2).toEqual({ primaryMuscles: [], secondaryMuscles: ['chest'] });

    const step3 = cycleMuscleSelection('chest', step2.primaryMuscles, step2.secondaryMuscles);
    expect(step3).toEqual({ primaryMuscles: [], secondaryMuscles: [] });
  });

  it('preserves other muscles while cycling one muscle', () => {
    const next = cycleMuscleSelection('triceps', ['chest', 'triceps'], ['deltoids']);
    expect(next).toEqual({ primaryMuscles: ['chest'], secondaryMuscles: ['deltoids', 'triceps'] });
  });
});

describe('FocusWorkspaceLayout', () => {
  it('renders desktop split view without redundant activeTitle breadcrumb', () => {
    const html = renderToStaticMarkup(
      <FocusWorkspaceLayout
        storageKey="test-split"
        panelLabel="Entreno"
        activeTitle="Empuje y Core"
        mobilePattern="title-switcher"
        panel={<div>Panel content</div>}
      >
        <div>Main content</div>
      </FocusWorkspaceLayout>,
    );
    expect(html).toContain('Panel content');
    expect(html).toContain('Main content');
    expect(html).not.toContain('Empuje y Core');
    expect(html).toContain('Ocultar panel');
  });

  it('supports stack mobilePattern without crashing during SSR', () => {
    const html = renderToStaticMarkup(
      <FocusWorkspaceLayout
        storageKey="test-stack"
        panelLabel="Mis planes"
        mobilePattern="stack"
        mobileBackLabel="Planes"
        panel={<div>Planes list</div>}
      >
        <div>Plan detail</div>
      </FocusWorkspaceLayout>,
    );
    expect(html).toContain('Planes list');
    expect(html).toContain('Plan detail');
  });
});

describe('TrainingMobileList', () => {
  it('renders full-screen exercises list with Entreno back button and search', () => {
    const html = renderToStaticMarkup(
      <TrainingMobileList
        kind="exercises"
        exercises={[
          {
            id: 'ex-1',
            name: 'Flexiones inclinadas',
            pattern: 'push_h',
            mode: 'reps',
            equipment: 'wall_bench',
            primaryMuscles: ['chest', 'triceps'],
            secondaryMuscles: [],
            mediaLinks: [],
            createdAt: '2026-12-25T00:00:00.000Z',
            updatedAt: '2026-12-25T00:00:00.000Z',
            deletedAt: null,
          },
        ]}
        notes={[]}
        onSelectExercise={() => undefined}
        onSelectNote={() => undefined}
        onNewExercise={() => undefined}
        onNewNote={() => undefined}
        onBackToHome={() => undefined}
      />,
    );
    expect(html).toContain('Entreno');
    expect(html).toContain('Ejercicios');
    expect(html).toContain('Flexiones inclinadas');
    expect(html).toContain('Buscar ejercicio');
  });
});
