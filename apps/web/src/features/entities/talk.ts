export const commands = [
  'Salta',
  'Trepa',
  'Saluda',
  'Siéntate',
  'Juega',
  'Pelea',
  'Duerme',
  'Despierta',
] as const;
const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[¡!¿?.,]/g, '')
    .trim();
export function parseCommand(text: string) {
  const key = normalize(text)
    .replace(/^por favor /, '')
    .replace(/ por favor$/, '');
  return commands.find((c) => normalize(c) === key);
}
export function suggestions(input: string, existing: string[]) {
  const seen = new Set(existing.map(normalize));
  return input
    .split('\n')
    .map((s) => s.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim())
    .filter((s) => {
      const key = normalize(s);
      if (!key || s.length > 120 || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 3);
}
