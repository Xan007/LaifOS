export function normalizeBlankLines(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function hasPrivatePrefix(text: string): boolean {
  return /^\s*p[áa]rrafo privado\s*:/i.test(text);
}
