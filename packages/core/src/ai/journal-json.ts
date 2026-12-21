export function cleanStringList(value: unknown, limit: number, maxLen: number): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: string[] = [];

  for (const item of value) {
    if (typeof item !== "string") continue;
    const cleaned = item
      .trim()
      .replace(/^[-•*\d.)\s]+/, "")
      .replace(/^["«»“”]|["«»“”]$/g, "")
      .trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned.slice(0, maxLen));
    if (result.length >= limit) break;
  }

  return result;
}

export function escapeControlCharsInStrings(json: string): string {
  let out = "";
  let inString = false;
  let escaped = false;

  for (let i = 0; i < json.length; i += 1) {
    const ch = json[i];
    if (escaped) {
      out += ch;
      escaped = false;
      continue;
    }
    if (ch === "\\") {
      out += ch;
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      out += ch;
      continue;
    }
    if (inString) {
      if (ch === "\n") {
        out += "\\n";
        continue;
      }
      if (ch === "\r") {
        out += "\\r";
        continue;
      }
      if (ch === "\t") {
        out += "\\t";
        continue;
      }
      if (ch.charCodeAt(0) < 0x20) {
        out += " ";
        continue;
      }
    }
    out += ch;
  }

  return out;
}

export function stripThinkBlocks(raw: string): string {
  return raw.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
}

export function extractJsonObject(raw: string): string | null {
  const withoutThink = stripThinkBlocks(raw);
  const fenced = /```(?:json)?\s*([\s\S]*?)\s*```/i.exec(withoutThink);
  const body = fenced ? fenced[1].trim() : withoutThink;
  const firstBrace = body.indexOf("{");
  const lastBrace = body.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return body.slice(firstBrace, lastBrace + 1);
  }
  return null;
}

export function tryParseJsonRecord(candidate: string): Record<string, unknown> | null {
  const attempts = [
    candidate,
    escapeControlCharsInStrings(candidate).replace(/,\s*([}\]])/g, "$1"),
    escapeControlCharsInStrings(
      candidate.replace(/[“”]/g, '"').replace(/,\s*([}\]])/g, "$1"),
    ),
  ];

  for (const text of attempts) {
    try {
      const value: unknown = JSON.parse(text);
      if (value && typeof value === "object" && !Array.isArray(value)) {
        return value as Record<string, unknown>;
      }
    } catch {
      // Try next cleanup pass.
    }
  }

  return null;
}

export function extractArrayField(source: string, key: string): string[] {
  const match = new RegExp(`"${key}"\\s*:\\s*\\[([\\s\\S]*?)\\]`, "i").exec(source);
  if (!match) return [];
  const items: string[] = [];
  const re = /"((?:[^"\\]|\\.)*)"/g;
  let found: RegExpExecArray | null;
  while ((found = re.exec(match[1])) !== null) {
    items.push(found[1].replace(/\\"/g, '"').replace(/\\n/g, " "));
  }
  return items;
}

export function extractStringField(source: string, key: string): string {
  const match = new RegExp(`"${key}"\\s*:\\s*"((?:[^"\\\\]|\\\\.)*)"`, "i").exec(source);
  if (!match) return "";
  return match[1].replace(/\\"/g, '"').replace(/\\n/g, "\n").trim();
}

export function looksLikeJsonFragment(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  return (
    trimmed.startsWith("{") ||
    trimmed.startsWith("```json") ||
    /"(?:reflection|questions|titles|emotions|memorySummary|summary|daySummary)"\s*:/.test(trimmed)
  );
}
