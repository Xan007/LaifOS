import { springs } from '../../lib/motion';
import { useLocalMedia } from './hooks/useLocalMedia';
import { SearchInput, IconButton, Button, Input } from './Controls';
import { Modal } from './Modal';
import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Search, Upload, X } from 'lucide-react';
import type { KlipyCategory } from '../../lib/mediaApi';
import type { MediaPickerModalProps, MediaPickerMode, MediaPickerTab } from './MediaPickerModal';
import { useMediaSearch } from './hooks/useMediaSearch';

const MODE_TITLES: Record<MediaPickerMode, string> = {
  cover: 'Portada de la entrada',
  sticker: 'Sticker o ícono',
  'inline-image': 'Insertar imagen',
  'inline-gif': 'Insertar GIF o sticker',
};

function getAvailableTabs(mode: MediaPickerMode): { id: MediaPickerTab; label: string }[] {
  if (mode === 'sticker' || mode === 'inline-gif') {
    return [
      { id: 'klipy', label: 'Klipy' },
      { id: 'upload', label: 'Subir archivo' },
    ];
  }
  return [
    { id: 'unsplash', label: 'Unsplash' },
    { id: 'klipy', label: 'Klipy' },
    { id: 'upload', label: 'Subir archivo' },
  ];
}

export default function MediaPicker({
  open,
  portalTarget,
  mode,
  defaultTab,
  onSelect,
  onClose,
}: MediaPickerModalProps) {
  const tabs = useMemo(() => getAvailableTabs(mode), [mode]);
  const [activeTab, setActiveTab] = useState<MediaPickerTab>(
    defaultTab && tabs.some((t) => t.id === defaultTab) ? defaultTab : tabs[0].id,
  );
  const [query, setQuery] = useState('');
  const [klipyCategory, setKlipyCategory] = useState<KlipyCategory>(
    mode === 'sticker' ? 'stickers' : 'gifs',
  );
  const [dragActive, setDragActive] = useState(false);
  const { vaultMedia, isRealMode, activeKey, filteredItems, remoteLoading, remoteError, setRemoteError } =
    useMediaSearch(open, activeTab, query, klipyCategory);
  const { uploadError, setUploadError, handleLocalFile } = useLocalMedia(
    open,
    mode,
    onSelect,
    onClose,
    isRealMode,
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setKlipyCategory(mode === 'sticker' ? 'stickers' : 'gifs');
    setUploadError(null);
    setDragActive(false);
    setRemoteError(null);
    const nextTab = defaultTab && tabs.some((t) => t.id === defaultTab) ? defaultTab : tabs[0].id;
    setActiveTab(nextTab);
  }, [open, mode, defaultTab, tabs]);

  if (typeof document === 'undefined') return null;

  return (
    <Modal open={open} onClose={onClose} size="lg" portalTarget={portalTarget} label={MODE_TITLES[mode]}>
      <div data-sheet-grip className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--line)] sm:hidden" />

      <div data-sheet-grip className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold tracking-[-0.015em] text-[var(--ink)]">{MODE_TITLES[mode]}</h2>
        <IconButton type="button" onClick={onClose} aria-label="Cerrar selector" variant="close">
          <X className="h-4 w-4" />
        </IconButton>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Origen de imagen"
        className="mb-4 flex items-center gap-1 rounded-[var(--radius-inner)] bg-[var(--bg-inset)] p-1"
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <Button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setActiveTab(tab.id);
                setQuery('');
                setUploadError(null);
              }}
              className={`relative flex-1 cursor-pointer rounded-[0.55rem] px-3 py-1.5 text-xs font-medium transition-colors ${
                active ? 'text-[var(--ink)]' : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="media-picker-tab-pill"
                  transition={springs.snappy}
                  className="absolute inset-0 rounded-[0.55rem] bg-[var(--bg-elevated)]"
                />
              )}
              <span className="relative z-10">{tab.label}</span>
            </Button>
          );
        })}
      </div>

      {activeTab === 'upload' ? (
        <div className="space-y-3">
          <Input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={(e) => {
              handleLocalFile(e.target.files?.[0]);
              e.target.value = '';
            }}
            className="hidden"
          />

          <Button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              handleLocalFile(e.dataTransfer.files?.[0]);
            }}
            className={`flex w-full cursor-pointer flex-col items-center justify-center gap-2.5 rounded-[var(--radius-inner)] border border-dashed px-6 py-10 text-center transition-colors ${
              dragActive
                ? 'border-[var(--accent)] bg-[var(--bg-inset)]'
                : 'border-[var(--line)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-inset)]'
            }`}
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--bg-inset)] text-[var(--ink-soft)]">
              <Upload className="h-4 w-4" />
            </span>
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-[var(--ink)]">Elegir archivo de este equipo</p>
              <p className="text-xs text-[var(--ink-soft)]">
                PNG, JPG, WebP o GIF local. Se guarda sin subir enlaces externos.
              </p>
            </div>
          </Button>

          {uploadError && <p className="text-xs text-[oklch(0.68_0.14_25)]">{uploadError}</p>}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center gap-2 rounded-[var(--radius-inner)] bg-[var(--bg-canvas)] px-3 py-2 border border-[var(--line)]">
            <Search className="h-3.5 w-3.5 shrink-0 text-[var(--ink-faint)]" />
            <SearchInput
              type="text"
              value={query}
              onValueChange={setQuery}
              placeholder={
                activeTab === 'unsplash'
                  ? 'Buscar fotos (lluvia, mañana, calma...)'
                  : 'Buscar en Klipy (taza, nube, luna...)'
              }
              className="w-full bg-transparent text-xs text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
            />
          </div>

          {activeTab === 'klipy' && (
            <div className="flex items-center gap-1.5" role="group" aria-label="Categoría de Klipy">
              {(
                [
                  ['gifs', 'GIFs'],
                  ['stickers', 'Stickers'],
                  ['memes', 'Memes'],
                ] as const
              ).map(([id, label]) => {
                const selected = klipyCategory === id;
                return (
                  <Button
                    key={id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setKlipyCategory(id)}
                    className={`cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                      selected
                        ? 'bg-[var(--ink)] text-[var(--bg-canvas)]'
                        : 'bg-[var(--bg-inset)] text-[var(--ink-soft)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {label}
                  </Button>
                );
              })}
            </div>
          )}

          {isRealMode && !activeKey?.trim() ? (
            <div className="space-y-3 py-8 text-center">
              <p className="text-xs text-[var(--ink-soft)]">
                Aún no configuraste tu llave de {activeTab === 'unsplash' ? 'Unsplash' : 'Klipy'}.
              </p>
              <div className="flex items-center justify-center gap-2">
                {vaultMedia?.onOpenSettings && (
                  <Button
                    type="button"
                    variant="quiet"
                    onClick={() => {
                      onClose();
                      vaultMedia.onOpenSettings?.();
                    }}
                    className="bg-[var(--bg-inset)] text-[var(--ink)]"
                  >
                    Ir a Ajustes
                  </Button>
                )}
                <Button
                  type="button"
                  variant="quiet"
                  onClick={() => setActiveTab('upload')}
                >
                  Subir archivo
                </Button>
              </div>
            </div>
          ) : remoteLoading ? (
            <p className="py-8 text-center text-xs text-[var(--ink-soft)]">Buscando…</p>
          ) : remoteError ? (
            <p className="py-8 text-center text-xs text-[var(--ink-soft)]">{remoteError}</p>
          ) : filteredItems.length === 0 ? (
            <p className="py-8 text-center text-xs text-[var(--ink-soft)]">
              No hubo coincidencias para "{query}". Prueba con otra palabra o sube un archivo.
            </p>
          ) : activeTab === 'unsplash' ? (
            <div className="grid grid-cols-2 gap-2.5">
              {filteredItems.map((item) => (
                <Button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelect({ url: item.url, label: item.label, source: 'unsplash' });
                    onClose();
                  }}
                  className="group cursor-pointer overflow-hidden rounded-[var(--radius-inner)] text-left"
                >
                  <div className="relative aspect-[16/10] w-full overflow-hidden rounded-[var(--radius-inner)] bg-[var(--bg-inset)]">
                    <img
                      src={item.url}
                      alt={item.label}
                      className="h-full w-full object-cover transition-transform group-hover:scale-[1.03]"
                    />
                  </div>
                  <p className="mt-1.5 truncate text-[11px] text-[var(--ink-soft)] group-hover:text-[var(--ink)]">
                    {item.label}
                  </p>
                </Button>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {filteredItems.map((item) => (
                <Button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelect({ url: item.url, label: item.label, source: 'klipy' });
                    onClose();
                  }}
                  className="group cursor-pointer text-left"
                >
                  <div className="aspect-square w-full overflow-hidden rounded-[var(--radius-inner)] bg-[var(--bg-inset)]">
                    <img
                      src={item.url}
                      alt={item.label}
                      className="h-full w-full object-cover transition-transform group-hover:scale-[1.04]"
                    />
                  </div>
                  <p className="mt-1.5 truncate text-center text-[11px] text-[var(--ink-soft)] group-hover:text-[var(--ink)]">
                    {item.label}
                  </p>
                </Button>
              ))}
            </div>
          )}

          {!isRealMode && (
            <p className="pt-1 text-[11px] text-[var(--ink-faint)]">
              Vista previa local en /dev/ui. La búsqueda real usará tu API key de{' '}
              {activeTab === 'unsplash' ? 'Unsplash' : 'Klipy'} desde Ajustes.
            </p>
          )}
        </div>
      )}
    </Modal>
  );
}
