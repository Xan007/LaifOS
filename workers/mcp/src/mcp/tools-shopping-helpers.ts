import { priceBookSchema, type PriceBookEntry } from "@laifos/core";
import { z } from "zod";
import type { McpToolDef } from "./tools.ts";

export const copInt = z.number().int().min(0).max(999999999);
export const eanCode = z.string().regex(/^(?:\d{8}|\d{12,14})$/).optional();
export const pluCode = z.string().trim().min(1).max(32).optional();

export async function persistBookChanges(
  repo: Parameters<McpToolDef["execute"]>[0],
  existingRecords: Array<{ data: PriceBookEntry; version: number }>,
  nextBook: PriceBookEntry[],
  now: string,
): Promise<number> {
  const byId = new Map(existingRecords.map((r) => [r.data.id, r]));
  let updatedCount = 0;
  for (const entry of nextBook) {
    const prev = byId.get(entry.id);
    if (!prev || JSON.stringify(prev.data) !== JSON.stringify(entry)) {
      await repo.put("price_book", priceBookSchema, { ...entry, updatedAt: now, deletedAt: null }, {
        baseVersion: prev?.version ?? 0,
        updatedAt: now,
      });
      updatedCount++;
    }
  }
  return updatedCount;
}
