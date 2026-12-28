import { useState } from 'react';
import { ExternalLink, Film, Play, X } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { parseTrainingMediaUrl, type TrainingMediaLink } from '@laifos/core';
import { SPRING_TACTILE, timing } from '../../lib/motion';

export function VideoReferenceCard({
  link,
  defaultExpanded = false,
  compact = false,
}: {
  link: TrainingMediaLink;
  defaultExpanded?: boolean;
  compact?: boolean;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [embedFailed, setEmbedFailed] = useState(false);
  const reduced = useReducedMotion();
  const parsed = parseTrainingMediaUrl(link.url);

  if (!parsed) return null;

  const isInstagram = parsed.platform === 'instagram';
  // Instagram embeds frequently fail or crash iframes in browsers/WebViews; open externally instead.
  const canSafeEmbed = parsed.canEmbed && !isInstagram && !embedFailed;
  const openLabel = `Abrir en ${parsed.labelEs}`;

  return (
    <div className="space-y-2.5 border-b border-[var(--line)] pb-3 last:border-b-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-[var(--bg-inset)] text-[var(--ink-soft)]">
            <Film size={15} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-[var(--ink)]">
              {link.title || parsed.labelEs}
            </p>
            <p className="truncate text-[11px] text-[var(--ink-faint)]">
              {parsed.labelEs}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {canSafeEmbed && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full bg-[var(--bg-inset)] px-3 text-xs font-medium text-[var(--ink)] transition-colors hover:bg-[var(--bg-elevated)]"
            >
              {expanded ? <X size={12} /> : <Play size={12} />}
              {expanded ? 'Ocultar' : 'Ver aquí'}
            </button>
          )}
          <a
            href={parsed.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-8 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-xs text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
          >
            {isInstagram || !canSafeEmbed ? openLabel : 'Abrir afuera'}
            <ExternalLink size={12} />
          </a>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {expanded && canSafeEmbed && parsed.embedUrl && (
          <motion.div
            initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.98 }}
            transition={reduced ? timing.quick : SPRING_TACTILE}
            className={`overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--bg-inset)] ${
              parsed.isVertical ? 'mx-auto w-full max-w-[320px]' : 'w-full'
            }`}
          >
            <iframe
              src={parsed.embedUrl}
              title={link.title || `Video de ${parsed.labelEs}`}
              loading="lazy"
              sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              onError={() => {
                setEmbedFailed(true);
                setExpanded(false);
              }}
              className={`w-full border-0 ${
                parsed.isVertical
                  ? compact ? 'aspect-[9/16] max-h-[240px]' : 'aspect-[9/16] max-h-[420px]'
                  : compact ? 'aspect-video max-h-[240px]' : 'aspect-video max-h-[420px]'
              }`}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {embedFailed && (
        <p className="text-[11px] text-[var(--ink-faint)]">
          No se pudo mostrar aquí. Puedes abrirlo directo en {parsed.labelEs}.
        </p>
      )}

      {!parsed.canEmbed && !isInstagram && (
        <p className="text-[11px] text-[var(--ink-faint)]">
          Este enlace corto se abre directo en {parsed.labelEs}.
        </p>
      )}
    </div>
  );
}
