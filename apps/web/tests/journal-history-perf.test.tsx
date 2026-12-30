// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HistoryResults } from '../src/features/journal/HistoryResults';
import type { JournalEntry, JournalHistoryProps } from '../src/features/journal/types';
import type { useHistoryFilters } from '../src/features/journal/hooks/useHistoryFilters';

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root.unmount();
  });
  container.remove();
});

function makeEntry(index: number): JournalEntry {
  const day = String(Math.max(1, 28 - index)).padStart(2, '0');
  return {
    id: `entry-${index}`,
    title: `Entrada ${index + 1}`,
    date: `2026-12-${day}`,
    createdAt: `2026-12-${day}T12:00:00.000Z`,
    updatedAt: `2026-12-${day}T12:00:00.000Z`,
    contentHtml: `<p>Texto de ejemplo ${index + 1}</p>`,
    coverUrl: index === 0 ? 'data:image/png;base64,iVBORw0KGgo=' : undefined,
    stickerUrl: index === 1 ? 'data:image/png;base64,iVBORw0KGgo=' : undefined,
    templateId: 'libre',
    emotions: [],
    forReread: false,
    concepts: [],
  };
}

function makeFilterState(entries: JournalEntry[]): ReturnType<typeof useHistoryFilters> {
  return {
    searchMode: 'text',
    setSearchMode: vi.fn(),
    query: '',
    setQuery: vi.fn(),
    selectedEmotion: null,
    setSelectedEmotion: vi.fn(),
    selectedTemplate: 'all',
    setSelectedTemplate: vi.fn(),
    onlyReread: false,
    setOnlyReread: vi.fn(),
    filtersOpen: false,
    setFiltersOpen: vi.fn(),
    filterTemplates: [],
    filteredResults: entries.map((entry) => ({ entry, reason: '' })),
    activeFilterCount: 0,
    clearFilters: vi.fn(),
  };
}

describe('HistoryResults progressive rendering', () => {
  it('renders the first 16 entries, lazy-loads images, and reveals remaining entries on click', () => {
    const entries = Array.from({ length: 25 }, (_, i) => makeEntry(i));
    const props: JournalHistoryProps = {
      entries,
      emotions: [],
      templates: [],
      selectedId: entries[0]!.id,
      dark: false,
      viewMode: 'list',
      onChangeViewMode: vi.fn(),
      onSelectEntry: vi.fn(),
      onNewEntry: vi.fn(),
      onPickRandom: vi.fn(),
    };

    act(() => {
      root.render(<HistoryResults state={makeFilterState(entries)} props={props} />);
    });

    const initialItems = container.querySelectorAll('button[type="button"]');
    // 16 entries + 1 "Ver más entradas" button
    expect(initialItems.length).toBe(17);

    const images = [...container.querySelectorAll('img')];
    expect(images.length).toBe(2);
    for (const img of images) {
      expect(img.getAttribute('loading')).toBe('lazy');
      expect(img.getAttribute('decoding')).toBe('async');
    }

    const moreButton = [...container.querySelectorAll('button')].find((btn) =>
      btn.textContent?.includes('Ver más entradas (9 restantes)'),
    );
    expect(moreButton).toBeDefined();

    act(() => {
      moreButton!.click();
    });

    const allItems = container.querySelectorAll('button[type="button"]');
    expect(allItems.length).toBe(25);
  });
});
