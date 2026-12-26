import { startTransition, useMemo, useState, type FormEvent } from 'react';
import { BookOpen, CheckSquare, Home, Lock, PenLine, Plus } from 'lucide-react';
import { Button, IconButton } from '../../components/ui/Controls';
import { PremiumAtmosphere } from '../../components/layout/PremiumAtmosphere';
import { SidebarMotionProvider, SidebarRow } from '../../components/layout/SidebarRow';
import '../../components/layout/app-sidebar.css';
import type { TiptapChangePayload } from '../journal/VaultTiptapBody';
import { useVault } from '../vault/VaultContext';
import { buildDefaultEmotions, buildDefaultTemplates } from '../vault/vaultSeeds';
import { useSections } from './hooks/useSections';
import { MobileNav } from './MobileNav';
import type { ViewId } from './navigation';
import { SealedJournalForm } from './SealedJournalForm';

const SEALED_ITEMS: Array<{ id: ViewId; label: string; icon: typeof Home }> = [
  { id: 'today', label: 'Inicio', icon: Home },
  { id: 'journal', label: 'Diario', icon: BookOpen },
  { id: 'plans', label: 'Pendientes', icon: CheckSquare },
];

export function SealedAppShell() {
  const vault = useVault();
  const { view, setView, selectTab } = useSections();
  const navigate = (next: ViewId) => startTransition(() => setView(next));

  const templates = useMemo(() => buildDefaultTemplates(new Date(0).toISOString()), []);
  const emotions = useMemo(() => buildDefaultEmotions(new Date(0).toISOString()), []);

  const [entryKey, setEntryKey] = useState(() => crypto.randomUUID());
  const [title, setTitle] = useState('');
  const [templateId, setTemplateId] = useState<string | undefined>();
  const [initialHtml, setInitialHtml] = useState('');
  const [content, setContent] = useState<TiptapChangePayload>({
    html: '',
    json: { type: 'doc', html: '' },
    plainText: '',
  });
  const [selectedEmotions, setSelectedEmotions] = useState<string[]>([]);
  const [journalNotice, setJournalNotice] = useState<string | null>(null);
  const [savingJournal, setSavingJournal] = useState(false);

  const [todoDraft, setTodoDraft] = useState('');
  const [todoNotice, setTodoNotice] = useState<string | null>(null);
  const [savingTodo, setSavingTodo] = useState(false);

  const applyTemplate = (id: string) => {
    const tpl = templates.find((t) => t.id === id);
    if (!tpl) return;
    setTemplateId(tpl.id);
    if (!title.trim()) setTitle(tpl.name);
    const html = tpl.prompts.map((p) => `<p><strong>${p}</strong></p><p></p>`).join('');
    setInitialHtml(html);
    setContent({ html, json: { type: 'doc', html }, plainText: tpl.prompts.join('\n\n') });
    setEntryKey(crypto.randomUUID());
  };

  const handleSealEntry = async () => {
    if (!title.trim() && !content.plainText.trim()) return;
    setSavingJournal(true);
    setJournalNotice(null);
    try {
      await vault.sealOfflineItem({
        kind: 'journal_entry',
        entry: {
          title: title.trim() || 'Entrada sellada',
          content: { doc: content.json, plainText: content.plainText },
          emotions: selectedEmotions,
          templateId,
          toReread: false,
        },
      });
      setTitle(''); setTemplateId(undefined); setInitialHtml('');
      setContent({ html: '', json: { type: 'doc', html: '' }, plainText: '' });
      setSelectedEmotions([]); setEntryKey(crypto.randomUUID());
      setJournalNotice('Guardada y sellada. Aparecerá en tu Diario al desbloquear.');
    } finally {
      setSavingJournal(false);
    }
  };

  const handleSealTodo = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = todoDraft.trim();
    if (!trimmed) return;
    setSavingTodo(true);
    setTodoNotice(null);
    try {
      await vault.sealOfflineItem({ kind: 'todo_item', todo: { text: trimmed, bucket: 'today' } });
      setTodoDraft('');
      setTodoNotice('Pendiente sellado. Se sumará a tu lista al desbloquear.');
    } finally {
      setSavingTodo(false);
    }
  };

  const pageLabel = view === 'journal' ? 'Diario (sellado)' : view === 'plans' ? 'Pendientes (sellado)' : 'Modo sellado';

  return (
    <div className="relative isolate min-h-svh overflow-x-clip">
      <PremiumAtmosphere />

      <div className="relative z-10 flex min-h-svh w-full">
        {/* Unified left sidebar on desktop (>= 768px) */}
        <aside aria-label="Navegación en modo sellado" className="app-sidebar-shell sticky top-0 hidden h-svh shrink-0 self-start flex-col md:flex">
          <SidebarMotionProvider mode="sealed">
            <div className="flex h-12 shrink-0 items-center justify-between px-4">
              <button type="button" onClick={() => navigate('today')} className="cursor-pointer text-[15px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
                LaifOS
              </button>
              <span className="text-[11px] text-[var(--ink-faint)]">Sellado</span>
            </div>
            <nav className="flex-1 space-y-1 px-2.5 py-2">
              {SEALED_ITEMS.map(({ id, label, icon: Icon }) => (
                <SidebarRow
                  key={id}
                  rowId={`sealed:${id}`}
                  active={view === id}
                  onClick={() => navigate(id)}
                  icon={<Icon size={16} className="shrink-0" />}
                  className="sidebar-row--primary"
                >
                  <span>{label}</span>
                </SidebarRow>
              ))}
            </nav>
            <div className="border-t border-[var(--line)] p-3">
              <Button type="button" variant="primary" onClick={vault.requestUnlock} className="flex h-9 w-full items-center justify-center gap-2 rounded-lg text-xs font-medium">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                Desbloquear bóveda
              </Button>
            </div>
          </SidebarMotionProvider>
        </aside>

        <div className="flex min-h-svh min-w-0 flex-1 flex-col">
          <header className="flex h-12 shrink-0 items-center justify-between gap-4 border-b border-[var(--line)] px-4 sm:px-6 md:px-8">
            <Button type="button" onClick={() => setView('today')} className="cursor-pointer rounded-md text-[15px] font-semibold tracking-[-0.02em] text-[var(--ink)] md:hidden">
              LaifOS
            </Button>
            <span className="hidden text-[13px] font-medium text-[var(--ink)] md:inline">{pageLabel}</span>
            <Button type="button" variant="quiet" onClick={vault.requestUnlock} className="inline-flex h-8 items-center gap-2 bg-[var(--bg-elevated)] px-3 text-xs font-medium text-[var(--ink)]">
              <Lock className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
              <span>Desbloquear</span>
            </Button>
          </header>

          <main className="relative mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom,0px))] sm:px-6 md:px-8 md:pb-12">
            {view === 'journal' ? (
              <SealedJournalForm
                entryKey={entryKey} title={title} setTitle={setTitle}
                templateId={templateId} templates={templates} applyTemplate={applyTemplate}
                initialHtml={initialHtml} content={content} setContent={setContent}
                emotions={emotions} selectedEmotions={selectedEmotions} setSelectedEmotions={setSelectedEmotions}
                savingJournal={savingJournal} journalNotice={journalNotice}
                onSealEntry={() => void handleSealEntry()}
              />
            ) : view === 'plans' ? (
              <div className="space-y-6">
                <header className="space-y-1 border-b border-[var(--line)] pb-3">
                  <h1 className="text-lg font-semibold text-[var(--ink)]">Pendientes (modo sellado)</h1>
                  <p className="text-xs text-[var(--ink-soft)]">Captura pendientes nuevos sin abrir tus planes cifrados.</p>
                </header>
                <form onSubmit={handleSealTodo} className="flex items-center gap-2">
                  <input
                    type="text" value={todoDraft} onChange={(e) => setTodoDraft(e.target.value)}
                    placeholder="Añadir pendiente sellado…" aria-label="Nuevo pendiente sellado"
                    className="h-10 min-w-0 flex-1 rounded-[var(--radius-inner)] border border-[var(--line)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
                  />
                  <Button type="submit" variant="primary" disabled={savingTodo || !todoDraft.trim()} className="inline-flex h-10 items-center gap-1.5 px-4 text-xs disabled:opacity-45">
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Sellar
                  </Button>
                </form>
                {todoNotice && <p role="status" className="text-xs text-[var(--accent)]">{todoNotice}</p>}
              </div>
            ) : view === 'chat' || view === 'habits' || view === 'settings' ? (
              <div className="flex flex-1 flex-col items-start justify-center gap-4 py-12">
                <Lock className="h-5 w-5 text-[var(--ink-faint)]" aria-hidden="true" />
                <div className="space-y-1.5">
                  <h1 className="text-lg font-semibold text-[var(--ink)]">
                    {view === 'chat' ? 'Chat y análisis requieren desbloquear' : 'Esta vista requiere desbloquear'}
                  </h1>
                  <p className="max-w-md text-sm leading-relaxed text-[var(--ink-soft)]">
                    En modo sellado no se descifra ningún dato ni se realizan consultas de IA. Puedes escribir en Diario o apuntar pendientes y todo quedará sellado.
                  </p>
                </div>
                <Button type="button" variant="primary" onClick={vault.requestUnlock}>Desbloquear bóveda</Button>
              </div>
            ) : (
              <div className="flex flex-1 flex-col justify-center gap-6 py-10">
                <div className="space-y-2">
                  <p className="text-xs font-medium text-[var(--ink-soft)]">Modo sellado</p>
                  <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--ink)]">Escribe tranquilo sin abrir tu bóveda</h1>
                  <p className="max-w-md text-sm leading-relaxed text-[var(--ink-soft)]">
                    Todo lo que crees aquí se sella con tu clave pública local. Tu historial, frases, límites y hábitos siguen protegidos hasta que desbloquees.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Button type="button" variant="primary" onClick={() => setView('journal')} className="inline-flex h-11 items-center gap-2 px-6 text-sm">
                    <PenLine className="h-4 w-4" aria-hidden="true" /> Escribir hoy
                  </Button>
                  <Button type="button" variant="quiet" onClick={() => setView('plans')} className="h-11 bg-[var(--bg-elevated)] px-5 text-sm text-[var(--ink)]">
                    Apuntar pendiente
                  </Button>
                  <IconButton type="button" aria-label="Desbloquear bóveda" onClick={vault.requestUnlock} className="inline-flex h-11 items-center gap-2 rounded-full px-4 text-xs text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]">
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" /> <span>Desbloquear</span>
                  </IconButton>
                </div>
              </div>
            )}
          </main>
        </div>
      </div>

      <MobileNav view={view} setView={selectTab} />
    </div>
  );
}
