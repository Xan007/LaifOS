export function isWebOtaVersion(candidate: string) {
  return /^web-\d{14}$/.test(candidate);
}

export function newerVersion(candidate: string, installed: string) {
  if (isWebOtaVersion(candidate)) return true;
  const valid = /^(?:0|[1-9]\d{0,8})(?:\.(?:0|[1-9]\d{0,8})){2}$/;
  if (!valid.test(candidate) || !valid.test(installed)) return false;
  const next = candidate.split('.').map(Number);
  const current = installed.split('.').map(Number);
  for (const [i, part] of next.entries()) {
    if (part !== current[i]) return part > current[i]!;
  }
  return false;
}

export function snoozed(version: string, now = Date.now()) {
  try {
    const until = Number(localStorage.getItem('laifos-update-later-' + version));
    return until > now && until <= now + 86400000;
  } catch { return false; }
}
