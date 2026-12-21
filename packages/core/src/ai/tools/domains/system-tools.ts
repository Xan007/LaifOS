import { z } from 'zod';
import { userSettingsSchema, type UserSettings } from '../../../schemas/index.ts';
import { empty, flag, id, need, store, text, tool } from '../base.ts';
const db = store('user_settings', userSettingsSchema);
export function safeSettings(s: UserSettings) {
  const { assistantName, assistantTone, autoLockMinutes, aiFallbackChain } = s;
  return {
    assistantName,
    assistantTone,
    autoLockMinutes,
    agentPolicy: s.assistant?.agentPolicy ?? 'auto_safe',
    aiFallbackChain: aiFallbackChain.map(({ id, provider, model, enabled }) => ({
      id,
      provider,
      model,
      enabled,
    })),
    providers: Object.fromEntries(Object.entries(s.aiProviders).map(([key, v]) => [key, !!v?.enabled])),
  };
}
export const systemTools = [
  tool('system', 'get_safe_settings', 'Consultar preferencias', 'read', empty, async (_, c) => ({
    ...safeSettings(await db.get(c, 'settings')),
    sync: await c.ui('sync', {}),
  })),
  tool(
    'system',
    'update_settings',
    'Editar preferencias. Para reordenar incluye todos los IDs existentes',
    'write',
    z
      .object({
        assistantName: text,
        assistantTone: text,
        agentPolicy: z.enum(['auto_safe', 'full_auto', 'confirm_writes']),
        autoLockMinutes: z.number().int().positive(),
        aiFallbackChain: z.array(z.object({ id, enabled: flag })),
      })
      .partial(),
    async ({ agentPolicy, aiFallbackChain, ...patch }, c) => {
      const s = await db.get(c, 'settings');
      if (
        aiFallbackChain &&
        (new Set(aiFallbackChain.map((a) => a.id)).size !== s.aiFallbackChain.length ||
          aiFallbackChain.length !== s.aiFallbackChain.length)
      )
        throw Error();
      return db.save(
        c,
        {
          ...s,
          ...patch,
          assistant: agentPolicy ? { ...s.assistant, agentPolicy } : s.assistant,
          aiFallbackChain:
            aiFallbackChain?.map((a) => ({ ...need(s.aiFallbackChain.find((e) => e.id === a.id)), ...a })) ??
            s.aiFallbackChain,
        },
        s,
      );
    },
  ),
  tool('system', 'get_sync_status', 'Consultar sincronización', 'read', empty, (_, c) => c.ui('sync', {})),
  tool('system', 'trigger_sync_now', 'Sincronizar ahora', 'write', empty, (_, c) => c.ui('syncNow', {})),
  tool('system', 'trigger_backup_export', 'Descargar copia cifrada', 'write', empty, (_, c) =>
    c.ui('backup', {}),
  ),
  tool(
    'system',
    'search_media',
    'Buscar medios en el servicio indicado',
    'read',
    z.object({ source: z.enum(['klipy', 'unsplash']), query: text }),
    async (a, c) => {
      const items = z
        .array(z.object({ url: z.string().url(), thumbnail: z.string().url().optional(), label: z.string() }))
        .parse(await c.ui('media', a));
      return items.map(({ url, label, thumbnail }) => {
        const id = crypto.randomUUID();
        c.media.set(id, { source: a.source, ref: url, label });
        return { id, url, label, thumbnail: thumbnail ?? url };
      });
    },
  ),
];
