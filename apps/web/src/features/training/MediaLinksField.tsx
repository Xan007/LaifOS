import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { parseTrainingMediaUrl, type TrainingMediaLink } from '@laifos/core';
import { Button, Input } from '../../components/ui/Controls';
import { VideoReferenceCard } from './VideoReferenceCard';

export function MediaLinksField({
  links,
  onChange,
  label = 'Video de referencia (Instagram, TikTok, YouTube)',
}: {
  links: TrainingMediaLink[];
  onChange: (next: TrainingMediaLink[]) => void;
  label?: string;
}) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleAdd = () => {
    const parsed = parseTrainingMediaUrl(url);
    if (!parsed) {
      setError('Pega un enlace válido con https://');
      return;
    }
    setError(null);
    const next: TrainingMediaLink = {
      id: crypto.randomUUID(),
      url: parsed.url,
      platform: parsed.platform,
    };
    onChange([...links, next]);
    setUrl('');
  };

  return (
    <div className="space-y-2.5">
      <span className="block text-xs text-[var(--ink-soft)]">{label}</span>

      <div className="flex gap-2">
        <Input
          type="url"
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            if (error) setError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAdd();
            }
          }}
          placeholder="Pega enlace de Instagram, TikTok o YouTube"
          className="min-w-0 flex-1 rounded-xl border border-[var(--line)] bg-[var(--bg-inset)] px-3 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
        />
        <Button
          type="button"
          variant="quiet"
          onClick={handleAdd}
          disabled={!url.trim()}
          className="inline-flex min-h-10 shrink-0 items-center gap-1 whitespace-nowrap rounded-xl bg-[var(--bg-inset)] px-3 text-xs font-medium text-[var(--ink)]"
        >
          <Plus size={14} /> Añadir
        </Button>
      </div>
      {error && <p className="text-xs text-[var(--tr-muscle-pain)]">{error}</p>}

      {links.length > 0 && (
        <div className="space-y-2.5 pt-1">
          {links.map((link) => (
            <div key={link.id} className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <VideoReferenceCard link={link} />
              </div>
              <button
                type="button"
                aria-label="Quitar enlace"
                onClick={() => onChange(links.filter((l) => l.id !== link.id))}
                className="mt-1 inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--ink-faint)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
