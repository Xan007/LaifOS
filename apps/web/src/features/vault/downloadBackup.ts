export function downloadBackup(bytes: Uint8Array) {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const dateStr = new Date().toISOString().slice(0, 10);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `laifos-backup-${dateStr}.laifos`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
