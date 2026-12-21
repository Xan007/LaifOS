import { toggleTag } from './emotionCheckIn';
import { useEmotionVerification, type EmotionVerifyPanelProps } from '../hooks/useEmotionVerification';
import { AnimatePresence, motion } from 'motion/react';
import {
  Activity,
  Anchor,
  ChevronRight,
  CircleDashed,
  CloudFog,
  Feather,
  Flame,
  Moon,
  Plus,
  VolumeX,
  Wind,
} from 'lucide-react';
import { Button, Chip, Input } from '../../../components/ui/Controls';
import { timing } from '../../../lib/motion';
import { EmotionVisual } from './EmotionVisual';

function signalIcon(signal: string) {
  const key = signal.toLowerCase();
  if (/sueño/.test(key)) return Moon;
  if (/pesadez|todo cuesta/.test(key)) return Anchor;
  if (/ruido|aislar|lejos|vacío|apagado/.test(key)) return VolumeX;
  if (/tensión|pecho|mandíbula|calor|impaciencia|traba/.test(key)) return Flame;
  if (/rápida|inquieto|vueltas|atención|dudas/.test(key)) return Activity;
  if (/nublado|mezcla/.test(key)) return CloudFog;
  if (/liviano|aire|sueltos|energía|apertura|cercanía/.test(key)) return Feather;
  if (/estable|parejo|prisa/.test(key)) return CircleDashed;
  return Wind;
}

