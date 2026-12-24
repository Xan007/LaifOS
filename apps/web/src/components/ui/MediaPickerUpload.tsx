import { useRef } from 'react';
import { Upload } from 'lucide-react';
import { Button, Input } from './Controls';

export function MediaPickerUpload({
  dragActive,
  setDragActive,
  uploadError,
  onFile,
}: {
  dragActive: boolean;
  setDragActive: (next: boolean) => void;
  uploadError: string | null;
  onFile: (file: File | undefined) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  return (
    <div className="space-y-3">
      <Input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={(e) => {
          onFile(e.target.files?.[0]);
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
          onFile(e.dataTransfer.files?.[0]);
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
  );
}
