import type { HomeWidgetPayload } from './types.ts';
const MAX_WIDGET_PHRASE_LEN = 140;
const MAX_WIDGET_ENTITY_NAME_LEN = 40;
const MAX_WIDGET_PNG_BASE64_LEN = 65_536;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
function isSmallPng(value: string) {
  if (
    value.length < 44 ||
    value.length > MAX_WIDGET_PNG_BASE64_LEN ||
    value.length % 4 ||
    !/^iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(value)
  )
    return false;
  const header = atob(value.slice(0, 32));
  const view = new DataView(Uint8Array.from(header, (c) => c.charCodeAt(0)).buffer);
  return (
    view.getUint32(8) === 13 &&
    header.slice(12, 16) === 'IHDR' &&
    [view.getUint32(16), view.getUint32(20)].every((n) => n > 0 && n <= 128)
  );
}

export function sanitizeHomeWidgetPayload(payload: HomeWidgetPayload): HomeWidgetPayload {
  const rawPhrase = typeof payload.phrase === 'string' ? payload.phrase.trim() : '';
  const rawEntityName = typeof payload.entityName === 'string' ? payload.entityName.trim() : '';
  const rawBase64 =
    typeof payload.entityPreviewPngBase64 === 'string' &&
    payload.entityPreviewPngBase64.length <= MAX_WIDGET_PNG_BASE64_LEN + 22
      ? payload.entityPreviewPngBase64.replace(/^data:image\/png;base64,/, '').trim()
      : '';
  const accentHex =
    typeof payload.accentHex === 'string' && HEX_COLOR_RE.test(payload.accentHex)
      ? payload.accentHex
      : undefined;
  return {
    phrase: rawPhrase ? rawPhrase.slice(0, MAX_WIDGET_PHRASE_LEN) : null,
    entityName: rawEntityName ? rawEntityName.slice(0, MAX_WIDGET_ENTITY_NAME_LEN) : null,
    entityPreviewPngBase64: isSmallPng(rawBase64) ? rawBase64 : null,
    accentHex,
    theme: payload.theme === 'light' ? 'light' : 'dark',
  };
}
