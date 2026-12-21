import { describe, expect, it } from 'vitest';
import { AiRouterError } from '@laifos/core';
import {
  formatJournalAiError,
  getJournalAssistantHeading,
  JOURNAL_AI_MODES,
  toggleEmotionLabel,
} from '../src/features/journal/journalAi';

describe('journalAi UI helpers', () => {
  it('exposes the 3 clean modes in order with opinion first', () => {
    expect(JOURNAL_AI_MODES.map((m) => m.id)).toEqual(['opinion', 'organize', 'both']);
    expect(JOURNAL_AI_MODES.map((m) => m.label)).toEqual([
      'Leer y opinar',
      'Título y emociones',
      'Completo',
    ]);
  });

  it('formats assistant heading gracefully with or without configured name', () => {
    expect(getJournalAssistantHeading('Bria')).toBe('Opinión de Bria');
    expect(getJournalAssistantHeading('  LaifOS  ')).toBe('Opinión de LaifOS');
    expect(getJournalAssistantHeading('')).toBe('Opinión de la IA');
    expect(getJournalAssistantHeading('   ')).toBe('Opinión de la IA');
    expect(getJournalAssistantHeading(undefined)).toBe('Opinión de la IA');
  });

  it('toggles emotion labels case-insensitively', () => {
    expect(toggleEmotionLabel(['Cansado', 'Calma'], 'cansado')).toEqual(['Calma']);
    expect(toggleEmotionLabel(['Calma'], 'Alivio')).toEqual(['Calma', 'Alivio']);
  });

  it('formats AI errors in calm Spanish without exposing raw model IDs', () => {
    const noModels = new AiRouterError('NO_MODELS_CONFIGURED', 'No models', []);
    expect(formatJournalAiError(noModels)).toContain('Ajustes');

    const failed = new AiRouterError('ALL_MODELS_FAILED', 'groq/openai/gpt-oss-120b failed', [
      { provider: 'groq', model: 'openai/gpt-oss-120b', ok: false, reason: 'rate_limit', status: 429 },
    ]);
    const formatted = formatJournalAiError(failed);
    expect(formatted).not.toContain('groq');
    expect(formatted).not.toContain('gpt-oss-120b');
    expect(formatted).toContain('límite de uso');
  });
});
