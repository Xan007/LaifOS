import { useId, useState } from 'react';
import { Button, Input } from '../../components/ui/Controls';
import { Sheet } from '../../components/ui/Sheet';
import { defaultPaletteFor, leafHues, species, speciesFor, type Species } from './species';
import { LeafPalettePicker, SpeciesPicker } from './TreeFinish';
import type { Habit } from './types';

export interface RebirthChoice {
  species: Species;
  fullLeafHue: number;
  minimalLeafHue: number;
  note?: string;
}

interface Props {
  habit: Habit;
  leafCount: number;
  generationNumber: number;
  totalHistoricalLeaves: number;
  close: () => void;
  sow: (choice: RebirthChoice) => void;
}

const inputClass =
  'h-11 w-full min-w-0 rounded-xl bg-[var(--bg-inset)] px-3 text-base focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]';

export function RebirthSheet({
  habit,
  leafCount,
  generationNumber,
  totalHistoricalLeaves,
  close,
  sow,
}: Props) {
  const currentSpecies = speciesFor(habit);
  const [nextSpecies, setNextSpecies] = useState<Species>(currentSpecies);
  const [colors, setColors] = useState(() => leafHues(habit, currentSpecies));
  const [colorTouched, setColorTouched] = useState(false);
  const [note, setNote] = useState('');
  const formId = useId();

  const handleSpeciesChange = (kind: Species) => {
    setNextSpecies(kind);
    if (!colorTouched) {
      const [fullHue, minHue] = defaultPaletteFor(kind);
      setColors([fullHue, minHue]);
    }
  };

  return (
    <Sheet open label="Sembrar siguiente árbol" onClose={close}
      footer={(
        <div className="app-sheet-actions">
          <Button type="button" variant="quiet" onClick={close}>
            Todavía no
          </Button>
          <Button type="submit" form={formId} variant="primary">
            Sembrar brote
          </Button>
        </div>
      )}
    >
      <form id={formId} className="text-sm [&_button]:cursor-pointer"
        onSubmit={(e) => {
          e.preventDefault();
          sow({
            species: nextSpecies,
            fullLeafHue: colors[0],
            minimalLeafHue: colors[1],
            note: note.trim() || undefined,
          });
        }}
      >
        <div className="-mx-1 space-y-4 px-1 py-3">
          <p className="text-xs leading-relaxed text-[var(--ink-soft)]">
            Tu {species[currentSpecies].name.toLowerCase()} (árbol {generationNumber}, {leafCount}{' '}
            {leafCount === 1 ? 'hoja' : 'hojas'}) pasará a vivir en el fondo de tu arboleda mientras
            nace un nuevo brote sobre este mismo suelo.
          </p>

          <label className="block text-xs text-[var(--ink-soft)]">
            Nota de cierre (opcional)
            <Input
              className={inputClass + ' mt-1 text-[var(--ink)]'}
              maxLength={240}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="¿Qué te dejó este ciclo?"
            />
          </label>

          <div className="space-y-4 border-y border-[var(--line)] py-3">
            <SpeciesPicker
              value={nextSpecies}
              change={handleSpeciesChange}
              hue={colorTouched ? colors[0] : undefined}
            />
            <LeafPalettePicker
              kind={nextSpecies}
              fullHue={colors[0]}
              minimalHue={colors[1]}
              onChange={(fullHue, minHue) => {
                setColorTouched(true);
                setColors([fullHue, minHue]);
              }}
            />
          </div>

          <p className="text-xs leading-relaxed text-[var(--ink-soft)]">
            Tus raíces y tus {totalHistoricalLeaves} {totalHistoricalLeaves === 1 ? 'hoja anterior' : 'hojas anteriores'}{' '}
            se quedan contigo.
          </p>
        </div>
      </form>
    </Sheet>
  );
}
