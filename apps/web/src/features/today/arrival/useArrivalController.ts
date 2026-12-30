import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { AiChatRequest, AiChatResponse, ArrivalFrequency } from '@laifos/core';
import { directArrival } from './arrivalEngine';
import {
  eligibleHosts, pickNextHost, markArrivalSeen,
  rememberHostId,
  shouldShowArrival,
} from './arrivalStorage';
import { useArrivalAiEnrich } from './useArrivalAiEnrich';
import type { ArrivalDoor, ArrivalSignals } from './types';

export function useArrivalController({
  signals,
  ready,
  frequency,
  aiEnrich,
  suppressAutoOpen = false,
  hasConfiguredModel = false,
  runChat,
  onExecuteDoor,
}: {
  signals: ArrivalSignals;
  ready: boolean;
  frequency: ArrivalFrequency;
  aiEnrich: boolean;
  suppressAutoOpen?: boolean;
  hasConfiguredModel?: boolean;
  runChat?: (request: AiChatRequest) => Promise<AiChatResponse>;
  onExecuteDoor: (door: ArrivalDoor) => void;
}) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [hostId, setHostId] = useState<string>();
  const [action, setAction] = useState<ArrivalDoor>();
  const autoCheckedRef = useRef(false);
  const openArrival = useCallback(() => {
    setHostId(undefined);
    setAction(undefined);
    setStep(n => n + 1);
    setOpen(true);
  }, []);

  useLayoutEffect(() => {
    if (!ready || autoCheckedRef.current) return;
    autoCheckedRef.current = true;
    if (!suppressAutoOpen && shouldShowArrival(frequency, signals.now)) openArrival();
  }, [ready, frequency, suppressAutoOpen, signals.now, openArrival]);

  // Profiles can arrive after unlock. Keep the same host while the guide is open.
  const host = useMemo(() => {
    if (!open) return null;
    const pool = eligibleHosts(signals.entities, signals.now.getTime());
    return pool.find(profile => profile.id === hostId) ?? pickNextHost(pool, undefined, signals.now.getTime());
  }, [open, signals.entities, signals.now, hostId]);

  useLayoutEffect(() => {
    if (!host || host.id === hostId) return;
    rememberHostId(host.id);
    setHostId(host.id);
  }, [host, hostId]);

  const scene = directArrival(signals, host);
  const sceneKey = String(step);
  const ai = useArrivalAiEnrich(open && aiEnrich && hasConfiguredModel, scene.doors, runChat);

  function closeArrival() {
    markArrivalSeen(new Date());
    setOpen(false);
  }

  function selectDoor(door: ArrivalDoor) {
    closeArrival();
    setAction(door);
    onExecuteDoor(door);
  }

  return {
    open, scene, sceneKey, openArrival, closeArrival, selectDoor, ai, action,
    finish: () => setAction(undefined),
  };
}
