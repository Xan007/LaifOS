import { createContext, useContext } from 'react';
import type { Page } from './Album';

export const AlbumContext = createContext<((page: Page, planId?: string) => void) | null>(null);

export function useOpenAlbum() {
  return useContext(AlbumContext);
}
