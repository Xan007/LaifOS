export const supportedScopes = ["laifos:read", "laifos:write"];
export function resolveScopes(requested: string, approved = requested) {
  const available = new Set(requested.trim().split(/\s+/));
  const granted = new Set(approved.trim().split(/\s+/));
  if ([...available].some(scope => !supportedScopes.includes(scope)) ||
      [...granted].some(scope => !available.has(scope)) || !granted.has("laifos:read")) return null;
  return [...granted].join(" ");
}
