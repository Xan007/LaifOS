import { useState, type ReactNode } from 'react';
import { Menu } from '@base-ui/react/menu';
import { motion, useReducedMotion } from 'motion/react';
import { LayoutGrid, Leaf, Palette, Shapes, ShoppingBasket, Cloud, ShieldCheck, Bell, AudioLines, Plug, ChevronDown, Check } from 'lucide-react';
import { Button } from '../../components/ui/Controls';
import { useWorkspaceHeader } from '../../components/layout/WorkspaceHeaderContext';
import { SPRING_SIDEBAR_PILL } from '../../lib/motion';
import { useBackHandler } from '../../lib/navigation-history';
import './settings.css';
const sections = [
  ['base', 'Mi base', Leaf],
  ['appearance', 'Apariencia', Palette],
  ['entities', 'Entidades', Shapes],
  ['shopping', 'Compras', ShoppingBasket],
  ['voice', 'Voz', AudioLines],
  ['integrations', 'Integraciones', Plug],
  ['widgets', 'Widgets', LayoutGrid],
  ['reminders', 'Notificaciones', Bell],
  ['sync', 'Sincronización', Cloud],
  ['security', 'Seguridad y respaldos', ShieldCheck],
] as const;
export type SettingsTab = (typeof sections)[number][0];
export function SettingsLayout({
  tab,
  select,
  action,
  dirty,
  lab,
  children,
}: {
  tab: SettingsTab;
  select: (id: SettingsTab) => void;
  action?: ReactNode;
  dirty?: boolean;
  lab?: boolean;
  children: ReactNode;
}) {
  const [open, show] = useState(false);
  const reduced = useReducedMotion();
  useBackHandler(open, () => show(false));
  const items = sections.filter(
    ([key]) =>
      !lab ||
      key === 'base' ||
      key === 'widgets' ||
      key === 'reminders' ||
      key === 'appearance' ||
      key === 'entities' ||
      key === 'shopping' ||
      key === 'voice',
  );
  const [, title, Icon] = items.find(([key]) => key === tab) ?? items[0];

  useWorkspaceHeader({
    breadcrumbs: [
      { id: 'settings', label: 'Ajustes' },
      { id: tab, label: title },
    ],
    actions: action,
  });

  return (
    <div className="settings-page">
      <header className="md:!hidden">
        <h1 className="workspace-title">Ajustes</h1>
        {action}
      </header>
      <div className="settings-body">
        <nav aria-label="Secciones de ajustes">
          {items.map(([key, label, Glyph]) => {
            const active = tab === key;
            return (
              <Button
                key={key}
                data-motion-pill="true"
                aria-current={active ? 'page' : undefined}
                onClick={() => select(key)}
                className="relative"
              >
                {active && (
                  <motion.span
                    layoutId="laifos-settings-active"
                    aria-hidden="true"
                    transition={reduced ? { duration: 0.01 } : SPRING_SIDEBAR_PILL}
                    className="settings-nav-pill pointer-events-none absolute inset-0 z-0 rounded-[inherit]"
                  >
                    <span
                      aria-hidden="true"
                      className="absolute top-1/2 left-0 h-4 w-[2px] -translate-y-1/2 rounded-full bg-[var(--accent)]"
                    />
                  </motion.span>
                )}
                <span className="relative z-10 inline-flex items-center gap-3">
                  <Glyph size={17} />
                  <span>
                    {label}
                    {key === tab && dirty ? ' *' : ''}
                  </span>
                </span>
              </Button>
            );
          })}
        </nav>
        <Menu.Root modal={false} open={open} onOpenChange={show}>
          <Menu.Trigger className="settings-picker">
            <Icon size={18} />
            {title}
            <ChevronDown size={16} />
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner className="z-50" sideOffset={5} align="start">
              <Menu.Popup className="settings-menu">
                {items.map(([key, label, Glyph]) => (
                  <Menu.Item key={key} onClick={() => select(key)}>
                    <Glyph size={17} />
                    {label}
                    {key === tab && dirty ? ' *' : ''}
                    {key === tab && <Check size={16} />}
                  </Menu.Item>
                ))}
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
        <div className="settings-content" key={tab}>
          {children}
        </div>
      </div>
    </div>
  );
}
