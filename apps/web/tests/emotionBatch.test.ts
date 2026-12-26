import { describe, expect, it, vi } from 'vitest';
import { buildEmotionAnalytics, compareEpisodes, comparisonPreview, inferenceText, inferEmotions, type AiChatResponse } from '@laifos/core';
import { filterMoments, focusEntries, momentStats, journalEpisodes, episodePayload } from '../src/features/journal/map/episodes';
import { analyzeBatch, applyBatch, reviewEntries } from '../src/features/journal/map/batchAnalysis';
import type { JournalEntry } from '../src/features/journal/types';

const entry: JournalEntry = {
  id: 'a', title: 'Private title', date: '2026-03-12', updatedAt: 'v1', emotions: [],
  contentHtml: '<p>Dormí mal y estoy cansado.</p><blockquote>Párrafo privado: oculto</blockquote>',
  templateId: 'libre', forReread: false, concepts: [],
};
const candidates = reviewEntries([entry, { ...entry, id: 'b' }], 'all', []);
const signal = new AbortController().signal;

async function chat(): Promise<AiChatResponse> {
  return {
    provider: 'openai', model: 'demo', attempts: [], fallbackUsed: false,
    content: JSON.stringify({ emotions: [
      { label: 'Miedo', quote: 'oculto' },
      { label: 'Cansancio', quote: 'estoy cansado', triggerTags: { label: 'Dormí mal', quote: 'Dormí mal' },
        helpedBy: { label: 'Caminar', quote: 'Me ayudó caminar' } },
      { label: 'Cansado', quote: 'estoy cansado' },
      { label: 'Unknown', quote: 'estoy cansado' },
    ] }),
  };
}

describe('batch emotion analysis', () => {
  it('skips private, empty, older and unsure entries but keeps known emotions', () => {
    const items = reviewEntries([entry, { ...entry, emotions: ['unsure'] },
      { ...entry, emotionCheckIns: [{ emotion: 'Calma', signals: [], confirmedAt: 'v1' }] },
      { ...entry, contentHtml: '<p></p>' }, { ...entry, date: '2025-01-01' },
      { ...entry, contentHtml: '<blockquote>Párrafo privado: oculto</blockquote>' },
    ], '14d', [], new Date(2026, 2, 15));
    expect(items.map((item) => item.labels)).toEqual([[], ['Calma']]);
    expect(items.every((item) => item.body === 'Dormí mal y estoy cansado.')).toBe(true);
  });

  it('sends only each preview and requires evidence for each field', async () => {
    const run = vi.fn(chat);
    const [result] = await analyzeBatch(candidates, run, signal, vi.fn());
    expect(run).toHaveBeenCalledTimes(2);
    expect(run).toHaveBeenCalledWith(expect.objectContaining({
      messages: [{ role: 'user', content: candidates[0].body }],
    }));
    expect(result.predictions).toEqual([{ label: 'Cansancio', quote: 'estoy cansado',
      evidence: { emotion: 'estoy cansado', triggerTags: 'Dormí mal' },
      details: { triggerTags: { label: 'Dormí mal', quote: 'Dormí mal' } } }]);
  });

  it('preserves changed entries, reuses aliases and stores verified excerpts', async () => {
    const results = await analyzeBatch(candidates, chat, signal, vi.fn());
    const actions = { updateEntry: vi.fn(), createEmotion: vi.fn() };
    expect(applyBatch(results, [candidates[0], { ...candidates[1], updatedAt: 'v2' }],
      [{ id: 'tired', label: 'Cansado' }], actions)).toBe(1);
    expect(actions.createEmotion).not.toHaveBeenCalled();
    expect(actions.updateEntry).toHaveBeenCalledWith('a', {
      analysisHash: candidates[0].hash, emotions: ['tired'], emotionCheckIns: [{ emotion: 'Cansado', inferred: true, signals: [],
        evidence: { emotion: 'estoy cansado', triggerTags: 'Dormí mal' },
        confirmedAt: expect.any(String), triggerTags: ['Dormí mal'] }],
    });
    expect(applyBatch(results, [], [], actions)).toBe(0);
  });

  it('keeps earlier results and continues after consecutive failures', async () => {
    const run = vi.fn(chat).mockResolvedValueOnce(await chat()).mockRejectedValue(new Error());
    const results = await analyzeBatch([...candidates, ...candidates], run, signal, vi.fn());
    expect(results.map((r) => r.failed)).toEqual([undefined, true, true, true]);
    expect(run).toHaveBeenCalledTimes(7);
  });

  it('cancels before sending the next text and skips empty text', async () => {
    const controller = new AbortController();
    const run = vi.fn(chat);
    await expect(inferEmotions('', run, signal)).resolves.toEqual([]);
    await expect(analyzeBatch(candidates, run, controller.signal, () => controller.abort()))
      .rejects.toMatchObject({ name: 'AbortError' });
    expect(run).toHaveBeenCalledTimes(1);
  });
});

