import { behaviors, customize, type PetBehaviorConfig } from '@laifos/entities';
import { useState } from 'react';
import { PetSegments } from './PetMenu';
import { usePetPreference } from './useDesktopPet';
import './stage.css';
import { PreferenceSwitch as Switch } from '../settings/PreferenceSwitch';
import { Footprints, MessagesSquare, Monitor, ChevronDown } from 'lucide-react';
export function PetSettings({
  value = behaviors.calm,
  save,
  desktop,
}: {
  value?: PetBehaviorConfig;
  save: (value: PetBehaviorConfig) => Promise<void>;
  desktop: boolean;
}) {
  const [visible, setVisible] = usePetPreference();
  const [failed, error] = useState(false);
  function apply(config: PetBehaviorConfig) {
    error(false);
    void save(config).catch(() => error(true));
  }
  function change(patch: Partial<PetBehaviorConfig>) {
    apply(customize(value, patch));
  }
  function row(key: Exclude<keyof PetBehaviorConfig, 'preset' | 'activity' | 'speechFrequency'>, label: string) {
    return <Switch label={label} on={value[key]} toggle={() => change({ [key]: !value[key] })} />;
  }
  return (
    <section aria-label="Comportamiento de entidades" className="pet-options">
      <h2>Comportamiento</h2>
      {desktop && <Switch label="Mostrar en el escritorio" on={visible} toggle={() => setVisible(!visible)} />}
      <PetSegments
        label="Comportamiento"
        items={
          [
            ['minimal', 'Mínimo'],
            ['calm', 'Calmado'],
            ['live', 'Vivo'],
            ['maximum', 'Máximo'],
          ] as const
        }
        value={value.preset}
        change={(key) => apply(behaviors[key])}
      />
      <p className="text-xs text-[var(--ink-soft)]" aria-live="polite">
        {
          {
            minimal: 'Se queda quieta y responde al tocarla.',
            calm: 'Se mueve despacio y habla poco.',
            live: 'Explora más y habla de vez en cuando.',
            maximum: 'Salta, charla y busca compañía más seguido.',
            custom: 'Personalizado. Elige un perfil para volver a sus valores.',
          }[value.preset]
        }
      </p>
      {failed && <p role="alert">No se pudo guardar el cambio.</p>}
      <div className="pet-custom">
        <details name="pet-options">
          <summary>
            <Footprints size={18} />
            Movimiento<small>{{ quiet: 'Bajo', balanced: 'Medio', lively: 'Alto' }[value.activity]}</small>
            <ChevronDown size={16} />
          </summary>
          <span className="text-xs">Actividad</span>
          <PetSegments
            label="Actividad"
            value={value.activity}
            items={
              [
                ['quiet', 'Baja'],
                ['balanced', 'Media'],
                ['lively', 'Alta'],
              ] as const
            }
            change={(activity) => change({ activity })}
          />

          {row('jumps', 'Saltar y trepar por su cuenta')}
          {row('drag', 'Permitir arrastrar y lanzar')}
          {row('dom', 'Caminar sobre bloques de LaifOS')}
          {row('social', 'Interactuar con otras entidades')}
        </details>
        <details name="pet-options">
          <summary>
            <MessagesSquare size={18} />
            Frases y reacciones
            <small>
              {{ silent: 'Silencio', low: 'Pocas', normal: 'Normal', often: 'Seguido' }[value.speechFrequency]}
            </small>
            <ChevronDown size={16} />
          </summary>
          <span className="text-xs">Frecuencia de frases</span>
          <PetSegments
            label="Frecuencia de frases"
            value={value.speechFrequency}
            items={
              [
                ['silent', 'Silencio'],
                ['low', 'Pocas'],
                ['normal', 'Normal'],
                ['often', 'Seguido'],
              ] as const
            }
            change={(speechFrequency) => change({ speechFrequency })}
          />

          {row('reactions', 'Reaccionar a hábitos, planes y emociones')}
        </details>
        {desktop && (
          <details name="pet-options">
            <summary>
              <Monitor size={18} />
              Escritorio
              <ChevronDown size={16} />
            </summary>
            {row('shelves', 'Saltar entre ventanas de Windows')}
            {row('blocks', 'Saltar sobre elementos de otras apps')}
            <p>Solo se consultan tipos y dimensiones de los elementos.</p>
            {row('visualEdges', 'Detectar bordes visuales en pantalla')}
            <p>Usa la última imagen de la pantalla en memoria para encontrar apoyos. Se borra al pausar o apagar la detección.</p>
            {row('debugPlatforms', 'Mostrar líneas de plataformas (depuración)')}
            {row('presence', 'Dormir en el sitio cuando dejas el PC (no oculta)')}
            {row('reminder', 'Recordar un descanso cada hora')}
            {row('autoPause', 'Pausar en juegos y pantalla completa')}
          </details>
        )}
      </div>
    </section>
  );
}
