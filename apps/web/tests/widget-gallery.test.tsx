import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { WidgetGallery } from '../src/features/settings/WidgetGallery';

it('renders both Android widgets in both sizes with discreet routine labels', () => {
  const preview = renderToStaticMarkup(<WidgetGallery discrete />);
  expect(preview.match(/viewBox="0 0 144 144"/g)).toHaveLength(2);
  expect(preview.match(/viewBox="0 0 304 144"/g)).toHaveLength(2);
  expect(preview.match(/aria-pressed=/g)).toHaveLength(8);
  expect(preview).toContain('Entreno');
  expect(preview).not.toContain('Empuje');
  expect(preview).not.toContain('NaN');
  expect(renderToStaticMarkup(<WidgetGallery discrete={false} />)).toContain('Empuje');
});
