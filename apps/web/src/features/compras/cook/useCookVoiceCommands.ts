import { useCallback, useEffect, useRef, useState } from 'react';
import { parseCookVoiceCommand, type CookVoiceCommand } from '@laifos/core';

interface SpeechRecognitionResultLike {
  readonly 0: { readonly transcript: string };
}

interface SpeechRecognitionEventLike {
  readonly results: ArrayLike<SpeechRecognitionResultLike>;
  readonly resultIndex?: number;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function useCookVoiceCommands({
  active,
  speaking,
  onCommand,
}: {
  active: boolean;
  speaking: boolean;
  onCommand: (cmd: CookVoiceCommand) => void;
}) {
  const [supported] = useState(() => Boolean(getSpeechCtor()));
  const [listening, setListening] = useState(false);
  const [lastHeard, setLastHeard] = useState('');
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const onCommandRef = useRef(onCommand);
  onCommandRef.current = onCommand;
  const wantedRef = useRef(false);
  wantedRef.current = listening && active;

  const stopRecognition = useCallback(() => {
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (!rec) return;
    rec.onresult = null;
    rec.onerror = null;
    rec.onend = null;
    try {
      rec.stop();
    } catch {
      // Ignore already stopped recognition instances
    }
  }, []);

  useEffect(() => {
    if (!supported || !listening || !active || speaking) {
      stopRecognition();
      return;
    }

    const Ctor = getSpeechCtor();
    if (!Ctor) return;

    const rec = new Ctor();
    rec.lang = 'es-CO';
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (event) => {
      const idx = event.resultIndex ?? event.results.length - 1;
      const transcript = event.results[idx]?.[0]?.transcript ?? '';
      if (!transcript.trim()) return;
      const cmd = parseCookVoiceCommand(transcript);
      if (cmd) {
        setLastHeard(transcript.trim());
        onCommandRef.current(cmd);
      }
    };
    rec.onerror = () => {
      // Avoid tight retry loops on mic permission errors
      setListening(false);
    };
    rec.onend = () => {
      if (wantedRef.current && !speaking) {
        try {
          rec.start();
        } catch {
          setListening(false);
        }
      }
    };

    recognitionRef.current = rec;
    try {
      rec.start();
    } catch {
      setListening(false);
    }

    return stopRecognition;
  }, [supported, listening, active, speaking, stopRecognition]);

  const toggleListening = useCallback(() => {
    if (!supported) return;
    setListening((prev) => !prev);
  }, [supported]);

  return { supported, listening, toggleListening, lastHeard };
}
