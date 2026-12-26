import { useState } from 'react';
import { usePlatform } from '@laifos/platform';
import { Button } from '../../components/ui/Controls';
import { loadHomeWidgetPrefs, saveHomeWidgetPrefs } from './homeWidgetPrefs';
import { WidgetGallery } from './WidgetGallery';
import { PreferenceSwitch } from './PreferenceSwitch';

export function HomeWidgetSection() {
  const platform = usePlatform();
  const [prefs,set] = useState(loadHomeWidgetPrefs);
  const [message, report] = useState('');
  const discrete = prefs.discrete !== false;
  async function update(enabled: boolean, hide = discrete) {
    const next = {enabled, discrete: hide};
    report('');
    if (!saveHomeWidgetPrefs(next)) return report('No se pudo guardar el cambio.');
    set(next);
    if (!enabled && platform.capabilities.homeWidget) {
      try { await platform.homeWidget.clearHomeWidget(); report('Datos del widget eliminados.'); }
      catch { report('No se pudo limpiar el widget. Vuelve a intentarlo.'); }
    }
  }
  return <section className="space-y-4 text-[var(--ink)]">
    <h2 className="font-semibold">Widgets</h2>
    <p className="text-sm text-[var(--ink-soft)]">Compañero del día y Entreno rápido en 2×2 y 4×2. Prueba las escenas aquí.</p>
    <WidgetGallery discrete={discrete}/>
    {platform.capabilities.homeWidget && <>
      <PreferenceSwitch label="Actualizar en pantalla de inicio" on={prefs.enabled} toggle={() => update(!prefs.enabled)}/>
      <p className="text-sm">Los conteos quedan visibles con la bóveda cerrada. Añade los widgets desde la pantalla de inicio de Android.</p>
    </>}
    <PreferenceSwitch label="Modo discreto en widgets" on={discrete} toggle={() => update(prefs.enabled,!discrete)}/>
    {platform.capabilities.homeWidget && <Button variant="quiet" onClick={() => update(false)}>Limpiar datos del widget</Button>}
    <p role="status">{message}</p>
  </section>;
}
