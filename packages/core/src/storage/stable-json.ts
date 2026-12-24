/**
 * Deterministic canonical JSON serialization for no-op write detection.
 * Keys are sorted lexicographically at every object level so equivalent
 * payloads produce identical strings regardless of key insertion order.
 */
export function stableStringify(value: unknown, omitKeys?: ReadonlySet<string>): string {
  return JSON.stringify(canonicalize(value, omitKeys));
}

function canonicalize(value: unknown, omitKeys?: ReadonlySet<string>): unknown {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) {
    return value.map((item) => canonicalize(item, omitKeys));
  }
  const obj = value as Record<string, unknown>;
  const sorted: Record<string, unknown> = {};
  for (const key of Object.keys(obj).sort()) {
    if (omitKeys?.has(key)) continue;
    const entry = obj[key];
    if (entry === undefined) continue;
    sorted[key] = canonicalize(entry, omitKeys);
  }
  return sorted;
}
