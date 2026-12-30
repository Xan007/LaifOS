import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { SceneLinks } from '../src/features/album/SceneLinks';
import { PaperHistory } from '../src/features/album/Jar';
import { PlanPile } from '../src/features/album/PlanPile';
import { blank, stage } from '../src/features/plans/model';
import type { Tasks } from '../src/features/plans/types';

const noop = () => {};

it('keeps secondary destinations reachable through a single disclosure', () => {
  const links = (more: boolean) => renderToStaticMarkup(
    <SceneLinks count={0} more={more} expand={noop} open={noop} visit={noop} />,
  );
  const initial = links(false);
  expect(initial.match(/<button/g)).toHaveLength(4);
  for (const label of ['Álbum', 'Papelitos', 'Diario']) expect(initial).toContain(label);
  expect(initial).toContain('aria-expanded="false"');
  const expanded = links(true);
  for (const label of ['Entreno', 'Hábitos']) {
    expect(initial).not.toContain(label);
    expect(expanded).toContain(label);
  }
});

it('limits the shelf while keeping the newest jar and its contents visible', () => {
  const now = '2026-01-01T12:00:00Z';
  const tasks: Tasks = {
    write: noop,
    list: Array.from({ length: 121 }, (_, i) => ({
      id: String(i), text: 'Task ' + i, done: true, bucket: 'today',
      createdAt: now, updatedAt: now, completedAt: now,
    })),
  };
  const html = renderToStaticMarkup(<PaperHistory tasks={tasks} />);
  expect(html.match(/aria-label="Frasco [0-9]+"/g)).toHaveLength(7);
  expect(html).toContain('aria-label="Frasco 13"');
  expect(html.match(/class="memory-row"/g)).toHaveLength(1);
});

it('only draws steps on the front sheet and keeps the whole grid available', () => {
  const finished = stage('Test', 'Step');
  finished.steps[0].art = { drawing: 'test' };
  const plans = Array.from({ length: 12 }, (_, index) => ({
    ...blank(), id: String(index), title: 'Plan ' + index, stages: [finished],
  }));
  const render = (stacked: boolean) => renderToStaticMarkup(
    <PlanPile plans={plans} stacked={stacked} visit={noop} />,
  );
  const stack = render(true);
  expect(stack.match(/class="sheet-slot"/g)).toHaveLength(4);
  expect(stack.match(/class="scrap-step"/g)).toHaveLength(1);
  const reopened = renderToStaticMarkup(
    <PlanPile plans={plans} stacked initialId="7" visit={noop} />,
  );
  expect(reopened.indexOf('Abrir Plan 7')).toBeGreaterThan(-1);
  expect(reopened.indexOf('Abrir Plan 7')).toBeLessThan(reopened.indexOf('Abrir Plan 8'));
  const grid = render(false);
  expect(grid.match(/class="sheet-slot"/g)).toHaveLength(12);
  expect(grid).not.toContain('scrap-step');
});
