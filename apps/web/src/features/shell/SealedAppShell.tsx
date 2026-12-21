import { startTransition, useMemo, useState, type FormEvent } from 'react';
import { Lock, PenLine, Plus } from 'lucide-react';
import { Button, Chip, IconButton } from '../../components/ui/Controls';
import { timing } from '../../lib/motion';
import { VaultTiptapBody, type TiptapChangePayload } from '../journal/VaultTiptapBody';
import { useVault } from '../vault/VaultContext';
import { buildDefaultEmotions, buildDefaultTemplates } from '../vault/vaultSeeds';
import { DesktopNav } from './DesktopNav';
import { useSections } from './hooks/useSections';
import { MobileNav } from './MobileNav';
import type { ViewId } from './navigation';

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
      setTitle('');
      setTemplateId(undefined);
      setInitialHtml('');
      setContent({ html: '', json: { type: 'doc', html: '' }, plainText: '' });
      setSelectedEmotions([]);
      setEntryKey(crypto.randomUUID());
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
      await vault.sealOfflineItem({
        kind: 'todo_item',
        todo: { text: trimmed, bucket: 'today' },
      });
      setTodoDraft('');
      setTodoNotice('Pendiente sellado. Se sumará a tu lista al desbloquear.');
    } finally {
      setSavingTodo(false);
    }
  };

  return (
    <div className="relative min-h-svh overflow-x-clip">
      <div
        className="aura-layer"
        aria-hidden="true"
        data-moving={false}
        style={{ animationDuration: `${timing.drift.duration}s` }}
      />

      <div className="app-frame relative z-10 mx-auto flex min-h-svh w-full max-w-5xl flex-col px-4 pb-28 sm:px-6 md:px-8 md:pb-12">
        <header className="flex h-12 items-center justify-between gap-4 border-b border-[var(--line)] sm:h-14">
          <div className="flex items-center gap-6">
            <Button
              type="button"
              onClick={() => setView('today')}
              className="cursor-pointer rounded-md text-[15px] font-semibold tracking-[-0.02em] text-[var(--ink)] outline-none focus-visible:underline focus-visible:underline-offset-4"
            >
              LaifOS
            </Button>
            <DesktopNav view={view} navigate={navigate} />
          </div>

          <Button
            type="button"
            variant="quiet"
            onClick={vault.requestUnlock}
            className="inline-flex h-9 items-center gap-2 bg-[var(--bg-elevated)] px-3 text-xs font-medium text-[var(--ink)]"
          >
            <Lock className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
            <span className="hidden sm:inline">Modo sellado</span>
            <span>Desbloquear</span>
          </Button>
        </header>

        <main className="relative mx-auto flex w-full max-w-2xl flex-1 flex-col pt-6 md:pt-8">
          {view === 'journal' ? (
            <div className="space-y-5">
              <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-3">
                <div>
                  <h1 className="text-lg font-semibold text-[var(--ink)]">Diario (modo sellado)</h1>
                  <p className="text-xs text-[var(--ink-soft)]">
                    Se cifra con tu llave pública RSA-OAEP sin abrir tu historial.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="primary"
                  disabled={savingJournal || (!title.trim() && !content.plainText.trim())}
                  onClick={() => void handleSealEntry()}
                  className="h-9 px-4 text-xs disabled:opacity-45"
                >
                  {savingJournal ? 'Sellando…' : 'Guardar y sellar'}
                </Button>
              </header>

              {journalNotice && (
                <p role="status" className="text-xs text-[var(--accent)]">
                  {journalNotice}
                </p>
              )}

              <div className="flex flex-wrap gap-1.5">
                {templates.map((tpl) => (
                  <Chip
                    key={tpl.id}
                    type="button"
                    aria-pressed={templateId === tpl.id}
                    onClick={() => applyTemplate(tpl.id)}
                    className="cursor-pointer rounded-full bg-[var(--bg-elevated)] px-3 py-1 text-xs text-[var(--ink-soft)] aria-pressed:bg-[var(--bg-inset)] aria-pressed:text-[var(--ink)]"
                  >
                    {tpl.name}
                  </Chip>
                ))}
              </div>

              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Título de la entrada"
                aria-label="Título de la entrada sellada"
                className="w-full bg-transparent text-2xl font-semibold tracking-[-0.02em] text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
              />

              <VaultTiptapBody
                entryKey={entryKey}
                initialHtml={initialHtml}
                showFormat
                onChange={setContent}
              />

              <div className="flex flex-wrap gap-1.5 border-t border-[var(--line)] pt-4">
                {emotions.map((em) => {
                  const active = selectedEmotions.includes(em.label);
                  return (
                    <Chip
                      key={em.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setSelectedEmotions((prev) =>
                          active ? prev.filter((x) => x !== em.label) : [...prev, em.label],
                        )
                      }
                      className="cursor-pointer rounded-full bg-[var(--bg-elevated)] px-3 py-1 text-xs text-[var(--ink-soft)] aria-pressed:bg-[var(--bg-inset)] aria-pressed:text-[var(--ink)]"
                    >
                      {em.label}
                    </Chip>
                  );
                })}
              </div>
            </div>
          ) : view === 'plans' ? (
            <div className="space-y-6">
              <header className="space-y-1 border-b border-[var(--line)] pb-3">
                <h1 className="text-lg font-semibold text-[var(--ink)]">Pendientes (modo sellado)</h1>
                <p className="text-xs text-[var(--ink-soft)]">
                  Captura pendientes nuevos sin abrir tus planes cifrados.
                </p>
              </header>

              <form onSubmit={handleSealTodo} className="flex items-center gap-2">
                <input
                  type="text"
                  value={todoDraft}
                  onChange={(e) => setTodoDraft(e.target.value)}
                  placeholder="Añadir pendiente sellado…"
                  aria-label="Nuevo pendiente sellado"
                  className="h-10 min-w-0 flex-1 rounded-[var(--radius-inner)] border border-[var(--line)] bg-[var(--bg-elevated)] px-3 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
                />
                <Button
                  type="submit"
                  variant="primary"
                  disabled={savingTodo || !todoDraft.trim()}
                  className="inline-flex h-10 items-center gap-1.5 px-4 text-xs disabled:opacity-45"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Sellar
                </Button>
              </form>

              {todoNotice && (
                <p role="status" className="text-xs text-[var(--accent)]">
                  {todoNotice}
                </p>
              )}
            </div>
          ) : view === 'chat' || view === 'habits' || view === 'settings' ? (
            <div className="flex flex-1 flex-col items-start justify-center gap-4 py-12">
              <Lock className="h-5 w-5 text-[var(--ink-faint)]" aria-hidden="true" />
              <div className="space-y-1.5">
                <h1 className="text-lg font-semibold text-[var(--ink)]">
                  {view === 'chat' ? 'Chat y análisis requieren desbloquear' : 'Esta vista requiere desbloquear'}
                </h1>
                <p className="max-w-md text-sm leading-relaxed text-[var(--ink-soft)]">
                  En modo sellado no se descifra ningún dato ni se realizan consultas de IA. Puedes
                  escribir en Diario o apuntar pendientes y todo quedará sellado.
                </p>
              </div>
              <Button type="button" variant="primary" onClick={vault.requestUnlock}>
                Desbloquear bóveda
              </Button>
            </div>
          ) : (
            <div className="flex flex-1 flex-col justify-center gap-6 py-10">
              <div className="space-y-2">
                <p className="text-xs font-medium text-[var(--ink-soft)]">Modo sellado</p>
                <h1 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--ink)]">
                  Escribe tranquilo sin abrir tu bóveda
                </h1>
                <p className="max-w-md text-sm leading-relaxed text-[var(--ink-soft)]">
                  Todo lo que crees aquí se sella con tu clave pública local. Tu historial, frases,
                  límites y hábitos siguen protegidos hasta que desbloquees.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => setView('journal')}
                  className="inline-flex h-11 items-center gap-2 px-6 text-sm"
                >
                  <PenLine className="h-4 w-4" aria-hidden="true" />
                  Escribir hoy
                </Button>
                <Button
                  type="button"
                  variant="quiet"
                  onClick={() => setView('plans')}
                  className="h-11 bg-[var(--bg-elevated)] px-5 text-sm text-[var(--ink)]"
                >
                  Apuntar pendiente
                </Button>
                <IconButton
                  type="button"
                  aria-label="Desbloquear bóveda"
                  onClick={vault.requestUnlock}
                  className="inline-flex h-11 items-center gap-2 rounded-full px-4 text-xs text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]"
                >
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Desbloquear</span>
                </IconButton>
              </div>
            </div>
          )}
        </main>
      </div>

      <MobileNav view={view} setView={selectTab} />
    </div>
  );
}
