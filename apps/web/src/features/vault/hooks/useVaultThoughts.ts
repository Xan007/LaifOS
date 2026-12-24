import { useCallback, useEffect, useRef, useState } from "react";
import { thoughtSchema, type EncryptedRepo, type Thought } from "@laifos/core";

export interface UseVaultThoughtsResult {
  thoughts: Thought[];
  loading: boolean;
  reload: () => Promise<void>;
  createThought: (
    draft: Partial<Pick<Thought, "id" | "title" | "body" | "topics" | "readWhen" | "linkedEmotions" | "linkedTriggers" | "tinyStep" | "anchorQuote" | "pinned">>,
  ) => Promise<Thought>;
  updateThought: (id: string, patch: Partial<Omit<Thought, "id" | "createdAt">>) => Promise<void>;
  deleteThought: (id: string) => Promise<void>;
  markHelpful: (id: string) => Promise<void>;
  appendPostscript: (id: string, text: string) => Promise<void>;
}

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

function sortThoughts(items: readonly Thought[]): Thought[] {
  return items
    .filter((item) => item.deletedAt === null || item.deletedAt === undefined)
    .slice()
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));
}

export function useVaultThoughts(repo: EncryptedRepo | null): UseVaultThoughtsResult {
  const [thoughts, setThoughts] = useState<Thought[]>([]);
  const [loading, setLoading] = useState(false);
  const writesRef = useRef<Map<string, Promise<void>>>(new Map());

  const enqueue = useCallback((id: string, task: () => Promise<void>) => {
    const pending = writesRef.current;
    const next = (pending.get(id) ?? Promise.resolve()).then(task, task);
    pending.set(id, next);
    void next.finally(() => {
      if (pending.get(id) === next) pending.delete(id);
    });
    return next;
  }, []);

  const reload = useCallback(async () => {
    if (!repo) {
      setThoughts([]);
      return;
    }
    setLoading(true);
    try {
      const list = await repo.list("thought", thoughtSchema);
      setThoughts(sortThoughts(list));
    } finally {
      setLoading(false);
    }
  }, [repo]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const createThought = useCallback<UseVaultThoughtsResult["createThought"]>(
    async (draft) => {
      const now = new Date().toISOString();
      const created: Thought = {
        id: draft.id ?? makeId("tho"),
        title: draft.title ?? "",
        body: draft.body ?? "",
        topics: draft.topics ?? [],
        pinned: draft.pinned ?? false,
        readWhen: draft.readWhen,
        linkedEmotions: draft.linkedEmotions,
        linkedTriggers: draft.linkedTriggers,
        tinyStep: draft.tinyStep,
        anchorQuote: draft.anchorQuote,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      setThoughts((prev) => sortThoughts([created, ...prev.filter((item) => item.id !== created.id)]));
      if (repo) {
        await enqueue(created.id, async () => {
          await repo.put("thought", thoughtSchema, created);
        });
      }
      return created;
    },
    [repo, enqueue],
  );

  const updateThought = useCallback<UseVaultThoughtsResult["updateThought"]>(
    async (id, patch) => {
      const now = new Date().toISOString();
      let updated: Thought | null = null;
      setThoughts((prev) =>
        sortThoughts(
          prev.map((item) => {
            if (item.id !== id) return item;
            updated = { ...item, ...patch, updatedAt: now };
            return updated;
          }),
        ),
      );
      if (repo && updated) {
        const snapshot = updated;
        await enqueue(id, async () => {
          await repo.put("thought", thoughtSchema, snapshot);
        });
      }
    },
    [repo, enqueue],
  );

  const deleteThought = useCallback<UseVaultThoughtsResult["deleteThought"]>(
    async (id) => {
      setThoughts((prev) => prev.filter((item) => item.id !== id));
      if (repo) {
        await repo.softDelete("thought", thoughtSchema, id);
      }
    },
    [repo],
  );

  const markHelpful = useCallback<UseVaultThoughtsResult["markHelpful"]>(
    async (id) => {
      const now = new Date().toISOString();
      let updated: Thought | null = null;
      setThoughts((prev) =>
        sortThoughts(
          prev.map((item) => {
            if (item.id !== id) return item;
            updated = {
              ...item,
              helpfulCount: (item.helpfulCount ?? 0) + 1,
              lastHelpfulAt: now,
              updatedAt: now,
            };
            return updated;
          }),
        ),
      );
      if (repo && updated) {
        const snapshot = updated;
        await enqueue(id, async () => {
          await repo.put("thought", thoughtSchema, snapshot);
        });
      }
    },
    [repo, enqueue],
  );

  const appendPostscript = useCallback<UseVaultThoughtsResult["appendPostscript"]>(
    async (id, text) => {
      const clean = text.trim();
      if (!clean) return;
      const now = new Date().toISOString();
      let updated: Thought | null = null;
      setThoughts((prev) =>
        sortThoughts(
          prev.map((item) => {
            if (item.id !== id) return item;
            updated = {
              ...item,
              postscripts: [...(item.postscripts ?? []), { id: makeId("ps"), text: clean, createdAt: now }],
              updatedAt: now,
            };
            return updated;
          }),
        ),
      );
      if (repo && updated) {
        const snapshot = updated;
        await enqueue(id, async () => {
          await repo.put("thought", thoughtSchema, snapshot);
        });
      }
    },
    [repo, enqueue],
  );

  return { thoughts, loading, reload, createThought, updateThought, deleteThought, markHelpful, appendPostscript };
}
