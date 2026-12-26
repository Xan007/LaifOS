import { useMemo } from 'react';
import { useVault } from '../vault/VaultContext';
import { useVaultAi } from '../vault/useVaultAi';

import { HabitsView, type HabitsViewProps } from './HabitsView';
import type { HabitRootAiContext } from './rootIdeas';

export function VaultHabitsView(props: Omit<HabitsViewProps, 'ai' | 'trainingAi'>) {
  const { settings } = useVault();
  const { hasConfiguredModel, runChat } = useVaultAi();


  const modelSummary = useMemo(
    () =>
      settings.aiFallbackChain
        .filter((entry) => entry.enabled && entry.model.trim())
        .map((entry) => `${entry.provider} / ${entry.model.trim()}`)
        .join(', '),
    [settings.aiFallbackChain],
  );

  const ai: HabitRootAiContext = useMemo(
    () => ({
      hasConfiguredModel,
      fullAuto: settings.assistant?.agentPolicy === 'full_auto',
      modelSummary,
      runChat,
    }),
    [hasConfiguredModel, modelSummary, runChat, settings.assistant?.agentPolicy],
  );

  return (
    <HabitsView
      {...props}
      ai={ai}

      trainingAi={{ hasConfiguredModel, modelSummary, runChat }}
    />
  );
}
