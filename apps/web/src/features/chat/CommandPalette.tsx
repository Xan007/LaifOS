import { createContext, useEffect, useState } from 'react';
import { Search, MessageCircle, X } from 'lucide-react';
import { shoppingListSchema, type Thought, type JournalEntry, type TodoItem } from '@laifos/core';
import type { AppSidebarData } from '../../components/layout/AppSidebarTypes';
import { PanelModal, ModalTitle, ModalClose } from '../../components/ui/Modal';
import { getThoughtHeadline, searchThoughts } from '../journal/thoughts/thoughtContent';
import { useVault } from '../vault/VaultContext';
import type { useVaultTraining } from '../vault/hooks/useVaultTraining';

export const AskAssistant = createContext<((context: import('@laifos/core').MapContext) => void) | null>(null);
const normalize = (s: string) => s.normalize('NFD').replace(/\p{Mark}/gu, '').toLowerCase();
type Props = {
  open: boolean; setOpen: (open: boolean) => void; toggleChat: () => void;
  ask: (text: string) => void; sidebar: AppSidebarData; sync: () => void;
  entries: readonly JournalEntry[]; thoughts: readonly Thought[]; todos: readonly TodoItem[];
  training: ReturnType<typeof useVaultTraining>;
  openEntry: (id: string) => void; openThought: (id: string) => void;
};

export function assistantShortcut(key: string, open: boolean) {
  const k = key.toLowerCase();
  if (k === 'k') return { search: !open, chat: false };
  if (k === 'j') return { search: false, chat: true };
}

export function CommandPalette(p: Props) {
  const {open, setOpen, toggleChat} = p;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.defaultPrevented || e.altKey || e.shiftKey) return;
      if (!open && document.querySelector('[role="dialog"]')) return;
      const action = assistantShortcut(e.key,open);
      if (!action) return;
      e.preventDefault();
      setOpen(action.search);
      if (action.chat) toggleChat();
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [open, setOpen, toggleChat]);
  return open ? <Palette {...p}/> : null;
}

function Palette({sidebar: nav, entries, thoughts, todos, training, ask, openEntry, openThought, sync, setOpen}: Props) {
  const {getRepo} = useVault();
  const [query, change] = useState('');
  const [index, select] = useState(0);
  const [shopping, items] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    void getRepo().list('shopping_list', shoppingListSchema).then(lists => {
      if (live) items(lists.flatMap(list => list.items.map(item => item.name)));
    }).catch(() => undefined);
    return () => { live = false; };
  }, [getRepo]);
  const q = query.trim();
  const term = normalize(q);
  const rows: {label: string; group: string; run: () => void}[] = [];
  function add(group: string, label: string, run: () => void, body = '') {
    if (normalize(group + ' ' + label + ' ' + body).includes(term)) rows.push({group, label, run});
  }
  add('Acción','Apariencia',nav.onToggleTheme);
  add('Acción','Sincronización',sync);
  add('Acción',nav.simpleView ? 'Vista completa' : 'Despejar vista',nav.onToggleSimpleView);
  if (nav.showPetsButton && nav.onOpenPets) add('Acción','Mascotas',nav.onOpenPets);
  add('Ir a','Hoy',nav.onSelectToday);
  add('Ir a','Diario',() => nav.onSelectJournal('entries'));
  add('Ir a','Escritos',() => nav.onSelectJournal('thoughts'));
  add('Ir a','Mapa',() => nav.onSelectJournal('map'));
  add('Ir a','Pendientes',() => nav.onSelectPlans('pending'));
  add('Ir a','Planes',() => nav.onSelectPlans('plans'));
  add('Ir a','Compras',() => nav.onSelectPlans('shopping'));
  add('Ir a','Árboles',() => nav.onSelectTrees());
  add('Ir a','Entreno',() => nav.onSelectTraining('routines'));
  if (q) {
    entries.forEach(e => add('Diario',e.title || e.createdAt.slice(0,10),() => openEntry(e.id), e.content.plainText));
    searchThoughts(thoughts,q).forEach(t => rows.push({group:'Escritos',label:getThoughtHeadline(t),run:()=>openThought(t.id)}));
    todos.forEach(t => add('Pendientes',t.text,() => nav.onSelectPlans('pending'), t.note));
    nav.plans.forEach(t => add('Planes',t.label,() => nav.onSelectPlans('plans',t.id)));
    shopping.forEach(t => add('Compras',t,() => nav.onSelectPlans('shopping')));
    nav.trees.forEach(t => add('Árboles',t.label,() => nav.onSelectTrees(t.id)));
    training.templates.forEach(t => add('Entreno',t.name,() => nav.onSelectTraining('routines')));
    training.exercises.forEach(t => add('Entreno',t.name,() => nav.onSelectTraining('exercises'),t.alias));
    training.wikiNotes.forEach(t => add('Entreno',t.title,() => nav.onSelectTraining('notes'),t.content));
  }
  const close = () => setOpen(false);
  function choose(run: () => void) { close(); run(); }
  const bridge = () => choose(() => ask(q));
  return <PanelModal open onClose={close} backdrop="fixed inset-0 z-[140] bg-black/30"
    className="fixed top-[12dvh] left-1/2 z-[141] flex max-h-[72dvh] w-[min(560px,94vw)] -translate-x-1/2 flex-col rounded-3xl border border-[var(--line)] bg-[var(--bg-elevated)] p-3 text-[var(--ink)] md:top-1/2 md:-translate-y-1/2">
    <ModalTitle className="sr-only">Buscar</ModalTitle>
    <div className="flex items-center gap-3 border-b border-[var(--line)] px-2 pb-2">
      <Search size={19}/>
      <input autoFocus aria-label="Buscar" placeholder="Buscar en LaifOS" className="h-11 min-w-0 flex-1 rounded-xl px-2 text-base"
        value={query} onChange={e => { change(e.target.value); select(0); }}
        onKeyDown={e => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === 'Tab' && q && !e.shiftKey) { e.preventDefault(); bridge(); }
          if (e.key === 'Enter') { if (rows[index]) choose(rows[index].run); else if (q) bridge(); }
          if (rows.length && ['ArrowDown','ArrowUp'].includes(e.key)) {
            e.preventDefault();
            const next = (index + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length;
            select(next);
            document.getElementById('result-' + next)?.scrollIntoView({block:'nearest'});
          }
        }}/>
      <ModalClose aria-label="Cerrar" className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"><X size={17}/></ModalClose>
    </div>
    <div className="overflow-y-auto py-2">
      {!rows.length && <p className="p-3 text-sm text-[var(--ink-soft)]">Sin coincidencias</p>}
      {rows.map(({label,group,run},i) => <button key={i} id={'result-'+i} onClick={() => choose(run)}
        data-active={index === i} className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl px-3 text-left text-sm hover:bg-[var(--bg-inset)] data-[active=true]:bg-[var(--bg-inset)]">
        <span className="flex-1 truncate">{label}</span><span className="text-xs text-[var(--ink-soft)]">{group}</span>
      </button>)}
    </div>
    {q && <button onClick={bridge} className="flex min-h-12 cursor-pointer items-center gap-2 border-t border-[var(--line)] px-2 text-sm text-[var(--accent)]">
      <MessageCircle size={18}/><span className="flex-1 truncate text-left">Preguntar al asistente: “{q}”</span><kbd className="hidden md:block">Tab</kbd>
    </button>}
  </PanelModal>;
}
