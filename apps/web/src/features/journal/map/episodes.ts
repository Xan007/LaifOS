import type { EmotionEvidence } from '@laifos/core';

export const headings: Record<keyof EmotionEvidence, string> = {
  triggerTags: 'Qué pasó antes', emotion: 'Cómo me sentí', signals: 'Qué noté en mí',
  thought: 'Qué pensé', action: 'Cómo reaccioné', impact: 'Cómo me afectó',
  worse: 'Qué lo intensificó', helpedBy: 'Qué me ayudó',
};
