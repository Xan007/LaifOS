import { useState, type ReactNode } from 'react';
import { Menu } from '@base-ui/react/menu';
import { LayoutGrid, Leaf, Palette, Shapes, ShoppingBasket, Cloud, ShieldCheck, Bell, Plug, ChevronDown, Check } from 'lucide-react';
import { Button } from '../../components/ui/Controls';
import { useWorkspaceHeader } from '../../components/layout/WorkspaceHeaderContext';
import { useBackHandler } from '../../lib/navigation-history';
import './settings.css';
const sections = [
  ['base', 'Mi base', Leaf],
  ['appearance', 'Apariencia', Palette],
  ['entities', 'Entidades', Shapes],
  ['shopping', 'Compras', ShoppingBasket],
  ['integrations', 'Integraciones', Plug],
  ['widgets', 'Widgets', LayoutGrid],
  ['reminders', 'Recordatorios', Bell],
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
  useBackHandler(open, () => show(false));
  const items = sections.filter(
    ([key]) => !lab || key === 'widgets' || key === 'appearance' || key === 'entities' || key === 'shopping',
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
          {items.map(([key, label, Glyph]) => (
            <Button key={key} aria-current={tab === key ? 'page' : undefined} onClick={() => select(key)}>
              <Glyph size={17} />
              {label}
              {key === 'integrations' && dirty ? ' *' : ''}
            </Button>
          ))}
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
                    {key === 'integrations' && dirty ? ' *' : ''}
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
