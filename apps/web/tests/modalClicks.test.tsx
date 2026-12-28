// @vitest-environment jsdom
import { act, useState, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FocusScope } from '../src/components/ui/FocusScope';
import { IconButton } from '../src/components/ui/Controls';
import { Modal } from '../src/components/ui/Modal';

const noop = () => {};
let root: Root;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: noop,
    removeEventListener: noop,
    addListener: noop,
    removeListener: noop,
  }));
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([new DOMRect()] as unknown as DOMRectList);
  root = createRoot(document.body.appendChild(document.createElement('div')));
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function render(node: ReactNode) {
  await act(async () => root.render(node));
}

it('FocusScope preserves focus inside portaled listboxes and menus while trapping outside elements', async () => {
  const outside = document.body.appendChild(document.createElement('button'));
  outside.textContent = 'Outside';
  const listbox = document.body.appendChild(document.createElement('div'));
  listbox.setAttribute('role', 'listbox');
  const option = listbox.appendChild(document.createElement('button'));
  option.setAttribute('role', 'option');
  option.textContent = 'Option';

  await render(
    <FocusScope onClose={noop}>
      <button type="button">Inside</button>
    </FocusScope>,
  );
  const inside = document.body.querySelector<HTMLButtonElement>('button')!;

  await act(async () => option.focus());
  expect(document.activeElement).toBe(option);

  await act(async () => outside.focus());
  expect(document.activeElement).toBe(inside);
});

it('Modal closes cleanly when clicking its IconButton X and restores focus without stale scopes', async () => {
  const opener = document.body.appendChild(document.createElement('button'));
  opener.textContent = 'Open';
  opener.focus();

  function Demo() {
    const [open, setOpen] = useState(true);
    return (
      <Modal open={open} onClose={() => setOpen(false)} label="Prueba">
        <IconButton variant="close" aria-label="Cerrar prueba" onClick={() => setOpen(false)}>
          X
        </IconButton>
      </Modal>
    );
  }

  await render(<Demo />);
  const closeBtn = document.querySelector<HTMLButtonElement>('button[aria-label="Cerrar prueba"]');
  expect(closeBtn).toBeTruthy();

  await act(async () => {
    closeBtn!.click();
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 250));
  });

  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(document.activeElement).toBe(opener);
});
