import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { OnboardingScreen } from '../src/features/vault/screens/OnboardingScreen';

vi.mock('../src/features/vault/VaultContext', () => ({
  useVault: () => ({ sync: { access: { busy: false } } }),
}));
vi.mock('../src/features/sync/CancelAuthorization', () => ({ CancelAuthorization: () => null }));
vi.mock('../src/features/sync/oauth', () => ({
  ids: { dropbox: 'test', gdrive: '' },
  names: { dropbox: 'Dropbox', gdrive: 'Google Drive' },
}));

function screen(tab: 'new' | 'existing') {
  return renderToStaticMarkup(
    <OnboardingScreen tab={tab} onCreate={vi.fn()} onOpenRestore={vi.fn()} onOpenConnectCloud={vi.fn()} />,
  );
}

it('A1 explains the password and backup before creation', () => {
  const html = screen('new');
  expect(html).toContain('Tu bóveda se cifra con esta contraseña. Si la olvidas, nadie puede recuperarla por ti.');
  expect(html).toContain('Puedes guardar una copia .laifos en cualquier momento o activar tu nube en Ajustes.');
});

it('A1 keeps local import and configured providers outside the advanced disclosure', () => {
  const html = screen('existing');
  const [simple, advanced] = html.split('<details>');
  expect(simple).toContain('Importar archivo .laifos');
  expect(simple).toContain('Conectar Dropbox');
  expect(html).not.toContain('Google Drive');
  expect(advanced).toContain('Opciones avanzadas (servidor propio)');
  expect(advanced).toContain('Servidor propio (Cloudflare)');
});
