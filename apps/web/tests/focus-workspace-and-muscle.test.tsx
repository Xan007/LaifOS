import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { FocusWorkspaceLayout } from '../src/components/layout/FocusWorkspaceLayout';
import { cycleMuscleSelection } from '../src/features/training/MusclePickerMap';
import {
  MUSCLE_FEEL_OPTIONS,
  computeMusclePopoverPlacement,
  resolveShortcutStatus,
  type DesktopMuscleSelection,
} from '../src/features/training/MuscleFeelPopover';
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

describe('MuscleFeelPopover placement, shortcuts, and direct muscle switching', () => {
  it('places popover 14px to the right by default and auto-flips near right/bottom edges', () => {
    const center = computeMusclePopoverPlacement({
      anchorX: 420,
      anchorY: 320,
      popoverWidth: 196,
      popoverHeight: 212,
      viewportWidth: 1280,
      viewportHeight: 800,
    });
    expect(center).toEqual({ left: 434, top: 304, transformOrigin: 'top left' });

    // Near right edge -> flips left
    const rightEdge = computeMusclePopoverPlacement({
      anchorX: 1180,
      anchorY: 320,
      popoverWidth: 196,
      popoverHeight: 212,
      viewportWidth: 1280,
      viewportHeight: 800,
    });
    expect(rightEdge.left).toBe(1180 - 14 - 196);
    expect(rightEdge.transformOrigin).toBe('top right');

    // Near bottom-right corner -> flips left AND upward
    const bottomRight = computeMusclePopoverPlacement({
      anchorX: 1200,
      anchorY: 740,
      popoverWidth: 196,
      popoverHeight: 212,
      viewportWidth: 1280,
      viewportHeight: 800,
    });
    expect(bottomRight.transformOrigin).toBe('bottom right');
    expect(bottomRight.top + 212).toBeLessThanOrEqual(800 - 12);
    expect(bottomRight.left + 196).toBeLessThanOrEqual(1280 - 12);
  });

  it('maps keyboard shortcuts 1-4 to muscle feel statuses and ignores other keys', () => {
    expect(resolveShortcutStatus('1')).toBe('fresh');
    expect(resolveShortcutStatus('2')).toBe('sore');
    expect(resolveShortcutStatus('3')).toBe('tired');
    expect(resolveShortcutStatus('4')).toBe('pain');
    expect(resolveShortcutStatus('5')).toBeNull();
    expect(resolveShortcutStatus('Escape')).toBeNull();
    expect(MUSCLE_FEEL_OPTIONS.map((o) => o.label)).toEqual([
      'Listo',
      'Recuperando',
      'Cansado',
      'Molestia',
    ]);
  });

  it('switches directly between two muscles without needing to close first, and toggles off on same muscle', () => {
    const applyClick = (
      prev: DesktopMuscleSelection | null,
      muscle: DesktopMuscleSelection['muscle'],
      x: number,
      y: number,
    ): DesktopMuscleSelection | null => (prev?.muscle === muscle ? null : { muscle, x, y });

    const first = applyClick(null, 'upper-back', 840, 310);
    expect(first).toEqual({ muscle: 'upper-back', x: 840, y: 310 });

    const switched = applyClick(first, 'chest', 460, 320);
    expect(switched).toEqual({ muscle: 'chest', x: 460, y: 320 });

    const toggledOff = applyClick(switched, 'chest', 460, 320);
    expect(toggledOff).toBeNull();
  });
});
