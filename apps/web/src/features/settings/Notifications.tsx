import { useEffect, useState } from 'react';
import { usePlatform } from '@laifos/platform';
import { type Rhythm, silent } from '@laifos/core';
import { TimePicker } from '../../components/ui/TimePicker';
import { Button } from '../../components/ui/Controls';
import { PreferenceSwitch } from './PreferenceSwitch';
import { androidSettings, channels, daily, plugin, preferences, saveRhythm } from './rhythm';

export function Notifications() {
  const android = usePlatform().runtime === 'android';
  const [p,set] = useState(preferences);
  const [denied,deny] = useState(false);
  const [message,report] = useState('');
  const failure = () => report('No se pudieron actualizar los avisos. Revisa los permisos del teléfono.');
  useEffect(() => {
    window.addEventListener('laifos:notification-failed',failure);
    return () => window.removeEventListener('laifos:notification-failed',failure);
  },[]);
  async function update(patch: Partial<Rhythm>) {
    try {
      report('');
      if (android && patch.enabled) {
        const { LocalNotifications: api } = await plugin();
        const status = await api.checkPermissions();
        if (status.display !== 'granted' && (denied || status.display === 'denied' ||
          (await api.requestPermissions()).display !== 'granted')) {
          deny(true);
          report('Los avisos están desactivados en Android.');
          return;
        }
        deny(false);
        await channels();
      }
      const next = {...p,...patch};
      if (android) saveRhythm(next);
      set(next);
    } catch { failure(); }
  }
  const toggle = (key:keyof Rhythm,label:string) =>
    <PreferenceSwitch label={label} on={!!p[key]} toggle={()=>update({[key]:!p[key]})}/>;
  const time = (field:'start'|'end'|'quietStart'|'quietEnd',label:string) =>
    <details className="py-2 text-sm">
      <summary className="cursor-pointer py-2">{label} {p[field]}</summary>
      <TimePicker value={p[field]} change={v=>v && update({[field]:v})}/>
    </details>;
  async function test() {
    const body = '¿Tienes dos minutos?';
    if (!android) return report('LaifOS — '+body);
    try {
      await channels();
      const { LocalNotifications: api } = await plugin();
      if ((await api.checkPermissions()).display !== 'granted') return failure();
      await api.schedule({notifications:[{id:4103,title:'LaifOS',body,channelId:daily,extra:{action:'hoy'}}]});
      report('Prueba enviada.');
    } catch { failure(); }
  }
  return <section className="max-w-xl space-y-2 text-[var(--ink)]">
    <h2 className="font-semibold">Notificaciones</h2>
    <p className="text-sm text-[var(--ink-soft)]">{android?'Los avisos se programan en este teléfono para el arranque, el cierre del día y los descansos.':'Vista previa de Android. Los cambios de esta sección son de prueba.'}</p>
    {toggle('enabled','Activar notificaciones')}
    {p.enabled && <div className="divide-y divide-[var(--line)]">
      <div>
        {toggle('morning','Arranque de mañana')}
        {p.morning && <>
          <p className="text-xs text-[var(--ink-soft)]">
            Una pista sin abrir la app. Los avisos se espacian y paran a las tres semanas.
            Apaga y vuelve a encender esta opción para empezar otro ciclo.
          </p>
          {time('start','A las')}
        </>}
      </div>
      <div>{toggle('closing','Cierre del día')}{p.closing && time('end','A las')}</div>
      {toggle('workout','Avisos de descanso en entreno')}
      {toggle('returns','Vuelta suave tras días sin entrar')}
      {toggle('deadlines','Pendientes con fecha límite')}
      <div className="pt-4 text-sm">Horario de silencio
        {time('quietStart','Desde las')}{time('quietEnd','Hasta las')}
        {((p.morning && silent(p.start,p)) || ((p.closing || p.returns) && silent(p.end,p))) &&
          <p>Los avisos que caigan en horario de silencio se omiten.</p>}
      </div>
      {toggle('discrete','Modo discreto')}
    </div>}
    {android && (denied || p.enabled) && <Button variant="quiet" onClick={()=>void androidSettings().catch(failure)}>Abrir ajustes de Android</Button>}
    <Button variant="quiet" disabled={android && !p.enabled} onClick={test}>Probar notificación</Button>
    <p role="status" className="text-sm">{message}</p>
  </section>;
}