export function EmotionVerifyPanel(props: EmotionVerifyPanelProps) {
  const {
    activeLabel, microLine, similarGuide, baseGuide,
    comparingSimilar, compare, signalOptions, selectedSignals,
    setSelectedSignals, detailsOpen, setDetailsOpen, selectedTriggers,
    triggerOptions, setSelectedTriggers, addingTrigger, setAddingTrigger,
    addCustomTrigger, newTrigger, setNewTrigger, note,
    setNote, canConfirm, handleConfirm, whisper,
    onDismiss, dismissLabel, confirmLabel, emotionLabel,
  } = useEmotionVerification(props);
  return (
    <div
      role="region"
      aria-label={`Verificar ${activeLabel}`}
      className="space-y-5 pt-2"
    >
      {/* Calm visual focal point */}
      <div className="flex flex-col items-center gap-3 text-center">
        <EmotionVisual emotion={activeLabel} size={120} />

        <div className="space-y-1">
          <h4 className="text-xl font-semibold tracking-[-0.02em] text-[var(--ink)]">
            {activeLabel}
          </h4>
          <p className="text-[13px] text-[var(--ink-soft)]">{microLine}</p>
        </div>

        {similarGuide && (
          <div
            role="radiogroup"
            aria-label="Comparar con emoción parecida"
            className="inline-grid grid-cols-2 gap-1 rounded-full bg-[var(--bg-inset)] p-1"
          >
            {[
              { key: false, label: baseGuide?.label ?? emotionLabel },
              { key: true, label: `¿O ${similarGuide.label}?` },
            ].map((opt) => (
              <button
                key={String(opt.key)}
                type="button"
                role="radio"
                aria-checked={comparingSimilar === opt.key}
                onClick={() => compare(opt.key)}
                className={`min-h-8 cursor-pointer rounded-full px-3 text-xs font-medium transition-colors ${
                  comparingSimilar === opt.key
                    ? 'bg-[var(--bg-canvas)] text-[var(--ink)]'
                    : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Just 3 airy signal chips */}
      <div className="flex flex-wrap justify-center gap-2">
        {signalOptions.map((signal) => {
          const active = selectedSignals.some((item) => item.toLowerCase() === signal.toLowerCase());
          const Icon = signalIcon(signal);
          return (
            <Chip
              key={signal}
              type="button"
              aria-pressed={active}
              onClick={() => setSelectedSignals((prev) => toggleTag(prev, signal))}
              className={`inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-medium transition-colors ${
                active
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'border-[var(--line)] text-[var(--ink)] hover:border-[var(--accent)]/60'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
              <span>{signal}</span>
            </Chip>
          );
        })}
      </div>

      {/* Quiet collapsed-by-default optional trigger & note */}
      <div className="border-t border-[var(--line)]/70 pt-3">
        <button
          type="button"
          aria-expanded={detailsOpen}
          onClick={() => setDetailsOpen((prev) => !prev)}
          className="mx-auto flex cursor-pointer items-center gap-1 rounded-full px-2 py-1 text-xs text-[var(--ink-faint)] transition-colors hover:text-[var(--ink-soft)]"
        >
          <ChevronRight
            className={`h-3.5 w-3.5 transition-transform duration-150 ${
              detailsOpen ? 'rotate-90' : ''
            }`}
          />
          <span>
            {selectedTriggers.length > 0
              ? `Detonante: ${selectedTriggers.join(', ')}`
              : 'Añadir qué lo detonó (opcional)'}
          </span>
        </button>

        <AnimatePresence initial={false}>
          {detailsOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={timing.quick}
              className="overflow-hidden"
            >
              <div className="space-y-3 pt-3">
                <div className="flex flex-wrap justify-center gap-1.5">
                  {triggerOptions.map((tag) => {
                    const active = selectedTriggers.some((item) => item.toLowerCase() === tag.toLowerCase());
                    return (
                      <Chip
                        key={tag}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSelectedTriggers((prev) => toggleTag(prev, tag))}
                        className={`min-h-8 cursor-pointer rounded-full border px-3 py-1 text-[11px] font-medium transition-colors ${
                          active
                            ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--bg-canvas)]'
                            : 'border-[var(--line)] text-[var(--ink-soft)] hover:text-[var(--ink)]'
                        }`}
                      >
                        {tag}
                      </Chip>
                    );
                  })}
                  {!addingTrigger ? (
                    <button
                      type="button"
                      aria-label="Añadir detonante propio"
                      onClick={() => setAddingTrigger(true)}
                      className="grid size-8 cursor-pointer place-items-center rounded-full border border-[var(--line)] text-[var(--ink-faint)] hover:text-[var(--ink)]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <Input
                      type="text"
                      autoFocus
                      value={newTrigger}
                      onChange={(e) => setNewTrigger(e.target.value)}
                      onBlur={() => (newTrigger.trim() ? addCustomTrigger() : setAddingTrigger(false))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addCustomTrigger();
                        } else if (e.key === 'Escape') {
                          setAddingTrigger(false);
                          setNewTrigger('');
                        }
                      }}
                      maxLength={40}
                      placeholder="Detonante..."
                      aria-label="Nuevo detonante"
                      className="w-28 border-0 border-b border-[var(--accent)] bg-transparent px-1 py-1 text-[11px] text-[var(--ink)] focus-visible:outline-none"
                    />
                  )}
                </div>

                <Input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && canConfirm) {
                      e.preventDefault();
                      handleConfirm();
                    }
                  }}
                  maxLength={200}
                  placeholder="Qué pasó (opcional)..."
                  aria-label="Qué pasó"
                  className="w-full border-0 border-b border-[var(--line)] bg-transparent px-1 py-2 text-center text-xs text-[var(--ink)] placeholder:text-[var(--ink-faint)] focus-visible:border-[var(--accent)] focus-visible:outline-none"
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {whisper && (
        <p className="truncate text-center text-[11.5px] text-[var(--ink-faint)]">{whisper}</p>
      )}

      <div className="flex items-center justify-between gap-2 border-t border-[var(--line)] pt-4">
        <Button type="button" variant="quiet" onClick={onDismiss}>
          {dismissLabel}
        </Button>
        <Button
          type="button"
          variant="primary"
          disabled={!canConfirm}
          onClick={handleConfirm}
          className="disabled:cursor-not-allowed disabled:opacity-45"
        >
          {confirmLabel}
        </Button>
      </div>
    </div>
  );
}
