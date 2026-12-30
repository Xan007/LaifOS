import { useState } from 'react';
import { ArrowLeftRight, HelpCircle, RotateCcw } from 'lucide-react';
import type { CookActiveSwap, ShoppingGroup } from '@laifos/core';
import { BottomSheet } from '../../../components/ui/BottomSheet';
import { Button } from '../Controls';

export function CookSwapSheet({
  items,
  activeSwaps,
  onApplySwap,
  onRemoveSwap,
  onAskAi,
  close,
}: {
  items: ShoppingGroup['items'];
  activeSwaps: readonly CookActiveSwap[];
  onApplySwap: (swap: CookActiveSwap) => void;
  onRemoveSwap: (originalName: string) => void;
  onAskAi?: (question: string) => void;
  close: () => void;
}) {
  const [selectedName, setSelectedName] = useState<string>(() => {
    const firstWithSub = items.find((it) => it.substitutions?.length || it.lowSodiumSwap);
    return firstWithSub?.name ?? items[0]?.name ?? '';
  });

  const selected = items.find((it) => it.name === selectedName);
  const currentSwap = activeSwaps.find(
    (s) => s.originalName.toLowerCase() === selectedName.toLowerCase(),
  );

  const options: CookActiveSwap[] = selected
    ? [
        ...(selected.substitutions ?? []).map((sub) => ({
          originalName: selected.name,
          replacementName: sub.name,
          amountText: sub.amountText,
          ratio: sub.ratio,
          note: sub.note,
          durationDeltaSeconds: sub.durationDeltaSeconds,
        })),
        ...(selected.lowSodiumSwap &&
        !(selected.substitutions ?? []).some(
          (s) => s.name.toLowerCase() === selected.lowSodiumSwap!.toLowerCase(),
        )
          ? [
              {
                originalName: selected.name,
                replacementName: selected.lowSodiumSwap,
                note: 'Opción baja en sodio',
              },
            ]
          : []),
      ]
    : [];

  return (
    <BottomSheet title="Cambiar ingrediente" close={close}>
      <div className="market cook-swap-sheet">
        <div className="cook-ask-chips" aria-label="Elegir ingrediente">
          {items.map((item) => {
            const isActive = item.name === selectedName;
            const swapped = activeSwaps.some(
              (s) => s.originalName.toLowerCase() === item.name.toLowerCase(),
            );
            return (
              <button
                key={item.id ?? item.name}
                type="button"
                className={`${isActive ? 'is-active' : ''} ${swapped ? 'is-swapped' : ''}`}
                onClick={() => setSelectedName(item.name)}
              >
                {swapped && <ArrowLeftRight size={12} aria-hidden />}
                {item.name}
              </button>
            );
          })}
        </div>

        {currentSwap && (
          <div className="cook-swap-current">
            <span>
              Usando <strong>{currentSwap.replacementName}</strong> en lugar de {currentSwap.originalName}
            </span>
            <Button
              onClick={() => {
                onRemoveSwap(currentSwap.originalName);
                close();
              }}
            >
              <RotateCcw size={14} />
              Volvemos al original
            </Button>
          </div>
        )}

        {options.length > 0 ? (
          <div className="cook-swap-options">
            {options.map((opt) => {
              const isChosen =
                currentSwap?.replacementName.toLowerCase() === opt.replacementName.toLowerCase();
              return (
                <button
                  key={opt.replacementName}
                  type="button"
                  className={`cook-swap-option ${isChosen ? 'is-active' : ''}`}
                  onClick={() => {
                    onApplySwap(opt);
                    close();
                  }}
                >
                  <span className="cook-swap-option-title">
                    {opt.replacementName}
                    {opt.amountText && <small>{opt.amountText}</small>}
                  </span>
                  {opt.note && <small className="cook-swap-option-note">{opt.note}</small>}
                  {opt.durationDeltaSeconds ? (
                    <small className="cook-swap-option-note">
                      Ajuste de tiempo: {opt.durationDeltaSeconds > 0 ? '+' : ''}
                      {Math.round(opt.durationDeltaSeconds / 60) || opt.durationDeltaSeconds}
                      {Math.abs(opt.durationDeltaSeconds) >= 60 ? ' min' : ' s'}
                    </small>
                  ) : null}
                </button>
              );
            })}
          </div>
        ) : (
          <p className="cook-swap-empty">
            No hay reemplazos guardados para {selectedName || 'este ingrediente'}.
          </p>
        )}

        {onAskAi && selectedName && (
          <Button
            onClick={() => {
              close();
              onAskAi(`No tengo ${selectedName}. ¿Con qué lo reemplazo y cambia algún tiempo?`);
            }}
          >
            <HelpCircle size={15} />
            Preguntar a la IA
          </Button>
        )}
      </div>
    </BottomSheet>
  );
}
