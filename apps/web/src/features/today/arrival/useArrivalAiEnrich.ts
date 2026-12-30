import { useEffect, useRef, useState } from 'react';
import type { AiChatRequest, AiChatResponse } from '@laifos/core';
import { arrivalPrompt, parseArrivalChoice } from './arrivalEngine';
import type { ArrivalDoor } from './types';

export function useArrivalAiEnrich(
  enabled: boolean,
  doors: readonly ArrivalDoor[],
  runChat?: (request: AiChatRequest) => Promise<AiChatResponse>,
) {
  const [note, setNote] = useState('');
  const [choice, setChoice] = useState<number>();
  const prompt = arrivalPrompt(doors, note);
  const options = arrivalPrompt(doors, '');
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const request = useRef<AbortController | null>(null);

  useEffect(() => {
    setChoice(undefined);
    setNote('');
    setFailed(false);
    setPending(false);
    return () => {
      request.current?.abort();
      request.current = null;
    };
  }, [enabled, options]);

  async function send() {
    if (!note.trim() || !enabled || !runChat || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setFailed(false);
    setPending(true);
    const timer = window.setTimeout(() => controller.abort(), 12000);
    try {
      const response = await runChat({
        messages: [{ role: 'user', content: prompt }],
        maxTokens: 64,
        signal: controller.signal,
      });
      const index = parseArrivalChoice(response.content, doors.length);
      if (index === null || !doors[index] || controller.signal.aborted) throw new Error('Invalid suggestion');
      if (request.current === controller) setChoice(index);
    } catch {
      if (request.current === controller) setFailed(true);
    } finally {
      window.clearTimeout(timer);
      if (request.current === controller) {
        request.current = null;
        setPending(false);
      }
    }
  }

  return enabled && runChat ? { choice, reset: () => setChoice(undefined), note, prompt, setNote, pending, failed, send } : undefined;
}
