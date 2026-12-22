import { useState } from 'react';
import { usePlatform } from '@laifos/platform';
import type { PetBehaviorConfig, EntityProfile } from '@laifos/entities';
import { PetTalk } from './PetTalk';
import type { DrawingStore } from './project';
import { useDesktopPet } from './useDesktopPet';
const commands = {
  Salta: 'jump',
  Trepa: 'climb',
  Saluda: 'wave',
  Siéntate: 'sit',
  Juega: 'play',
  Pelea: 'fight',
  Duerme: 'sleep',
  Despierta: 'wake',
} as const;
export function useDesktopActions(
  repo: DrawingStore | null,
  active: EntityProfile[],
  simple: boolean,
  typing: boolean,
  options: PetBehaviorConfig,
  open: (p: EntityProfile) => void,
  savePreference: (p: EntityProfile, patch: Partial<EntityProfile>) => Promise<boolean | undefined>,
) {
  const { windowControl } = usePlatform();
  const [talk, setTalk] = useState<string>();
  const speaker = active.find((p) => p.id === talk);
  const desktop = useDesktopPet(repo, active, simple, typing, options, (id, a) => {
    if (a === 'calm') {
      for (const item of active) void savePreference(item, { sleeping: true });
      return;
    }
    const p = active.find((item) => item.id === id);
    if (!p) return;
    if (a === 'studio') void open(p);
    if (a === 'talk') setTalk(id);
    if (a === 'sleep' || a === 'wake') void savePreference(p, { sleeping: a === 'sleep' });
    if (a === 'sm' || a === 'md' || a === 'lg') void savePreference(p, { scale: a });
    if (a === 'wander' || a === 'perch' || a === 'stationary') void savePreference(p, { movementMode: a });
    if (a === 'hide') {
      const until = new Date();
      until.setHours(24, 0, 0, 0);
      void savePreference(p, { hiddenUntil: until.toISOString() });
    }
  });

  return {
    desktop,
    dialog: speaker && repo && (
      <PetTalk
        profile={speaker}
        close={() => setTalk(undefined)}
        remote={(command) => {
          const kind = commands[command];
          if (kind === 'sleep' || speaker.sleeping)
            void savePreference(speaker, { sleeping: kind === 'sleep' });
          void windowControl.sendDesktopPetReaction({ kind, id: speaker.id });
        }}
        saveLines={async (lines) =>
          !!(await savePreference(speaker, {
            dialogues: [
              ...speaker.dialogues.filter((d) => d.trigger !== 'ambient'),
              { trigger: 'ambient', lines },
            ],
          }))
        }
      />
    ),
  };
}
