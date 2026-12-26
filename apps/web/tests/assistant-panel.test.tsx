import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { VaultChatView } from '../src/features/chat/VaultChatView';
import type { useVaultChat } from '../src/features/vault/hooks/useVaultChat';

vi.mock('../src/features/shell/hooks/useKeyboardVisible', () => ({
  useViewportState: () => ({height:800,keyboardOpen:false}),
}));

function render(wide: boolean) {
  const time = new Date().toISOString();
  const chat: ReturnType<typeof useVaultChat> = {
    activeThreadId:'thread',threads:[{
      id:'thread',sourceEntryId:'entry',title:'Una tarde',createdAt:time,updatedAt:time,
      reading:'Cambió el plan.',questions:['¿Qué cambió?'],journalContext:'Resumen privado',
    }],
    messages:[{id:'old',threadId:'thread',role:'user',createdAt:time,
      content:'Quiero seguir hablando sobre esta entrada: "Una tarde".',
      citedRefs:[{kind:'journal',id:'entry',label:'Una tarde'}]}],
    agent:{logs:{},prompt:undefined,notice:'',undo:vi.fn(),execute:vi.fn(),forget:vi.fn()},
    error:null,draft:'',lastModelInfo:null,hasConfiguredModel:true,loadFailed:false,loading:false,
    generating:false,prepareQuestion:vi.fn(),stopGenerating:vi.fn(),retry:vi.fn(),setDraft:vi.fn(),sendMessage:vi.fn(),
    startFromJournalEntry:vi.fn(),setActiveThreadId:vi.fn(),deleteThread:vi.fn(),createThread:vi.fn(),
  };
  return renderToStaticMarkup(<VaultChatView wide={wide} compact={!wide} chat={chat}
    onOpenJournalEntry={vi.fn()} onOpenSettings={vi.fn()}/>);
}

it('renders linked context as a reference, a reading and questions, without raw prompt or commands',()=>{
  const html = render(false);
  expect(html).toContain('Entrada vinculada: Una tarde');
  expect(html).toContain('Cambió el plan.');
  expect(html).toContain('¿Qué cambió?');
  expect(html).toContain('Conversaciones');
  expect(html).not.toMatch(/Resumen privado|Quiero seguir hablando|Apariencia|Buscar escritos|Sincronización|Cifrado local|Buscar conversaciones/);
  expect(html.match(/<header/g)).toHaveLength(1);
});

it('renders a searchable history beside the expanded chat, without a dialog',()=>{
  const html = render(true);
  expect(html).toContain('Buscar conversaciones');
  expect(html).toContain('Eliminar conversación');
  expect(html).not.toContain('role="dialog"');
});
