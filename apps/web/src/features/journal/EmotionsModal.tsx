import { Chip, IconButton, Button, Input } from '../../components/ui/Controls';
import { Modal } from '../../components/ui/Modal';
import { cues, suggestEmotionsFromEntry } from './emotionGuide';
import { ArrowLeft, Check, ChevronRight, Plus, X } from 'lucide-react';
import type { EmotionsModalProps } from './types';
import { useEmotionDraft } from './hooks/useEmotionDraft';

export function EmotionsModal(props: EmotionsModalProps) {
  const { open, onClose, entry } = props;
  const state = useEmotionDraft(props);
  const {
    draft,
    newEmotionName,
    setNewEmotionName,
    analysis,
    setAnalysis,
    cue,
    setCue,
    explore,
    setExplore,
    allCues,
    setAllCues,
    more,
    setMore,
    emotionById,
    toggleEmotion,
    handleAddCustomEmotion,
    choices,
    save,
    visible,
  } = state;
  const chip = (id: string) => {
    const emotion = emotionById.get(id);
    if (!emotion) return null;
    const selected = draft.includes(id);
    return (
      <Chip
        key={id}
        type="button"
        onClick={() => toggleEmotion(id)}
        aria-pressed={selected}
        className={`inline-flex max-w-full items-center gap-1.5 min-h-10 rounded-full px-3.5 text-[13px] cursor-pointer transition-colors ${selected ? 'bg-[var(--ink)] text-[var(--bg-canvas)]' : 'bg-[var(--bg-inset)] text-[var(--ink)] hover:text-[var(--accent)]'}`}
      >
        {selected && <Check size={14} />}
        <span>{emotion.label}</span>
      </Chip>
    );
  };
  if (typeof document === 'undefined') return null;

  return (
    <Modal open={open} onClose={onClose} compact label="Emociones de la entrada">
      <div data-sheet-grip className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--line)] sm:hidden" />

      <div data-sheet-grip className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold tracking-[-0.015em] text-[var(--ink)]">Emociones</h2>
        <IconButton type="button" onClick={onClose} aria-label="Cerrar emociones" variant="close">
          <X className="h-4 w-4" />
        </IconButton>
      </div>

      {!analysis ? (
        <>
          <Button
            type="button"
            onClick={() => setAnalysis(suggestEmotionsFromEntry(entry))}
            className="flex w-full cursor-pointer items-center justify-between rounded-xl bg-[var(--bg-inset)] px-4 py-3 text-left"
          >
            <span>
              <span className="block text-sm font-semibold">No sé bien qué siento</span>
              <span className="block mt-1 text-xs text-[var(--ink-soft)]">
                Usar solo esta entrada o explorar sensaciones.
              </span>
            </span>
            <ChevronRight size={17} />
          </Button>
          <div className="mt-5 flex flex-wrap gap-2">
            {visible.map((item) => chip(item.id))}
            {draft.includes('unsure') && chip('unsure')}
            <Button
              type="button"
              className="cursor-pointer rounded-full px-3 text-xs text-[var(--accent)]"
              onClick={() => setMore(!more)}
            >
              {more ? 'Ver menos' : 'Más emociones'}
            </Button>
          </div>
          {/* Simple add custom emotion input */}
          <div className="mt-4 flex items-center gap-2">
            <Input
              type="text"
              value={newEmotionName}
              onChange={(e) => setNewEmotionName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddCustomEmotion();
                }
              }}
              maxLength={40}
              placeholder="+ Otra emoción..."
              aria-label="Añadir otra emoción"
              className="min-w-0 flex-1 rounded-[var(--radius-inner)] border border-[var(--line)] bg-[var(--bg-canvas)] px-3 py-2 text-base text-[var(--ink)] placeholder:text-[var(--ink-faint)] sm:text-xs"
            />
            {newEmotionName.trim() && (
              <Button
                type="button"
                onClick={handleAddCustomEmotion}
                className="inline-flex h-[34px] shrink-0 cursor-pointer items-center gap-1 rounded-[var(--radius-inner)] bg-[var(--bg-inset)] px-3 text-xs font-medium text-[var(--ink)]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Añadir</span>
              </Button>
            )}
          </div>
        </>
      ) : (
        <>
          <Button
            type="button"
            className="flex cursor-pointer items-center gap-2 rounded-lg text-sm text-[var(--ink-soft)]"
            onClick={() => {
              setCue(null);
              setAnalysis(null);
              setExplore(false);
              setAllCues(false);
            }}
          >
            <ArrowLeft size={16} />
            Todas las emociones
          </Button>
          <div aria-live="polite" className="mt-4 space-y-3">
            {choices.length > 0 && (
              <>
                <p className="text-sm leading-relaxed">
                  {cue
                    ? 'Dijiste «' + cue.label + '».'
                    : 'Leí ' +
                      new Intl.ListFormat('es').format(analysis.phrases.map((word) => '«' + word + '»')) +
                      '.'}{' '}
                  ¿Alguna de estas palabras te encaja?
                </p>
                <div className="flex flex-wrap gap-2">{choices.map(chip)}</div>
              </>
            )}
            {cue ? (
              <Button
                type="button"
                className="cursor-pointer rounded-lg text-sm text-[var(--accent)]"
                onClick={() => {
                  setCue(null);
                  setExplore(true);
                }}
              >
                Probar otra sensación
              </Button>
            ) : choices.length && !explore ? (
              <Button
                type="button"
                className="flex min-h-11 w-full cursor-pointer items-center justify-between rounded-lg text-sm text-[var(--accent)]"
                onClick={() => setExplore(true)}
              >
                Probar por sensaciones
                <ChevronRight size={16} />
              </Button>
            ) : (
              <>
                <p className="border-t border-[var(--line)] pt-4 text-sm font-medium">
                  {choices.length ? '¿Lo notas de otra forma?' : '¿Qué notas ahora mismo?'}
                </p>
                <div className="space-y-0.5">
                  {cues.slice(0, allCues ? cues.length : 4).map((item) => (
                    <Button
                      key={item.label}
                      type="button"
                      onClick={() => setCue(item)}
                      className="flex min-h-11 w-full cursor-pointer items-center justify-between rounded-xl px-2 text-left text-sm hover:bg-[var(--bg-inset)]"
                    >
                      {item.label}
                      <ChevronRight size={15} />
                    </Button>
                  ))}
                  <Button
                    type="button"
                    className="min-h-10 cursor-pointer rounded-lg px-2 text-sm text-[var(--accent)]"
                    onClick={() => setAllCues(!allCues)}
                  >
                    {allCues ? 'Ver menos' : 'Más sensaciones'}
                  </Button>
                </div>
              </>
            )}
            <div className="border-t border-[var(--line)] pt-3 flex flex-wrap gap-2">
              {draft.filter((id) => !choices.includes(id) && id !== 'unsure').map(chip)}
              {chip('unsure')}
            </div>
          </div>
        </>
      )}
      {/* Footer */}
      <div className="sticky bottom-0 mt-5 flex items-center justify-end gap-2 border-t border-[var(--line)] bg-[var(--bg-elevated)] pt-3 pb-1">
        <Button
          type="button"
          onClick={onClose}
          className="cursor-pointer rounded-full px-3.5 py-2 text-xs font-medium text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
        >
          Cancelar
        </Button>
        <Button type="button" onClick={save} variant="primary">
          Guardar
        </Button>
      </div>
    </Modal>
  );
}
