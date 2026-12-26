import { mapThread } from '../src/features/vault/hooks/vaultChatHelpers';
import { assistantShortcut } from '../src/features/chat/CommandPalette';
import { chatThreadSchema, type MapContext } from '@laifos/core';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { VaultChatView } from '../src/features/chat/VaultChatView';
import type { useVaultChat } from '../src/features/vault/hooks/useVaultChat';

vi.mock('../src/features/vault/VaultContext', () => ({useVault:vi.fn()}));
vi.mock('../src/features/shell/hooks/useKeyboardVisible', () => ({
  useViewportState: () => ({height:800,keyboardOpen:false}),
}));

function render(wide: boolean, context?: MapContext, state?: 'stop'|'retry') {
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
    startFromMap:vi.fn(),renameThread:vi.fn(),startFromJournalEntry:vi.fn(),setActiveThreadId:vi.fn(),deleteThread:vi.fn(),createThread:vi.fn(),
  };
  if (context) {
    chat.threads = [chatThreadSchema.parse({id:'thread',createdAt:time,updatedAt:time,...mapThread(context)})];
    chat.messages = [];
  }
  if (state === 'stop') chat.generating = true;
  if (state === 'retry') {
    chat.error = 'Respuesta detenida.';
    chat.messages.push({id:'ask',threadId:'thread',role:'user',content:'Pregunta',createdAt:time});
  }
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

it.each([
  {label:'Mapa (últimos 30 días)'},
  {label:'Mapa — Enojo (últimos 30 días)'},
  {label:'Una tarde',entryId:'journal-id'},
])('keeps $label in a reference and excludes internal data from bubbles',context=>{
  const html = render(false,{...context,trigger:'Private trigger',reaction:'Private action'});
  expect(html).toContain(('entryId' in context ? 'Entrada: ' : 'Contexto: ')+context.label);
  expect(html).toContain('¿Qué podría probar');
  expect(html).not.toMatch(/Private|solo contexto|journal-id/);
});

it('separates search from chat and shows stop and retry in the corresponding states',()=>{
  expect(assistantShortcut('K',false)).toEqual({search:true,chat:false});
  expect(assistantShortcut('j',true)).toEqual({search:false,chat:true});
  expect(render(false,undefined,'stop')).toContain('Detener respuesta');
  expect(render(false,undefined,'retry')).toContain('Reintentar');
  expect(render(true)).toContain('Renombrar conversación');
});
