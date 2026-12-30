import { PetSettings } from './PetSettings';
import { useLocalSurfaces } from './hooks/useLocalSurfaces';
import { useRef, useState, useReducer } from 'react';
import { blobIds, PetWorld, type EntityProfile, type Starter } from '@laifos/entities';
import { Button } from '../../components/ui/Controls';
import { EntityStage } from './EntityStage';
import { EntityStudio } from './EntityStudio';
import { StarterGallery } from './StarterGallery';
import { starterBook } from './starterBook';
import { openBook, saveBook, type DrawingStore } from './project';
import type { Book } from './types';

function labStore() {
  const blobs = new Map<string, Uint8Array>();
  const store: DrawingStore = {
    signal: new AbortController().signal,
    async putBlob(id, bytes) {
      blobs.set(id, bytes.slice());
    },
    async getBlob(id) {
      const bytes = blobs.get(id);
      if (!bytes) throw Error();
      return bytes.slice();
    },
  };
  return {
    ...store,
    prune(items: EntityProfile[]) {
      const keep = new Set(blobIds(items));
      for (const id of blobs.keys()) if (!keep.has(id)) blobs.delete(id);
    },
  };
}
export function useLabEntities(settings: boolean, navigate: () => void) {
  const [, refresh] = useReducer((n) => n + 1, 0);
  const [repo] = useState(labStore);
  const [world] = useState(() => new PetWorld());
  const profiles = useRef(new Map<Starter, EntityProfile>());
  const [selected, select] = useState<Starter>();
  const [editing, edit] = useState<{ initial: EntityProfile; original: Book }>();
  const [busy, wait] = useState(false);
  const [failed, fail] = useState(false);
  const profile = selected && profiles.current.get(selected);
  useLocalSurfaces(world, !!profile && world.behavior.dom);
  async function show(key: Starter, studio = false) {
    if (busy) return;
    wait(true);
    fail(false);
    try {
      let current = profiles.current.get(key);
      if (!current) {
        const { initial, original } = starterBook(key);
        current = await saveBook(repo, initial, original, {});
        profiles.current.set(key, current);
      }
      select(key);
      if (studio) {
        edit({ initial: current, original: await openBook(repo, current) });
        navigate();
      }
    } catch {
      fail(true);
    } finally {
      wait(false);
    }
  }
  return {
    repo,
    profiles: [...profiles.current.values()],
    stage: profile && selected && !(editing && settings) && (
      <EntityStage
        key={profile.id}
        repo={repo}
        profile={profile}
        world={world}
        start={0.18}
        open={() => show(selected, true)}
        hide={() => select(undefined)}
        resize={(scale) => {
          profiles.current.set(selected, { ...profile, scale });
          refresh();
        }}
        sleep={(sleeping) => {
          profiles.current.set(selected, { ...profile, sleeping });
          refresh();
        }}
        saveLines={async () => false}
        changeMode={(movementMode) => {
          profiles.current.set(selected, { ...profile, movementMode });
          refresh();
        }}
      />
    ),
    panel:
      editing && selected ? (
        <EntityStudio
          repo={repo}
          {...editing}
          close={(saved) => {
            if (saved) profiles.current.set(selected, saved);
            repo.prune([...profiles.current.values()]);
            edit(undefined);
          }}
        />
      ) : (
        <div className="mb-6">
          <PetSettings
            desktop={false}
            value={world.behavior}
            save={async (value) => {
              world.behavior = value;
              refresh();
            }}
          />
          <StarterGallery busy={busy} choose={(key) => show(key)} label="Ver en pantalla" />
          {profile && selected && (
            <Button disabled={busy} onClick={() => show(selected, true)}>
              Editar {profile.name}
            </Button>
          )}
          {failed && <p role="alert">No se pudo abrir el dibujo.</p>}
          <p className="mt-3 text-xs text-[var(--ink-soft)]">
            Los cambios del laboratorio duran hasta recargar la página.
          </p>
        </div>
      ),
    editing: !!editing,
  };
}
