import {agentMarket} from '../compras/market'
import { useRef, useState } from 'react';
import { AgentActionError, drawing, paintVectors, type LaifosAgentContext } from '@laifos/core';
import { searchKlipyGifs, searchUnsplashPhotos } from '../../lib/mediaApi';
import { resolveKlipyKey, resolveUnsplashKey } from '../../lib/mediaDefaults';
import { useVault } from '../vault/VaultContext';
import type { Route } from './AgentRoute';
import type { ViewId } from '../shell/navigation';
import type { useEntityBridge } from '../entities/EntityBridge';
import { emit } from '../../lib/events';

const views: Record<string, ViewId> = {
  hoy: 'today',
  diario: 'journal',
  planes: 'plans',
  pendientes: 'plans',
  habitos: 'habits',
  universidad: 'university',
  chat: 'chat',
  ajustes: 'settings',
  estudio_entidades: 'settings',
};
export function useAgentUI(
  view: ViewId,
  setView: (v: ViewId) => void,
  simple: boolean,
  setSimple: (v: boolean) => void,
  entry: string | null,
  select: (id: string) => void,
  entities: ReturnType<typeof useEntityBridge>,
  phrase: string | null,
  open: (v: boolean) => void,
  saving: boolean,
) {
  const vault = useVault();
  const [route, go] = useState<Route>({});
  const current = useRef<Route>({}).current;
  const ui: LaifosAgentContext['ui'] = async (name, a) => {
    const { sync, settings } = vault;
    const repo = vault.getRepo();
    switch (name) {
      case 'market':return agentMarket(vault,a.q)
      case 'canWrite':
        if (a.type === 'journal_entry' && saving)
          throw new AgentActionError('Hay una entrada del diario guardándose; espera un momento.');
        if (a.id === entities.editingId && entities.dirty.current && a.type === 'entity')
          throw new AgentActionError('Tienes cambios sin guardar en el Estudio de entidades.');
        return;
      case 'phrase':
        return phrase;
      case 'sync':
        return {
          provider: sync.provider,
          status: sync.syncStatus,
          pending: sync.pendingCount,
          online: navigator.onLine,
        };
      case 'syncNow':
        if (sync.provider === 'local')
          throw new AgentActionError('La sincronización en la nube no está configurada (modo local).');
        if (!(await sync.syncNow()))
          throw new AgentActionError('No se pudo completar la sincronización ahora.');
        return;
      case 'backup': {
        const bytes = await vault.exportBackup();
        repo.signal.throwIfAborted();
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([new Uint8Array(bytes)]));
        link.download = 'LaifOS.laifos';
        try {
          link.click();
        } finally {
          setTimeout(() => URL.revokeObjectURL(link.href), 1000);
        }
        return;
      }
      case 'lock':
        vault.lockVault();
        return;
      case 'simple':
        setSimple(Boolean(a.despejar));
        return simple;
      case 'state':
        return {
          view: entities.studio
            ? 'estudio_entidades'
            : simple
              ? 'hoy'
              : Object.keys(views).find((k) => views[k] === view),
          despejar: simple,
          entryId: view === 'journal' ? entry : undefined,
          entityId: entities.editingId,
          ...current,
        };
      case 'focus':
      case 'navigate': {
        const next: Route =
          name === 'focus'
            ? { view: 'planes', planId: String(a.id), stepId: a.stepId as string }
            : (a as Route);
        const dest = views[next.view!];
        setSimple(false);
        if (next.entryId) select(next.entryId);
        if (next.view === 'estudio_entidades') {
          const profile =
            entities.profiles.find((p) => (next.entityId ? p.id === next.entityId : p.active)) ??
            (!next.entityId ? entities.profiles[0] : undefined);
          if (!profile || (entities.editingId && entities.editingId !== profile.id)) throw Error();
          await entities.open(profile);
        } else if (dest !== 'chat') setView(dest);
        go({ ...next });
        open(true);
        return;
      }
      case 'media': {
        const photo = a.source === 'unsplash';
        const key = photo
          ? resolveUnsplashKey(settings.apiKeys.unsplash)
          : resolveKlipyKey(settings.apiKeys.klipy);
        if (!key)
          throw new AgentActionError(
            `Falta la API key de ${photo ? 'Unsplash' : 'Klipy'} en Ajustes → Integraciones.`,
          );
        const result = await (photo ? searchUnsplashPhotos : searchKlipyGifs)(
          key,
          String(a.query),
          a.signal instanceof AbortSignal ? a.signal : repo.signal,
        );
        if (result.error) throw new Error(result.error);
        return result.items;
      }
      case 'draw': {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 256;
        const ctx = canvas.getContext('2d')!;
        if (!a.clear && typeof a.previous === 'string' && a.previous.startsWith('data:image/')) {
          const image = new Image();
          image.src = a.previous;
          await image.decode();
          ctx.drawImage(image, 0, 0, 256, 256);
        }
        paintVectors(ctx, drawing(100).parse(a), 100);
        return canvas.toDataURL();
      }
      case 'live': {
        const profile = entities.profiles.find((p) => p.id === a.id && p.active);
        if (!profile) throw new AgentActionError('Esa entidad no está activa en pantalla.');
        if (entities.studio)
          throw new AgentActionError('Cierra el Estudio de entidades para animarla en vivo.');
        emit('entity:command', { id: profile.id, action: String(a.action), text: String(a.text ?? '') });
        return;
      }
      case 'createEntity':
      case 'draw_entity_frame':
      case 'manage_entity_animation':
        return (await import('../entities/agentDrawing')).editAnimation(repo, name, a);
      default:
        throw Error();
    }
  };
  const latest = useRef(ui);
  latest.current = ui;
  return { route, current, ui: ((name, a) => latest.current(name, a)) as typeof ui };
}
