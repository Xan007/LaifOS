import { journalDate } from "./journal-date.ts";
import { serializeJournalHtml } from "./journal-html.ts";
import { hasPrivatePrefix, normalizeBlankLines } from "./journal-text.ts";
export { serializeJournalHtml } from "./journal-html.ts";
import type { JournalEntry } from "../schemas/journal.ts";

export interface SerializeJournalOptions {
  /** Strips blockquotes starting with "Párrafo privado:" so private notes stay local. Defaults to true. */
  readonly excludePrivateBlocks?: boolean;
  /** Optional date override (YYYY-MM-DD). Falls back to `journalDate(entry.createdAt)`. */
  readonly date?: string;
}

export interface SerializedJournalEntry {
  readonly title: string;
  readonly date: string;
  readonly emotions: readonly string[];
  readonly body: string;
  /** Exact formatted payload sent to the AI and displayed in the expandable preview. */
  readonly formattedText: string;
}

interface TiptapMark {
  readonly type?: string;
}

interface TiptapNode {
  readonly type?: string;
  readonly text?: string;
  readonly attrs?: Readonly<Record<string, unknown>>;
  readonly content?: readonly TiptapNode[];
  readonly marks?: readonly TiptapMark[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asTiptapNode(value: unknown): TiptapNode | null {
  if (!isRecord(value)) return null;
  return value as TiptapNode;
}

function extractInlineText(node: TiptapNode): string {
  if (node.type === "text") return typeof node.text === "string" ? node.text : "";
  if (node.type === "hardBreak") return "\n";
  if (!Array.isArray(node.content)) return "";
  return node.content.map(extractInlineText).join("");
}

function serializeListItem(
  item: TiptapNode,
  marker: string,
  excludePrivate: boolean,
  depth: number,
): string {
  const indent = "  ".repeat(depth);
  const children = Array.isArray(item.content) ? item.content : [];
  const parts: string[] = [];

  for (const child of children) {
    if (child.type === "bulletList" || child.type === "orderedList" || child.type === "taskList") {
      const nested = serializeList(child, excludePrivate, depth + 1);
      if (nested) parts.push(nested);
    } else if (child.type === "blockquote") {
      const quoted = serializeBlockquote(child, excludePrivate);
      if (quoted) parts.push(quoted);
    } else {
      const text = extractInlineText(child);
      if (text) parts.push(text);
    }
  }

  if (parts.length === 0) return "";
  const [first, ...rest] = parts;
  if (rest.length === 0) return `${indent}${marker} ${first}`;
  return `${indent}${marker} ${first}\n${rest.join("\n")}`;
}

function serializeList(list: TiptapNode, excludePrivate: boolean, depth = 0): string {
  const items = Array.isArray(list.content) ? list.content : [];
  const startAttr = typeof list.attrs?.start === "number" && Number.isFinite(list.attrs.start)
    ? list.attrs.start
    : 1;
  const lines: string[] = [];

  items.forEach((item, index) => {
    let marker = "-";
    if (list.type === "orderedList") {
      marker = `${startAttr + index}.`;
    } else if (list.type === "taskList") {
      marker = item.attrs?.checked === true ? "- [x]" : "- [ ]";
    }
    const line = serializeListItem(item, marker, excludePrivate, depth);
    if (line) lines.push(line);
  });

  return lines.join("\n");
}

function serializeBlockquote(node: TiptapNode, excludePrivate: boolean): string {
  if (excludePrivate && hasPrivatePrefix(extractInlineText(node))) return "";
  const innerBlocks = Array.isArray(node.content)
    ? node.content.map((child) => serializeBlock(child, excludePrivate)).filter(Boolean)
    : [];
  const joined = innerBlocks.join("\n\n");
  if (!joined) return "";
  if (excludePrivate && hasPrivatePrefix(joined)) return "";
  return joined
    .split("\n")
    .map((line) => (line.trim() ? `> ${line}` : ">"))
    .join("\n");
}

function serializeBlock(node: TiptapNode, excludePrivate: boolean): string {
  switch (node.type) {
    case "heading": {
      const rawLevel = typeof node.attrs?.level === "number" ? node.attrs.level : 2;
      const level = Math.min(6, Math.max(1, Math.round(rawLevel)));
      const text = extractInlineText(node).trim();
      return text ? `${"#".repeat(level)} ${text}` : "";
    }
    case "paragraph": {
      return extractInlineText(node);
    }
    case "bulletList":
    case "orderedList":
    case "taskList":
      return serializeList(node, excludePrivate, 0);
    case "blockquote":
      return serializeBlockquote(node, excludePrivate);
    case "codeBlock": {
      const code = extractInlineText(node).replace(/\n+$/g, "");
      if (!code.trim()) return "";
      const lang = typeof node.attrs?.language === "string" ? node.attrs.language.trim() : "";
      return `\`\`\`${lang}\n${code}\n\`\`\``;
    }
    case "horizontalRule":
      return "---";
    case "image": {
      const alt = typeof node.attrs?.alt === "string" ? node.attrs.alt.trim() : "";
      return alt ? `[Imagen: ${alt}]` : "";
    }
    default: {
      if (Array.isArray(node.content)) {
        return node.content
          .map((child) => serializeBlock(child, excludePrivate))
          .filter(Boolean)
          .join("\n\n");
      }
      return typeof node.text === "string" ? node.text.trim() : "";
    }
  }
}

/**
 * Serializes a Tiptap 3 JSON document into clean, line-break-preserving text.
 */
export function serializeTiptapDoc(
  doc: Readonly<Record<string, unknown>> | null | undefined,
  options: Pick<SerializeJournalOptions, "excludePrivateBlocks"> = {},
): string {
  const excludePrivate = options.excludePrivateBlocks ?? true;
  if (!doc) return "";

  const root = asTiptapNode(doc);
  if (root && Array.isArray(root.content) && root.content.length > 0) {
    const blocks: string[] = [];
    for (const rawNode of root.content) {
      const node = asTiptapNode(rawNode);
      if (!node) continue;
      const serialized = serializeBlock(node, excludePrivate);
      if (serialized) blocks.push(serialized);
    }
    return blocks.join("\n\n");
  }

  if (typeof doc.html === "string" && doc.html.trim()) {
    return serializeJournalHtml(doc.html, excludePrivate);
  }

  return "";
}

/**
 * Formats a `SerializedJournalEntry` into the exact readable text sent to the AI
 * and shown in the collapsed preview toggle.
 */
export function formatJournalPayloadText(payload: Omit<SerializedJournalEntry, "formattedText">): string {
  const headerLines = [
    `Título: ${payload.title || "Sin título"}`,
    `Fecha: ${payload.date}`,
    `Emociones: ${payload.emotions.length > 0 ? payload.emotions.join(", ") : "ninguna"}`,
  ];

  return payload.body
    ? `${headerLines.join("\n")}\n\n${payload.body}`
    : headerLines.join("\n");
}

/**
 * Converts a `JournalEntry` into a transparent, structured payload for AI analysis.
 * Always preserves paragraph breaks (`\n\n`), headings (`## ...`), lists (`- ...`),
 * and blockquotes (`> ...`) without concatenating adjacent blocks.
 */
export function serializeJournalForAi(
  entry: Pick<JournalEntry, "title" | "emotions" | "content" | "createdAt">,
  options: SerializeJournalOptions = {},
): SerializedJournalEntry {
  const excludePrivate = options.excludePrivateBlocks ?? true;
  const fromDoc = serializeTiptapDoc(entry.content.doc, { excludePrivateBlocks: excludePrivate });
  const { doc, plainText } = entry.content;
  // An empty result may mean every block was private.
  const structured = Array.isArray(doc.content) || typeof doc.html === "string";
  const body = structured ? fromDoc : excludePrivate && hasPrivatePrefix(plainText)
    ? "" : normalizeBlankLines(plainText);
  const title = entry.title.trim();
  const date = options.date ?? journalDate(entry.createdAt);
  const emotions = entry.emotions.map((item) => item.trim()).filter(Boolean);

  const base = { title, date, emotions, body };
  return {
    ...base,
    formattedText: formatJournalPayloadText(base),
  };
}
