import { useEmotionExplorer } from '../hooks/useEmotionExplorer';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Plus, X } from 'lucide-react';
import { Button, Chip, IconButton, Input } from '../../../components/ui/Controls';
import { Modal } from '../../../components/ui/Modal';
import { timing } from '../../../lib/motion';
import type { EmotionExplorerProps } from '../types';
import { EmotionFieldExplorer } from './EmotionFieldExplorer';
import { EmotionVisual } from './EmotionVisual';
import { EmotionTray } from './EmotionTray';
import { EmotionVerifyPanel } from './EmotionVerifyPanel';

export function EmotionExplorerPopover(props: EmotionExplorerProps) {
  const state = useEmotionExplorer(props);
  const { open, onClose, customTriggerTags, onCreateTriggerTag } = props;
  const {
    verifying, verifyingCheckIn, historyEntries, handleConfirmVerify, setVerifying, tab, setTab,
    options, setShowAll, showAll, newEmotionName, setNewEmotionName, handleAddCustom,
    handleUnsureTap, dirty, save, draft, selected, add, lastPick,
  } = state;
  return (
    <Modal open={open} onClose={onClose} label="Emociones de la entrada" size="lg">
      <div className="space-y-3">
        <div data-sheet-grip className="mx-auto -mt-1 mb-1 h-1 w-10 rounded-full bg-[var(--line)] sm:hidden" />

        <div data-sheet-grip className="flex items-center justify-between gap-3">
          <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
            {verifying ? '¿Te suena?' : '¿Cómo te sientes?'}
          </h2>
          <IconButton type="button" onClick={onClose} aria-label="Cerrar emociones" variant="close">
            <X className="h-4 w-4" />
          </IconButton>
        </div>

        <AnimatePresence mode="wait" initial={false}>
          {verifying ? (
            <motion.div
              key={`verify-${verifying.id}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={timing.quick}
            >
              <EmotionVerifyPanel
                emotionLabel={verifying.label}
                customTriggerTags={customTriggerTags}
                initialSignals={verifyingCheckIn?.signals}
                initialTriggers={verifyingCheckIn?.triggerTags}
                initialNote={verifyingCheckIn?.note}
                history={historyEntries}
                entryId={props.entry.id}
                confirmLabel="Aplicar"
                dismissLabel="Volver"
                onCreateTriggerTag={onCreateTriggerTag}
                onConfirm={handleConfirmVerify}
                onDismiss={() => setVerifying(null)}
              />
            </motion.div>
          ) : (
            <motion.div
              key="picker"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={timing.quick}
              className="space-y-3"
            >
              {/* Clean 2-mode control: Explorar (default) | Lista */}
              <div
                role="radiogroup"
                aria-label="Cómo elegir emociones"
                className="grid grid-cols-2 gap-1 rounded-2xl bg-[var(--bg-inset)] p-1"
              >
                {(
                  [
                    { id: 'explore', label: 'Explorar' },
                    { id: 'list', label: 'Lista' },
                  ] as const
                ).map((item) => {
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setTab(item.id)}
                      className={`min-h-10 cursor-pointer rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
                        active
                          ? 'bg-[var(--bg-canvas)] text-[var(--ink)]'
                          : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              {tab === 'explore' ? (
                <EmotionFieldExplorer
                  initialLabel={lastPick} selected={(label) => Boolean(selected(label))}
                  onSelect={add} full={draft.length >= 30}
                />
              ) : (
                <div className="space-y-4 py-1">
                  <div className="flex max-h-[28svh] flex-wrap gap-2 overflow-y-auto overscroll-contain">
                    {options.slice(0, showAll ? undefined : 8).map((emotion) => {
                      const active = selected(emotion.label);
                      return (
                        <Chip
                          key={emotion.id}
                          type="button"
                          aria-pressed={Boolean(active)}
                          disabled={!active && draft.length >= 30}
                          onClick={() => active ? state.remove(active) : add(emotion.label)}
                          className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border px-3.5 text-[13px] font-medium transition-colors ${
                            active
                              ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                              : 'border-[var(--line)] text-[var(--ink)] hover:border-[var(--accent)]/60'
                          }`}
                        >
                          {active ? (
                            <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} />
                          ) : (
                            <EmotionVisual emotion={emotion.label} size={30} />
                          )}
                          <span>{emotion.label}</span>
                        </Chip>
                      );
                    })}
                    {options.length > 8 && (
                      <Button
                        type="button"
                        variant="quiet"
                        className="min-h-10 px-3 text-xs text-[var(--accent)]"
                        onClick={() => setShowAll((prev) => !prev)}
                      >
                        {showAll ? 'Menos' : 'Más'}
                      </Button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <Input
                      type="text"
                      value={newEmotionName}
                      onChange={(e) => setNewEmotionName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustom();
                        }
                      }}
                      maxLength={40}
                      placeholder="Otra palabra..."
                      aria-label="Añadir otra emoción"
                      className="min-w-0 flex-1 border-0 border-b border-[var(--line)] bg-transparent px-1 py-2 text-base text-[var(--ink)] placeholder:text-[var(--ink-faint)] focus-visible:border-[var(--accent)] focus-visible:outline-none sm:text-xs"
                    />
                    {newEmotionName.trim() && (
                      <Button
                        type="button"
                        variant="quiet"
                        onClick={handleAddCustom}
                        className="inline-flex min-h-8 shrink-0 items-center gap-1 px-2.5 text-xs text-[var(--ink)]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Usar</span>
                      </Button>
                    )}
                  </div>
                </div>
              )}

              <EmotionTray {...state} />
              {draft.length >= 30 && <p role="status" className="text-xs text-[var(--ink-soft)]">
                Quita una emoción para añadir otra.
              </p>}
              <div className="flex items-center justify-between gap-2">
                <Button type="button" variant="quiet" onClick={handleUnsureTap}
                  className="min-h-10 px-3 text-xs text-[var(--ink-soft)]">
                  Aún no lo sé
                </Button>
                <Button type="button" variant="primary" className="disabled:opacity-45" disabled={!dirty} onClick={save}>
                  {draft.length > 1 ? 'Guardar (' + draft.length + ')' : 'Guardar'}
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Modal>
  );
}
