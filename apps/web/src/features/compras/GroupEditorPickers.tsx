import type { PriceBookEntry, ShoppingItem } from '@laifos/core';
import { ListPlus, Plus } from 'lucide-react';
import { Button } from './Controls';
import { fromBook, type Line } from './presentation';

export function GroupEditorPickers({
  trimmedQuery,
  activeChoices,
  savedMatches,
  showImport,
  onToggleImport,
  onAdd,
  onImportAll,
  money,
}: {
  trimmedQuery: string;
  activeChoices: ShoppingItem[];
  savedMatches: PriceBookEntry[];
  showImport: boolean;
  onToggleImport: () => void;
  onAdd: (line: Line) => void;
  onImportAll: () => void;
  money: (v?: number) => string;
}) {
  return (
    <>
      {!!activeChoices.length && !trimmedQuery && (
        <div className="import-list-row">
          <button
            type="button"
            className="import-list-link"
            aria-expanded={showImport}
            onClick={onToggleImport}
          >
            <ListPlus size={14} />
            <span>Importar de mi lista actual ({activeChoices.length})</span>
          </button>
          {showImport && (
            <div className="import-list-drawer">
              <div className="picker-chips">
                {activeChoices.slice(0, 12).map((li) => (
                  <Button
                    key={li.id}
                    className="picker-chip"
                    onClick={() =>
                      onAdd({
                        name: li.name,
                        quantity: li.quantity,
                        unit: li.unit,
                        aisle: li.aisle,
                        store: li.store,
                        ean: li.ean,
                        plu: li.plu,
                        brand: li.brand,
                        packageSize: li.packageSize,
                        priceBookId: li.priceBookId,
                        estimatedPriceCop: li.confirmedPriceCop ?? li.estimatedPriceCop,
                        listPriceCop: li.listPriceCop,
                        note: li.note,
                      })
                    }
                  >
                    <Plus size={12} />
                    {li.name}
                  </Button>
                ))}
              </div>
              <Button className="import-all-btn" onClick={onImportAll}>
                Importar todos
              </Button>
            </div>
          )}
        </div>
      )}

      {!!savedMatches.length && (
        <div className="picker-section">
          <small>Guardados</small>
          {savedMatches.slice(0, 5).map((p) => (
            <Button key={p.id} className="book-row compact" onClick={() => onAdd(fromBook(p))}>
              <span>
                {p.name}
                {(p.confirmedStorePriceCop ?? p.onlinePriceCop) != null && (
                  <small>{money(p.confirmedStorePriceCop ?? p.onlinePriceCop)}</small>
                )}
              </span>
              <Plus size={15} />
            </Button>
          ))}
        </div>
      )}
    </>
  );
}
