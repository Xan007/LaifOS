import { z } from 'zod';
import { userSettingsSchema, paletteSettingsSchema, themeModeSchema } from '../../../schemas/index.ts';
import { empty, flag, id, store, tool } from '../base.ts';
const db = store('user_settings', userSettingsSchema);
export const uiTools = [
  tool('ui', 'get_app_state', 'Consultar vista y aspecto', 'read', empty, async (_, c) => {
    const { theme, palette } = await db.get(c, 'settings');
    return {
      theme,
      palette,
      state: await c.ui('state', {}),
      sync: await c.ui('sync', {}),
      localTime: new Date().toString(),
    };
  }),
  tool(
    'ui',
    'navigate_to',
    'Abrir vista',
    'write',
    z.object({
      view: z.enum([
        'hoy',
        'diario',
        'habitos',
        'planes',
        'pendientes',
        'chat',
        'ajustes',
        'estudio_entidades',
      ]),
      entryId: id.optional(),
      planId: id.optional(),
      entityId: id.optional(),
      habitId: id.optional(),
      tab: z.enum(['base', 'integrations', 'sync', 'security']).optional(),
    }),
    (a, c) => c.ui('navigate', a),
  ),
  tool(
    'ui',
    'set_appearance',
    'Cambiar tema y paleta',
    'write',
    paletteSettingsSchema.partial().extend({ theme: themeModeSchema.optional(), despejar: flag.optional() }),
    async ({ theme, despejar, ...palette }, c) => {
      const old = await db.get(c, 'settings');
      if (theme || Object.keys(palette).length)
        await db.save(c, { ...old, theme: theme ?? old.theme, palette: { ...old.palette, ...palette } }, old);
      if (despejar !== undefined) {
        const prev = await c.ui('simple', { despejar });
        c.remember(async () => {
          await c.ui('simple', { despejar: prev });
        });
      }
    },
  ),
  tool('ui', 'lock_vault', 'Bloquear bóveda y cerrar el turno', 'destructive', empty, (_, c) =>
    c.ui('lock', {}),
  ),
];
