import { useCallback, useState } from 'react';
import type { TodayEquipmentSelection } from '@laifos/core';

function todayKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function storageKey(): string {
  return `laifos.training.today-equipment.${todayKey()}`;
}

function readStoredEquipment(): TodayEquipmentSelection {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(storageKey());
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as TodayEquipmentSelection) : null;
  } catch {
    return null;
  }
}

export function useTodayEquipment() {
  const [todayEquipment, setRawEquipment] = useState<TodayEquipmentSelection>(readStoredEquipment);
  const [overridesByTemplate, setOverridesByTemplate] = useState<
    Record<string, Record<number, string>>
  >({});

  const setTodayEquipment = useCallback((next: TodayEquipmentSelection) => {
    setRawEquipment(next);
    setOverridesByTemplate({});
    if (typeof window === 'undefined') return;
    try {
      if (next === null) window.localStorage.removeItem(storageKey());
      else window.localStorage.setItem(storageKey(), JSON.stringify(next));
    } catch { /* ignore */ }
  }, []);

  const setOverride = useCallback(
    (templateId: string, exerciseIndex: number, replacementId: string | null) => {
      setOverridesByTemplate((prev) => {
        const current = { ...(prev[templateId] ?? {}) };
        if (replacementId) current[exerciseIndex] = replacementId;
        else delete current[exerciseIndex];
        return { ...prev, [templateId]: current };
      });
    },
    [],
  );

  const getOverridesForTemplate = useCallback(
    (templateId: string | undefined): Record<number, string> =>
      templateId ? (overridesByTemplate[templateId] ?? {}) : {},
    [overridesByTemplate],
  );

  return {
    todayEquipment,
    setTodayEquipment,
    setOverride,
    getOverridesForTemplate,
  };
}
