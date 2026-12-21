import { hasPrivatePrefix, normalizeBlankLines } from "./journal-text.ts";

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function stripInlineHtml(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, ""),
  );
}

/**
 * Pure HTML-to-structured-text fallback for legacy entries saved before Tiptap JSON
 * nodes were persisted alongside `doc.html`. Works in both Node and browser environments.
 */
export function serializeJournalHtml(html: string, excludePrivate = true): string {
  if (!html.trim()) return "";

  let source = html.replace(/\r\n/g, "\n");
  if (excludePrivate) {
    source = source.replace(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/gi, (full, inner: string) => {
      const plain = stripInlineHtml(inner).trim();
      return hasPrivatePrefix(plain) ? "" : full;
    });
  }

  source = source
    .replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_m, level: string, inner: string) => {
      const text = stripInlineHtml(inner).trim();
      return text ? `\n\n${"#".repeat(Number(level))} ${text}\n\n` : "\n\n";
    })
    .replace(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/gi, (_m, inner: string) => {
      const innerText = serializeJournalHtml(inner, false);
      if (!innerText) return "\n\n";
      const quoted = innerText
        .split("\n")
        .map((line) => (line.trim() ? `> ${line}` : ">"))
        .join("\n");
      return `\n\n${quoted}\n\n`;
    })
    .replace(/<li\b[^>]*data-checked="true"[^>]*>([\s\S]*?)<\/li>/gi, (_m, inner: string) => {
      const text = stripInlineHtml(inner).replace(/\s*\n\s*/g, " ").trim();
      return text ? `\n- [x] ${text}` : "";
    })
    .replace(/<li\b[^>]*data-checked="false"[^>]*>([\s\S]*?)<\/li>/gi, (_m, inner: string) => {
      const text = stripInlineHtml(inner).replace(/\s*\n\s*/g, " ").trim();
      return text ? `\n- [ ] ${text}` : "";
    })
    .replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (_m, inner: string) => {
      const text = stripInlineHtml(inner).replace(/\s*\n\s*/g, " ").trim();
      return text ? `\n- ${text}` : "";
    })
    .replace(/<(?:ul|ol)\b[^>]*>/gi, "\n\n")
    .replace(/<\/(?:ul|ol)>/gi, "\n\n")
    .replace(/<hr\s*\/?>/gi, "\n\n---\n\n")
    .replace(/<p\b[^>]*>([\s\S]*?)<\/p>/gi, (_m, inner: string) => {
      const text = stripInlineHtml(inner)
        .split("\n")
        .map((line) => line.replace(/[ \t]+$/g, ""))
        .join("\n")
        .trim();
      return text ? `\n\n${text}\n\n` : "\n\n";
    })
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "");

  return normalizeBlankLines(decodeHtmlEntities(source));
}
