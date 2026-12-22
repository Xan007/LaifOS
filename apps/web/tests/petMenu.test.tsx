import { it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { RuntimeEngine, starterDraft } from '@laifos/entities';
import { PetMenu } from '../src/features/entities/PetMenu';
it('renders all commands in the shared compact menu', () => {
  const profile = starterDraft('mote', 'test', '');
  const noop = () => {};
  const html = renderToStaticMarkup(
    <PetMenu
      profile={profile}
      engine={new RuntimeEngine(profile)}
      hide={noop}
      close={noop}
      talk={noop}
      open={noop}
      desktop={noop}
      resize={noop}
      changeMode={noop}
    />,
  );
  for (const text of [
    'Acariciar',
    'Saltar',
    'Dormir',
    'Hablar',
    'Libre',
    'Posarse',
    'Quieto',
    'Chico',
    'Medio',
    'Grande',
    'Entrada rápida',
    'Abrir LaifOS',
    'Estudio',
    'Ocultar hoy',
  ])
    expect(html).toContain(text);
  expect(html.match(/class="pet-segments"/g)).toHaveLength(2);
});
