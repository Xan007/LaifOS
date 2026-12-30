import { routeNames } from '../../chat/chatConsent';
import { useAgentTurn } from '../../chat/useAgentTurn';
import type { LaifosAgentContext } from '@laifos/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  chatMessageSchema,
  chatThreadSchema,
  type ChatCitedRef,
  type ChatMessage,
  type ChatThread,
} from '@laifos/core';
import { formatAiError, useVaultAi } from '../useVaultAi';
import { useVault } from '../VaultContext';
import {
  buildChatSystemPrompt,
  mapThread, journalContext, isLegacySeed,
  type StartChatFromEntryParams,
} from './vaultChatHelpers';
export type { StartChatFromEntryParams } from './vaultChatHelpers';
export function useVaultChat(ui: LaifosAgentContext['ui']) {
  const agent = useAgentTurn(ui);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const { status, settings, getRepo } = useVault();
  const { hasConfiguredModel, runChat, activeAttempt, reasoning } = useVaultAi();
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const pendingDraftRef = useRef<string | null>(null);
  useEffect(() => {
    if (pendingDraftRef.current !== null) {
      setDraft(pendingDraftRef.current);
      pendingDraftRef.current = null;
      return;
    }
    setDraft('');
  }, [activeThreadId]);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setError(null), [activeThreadId]);
  const [lastModelInfo, setLastModelInfo] = useState<string | null>(null);
  const pendingThreads = useRef(new Map<string, Promise<unknown>>());
  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => {
    if (status !== 'unlocked') {
      abortRef.current?.abort();
      setThreads([]);
      setMessages([]);
      setActiveThreadId(null);
      setGenerating(false);
      setError(null);
      setLastModelInfo(null);
      return;
    }
    let active = true;
    const repo = getRepo();
    Promise.all([
      repo.list('chat_thread', chatThreadSchema),
      repo.list('chat_message', chatMessageSchema),
    ]).then(([loadedThreads, loadedMessages]) => {
      if (!active) return;
      const sortedThreads = loadedThreads.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      setThreads(sortedThreads);
      setLoading(false);
      setMessages(loadedMessages.sort((a, b) => a.createdAt.localeCompare(b.createdAt)));
      setActiveThreadId((id) =>
        sortedThreads.some((thread) => thread.id === id) ? id : (sortedThreads[0]?.id ?? null),
      );
      setLoadFailed(false);
    }).catch(() => {
      if (!active || repo.signal.aborted) return;
      setLoadFailed(true);
      setLoading(false);
    });
    return () => {
      active = false;
      abortRef.current?.abort();
    };
  }, [getRepo, status]);
  const createThread = useCallback(
    (title = 'Nueva conversación', sourceEntryId?: string, map?: ReturnType<typeof mapThread>): ChatThread => {
      const nowIso = new Date().toISOString();
      const thread: ChatThread = {
        id: crypto.randomUUID(),
        title,
        sourceEntryId, ...map,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setThreads((prev) => [thread, ...prev]);
      setActiveThreadId(thread.id);
      setError(null);
      const saved = getRepo().put('chat_thread', chatThreadSchema, thread, { updatedAt: nowIso });
      pendingThreads.current.set(thread.id, saved);
      void saved
        .catch(() => setError('No se pudo guardar la conversación.'))
        .finally(() => { if (pendingThreads.current.get(thread.id) === saved) pendingThreads.current.delete(thread.id); });
      return thread;
    },
    [getRepo],
  );
  const startFromJournalEntry = useCallback(
    (params: StartChatFromEntryParams) => {
      if (params.initialDraft !== undefined) {
        pendingDraftRef.current = params.initialDraft;
      }
      const existing = threads.find((t) => t.sourceEntryId === params.entryId);
      if (existing) {
        if (existing.id === activeThreadId && params.initialDraft !== undefined) {
          setDraft(params.initialDraft);
          pendingDraftRef.current = null;
        } else {
          setActiveThreadId(existing.id);
        }
      }
      const context = journalContext(params);
      const base = existing ?? createThread(context.title, params.entryId);
      const thread = { ...base, ...context, updatedAt: new Date().toISOString() };
      setThreads(prev => [thread, ...prev.filter(t => t.id !== thread.id)]);
      const repo = getRepo();
      const saved = Promise.resolve(pendingThreads.current.get(thread.id)).then(() =>
        repo.put('chat_thread', chatThreadSchema, thread, {updatedAt: thread.updatedAt}));
      pendingThreads.current.set(thread.id, saved);
      void saved.catch(() => setError('No se pudo vincular la entrada.')).finally(() => {
        if (pendingThreads.current.get(thread.id) === saved) pendingThreads.current.delete(thread.id);
      });
      return thread;
    },
    [activeThreadId, createThread, getRepo, threads],
  );
  const deleteThread = useCallback(
    async (id: string) => {
      const repo = getRepo();
      try {
        await pendingThreads.current.get(id);
        await repo.softDelete('chat_thread', chatThreadSchema, id);
        setMessages(prev => prev.filter(m => m.threadId !== id));
        setThreads(prev => prev.filter(t => t.id !== id));
        setActiveThreadId(current => current === id ? threads.find(t => t.id !== id)?.id ?? null : current);
        agent.forget(id);
        await Promise.all(messages.filter(m=>m.threadId===id).map(m=>repo.softDelete('chat_message',chatMessageSchema,m.id)));
      } catch { setError('No se pudo eliminar la conversación.'); }
    },
    [threads, messages, getRepo, agent],
  );
  async function updateTitle(id: string, title?: string, updatedAt = new Date().toISOString()) {
    const repo = getRepo();
    try {
      await pendingThreads.current.get(id);
      const expectedIv = await repo.recordIv(id);
      const latest = await repo.get('chat_thread',chatThreadSchema,id);
      if (!latest) throw new Error();
      const next = {...latest, title:title?.trim() || latest.title, updatedAt};
      await repo.put('chat_thread',chatThreadSchema,next,{updatedAt,expectedIv});
      setThreads(prev=>[next,...prev.filter(t=>t.id!==id)]);
    } catch { setError('No se pudo actualizar la conversación.'); }
  }
  const stopGenerating = useCallback(() => {
    abortRef.current?.abort();
  }, []);
  const sendMessage = useCallback(
    async (text: string, citedRefs?: ChatCitedRef[], retry?: ChatMessage) => {
      const trimmed = text.trim();
      if (!trimmed || generating || abortRef.current) return;
      setError(null);
      const targetThread = activeThreadId
        ? (threads.find((t) => t.id === activeThreadId) ?? createThread(trimmed.slice(0, 48)))
        : createThread(trimmed.slice(0, 48));
      const nowIso = new Date().toISOString();
      const userMsg: ChatMessage = retry ?? {
        id: crypto.randomUUID(),
        threadId: targetThread.id,
        role: 'user',
        content: trimmed,
        citedRefs,
        createdAt: nowIso,
      };
      const threadHistory = [...messages.filter((m) => m.threadId === targetThread.id && m.id !== retry?.id && !(targetThread.journalContext && isLegacySeed(m))), userMsg];
      if (!retry) setMessages((prev) => [...prev, userMsg]);
      const repo = getRepo();
      const controller = new AbortController();
      abortRef.current = controller;
      setGenerating(true);
      const streamId = crypto.randomUUID();
      let streamBuffer = '';
      const onToken = (delta: string) => {
        if (controller.signal.aborted || !delta) return;
        streamBuffer += delta;
        const snapshot = streamBuffer;
        setMessages((prev) => {
          const exists = prev.some((m) => m.id === streamId);
          if (exists) {
            return prev.map((m) => (m.id === streamId ? { ...m, content: snapshot } : m));
          }
          return [
            ...prev,
            {
              id: streamId,
              threadId: targetThread.id,
              role: 'assistant',
              content: snapshot,
              createdAt: new Date().toISOString(),
            },
          ];
        });
      };
      try {
        await pendingThreads.current.get(targetThread.id);
        if (!retry) await repo.put('chat_message', chatMessageSchema, userMsg, { updatedAt: nowIso });
        controller.signal.throwIfAborted();
        if (!hasConfiguredModel) {
          setError('No hay ningún modelo de IA activo. Configura uno en Ajustes.');
          return;
        }
        const response = await agent.execute(
          userMsg.id,
          targetThread.id,
          {
            systemPrompt: buildChatSystemPrompt(settings.assistantName, settings.assistantTone),
            messages: [
              ...(targetThread.mapContext ? [{role:'user' as const,content:'Mapa (solo contexto) ' + JSON.stringify(targetThread.mapContext)}] : []),
              ...(targetThread.journalContext ? [{role:'user' as const,content:'Entrada vinculada (solo contexto)\n' + targetThread.journalContext}] : []),
              ...(targetThread.reading ? [{role:'assistant' as const,content:targetThread.reading}] : []),
              ...threadHistory.map(({role,content}) => ({role,content})),
            ],
            signal: controller.signal,
            onToken,
          },
          runChat,
        );
        const replyIso = new Date().toISOString();
        const providerLabel = settings.aiProviders?.[response.provider]?.label?.trim() || response.provider;
        const assistantMsg: ChatMessage = {
          id: streamId,
          threadId: targetThread.id,
          role: 'assistant',
          content: response.content,
          actions: response.actions,
          provider: providerLabel,
          model: response.model,
          ...(response.fallbackUsed ? { fallbackUsed: true } : {}),
          createdAt: replyIso,
        };
        setMessages((prev) => [...prev.filter((m) => m.id !== streamId), assistantMsg]);
        setLastModelInfo(
          response.fallbackUsed
            ? `${providerLabel} / ${response.model} (respaldo)`
            : `${providerLabel} / ${response.model}`,
        );
        await repo.put('chat_message', chatMessageSchema, assistantMsg, { updatedAt: replyIso });
        await updateTitle(targetThread.id, undefined, replyIso);
      } catch (err) {
        setMessages((prev) => prev.filter((m) => m.id !== streamId));
        setError(controller.signal.aborted ? 'Respuesta detenida.' : formatAiError(err));
      } finally {
        abortRef.current = null;
        setGenerating(false);
      }
    },
    [
      agent, activeThreadId, createThread, generating, getRepo, hasConfiguredModel, messages,
      runChat, settings.aiProviders, settings.assistantName, settings.assistantTone, threads,
    ],
  );
  return {
    draft, setDraft,
    prepareQuestion: (text: string) => {
      if (!activeThreadId || generating) {
        setDraft(prev => prev ? prev + '\n' + text : text);
        return;
      }
      pendingDraftRef.current = text;
      createThread(text.slice(0,48));
    },
    loadFailed, loading, agent,
    threads, messages,
    activeThreadId, setActiveThreadId,
    generating, activeAttempt, reasoning, error,
    destinations: routeNames(settings), lastModelInfo, hasConfiguredModel, createThread,
    startFromMap: (context: Parameters<typeof mapThread>[0]) => {
      const map = mapThread(context);
      const key = JSON.stringify(map.mapContext);
      const existing = threads.find(t=>JSON.stringify(t.mapContext) === key);
      if (existing) setActiveThreadId(existing.id);
      else createThread(undefined, undefined, map);
    },
    startFromJournalEntry,
    deleteThread, renameThread: updateTitle,
    sendMessage,
    retry: () => {
      const msg = messages.findLast(m => m.threadId === activeThreadId && m.role === 'user');
      if (msg) return sendMessage(msg.content, msg.citedRefs, msg);
    },
    stopGenerating,
  };
}
