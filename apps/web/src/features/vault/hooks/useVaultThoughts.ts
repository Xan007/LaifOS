import { useCallback, useEffect, useRef, useState } from "react";
import { thoughtSchema, type EncryptedRepo, type Thought } from "@laifos/core";

export interface UseVaultThoughtsResult {
  thoughts: Thought[];
  loading: boolean;
  reload: () => Promise<void>;
  createThought: (
    draft: Partial<Pick<Thought, "id" | "title" | "body" | "topics" | "readWhen" | "linkedEmotions" | "linkedTriggers" | "tinyStep" | "anchorQuote" | "pinned" | "rereadMode">>,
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
    const cleanup = () => {
      if (pending.get(id) === next) pending.delete(id);
    };
    void next.then(cleanup, cleanup);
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
        rereadMode: draft.rereadMode,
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
      if (!repo) throw new Error("Vault locked");
      await enqueue(created.id, async () => {
        await repo.put("thought", thoughtSchema, created);
        setThoughts(prev => sortThoughts([created, ...prev.filter(item => item.id !== created.id)]));
      });
      return created;
    },
    [repo, enqueue],
  );

  // Read the latest committed version inside the per-writing queue, outside React updaters.
  const mutate = useCallback((id: string, change: (item: Thought) => Partial<Thought>) =>
    enqueue(id, async () => {
      if (!repo) throw new Error("Vault locked");
      const current = await repo.get("thought", thoughtSchema, id);
      if (!current) throw new Error("Writing unavailable");
      const updated = { ...current, ...change(current), id, updatedAt: new Date().toISOString() };
      await repo.put("thought", thoughtSchema, updated);
      setThoughts(prev => sortThoughts(prev.map(item => item.id === id ? updated : item)));
    }), [repo, enqueue]);

  const updateThought = useCallback<UseVaultThoughtsResult["updateThought"]>(
    (id, patch) => mutate(id, () => patch), [mutate],
  );

  const deleteThought = useCallback((id: string) => enqueue(id, async () => {
    if (!repo) throw new Error("Vault locked");
    // Keep only a sync tombstone, without the writing, tags or postscripts.
    const deletedAt = new Date().toISOString();
    const tombstone = thoughtSchema.parse({ id, createdAt: deletedAt, updatedAt: deletedAt, deletedAt });
    await repo.put("thought", thoughtSchema, tombstone, { deletedAt, updatedAt: deletedAt });
    setThoughts(prev => prev.filter(item => item.id !== id));
  }), [repo, enqueue]);

  const markHelpful = useCallback((id: string) => mutate(id, item => ({
    helpfulCount: (item.helpfulCount ?? 0) + 1,
    lastHelpfulAt: new Date().toISOString(),
  })), [mutate]);

  const appendPostscript = useCallback(async (id: string, text: string) => {
    if (!text.trim()) return;
    await mutate(id, item => ({
      postscripts: [...(item.postscripts ?? []), {
        id: makeId("ps"), text: text.trim(), createdAt: new Date().toISOString(),
      }],
    }));
  }, [mutate]);

  return { thoughts, loading, reload, createThought, updateThought, deleteThought, markHelpful, appendPostscript };
}
