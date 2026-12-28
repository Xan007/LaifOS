import { useState } from 'react';
import { serializeTiptapDoc, type JournalEntry } from '@laifos/core';
import { EmotionGuideSheet } from '../journal/emotions/EmotionGuideSheet';
import { useVaultAi } from '../vault/useVaultAi';
import { useOnlineStatus } from '../vault/useOnlineStatus';

export function ChatEmotionHelp({entries,linked}: {entries:readonly JournalEntry[]; linked?:string}) {
  const [open,show]=useState(false);
  const {runChat,hasConfiguredModel}=useVaultAi();
  const online=useOnlineStatus();
  const current=entries.find(e=>e.id===linked && !e.deletedAt);
  return <>
    <button className="mb-2 min-h-10 cursor-pointer self-start rounded-lg text-sm font-medium text-[var(--accent)]"
      onClick={()=>show(true)}>¿Qué me puede servir?</button>
    {open && <EmotionGuideSheet mode="help" close={()=>show(false)}
      checks={entries.flatMap(e=>e.deletedAt || e.id===linked?[]:e.emotionCheckIns ?? [])}
      situations={current ? [serializeTiptapDoc(current.content.doc,{excludePrivateBlocks:true}).slice(0,400)] : []}
      assistant={online && hasConfiguredModel ? {runChat,demo:false} : undefined}/>}
  </>;
}
