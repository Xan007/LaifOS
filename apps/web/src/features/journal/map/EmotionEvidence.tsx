import { evidenceFields, type EmotionEvidence, type EmotionSuggestions } from '@laifos/core';
import { headings, type Episode } from './episodes';

export function EvidenceLines({ evidence, tags, details }: {
  evidence: EmotionEvidence;
  tags?: Episode['tags'];
  details?: EmotionSuggestions;
}) {
  return (
    <span className="block space-y-2 text-left text-[13px] leading-relaxed [overflow-wrap:anywhere]">
      {evidenceFields.map((field) => {
        const quote = evidence[field];
        const tag = field === 'triggerTags' || field === 'signals' || field === 'helpedBy'
          ? details?.[field]?.label ?? tags?.[field] : undefined;
        if (!tag && !quote) return null;
        return <span key={field} className="block">
          <span className="block text-xs text-[var(--ink-soft)]">
            {headings[field]}{tag && quote && tag.toLowerCase() !== quote.toLowerCase() ? ' — ' + tag : ''}
          </span>
          {quote ? '«' + quote + '»' : tag}
        </span>;
      })}
    </span>
  );
}
