import { createContext } from 'react';

export const VoiceNavigation = createContext<(() => void) | null>(null);
