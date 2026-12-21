import { z } from "zod";
import { encryptedRecordSchema, journalEntrySchema, type EncryptedRecord } from "../schemas/index.ts";
import { validateRecord, VaultStaging } from "../vault/staging.ts";
import type { FolderState } from "./cloud-folder.ts";

export const changeSchema = z.object({ record: encryptedRecordSchema, ancestors: z.array(z.string()) });
export type Change = z.infer<typeof changeSchema>;

export function localChanges(records: EncryptedRecord[], state: FolderState): Change[] {
  const heads = new Map(state.heads.map(h => [h.id, h]));
  return records.map(record => {
    const head = heads.get(record.id);
    const ancestors = head ? [...head.ancestors] : [];
    if (head && head.iv !== record.envelope.iv && record.entityType === "journal_entry") ancestors.push(head.iv);
    return { record, ancestors };
  });
}

function compare({record: a}: Change, {record: b}: Change) {
  return Date.parse(a.updatedAt) - Date.parse(b.updatedAt) || a.version - b.version ||
    (a.envelope.iv > b.envelope.iv ? 1 : -1);
}

// Remove causal predecessors before comparing concurrent tips. This works even
// when the provider returns batches out of order or both peers wrote offline.
export async function mergeChanges(key: CryptoKey, changes: Change[]) {
  const groups = new Map<string, Map<string, Change>>();
  for (const change of changes) {
    const { record } = change;
    const group = groups.get(record.id) ?? new Map<string, Change>();
    const prior = group.get(record.envelope.iv);
    if (!prior || change.ancestors.length > prior.ancestors.length) group.set(record.envelope.iv, change);
    groups.set(record.id, group);
  }
  const result: Change[] = [];
  const copies = new VaultStaging(key);
  for (const group of groups.values()) {
    const all = [...group.values()];
    const journal = all[0]?.record.entityType === "journal_entry";
    const previous = new Set(all.flatMap(c => c.ancestors));
    const tips = all.filter(c => !journal || !previous.has(c.record.envelope.iv)).sort(compare);
    const winner = tips.pop();
    if (!winner || all.some(c => c.record.entityType !== winner.record.entityType))
      throw new Error("Cambios incompatibles.");
    result.push(winner);
    if (!journal) continue;
    for (const {record} of tips) {
      const id = "conflict-" + record.envelope.iv;
      if (record.deletedAt || groups.has(id)) continue;
      const entry = journalEntrySchema.parse(await validateRecord(key, record));
      await copies.put("journal_entry", journalEntrySchema, {
        ...entry, id, title: (entry.title || "Sin título") + " (copia en conflicto)",
      }, { updatedAt: record.updatedAt });
    }
  }
  for (const record of copies.records) result.push({ record, ancestors: [] });
  return result;
}