describe('revisiting existing entries', () => {
  const before = { emotion: 'Cansado', confirmedAt: 'original', note: 'My note', signals: ['Pesadez'],
    triggerTags: ['Vínculos'], helpedNote: 'My help' };
  const other = { emotion: 'Calma', signals: [], confirmedAt: 'original' };
  const catalog = [{ id: 'tired', label: 'Cansado' }, { id: 'calm', label: 'Calma' }];
  const tagged = { ...entry, emotions: ['tired', 'calm'], emotionCheckIns: [before, other],
    contentHtml: entry.contentHtml + '<p>Me quedé en casa. Perdí la clase.</p>' };
  const current = reviewEntries([tagged], 'all', catalog);
  const run = async () => ({ ...await chat(), content: JSON.stringify({ emotions: [
    { label: 'Cansancio', quote: 'estoy cansado', triggerTags: { label: 'Dormí mal', quote: 'Dormí mal' },
      thought: 'oculto', action: 'Me quedé en casa', impact: 'Perdí la clase', worse: 'Inventado' },
    { label: 'Miedo', quote: 'estoy cansado' },
  ] }) });

  it('preserves original labels, notes, previous choices and unrelated check-ins', async () => {
    const send = vi.fn(run);
    const results = await analyzeBatch(current, send, signal, vi.fn());
    expect(send).toHaveBeenCalledWith(expect.objectContaining({
      messages: [{ role: 'user', content: inferenceText(current[0].body, ['Cansado', 'Calma']) }],
    }));
    const actions = { updateEntry: vi.fn(), createEmotion: vi.fn() };
    expect(applyBatch(results, current, catalog, actions)).toBe(1);
    const evidence = { emotion: 'estoy cansado', triggerTags: 'Dormí mal', action: 'Me quedé en casa', impact: 'Perdí la clase' };
    expect(actions.updateEntry).toHaveBeenCalledWith('a', { analysisHash: current[0].hash, emotionCheckIns: [{ ...before, evidence }, other] });
    expect(actions.createEmotion).not.toHaveBeenCalled();
    const saved = reviewEntries([{ ...tagged, emotionCheckIns: [{ ...before, evidence }, other] }], 'all', catalog);
    expect((await analyzeBatch(saved, run, signal, vi.fn()))[0].predictions).toEqual([]);
    expect(journalEpisodes(saved)[0].evidence).toEqual(evidence);
    expect(journalEpisodes([{ ...saved[0], body: 'new text' }])[0].evidence).toEqual({});
    expect(comparisonPreview(episodePayload(saved))).not.toMatch(/Private title|original|My note|My help|oculto|Inventado|2026/);
  });

  it('handles custom emotions and evidence without a matching preset', async () => {
    const [value] = await inferEmotions('sentí desamparo y apreté los puños', async () => ({
      ...await chat(), content: JSON.stringify({ emotions: [
        { label: 'Desamparo', quote: 'sentí desamparo', signals: { quote: 'apreté los puños' } },
      ] }),
    }), signal, ['desamparo']);
    expect(value.evidence.signals).toBe('apreté los puños');
    expect(value.details.signals).toBeUndefined();
  });

  it('checks each quote against its own entry and requires different days for contrasts', async () => {
    const rows = [
      { ref: 1, day: 1, emotions: ['Cansancio'], text: 'Me quedé en casa' },
      { ref: 2, day: 2, emotions: ['Cansancio'], text: 'Salí a caminar' },
    ];
    const sources = [{ ref: 1, quote: 'Me quedé en casa' }, { ref: 2, quote: 'Salí a caminar' }];
    const contrast = { topic: 'contrast', text: 'Una vez saliste y otra te quedaste en casa.', sources };
    const send = vi.fn(async () => ({ ...await chat(), content: JSON.stringify({ findings: [
      contrast, { ...contrast, topic: 'reading', text: 'Falta evidencia', sources: [{ ref: 1, quote: 'Salí a caminar' }] },
      { ...contrast, topic: 'help', text: 'Nada que ver', sources: [{ ref: 3, quote: 'Imaginado' }] },
    ] }) }));
    expect(await compareEpisodes(rows.map((row) => ({ ...row, day: 1 })), send, signal)).toEqual([]);
    expect(await compareEpisodes(rows, send, signal)).toEqual([contrast]);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({
      messages: [{ role: 'user', content: comparisonPreview(rows) }],
    }));
  });

  it('groups aliases, separates fear and anxiety, and intersects by entry rather than day', () => {
    const entries = [['Ansioso', 'Triste'], ['Miedo', 'Tristeza'], ['Ansiedad']].map((emotions, i) => ({
      id: String(i), emotions, title: '', createdAt: '2026-03-02T12:00:00Z',
    }));
    const report = buildEmotionAnalytics(entries, 'all');
    const both = filterMoments(report, ['Ansiedad', 'Tristeza'], true);
    expect(both.map((row) => row.id)).toEqual(['0']);
    expect(filterMoments(report, ['Ansiedad', 'Miedo'], true)).toEqual([]);
    expect(filterMoments(report, ['Ansiedad', 'Miedo'], false)).toHaveLength(3);
    const anxious = filterMoments(report, ['Ansiedad'], false);
    expect(momentStats(anxious, ['Ansiedad'])[0].items).toEqual([{ label: 'Tristeza', days: 1 }]);
    const focused = focusEntries([{ ...current[0], id: '0', labels: ['Ansioso', 'Triste'] }], anxious, ['Ansiedad']);
    expect(focused[0].labels).toEqual(['Ansioso']);
  });
});
