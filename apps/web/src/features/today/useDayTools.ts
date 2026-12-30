import { useEffect, useState } from 'react';
import {
  academicTermSchema,
  campusSchema,
  stageRecordSchema,
  stageSchema,
  type AcademicTerm,
  type Campus,
  type Stage,
} from '@laifos/core';
import { useVault } from '../vault/VaultContext';

interface Data {
  term?: AcademicTerm;
  stages: Stage[];
  stage?: Stage;
  campus?: Campus;
  shared?: Campus;
}

function sortStages(list: readonly Stage[]): Stage[] {
  return [...list].sort(
    (a, b) =>
      (a.order ?? 999) - (b.order ?? 999) ||
      a.end.localeCompare(b.end) ||
      b.updatedAt.localeCompare(a.updatedAt),
  );
}

export function useDayTools(enabled = true) {
  const { getRepo, agentRevision } = useVault();
  const [data, set] = useState<Data>();
  const [error, report] = useState('');
  const [revision, reload] = useState(0);
  const [busy, wait] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const repo = getRepo();
    Promise.all([
      repo.list('stage', stageRecordSchema),
      repo.get('campus', campusSchema, 'campus-private'),
      repo.get('campus', campusSchema, 'campus-shared'),
    ]).then(([records, campus, shared]) => {
      if (!active || repo.signal.aborted) return;
      let term: AcademicTerm | undefined;
      const stages: Stage[] = [];
      for (const rec of records) {
        if (rec.id === 'academic-term') term = rec as AcademicTerm;
        else stages.push(rec as Stage);
      }
      const sorted = sortStages(stages);
      set({
        term,
        stages: sorted,
        stage: sorted[0],
        campus: campus ?? undefined,
        shared: shared ?? undefined,
      });
      report('');
    }).catch(() => {
      if (active && !repo.signal.aborted) report('No se pudo cargar la etapa y el horario.');
    });
    return () => { active = false; };
  }, [enabled, getRepo, agentRevision.campus, agentRevision.stage, revision]);

  async function saveStage(value: Stage) {
    if (busy || !data) return false;
    wait(true);
    report('');
    const repo = getRepo();
    try {
      await repo.put('stage', stageSchema, value, { updatedAt: value.updatedAt });
      if (repo.signal.aborted) return false;
      set((prev) => {
        if (!prev) return prev;
        const others = prev.stages.filter((s) => s.id !== value.id);
        const sorted = sortStages([...others, value]);
        return { ...prev, stages: sorted, stage: sorted[0] };
      });
      reload((n) => n + 1);
      return true;
    } catch {
      report('No se pudo guardar. Inténtalo otra vez.');
      return false;
    } finally {
      wait(false);
    }
  }

  async function removeStage(id: string) {
    if (busy || !data) return false;
    wait(true);
    report('');
    const repo = getRepo();
    try {
      await repo.softDelete('stage', stageSchema, id);
      if (repo.signal.aborted) return false;
      set((prev) => {
        if (!prev) return prev;
        const sorted = prev.stages.filter((s) => s.id !== id);
        return { ...prev, stages: sorted, stage: sorted[0] };
      });
      reload((n) => n + 1);
      return true;
    } catch {
      report('No se pudo guardar. Inténtalo otra vez.');
      return false;
    } finally {
      wait(false);
    }
  }

  async function write(key: 'term' | 'stage' | 'campus' | 'shared', value?: Stage | Campus | AcademicTerm) {
    if (busy || !data) return false;
    if (key === 'stage') {
      if (!value) {
        const targetId = data.stage?.id ?? 'current-stage';
        return removeStage(targetId);
      }
      return saveStage(value as Stage);
    }
    wait(true);
    report('');
    const repo = getRepo();
    try {
      if (!value) {
        if (key === 'term') await repo.softDelete('stage', academicTermSchema, 'academic-term');
        else await repo.softDelete('campus', campusSchema, 'campus-shared');
      } else if (value.id === 'academic-term') {
        await repo.put('stage', academicTermSchema, value, { updatedAt: value.updatedAt });
      } else {
        await repo.put('campus', campusSchema, value, { updatedAt: value.updatedAt });
      }
      if (repo.signal.aborted) return false;
      set((prev) => (prev ? { ...prev, [key]: value } : prev));
      reload((n) => n + 1);
      return true;
    } catch {
      report('No se pudo guardar. Inténtalo otra vez.');
      return false;
    } finally {
      wait(false);
    }
  }

  return { data, busy, error, write, saveStage, removeStage, retry: () => reload((n) => n + 1) };
}
