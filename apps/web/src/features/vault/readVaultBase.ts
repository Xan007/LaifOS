import {
  boundarySchema,
  DEFAULT_USER_SETTINGS,
  phraseSchema,
  userSettingsSchema,
  type EncryptedRepo,
  type UserSettings,
} from '@laifos/core';

export function initialSettings(): UserSettings {
  return {
    ...DEFAULT_USER_SETTINGS,
    palette: { preset: 'Grafito', primaryHue: 245, auraHue: 195, intensity: 42 },
  };
}

export async function readVaultBase(repo: EncryptedRepo) {
  const [existing, phrases, boundaries] = await Promise.all([
    repo.get('user_settings', userSettingsSchema, 'settings'),
    repo.list('phrase', phraseSchema),
    repo.list('boundary', boundarySchema),
  ]);
  if (repo.signal.aborted) return;
  const settings = existing ?? { ...initialSettings(), updatedAt: new Date().toISOString() };
  if (!existing) {
    await repo.put('user_settings', userSettingsSchema, settings, { updatedAt: settings.updatedAt });
  }
  return {
    settings,
    phrases: phrases.sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    boundaries: boundaries.sort((a, b) => a.order - b.order),
  };
}
