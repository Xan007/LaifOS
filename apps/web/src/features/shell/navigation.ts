import { Home, BookOpen, LayoutGrid, Repeat } from 'lucide-react';

export type NavSectionId = 'today' | 'journal' | 'habits' | 'plans';
export type ViewId = NavSectionId | 'university' | 'settings' | 'chat';

export const SECTIONS: { id: NavSectionId; label: string; icon: typeof Home }[] = [
  { id: 'today', label: 'Hoy', icon: Home },
  { id: 'journal', label: 'Diario', icon: BookOpen },
  { id: 'habits', label: 'Hábitos', icon: Repeat },
  { id: 'plans', label: 'Planes', icon: LayoutGrid },
];
