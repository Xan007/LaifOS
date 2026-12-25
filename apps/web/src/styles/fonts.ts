/* Core UI font eager for zero-FOUT first paint; secondary families load on demand. */
import '@fontsource/plus-jakarta-sans/latin-400.css';
import '@fontsource/plus-jakarta-sans/latin-500.css';
import '@fontsource/plus-jakarta-sans/latin-600.css';

const loaded = new Set<string>(['clean']);

export function ensureTypographyFont(font: string): void {
  if (loaded.has(font)) return;
  loaded.add(font);
  if (font === 'editorial') {
    void Promise.all([
      import('@fontsource/newsreader/latin-400.css'),
      import('@fontsource/newsreader/latin-400-italic.css'),
      import('@fontsource/newsreader/latin-500.css'),
      import('@fontsource/newsreader/latin-600.css'),
    ]);
  } else if (font === 'soft') {
    void Promise.all([
      import('@fontsource/dm-sans/latin-400.css'),
      import('@fontsource/dm-sans/latin-500.css'),
      import('@fontsource/dm-sans/latin-600.css'),
    ]);
  } else if (font === 'precise') {
    void Promise.all([
      import('@fontsource/jetbrains-mono/latin-400.css'),
      import('@fontsource/jetbrains-mono/latin-500.css'),
    ]);
  }
}

export function ensureAllPreviewFonts(): void {
  ensureTypographyFont('editorial');
  ensureTypographyFont('soft');
  ensureTypographyFont('precise');
}

export function ensureHandwritingFont(): void {
  if (loaded.has('handwriting')) return;
  loaded.add('handwriting');
  void import('@fontsource/patrick-hand/latin-400.css');
}
