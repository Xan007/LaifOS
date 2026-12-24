export function extractLocalTime(isoTimestamp?: string): string {
  if (!isoTimestamp) return '12:00';
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return '12:00';
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

export function buildEntryTimestamp(
  isoDate: string,
  timeHHMM: string,
  existingIso?: string,
): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  const [hour, minute] = timeHHMM.split(':').map(Number);
  const existing = existingIso ? new Date(existingIso) : null;
  const hasValidExisting = existing !== null && !Number.isNaN(existing.getTime());
  const keepSubMinute =
    hasValidExisting &&
    existing.getHours() === hour &&
    existing.getMinutes() === minute;

  const next = new Date(
    year,
    month - 1,
    day,
    Number.isFinite(hour) ? hour : 12,
    Number.isFinite(minute) ? minute : 0,
    keepSubMinute ? existing.getSeconds() : 0,
    keepSubMinute ? existing.getMilliseconds() : 0,
  );
  return next.toISOString();
}
