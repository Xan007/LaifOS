import { canonicalEmotionKey } from './emotions/emotionCheckIn';
import {
  AiRouterError,
  type JournalAiMode,
} from '@laifos/core';

export interface JournalAiModeOption {
  readonly id: JournalAiMode;
  readonly label: string;
  readonly shortLabel: string;
  readonly hint: string;
}

export const JOURNAL_AI_MODES: readonly JournalAiModeOption[] = [
  {
    id: 'opinion',
    label: 'Leer y opinar',
    shortLabel: 'Leer',
    hint: 'Te da una lectura tranquila y cercana.',
  },
  {
    id: 'organize',
    label: 'Título y emociones',
    shortLabel: 'Organizar',
    hint: 'Solo sugiere nombre y etiquetas sin comentar el texto.',
  },
  {
    id: 'both',
    label: 'Completo',
    shortLabel: 'Completo',
    hint: 'Lectura cercana más sugerencias de título y emociones.',
  },
] as const;

export function getJournalAssistantHeading(assistantName?: string): string {
  const cleaned = assistantName?.trim();
  return cleaned ? `Opinión de ${cleaned}` : 'Opinión de la IA';
}

export function formatJournalAiError(error: unknown): string {
  if (error instanceof AiRouterError) {
    if (error.code === 'NO_MODELS_CONFIGURED') {
      return 'Todavía no hay un proveedor de IA configurado. Puedes añadirlo en Ajustes.';
    }
    const lastAttempt = error.attempts.findLast((attempt) => !attempt.ok);
    if (lastAttempt?.reason === 'auth') {
      return 'Tu proveedor rechazó la credencial. Revísala en Ajustes.';
    }
    if (lastAttempt?.reason === 'rate_limit') {
      return 'Se alcanzó el límite de uso temporal de tu proveedor. Inténtalo en un momento.';
    }
    if (lastAttempt?.reason === 'timeout') {
      return 'La respuesta tardó demasiado. Puedes volver a intentarlo.';
    }
    return 'No se pudo obtener respuesta en este momento. Revisa tu conexión o tus ajustes.';
  }
  if (error instanceof Error && error.name === 'AbortError') {
    return 'Lectura detenida.';
  }
  return 'No se pudo completar la lectura ahora mismo.';
}

export function toggleEmotionLabel(list: readonly string[], label: string): string[] {
  const key = canonicalEmotionKey(label);
  if (!key) return [...list];
  const rest = list.filter((item) => canonicalEmotionKey(item) !== key);
  return rest.length === list.length ? [...list, label.trim()] : rest;
}
