import { useDesktopPet } from './useDesktopPet';
import { useBackHandler } from '../../lib/navigation-history';
import { LoadSurface } from '../../components/ui/LoadSurface';
import { lazy, useEffect, useState, useRef } from 'react';
import { EntityProfile, PetWorld } from '@laifos/entities';
import { starterBook } from './starterBook';
import { EntityList } from './EntityList';
import { emit } from '../../lib/events';
import { useVault } from '../vault/VaultContext';
import type { ViewId } from '../shell/navigation';
import { EntityStage } from './EntityStage';
import { starterLines, type Book } from './types';

const Studio = lazy(() => import('./EntityStudio').then((m) => ({ default: m.EntityStudio })));
const names = {
  today: 'hoy',
  journal: 'diario',
  plans: 'planes',
  habits: 'habitos',
  chat: 'chat',
  settings: 'ajustes',
} as const;
export function useEntityBridge(
  view: ViewId,
  simple: boolean,
  settings: () => void,
  saveState: 'idle' | 'saving' | 'saved',
) {
  const { agentRevision,getRepo, sync, status, saveSettings, settings: preferences } = useVault();
  const dirty=useRef(false);
  const [world] = useState(() => new PetWorld());
  const [profiles, set] = useState<EntityProfile[]>([]);
  const [editing, edit] = useState<{ initial: EntityProfile; original: Book }>();
  const [error, report] = useState(''),
    [busy, wait] = useState(false);
  const [now, refresh] = useState(Date.now);
  useEffect(() => {
    const wake = Math.min(
      ...profiles.map((p) => (p.hiddenUntil ? Date.parse(p.hiddenUntil) : 0)).filter((time) => time > now),
    );
    if (!Number.isFinite(wake)) return;
    const timer = window.setTimeout(
      () => refresh(Date.now()),
      Math.min(86400000, Math.max(0, wake - Date.now())),
    );
    return () => clearTimeout(timer);
  }, [now, profiles]);
  async function savePreference(
    p: EntityProfile,
    patch: Partial<Pick<EntityProfile, 'active' | 'movementMode' | 'hiddenUntil' | 'dialogues'>>,
  ) {
    if (!repo) return;

    const updated = { ...p, updatedAt: new Date().toISOString(), ...patch };
    try {
      await repo.put('entity', EntityProfile, updated, { updatedAt: updated.updatedAt });
      if (!repo.signal.aborted) set((items) => items.map((item) => (item.id === p.id ? updated : item)));
      return !repo.signal.aborted;
    } catch {
      report('No se pudo guardar el cambio.');
    }
  }
  const repo = status === 'unlocked' ? getRepo() : null;
  const last = sync.folder?.lastSyncedAt ?? sync.syncState?.lastSyncedAt;
  useEffect(() => {
    if (!repo) return;
    let live = true;
    repo
      .list('entity', EntityProfile)
      .then((items) => {
        if (live)
          set((prev) =>
            items.map(
              (p) =>
                prev.find((old) => p.id === old.id && p.updatedAt === old.updatedAt) ??
                (p.dialogues.some((d) => d.trigger === 'ambient') || p.dialogues.length >= 12
                  ? p
                  : {
                      ...p,
                      dialogues: [...p.dialogues, { trigger: 'ambient' as const, lines: starterLines }],
                    }),
            ),
          );
      })
      .catch(() => {
        if (live) report('No se pudieron leer las entidades.');
      });
    function clear() {
      live = false;
      set([]);
      edit(undefined);
    }
    repo.signal.addEventListener('abort', clear);
    return () => {
      live = false;
      repo.signal.removeEventListener('abort', clear);
    };
  }, [repo, last,getRepo,agentRevision.entity]);
  useEffect(()=>{
 if(!editing||!repo||dirty.current||!editing.initial.clips.idle)return
 const next=profiles.find(p=>p.id===editing.initial.id)
 if(!next){edit(undefined);return}
 if(next.updatedAt===editing.initial.updatedAt)return
 let live=true
 void import('./project').then(m=>m.openBook(repo,next)).then(original=>{if(live&&!dirty.current)edit({initial:next,original})}).catch(()=>report('No se pudo actualizar el dibujo.'))
 return ()=>{live=false}
 },[profiles,editing,repo])
  const active = profiles.filter(
    (p) => p.active && !p.deletedAt && (!p.hiddenUntil || Date.parse(p.hiddenUntil) <= now),
  );
  const activeEntity = active.find(item=>item.id===preferences.companion.activeEntityId) ?? active[0];
  useDesktopPet(repo, activeEntity);
  const studioVisible = !!editing && view === 'settings' && !simple;
  const mounted = !!repo && !studioVisible && active.length > 0;
  const greeted = useRef(false);
  useEffect(() => {
    if (mounted && !greeted.current) {
      greeted.current = true;
      emit('app:unlocked');
    }
  }, [mounted]);
  useEffect(() => {
    emit('app:view_changed', names[view]);
  }, [view, mounted]);
  useEffect(() => {
    emit('ui:despejar', { active: simple });
  }, [simple, mounted]);
  useEffect(() => {
    if (!mounted) return;
    emit('journal:typing', { active: saveState === 'saving' });
  }, [mounted, saveState]);
  useEffect(() => {
    if (saveState === 'saved') emit('journal:saved');
  }, [saveState]);
  useEffect(() => {
    if (!mounted || !repo) return;
    return repo.onHabitMark(mark => emit(mark === 'positive' ? 'habit:positive' : 'habit:negative'));
  }, [mounted, repo]);
  useEffect(() => {
    if (!mounted || !repo) return;
    return repo.onPlanProgress((complete) => emit(complete ? 'plan:completed' : 'plan:step_done'));
  }, [mounted, repo]);
  useEffect(() => {
    if (!mounted || view !== 'plans') return;
    let focused = false;
    const update = () => {
      const next = !!document.querySelector('.pl-focus');
      if (next !== focused) emit(next ? 'focus:started' : 'focus:ended');
      focused = next;
    };
    const observer = new MutationObserver(update);
    observer.observe(document.body, { subtree: true, childList: true });
    update();
    return () => {
      observer.disconnect();
      if (focused) emit('focus:ended');
    };
  }, [view, mounted]);
  async function open(initial: EntityProfile) {
    if (!repo || busy) return;
    settings();
    if (editing) return;
    wait(true);
    report('');
    try {
      const original = await (await import('./project')).openBook(repo, initial);
      if (!repo.signal.aborted) {
        edit({ initial, original });
        window.scrollTo(0, 0);
      }
    } catch {
      report('No se pudo abrir el dibujo. Revisa la sincronización y vuelve a intentar.');
    } finally {
      wait(false);
    }
  }
  async function remove(p: EntityProfile) {
    if (!repo || busy) return;
    if (!window.confirm(`¿Eliminar «${p.name}»? Esta acción no se puede deshacer.`)) return;
    wait(true);
    report('');
    const updatedAt = new Date().toISOString();
    const tombstoned: EntityProfile = { ...p, updatedAt, deletedAt: updatedAt };
    try {
      await repo.put('entity', EntityProfile, tombstoned, { updatedAt, deletedAt: updatedAt });
      if (!repo.signal.aborted) {
        const next = profiles.filter((item) => item.id !== p.id);
        set(next);
        if (editing?.initial.id === p.id) edit(undefined);
        const lead = next.find((item) => item.active);
        void saveSettings({
          companion: {
            ...preferences.companion,
            mode: lead ? 'entity' : 'simple',
            activeEntityId: lead?.id,
            name: lead?.name ?? preferences.companion.name,
          },
        });
        refresh(Date.now());
      }
    } catch {
      report('No se pudo eliminar la entidad.');
    } finally {
      wait(false);
    }
  }
  function close(saved?: EntityProfile) {
    if (saved && repo && !repo.signal.aborted) {
      const next = [saved, ...profiles.filter((p) => p.id !== saved.id)];
      set(next);
      const lead = next.find((p) => p.active);
      void saveSettings({
        companion: {
          ...preferences.companion,
          mode: lead ? 'entity' : 'simple',
          activeEntityId: lead?.id,
          name: lead?.name ?? preferences.companion.name,
        },
      });
      refresh(Date.now());
    }
    edit(undefined);
    window.scrollTo(0, 0);
  }
  useBackHandler(
    studioVisible,
    () => {
      if (dirty.current && !window.confirm('Tienes cambios sin guardar en el estudio. ¿Salir sin guardar?')) {
        return;
      }
      close();
    },
    'entity-studio',
  );
  return {
    studio: studioVisible,dirty,open,profiles,activeEntity,editingId:editing?.initial.id,
    editor: editing && repo ? (
      <div hidden={!studioVisible}>
        <LoadSurface kind="studio">
          <Studio
            repo={repo}
            useBase={(key) => edit(starterBook(key))}
            key={editing.initial.id + editing.initial.updatedAt}
            dirty={dirty}
            {...editing}
            close={close}
            onDelete={editing.initial.clips.idle ? () => void remove(editing.initial) : undefined}
          />
        </LoadSurface>
      </div>
    ) : null,
    link: (
      <EntityList
        add={async key => {
          if (!repo || busy) return;
          wait(true);
          report('');
          try {
            const { saveBook } = await import('./project');
            const { initial, original } = starterBook(key);
            const saved = await saveBook(repo, initial, original, {});
            if (profiles.length === 0) close(saved);
            else if (!repo.signal.aborted) set(items => [saved, ...items.filter(item=>item.id!==saved.id)]);
          } catch {
            report('No se pudo añadir el garabato. Revisa el espacio disponible.');
          } finally {
            wait(false);
          }
        }}
        profiles={profiles}
        active={active}
        open={open}
        busy={busy}
        error={error}
        remove={(p) => void remove(p)}
        toggle={async (p, show) => {
          wait(true);
          report('');
          try {
            await savePreference(p, { active: show, hiddenUntil: undefined });
          } finally {
            wait(false);
          }
        }}
      />
    ),
    stage:
      mounted && repo &&
      active.map((p, i) => (
        <EntityStage
          repo={repo}
          key={p.id}
          world={world}
          saveLines={async (lines) =>
            !!(await savePreference(p, {
              dialogues: [
                ...p.dialogues.filter((d) => d.trigger !== 'ambient'),
                { trigger: 'ambient', lines },
              ],
            }))
          }
          profile={p}
          start={active.length === 1 ? 0.18 : 0.06 + (0.88 * i) / (active.length - 1)}
          open={() => open(p)}
          changeMode={(movementMode) => void savePreference(p, { movementMode })}
          hide={() => {
            const midnight = new Date();
            midnight.setHours(24, 0, 0, 0);
            void savePreference(p, { hiddenUntil: midnight.toISOString() });
          }}
        />
      )),
  };
}
