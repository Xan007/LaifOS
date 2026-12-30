import { MyBaseSection } from '../settings/MyBaseSection';
import { useVault } from '../vault/VaultContext';
import { TodaySheet } from './TodaySheet';

export function MyBaseSheet({ close }: { close: () => void }) {
  const vault = useVault();
  return <TodaySheet title="Mi base" close={close}>
    <MyBaseSection phrases={vault.phrases} boundaries={vault.boundaries}
      onAddPhrase={vault.addPhrase} onTogglePhrase={vault.togglePhrase} onDeletePhrase={vault.deletePhrase}
      onAddBoundary={vault.addBoundary} onToggleBoundary={vault.toggleBoundary}
      onDeleteBoundary={vault.deleteBoundary} onMoveBoundary={vault.moveBoundary} />
  </TodaySheet>;
}
