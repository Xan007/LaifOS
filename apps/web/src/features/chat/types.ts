import type { JournalChatContext } from '../journal/journal';

export const styles = ['Conversar', 'Solo escuchar', 'Pensar opciones'] as const;
export type Style = (typeof styles)[number];
export type Turn = {
  id: string;
  prompt: string;
  reply: string;
  references: string[];
  stopped?: boolean;
  version: number;
  style: Style;
};
export type Thread = {
  id: string;
  title: string;
  draft: string;
  turns: Turn[];
  context?: Omit<JournalChatContext, 'questions'> & { questions: string[] };
  style: Style;
};
