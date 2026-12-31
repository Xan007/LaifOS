import { useEffect, useRef } from 'react';
import { stopWorkoutForeground, syncWorkoutForeground } from '../../../lib/voice-engine/workout-foreground';

export interface WorkoutMediaSessionState {
  active: boolean;
  paused: boolean;
  title: string;
  phaseLabel: string;
  onPlayPause: () => void;
  onSkip?: () => void;
}

/**
 * Publishes live workout phase metadata to the OS MediaSession API (lock screen,
 * notification shade, and Bluetooth headset controls) and clears it on exit.
 */
export function useWorkoutMediaSession(state: WorkoutMediaSessionState): void {
  const handlersRef = useRef({ onPlayPause: state.onPlayPause, onSkip: state.onSkip });
  handlersRef.current = { onPlayPause: state.onPlayPause, onSkip: state.onSkip };

  useEffect(() => {
    syncWorkoutForeground(
      state.active && !state.paused,
      state.title || 'Entreno en curso',
      state.phaseLabel,
    );
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    if (!state.active) {
      try {
        ms.playbackState = 'none';
        ms.metadata = null;
        ms.setActionHandler('play', null);
        ms.setActionHandler('pause', null);
        ms.setActionHandler('nexttrack', null);
      } catch {
        // Unsupported MediaSession implementation.
      }
      return;
    }
    try {
      if (typeof MediaMetadata !== 'undefined') {
        ms.metadata = new MediaMetadata({
          title: state.title || 'Entreno en curso',
          artist: state.phaseLabel,
          album: 'LaifOS Entreno',
        });
      }
      ms.playbackState = state.paused ? 'paused' : 'playing';
      ms.setActionHandler('play', () => { handlersRef.current.onPlayPause(); });
      ms.setActionHandler('pause', () => { handlersRef.current.onPlayPause(); });
      ms.setActionHandler('nexttrack', handlersRef.current.onSkip ? () => { handlersRef.current.onSkip?.(); } : null);
    } catch {
      // Ignore platforms that reject specific action handlers.
    }
  }, [state.active, state.paused, state.title, state.phaseLabel]);

  useEffect(() => {
    return () => {
      stopWorkoutForeground();
      if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
      try {
        navigator.mediaSession.playbackState = 'none';
        navigator.mediaSession.metadata = null;
        navigator.mediaSession.setActionHandler('play', null);
        navigator.mediaSession.setActionHandler('pause', null);
        navigator.mediaSession.setActionHandler('nexttrack', null);
      } catch {
        // Ignore cleanup errors.
      }
    };
  }, []);
}
